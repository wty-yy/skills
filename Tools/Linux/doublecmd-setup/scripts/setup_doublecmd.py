#!/usr/bin/env python3
"""Configure Double Commander as the default Linux file manager with ergonomic defaults.

Overview:
    Installs user-level XDG MIME and D-Bus org.freedesktop.FileManager1 overrides
    so opening folders and clicking "Show in Folder" across browsers, Zotero, and
    IDEs exclusively opens Double Commander in a new tab (-C -T) without spawning
    GNOME Nautilus. Patches ~/.config/doublecmd/doublecmd.xml idempotently to enable
    single-instance mode, stem-only F2 rename selection, full filename column layout,
    hidden-file visibility, and move-on-drag-and-drop.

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
}


class DoubleCmdConfigurator:
    """Manage user-level Double Commander desktop integration and XML preferences.

    Coordinates safe process shutdown/relaunch, XML tree patching, and XDG/D-Bus
    file installation under a target home directory without requiring root privileges.
    """

    def __init__(self, home_dir: Path, script_dir: Path) -> None:
        """Resolve all target configuration and desktop integration paths."""
        self.home = home_dir.expanduser().resolve()
        self.script_dir = script_dir.resolve()
        self.doublecmd_bin = shutil.which("doublecmd") or "/usr/bin/doublecmd"

        self.bin_dir = self.home / ".local" / "bin"
        self.apps_dir = self.home / ".local" / "share" / "applications"
        self.dbus_dir = self.home / ".local" / "share" / "dbus-1" / "services"
        self.dc_config_dir = self.home / ".config" / "doublecmd"

        self.fm1_script_dst = self.bin_dir / "doublecmd-filemanager1.py"
        self.open_wrapper_dst = self.bin_dir / "doublecmd-open"
        self.dbus_service_dst = self.dbus_dir / "org.freedesktop.FileManager1.service"
        self.desktop_file_dst = self.apps_dir / "doublecmd.desktop"
        self.mimeapps_path = self.home / ".config" / "mimeapps.list"
        self.dc_xml_path = self.dc_config_dir / "doublecmd.xml"

    def check_prerequisites(self) -> list[str]:
        """Return missing system package diagnostics if prerequisites are absent."""
        issues: list[str] = []
        if not Path(self.doublecmd_bin).exists():
            issues.append(
                "Double Commander binary not found. Install via: "
                "sudo apt update && sudo apt install -y doublecmd-gtk"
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

    def install_desktop_and_dbus(self) -> None:
        """Write helper scripts, D-Bus FileManager1 override, desktop file, and MIME association."""
        self.bin_dir.mkdir(parents=True, exist_ok=True)
        self.apps_dir.mkdir(parents=True, exist_ok=True)
        self.dbus_dir.mkdir(parents=True, exist_ok=True)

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
        checks = [
            ("doublecmd binary", Path(self.doublecmd_bin).exists(), self.doublecmd_bin),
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

        return 0 if all_ok else 1

    def revert(self) -> None:
        """Remove user-level D-Bus and desktop overrides and reload session services."""
        for path in (
            self.dbus_service_dst,
            self.fm1_script_dst,
            self.open_wrapper_dst,
            self.desktop_file_dst,
        ):
            path.unlink(missing_ok=True)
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

    configurator.install_desktop_and_dbus()
    xml_path = configurator.patch_doublecmd_xml()
    print(f"Configured Double Commander integration and patched {xml_path}")

    if is_live_home and args.restart:
        configurator.launch_detached()
        print("Relaunched Double Commander.")

    return 0


if __name__ == "__main__":
    sys.exit(main())
