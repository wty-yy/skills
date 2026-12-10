# Switch AGY Architecture & Technical Reference

## 1. Why Isolated `HOME` Alone Is Insufficient

On Linux desktop environments running GNOME Keyring (or any `org.freedesktop.secrets` provider), both Antigravity CLI (`agy`) and Antigravity Desktop App resolve OAuth credentials via the session D-Bus secret service before checking file-backed storage. Setting only `HOME="$HOME/.agy2-home"` still points to the same `DBUS_SESSION_BUS_ADDRESS`, causing both accounts to read and overwrite the same GNOME Keyring entry.

Two distinct D-Bus strategies are used because CLI and Desktop App have different desktop integration requirements:

| Component | `agy1` (Default) | `agy2..agyN` (Isolated) | Credential Storage |
| --- | --- | --- | --- |
| Antigravity CLI (`agy` / `agy<N>`) | Real `$HOME` + real session D-Bus | `HOME=$REAL_HOME/.agy<N>-home`, `XDG_*` inside profile home, `DBUS_SESSION_BUS_ADDRESS=unix:path=$PROFILE_HOME/.no-dbus` | `agy1`: GNOME Keyring; `agy<N>`: `~/.agy<N>-home/.gemini/antigravity-cli/antigravity-oauth-token` (`0600`) |
| Antigravity Desktop App (`antigravity-launcher`) | Real `$HOME`, removes `~/.gemini/jetski-standalone-oauth-token` symlink, real session D-Bus | Real `$HOME`, symlinks `~/.gemini/jetski-standalone-oauth-token` → `~/.agy<N>-home/.gemini/antigravity-cli/antigravity-oauth-token`, runs behind `xdg-dbus-proxy --filter` | `agy1`: GNOME Keyring; `agy<N>`: standalone OAuth token symlink (Desktop App skips blocked Keyring and falls back to the standalone token) |

## 2. `xdg-dbus-proxy --filter` Allowlist

Disabling D-Bus entirely for the Electron Desktop App breaks input methods (Fcitx5/IBus), file dialogs, system notifications, and desktop integration. `antigravity-launcher` spawns one shared background proxy per user session at `${XDG_RUNTIME_DIR:-/run/user/$(id -u)}/antigravity-filtered-dbus.sock` (PID stored in `antigravity-filtered-dbus.pid`) with `--filter` and an explicit `--talk` allowlist:

| Allowed D-Bus Name | Purpose |
| --- | --- |
| `org.freedesktop.portal.Fcitx`, `org.fcitx.Fcitx5`, `org.fcitx.Fcitx-0`, `org.fcitx.Fcitx-1`, `org.fcitx.GnomeHelper` | Fcitx5 / Fcitx CJK input method support inside Electron |
| `org.freedesktop.portal.IBus` | IBus input method support |
| `org.freedesktop.portal.Desktop`, `org.freedesktop.portal.Documents` | XDG desktop portals (file chooser, open URI, theme/color scheme) |
| `org.freedesktop.FileManager1` | "Show in folder" / reveal file in default file manager |
| `org.freedesktop.Notifications`, `org.gtk.Notifications` | Desktop toast notifications |
| `org.a11y.Bus` | Accessibility bus (avoids Electron AT-SPI startup stalls) |
| `org.gnome.SettingsDaemon.XSettings` | Font rendering, DPI scaling, and GTK theme settings |
| `org.gnome.ScreenSaver` | Idle / screen-lock state queries |

Services intentionally omitted (blocked by `--filter`): `org.freedesktop.secrets`, `org.gnome.keyring`, `org.gnome.keyring.SystemPrompter`.

## 3. Symlink Matrix (`agy-profile`)

Every isolated profile directory `$REAL_HOME/.<profile>-home` (mode `0700`) selectively symlinks shared user data while keeping authentication and per-account runtime state isolated.

### Shared via Symlinks (created only when source exists in `$REAL_HOME`)

| Path inside `~/.<profile>-home` | Purpose |
| --- | --- |
| `.local/bin` | Single `agy` binary and unified auto-updates across all accounts |
| `.gemini/antigravity-cli/conversations`, `brain`, `annotations`, `settings.json` | Shared conversation history, artifacts, and CLI preferences |
| `.gemini/config/skills`, `AGENTS.md`, `mcp_config.json`, `plugins` | Shared skills, global instructions, MCP servers, and plugins |
| `.config/gh`, `.config/git`, `.config/pip`, `.config/uv` | Common CLI developer tool configs (never `.config/antigravity`) |
| `.ssh`, `.gitconfig`, `.gitignore_global`, `.git-credentials`, `.gnupg`, `.netrc`, shell/editor/tmux dotfiles, `.claude`, `.codex`, `.agents`, common workspace dirs | Preserves normal shell, git, SSH, and workspace ergonomics inside `agy<N>` tool calls |

### Isolated per Account (never symlinked to `$REAL_HOME`)

| Path inside `~/.<profile>-home` | Reason for Isolation |
| --- | --- |
| `.gemini/antigravity-cli/antigravity-oauth-token` | Account-specific OAuth credential (`0600`) |
| `.gemini/antigravity-cli/installation_id`, `presence/`, `log/`, `cache/`, `crashes/`, `history.jsonl`, `jetski_state.pbtxt` | Independent per-profile runtime identity, presence locks, and logs |
| `.gemini/config/config.json` | Copied once from `$REAL_HOME` (`0600`) if missing, then diverges independently |
| `.config/antigravity/` | Isolated XDG config root (never shared with `$REAL_HOME/.config/antigravity`) |
| `.local/share/`, `.cache/` | Isolated XDG data and cache directories |

## 4. Nested Subshell Safety & Scaling to `agy3..agyN`

- **Nested invocation guard**: `agy-profile` exports `SWITCH_AGY_REAL_HOME="$REAL_HOME"` before overriding `HOME="$PROFILE_HOME"`. All scripts also strip a trailing `/.agy[0-9]+-home` suffix if `SWITCH_AGY_REAL_HOME` is unset, preventing nested `.agy2-home/.agy3-home` directories when invoking another profile or `antigravity-switch` from inside an `agy2` shell.
- **Scaling to N accounts**: All isolated profiles share `~/.local/bin/agy-profile` and the single filtered `xdg-dbus-proxy` socket. Adding `agy3` requires only running `setup_switch_agy.sh --accounts 3` (or `--profile agy3`), signing in once via `agy3`, and switching with `antigravity-switch agy3` or the generated `LaunchAgy3` desktop action.
- **Local configuration files (mode `0600` under `~/.config/antigravity/`, mode `0700`)**:
  - `switch-agy.conf`: Optional `APP_BIN=` / `AGY_BIN=` overrides.
  - `desktop-account`: Current default Desktop App account name (`agy1`, `agy2`, ...).
  - `account-labels.env`: Optional local display labels (`agy1=...`, `agy2=...`) read safely without `source`/`eval`, keeping personal identifiers out of version control.
