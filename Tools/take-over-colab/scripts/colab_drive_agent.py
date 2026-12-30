#!/usr/bin/env python3
"""Resilient Google-Drive-backed background job daemon for Google Colab.

Runs inside a single Colab notebook cell (with Pro+ Background Execution) so
remote operators can bootstrap environments, hot-reload bundles, submit queued
jobs, stream logs, monitor GPU/lease telemetry, and gracefully stop tasks
purely via Google Drive files — without touching the browser tab again.

Strictly pure Python standard library (zero external dependencies) and strictly
Google-Drive-FUSE-safe:
  - Never uses flock, hardlinks, chmod, utime, or shutil.copy2 on Drive paths.
  - Copies job scripts to fast local /tmp before executing so mid-job Drive
    FUSE hiccups cannot interrupt bash.
  - Uses directory listings (os.listdir) alongside stat checks to mitigate
    Google Drive FUSE negative-dentry caching on control/ and inbox/.
  - Wraps every Drive I/O operation in resilient OSError guards so transient
    FUSE failures never crash a 24h background session.
"""

from __future__ import annotations

import argparse
import json
import os
import platform
import shutil
import signal
import socket
import subprocess
import sys
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

try:
    from zoneinfo import ZoneInfo
except ImportError:  # pragma: no cover - Python < 3.9 fallback
    ZoneInfo = None  # type: ignore[assignment]


def _resolve_tz(tz_name: str):
    if tz_name.upper() == "UTC":
        return timezone.utc
    if ZoneInfo is not None:
        try:
            return ZoneInfo(tz_name)
        except Exception:
            pass
    return datetime.now().astimezone().tzinfo or timezone.utc


def _now_dt(tz) -> datetime:
    return datetime.now(tz)


def _iso(dt: datetime) -> str:
    return dt.isoformat(timespec="seconds")


def _safe_mkdir(path: Path) -> None:
    try:
        path.mkdir(parents=True, exist_ok=True)
    except OSError as exc:
        print(f"[agent-warn] mkdir failed ({path}): {exc}", flush=True)


def _safe_unlink(path: Path) -> None:
    try:
        if path.exists() or path.is_symlink():
            path.unlink()
    except OSError as exc:
        print(f"[agent-warn] unlink failed ({path}): {exc}", flush=True)


def _fuse_dir_contains(directory: Path, filename: str) -> bool:
    """Check membership via readdir first to reduce FUSE negative-cache lag."""
    try:
        names = os.listdir(directory)
        if filename in names:
            return True
    except OSError:
        pass
    try:
        return (directory / filename).exists()
    except OSError:
        return False


def _fuse_write_bytes(dst: Path, data: bytes) -> bool:
    """Write bytes to Drive FUSE without chmod/utime/flock."""
    try:
        dst.parent.mkdir(parents=True, exist_ok=True)
        tmp = dst.with_name(f".{dst.name}.tmp")
        with tmp.open("wb") as fh:
            fh.write(data)
            fh.flush()
        try:
            os.replace(tmp, dst)
        except OSError:
            _safe_unlink(tmp)
            with dst.open("wb") as fh:
                fh.write(data)
                fh.flush()
        return True
    except OSError as exc:
        print(f"[agent-warn] write failed ({dst}): {exc}", flush=True)
        return False


def _fuse_write_json(dst: Path, payload: dict) -> bool:
    raw = (json.dumps(payload, indent=2, ensure_ascii=False) + "\n").encode(
        "utf-8"
    )
    return _fuse_write_bytes(dst, raw)


def _fuse_copy_file(src: Path, dst: Path) -> bool:
    """Copy a local file onto Drive FUSE using copyfile (no metadata ops)."""
    try:
        dst.parent.mkdir(parents=True, exist_ok=True)
        tmp = dst.with_name(f".{dst.name}.tmp")
        shutil.copyfile(src, tmp)
        try:
            os.replace(tmp, dst)
        except OSError:
            _safe_unlink(tmp)
            shutil.copyfile(src, dst)
        return True
    except OSError as exc:
        print(f"[agent-warn] copy failed ({src} -> {dst}): {exc}", flush=True)
        return False


def _fuse_move(src: Path, dst: Path) -> bool:
    """Move a file across Drive FUSE directories safely."""
    try:
        dst.parent.mkdir(parents=True, exist_ok=True)
        try:
            os.replace(src, dst)
            return True
        except OSError:
            shutil.copyfile(src, dst)
            _safe_unlink(src)
            return True
    except OSError as exc:
        print(f"[agent-warn] move failed ({src} -> {dst}): {exc}", flush=True)
        return False


def _query_gpu_stats() -> dict:
    if os.environ.get("CUDA_VISIBLE_DEVICES") == "":
        return {"available": False, "reason": "CUDA_VISIBLE_DEVICES empty"}
    cmd = [
        "nvidia-smi",
        "--query-gpu=name,memory.used,memory.total,utilization.gpu,"
        "temperature.gpu,driver_version",
        "--format=csv,noheader,nounits",
    ]
    try:
        out = subprocess.check_output(
            cmd, text=True, stderr=subprocess.DEVNULL, timeout=5
        ).strip()
        if not out:
            return {"available": False}
        gpus = []
        for line in out.splitlines():
            parts = [p.strip() for p in line.split(",")]
            if len(parts) < 5:
                continue
            item = {
                "name": parts[0],
                "vram_used_mib": int(float(parts[1])),
                "vram_total_mib": int(float(parts[2])),
                "gpu_util_pct": int(float(parts[3])),
                "temp_c": int(float(parts[4])),
            }
            if len(parts) >= 6:
                item["driver_version"] = parts[5]
            gpus.append(item)
        if not gpus:
            return {"available": False}
        primary = dict(gpus[0])
        primary["available"] = True
        if len(gpus) > 1:
            primary["all_gpus"] = gpus
        return primary
    except Exception as exc:
        return {"available": False, "error": str(exc)}


def _query_disk_free_gib(path: Path) -> float | None:
    target = path if path.exists() else Path("/")
    try:
        usage = shutil.disk_usage(target)
        return round(usage.free / (1024**3), 2)
    except OSError:
        return None


def _bundle_sig(archive: Path) -> str | None:
    try:
        st = archive.stat()
        return f"{st.st_size}_{int(st.st_mtime)}"
    except OSError:
        return None


def _read_markers(marker_dir: Path) -> dict[str, str]:
    markers: dict[str, str] = {}
    if not marker_dir.is_dir():
        return markers
    try:
        for entry in sorted(marker_dir.glob("*.sig")):
            key = entry.name[:-4]
            try:
                markers[key] = entry.read_text(encoding="utf-8").strip()
            except OSError:
                continue
    except OSError:
        pass
    return markers


def _extract_archive(archive: Path, dst_root: Path) -> None:
    name = archive.name.lower()
    if name.endswith((".tar.gz", ".tgz")):
        cmd = ["tar", "-xzf", str(archive), "-C", str(dst_root)]
    elif name.endswith(".tar.bz2"):
        cmd = ["tar", "-xjf", str(archive), "-C", str(dst_root)]
    elif name.endswith(".tar.xz"):
        cmd = ["tar", "-xJf", str(archive), "-C", str(dst_root)]
    elif name.endswith(".tar"):
        cmd = ["tar", "-xf", str(archive), "-C", str(dst_root)]
    else:
        raise ValueError(f"Unsupported archive format: {archive.name}")
    subprocess.run(cmd, check=True)


def _refresh_bundles(
    bundle_dir: Path, work_root: Path, globs: list[str]
) -> list[str]:
    """Auto-extract updated bundle archives into work_root."""
    if not globs:
        return []
    _safe_mkdir(work_root)
    marker_dir = work_root / ".colab_bundle_markers"
    _safe_mkdir(marker_dir)

    candidates: list[Path] = []
    seen: set[Path] = set()
    try:
        if bundle_dir.is_dir():
            for pattern in globs:
                for p in sorted(bundle_dir.glob(pattern)):
                    if p not in seen and p.is_file():
                        seen.add(p)
                        candidates.append(p)
    except OSError as exc:
        print(f"[agent-warn] bundle scan failed: {exc}", flush=True)
        return []

    updated: list[str] = []
    existing = _read_markers(marker_dir)
    for archive in candidates:
        sig = _bundle_sig(archive)
        if not sig:
            continue
        base = archive.name
        if existing.get(base) == sig:
            continue
        print(
            f"[agent] Extracting updated bundle {base} -> {work_root}",
            flush=True,
        )
        try:
            _extract_archive(archive, work_root)
            (marker_dir / f"{base}.sig").write_text(
                sig + "\n", encoding="utf-8"
            )
            updated.append(base)
        except Exception as exc:
            print(f"[agent-warn] extract failed ({base}): {exc}", flush=True)
    return updated


def _pick_next_job(inbox_dir: Path) -> Path | None:
    try:
        names = sorted(os.listdir(inbox_dir))
    except OSError as exc:
        print(f"[agent-warn] inbox scan failed: {exc}", flush=True)
        return None
    for name in names:
        if name.startswith(".") or name.endswith(".tmp"):
            continue
        if not name.endswith(".sh"):
            continue
        entry = inbox_dir / name
        try:
            if entry.is_file():
                return entry
        except OSError:
            continue
    return None


def _terminate_pgroup(proc: subprocess.Popen, grace_s: float) -> bool:
    """Send SIGTERM to process group, wait up to grace_s, then SIGKILL."""
    try:
        pgid = os.getpgid(proc.pid)
    except ProcessLookupError:
        return True
    try:
        os.killpg(pgid, signal.SIGTERM)
    except ProcessLookupError:
        return True
    deadline = time.monotonic() + grace_s
    while time.monotonic() < deadline:
        if proc.poll() is not None:
            return True
        time.sleep(0.25)
    try:
        os.killpg(pgid, signal.SIGKILL)
    except ProcessLookupError:
        pass
    try:
        proc.wait(timeout=5.0)
    except subprocess.TimeoutExpired:
        pass
    return True


class DriveDaemon:
    """Background Colab daemon polling Drive inbox/control directories."""

    def __init__(
        self,
        *,
        bundle_dir: Path,
        sync_dir: Path,
        work_root: Path,
        bundle_globs: list[str],
        heartbeat_sec: float,
        poll_sec: float,
        log_flush_sec: float,
        stop_grace_sec: float,
        lease_hours: float,
        tz_name: str,
        skip_env_source: bool = False,
        clean_stale_running: bool = True,
    ):
        self.bundle_dir = bundle_dir
        self.sync_dir = sync_dir
        self.work_root = work_root
        self.bundle_globs = bundle_globs
        self.heartbeat_sec = heartbeat_sec
        self.poll_sec = poll_sec
        self.log_flush_sec = log_flush_sec
        self.stop_grace_sec = stop_grace_sec
        self.lease_hours = lease_hours
        self.tz = _resolve_tz(tz_name)
        self.skip_env_source = skip_env_source

        self.agent_dir = self.sync_dir / "agent"
        self.inbox_dir = self.agent_dir / "inbox"
        self.running_dir = self.agent_dir / "running"
        self.done_dir = self.agent_dir / "done"
        self.logs_dir = self.agent_dir / "logs"
        self.control_dir = self.agent_dir / "control"
        self.heartbeat_path = self.agent_dir / "heartbeat.json"

        self.started_dt = _now_dt(self.tz)
        self.started_epoch = time.time()
        self.est_deadline_dt = self.started_dt + timedelta(hours=lease_hours)
        self.started_at = _iso(self.started_dt)
        self.est_deadline_iso = _iso(self.est_deadline_dt)

        self.current_job: str | None = None
        self.current_pid: int | None = None
        self.last_job: dict | None = None
        self.stale_running_cleared: list[str] = []
        self._last_hb_ts = 0.0
        self._stop_requested = False

        for d in (
            self.inbox_dir,
            self.running_dir,
            self.done_dir,
            self.logs_dir,
            self.control_dir,
        ):
            _safe_mkdir(d)

        if clean_stale_running:
            self._clear_stale_running()

    def _clear_stale_running(self) -> None:
        """Archive leftover running/ markers from an earlier VM session."""
        try:
            names = sorted(os.listdir(self.running_dir))
        except OSError:
            return
        for name in names:
            if name.startswith(".") or not name.endswith(".sh"):
                continue
            stale = self.running_dir / name
            marker = self.done_dir / f"{name}.interrupted.json"
            payload = {
                "job": name,
                "status": "interrupted_prior_vm",
                "cleared_at": _iso(_now_dt(self.tz)),
                "cleared_by_daemon_pid": os.getpid(),
                "daemon_started_at": self.started_at,
            }
            _fuse_write_json(marker, payload)
            _safe_unlink(stale)
            self.stale_running_cleared.append(name)
            print(
                f"[agent] Cleared stale running/ marker from prior VM: {name}",
                flush=True,
            )

    def write_heartbeat(self, *, force: bool = False) -> None:
        now_mono = time.monotonic()
        if not force and (now_mono - self._last_hb_ts) < self.heartbeat_sec:
            return
        self._last_hb_ts = now_mono
        now_dt = _now_dt(self.tz)
        uptime_s = max(0, int(time.time() - self.started_epoch))
        lease_rem_s = max(0, int((self.lease_hours * 3600) - uptime_s))
        marker_dir = self.work_root / ".colab_bundle_markers"
        disk_roots = [Path("/content")] if Path("/content").exists() else []
        disk_roots.append(Path("/"))
        disk_map: dict[str, float | None] = {}
        for root in disk_roots:
            key = str(root)
            if key not in disk_map:
                disk_map[key] = _query_disk_free_gib(root)

        payload = {
            "schema_version": 2,
            "updated_at": _iso(now_dt),
            "daemon_started_at": self.started_at,
            "daemon_started_epoch": int(self.started_epoch),
            "uptime_sec": uptime_s,
            "est_24h_deadline_iso": self.est_deadline_iso,
            "lease_remaining_sec": lease_rem_s,
            "daemon_pid": os.getpid(),
            "hostname": socket.gethostname(),
            "python_version": platform.python_version(),
            "state": "running" if self.current_job else "idle",
            "current_job": self.current_job,
            "current_job_pid": self.current_pid,
            "last_job": self.last_job,
            "stale_running_cleared": self.stale_running_cleared,
            "gpu": _query_gpu_stats(),
            "disk_free_gib": disk_map,
            "applied_bundles": _read_markers(marker_dir),
            "work_root": str(self.work_root),
            "bundle_dir": str(self.bundle_dir),
            "sync_dir": str(self.sync_dir),
        }
        _fuse_write_json(self.heartbeat_path, payload)

    def _check_reload_control(self) -> None:
        if _fuse_dir_contains(self.control_dir, "RELOAD_CODE"):
            print("[agent] control/RELOAD_CODE detected.", flush=True)
            _refresh_bundles(
                self.bundle_dir, self.work_root, self.bundle_globs
            )
            _safe_unlink(self.control_dir / "RELOAD_CODE")
            self.write_heartbeat(force=True)

    def _check_exit_control(self) -> bool:
        if _fuse_dir_contains(self.control_dir, "EXIT_DAEMON"):
            print("[agent] control/EXIT_DAEMON detected; exiting.", flush=True)
            _safe_unlink(self.control_dir / "EXIT_DAEMON")
            return True
        return False

    def _run_job(self, inbox_script: Path) -> None:
        job_name = inbox_script.name
        running_script = self.running_dir / job_name
        local_script = Path("/tmp") / f"colab_job_script_{job_name}"
        local_log = Path("/tmp") / f"colab_job_{job_name}.log"
        drive_log = self.logs_dir / f"{job_name}.log"
        done_json = self.done_dir / f"{job_name}.json"

        # Auto-refresh watched bundles before launching each job.
        _refresh_bundles(self.bundle_dir, self.work_root, self.bundle_globs)

        # Copy script locally first so Drive FUSE hiccups cannot break bash.
        try:
            shutil.copyfile(inbox_script, local_script)
        except OSError as exc:
            print(
                f"[agent-warn] failed reading {inbox_script}: {exc}",
                flush=True,
            )
            return

        if not _fuse_move(inbox_script, running_script):
            return

        started_iso = _iso(_now_dt(self.tz))
        t0 = time.monotonic()
        env_script = self.work_root / ".colab_env.sh"
        if not self.skip_env_source and env_script.is_file():
            bash_cmd = (
                f"set -euo pipefail; "
                f'source "{env_script}"; '
                f'bash "{local_script}"'
            )
        else:
            bash_cmd = f'set -euo pipefail; bash "{local_script}"'

        print(f"[agent] Starting job {job_name}", flush=True)
        stopped_by_control = False
        exit_code = -1
        last_flush_ts = 0.0
        last_log_size = -1

        job_env = {
            **os.environ,
            "BUNDLE_DIR": str(self.bundle_dir),
            "SYNC_DIR": str(self.sync_dir),
            "COLAB_BUNDLE_DIR": str(self.bundle_dir),
            "COLAB_SYNC_DIR": str(self.sync_dir),
            "COLAB_WORK_ROOT": str(self.work_root),
            "COLAB_JOB_NAME": job_name,
            "COLAB_DAEMON_STARTED_AT": self.started_at,
            "COLAB_EST_24H_DEADLINE": self.est_deadline_iso,
        }
        cwd = str(self.work_root if self.work_root.is_dir() else Path("/tmp"))

        with local_log.open("wb") as log_fh:
            proc = subprocess.Popen(
                ["bash", "-lc", bash_cmd],
                stdout=log_fh,
                stderr=subprocess.STDOUT,
                start_new_session=True,
                env=job_env,
                cwd=cwd,
            )
            self.current_job = job_name
            self.current_pid = proc.pid
            self.write_heartbeat(force=True)

            while True:
                rc = proc.poll()
                now = time.monotonic()

                if (now - last_flush_ts) >= self.log_flush_sec:
                    last_flush_ts = now
                    try:
                        sz = local_log.stat().st_size
                    except OSError:
                        sz = -1
                    if sz != last_log_size:
                        if _fuse_copy_file(local_log, drive_log):
                            last_log_size = sz

                self.write_heartbeat(force=False)

                if rc is not None:
                    exit_code = int(rc)
                    break

                want_stop = _fuse_dir_contains(
                    self.control_dir, "STOP_CURRENT"
                )
                if want_stop or self._stop_requested:
                    stopped_by_control = True
                    print(
                        f"[agent] Stopping job {job_name} (pid={proc.pid})",
                        flush=True,
                    )
                    _terminate_pgroup(proc, self.stop_grace_sec)
                    exit_code = (
                        int(proc.returncode)
                        if proc.returncode is not None
                        else -15
                    )
                    if want_stop:
                        _safe_unlink(self.control_dir / "STOP_CURRENT")
                    break

                time.sleep(min(self.poll_sec, 5.0))

        _fuse_copy_file(local_log, drive_log)
        finished_iso = _iso(_now_dt(self.tz))
        duration_s = round(time.monotonic() - t0, 2)
        summary = {
            "job": job_name,
            "exit_code": exit_code,
            "stopped_by_control": stopped_by_control,
            "started_at": started_iso,
            "finished_at": finished_iso,
            "duration_s": duration_s,
            "log_file": str(drive_log),
        }
        _fuse_write_json(done_json, summary)
        _safe_unlink(running_script)
        _safe_unlink(local_script)

        self.last_job = summary
        self.current_job = None
        self.current_pid = None
        self.write_heartbeat(force=True)
        print(
            f"[agent] Finished job {job_name} rc={exit_code} "
            f"stopped={stopped_by_control} ({duration_s}s)",
            flush=True,
        )

    def serve_forever(self) -> None:
        def _handle_sig(_signum, _frame) -> None:
            self._stop_requested = True

        signal.signal(signal.SIGTERM, _handle_sig)
        signal.signal(signal.SIGINT, _handle_sig)

        print(
            f"[agent] Online pid={os.getpid()} sync={self.sync_dir} "
            f"bundle={self.bundle_dir} work={self.work_root} "
            f"est_24h_deadline={self.est_deadline_iso}",
            flush=True,
        )
        self.write_heartbeat(force=True)

        while not self._stop_requested:
            if self._check_exit_control():
                break
            self._check_reload_control()
            job = _pick_next_job(self.inbox_dir)
            if job is not None:
                self._run_job(job)
                continue
            self.write_heartbeat(force=False)
            time.sleep(self.poll_sec)

        self.write_heartbeat(force=True)
        print("[agent] Shutdown complete.", flush=True)


def main() -> None:
    default_root = os.environ.get("COLAB_DRIVE_ROOT", "Colab_TakeOver")
    default_base = f"/content/drive/MyDrive/{default_root}"

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--bundle-dir",
        type=Path,
        default=Path(os.environ.get("BUNDLE_DIR", f"{default_base}/bundles")),
    )
    parser.add_argument(
        "--sync-dir",
        type=Path,
        default=Path(os.environ.get("SYNC_DIR", f"{default_base}/sync")),
    )
    parser.add_argument(
        "--work-root",
        type=Path,
        default=Path(os.environ.get("COLAB_WORK_ROOT", "/content/workspace")),
        help="Local workspace root on the Colab VM.",
    )
    parser.add_argument(
        "--bundle-glob",
        action="append",
        dest="bundle_globs",
        default=None,
        help=(
            "Glob pattern(s) inside --bundle-dir to auto-extract when changed "
            "(repeatable; defaults to bundle_01*.tar* and bundle_03*.tar*)."
        ),
    )
    parser.add_argument(
        "--no-auto-bundles",
        action="store_true",
        help="Disable automatic extraction of watched bundles.",
    )
    parser.add_argument("--heartbeat-sec", type=float, default=20.0)
    parser.add_argument("--poll-sec", type=float, default=5.0)
    parser.add_argument("--log-flush-sec", type=float, default=15.0)
    parser.add_argument("--stop-grace-sec", type=float, default=30.0)
    parser.add_argument("--lease-hours", type=float, default=24.0)
    parser.add_argument(
        "--tz",
        type=str,
        default=os.environ.get("COLAB_AGENT_TZ", "Asia/Shanghai"),
        help="IANA timezone name for timestamps (default: Asia/Shanghai).",
    )
    parser.add_argument(
        "--skip-env-source",
        action="store_true",
        help="Skip sourcing <work_root>/.colab_env.sh before jobs.",
    )
    parser.add_argument(
        "--keep-stale-running",
        action="store_true",
        help="Do not archive leftover running/*.sh markers on daemon startup.",
    )
    args = parser.parse_args()

    if args.no_auto_bundles:
        globs: list[str] = []
    elif args.bundle_globs:
        globs = args.bundle_globs
    else:
        globs = ["bundle_01*.tar*", "bundle_03*.tar*"]

    daemon = DriveDaemon(
        bundle_dir=args.bundle_dir,
        sync_dir=args.sync_dir,
        work_root=args.work_root,
        bundle_globs=globs,
        heartbeat_sec=args.heartbeat_sec,
        poll_sec=args.poll_sec,
        log_flush_sec=args.log_flush_sec,
        stop_grace_sec=args.stop_grace_sec,
        lease_hours=args.lease_hours,
        tz_name=args.tz,
        skip_env_source=args.skip_env_source,
        clean_stale_running=not args.keep_stale_running,
    )
    daemon.serve_forever()


if __name__ == "__main__":
    main()
