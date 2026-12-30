#!/usr/bin/env python3
"""Visual Chrome CDP controller for connecting a Google Colab GPU runtime.

Supports two visible-browser modes (never headless, so human operators can
handle CAPTCHA or one-time Google sign-in directly in Chrome):

  1. Dedicated Chrome mode (DEFAULT, recommended):
     Launches/reuses a separate visible Chrome instance with its own non-default
     `--user-data-dir` (`~/.local/share/take-over-colab/chrome-profiles/<slot>`)
     and `--remote-debugging-port` (default: 9223).
       - ZERO "Allow remote debugging?" permission popups (official Chrome CDP
         automation path for non-default user-data-dir).
       - ZERO focus-stealing or tab interference with your daily Chrome window.
       - Sign into the Colab Google account once; cookies persist across runs.

  2. Attach-existing mode (`--mode attach`):
     Connects to an already-running Chrome via `DevToolsActivePort` (or
     `--cdp-url`), resolving the Chrome profile directory from `Local State`.

Core state machine:
  - Verifies the Colab page's signed-in Google account matches `--account`.
  - Checks `Manage sessions` and terminates stray/extra sessions so no
    duplicate runtimes burn Compute Units.
  - Selects `--target-gpu` (default: G4) in `Change runtime type` and clicks
    Connect.
  - Rejects GPUs below `--min-tier` (default: A100, so L4/T4 are disconnected
    and retried with G4, while A100/G4/H100 are accepted).
  - Refreshes the page if connection state stays unchanged for >=
    `--stuck-timeout` seconds, then cleans up stray sessions.
  - Detects GPU-unavailable dialogs or CPU / no-accelerator fallbacks ->
    dismisses/disconnects -> waits `--no-gpu-wait` seconds (default: 300s / 5m)
    -> retries repeatedly.
  - Detects interactive CAPTCHA / human verification -> NEVER clicks or
    bypasses; emits bell + desktop notification, pauses automation and stuck
    timer, and waits passively for the user to solve it in Chrome.

Requires: Python 3.10+, `playwright` Python package (no Playwright browser
download needed; drives system Google Chrome over CDP).
"""

from __future__ import annotations

import argparse
import json
import os
import pwd
import re
import shutil
import subprocess
import sys
import time
import urllib.request
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from typing import Any

# GPU tier ranking (higher = stronger). TPU tiers are ranked separately (-1).
GPU_TIER_RANK: dict[str, int] = {
    "CPU": 0,
    "NONE": 0,
    "T4": 1,
    "P100": 1,
    "K80": 1,
    "V100": 2,
    "L4": 2,
    "A100": 3,
    "G4": 4,
    "H100": 5,
}

GPU_RADIO_VALUE: dict[str, str] = {
    "CPU": "",
    "T4": "GPU,T4",
    "L4": "GPU,L4",
    "A100": "GPU,A100",
    "G4": "GPU,G4",
    "H100": "GPU,H100",
}

NO_GPU_DIALOG_RE = re.compile(
    r"(cannot connect to gpu|unable to connect to.*gpu|connect without gpu|"
    r"no gpu.*available|gpu.*unavailable|currently unavailable|due to usage limits|"
    r"unable to assign|can'?t connect to a gpu|switched to.*cpu|"
    r"without a gpu|no accelerator|without accelerator|"
    r"无法连接.*gpu|暂无法连接.*gpu|不使用\s*gpu|无可用\s*gpu|使用限额|资源不足|无加速器)",
    re.I,
)

DOWNGRADE_TOAST_RE = re.compile(
    r"(the selected gpu type was not available|"
    r"g4.*unavailable|a100.*unavailable|h100.*unavailable|"
    r"connect(?:ing|ed)?\s+to\s+(?:a\s+)?(?:l4|t4|cpu)|"
    r"fallback|instead of\s+(?:g4|a100|h100)|"
    r"改为连接|降级|无法分配\s*(?:g4|a100|h100))",
    re.I,
)

BENIGN_DIALOG_RE = re.compile(
    r"(active sessions|change runtime type|hardware accelerator|"
    r"活跃会话|更改运行时类型|硬件加速器|view resources|查看资源)",
    re.I,
)

CONFIRM_DIALOG_RE = re.compile(
    r"(terminate your current session|disconnect and delete|are you sure|"
    r"delete runtime|will lose all|reset.*runtime|"
    r"终止当前会话|断开连接并删除|确定要|删除运行时)",
    re.I,
)

TOO_MANY_SESSIONS_RE = re.compile(
    r"(too many sessions|active sessions.*limit|terminate.*session|"
    r"会话过多|活跃会话.*上限)",
    re.I,
)

CAPTCHA_DIALOG_RE = re.compile(
    r"(verify you are human|i'?m not a robot|complete.*captcha|"
    r"security check|unusual traffic|"
    r"人机身份验证|人机验证|不是机器人|安全验证)",
    re.I,
)

TRANSIENT_PHASE_RE = re.compile(
    r"(connecting|allocating|initializing|reconnecting|busy|authenticating|"
    r"正在连接|正在分配|正在初始化|正在重新连接)",
    re.I,
)

DISCONNECTED_PHASE_RE = re.compile(
    r"(^connect\b|^reconnect\b|^连接|^重新连接)",
    re.I,
)


def _ts() -> str:
    return datetime.now().strftime("%H:%M:%S")


def log(msg: str) -> None:
    print(f"[{_ts()}] {msg}", flush=True)


def notify_user(title: str, body: str) -> None:
    """Alert the human operator via terminal bell and optional notify-send."""
    sys.stdout.write("\a")
    sys.stdout.flush()
    if shutil.which("notify-send"):
        try:
            subprocess.run(
                ["notify-send", "-u", "critical", title, body],
                check=False,
                timeout=3,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
        except Exception:
            pass


def real_user_home() -> Path:
    """Resolve the OS user's real home directory even if $HOME was overridden."""
    try:
        return Path(pwd.getpwuid(os.getuid()).pw_dir)
    except Exception:
        return Path.home()


def default_chrome_user_data_dir() -> Path:
    candidates = [
        real_user_home() / ".config" / "google-chrome",
        Path.home() / ".config" / "google-chrome",
        real_user_home() / ".config" / "chromium",
    ]
    for c in candidates:
        if (c / "Local State").is_file():
            return c
    return candidates[0]


def sanitize_slot_name(raw: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9._-]+", "_", raw.strip().lower()).strip("._-")
    return cleaned or "default"


def default_dedicated_profile_dir(slot: str) -> Path:
    return (
        real_user_home()
        / ".local"
        / "share"
        / "take-over-colab"
        / "chrome-profiles"
        / sanitize_slot_name(slot)
    )


@dataclass(frozen=True)
class ChromeProfileInfo:
    directory: str
    name: str
    email: str
    gaia_name: str


def list_chrome_profiles(user_data_dir: Path) -> list[ChromeProfileInfo]:
    ls_path = user_data_dir / "Local State"
    if not ls_path.is_file():
        return []
    data = json.loads(ls_path.read_text(encoding="utf-8", errors="replace"))
    cache = data.get("profile", {}).get("info_cache", {})
    out: list[ChromeProfileInfo] = []
    for prof_dir, info in sorted(cache.items()):
        out.append(
            ChromeProfileInfo(
                directory=prof_dir,
                name=str(info.get("name") or ""),
                email=str(info.get("user_name") or ""),
                gaia_name=str(info.get("gaia_name") or ""),
            )
        )
    return out


def resolve_chrome_profile(
    user_data_dir: Path,
    *,
    account: str | None = None,
    profile_dir: str | None = None,
) -> ChromeProfileInfo | None:
    profiles = list_chrome_profiles(user_data_dir)
    if profile_dir:
        for p in profiles:
            if p.directory == profile_dir:
                return p
        return ChromeProfileInfo(profile_dir, "", account or "", "")
    if not account:
        return profiles[0] if profiles else None
    needle = account.strip().lower()
    for p in profiles:
        if needle == p.email.lower():
            return p
    for p in profiles:
        hay = " ".join([p.email, p.gaia_name, p.name, p.directory]).lower()
        if needle in hay:
            return p
    return None


def read_cdp_ws_url(user_data_dir: Path, explicit_cdp: str | None = None) -> str:
    if explicit_cdp:
        return explicit_cdp
    port_file = user_data_dir / "DevToolsActivePort"
    if not port_file.is_file():
        raise FileNotFoundError(
            f"Missing {port_file}. Open Chrome with remote debugging enabled "
            "(chrome://inspect/#remote-debugging or --remote-debugging-port=9222)."
        )
    lines = [
        ln.strip()
        for ln in port_file.read_text(encoding="utf-8").splitlines()
        if ln.strip()
    ]
    if len(lines) < 2:
        raise ValueError(f"Malformed DevToolsActivePort file: {port_file}")
    return f"ws://127.0.0.1:{lines[0]}{lines[1]}"


def probe_cdp_http(port: int, timeout_s: float = 1.5) -> str | None:
    """Return webSocketDebuggerUrl if a CDP endpoint is live on 127.0.0.1:<port>."""
    url = f"http://127.0.0.1:{port}/json/version"
    try:
        with urllib.request.urlopen(url, timeout=timeout_s) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            return data.get("webSocketDebuggerUrl") or f"http://127.0.0.1:{port}"
    except Exception:
        return None


def ensure_dedicated_chrome(
    *,
    dedicated_dir: Path,
    port: int,
    chrome_bin: str,
    initial_url: str,
    launch_timeout_s: float = 20.0,
) -> str:
    """Connect to existing dedicated Chrome on `port`, or launch a new visible one."""
    existing = probe_cdp_http(port)
    if existing:
        log(f"[dedicated] Reusing running dedicated Chrome on port {port}.")
        return existing

    dedicated_dir.mkdir(parents=True, exist_ok=True)
    try:
        os.chmod(dedicated_dir, 0o700)
    except OSError:
        pass

    cmd = [
        chrome_bin,
        f"--user-data-dir={dedicated_dir}",
        f"--remote-debugging-port={port}",
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-background-timer-throttling",
        "--disable-backgrounding-occluded-windows",
        "--disable-renderer-backgrounding",
        "--new-window",
        "--window-size=1280,860",
        initial_url,
    ]
    log(
        f"[dedicated] Launching isolated visible Chrome (port={port}, "
        f"user_data_dir={dedicated_dir})..."
    )
    subprocess.Popen(
        cmd,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        start_new_session=True,
    )
    deadline = time.monotonic() + launch_timeout_s
    while time.monotonic() < deadline:
        ws = probe_cdp_http(port, timeout_s=1.0)
        if ws:
            log(f"[dedicated] Dedicated Chrome CDP ready on port {port}.")
            return ws
        time.sleep(0.4)
    raise TimeoutError(
        f"Dedicated Chrome failed to expose CDP on 127.0.0.1:{port} within {launch_timeout_s}s."
    )


def parse_gpu_tier(text: str) -> str | None:
    """Extract normalized Colab accelerator tier from UI label text."""
    if not text:
        return None
    up = text.upper()
    for tier in ("H100", "G4", "A100", "L4", "T4", "V100", "P100", "K80"):
        if re.search(rf"(?<![A-Z0-9]){tier}(?![A-Z0-9])", up):
            return tier
    if "TPU" in up or "V6E" in up or "V5E" in up or "V2-8" in up:
        return "TPU"
    if "PYTHON" in up or "CPU" in up or "NO ACCELERATOR" in up or "无加速器" in text:
        return "CPU"
    return None


def is_gpu_acceptable(
    gpu: str | None, *, min_tier: str = "A100", accept_gpus: set[str] | None = None
) -> bool:
    if not gpu:
        return False
    g = gpu.upper()
    if accept_gpus is not None:
        return g in accept_gpus
    rank = GPU_TIER_RANK.get(g, -1)
    min_rank = GPU_TIER_RANK.get(min_tier.upper(), 3)
    return rank >= min_rank


def extract_colab_file_id(url: str) -> str | None:
    m = re.search(r"colab\.research\.google\.com/drive/([A-Za-z0-9_-]+)", url)
    return m.group(1) if m else None


def is_colab_notebook_url(url: str) -> bool:
    """Return True when URL points to an actual opened Colab notebook (not the landing page)."""
    return bool(
        re.search(
            r"colab\.research\.google\.com/(drive|github|gist)/[^/?#]+",
            url or "",
            re.I,
        )
    )


class ColabBrowserController:
    """Drives a single visible Colab notebook tab over Playwright CDP without stealing focus."""

    def __init__(
        self,
        page: Any,
        *,
        target_url: str,
        expected_account: str | None,
        target_gpu: str = "G4",
        min_tier: str = "A100",
        accept_gpus: set[str] | None = None,
        stuck_timeout_sec: float = 0.0,
        no_gpu_wait_sec: float = 300.0,
        connect_poll_sec: float = 1.0,
        max_attempts: int = 0,
        run_handoff: bool = False,
        bring_to_front: bool = False,
    ):
        self.page = page
        self.target_url = target_url
        self.expected_account = expected_account
        self.target_gpu = target_gpu.upper()
        self.min_tier = min_tier.upper()
        self.accept_gpus = accept_gpus
        self.stuck_timeout_sec = stuck_timeout_sec
        self.no_gpu_wait_sec = no_gpu_wait_sec
        self.connect_poll_sec = connect_poll_sec
        self.max_attempts = max_attempts
        self.run_handoff = run_handoff
        self.bring_to_front = bring_to_front

        self.page.on("dialog", self._on_native_dialog)

    def _on_native_dialog(self, dialog: Any) -> None:
        try:
            log(f"[native-dialog] Accepting browser dialog ({dialog.type}): {dialog.message[:80]}")
            dialog.accept()
        except Exception:
            pass

    def read_signed_in_account(self) -> str:
        """Read top-right Google Account aria-label (empty string if not signed in)."""
        try:
            return self.page.evaluate(
                """() => {
                    const sels = [
                        'a[role="button"][aria-label*="Google Account"]',
                        'a[role="button"][aria-label*="Google 账号"]',
                        'a[role="button"][aria-label*="Google 账户"]',
                        'a[aria-label*="@"]',
                    ];
                    for (const s of sels) {
                        const el = document.querySelector(s);
                        if (el) return el.getAttribute('aria-label') || '';
                    }
                    return '';
                }"""
            )
        except Exception:
            return ""

    def wait_for_signed_in_colab(self, timeout_s: float = 600.0) -> str:
        """Wait for Colab to load; if signed out, pause passively for one-time user login."""
        notified = False
        deadline = time.monotonic() + timeout_s
        while time.monotonic() < deadline:
            url = self.page.url or ""
            on_google_login = "accounts.google.com" in url
            has_colab_btn = False
            if "colab.research.google.com" in url:
                try:
                    has_colab_btn = bool(
                        self.page.evaluate(
                            "() => Boolean(document.querySelector('colab-connect-button'))"
                        )
                    )
                except Exception:
                    has_colab_btn = False

            aria = self.read_signed_in_account() if has_colab_btn else ""
            signed_in_ok = False
            if has_colab_btn and aria:
                if not self.expected_account:
                    signed_in_ok = True
                elif self.expected_account.strip().lower() in aria.lower():
                    signed_in_ok = True
                else:
                    raise RuntimeError(
                        f"Account safety mismatch! Expected '{self.expected_account}', "
                        f"but Colab tab is signed in as: {aria!r}"
                    )

            if signed_in_ok:
                return aria

            if not notified and (on_google_login or (has_colab_btn and not aria)):
                notified = True
                acct_hint = self.expected_account or "your Colab Google account"
                log(
                    f"[login] Waiting for one-time manual Google sign-in ({acct_hint}) "
                    "in the dedicated Chrome window..."
                )
                notify_user(
                    "Colab Sign-In Needed (One-Time)",
                    f"Please sign into {acct_hint} in the dedicated Colab Chrome window.",
                )
            time.sleep(1.5)
        raise TimeoutError(
            f"Timed out after {timeout_s}s waiting for signed-in Colab notebook."
        )

    def detect_captcha(self) -> str | None:
        """Detect an interactive visible CAPTCHA (ignoring invisible badges)."""
        return self.page.evaluate(
            """(reSrc) => {
                const rx = new RegExp(reSrc, 'i');
                for (const fr of document.querySelectorAll('iframe')) {
                    const src = (fr.src || '').toLowerCase();
                    if (
                        src.includes('recaptcha/api2/bframe') ||
                        src.includes('recaptcha/enterprise/bframe') ||
                        src.includes('hcaptcha.com/captcha') ||
                        src.includes('challenges.cloudflare.com')
                    ) {
                        const r = fr.getBoundingClientRect();
                        const st = window.getComputedStyle(fr);
                        const parentSt = fr.parentElement ? window.getComputedStyle(fr.parentElement) : null;
                        const hidden = (
                            st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity) === 0 ||
                            (parentSt && (parentSt.display === 'none' || parentSt.visibility === 'hidden' || parseFloat(parentSt.opacity) === 0))
                        );
                        if (!hidden && r.width > 80 && r.height > 80 && r.bottom > 0 && r.top < window.innerHeight) {
                            return 'Visible CAPTCHA challenge iframe: ' + src.slice(0, 80);
                        }
                    }
                    if (src.includes('recaptcha/api2/anchor') && !src.includes('size=invisible')) {
                        const r = fr.getBoundingClientRect();
                        if (r.width > 120 && r.height > 40 && r.bottom > 0 && r.top < window.innerHeight) {
                            return 'Visible reCAPTCHA checkbox iframe';
                        }
                    }
                }
                function walkDlgs(root, depth) {
                    if (!root || depth > 8) return null;
                    for (const d of root.querySelectorAll('dialog[open]')) {
                        const r = d.getBoundingClientRect();
                        if (r.width > 50 && r.height > 50) {
                            const host = d.getRootNode().host || d;
                            const txt = (host.innerText || d.innerText || '').trim();
                            if (rx.test(txt)) {
                                return 'CAPTCHA dialog: ' + txt.replace(/\\s+/g, ' ').slice(0, 120);
                            }
                        }
                    }
                    for (const el of root.querySelectorAll('*')) {
                        if (el.shadowRoot) {
                            const hit = walkDlgs(el.shadowRoot, depth + 1);
                            if (hit) return hit;
                        }
                    }
                    return null;
                }
                return walkDlgs(document, 0);
            }""",
            CAPTCHA_DIALOG_RE.pattern,
        )

    def pause_if_captcha(self) -> bool:
        """If CAPTCHA is visible, alert user and wait passively without touching it."""
        reason = self.detect_captcha()
        if not reason:
            return False
        log(f"[CAPTCHA] {reason}")
        log(
            "[CAPTCHA] Automation PAUSED (never clicks/bypasses CAPTCHA). "
            "Please open the Colab Chrome window and solve it manually..."
        )
        notify_user(
            "Colab CAPTCHA Required",
            "Human verification detected in Colab. Please solve it in the Colab Chrome window.",
        )
        if self.bring_to_front:
            try:
                self.page.bring_to_front()
            except Exception:
                pass
        while True:
            time.sleep(2.0)
            if not self.detect_captcha():
                log("[CAPTCHA] Challenge cleared by user; resuming automation.")
                time.sleep(1.0)
                return True

    def read_open_dialogs(self) -> list[dict[str, Any]]:
        """Read all currently visible dialogs (md-dialog uses shadow dialog[open] + slotted host)."""
        return self.page.evaluate(
            """() => {
                const out = [];
                const seen = new Set();
                function walk(root, depth) {
                    if (!root || depth > 8) return;
                    for (const d of root.querySelectorAll('dialog[open]')) {
                        const r = d.getBoundingClientRect();
                        if (r.width < 30 || r.height < 30) continue;
                        const host = d.getRootNode().host || d;
                        if (seen.has(host)) continue;
                        seen.add(host);
                        const aria = (host.getAttribute && host.getAttribute('aria-label')) || d.getAttribute('aria-label') || '';
                        if (aria === 'Comments') continue;
                        const txt = (host.innerText || d.innerText || '').trim().replace(/\\s+/g, ' ');
                        if (!txt) continue;
                        const btns = [];
                        function findBtns(r2, d2) {
                            if (!r2 || d2 > 6) return;
                            for (const b of r2.querySelectorAll('md-filled-button, md-text-button, md-outlined-button, mwc-button, button')) {
                                const br = b.getBoundingClientRect();
                                if (br.width > 10 && br.height > 10) {
                                    const bt = (b.innerText || b.textContent || '').trim().replace(/\\s+/g, ' ');
                                    if (bt) {
                                        btns.push({
                                            tag: b.tagName.toLowerCase(),
                                            id: b.id || '',
                                            val: b.getAttribute('value') || '',
                                            txt: bt,
                                            x: Math.round(br.x + br.width / 2),
                                            y: Math.round(br.y + br.height / 2),
                                        });
                                    }
                                }
                                if (b.shadowRoot) findBtns(b.shadowRoot, d2 + 1);
                            }
                        }
                        findBtns(host, 0);
                        if (host.shadowRoot) findBtns(host.shadowRoot, 1);
                        out.push({
                            tag: host.tagName.toLowerCase(),
                            txt: txt.slice(0, 600),
                            buttons: btns,
                        });
                    }
                    for (const el of root.querySelectorAll('*')) {
                        if (el.shadowRoot) walk(el.shadowRoot, depth + 1);
                    }
                }
                walk(document, 0);
                return out;
            }"""
        )

    def read_toasts(self) -> list[str]:
        """Read bottom-left / global toast & snackbar notifications (e.g. G4 unavailable / downgrade)."""
        try:
            return self.page.evaluate(
                """() => {
                    const out = [];
                    const seen = new Set();
                    function walk(root, depth) {
                        if (!root || depth > 8) return;
                        const sels = [
                            'colab-toast', 'paper-toast', 'mwc-snackbar', 'md-snackbar',
                            '[role="alert"]', '[role="status"]', '.toast', '.snackbar',
                            'colab-notification', 'colab-banner',
                        ];
                        for (const el of root.querySelectorAll(sels.join(','))) {
                            const r = el.getBoundingClientRect();
                            if (r.width < 40 || r.height < 16) continue;
                            // Ignore the bottom status bar itself
                            if (el.tagName.toLowerCase() === 'colab-status-bar') continue;
                            const txt = (el.innerText || el.textContent || '').trim().replace(/\\s+/g, ' ');
                            if (txt && txt.length >= 6 && !seen.has(txt)) {
                                seen.add(txt);
                                out.push(txt.slice(0, 300));
                            }
                        }
                        for (const el of root.querySelectorAll('*')) {
                            if (el.shadowRoot) walk(el.shadowRoot, depth + 1);
                        }
                    }
                    walk(document, 0);
                    return out;
                }"""
            )
        except Exception:
            return []

    def _dom_click_or_mouse(self, x: int, y: int) -> None:
        """Click via coordinate in the isolated window without calling bring_to_front."""
        self.page.mouse.click(x, y)

    def pause_for_unknown_dialog(self, txt: str) -> None:
        """Hand any unrecognized modal dialog to the human operator and wait until dismissed."""
        snippet = txt[:220]
        log(f"[REVIEW-NEEDED] Unrecognized modal dialog detected: {snippet}")
        log(
            "[REVIEW-NEEDED] Automation PAUSED so you can inspect/handle it in the "
            "Colab Chrome window; will resume automatically once the dialog closes."
        )
        notify_user(
            "Colab Exception — Manual Review Needed",
            snippet[:140],
        )
        while True:
            time.sleep(2.0)
            still_open = any(
                d["txt"][:120] == txt[:120] for d in self.read_open_dialogs()
            )
            if not still_open:
                log("[REVIEW-NEEDED] Dialog closed by user; resuming automation.")
                time.sleep(1.0)
                return

    def handle_blocking_dialogs(self) -> str | None:
        """Inspect open dialogs (topmost first); return event kind or None."""
        if self.pause_if_captcha():
            return "captcha_cleared"
        dialogs = self.read_open_dialogs()
        for d in reversed(dialogs):
            txt = d["txt"]
            if CAPTCHA_DIALOG_RE.search(txt):
                self.pause_if_captcha()
                return "captcha_cleared"
            if NO_GPU_DIALOG_RE.search(txt):
                log(f"[dialog:no-gpu] Detected GPU unavailable dialog: {txt[:180]}")
                clicked = False
                for b in d["buttons"]:
                    if re.search(r"^(close|cancel|dismiss|关闭|取消)$", b["txt"], re.I):
                        self._dom_click_or_mouse(b["x"], b["y"])
                        clicked = True
                        break
                if not clicked:
                    self.page.keyboard.press("Escape")
                time.sleep(0.5)
                return "no_gpu"
            if TOO_MANY_SESSIONS_RE.search(txt):
                log(f"[dialog:sessions] Too many active sessions: {txt[:180]}")
                self.page.keyboard.press("Escape")
                time.sleep(0.4)
                return "too_many_sessions"
            if CONFIRM_DIALOG_RE.search(txt):
                log(f"[dialog:confirm] Confirming runtime change/disconnect: {txt[:140]}")
                for b in d["buttons"]:
                    if b["val"] == "ok" or re.search(
                        r"^(yes|ok|confirm|save|delete|terminate|是|确定|确认|保存)$",
                        b["txt"],
                        re.I,
                    ):
                        self._dom_click_or_mouse(b["x"], b["y"])
                        time.sleep(0.6)
                        return "confirmed"
            if not BENIGN_DIALOG_RE.search(txt):
                self.pause_for_unknown_dialog(txt)
                return "user_reviewed"
        return None

    def read_connection_state(self) -> dict[str, Any]:
        """Inspect colab-connect-button and bottom-right colab-status-bar / #runtime-options."""
        state = self.page.evaluate(
            """() => {
                function deepQuery(root, sel) {
                    const hit = root.querySelector(sel);
                    if (hit) return hit;
                    for (const el of root.querySelectorAll('*')) {
                        if (el.shadowRoot) {
                            const sub = deepQuery(el.shadowRoot, sel);
                            if (sub) return sub;
                        }
                    }
                    return null;
                }
                const cb = deepQuery(document, 'colab-connect-button');
                let icon = '';
                let btnText = '';
                let hasRamDisk = false;
                if (cb && cb.shadowRoot) {
                    const ic = cb.shadowRoot.querySelector('#connect-icon');
                    if (ic) icon = (ic.innerText || ic.textContent || '').trim();
                    const btn = cb.shadowRoot.querySelector('#connect');
                    if (btn) btnText = (btn.innerText || btn.textContent || '').trim().replace(/\\s+/g, ' ');
                    const full = (cb.shadowRoot.textContent || '');
                    hasRamDisk = /RAM|Disk|内存|磁盘/i.test(full);
                }
                const rtBtn = deepQuery(document, '#runtime-options');
                const runtimeLabel = rtBtn ? (rtBtn.innerText || rtBtn.textContent || '').trim().replace(/\\s+/g, ' ') : '';
                const sb = document.querySelector('colab-status-bar');
                let statusBarText = '';
                if (sb) {
                    statusBarText = (sb.innerText || sb.textContent || '').trim().replace(/\\s+/g, ' ');
                }
                return {
                    icon,
                    btnText,
                    hasRamDisk,
                    runtimeLabel,
                    statusBarText,
                };
            }"""
        )
        icon = state["icon"]
        btn_text = state["btnText"]
        rt_label = state["runtimeLabel"]
        sb_text = state["statusBarText"]
        # Extract bottom-right status hint (e.g. "Allocating runtime", "Initializing", "dns G4 (Python 3)")
        rt_hint = rt_label
        if not rt_hint and sb_text:
            for pat in (
                r"(Allocating runtime|Initializing|Connecting|Reconnecting|Busy|Connected|"
                r"正在分配运行时|正在初始化|正在连接|已连接)",
            ):
                m = re.search(pat, sb_text, re.I)
                if m:
                    rt_hint = m.group(1)
                    break

        gpu = parse_gpu_tier(rt_label) or parse_gpu_tier(btn_text)

        if icon == "done" or (
            state["hasRamDisk"]
            and not TRANSIENT_PHASE_RE.search(btn_text)
            and not DISCONNECTED_PHASE_RE.search(btn_text)
        ):
            phase = "connected"
        elif (
            icon == "more_horiz"
            or TRANSIENT_PHASE_RE.search(btn_text)
            or TRANSIENT_PHASE_RE.search(rt_hint)
        ):
            phase = f"connecting:{btn_text or icon}:{rt_hint}"
        elif DISCONNECTED_PHASE_RE.search(btn_text):
            phase = "disconnected"
        else:
            phase = f"unknown:{btn_text or icon}:{rt_hint}"

        return {
            "phase": phase,
            "connected": phase == "connected",
            "connecting": phase.startswith("connecting:"),
            "disconnected": phase == "disconnected",
            "icon": icon,
            "btn_text": btn_text,
            "runtime_label": rt_label,
            "status_hint": rt_hint,
            "gpu": gpu,
        }

    def _open_connect_dropdown(self) -> list[dict[str, Any]]:
        self.page.keyboard.press("Escape")
        time.sleep(0.2)
        clicked = self.page.evaluate(
            """() => {
                const cb = document.querySelector('colab-connect-button');
                if (!cb || !cb.shadowRoot) return false;
                const dd = cb.shadowRoot.querySelector('#connect-dropdown');
                if (!dd) return false;
                dd.click();
                return true;
            }"""
        )
        if not clicked:
            self.page.locator("colab-connect-button #connect-dropdown").click()
        time.sleep(0.6)
        return self.page.evaluate(
            """() => {
                const items = [];
                for (const el of document.querySelectorAll('[role="menuitem"]')) {
                    const r = el.getBoundingClientRect();
                    if (r.width > 20 && r.height > 10 && r.x > window.innerWidth * 0.4) {
                        items.push({
                            txt: (el.innerText || '').trim().replace(/\\s+/g, ' '),
                            disabled: el.getAttribute('aria-disabled') === 'true',
                            x: Math.round(r.x + r.width / 2),
                            y: Math.round(r.y + r.height / 2),
                        });
                    }
                }
                return items;
            }"""
        )

    def _click_dropdown_item(self, pattern: str) -> bool:
        items = self._open_connect_dropdown()
        rx = re.compile(pattern, re.I)
        for it in items:
            if not it["disabled"] and rx.search(it["txt"]):
                self.page.mouse.click(it["x"], it["y"])
                time.sleep(0.6)
                return True
        self.page.keyboard.press("Escape")
        return False

    def inspect_and_clean_sessions(self, *, keep_current: bool) -> dict[str, Any]:
        """Open Manage sessions, inspect all active sessions, and close extras."""
        log(f"[sessions] Checking Manage sessions (keep_current={keep_current})...")
        opened = self._click_dropdown_item(r"(Manage sessions|管理会话)")
        if not opened:
            self.page.locator("#runtime-menu-button").click()
            time.sleep(0.4)
            loc = self.page.locator('[role="menuitem"]').filter(
                has_text=re.compile(r"(Manage sessions|管理会话)", re.I)
            )
            if loc.count() > 0:
                loc.first.click()
                opened = True
            else:
                self.page.keyboard.press("Escape")
        if not opened:
            log("[sessions-warn] Could not open Manage sessions dialog.")
            return {"opened": False, "sessions": [], "terminated": 0}

        time.sleep(1.5)
        terminated = 0

        def _read_rows() -> list[dict[str, Any]]:
            return self.page.evaluate(
                """() => {
                    const host = document.querySelector('colab-sessions-dialog');
                    if (!host || !host.shadowRoot) return [];
                    const rows = [];
                    const sessions = host.shadowRoot.querySelectorAll('colab-session');
                    sessions.forEach((row, idx) => {
                        const r = row.getBoundingClientRect();
                        if (r.width === 0 || r.height === 0) return;
                        let title = '';
                        let meta = '';
                        if (row.shadowRoot) {
                            const t = row.shadowRoot.querySelector('.session-title');
                            const m = row.shadowRoot.querySelector('.notebook-metadata');
                            title = t ? (t.innerText || '').trim() : '';
                            meta = m ? (m.innerText || '').trim() : '';
                        }
                        const accelEl = row.querySelector('.accel-column');
                        const accel = accelEl ? (accelEl.innerText || '').trim() : '';
                        const termBtn = row.querySelector('md-icon-button');
                        let tx = 0, ty = 0;
                        if (termBtn) {
                            const br = termBtn.getBoundingClientRect();
                            tx = Math.round(br.x + br.width / 2);
                            ty = Math.round(br.y + br.height / 2);
                        }
                        rows.push({
                            idx,
                            title,
                            meta,
                            is_current: /current session|当前会话/i.test(meta),
                            accel,
                            term_x: tx,
                            term_y: ty,
                        });
                    });
                    return rows;
                }"""
            )

        rows = _read_rows()
        log(
            f"[sessions] Active sessions found: {len(rows)} "
            + (
                "["
                + ", ".join(
                    f"{r['title']}({r['accel']}{'*current' if r['is_current'] else ''})"
                    for r in rows
                )
                + "]"
                if rows
                else "[]"
            )
        )

        for _ in range(12):
            rows = _read_rows()
            target_row = None
            for r in rows:
                if keep_current and r["is_current"]:
                    continue
                if r["term_x"] > 0 and r["term_y"] > 0:
                    target_row = r
                    break
            if target_row is None:
                break
            log(
                f"[sessions] Terminating session: {target_row['title']!r} "
                f"(accel={target_row['accel']}, current={target_row['is_current']})"
            )
            self.page.mouse.click(target_row["term_x"], target_row["term_y"])
            terminated += 1
            time.sleep(0.8)
            self.handle_blocking_dialogs()
            time.sleep(0.7)

        remaining = _read_rows()
        close_clicked = self.page.evaluate(
            """() => {
                for (const d of document.querySelectorAll('md-dialog, mwc-dialog')) {
                    if (!d.querySelector('colab-sessions-dialog')) continue;
                    const btns = d.querySelectorAll('md-filled-button, md-text-button');
                    for (const b of btns) {
                        const t = (b.innerText || '').trim();
                        if (/^(close|关闭)$/i.test(t)) {
                            b.click();
                            return true;
                        }
                    }
                }
                return false;
            }"""
        )
        if not close_clicked:
            self.page.keyboard.press("Escape")
        time.sleep(0.5)
        log(f"[sessions] Cleanup done: terminated={terminated}, remaining={len(remaining)}")
        return {"opened": True, "sessions": remaining, "terminated": terminated}

    def disconnect_runtime(self) -> None:
        """Click Disconnect and delete runtime and confirm if prompted."""
        log("[action] Disconnecting and deleting current runtime...")
        ok = self._click_dropdown_item(
            r"(Disconnect and delete runtime|断开连接并删除运行时)"
        )
        if not ok:
            log("[action] Disconnect menu item not active/present (already disconnected).")
            return
        time.sleep(0.6)
        self.handle_blocking_dialogs()
        deadline = time.monotonic() + 12.0
        while time.monotonic() < deadline:
            self.handle_blocking_dialogs()
            st = self.read_connection_state()
            if st["disconnected"]:
                log("[action] Runtime cleanly disconnected.")
                return
            time.sleep(0.5)
        log("[action-warn] Runtime did not show disconnected within 12s after disconnect click.")

    def select_gpu_in_runtime_dialog(self, gpu: str) -> bool:
        """Open Change runtime type, pick target GPU (e.g. G4), and click Save."""
        gpu_up = gpu.upper()
        radio_val = GPU_RADIO_VALUE.get(gpu_up)
        if radio_val is None:
            raise ValueError(f"Unsupported target GPU: {gpu}")

        log(f"[action] Selecting accelerator '{gpu_up}' (value='{radio_val}') in Change runtime type...")
        opened = self._click_dropdown_item(r"(Change runtime type|更改运行时类型)")
        if not opened:
            self.page.locator("#runtime-menu-button").click()
            time.sleep(0.4)
            loc = self.page.locator('[role="menuitem"]').filter(
                has_text=re.compile(r"(Change runtime type|更改运行时类型)", re.I)
            )
            if loc.count() == 0:
                self.page.keyboard.press("Escape")
                log("[action-err] Could not find Change runtime type menu item.")
                return False
            loc.first.click()
            time.sleep(0.8)

        res = self.page.evaluate(
            """(targetVal) => {
                function deepQueryAll(root, sel, acc = []) {
                    if (!root) return acc;
                    for (const el of root.querySelectorAll(sel)) acc.push(el);
                    for (const el of root.querySelectorAll('*')) {
                        if (el.shadowRoot) deepQueryAll(el.shadowRoot, sel, acc);
                    }
                    return acc;
                }
                const radios = deepQueryAll(document, 'mwc-radio[name="accelerator"]');
                let target = radios.find(r => (r.value || r.getAttribute('value') || '') === targetVal);
                if (!target) {
                    return {ok: false, reason: 'radio not found', available: radios.map(r => r.value || r.getAttribute('value'))};
                }
                if (target.disabled || target.getAttribute('aria-disabled') === 'true') {
                    return {ok: false, reason: 'radio disabled (GPU tier unavailable on this account)'};
                }
                const wasChecked = Boolean(target.checked);
                const rr = target.getBoundingClientRect();
                let saveRect = null;
                for (const b of deepQueryAll(document, 'md-filled-button, mwc-button')) {
                    const br = b.getBoundingClientRect();
                    const txt = (b.innerText || '').trim();
                    if (br.width > 10 && br.height > 10 && (b.getAttribute('value') === 'ok' || /^(save|保存)$/i.test(txt))) {
                        saveRect = [Math.round(br.x + br.width / 2), Math.round(br.y + br.height / 2)];
                        break;
                    }
                }
                return {
                    ok: true,
                    wasChecked,
                    radioXY: [Math.round(rr.x + rr.width / 2), Math.round(rr.y + rr.height / 2)],
                    saveXY: saveRect,
                };
            }""",
            radio_val,
        )
        if not res.get("ok"):
            log(f"[action-err] Cannot select {gpu_up}: {res}")
            self.page.keyboard.press("Escape")
            return False

        rx, ry = res["radioXY"]
        if not res["wasChecked"]:
            self.page.mouse.click(rx, ry)
            time.sleep(0.4)
        if res["saveXY"]:
            sx, sy = res["saveXY"]
            self.page.mouse.click(sx, sy)
            time.sleep(0.8)
            self.handle_blocking_dialogs()
        else:
            self.page.keyboard.press("Escape")
            log("[action-err] Save button not found in Change runtime type dialog.")
            return False
        log(f"[action] Saved runtime type '{gpu_up}'.")
        return True

    def click_connect(self) -> bool:
        """Click the top-right Connect button if currently disconnected."""
        st = self.read_connection_state()
        if st["connected"] or st["connecting"]:
            return True
        ok = self.page.evaluate(
            """() => {
                const cb = document.querySelector('colab-connect-button');
                if (!cb || !cb.shadowRoot) return false;
                const btn = cb.shadowRoot.querySelector('#connect');
                if (!btn) return false;
                btn.click();
                return true;
            }"""
        )
        if not ok:
            log("[action-warn] Connect button not visible.")
            return False
        log(f"[action] Clicking top-right Connect ({st['btn_text']!r})...")
        return True

    def reload_notebook(self, reason: str) -> None:
        log(f"[reload] Reloading Colab page ({reason})...")
        self.page.reload(wait_until="domcontentloaded", timeout=30000)
        self.wait_for_signed_in_colab(timeout_s=60.0)
        time.sleep(2.0)
        self.pause_if_captcha()

    def run_first_code_cell(self) -> None:
        """Optionally execute the single handoff code cell after GPU is secured."""
        log("[handoff] Triggering execution of the handoff code cell...")
        clicked = self.page.evaluate(
            """() => {
                const runBtn = document.querySelector('colab-run-button');
                if (!runBtn) return false;
                const r = runBtn.getBoundingClientRect();
                if (r.width > 0 && r.height > 0) {
                    runBtn.click();
                    return true;
                }
                return false;
            }"""
        )
        if clicked:
            log("[handoff] Clicked handoff cell Run button. Approve any Google Drive mount popup if prompted.")
        else:
            log("[handoff-warn] Could not find colab-run-button; run the cell manually in Chrome.")

    def acquire_gpu(self) -> dict[str, Any]:
        """Main state machine loop until an acceptable GPU is connected."""
        acct = self.wait_for_signed_in_colab(timeout_s=600.0)
        log(f"[init] Verified Colab account: {acct.replace(chr(10), ' ')}")
        log(
            f"[init] Target GPU={self.target_gpu}, min_tier={self.min_tier}, "
            f"stuck_timeout={self.stuck_timeout_sec}s, no_gpu_wait={self.no_gpu_wait_sec}s"
        )

        attempt = 0
        sessions_just_cleaned = False
        while True:
            attempt += 1
            if self.max_attempts > 0 and attempt > self.max_attempts:
                raise RuntimeError(
                    f"Reached max attempts ({self.max_attempts}) without acquiring GPU >= {self.min_tier}."
                )
            log(f"================ Attempt #{attempt} ================")

            dlg_event = self.handle_blocking_dialogs()
            if dlg_event == "no_gpu":
                self._wait_no_gpu_cooldown("GPU unavailable dialog at cycle start")
                sessions_just_cleaned = False
                continue

            st = self.read_connection_state()
            log(
                f"[state] phase={st['phase']!r} btn={st['btn_text']!r} "
                f"runtime_label={st['runtime_label']!r} parsed_gpu={st['gpu']!r}"
            )

            # 1. Already connected to an acceptable GPU (>= min_tier)
            if st["connected"] and is_gpu_acceptable(
                st["gpu"], min_tier=self.min_tier, accept_gpus=self.accept_gpus
            ):
                log(f"[SUCCESS] Connected to acceptable GPU: {st['gpu']} ({st['runtime_label']})!")
                self.inspect_and_clean_sessions(keep_current=True)
                if self.run_handoff:
                    self.run_first_code_cell()
                notify_user(
                    f"Colab GPU Ready: {st['gpu']}",
                    f"Connected to {st['gpu']} ({st['runtime_label']}) with clean sessions.",
                )
                return {
                    "gpu": st["gpu"],
                    "runtime_label": st["runtime_label"],
                    "attempts": attempt,
                }

            # 2. Connected to CPU / no accelerator -> 5m cooldown
            if st["connected"] and st["gpu"] == "CPU":
                log("[fallback] Connected to CPU / no accelerator! Disconnecting and waiting cooldown...")
                self.disconnect_runtime()
                self.inspect_and_clean_sessions(keep_current=False)
                self._wait_no_gpu_cooldown("Fallback to CPU / no accelerator")
                sessions_just_cleaned = True
                continue

            # 3. Connected to a GPU below min_tier (e.g. L4 / T4) -> disconnect & retry target GPU
            if st["connected"]:
                log(
                    f"[downgrade] Connected to {st['gpu']} (< {self.min_tier}); "
                    f"disconnecting and re-selecting {self.target_gpu}..."
                )
                self.disconnect_runtime()
                self.inspect_and_clean_sessions(keep_current=False)
                sessions_just_cleaned = True

            # 4. Already connecting -> monitor / refresh if stuck
            elif st["connecting"]:
                outcome = self._wait_for_connection_result()
                if outcome == "reloaded":
                    st_after = self.read_connection_state()
                    keep = st_after["connected"] and is_gpu_acceptable(
                        st_after["gpu"], min_tier=self.min_tier, accept_gpus=self.accept_gpus
                    )
                    self.inspect_and_clean_sessions(keep_current=keep)
                    sessions_just_cleaned = True
                elif outcome == "no_gpu":
                    self.disconnect_runtime()
                    self.inspect_and_clean_sessions(keep_current=False)
                    self._wait_no_gpu_cooldown("GPU unavailable while connecting")
                    sessions_just_cleaned = True
                continue

            # 5. Disconnected -> clean stray sessions once if not just cleaned
            else:
                if not sessions_just_cleaned:
                    self.inspect_and_clean_sessions(keep_current=False)
                    sessions_just_cleaned = True

            # Select target GPU unless Connect button already displays target_gpu
            st_now = self.read_connection_state()
            already_target = (
                st_now["disconnected"]
                and parse_gpu_tier(st_now["btn_text"]) == self.target_gpu
            )
            if not already_target:
                if not self.select_gpu_in_runtime_dialog(self.target_gpu):
                    self._wait_no_gpu_cooldown(f"Could not select {self.target_gpu}")
                    sessions_just_cleaned = False
                    continue

            time.sleep(0.8)
            dlg_event = self.handle_blocking_dialogs()
            if dlg_event == "no_gpu":
                self.inspect_and_clean_sessions(keep_current=False)
                self._wait_no_gpu_cooldown("GPU unavailable right after Save")
                sessions_just_cleaned = True
                continue

            self.click_connect()
            sessions_just_cleaned = False
            outcome = self._wait_for_connection_result()
            if outcome == "reloaded":
                st_after = self.read_connection_state()
                keep = st_after["connected"] and is_gpu_acceptable(
                    st_after["gpu"], min_tier=self.min_tier, accept_gpus=self.accept_gpus
                )
                self.inspect_and_clean_sessions(keep_current=keep)
                sessions_just_cleaned = True
            elif outcome == "no_gpu":
                self.disconnect_runtime()
                self.inspect_and_clean_sessions(keep_current=False)
                self._wait_no_gpu_cooldown("Cannot connect to GPU backend")
                sessions_just_cleaned = True
            elif outcome == "too_many_sessions":
                self.inspect_and_clean_sessions(keep_current=False)
                sessions_just_cleaned = True

    def _wait_for_connection_result(self) -> str:
        """Wait passively during Connecting / Allocating runtime until result or toast appears.

        Does NOT prematurely refresh while Colab is legitimately allocating a runtime.
        Only reloads if stuck_timeout_sec > 0 AND the state makes zero progress for
        that full safety ceiling (default: 180s).
        """
        last_sig: str | None = None
        sig_since = time.monotonic()
        seen_toasts: set[str] = set()
        saw_no_gpu_toast = False
        saw_connecting = False

        while True:
            if self.pause_if_captcha():
                sig_since = time.monotonic()
                continue

            dlg_event = self.handle_blocking_dialogs()
            if dlg_event == "no_gpu":
                return "no_gpu"
            if dlg_event == "too_many_sessions":
                return "too_many_sessions"
            if dlg_event == "confirmed":
                sig_since = time.monotonic()

            # Watch bottom-left toasts/banners for downgrade or GPU-unavailable messages
            for toast in self.read_toasts():
                if toast not in seen_toasts:
                    seen_toasts.add(toast)
                    log(f"[toast] {toast}")
                    if NO_GPU_DIALOG_RE.search(toast):
                        saw_no_gpu_toast = True
                    elif DOWNGRADE_TOAST_RE.search(toast):
                        log(f"[toast:downgrade] Detected non-{self.target_gpu} notice; awaiting server label...")

            st = self.read_connection_state()
            if st["connected"]:
                # Wait briefly if bottom-right #runtime-options hasn't rendered the GPU label yet
                if not st["runtime_label"]:
                    for _ in range(10):
                        time.sleep(0.5)
                        st = self.read_connection_state()
                        if st["runtime_label"]:
                            break
                log(
                    f"[connect] Connected! bottom-right={st['runtime_label']!r} "
                    f"gpu={st['gpu']!r}"
                )
                return "connected"

            if st["connecting"]:
                saw_connecting = True

            # If Colab exited Connecting back to Disconnected cleanly (e.g. assign failed/aborted)
            if saw_connecting and st["disconnected"]:
                log(f"[connect] Returned to disconnected state ({st['btn_text']!r}).")
                return "no_gpu" if saw_no_gpu_toast else "disconnected"

            sig = f"{st['phase']}|{st['btn_text']}|{st['status_hint']}"
            now = time.monotonic()
            if sig != last_sig:
                log(f"[connect] Waiting: {sig}")
                last_sig = sig
                sig_since = now
            else:
                elapsed = now - sig_since
                if self.stuck_timeout_sec > 0 and elapsed >= self.stuck_timeout_sec:
                    log(
                        f"[stuck] State '{sig}' unchanged for {elapsed:.1f}s "
                        f"(>= {self.stuck_timeout_sec:.0f}s) -> refreshing page!"
                    )
                    self.reload_notebook(f"stuck in {sig} for {elapsed:.1f}s")
                    return "reloaded"

            time.sleep(self.connect_poll_sec)

    def _wait_no_gpu_cooldown(self, reason: str) -> None:
        wait_s = int(self.no_gpu_wait_sec)
        log(f"[cooldown] {reason}. Waiting {wait_s}s ({wait_s / 60:.1f} min) before next GPU retry...")
        notify_user(
            "Colab GPU Unavailable (Retrying)",
            f"{reason}. Waiting {wait_s // 60} min before retrying {self.target_gpu}.",
        )
        end = time.monotonic() + wait_s
        while time.monotonic() < end:
            if self.pause_if_captcha():
                pass
            rem = int(end - time.monotonic())
            if rem > 0 and rem % 60 == 0:
                log(f"[cooldown] {rem}s remaining before retrying {self.target_gpu}...")
            time.sleep(min(5.0, max(0.5, end - time.monotonic())))


def open_or_find_colab_page(
    browser: Any,
    *,
    url: str,
    mode: str,
    profile_dir: str | None,
    chrome_bin: str,
    open_timeout_s: float = 20.0,
) -> Any:
    """Find an already-open tab for `url`, or open it cleanly."""
    file_id = extract_colab_file_id(url)

    def _find() -> Any:
        for ctx in browser.contexts:
            for pg in ctx.pages:
                if file_id and file_id in (pg.url or ""):
                    return pg
                if not file_id and (pg.url or "").startswith(url.split("#")[0]):
                    return pg
        return None

    page = _find()
    if page is not None:
        log(f"[tab] Reusing already-open Colab tab: {page.url}")
        return page

    if mode == "dedicated":
        ctx = browser.contexts[0] if browser.contexts else browser.new_context()
        # Reuse blank/login page if present, else open new tab inside the dedicated window
        for pg in ctx.pages:
            if pg.url in ("about:blank", "chrome://newtab/", "chrome://new-tab-page/") or "accounts.google.com" in pg.url:
                if "accounts.google.com" not in pg.url:
                    pg.goto(url, wait_until="domcontentloaded", timeout=30000)
                return pg
        pg = ctx.new_page()
        pg.goto(url, wait_until="domcontentloaded", timeout=30000)
        return pg

    # Attach mode: open URL in the exact existing Chrome profile directory
    cmd = [chrome_bin]
    if profile_dir:
        cmd.append(f"--profile-directory={profile_dir}")
    cmd.append(url)
    log(f"[tab] Opening Colab notebook in Chrome profile '{profile_dir}': {url}")
    subprocess.Popen(
        cmd,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        start_new_session=True,
    )
    deadline = time.monotonic() + open_timeout_s
    while time.monotonic() < deadline:
        page = _find()
        if page is not None:
            log(f"[tab] Attached to newly opened tab: {page.url}")
            return page
        time.sleep(0.5)
    raise TimeoutError(
        f"Opened {url} in Chrome, but tab did not appear over CDP within {open_timeout_s}s."
    )


def wait_for_user_opened_notebook(
    browser: Any,
    *,
    expected_account: str | None = None,
    timeout_s: float = 1800.0,
) -> tuple[Any, str]:
    """Wait passively across all tabs in the dedicated browser until the user signs in and opens a .ipynb."""
    log(
        "[wait] Dedicated Chrome is open at colab.research.google.com. "
        "Please sign in and open your target .ipynb — auto GPU selection will start once the notebook loads."
    )
    deadline = time.monotonic() + timeout_s
    while time.monotonic() < deadline:
        any_page = None
        for ctx in browser.contexts:
            for pg in ctx.pages:
                any_page = pg
                try:
                    # Query live location.href (also pumps Playwright sync CDP event loop!)
                    url = pg.evaluate("() => location.href") or pg.url or ""
                except Exception:
                    url = pg.url or ""
                if not is_colab_notebook_url(url):
                    continue
                try:
                    probe = pg.evaluate(
                        """() => {
                            const hasConnect = Boolean(document.querySelector('colab-connect-button'));
                            const pickerEl = document.querySelector('colab-open-dialog');
                            let openPicker = false;
                            if (pickerEl) {
                                const pr = pickerEl.getBoundingClientRect();
                                openPicker = pr.width > 50 && pr.height > 50;
                            }
                            const sels = [
                                'a[role="button"][aria-label*="Google Account"]',
                                'a[role="button"][aria-label*="Google 账号"]',
                                'a[role="button"][aria-label*="Google 账户"]',
                                'a[aria-label*="@"]',
                            ];
                            let aria = '';
                            for (const s of sels) {
                                const el = document.querySelector(s);
                                if (el) { aria = el.getAttribute('aria-label') || ''; break; }
                            }
                            return {hasConnect, openPicker, aria, title: document.title || ''};
                        }"""
                    )
                except Exception:
                    continue
                if probe["hasConnect"] and not probe["openPicker"] and probe["aria"]:
                    if expected_account and expected_account.strip().lower() not in probe["aria"].lower():
                        continue
                    log(
                        f"[wait] Detected opened notebook: {probe['title']!r} ({url}) "
                        f"| account={probe['aria'].replace(chr(10), ' ')}"
                    )
                    pg.wait_for_timeout(1500)
                    return pg, probe["aria"]
        if any_page is not None:
            try:
                any_page.wait_for_timeout(1500)
            except Exception:
                time.sleep(1.5)
        else:
            time.sleep(1.5)
    raise TimeoutError(
        f"Timed out after {timeout_s}s waiting for a signed-in Colab .ipynb tab."
    )


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument(
        "--url",
        default="https://colab.research.google.com/",
        help=(
            "Target Colab notebook URL (https://colab.research.google.com/drive/<FILE_ID>) "
            "or https://colab.research.google.com/ with --wait-for-notebook."
        ),
    )
    p.add_argument(
        "--wait-for-notebook",
        action="store_true",
        help=(
            "Open https://colab.research.google.com/ and wait across all tabs until the user "
            "manually signs in and opens any .ipynb, then automatically start GPU selection on it."
        ),
    )
    p.add_argument(
        "--mode",
        choices=["dedicated", "attach"],
        default="dedicated",
        help=(
            "'dedicated' (default) launches/reuses an isolated visible Chrome window "
            "with its own --user-data-dir & --remote-debugging-port (zero Allow popups, "
            "zero focus stealing); 'attach' connects to existing Chrome via DevToolsActivePort."
        ),
    )
    p.add_argument(
        "--slot",
        default=None,
        help="Dedicated Chrome profile slot name (default: sanitized --account or 'default').",
    )
    p.add_argument(
        "--dedicated-dir",
        type=Path,
        default=None,
        help="Explicit non-default --user-data-dir for dedicated Chrome mode.",
    )
    p.add_argument(
        "--port",
        type=int,
        default=9223,
        help="CDP port for dedicated Chrome mode (default: 9223; keeps 9222 free for main Chrome).",
    )
    p.add_argument(
        "--account",
        default=None,
        help="Expected Google account email or display name (safety check on Colab top-right avatar).",
    )
    p.add_argument(
        "--profile",
        default=None,
        help="For --mode attach: explicit Chrome profile directory (e.g. 'Default', 'Profile 7').",
    )
    p.add_argument(
        "--chrome-user-data-dir",
        type=Path,
        default=default_chrome_user_data_dir(),
        help="For --mode attach: Chrome user data directory containing Local State & DevToolsActivePort.",
    )
    p.add_argument(
        "--chrome-bin",
        default=shutil.which("google-chrome") or shutil.which("google-chrome-stable") or "google-chrome",
        help="Path to visible Google Chrome binary.",
    )
    p.add_argument(
        "--cdp-url",
        default=None,
        help="Explicit CDP WebSocket or HTTP URL (overrides DevToolsActivePort / --port).",
    )
    p.add_argument(
        "--target-gpu",
        default="G4",
        choices=["G4", "H100", "A100", "L4", "T4"],
        help="GPU accelerator to select in Change runtime type (default: G4).",
    )
    p.add_argument(
        "--min-tier",
        default="A100",
        choices=["T4", "L4", "A100", "G4", "H100"],
        help="Minimum acceptable GPU tier; anything below is disconnected & retried (default: A100).",
    )
    p.add_argument(
        "--accept-gpus",
        default=None,
        help="Optional comma-separated explicit whitelist of acceptable GPUs (overrides --min-tier).",
    )
    p.add_argument(
        "--stuck-timeout",
        type=float,
        default=0.0,
        help=(
            "Optional safety-net seconds without ANY state change before refreshing page "
            "(default: 0 = disabled, never auto-refresh during Connecting/Allocating)."
        ),
    )
    p.add_argument(
        "--no-gpu-wait",
        type=float,
        default=300.0,
        help="Seconds to wait when temporarily out of GPUs / CPU fallback (default: 300 = 5 min).",
    )
    p.add_argument(
        "--max-attempts",
        type=int,
        default=0,
        help="Maximum connection loop attempts (0 = retry indefinitely until GPU acquired).",
    )
    p.add_argument(
        "--login-only",
        action="store_true",
        help="Open dedicated Chrome to --url, wait for one-time sign-in verification, then exit.",
    )
    p.add_argument(
        "--run-handoff",
        action="store_true",
        help="After securing the GPU and cleaning sessions, click Run on the handoff cell.",
    )
    p.add_argument(
        "--bring-to-front",
        action="store_true",
        help="Allow bringing the Chrome tab to foreground on CAPTCHA (disabled by default to never steal focus).",
    )
    p.add_argument(
        "--list-profiles",
        action="store_true",
        help="List discovered Chrome profiles in main Chrome Local State and exit.",
    )
    return p.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    raw_argv = sys.argv[1:] if argv is None else argv
    if "--list-profiles" in raw_argv:
        udd = default_chrome_user_data_dir()
        for i, tok in enumerate(raw_argv):
            if tok == "--chrome-user-data-dir" and i + 1 < len(raw_argv):
                udd = Path(raw_argv[i + 1])
        for prof in list_chrome_profiles(udd):
            print(
                f"{prof.directory:<12} email={prof.email!r} "
                f"gaia_name={prof.gaia_name!r} name={prof.name!r}"
            )
        return 0

    args = parse_args(raw_argv)

    prof = None
    if args.mode == "dedicated":
        slot = args.slot or args.account or "default"
        ded_dir = args.dedicated_dir or default_dedicated_profile_dir(slot)
        ws_url = args.cdp_url or ensure_dedicated_chrome(
            dedicated_dir=ded_dir,
            port=args.port,
            chrome_bin=args.chrome_bin,
            initial_url=args.url,
        )
    else:
        prof = resolve_chrome_profile(
            args.chrome_user_data_dir,
            account=args.account,
            profile_dir=args.profile,
        )
        if prof:
            log(
                f"[profile] Resolved Chrome profile '{prof.directory}' "
                f"(email={prof.email!r}, gaia_name={prof.gaia_name!r})"
            )
        ws_url = read_cdp_ws_url(args.chrome_user_data_dir, args.cdp_url)

    log(f"[cdp] Connecting ({args.mode} mode): {ws_url}")

    accept_set = (
        {g.strip().upper() for g in args.accept_gpus.split(",") if g.strip()}
        if args.accept_gpus
        else None
    )

    from playwright.sync_api import sync_playwright

    with sync_playwright() as pw:
        browser = pw.chromium.connect_over_cdp(ws_url, timeout=15000)
        try:
            wait_nb = args.wait_for_notebook or not is_colab_notebook_url(args.url)
            if wait_nb:
                # Ensure landing page is open if no Colab tab exists yet
                has_any_colab = any(
                    "colab.research.google.com" in (pg.url or "") or "accounts.google.com" in (pg.url or "")
                    for ctx in browser.contexts
                    for pg in ctx.pages
                )
                if not has_any_colab:
                    open_or_find_colab_page(
                        browser,
                        url=args.url,
                        mode=args.mode,
                        profile_dir=prof.directory if prof else None,
                        chrome_bin=args.chrome_bin,
                    )
                page, detected_acct = wait_for_user_opened_notebook(
                    browser,
                    expected_account=args.account,
                )
                expected_acct = args.account or None
                resolved_url = page.url or args.url
            else:
                page = open_or_find_colab_page(
                    browser,
                    url=args.url,
                    mode=args.mode,
                    profile_dir=prof.directory if prof else None,
                    chrome_bin=args.chrome_bin,
                )
                expected_acct = args.account or (prof.email if prof and prof.email else None)
                resolved_url = args.url

            ctl = ColabBrowserController(
                page,
                target_url=resolved_url,
                expected_account=expected_acct,
                target_gpu=args.target_gpu,
                min_tier=args.min_tier,
                accept_gpus=accept_set,
                stuck_timeout_sec=args.stuck_timeout,
                no_gpu_wait_sec=args.no_gpu_wait,
                max_attempts=args.max_attempts,
                run_handoff=args.run_handoff,
                bring_to_front=args.bring_to_front,
            )
            if args.login_only:
                acct = ctl.wait_for_signed_in_colab(timeout_s=600.0)
                log(f"[login] Verified signed-in Colab session: {acct.replace(chr(10), ' ')}")
                print(json.dumps({"status": "logged_in", "account": acct}, ensure_ascii=False), flush=True)
                return 0
            result = ctl.acquire_gpu()
            print(json.dumps({"status": "ok", **result}, ensure_ascii=False), flush=True)
            return 0
        finally:
            browser.close()


if __name__ == "__main__":
    raise SystemExit(main())
