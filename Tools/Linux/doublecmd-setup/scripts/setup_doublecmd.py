#!/usr/bin/env python3
"""Configure Double Commander as the default Linux file manager with ergonomic defaults.

Overview:
    Installs user-level Qt5 wrapper (~/.local/bin/doublecmd with adwaita-dark,
    QT_X11_NO_MITSHM=1, and LD_PRELOAD libdoublecmd-imfix.so to fix Lazarus Qt5
    TUTF8Char 7-byte truncation when committing >=3 Chinese characters via IME),
    XDG MIME, D-Bus org.freedesktop.FileManager1 overrides, and a surgical
    ~/.local/bin/nautilus --select shim (forwarding apps like Linux WeChat that
    hardcode `nautilus --select` while passing all other calls including
    `--gapplication-service` through to /usr/bin/nautilus). Patches
    ~/.config/doublecmd/doublecmd.xml and shortcuts.scf idempotently to enable
    single-instance mode, stem-only F2 rename selection, full filename column
    layout, hidden-file visibility, move-on-drag-and-drop, embedded Operations
    Panel progress (ProgressKind=2, preventing X11/NVIDIA TfrmFileOp black
    screens), Fcitx5 F1/F2-F9 IME collision protection, and per-app Fcitx5
    inline preedit suppression (FCITX_NO_PREEDIT_APPS=...,doublecmd.*).

Quick Start:
    python3 setup_doublecmd.py --apply --restart

Full Command:
    python3 setup_doublecmd.py [--apply | --status | --revert] [--restart] [--home PATH]

Options:
    --apply: Install D-Bus/desktop overrides and patch doublecmd.xml.
    --status: Inspect current MIME, D-Bus, and doublecmd.xml configuration state.
    --revert: Remove user-level D-Bus/desktop overrides and reload session services.
    --restart: Gracefully stop running Double Commander instances before patching XML and relaunch afterward.
    --home: Override target user home directory (primarily for isolated testing).

Notes:
    Double Commander overwrites doublecmd.xml with in-memory state on exit; always
    close running instances or pass --restart when applying XML changes.
"""

from __future__ import annotations

import argparse
import os
import re
import shlex
import shutil
import signal
import subprocess
import sys
import time
import xml.etree.ElementTree as ET
from pathlib import Path

XML_SETTINGS: dict[str, str] = {
    "Behaviours/OnlyOneAppInstance": "True",
    "Behaviours/AutoFillColumns": "True",
    "Behaviours/AutoSizeColumn": "0",
    "Behaviours/CutTextToColumnWidth": "True",
    "Behaviours/ExtendCellWidth": "True",
    "Behaviours/ShowSystemFiles": "True",
    "FilesViews/ColumnsView/LongInStatus": "True",
    "FileOperations/RenameSelOnlyName": "True",
    "FileOperations/DefaultDropEffect": "False",
    "FileOperations/ShowDialogOnDragDrop": "False",
    "FileOperations/ProgressKind": "2",
}

F_KEY_SCOPED: set[str] = {f"F{i}" for i in range(2, 10)}

FCITX_NO_PREEDIT_DEFAULTS: tuple[str, ...] = ("gvim.*", "wps.*", "wpp.*", "et.*")
FCITX_NO_PREEDIT_TARGET = "doublecmd.*"
_FCITX_ENV_TOKEN_RE = re.compile(r"FCITX_NO_PREEDIT_APPS=([^\s\"']+|\"[^\"]*\"|'[^']*')")


class DoubleCmdConfigurator:
    """Manage user-level Double Commander desktop integration and XML preferences.

    Coordinates safe process shutdown/relaunch, XML tree patching, and XDG/D-Bus
    file installation under a target home directory without requiring root privileges.
    """

    def __init__(self, home_dir: Path, script_dir: Path) -> None:
        """Resolve all target configuration and desktop integration paths."""
        self.home = home_dir.expanduser().resolve()
        self.script_dir = script_dir.resolve()
        self.bin_dir = self.home / ".local" / "bin"
        self.lib_dir = self.home / ".local" / "lib"
        self.apps_dir = self.home / ".local" / "share" / "applications"
        self.dbus_dir = self.home / ".local" / "share" / "dbus-1" / "services"
        self.dc_config_dir = self.home / ".config" / "doublecmd"

        self.dc_wrapper_dst = self.bin_dir / "doublecmd"
        self.system_doublecmd_bin = self._resolve_system_binary()
        self.doublecmd_bin = str(self.dc_wrapper_dst)

        self.imfix_src_dst = self.lib_dir / "doublecmd_imfix.cpp"
        self.imfix_ver_dst = self.lib_dir / "doublecmd_imfix.ver"
        self.imfix_so_dst = self.lib_dir / "libdoublecmd-imfix.so"

        self.nautilus_shim_dst = self.bin_dir / "nautilus"
        self.system_nautilus_bin = self._resolve_system_nautilus()

        self.fm1_script_dst = self.bin_dir / "doublecmd-filemanager1.py"
        self.open_wrapper_dst = self.bin_dir / "doublecmd-open"
        self.dbus_service_dst = self.dbus_dir / "org.freedesktop.FileManager1.service"
        self.desktop_file_dst = self.apps_dir / "doublecmd.desktop"
        self.mimeapps_path = self.home / ".config" / "mimeapps.list"
        self.dc_xml_path = self.dc_config_dir / "doublecmd.xml"
        self.shortcuts_scf_path = self.dc_config_dir / "shortcuts.scf"
        self.fcitx_config_dir = self.home / ".config" / "fcitx5"
        self.fcitx_autostart_dst = self.home / ".config" / "autostart" / "org.fcitx.Fcitx5.desktop"
        self.fcitx_envd_dst = self.home / ".config" / "environment.d" / "fcitx5-preedit.conf"
        self.xprofile_path = self.home / ".xprofile"

    def _resolve_system_nautilus(self) -> str | None:
        """Locate the real system nautilus binary (excluding ~/.local/bin/nautilus)."""
        shim_resolved = self.nautilus_shim_dst.resolve()
        for candidate in ("/usr/bin/nautilus", "/usr/local/bin/nautilus"):
            p = Path(candidate)
            if p.exists() and p.resolve() != shim_resolved:
                return candidate
        which_bin = shutil.which("nautilus")
        if which_bin and Path(which_bin).resolve() != shim_resolved:
            return which_bin
        return None

    def _resolve_system_binary(self) -> str:
        """Locate the real system doublecmd executable (excluding ~/.local/bin/doublecmd)."""
        wrapper_resolved = self.dc_wrapper_dst.resolve()
        for candidate in ("/usr/bin/doublecmd", "/usr/local/bin/doublecmd"):
            p = Path(candidate)
            if p.exists() and p.resolve() != wrapper_resolved:
                return candidate
        which_bin = shutil.which("doublecmd")
        if which_bin and Path(which_bin).resolve() != wrapper_resolved:
            return which_bin
        return "/usr/bin/doublecmd"

    def check_prerequisites(self) -> list[str]:
        """Return missing system package diagnostics if prerequisites are absent."""
        issues: list[str] = []
        if not Path(self.system_doublecmd_bin).exists():
            issues.append(
                "Double Commander binary not found. Install the Qt5 build via OBS "
                "(doublecmd-qt 1.2.11 + libqt5pas1) or: "
                "sudo apt update && sudo apt install -y doublecmd-qt adwaita-qt"
            )
        sys_py = Path("/usr/bin/python3")
        if not sys_py.exists():
            issues.append("/usr/bin/python3 not found.")
        else:
            res = subprocess.run(
                [str(sys_py), "-c", "import gi; gi.require_version('Gio', '2.0'); from gi.repository import Gio, GLib"],
                capture_output=True,
                text=True,
            )
            if res.returncode != 0:
                issues.append(
                    "System Python PyGObject (gi.repository.Gio) missing. Install via: "
                    "sudo apt install -y python3-gi"
                )
        return issues

    @staticmethod
    def find_running_pids() -> list[int]:
        """Find running Double Commander PIDs owned by the current user."""
        res = subprocess.run(
            ["pgrep", "-u", str(os.getuid()), "-f", r"(^|/)doublecmd(\s|$)"],
            capture_output=True,
            text=True,
        )
        if res.returncode != 0:
            return []
        pids: list[int] = []
        for line in res.stdout.splitlines():
            line = line.strip()
            if line.isdigit():
                pid = int(line)
                if pid != os.getpid():
                    pids.append(pid)
        return pids

    def stop_running_instances(self) -> bool:
        """Send SIGTERM to running Double Commander processes and wait for exit.

        Returns:
            True if all instances exited cleanly within the timeout.
        """
        pids = self.find_running_pids()
        if not pids:
            return True

        for pid in pids:
            try:
                os.kill(pid, signal.SIGTERM)
            except ProcessLookupError:
                pass

        deadline = time.monotonic() + 6.0
        while time.monotonic() < deadline:
            if not self.find_running_pids():
                self._cleanup_stale_ipc()
                return True
            time.sleep(0.2)
        return not self.find_running_pids()

    @staticmethod
    def _cleanup_stale_ipc() -> None:
        """Remove leftover FIFO pipes and sockets after Double Commander exits."""
        uid = os.getuid()
        run_dir = Path(f"/run/user/{uid}")
        if run_dir.is_dir():
            for pipe in run_dir.glob("doublecmd*.pipe"):
                pipe.unlink(missing_ok=True)
        tmp_dir = Path(f"/tmp/doublecmd-{uid}")
        if tmp_dir.is_dir():
            for sock in tmp_dir.glob("doublecmd-master-*"):
                sock.unlink(missing_ok=True)

    def launch_detached(self) -> None:
        """Launch a single detached Double Commander instance when a GUI session exists."""
        if not (os.environ.get("DISPLAY") or os.environ.get("WAYLAND_DISPLAY")):
            return
        if not Path(self.doublecmd_bin).exists():
            return
        subprocess.Popen(
            [self.doublecmd_bin],
            stdin=subprocess.DEVNULL,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            start_new_session=True,
        )

    def install_imfix_shim(self) -> tuple[bool, str]:
        """Compile and install ~/.local/lib/libdoublecmd-imfix.so atomically.

        Splits multi-character QInputMethodEvent commits (>7 UTF-8 bytes) per
        Unicode codepoint so Lazarus LCL Qt5 TUTF8Char (string[7]) does not
        truncate >=3 Chinese characters to the first 2 characters.
        """
        src = self.script_dir / "doublecmd_imfix.cpp"
        ver = self.script_dir / "doublecmd_imfix.ver"
        if not src.exists() or not ver.exists():
            return False, f"missing source files under {self.script_dir}"

        self.lib_dir.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(src, self.imfix_src_dst)
        shutil.copyfile(ver, self.imfix_ver_dst)

        gxx = shutil.which("g++")
        if not gxx:
            return False, "g++ not found (install via: sudo apt install -y g++ qtbase5-dev)"

        cflags: list[str] = []
        libs: list[str] = ["-lQt5Gui", "-lQt5Core", "-ldl"]
        pkg_cfg = shutil.which("pkg-config")
        if pkg_cfg:
            res_c = subprocess.run(
                [pkg_cfg, "--cflags", "Qt5Gui", "Qt5Core"],
                capture_output=True,
                text=True,
            )
            res_l = subprocess.run(
                [pkg_cfg, "--libs", "Qt5Gui", "Qt5Core"],
                capture_output=True,
                text=True,
            )
            if res_c.returncode == 0 and res_l.returncode == 0:
                cflags = shlex.split(res_c.stdout)
                libs = shlex.split(res_l.stdout) + ["-ldl"]

        if not cflags:
            multiarch = ""
            res_ma = subprocess.run([gxx, "-print-multiarch"], capture_output=True, text=True)
            if res_ma.returncode == 0:
                multiarch = res_ma.stdout.strip()
            include_candidates = []
            if multiarch:
                include_candidates.append(Path(f"/usr/include/{multiarch}/qt5"))
            include_candidates.append(Path("/usr/include/qt5"))
            qt5_inc = next(
                (p for p in include_candidates if (p / "QtGui" / "QInputMethodEvent").exists()),
                None,
            )
            if qt5_inc is None:
                return (
                    False,
                    "Qt5 dev headers missing (install via: sudo apt install -y g++ qtbase5-dev)",
                )
            cflags = [f"-I{qt5_inc}"]

        tmp_so = self.lib_dir / f".libdoublecmd-imfix.so.{os.getpid()}.tmp"
        cmd = [
            gxx,
            "-O2",
            "-shared",
            "-fPIC",
            *cflags,
            f"-Wl,--version-script={self.imfix_ver_dst}",
            "-o",
            str(tmp_so),
            str(self.imfix_src_dst),
            *libs,
        ]
        res = subprocess.run(cmd, capture_output=True, text=True)
        if res.returncode != 0:
            tmp_so.unlink(missing_ok=True)
            err_tail = (res.stderr or res.stdout or "").strip().splitlines()[-3:]
            return False, f"compile failed: {' | '.join(err_tail)}"

        tmp_so.chmod(0o755)
        os.replace(tmp_so, self.imfix_so_dst)
        return True, str(self.imfix_so_dst)

    def _install_nautilus_select_shim(self) -> None:
        """Install ~/.local/bin/nautilus to forward --select calls to Double Commander."""
        if not self.system_nautilus_bin:
            return

        shim = (
            "#!/bin/sh\n"
            "# Intercept `nautilus --select <path>` (used by Linux WeChat and similar apps\n"
            "# that hardcode `which nautilus` + `nautilus --select` instead of honoring\n"
            "# org.freedesktop.FileManager1) and forward it to Double Commander.\n"
            "# All other invocations (including `--gapplication-service` for GNOME desktop\n"
            "# icons and plain `nautilus`) pass straight through to the real nautilus.\n\n"
            f'REAL_NAUTILUS="{self.system_nautilus_bin}"\n\n'
            'if [ "${DOUBLECMD_NAUTILUS_BYPASS:-0}" = "1" ]; then\n'
            '    exec "$REAL_NAUTILUS" "$@"\n'
            "fi\n\n"
            "select_mode=0\n"
            'for arg in "$@"; do\n'
            '    case "$arg" in\n'
            "        --)\n"
            "            break\n"
            "            ;;\n"
            "        --select|-s|--select=*)\n"
            "            select_mode=1\n"
            "            break\n"
            "            ;;\n"
            "    esac\n"
            "done\n\n"
            'if [ "$select_mode" -eq 0 ]; then\n'
            '    exec "$REAL_NAUTILUS" "$@"\n'
            "fi\n\n"
            f'FM1_SCRIPT="{self.fm1_script_dst}"\n'
            f'DC_OPEN="{self.open_wrapper_dst}"\n\n'
            "targets_set=0\n"
            "after_dd=0\n"
            "count=$#\n"
            "i=0\n"
            'while [ "$i" -lt "$count" ]; do\n'
            "    arg=$1\n"
            "    shift\n"
            "    i=$((i + 1))\n"
            '    if [ "$after_dd" -eq 1 ]; then\n'
            '        set -- "$@" "$arg"\n'
            "        targets_set=1\n"
            "        continue\n"
            "    fi\n"
            '    case "$arg" in\n'
            "        --)\n"
            "            after_dd=1\n"
            "            ;;\n"
            "        --select|-s|--no-desktop|--browser)\n"
            "            ;;\n"
            "        --select=*)\n"
            "            val=${arg#--select=}\n"
            '            if [ -n "$val" ]; then\n'
            '                set -- "$@" "$val"\n'
            "                targets_set=1\n"
            "            fi\n"
            "            ;;\n"
            "        -*)\n"
            "            ;;\n"
            "        *)\n"
            '            set -- "$@" "$arg"\n'
            "            targets_set=1\n"
            "            ;;\n"
            "    esac\n"
            "done\n\n"
            'if [ "$targets_set" -eq 0 ]; then\n'
            '    exec "$REAL_NAUTILUS" --select\n'
            "fi\n\n"
            "# Prevent bundled Qt apps (WeChat, AppImages, etc.) from leaking their\n"
            "# private Qt plugin or library paths into Double Commander.\n"
            "unset LD_LIBRARY_PATH QT_PLUGIN_PATH QT_QPA_PLATFORM_PLUGIN_PATH\n\n"
            'if [ -x "$FM1_SCRIPT" ]; then\n'
            '    exec /usr/bin/python3 "$FM1_SCRIPT" --show-items "$@"\n'
            "fi\n\n"
            'exec "$DC_OPEN" "$@"\n'
        )
        self.nautilus_shim_dst.write_text(shim, encoding="utf-8")
        self.nautilus_shim_dst.chmod(0o755)

    def install_desktop_and_dbus(self) -> tuple[bool, str]:
        """Write Qt5 wrapper, imfix shim, helper scripts, D-Bus FileManager1 override, nautilus shim, desktop file, and MIME association."""
        self.bin_dir.mkdir(parents=True, exist_ok=True)
        self.apps_dir.mkdir(parents=True, exist_ok=True)
        self.dbus_dir.mkdir(parents=True, exist_ok=True)

        imfix_ok, imfix_detail = self.install_imfix_shim()

        dc_wrapper = (
            "#!/bin/sh\n"
            'export QT_STYLE_OVERRIDE="${QT_STYLE_OVERRIDE:-adwaita-dark}"\n'
            'export QT_X11_NO_MITSHM="${QT_X11_NO_MITSHM:-1}"\n'
            f'IMFIX_SO="{self.imfix_so_dst}"\n'
            'if [ -r "$IMFIX_SO" ]; then\n'
            '    export LD_PRELOAD="${IMFIX_SO}${LD_PRELOAD:+:$LD_PRELOAD}"\n'
            "fi\n"
            f'exec {self.system_doublecmd_bin} "$@"\n'
        )
        self.dc_wrapper_dst.write_text(dc_wrapper, encoding="utf-8")
        self.dc_wrapper_dst.chmod(0o755)

        fm1_src = self.script_dir / "doublecmd-filemanager1.py"
        shutil.copyfile(fm1_src, self.fm1_script_dst)
        self.fm1_script_dst.chmod(0o755)

        open_script = (
            "#!/bin/sh\n"
            f'DC_BIN="{self.doublecmd_bin}"\n'
            'if [ "$#" -eq 0 ]; then\n'
            '    exec "$DC_BIN" -C\n'
            "fi\n"
            'for arg in "$@"; do\n'
            '    "$DC_BIN" -C -T "$arg" >/dev/null 2>&1 &\n'
            "done\n"
        )
        self.open_wrapper_dst.write_text(open_script, encoding="utf-8")
        self.open_wrapper_dst.chmod(0o755)

        self._install_nautilus_select_shim()

        dbus_service = (
            "[D-BUS Service]\n"
            "Name=org.freedesktop.FileManager1\n"
            f"Exec={self.fm1_script_dst}\n"
        )
        self.dbus_service_dst.write_text(dbus_service, encoding="utf-8")

        desktop_entry = (
            "[Desktop Entry]\n"
            "Name=Double Commander\n"
            "GenericName=File Manager\n"
            "Comment=Double Commander is a cross platform open source file manager with two panels side by side.\n"
            "Terminal=false\n"
            "Icon=doublecmd\n"
            f"Exec={self.open_wrapper_dst} %F\n"
            "Type=Application\n"
            "MimeType=inode/directory;\n"
            "Categories=Utility;FileTools;FileManager;\n"
            "Keywords=folder;manager;explore;disk;filesystem;orthodox;copy;queue;queuing;operations;\n"
            "StartupWMClass=Doublecmd\n"
            "Actions=new-window;\n\n"
            "[Desktop Action new-window]\n"
            "Name=新建窗口 (New Window)\n"
            f"Exec={self.doublecmd_bin} --servername=doublecmd-extra\n"
        )
        self.desktop_file_dst.write_text(desktop_entry, encoding="utf-8")

        self._ensure_mimeapps_default()
        self._reload_desktop_and_dbus()
        return imfix_ok, imfix_detail

    def _ensure_mimeapps_default(self) -> None:
        """Set inode/directory=doublecmd.desktop surgically in ~/.config/mimeapps.list."""
        if self.home == Path.home().resolve() and shutil.which("xdg-mime"):
            res = subprocess.run(
                ["xdg-mime", "default", "doublecmd.desktop", "inode/directory"],
                capture_output=True,
            )
            if res.returncode == 0 and self.mimeapps_path.exists():
                return

        self.mimeapps_path.parent.mkdir(parents=True, exist_ok=True)
        if not self.mimeapps_path.exists():
            self.mimeapps_path.write_text(
                "[Default Applications]\ninode/directory=doublecmd.desktop\n",
                encoding="utf-8",
            )
            return

        lines = self.mimeapps_path.read_text(encoding="utf-8").splitlines()
        in_default = False
        replaced = False
        insert_idx: int | None = None
        for idx, line in enumerate(lines):
            stripped = line.strip()
            if stripped.startswith("[") and stripped.endswith("]"):
                in_default = stripped == "[Default Applications]"
                if in_default:
                    insert_idx = idx + 1
                continue
            if in_default and stripped.startswith("inode/directory="):
                lines[idx] = "inode/directory=doublecmd.desktop"
                replaced = True

        if not replaced:
            if insert_idx is not None:
                lines.insert(insert_idx, "inode/directory=doublecmd.desktop")
            else:
                lines.extend(["", "[Default Applications]", "inode/directory=doublecmd.desktop"])

        self.mimeapps_path.write_text("\n".join(lines) + "\n", encoding="utf-8")

    def _reload_desktop_and_dbus(self) -> None:
        """Refresh desktop database and session D-Bus when targeting the active session."""
        if self.home != Path.home().resolve():
            return
        if shutil.which("xdg-mime"):
            subprocess.run(
                ["xdg-mime", "default", "doublecmd.desktop", "inode/directory"],
                capture_output=True,
            )
        if shutil.which("update-desktop-database"):
            subprocess.run(
                ["update-desktop-database", str(self.apps_dir)],
                capture_output=True,
            )
        if shutil.which("gdbus") and os.environ.get("DBUS_SESSION_BUS_ADDRESS"):
            subprocess.run(
                [
                    "gdbus", "call", "--session",
                    "--dest", "org.freedesktop.DBus",
                    "--object-path", "/org/freedesktop/DBus",
                    "--method", "org.freedesktop.DBus.ReloadConfig",
                ],
                capture_output=True,
            )
        subprocess.run(
            ["pkill", "-u", str(os.getuid()), "-f", "doublecmd-filemanager1.py"],
            capture_output=True,
        )
        subprocess.run(
            ["pkill", "-u", str(os.getuid()), "-f", "nautilus --gapplication-service"],
            capture_output=True,
        )

    def patch_doublecmd_xml(self) -> Path:
        """Backup and idempotently update doublecmd.xml with preferred settings and columns.

        Returns:
            Path to the written doublecmd.xml file.
        """
        self.dc_config_dir.mkdir(parents=True, exist_ok=True)

        if not self.dc_xml_path.exists():
            self._bootstrap_initial_xml()

        if self.dc_xml_path.exists():
            backup_path = self.dc_xml_path.with_suffix(".xml.bak")
            shutil.copy2(self.dc_xml_path, backup_path)
            tree = ET.parse(self.dc_xml_path)
            root = tree.getroot()
        else:
            root = ET.Element("doublecmd", {"ConfigVersion": "16"})
            tree = ET.ElementTree(root)

        for rel_path, value in XML_SETTINGS.items():
            elem = self._ensure_xml_path(root, rel_path.split("/"))
            elem.text = value

        self._configure_default_columns(root)
        ET.indent(tree, space="  ")
        tree.write(self.dc_xml_path, encoding="UTF-8", xml_declaration=True)
        return self.dc_xml_path

    def patch_shortcuts_scf(self) -> Path | None:
        """Remove F1 help popup and scope F2-F9 to Files Panel to prevent Qt5 Fcitx5 collisions.

        Returns:
            Path to patched shortcuts.scf, or None if the file does not exist yet.
        """
        if not self.shortcuts_scf_path.exists():
            return None

        backup_path = self.shortcuts_scf_path.with_suffix(".scf.bak")
        shutil.copy2(self.shortcuts_scf_path, backup_path)
        tree = ET.parse(self.shortcuts_scf_path)
        for form in tree.getroot().findall(".//Form"):
            if form.get("Name") != "Main":
                continue
            for hk in list(form.findall("Hotkey")):
                sc = (hk.findtext("Shortcut") or "").strip()
                cmd = (hk.findtext("Command") or "").strip()
                if sc == "F1" and cmd == "cm_HelpIndex":
                    form.remove(hk)
                elif sc in F_KEY_SCOPED:
                    controls = {(c.text or "").strip() for c in hk.findall("Control")}
                    if "Files Panel" not in controls:
                        ET.SubElement(hk, "Control").text = "Files Panel"

        ET.indent(tree, space="  ")
        tree.write(self.shortcuts_scf_path, encoding="UTF-8", xml_declaration=True)
        return self.shortcuts_scf_path

    def _has_fcitx5(self) -> bool:
        """Return True if Fcitx5 is installed or configured for this home directory."""
        if (
            self.fcitx_config_dir.is_dir()
            or self.fcitx_autostart_dst.exists()
            or self.fcitx_envd_dst.exists()
        ):
            return True
        return self.home == Path.home().resolve() and shutil.which("fcitx5") is not None

    @staticmethod
    def _merge_no_preedit_apps(raw_value: str | None) -> str:
        """Merge doublecmd.* into FCITX_NO_PREEDIT_APPS while preserving upstream defaults."""
        cleaned = (raw_value or "").strip().strip('"').strip("'")
        entries = [part.strip() for part in cleaned.split(",") if part.strip()] if cleaned else []
        if not entries:
            entries = list(FCITX_NO_PREEDIT_DEFAULTS)
        if not any(item in (FCITX_NO_PREEDIT_TARGET, "doublecmd") for item in entries):
            entries.append(FCITX_NO_PREEDIT_TARGET)
        return ",".join(dict.fromkeys(entries))

    @staticmethod
    def _strip_doublecmd_from_no_preedit(raw_value: str) -> str:
        """Remove doublecmd entries from a comma-separated FCITX_NO_PREEDIT_APPS string."""
        cleaned = raw_value.strip().strip('"').strip("'")
        kept = [
            part.strip()
            for part in cleaned.split(",")
            if part.strip() and part.strip() not in (FCITX_NO_PREEDIT_TARGET, "doublecmd")
        ]
        return ",".join(kept)

    @staticmethod
    def _read_fcitx5_running_env() -> tuple[int | None, dict[str, str]]:
        """Return (pid, env_dict) for the current user's running fcitx5 daemon, if any."""
        res = subprocess.run(
            ["pgrep", "-u", str(os.getuid()), "-x", "fcitx5"],
            capture_output=True,
            text=True,
        )
        if res.returncode != 0:
            return None, {}
        first = next((line.strip() for line in res.stdout.splitlines() if line.strip().isdigit()), None)
        if not first:
            return None, {}
        pid = int(first)
        env_map: dict[str, str] = {}
        try:
            raw = Path(f"/proc/{pid}/environ").read_bytes()
            for chunk in raw.split(b"\0"):
                if b"=" in chunk:
                    k, v = chunk.split(b"=", 1)
                    env_map[k.decode("utf-8", "ignore")] = v.decode("utf-8", "ignore")
        except OSError:
            pass
        return pid, env_map

    def _update_fcitx_autostart_desktop(self, merged_value: str) -> None:
        """Inject FCITX_NO_PREEDIT_APPS into ~/.config/autostart/org.fcitx.Fcitx5.desktop."""
        if not self.fcitx_autostart_dst.exists() and self.home == Path.home().resolve():
            sys_desktop = Path("/etc/xdg/autostart/org.fcitx.Fcitx5.desktop")
            if sys_desktop.is_file():
                self.fcitx_autostart_dst.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(sys_desktop, self.fcitx_autostart_dst)

        if not self.fcitx_autostart_dst.is_file():
            return

        lines = self.fcitx_autostart_dst.read_text(encoding="utf-8", errors="ignore").splitlines()
        out_lines: list[str] = []
        changed = False
        for line in lines:
            if line.startswith("Exec="):
                exec_body = line[len("Exec="):].strip()
                m = _FCITX_ENV_TOKEN_RE.search(exec_body)
                if m:
                    next_val = self._merge_no_preedit_apps(m.group(1))
                    new_body = (
                        exec_body[: m.start()]
                        + f"FCITX_NO_PREEDIT_APPS={next_val}"
                        + exec_body[m.end() :]
                    )
                elif exec_body.startswith("env "):
                    new_body = f"env FCITX_NO_PREEDIT_APPS={merged_value} {exec_body[4:].lstrip()}"
                else:
                    new_body = f"env FCITX_NO_PREEDIT_APPS={merged_value} {exec_body}"
                new_line = f"Exec={new_body}"
                if new_line != line:
                    changed = True
                out_lines.append(new_line)
            else:
                out_lines.append(line)
        if changed:
            self.fcitx_autostart_dst.write_text("\n".join(out_lines) + "\n", encoding="utf-8")

    def _update_xprofile_no_preedit(self, merged_value: str) -> None:
        """Persist export FCITX_NO_PREEDIT_APPS in ~/.xprofile if it already exists."""
        if not self.xprofile_path.is_file():
            return
        lines = self.xprofile_path.read_text(encoding="utf-8", errors="ignore").splitlines()
        found = False
        out_lines: list[str] = []
        for line in lines:
            m = _FCITX_ENV_TOKEN_RE.search(line)
            if m and not line.lstrip().startswith("#"):
                next_val = self._merge_no_preedit_apps(m.group(1))
                out_lines.append(f'export FCITX_NO_PREEDIT_APPS="{next_val}"')
                found = True
            else:
                out_lines.append(line)
        if not found:
            out_lines.append(f'export FCITX_NO_PREEDIT_APPS="{merged_value}"')
        self.xprofile_path.write_text("\n".join(out_lines) + "\n", encoding="utf-8")

    def patch_fcitx5_preedit(self) -> bool:
        """Disable Fcitx5 embedded inline preedit solely for doublecmd.* to prevent Qt5 rename desync."""
        if not self._has_fcitx5():
            return False

        existing_val: str | None = None
        if self.fcitx_envd_dst.is_file():
            m = _FCITX_ENV_TOKEN_RE.search(self.fcitx_envd_dst.read_text(encoding="utf-8", errors="ignore"))
            if m:
                existing_val = m.group(1)
        merged_value = self._merge_no_preedit_apps(existing_val)

        self.fcitx_envd_dst.parent.mkdir(parents=True, exist_ok=True)
        self.fcitx_envd_dst.write_text(f"FCITX_NO_PREEDIT_APPS={merged_value}\n", encoding="utf-8")
        self._update_fcitx_autostart_desktop(merged_value)
        self._update_xprofile_no_preedit(merged_value)

        if self.home == Path.home().resolve():
            pid, live_env = self._read_fcitx5_running_env()
            if shutil.which("systemctl"):
                subprocess.run(
                    ["systemctl", "--user", "set-environment", f"FCITX_NO_PREEDIT_APPS={merged_value}"],
                    capture_output=True,
                )
            if shutil.which("dbus-update-activation-environment") and (
                os.environ.get("DBUS_SESSION_BUS_ADDRESS") or live_env.get("DBUS_SESSION_BUS_ADDRESS")
            ):
                env_update = os.environ.copy()
                if live_env.get("DBUS_SESSION_BUS_ADDRESS"):
                    env_update["DBUS_SESSION_BUS_ADDRESS"] = live_env["DBUS_SESSION_BUS_ADDRESS"]
                env_update["FCITX_NO_PREEDIT_APPS"] = merged_value
                subprocess.run(
                    ["dbus-update-activation-environment", "--systemd", f"FCITX_NO_PREEDIT_APPS={merged_value}"],
                    env=env_update,
                    capture_output=True,
                )
            if pid is not None:
                live_no_preedit = live_env.get("FCITX_NO_PREEDIT_APPS", "")
                if "doublecmd" not in live_no_preedit and shutil.which("fcitx5"):
                    restart_env = os.environ.copy()
                    for key in ("DISPLAY", "WAYLAND_DISPLAY", "DBUS_SESSION_BUS_ADDRESS", "XAUTHORITY"):
                        if live_env.get(key):
                            restart_env[key] = live_env[key]
                    restart_env["FCITX_NO_PREEDIT_APPS"] = merged_value
                    subprocess.Popen(
                        [shutil.which("fcitx5") or "/usr/bin/fcitx5", "-r", "-d"],
                        env=restart_env,
                        stdin=subprocess.DEVNULL,
                        stdout=subprocess.DEVNULL,
                        stderr=subprocess.DEVNULL,
                        start_new_session=True,
                    )
        return True

    def _check_fcitx5_preedit(self) -> tuple[bool, str]:
        """Verify Fcitx5 FCITX_NO_PREEDIT_APPS suppresses inline preedit for doublecmd.*."""
        if not self._has_fcitx5():
            return True, "fcitx5 not detected (skipped)"

        problems: list[str] = []
        if not self.fcitx_envd_dst.is_file():
            problems.append(f"missing {self.fcitx_envd_dst}")
        else:
            txt = self.fcitx_envd_dst.read_text(encoding="utf-8", errors="ignore")
            if "FCITX_NO_PREEDIT_APPS=" not in txt or "doublecmd" not in txt:
                problems.append(f"doublecmd.* missing in {self.fcitx_envd_dst}")

        if self.fcitx_autostart_dst.is_file():
            txt = self.fcitx_autostart_dst.read_text(encoding="utf-8", errors="ignore")
            exec_line = next((ln for ln in txt.splitlines() if ln.startswith("Exec=")), "")
            if "FCITX_NO_PREEDIT_APPS=" not in exec_line or "doublecmd" not in exec_line:
                problems.append(f"Exec missing FCITX_NO_PREEDIT_APPS in {self.fcitx_autostart_dst}")

        if self.home == Path.home().resolve():
            pid, live_env = self._read_fcitx5_running_env()
            if pid is not None and "doublecmd" not in live_env.get("FCITX_NO_PREEDIT_APPS", ""):
                problems.append(f"running fcitx5 (PID {pid}) lacks FCITX_NO_PREEDIT_APPS=...,doublecmd.*")

        if not problems:
            return True, f"doublecmd.* excluded via FCITX_NO_PREEDIT_APPS ({self.fcitx_envd_dst})"
        return False, "; ".join(problems)

    def _revert_fcitx5_preedit(self) -> None:
        """Remove Double Commander entries from Fcitx5 no-preedit user overrides."""
        self.fcitx_envd_dst.unlink(missing_ok=True)
        if self.fcitx_autostart_dst.is_file():
            lines = self.fcitx_autostart_dst.read_text(encoding="utf-8", errors="ignore").splitlines()
            out_lines: list[str] = []
            changed = False
            for line in lines:
                if line.startswith("Exec="):
                    m = _FCITX_ENV_TOKEN_RE.search(line)
                    if m and "doublecmd" in m.group(1):
                        stripped = self._strip_doublecmd_from_no_preedit(m.group(1))
                        if stripped == ",".join(FCITX_NO_PREEDIT_DEFAULTS) or not stripped:
                            new_line = re.sub(
                                r"^Exec=env\s+FCITX_NO_PREEDIT_APPS=[^\s]+\s+",
                                "Exec=",
                                line,
                            )
                        else:
                            new_line = line[: m.start()] + f"FCITX_NO_PREEDIT_APPS={stripped}" + line[m.end() :]
                        if new_line != line:
                            changed = True
                        out_lines.append(new_line)
                        continue
                out_lines.append(line)
            if changed:
                self.fcitx_autostart_dst.write_text("\n".join(out_lines) + "\n", encoding="utf-8")

        if self.xprofile_path.is_file():
            lines = self.xprofile_path.read_text(encoding="utf-8", errors="ignore").splitlines()
            out_lines = []
            changed = False
            for line in lines:
                m = _FCITX_ENV_TOKEN_RE.search(line)
                if m and not line.lstrip().startswith("#") and "doublecmd" in m.group(1):
                    stripped = self._strip_doublecmd_from_no_preedit(m.group(1))
                    changed = True
                    if stripped and stripped != ",".join(FCITX_NO_PREEDIT_DEFAULTS):
                        out_lines.append(f'export FCITX_NO_PREEDIT_APPS="{stripped}"')
                    continue
                out_lines.append(line)
            if changed:
                self.xprofile_path.write_text("\n".join(out_lines) + "\n", encoding="utf-8")

    def _check_wrapper_script(self) -> tuple[bool, str]:
        """Verify ~/.local/bin/doublecmd exists, is executable, and sets Qt5 env + imfix LD_PRELOAD."""
        if not self.dc_wrapper_dst.exists():
            return False, f"missing ({self.dc_wrapper_dst})"
        if not os.access(self.dc_wrapper_dst, os.X_OK):
            return False, f"not executable ({self.dc_wrapper_dst})"
        txt = self.dc_wrapper_dst.read_text(encoding="utf-8", errors="ignore")
        has_style = "QT_STYLE_OVERRIDE" in txt and "adwaita-dark" in txt
        has_shm = "QT_X11_NO_MITSHM" in txt
        has_imfix = "libdoublecmd-imfix.so" in txt and "LD_PRELOAD" in txt
        if has_style and has_shm and has_imfix:
            return True, f"{self.dc_wrapper_dst} (adwaita-dark + QT_X11_NO_MITSHM=1 + libdoublecmd-imfix.so)"
        missing = []
        if not has_style:
            missing.append("QT_STYLE_OVERRIDE=adwaita-dark")
        if not has_shm:
            missing.append("QT_X11_NO_MITSHM=1")
        if not has_imfix:
            missing.append("LD_PRELOAD=libdoublecmd-imfix.so")
        return False, f"{self.dc_wrapper_dst} missing {', '.join(missing)}"

    def _check_imfix_so(self) -> tuple[bool, str]:
        """Verify ~/.local/lib/libdoublecmd-imfix.so exists and exports sendEvent@@Qt_5."""
        if not self.imfix_so_dst.exists():
            return False, f"missing ({self.imfix_so_dst}; install g++ qtbase5-dev and re-run --apply)"
        nm_bin = shutil.which("nm")
        if nm_bin:
            res = subprocess.run(
                [nm_bin, "-D", "--defined-only", str(self.imfix_so_dst)],
                capture_output=True,
                text=True,
            )
            if (
                res.returncode != 0
                or "_ZN16QCoreApplication9sendEventEP7QObjectP6QEvent@@Qt_5" not in res.stdout
            ):
                return False, f"{self.imfix_so_dst} missing sendEvent@@Qt_5 export"
        return True, f"{self.imfix_so_dst} (QCoreApplication::sendEvent@@Qt_5)"

    def _check_nautilus_shim(self) -> tuple[bool, str]:
        """Verify ~/.local/bin/nautilus intercepts --select and forwards to Double Commander."""
        if not self.system_nautilus_bin:
            return True, "not needed (system nautilus not installed)"
        if not self.nautilus_shim_dst.exists():
            return False, f"missing ({self.nautilus_shim_dst})"
        if not os.access(self.nautilus_shim_dst, os.X_OK):
            return False, f"not executable ({self.nautilus_shim_dst})"
        txt = self.nautilus_shim_dst.read_text(encoding="utf-8", errors="ignore")
        if "--select" in txt and "--show-items" in txt and self.system_nautilus_bin in txt:
            return True, f"{self.nautilus_shim_dst} (--select -> doublecmd; other -> {self.system_nautilus_bin})"
        return False, f"{self.nautilus_shim_dst} missing expected --select forwarding"

    def _check_shortcuts_scf(self) -> tuple[bool, str]:
        """Verify shortcuts.scf has F1 cm_HelpIndex removed and F2-F9 scoped to Files Panel."""
        if not self.shortcuts_scf_path.exists():
            return False, f"missing ({self.shortcuts_scf_path})"
        tree = ET.parse(self.shortcuts_scf_path)
        bad_f1 = False
        unscoped: list[str] = []
        for form in tree.getroot().findall(".//Form"):
            if form.get("Name") != "Main":
                continue
            for hk in form.findall("Hotkey"):
                sc = (hk.findtext("Shortcut") or "").strip()
                cmd = (hk.findtext("Command") or "").strip()
                if sc == "F1" and cmd == "cm_HelpIndex":
                    bad_f1 = True
                elif sc in F_KEY_SCOPED:
                    controls = {(c.text or "").strip() for c in hk.findall("Control")}
                    if "Files Panel" not in controls:
                        unscoped.append(sc)
        if not bad_f1 and not unscoped:
            return True, f"{self.shortcuts_scf_path} (F1 removed, F2-F9 scoped to Files Panel)"
        parts = []
        if bad_f1:
            parts.append("F1 cm_HelpIndex still present")
        if unscoped:
            parts.append(f"unscoped: {','.join(sorted(set(unscoped)))}")
        return False, "; ".join(parts)

    def _bootstrap_initial_xml(self) -> None:
        """Generate native initial doublecmd.xml briefly if GUI session is available."""
        if self.home != Path.home().resolve():
            return
        if not (os.environ.get("DISPLAY") or os.environ.get("WAYLAND_DISPLAY")):
            return
        if not Path(self.doublecmd_bin).exists():
            return
        proc = subprocess.Popen(
            [self.doublecmd_bin, "--no-splash"],
            stdin=subprocess.DEVNULL,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            start_new_session=True,
        )
        time.sleep(1.8)
        proc.terminate()
        try:
            proc.wait(timeout=4.0)
        except subprocess.TimeoutExpired:
            proc.kill()
        self._cleanup_stale_ipc()

    @staticmethod
    def _ensure_xml_path(root: ET.Element, parts: list[str]) -> ET.Element:
        """Traverse or create nested XML child elements under root."""
        cur = root
        for part in parts:
            nxt = cur.find(part)
            if nxt is None:
                nxt = ET.SubElement(cur, part)
            cur = nxt
        return cur

    def _configure_default_columns(self, root: ET.Element) -> None:
        """Update the Default ColumnsSet to show full filenames, size, and date."""
        lang = (
            os.environ.get("LC_ALL")
            or os.environ.get("LC_MESSAGES")
            or os.environ.get("LANG")
            or ""
        )
        is_zh = lang.lower().startswith("zh")

        col_sets = root.find("ColumnsSets")
        if col_sets is None:
            col_sets = ET.SubElement(root, "ColumnsSets")

        target_set: ET.Element | None = None
        for cs in col_sets.findall("ColumnsSet"):
            name_el = cs.find("Name")
            if name_el is not None and name_el.text == "Default":
                target_set = cs
                break

        if target_set is None:
            target_set = ET.SubElement(col_sets, "ColumnsSet", {"UseFrameCursor": "False"})
            ET.SubElement(target_set, "Name").text = "Default"
            ET.SubElement(target_set, "CustomView").text = "False"
            ET.SubElement(target_set, "FileSystem").text = "<General>"
            ET.SubElement(target_set, "PixelsPerInch").text = "96"
            ET.SubElement(target_set, "CursorBorder", {"Enabled": "False"})

        existing_cols = target_set.find("Columns")
        existing_first_title = None
        if existing_cols is not None:
            first_col = existing_cols.find("Column/Title")
            if first_col is not None and first_col.text:
                existing_first_title = first_col.text
            target_set.remove(existing_cols)

        if existing_first_title and any("\u4e00" <= ch <= "\u9fff" for ch in existing_first_title):
            is_zh = True

        titles = ("名称", "大小", "日期") if is_zh else ("Name", "Size", "Date")
        specs = [
            (titles[0], "B9510BE2-CFC9-4CD5-A762-F28CD747D433", "[DC().GETFILENAME{}]", "680", "0"),
            (titles[1], "84EC73BC-D9F5-48D1-86B6-77595370773A", "[DC().GETFILESIZE{}]", "75", "1"),
            (titles[2], "22DC0761-9DB2-4651-A0CA-DA2F2EED7069", "[DC().GETFILETIME{}]", "140", "1"),
        ]

        cols_el = ET.SubElement(target_set, "Columns")
        for title, uid, func_str, width, align in specs:
            col = ET.SubElement(cols_el, "Column")
            ET.SubElement(col, "Title").text = title
            ET.SubElement(col, "Unique").text = uid
            ET.SubElement(col, "FuncString").text = func_str
            ET.SubElement(col, "Width").text = width
            ET.SubElement(col, "Align").text = align
            font = ET.SubElement(col, "Font")
            ET.SubElement(font, "Name").text = "default"
            ET.SubElement(font, "Size").text = "10"
            ET.SubElement(font, "Style").text = "1"
            ET.SubElement(font, "Quality").text = "0"
            ET.SubElement(col, "UseInvertedSelection").text = "False"
            ET.SubElement(col, "UseInactiveSelColor").text = "False"
            ET.SubElement(col, "Overcolor").text = "True"

    def status(self) -> int:
        """Print current configuration state and return 0 if fully configured."""
        all_ok = True
        wrap_ok, wrap_detail = self._check_wrapper_script()
        imfix_ok, imfix_detail = self._check_imfix_so()
        naut_ok, naut_detail = self._check_nautilus_shim()
        checks = [
            ("System doublecmd binary", Path(self.system_doublecmd_bin).exists(), self.system_doublecmd_bin),
            ("Qt5 wrapper script", wrap_ok, wrap_detail),
            ("Qt5 IME multi-char fix", imfix_ok, imfix_detail),
            ("Nautilus --select shim", naut_ok, naut_detail),
            ("FileManager1 bridge script", self.fm1_script_dst.exists(), str(self.fm1_script_dst)),
            ("FileManager1 D-Bus service", self.dbus_service_dst.exists(), str(self.dbus_service_dst)),
            ("Desktop launcher override", self.desktop_file_dst.exists(), str(self.desktop_file_dst)),
        ]
        for label, ok, detail in checks:
            mark = "OK" if ok else "MISSING"
            print(f"[{mark}] {label}: {detail}")
            all_ok = all_ok and ok

        if self.dc_xml_path.exists():
            tree = ET.parse(self.dc_xml_path)
            root = tree.getroot()
            for rel_path, expected in XML_SETTINGS.items():
                el = root.find(rel_path)
                actual = el.text.strip() if (el is not None and el.text) else None
                ok = actual == expected
                print(f"[{'OK' if ok else 'DIFF'}] XML {rel_path} = {actual} (expected {expected})")
                all_ok = all_ok and ok
            col_func = root.find("ColumnsSets/ColumnsSet/Columns/Column/FuncString")
            func_val = col_func.text if col_func is not None else None
            ok = func_val == "[DC().GETFILENAME{}]"
            print(f"[{'OK' if ok else 'DIFF'}] XML First Column = {func_val}")
            all_ok = all_ok and ok
        else:
            print(f"[MISSING] doublecmd.xml: {self.dc_xml_path}")
            all_ok = False

        scf_ok, scf_detail = self._check_shortcuts_scf()
        print(f"[{'OK' if scf_ok else 'DIFF'}] shortcuts.scf IME fix: {scf_detail}")
        all_ok = all_ok and scf_ok

        preedit_ok, preedit_detail = self._check_fcitx5_preedit()
        print(f"[{'OK' if preedit_ok else 'DIFF'}] Fcitx5 preedit guard: {preedit_detail}")
        all_ok = all_ok and preedit_ok

        return 0 if all_ok else 1

    def revert(self) -> None:
        """Remove user-level wrapper, imfix shim, nautilus shim, D-Bus, and desktop overrides and reload session services."""
        for path in (
            self.dc_wrapper_dst,
            self.imfix_so_dst,
            self.imfix_src_dst,
            self.imfix_ver_dst,
            self.nautilus_shim_dst,
            self.dbus_service_dst,
            self.fm1_script_dst,
            self.open_wrapper_dst,
            self.desktop_file_dst,
        ):
            path.unlink(missing_ok=True)
        self._revert_fcitx5_preedit()
        self._reload_desktop_and_dbus()


def parse_args() -> argparse.Namespace:
    """Parse CLI options for apply, status, or revert modes."""
    parser = argparse.ArgumentParser(
        description="Configure Double Commander desktop integration and preferences."
    )
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--apply", action="store_true", help="Apply desktop and XML configuration.")
    group.add_argument("--status", action="store_true", help="Check current configuration state.")
    group.add_argument("--revert", action="store_true", help="Remove user-level D-Bus and launcher overrides.")
    parser.add_argument(
        "--restart",
        action="store_true",
        help="Stop running Double Commander before patching XML and relaunch afterward.",
    )
    parser.add_argument(
        "--home",
        type=Path,
        default=Path.home(),
        help="Target user home directory (default: current user HOME).",
    )
    return parser.parse_args()


def main() -> int:
    """Entry point for Double Commander setup CLI."""
    args = parse_args()
    configurator = DoubleCmdConfigurator(
        home_dir=args.home,
        script_dir=Path(__file__).resolve().parent,
    )

    if args.status:
        return configurator.status()

    if args.revert:
        configurator.revert()
        print("Reverted user-level Double Commander D-Bus and launcher overrides.")
        return 0

    is_live_home = configurator.home == Path.home().resolve()
    if is_live_home:
        issues = configurator.check_prerequisites()
        if issues:
            for issue in issues:
                print(f"ERROR: {issue}", file=sys.stderr)
            return 2

        running = configurator.find_running_pids()
        if running:
            if not args.restart:
                print(
                    f"ERROR: Double Commander is currently running (PIDs: {running}). "
                    "Close it first or re-run with --restart so exit does not overwrite doublecmd.xml.",
                    file=sys.stderr,
                )
                return 3
            if not configurator.stop_running_instances():
                print("ERROR: Failed to stop running Double Commander instances.", file=sys.stderr)
                return 4

    imfix_ok, imfix_detail = configurator.install_desktop_and_dbus()
    if not imfix_ok:
        print(f"WARNING: Qt5 IME multi-char fix shim skipped: {imfix_detail}", file=sys.stderr)
    xml_path = configurator.patch_doublecmd_xml()
    scf_path = configurator.patch_shortcuts_scf()
    fcitx_patched = configurator.patch_fcitx5_preedit()
    extras: list[str] = []
    if imfix_ok:
        extras.append("libdoublecmd-imfix.so")
    if configurator.system_nautilus_bin:
        extras.append("nautilus --select shim")
    if fcitx_patched:
        extras.append("Fcitx5 FCITX_NO_PREEDIT_APPS")
    extra_note = f" + {' / '.join(extras)}" if extras else ""
    if scf_path is not None:
        print(f"Configured Double Commander integration{extra_note} and patched {xml_path} & {scf_path}")
    else:
        print(f"Configured Double Commander integration{extra_note} and patched {xml_path} (shortcuts.scf not present yet)")

    if is_live_home and args.restart:
        configurator.launch_detached()
        print("Relaunched Double Commander.")

    return 0


if __name__ == "__main__":
    sys.exit(main())
