#!/usr/bin/env python3
"""Offline self-test suite for the take-over-colab skill.

Uses only Python's standard library (zero network access, zero real Colab or
Google Drive required). Verifies:
  1. assets/colab_handoff.ipynb schema and single-cell handoff contract.
  2. scripts/colab_ctl.sh bash syntax, hardened rclone flags, local maintenance
     freeze locks, atomic two-phase submit + MD5 verification, FUSE cache-bust
     control sequence (deletefile before copyto), init-remote handoff URL
     extraction, and fleet-status rendering using a local mock rclone.
  3. scripts/colab_drive_agent.py live daemon lifecycle: stale running/ cleanup,
     heartbeat & 24h lease countdown, job execution & env injection, log
     streaming, RELOAD_CODE bundle hot-extraction, STOP_CURRENT process-group
     termination, and EXIT_DAEMON clean shutdown.
"""

from __future__ import annotations

import hashlib
import json
import os
import stat
import subprocess
import sys
import tarfile
import tempfile
import time
import unittest
from pathlib import Path

SKILL_DIR = Path(__file__).resolve().parents[1]
AGENT_PY = SKILL_DIR / "scripts" / "colab_drive_agent.py"
CTL_SH = SKILL_DIR / "scripts" / "colab_ctl.sh"
CONNECT_PY = SKILL_DIR / "scripts" / "colab_browser_connect.py"
HANDOFF_NB = SKILL_DIR / "assets" / "colab_handoff.ipynb"


def _make_mock_rclone(bin_dir: Path, storage_root: Path, log_file: Path) -> Path:
    """Create a minimal local filesystem mock of rclone for unit testing."""
    script = bin_dir / "rclone"
    code = f"""#!/usr/bin/env python3
import hashlib, json, os, shutil, sys
from pathlib import Path

STORAGE = Path({str(storage_root)!r})
LOG = Path({str(log_file)!r})

args = sys.argv[1:]
with LOG.open("a", encoding="utf-8") as fh:
    fh.write(json.dumps(args) + "\\n")

# Strip global flags to find subcommand + positional args
positional = []
i = 0
flags_with_val = {{
    "--config", "--drive-chunk-size", "--drive-pacer-min-sleep",
    "--tpslimit", "--timeout", "--contimeout", "--low-level-retries",
    "--retries", "--stats", "--transfers", "--checkers",
}}
while i < len(args):
    a = args[i]
    if a in flags_with_val:
        i += 2
        continue
    if a.startswith("-"):
        i += 1
        continue
    positional.append(a)
    i += 1

if not positional:
    sys.exit(2)

cmd = positional[0]
rest = positional[1:]

def resolve(spec: str) -> Path:
    if ":" in spec:
        remote, rel = spec.split(":", 1)
        return STORAGE / remote / rel.lstrip("/")
    return Path(spec)

def md5_of(p: Path) -> str:
    h = hashlib.md5()
    with p.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()

if cmd == "mkdir":
    resolve(rest[0]).mkdir(parents=True, exist_ok=True)
elif cmd == "copyto":
    src, dst = resolve(rest[0]), resolve(rest[1])
    dst.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(src, dst)
elif cmd == "moveto":
    src, dst = resolve(rest[0]), resolve(rest[1])
    dst.parent.mkdir(parents=True, exist_ok=True)
    shutil.move(str(src), str(dst))
elif cmd == "deletefile":
    p = resolve(rest[0])
    if p.exists():
        p.unlink()
    else:
        sys.exit(3)
elif cmd == "md5sum":
    p = resolve(rest[0])
    if not p.is_file():
        sys.exit(3)
    print(f"{{md5_of(p)}}  {{p.name}}")
elif cmd == "cat":
    p = resolve(rest[0])
    if not p.is_file():
        sys.exit(3)
    sys.stdout.write(p.read_text(encoding="utf-8"))
elif cmd == "lsl":
    p = resolve(rest[0])
    if p.is_dir():
        for child in sorted(p.iterdir()):
            if child.is_file():
                print(f"{{child.stat().st_size}} 2026-12-29 12:00:00.000000000 {{child.name}}")
    elif p.is_file():
        print(f"{{p.stat().st_size}} 2026-12-29 12:00:00.000000000 {{p.name}}")
    else:
        sys.exit(3)
elif cmd == "lsjson":
    p = resolve(rest[0])
    items = []
    if p.is_dir():
        for child in sorted(p.iterdir()):
            items.append({{
                "Name": child.name,
                "ID": f"mock-id-{{child.name}}",
                "IsDir": child.is_dir(),
            }})
    print(json.dumps(items))
elif cmd == "listremotes":
    if STORAGE.is_dir():
        for child in sorted(STORAGE.iterdir()):
            if child.is_dir():
                print(f"{{child.name}}:")
elif cmd == "about":
    print("Total:   100 GiB\\nUsed:    1 GiB\\nFree:    99 GiB")
elif cmd == "copy":
    src, dst = resolve(rest[0]), resolve(rest[1])
    dst.mkdir(parents=True, exist_ok=True)
    for root, _, files in os.walk(src):
        rel = Path(root).relative_to(src)
        for name in files:
            s = Path(root) / name
            d = dst / rel / name
            d.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(s, d)
else:
    sys.stderr.write(f"mock rclone unsupported cmd: {{cmd}}\\n")
    sys.exit(2)
"""
    script.write_text(code, encoding="utf-8")
    script.chmod(script.stat().st_mode | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH)
    return script


class TestHandoffNotebook(unittest.TestCase):
    def test_notebook_structure_and_single_code_cell(self) -> None:
        data = json.loads(HANDOFF_NB.read_text(encoding="utf-8"))
        self.assertEqual(data["nbformat"], 4)
        code_cells = [c for c in data["cells"] if c.get("cell_type") == "code"]
        self.assertEqual(len(code_cells), 1)
        src = "".join(code_cells[0]["source"])
        self.assertIn("drive.mount('/content/drive')", src)
        self.assertIn("colab_drive_agent.py", src)
        self.assertIn("shutil.copyfile", src)
        self.assertIn("/tmp/colab_drive_agent.py", src)


class TestColabCtlCli(unittest.TestCase):
    def setUp(self) -> None:
        self.td = tempfile.TemporaryDirectory()
        self.tmp = Path(self.td.name)
        self.bin_dir = self.tmp / "bin"
        self.bin_dir.mkdir()
        self.storage = self.tmp / "storage"
        self.storage.mkdir()
        self.rclone_log = self.tmp / "rclone_calls.jsonl"
        self.state_dir = self.tmp / "state"
        self.rclone_bin = _make_mock_rclone(
            self.bin_dir, self.storage, self.rclone_log
        )
        self.env = {
            **os.environ,
            "RCLONE_BIN": str(self.rclone_bin),
            "RCLONE_CONFIG": str(self.tmp / "rclone.conf"),
            "COLAB_CTL_STATE_DIR": str(self.state_dir),
            "FUSE_BUST_SLEEP": "0",
        }

    def tearDown(self) -> None:
        self.td.cleanup()

    def _run_ctl(self, *args: str, check: bool = True) -> subprocess.CompletedProcess:
        return subprocess.run(
            ["bash", str(CTL_SH), *args],
            env=self.env,
            text=True,
            capture_output=True,
            check=check,
        )

    def _read_rclone_calls(self) -> list[list[str]]:
        if not self.rclone_log.exists():
            return []
        return [
            json.loads(line)
            for line in self.rclone_log.read_text(encoding="utf-8").splitlines()
            if line.strip()
        ]

    def test_bash_syntax_and_help(self) -> None:
        subprocess.run(["bash", "-n", str(CTL_SH)], check=True)
        res = self._run_ctl("--help")
        self.assertIn("fleet-status", res.stdout)
        self.assertIn("stop-job", res.stdout)

    def test_init_remote_and_handoff_url(self) -> None:
        res = self._run_ctl("-r", "gdrive", "--root", "MyColab", "init-remote")
        self.assertIn(
            "https://colab.research.google.com/drive/mock-id-colab_handoff.ipynb",
            res.stdout,
        )
        nb_path = self.storage / "gdrive" / "MyColab" / "colab_handoff.ipynb"
        self.assertTrue(nb_path.is_file())
        self.assertIn("'MyColab'", nb_path.read_text(encoding="utf-8"))
        # Verify hardened rclone flags were applied
        calls = self._read_rclone_calls()
        self.assertTrue(any("--disable-http2" in c for c in calls))
        self.assertTrue(any("--tpslimit" in c and "1" in c for c in calls))
        self.assertTrue(
            any("--drive-pacer-min-sleep" in c and "1000ms" in c for c in calls)
        )

    def test_atomic_submit_freeze_and_fuse_cache_bust(self) -> None:
        self._run_ctl("-r", "gdrive", "init-remote")
        job = self.tmp / "001_hello.sh"
        job.write_text("#!/usr/bin/env bash\necho hi\n", encoding="utf-8")

        # Freeze blocks submit
        self._run_ctl("-r", "gdrive", "freeze", "swapping GPU")
        blocked = self._run_ctl("-r", "gdrive", "submit", str(job), check=False)
        self.assertEqual(blocked.returncode, 3)
        self.assertIn("FROZEN", blocked.stderr)

        # Unfreeze permits atomic submit
        self._run_ctl("-r", "gdrive", "unfreeze")
        self.rclone_log.unlink(missing_ok=True)
        res = self._run_ctl("-r", "gdrive", "submit", str(job))
        self.assertIn("MD5 verified", res.stdout)

        calls = self._read_rclone_calls()
        copyto_idx = next(
            i for i, c in enumerate(calls) if "copyto" in c and ".001_hello.sh.tmp" in " ".join(c)
        )
        moveto_idx = next(
            i for i, c in enumerate(calls) if "moveto" in c and "001_hello.sh" in " ".join(c)
        )
        self.assertLess(copyto_idx, moveto_idx)

        # Bad shell syntax rejected before upload
        bad_job = self.tmp / "002_bad.sh"
        bad_job.write_text("#!/usr/bin/env bash\nif [\n", encoding="utf-8")
        bad_res = self._run_ctl("-r", "gdrive", "submit", str(bad_job), check=False)
        self.assertNotEqual(bad_res.returncode, 0)

        # Control flag must deletefile BEFORE copyto (FUSE cache bust)
        self.rclone_log.unlink(missing_ok=True)
        self._run_ctl("-r", "gdrive", "stop-job")
        calls = self._read_rclone_calls()
        del_idx = next(
            i for i, c in enumerate(calls) if "deletefile" in c and "STOP_CURRENT" in " ".join(c)
        )
        put_idx = next(
            i for i, c in enumerate(calls) if "copyto" in c and "STOP_CURRENT" in " ".join(c)
        )
        self.assertLess(del_idx, put_idx)

    def test_fleet_status_renders_table(self) -> None:
        self._run_ctl("-r", "gdrive", "init-remote")
        hb_path = (
            self.storage / "gdrive" / "Colab_TakeOver" / "sync" / "agent" / "heartbeat.json"
        )
        hb_path.write_text(
            json.dumps(
                {
                    "state": "running",
                    "updated_at": "2026-12-29T18:00:00+08:00",
                    "lease_remaining_sec": 36600,
                    "current_job": "001_train.sh",
                    "gpu": {
                        "available": True,
                        "name": "NVIDIA A100-SXM4-40GB",
                        "vram_used_mib": 20000,
                        "vram_total_mib": 40960,
                        "gpu_util_pct": 95,
                    },
                }
            ),
            encoding="utf-8",
        )
        res = self._run_ctl("fleet-status", "gdrive")
        self.assertIn("A100-SXM4-40GB", res.stdout)
        self.assertIn("10h10m", res.stdout)
        self.assertIn("001_train.sh", res.stdout)


class TestDriveDaemonEndToEnd(unittest.TestCase):
    def _wait_for(self, predicate, timeout: float = 10.0, step: float = 0.1) -> None:
        deadline = time.monotonic() + timeout
        while time.monotonic() < deadline:
            if predicate():
                return
            time.sleep(step)
        self.fail("Condition timed out")

    def test_full_daemon_lifecycle(self) -> None:
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            bundle_dir = root / "bundles"
            sync_dir = root / "sync"
            work_root = root / "work"
            bundle_dir.mkdir()
            (sync_dir / "agent" / "running").mkdir(parents=True)
            # Plant a stale running/ marker from a previous dead VM
            (sync_dir / "agent" / "running" / "old_dead_job.sh").write_text(
                "echo stale\n", encoding="utf-8"
            )

            proc = subprocess.Popen(
                [
                    sys.executable,
                    "-u",
                    str(AGENT_PY),
                    "--bundle-dir",
                    str(bundle_dir),
                    "--sync-dir",
                    str(sync_dir),
                    "--work-root",
                    str(work_root),
                    "--heartbeat-sec",
                    "0.2",
                    "--poll-sec",
                    "0.1",
                    "--log-flush-sec",
                    "0.2",
                    "--stop-grace-sec",
                    "2.0",
                    "--skip-env-source",
                ],
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                text=True,
                env={**os.environ, "CUDA_VISIBLE_DEVICES": ""},
            )
            try:
                hb_path = sync_dir / "agent" / "heartbeat.json"
                inbox = sync_dir / "agent" / "inbox"
                done = sync_dir / "agent" / "done"
                logs = sync_dir / "agent" / "logs"
                ctrl = sync_dir / "agent" / "control"

                # 1. Heartbeat appears + stale running/ archived
                self._wait_for(lambda: hb_path.is_file())
                hb = json.loads(hb_path.read_text(encoding="utf-8"))
                self.assertEqual(hb["state"], "idle")
                self.assertIn("est_24h_deadline_iso", hb)
                self.assertIn("old_dead_job.sh", hb["stale_running_cleared"])
                self.assertTrue((done / "old_dead_job.sh.interrupted.json").is_file())
                self.assertFalse((sync_dir / "agent" / "running" / "old_dead_job.sh").exists())

                # 2. Create bundle_01_code.tar.gz and trigger RELOAD_CODE
                src_file = root / "hello.txt"
                src_file.write_text("bundle-v1\n", encoding="utf-8")
                b1 = bundle_dir / "bundle_01_code.tar.gz"
                with tarfile.open(b1, "w:gz") as tf:
                    tf.add(src_file, arcname="hello.txt")
                (ctrl / "RELOAD_CODE").write_text("reload\n", encoding="utf-8")
                self._wait_for(lambda: (work_root / "hello.txt").is_file())
                self.assertEqual(
                    (work_root / "hello.txt").read_text(encoding="utf-8"),
                    "bundle-v1\n",
                )
                self._wait_for(lambda: not (ctrl / "RELOAD_CODE").exists())

                # 3. Submit a normal job verifying env vars & log capture
                j1 = inbox / "001_env_check.sh"
                j1.write_text(
                    "#!/usr/bin/env bash\n"
                    "echo \"JOB=$COLAB_JOB_NAME\"\n"
                    "echo \"DEADLINE=$COLAB_EST_24H_DEADLINE\"\n"
                    "cat \"$COLAB_WORK_ROOT/hello.txt\"\n",
                    encoding="utf-8",
                )
                self._wait_for(lambda: (done / "001_env_check.sh.json").is_file())
                d1 = json.loads((done / "001_env_check.sh.json").read_text(encoding="utf-8"))
                self.assertEqual(d1["exit_code"], 0)
                self.assertFalse(d1["stopped_by_control"])
                log1 = (logs / "001_env_check.sh.log").read_text(encoding="utf-8")
                self.assertIn("JOB=001_env_check.sh", log1)
                self.assertIn("bundle-v1", log1)
                self.assertIn("DEADLINE=20", log1)

                # 4. Submit a long-running job with child process, stop via STOP_CURRENT
                child_pid_file = root / "child.pid"
                j2 = inbox / "002_long_job.sh"
                j2.write_text(
                    "#!/usr/bin/env bash\n"
                    "sleep 60 &\n"
                    f"echo $! > {str(child_pid_file)!r}\n"
                    "wait\n",
                    encoding="utf-8",
                )
                self._wait_for(lambda: child_pid_file.is_file())
                child_pid = int(child_pid_file.read_text(encoding="utf-8").strip())
                (ctrl / "STOP_CURRENT").write_text("stop\n", encoding="utf-8")
                self._wait_for(lambda: (done / "002_long_job.sh.json").is_file())
                d2 = json.loads((done / "002_long_job.sh.json").read_text(encoding="utf-8"))
                self.assertTrue(d2["stopped_by_control"])
                self.assertFalse((ctrl / "STOP_CURRENT").exists())
                # Verify child process in process group was terminated too
                time.sleep(0.2)
                with self.assertRaises(ProcessLookupError):
                    os.kill(child_pid, 0)

                # 5. Clean daemon shutdown via EXIT_DAEMON
                (ctrl / "EXIT_DAEMON").write_text("exit\n", encoding="utf-8")
                rc = proc.wait(timeout=10.0)
                self.assertEqual(rc, 0)
                self.assertFalse((ctrl / "EXIT_DAEMON").exists())
            finally:
                if proc.poll() is None:
                    proc.kill()
                    proc.wait(timeout=5.0)
                if proc.stdout is not None:
                    proc.stdout.close()


class TestBrowserConnectorHelpers(unittest.TestCase):
    def _load_mod(self):
        import importlib.util

        spec = importlib.util.spec_from_file_location("colab_browser_connect", CONNECT_PY)
        assert spec and spec.loader
        mod = importlib.util.module_from_spec(spec)
        sys.modules[spec.name] = mod
        spec.loader.exec_module(mod)
        return mod

    def test_gpu_parsing_and_tier_thresholds(self) -> None:
        m = self._load_mod()
        self.assertEqual(m.parse_gpu_tier("dns G4 (Python 3)"), "G4")
        self.assertEqual(m.parse_gpu_tier("dns L4 (Python 3)"), "L4")
        self.assertEqual(m.parse_gpu_tier("重新连接 A100 高 RAM"), "A100")
        self.assertEqual(m.parse_gpu_tier("dns Python 3"), "CPU")
        self.assertEqual(m.parse_gpu_tier("v6e-1 TPU"), "V6E1")
        self.assertEqual(m.parse_gpu_tier("v5e-1 TPU"), "V5E1")

        self.assertTrue(m.is_gpu_acceptable("G4", min_tier="A100"))
        self.assertTrue(m.is_gpu_acceptable("H100", min_tier="A100"))
        self.assertTrue(m.is_gpu_acceptable("A100", min_tier="A100"))
        self.assertFalse(m.is_gpu_acceptable("L4", min_tier="A100"))
        self.assertFalse(m.is_gpu_acceptable("T4", min_tier="A100"))
        self.assertFalse(m.is_gpu_acceptable("CPU", min_tier="A100"))
        self.assertFalse(m.is_gpu_acceptable("V6E1", min_tier="A100"))
        self.assertTrue(m.is_gpu_acceptable("V6E1", min_tier="V5E1"))
        self.assertFalse(m.is_gpu_acceptable("V5E1", min_tier="V6E1"))
        self.assertTrue(m.is_gpu_acceptable("CPU", min_tier="CPU"))
        self.assertTrue(m.is_gpu_acceptable("T4", min_tier="T4"))
        self.assertTrue(m.is_high_tier_gpu("H100"))
        self.assertTrue(m.is_high_tier_gpu("G4"))
        self.assertTrue(m.is_high_tier_gpu("A100"))
        self.assertFalse(m.is_high_tier_gpu("L4"))
        self.assertFalse(m.is_high_tier_gpu("T4"))
        self.assertFalse(m.is_high_tier_gpu("CPU"))
        self.assertFalse(m.is_high_tier_gpu("V6E1"))
        self.assertFalse(m.is_high_tier_gpu(None))

    def test_dialog_regex_classification(self) -> None:
        m = self._load_mod()
        self.assertTrue(
            m.NO_GPU_DIALOG_RE.search("Cannot connect to GPU backend due to usage limits. Connect without GPU")
        )
        self.assertTrue(m.NO_GPU_DIALOG_RE.search("暂无法连接至 GPU 后端"))
        self.assertTrue(
            m.CONFIRM_DIALOG_RE.search("Disconnect and delete runtime Are you sure you want to reset this runtime?")
        )
        self.assertTrue(m.CAPTCHA_DIALOG_RE.search("Please verify you are human to continue"))
        self.assertFalse(m.CAPTCHA_DIALOG_RE.search("Active sessions Terminate other sessions Close"))

    def test_profile_lookup_and_cdp_port_parsing(self) -> None:
        m = self._load_mod()
        with tempfile.TemporaryDirectory() as td:
            udd = Path(td)
            (udd / "Local State").write_text(
                json.dumps(
                    {
                        "profile": {
                            "info_cache": {
                                "Default": {"name": "Main", "user_name": "alice@example.com", "gaia_name": "Alice"},
                                "Profile 2": {"name": "Work", "user_name": "bob@example.com", "gaia_name": "Bob Lee"},
                            }
                        }
                    }
                ),
                encoding="utf-8",
            )
            (udd / "DevToolsActivePort").write_text("9222\n/devtools/browser/abc\n", encoding="utf-8")
            prof = m.resolve_chrome_profile(udd, account="bob@example.com")
            self.assertIsNotNone(prof)
            self.assertEqual(prof.directory, "Profile 2")
            prof_by_name = m.resolve_chrome_profile(udd, account="Bob Lee")
            self.assertEqual(prof_by_name.directory, "Profile 2")
            self.assertEqual(m.read_cdp_ws_url(udd), "ws://127.0.0.1:9222/devtools/browser/abc")
            self.assertEqual(
                m.extract_colab_file_id("https://colab.research.google.com/drive/1abcXYZ_99#scrollTo=x"),
                "1abcXYZ_99",
            )
            self.assertEqual(m.sanitize_slot_name("Alice@Example.com"), "alice_example.com")

            # Verify CLI --list-profiles works cleanly without playwright import
            res = subprocess.run(
                [sys.executable, str(CONNECT_PY), "--list-profiles", "--chrome-user-data-dir", str(udd)],
                text=True,
                capture_output=True,
                check=True,
            )
            self.assertIn("Profile 2", res.stdout)
            self.assertIn("bob@example.com", res.stdout)

    def test_hud_contract_and_cli_flags(self) -> None:
        m = self._load_mod()
        self.assertIn("toc-grabber-hud-host", m.HUD_INJECT_JS)
        self.assertIn("__TOC_HUD_RENDER__", m.HUD_INJECT_JS)
        self.assertIn("__TOC_HUD_CONSUME__", m.HUD_INJECT_JS)
        self.assertIn("zoomOutBtn", m.HUD_INJECT_JS)
        self.assertIn("zoomInBtn", m.HUD_INJECT_JS)
        self.assertIn("toggleBtn", m.HUD_INJECT_JS)
        self.assertIn("dd-menu", m.HUD_INJECT_JS)
        self.assertIn("<svg", m.HUD_INJECT_JS)
        self.assertIn("disconnectBtn", m.HUD_INJECT_JS)
        self.assertIn("断开会话", m.HUD_INJECT_JS)
        self.assertIn("清空记录", m.HUD_INJECT_JS)
        self.assertIn("discConfirmShell", m.HUD_INJECT_JS)
        self.assertIn("discInput", m.HUD_INJECT_JS)
        self.assertIn("HIGH_TIER_GPUS", m.HUD_INJECT_JS)
        self.assertIn("disconnect_session", m.HUD_INJECT_JS)
        for acc in ("H100", "G4", "A100", "L4", "T4", "V6E1", "V5E1", "CPU"):
            self.assertIn(f"value: '{acc}'", m.HUD_INJECT_JS)
        ns = m.parse_args(
            ["--url", "https://colab.research.google.com/", "--start-paused", "--exit-on-success"]
        )
        self.assertTrue(ns.start_paused)
        self.assertTrue(ns.exit_on_success)
        self.assertFalse(ns.no_hud)
        self.assertEqual(ns.stuck_timeout, 0.0)

        # Ensure zero focus-stealing CDP input calls remain in colab_browser_connect.py
        src = CONNECT_PY.read_text(encoding="utf-8")
        self.assertNotIn("page.mouse.", src)
        self.assertNotIn("page.keyboard.", src)
        self.assertNotIn("page.locator(", src)
        self.assertIn("__tocFireClick", src)
        self.assertIn("_dismiss_dom_popups", src)


if __name__ == "__main__":
    unittest.main()
