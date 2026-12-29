#!/usr/bin/python3
"""Provide the org.freedesktop.FileManager1 D-Bus service backed by Double Commander.

Overview:
    Registers org.freedesktop.FileManager1 on the session D-Bus and forwards
    ShowFolders, ShowItems, and ShowItemProperties requests to Double Commander
    in single-instance new-tab mode (-C -T). Exits automatically after idle timeout.
    Also provides a --show-items CLI mode used by the ~/.local/bin/nautilus
    --select shim for apps (such as Linux WeChat) that bypass FileManager1.

Quick Start:
    /usr/bin/python3 ~/.local/bin/doublecmd-filemanager1.py
    /usr/bin/python3 ~/.local/bin/doublecmd-filemanager1.py --show-items /path/to/file

Notes:
    Uses /usr/bin/python3 explicitly so conda or virtualenv Python environments
    do not shadow system PyGObject (gi.repository.Gio / GLib) bindings.
"""

import os
import shutil
import subprocess
import sys

import gi

gi.require_version("Gio", "2.0")
gi.require_version("GLib", "2.0")
from gi.repository import Gio, GLib

IFACE_XML = """
<node>
  <interface name="org.freedesktop.FileManager1">
    <method name="ShowFolders">
      <arg type="as" name="URIs" direction="in"/>
      <arg type="s" name="StartupId" direction="in"/>
    </method>
    <method name="ShowItems">
      <arg type="as" name="URIs" direction="in"/>
      <arg type="s" name="StartupId" direction="in"/>
    </method>
    <method name="ShowItemProperties">
      <arg type="as" name="URIs" direction="in"/>
      <arg type="s" name="StartupId" direction="in"/>
    </method>
    <property name="OpenLocations" type="as" access="read"/>
    <property name="OpenWindowsWithLocations" type="a{sas}" access="read"/>
  </interface>
</node>
"""

ARCHIVE_EXTS = {
    ".zip", ".jar", ".tar", ".gz", ".tgz", ".bz2", ".tbz", ".tbz2",
    ".xz", ".txz", ".zst", ".tzst", ".7z", ".rar", ".deb", ".rpm",
    ".iso", ".cpio", ".lzma", ".tlz", ".cab", ".arj", ".lzh", ".z",
}

IDLE_TIMEOUT_SECONDS = 60


class FileManager1Bridge:
    """Expose org.freedesktop.FileManager1 and dispatch paths to Double Commander.

    Maintains a GLib main-loop idle timer and resolves incoming file:// URIs or
    filesystem paths so regular files highlight in place while archives open
    their parent directory instead of stepping into WCX archive views.
    """

    def __init__(self, loop: GLib.MainLoop) -> None:
        """Initialize D-Bus introspection metadata and start the idle timer."""
        self.loop = loop
        self.idle_source_id: int | None = None
        user_wrapper = os.path.expanduser("~/.local/bin/doublecmd")
        if os.path.isfile(user_wrapper) and os.access(user_wrapper, os.X_OK):
            self.doublecmd_bin = user_wrapper
        else:
            self.doublecmd_bin = shutil.which("doublecmd") or "/usr/bin/doublecmd"
        self.node_info = Gio.DBusNodeInfo.new_for_xml(IFACE_XML)
        self.iface_info = self.node_info.lookup_interface("org.freedesktop.FileManager1")
        self.reset_idle_timer()

    def reset_idle_timer(self) -> None:
        """Restart the inactivity timer that terminates the service when idle."""
        if self.idle_source_id is not None:
            GLib.source_remove(self.idle_source_id)
        self.idle_source_id = GLib.timeout_add_seconds(
            IDLE_TIMEOUT_SECONDS, self._on_idle_timeout
        )

    def _on_idle_timeout(self) -> bool:
        """Quit the GLib main loop once the idle timeout elapses."""
        self.idle_source_id = None
        self.loop.quit()
        return GLib.SOURCE_REMOVE

    @staticmethod
    def uri_to_local_path(uri: str) -> str | None:
        """Convert a file URI or raw path string into an absolute local path."""
        if not uri or not uri.strip():
            return None
        cleaned = uri.strip()
        if "://" in cleaned:
            return Gio.File.new_for_uri(cleaned).get_path()
        return os.path.abspath(os.path.expanduser(cleaned))

    @staticmethod
    def existing_parent_dir(path: str) -> str:
        """Walk upward until an existing directory is found, falling back to HOME."""
        cur = path
        while cur and cur != "/" and not os.path.exists(cur):
            cur = os.path.dirname(cur)
        if cur and os.path.isdir(cur):
            return cur
        if cur and os.path.exists(cur):
            return os.path.dirname(cur)
        return os.path.expanduser("~")

    def resolve_target(self, uri: str, folder_only: bool) -> str | None:
        """Map an incoming URI to the path argument passed to Double Commander.

        Args:
            uri: Target URI or filesystem path from the D-Bus caller.
            folder_only: True for ShowFolders, False for ShowItems/Properties.

        Returns:
            Resolved filesystem path for Double Commander, or None if empty.
        """
        path = self.uri_to_local_path(uri)
        if not path:
            return None

        if folder_only:
            if os.path.isdir(path):
                return path
            return self.existing_parent_dir(os.path.dirname(path))

        if os.path.isfile(path):
            _, ext = os.path.splitext(path.lower())
            if ext in ARCHIVE_EXTS:
                return os.path.dirname(path)
            return path

        if os.path.isdir(path):
            return path

        return self.existing_parent_dir(path)

    def open_in_doublecmd(
        self, uris: list[str], startup_id: str, folder_only: bool
    ) -> None:
        """Spawn Double Commander asynchronously in client new-tab mode."""
        targets: list[str] = []
        for uri in uris:
            target = self.resolve_target(uri, folder_only=folder_only)
            if target and target not in targets:
                targets.append(target)

        if not targets:
            targets = [os.path.expanduser("~")]

        env = os.environ.copy()
        if startup_id:
            env["DESKTOP_STARTUP_ID"] = startup_id

        for target in targets:
            subprocess.Popen(
                [self.doublecmd_bin, "-C", "-T", target],
                env=env,
                stdin=subprocess.DEVNULL,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                start_new_session=True,
            )

    def on_bus_acquired(self, connection: Gio.DBusConnection, _name: str) -> None:
        """Register /org/freedesktop/FileManager1 before claiming the bus name."""
        connection.register_object(
            "/org/freedesktop/FileManager1",
            self.iface_info,
            self.on_method_call,
            self.on_get_property,
            None,
        )

    def on_name_lost(self, _connection: Gio.DBusConnection | None, _name: str) -> None:
        """Exit cleanly if another service replaces org.freedesktop.FileManager1."""
        self.loop.quit()

    def on_method_call(
        self,
        _connection: Gio.DBusConnection,
        _sender: str,
        _object_path: str,
        _interface_name: str,
        method_name: str,
        parameters: GLib.Variant,
        invocation: Gio.DBusMethodInvocation,
    ) -> None:
        """Handle ShowFolders, ShowItems, and ShowItemProperties calls."""
        self.reset_idle_timer()
        try:
            if method_name == "ShowFolders":
                uris, startup_id = parameters.unpack()
                self.open_in_doublecmd(list(uris), startup_id, folder_only=True)
                invocation.return_value(None)
            elif method_name in ("ShowItems", "ShowItemProperties"):
                uris, startup_id = parameters.unpack()
                self.open_in_doublecmd(list(uris), startup_id, folder_only=False)
                invocation.return_value(None)
            else:
                invocation.return_dbus_error(
                    "org.freedesktop.DBus.Error.UnknownMethod",
                    f"Unknown method: {method_name}",
                )
        except Exception as exc:  # pragma: no cover
            invocation.return_dbus_error(
                "org.freedesktop.FileManager1.Error.Failed",
                str(exc),
            )

    def on_get_property(
        self,
        _connection: Gio.DBusConnection,
        _sender: str,
        _object_path: str,
        _interface_name: str,
        property_name: str,
    ) -> GLib.Variant | None:
        """Return empty location maps expected by GNOME extensions like Dash-to-Dock."""
        if property_name == "OpenLocations":
            return GLib.Variant("as", [])
        if property_name == "OpenWindowsWithLocations":
            return GLib.Variant("a{sas}", {})
        return None


def main() -> int:
    """Start the D-Bus owner loop for org.freedesktop.FileManager1, or open CLI items."""
    if len(sys.argv) >= 2 and sys.argv[1] == "--show-items":
        loop = GLib.MainLoop()
        service = FileManager1Bridge(loop)
        if service.idle_source_id is not None:
            GLib.source_remove(service.idle_source_id)
            service.idle_source_id = None
        service.open_in_doublecmd(sys.argv[2:], "", folder_only=False)
        return 0

    loop = GLib.MainLoop()
    service = FileManager1Bridge(loop)
    owner_id = Gio.bus_own_name(
        Gio.BusType.SESSION,
        "org.freedesktop.FileManager1",
        Gio.BusNameOwnerFlags.ALLOW_REPLACEMENT | Gio.BusNameOwnerFlags.REPLACE,
        service.on_bus_acquired,
        None,
        service.on_name_lost,
    )
    try:
        loop.run()
    finally:
        Gio.bus_unown_name(owner_id)
    return 0


if __name__ == "__main__":
    sys.exit(main())
