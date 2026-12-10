#!/usr/bin/env bash
# Portable, idempotent installer for multi-account Antigravity CLI (agy/agy2..N)
# and Antigravity Desktop App switching on Linux.
set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
REAL_HOME="${SWITCH_AGY_REAL_HOME:-$HOME}"
if [[ "$REAL_HOME" =~ ^(.+)/\.agy[0-9]+-home$ ]]; then
  REAL_HOME="${BASH_REMATCH[1]}"
fi

BIN_DIR="$REAL_HOME/.local/bin"
APP_DIR="$REAL_HOME/.local/share/applications"
CONF_DIR="$REAL_HOME/.config/antigravity"
CONF_FILE="$CONF_DIR/switch-agy.conf"
LABELS_FILE="$CONF_DIR/account-labels.env"
MODE_FILE="$CONF_DIR/desktop-account"
DESKTOP_FILE="$APP_DIR/antigravity-desktop.desktop"
TOKEN_LINK="$REAL_HOME/.gemini/jetski-standalone-oauth-token"

ACCOUNTS=""
PROFILES=()
APP_BIN_OPT=""
AGY_BIN_OPT=""
ICON_OPT=""
LABELS=()
DRY_RUN=0
ACTION="install"

usage() {
  cat <<'EOF'
Usage: setup_switch_agy.sh [options]

Install, inspect, or uninstall multi-account Antigravity CLI (agy1/agy2..N)
and Antigravity Desktop App switching scripts under ~/.local and ~/.config.

Options:
  --accounts <N>          Total accounts to configure (default: 2 -> agy1 + agy2)
  --profile <agyN>        Install a specific isolated profile (repeatable, e.g. --profile agy2 --profile agy3)
  --app-bin <path>        Path to Antigravity Desktop App binary (auto-detected if omitted)
  --agy-bin <path>        Path to agy CLI binary (auto-detected if omitted)
  --icon <path-or-name>   Icon path or theme icon name for antigravity-desktop.desktop
  --label-agy1 <label>    Optional display label for agy1 (stored locally in account-labels.env)
  --label-agy2 <label>    Optional display label for agy2 (stored locally in account-labels.env)
  --label <acct>=<label>  Optional display label for any account (repeatable, e.g. --label agy3=team)
  --status                Show current installation status and dependencies (read-only)
  --dry-run               Preview planned actions without modifying any files
  --uninstall             Remove managed scripts, desktop entry, and switcher config (preserves ~/.agy*-home)
  -h, --help              Show this help message
EOF
}

die() {
  echo "Error: $*" >&2
  exit 1
}

read_kv_file() {
  local file="$1" key="$2"
  [[ -f "$file" ]] || return 1
  local line k v
  while IFS= read -r line || [[ -n "$line" ]]; do
    [[ -z "$line" || "$line" == \#* ]] && continue
    k="${line%%=*}"
    v="${line#*=}"
    if [[ "$k" == "$key" ]]; then
      if [[ "$v" == \"*\" && "$v" == *\" && ${#v} -ge 2 ]]; then
        v="${v:1:${#v}-2}"
      elif [[ "$v" == \'*\' && "$v" == *\' && ${#v} -ge 2 ]]; then
        v="${v:1:${#v}-2}"
      fi
      printf '%s\n' "$v"
      return 0
    fi
  done < "$file"
  return 1
}

upsert_kv_file() {
  local file="$1" key="$2" val="$3"
  val="${val//$'\n'/}"
  val="${val//$'\r'/}"
  if [[ "$DRY_RUN" -eq 1 ]]; then
    echo "[dry-run] set ${key}=${val} in ${file}"
    return 0
  fi
  mkdir -p "$(dirname -- "$file")"
  chmod 700 "$(dirname -- "$file")"
  local tmp
  tmp="$(mktemp "${file}.tmp.XXXXXX")"
  if [[ -f "$file" ]]; then
    local line
    while IFS= read -r line || [[ -n "$line" ]]; do
      [[ "${line%%=*}" == "$key" ]] && continue
      printf '%s\n' "$line" >> "$tmp"
    done < "$file"
  fi
  printf '%s=%s\n' "$key" "$val" >> "$tmp"
  chmod 600 "$tmp"
  mv -f -- "$tmp" "$file"
}

detect_agy_bin() {
  local candidate
  if [[ -n "$AGY_BIN_OPT" ]]; then
    printf '%s\n' "$AGY_BIN_OPT"
    return 0
  fi
  if candidate="$(read_kv_file "$CONF_FILE" AGY_BIN 2>/dev/null)" && [[ -n "$candidate" && -x "$candidate" ]]; then
    printf '%s\n' "$candidate"
    return 0
  fi
  if [[ -x "$BIN_DIR/agy" ]]; then
    printf '%s\n' "$BIN_DIR/agy"
    return 0
  fi
  if candidate="$(command -v agy 2>/dev/null || true)" && [[ -x "$candidate" ]]; then
    printf '%s\n' "$candidate"
    return 0
  fi
  return 1
}

detect_app_bin() {
  local candidate
  if [[ -n "$APP_BIN_OPT" ]]; then
    printf '%s\n' "$APP_BIN_OPT"
    return 0
  fi
  if candidate="$(read_kv_file "$CONF_FILE" APP_BIN 2>/dev/null)" && [[ -n "$candidate" && -x "$candidate" ]]; then
    printf '%s\n' "$candidate"
    return 0
  fi
  for candidate in \
    "$REAL_HOME/Programs/Antigravity/antigravity" \
    "/opt/Antigravity/antigravity" \
    "/usr/share/antigravity/antigravity" \
    "/usr/bin/antigravity"
  do
    if [[ -x "$candidate" ]]; then
      printf '%s\n' "$candidate"
      return 0
    fi
  done
  if candidate="$(command -v antigravity 2>/dev/null || true)" && [[ -x "$candidate" ]]; then
    printf '%s\n' "$candidate"
    return 0
  fi
  return 1
}

detect_icon() {
  if [[ -n "$ICON_OPT" ]]; then
    printf '%s\n' "$ICON_OPT"
    return 0
  fi
  if [[ -f "$DESKTOP_FILE" ]]; then
    local existing
    existing="$(awk -F= '/^Icon=/{sub(/^Icon=/,""); print; exit}' "$DESKTOP_FILE" || true)"
    if [[ -n "$existing" ]]; then
      printf '%s\n' "$existing"
      return 0
    fi
  fi
  local candidate
  for candidate in \
    "$REAL_HOME/Pictures/icons/antigravity-desktop.png" \
    "$REAL_HOME/.local/share/icons/antigravity-desktop.png" \
    "$REAL_HOME/.local/share/icons/antigravity.png"
  do
    if [[ -f "$candidate" ]]; then
      printf '%s\n' "$candidate"
      return 0
    fi
  done
  printf '%s\n' "antigravity"
}

desktop_exec_quote() {
  local p="$1"
  # Escape field-code marker '%' first per XDG Desktop Entry Spec
  p="${p//%/%%}"
  # If path contains any XDG Exec reserved characters, double-quote and escape
  # \, ", $, ` (double backslash accounts for desktop entry string unescaping).
  if [[ "$p" == *[[:space:]\"\'\\\>\<\~\|\&\;\$\*\?\#\(\)\`]* ]]; then
    p="${p//\\/\\\\\\\\}"
    p="${p//\"/\\\\\"}"
    p="${p//\$/\\\\\$}"
    p="${p//\`/\\\\\`}"
    printf '"%s"' "$p"
  else
    printf '%s' "$p"
  fi
}

render_profile_wrapper() {
  local profile="$1" dst="$BIN_DIR/$1"
  if [[ "$DRY_RUN" -eq 1 ]]; then
    echo "[dry-run] install wrapper ${dst} -> agy-profile ${profile}"
    return 0
  fi
  local tmp
  tmp="$(mktemp "${dst}.tmp.XXXXXX")"
  cat > "$tmp" <<EOF
#!/usr/bin/env bash
# Managed by switch-agy
set -euo pipefail
SCRIPT_DIR="\$(cd -- "\$(dirname -- "\${BASH_SOURCE[0]}")" && pwd -P)"
exec "\$SCRIPT_DIR/agy-profile" "${profile}" "\$@"
EOF
  chmod 755 "$tmp"
  mv -f -- "$tmp" "$dst"
}

install_script() {
  local name="$1"
  local src="$SCRIPT_DIR/$name"
  local dst="$BIN_DIR/$name"
  [[ -f "$src" ]] || die "missing bundled script: $src"
  if [[ "$DRY_RUN" -eq 1 ]]; then
    echo "[dry-run] install ${dst} (0755) from ${src}"
    return 0
  fi
  install -m 755 -- "$src" "$dst"
}

format_action_name() {
  local acct="$1" label=""
  # Check pending CLI labels first (supports --dry-run accuracy), then labels file
  local pair
  for pair in "${LABELS[@]+"${LABELS[@]}"}"; do
    if [[ "${pair%%=*}" == "$acct" ]]; then
      label="${pair#*=}"
    fi
  done
  if [[ -z "$label" ]]; then
    label="$(read_kv_file "$LABELS_FILE" "$acct" 2>/dev/null || true)"
  fi
  if [[ -n "$label" ]]; then
    printf 'Launch with %s (%s)' "$acct" "$label"
  else
    printf 'Launch with %s' "$acct"
  fi
}

render_desktop_file() {
  local icon="$1"
  shift
  local profiles=("$@")
  local launcher_exec
  launcher_exec="$(desktop_exec_quote "$BIN_DIR/antigravity-launcher")"

  local actions="LaunchAgy1;"
  local p cap
  for p in "${profiles[@]}"; do
    cap="LaunchAgy${p#agy}"
    actions+="${cap};"
  done

  if [[ "$DRY_RUN" -eq 1 ]]; then
    echo "[dry-run] render ${DESKTOP_FILE} (Icon=${icon}, Actions=${actions})"
    return 0
  fi

  mkdir -p "$APP_DIR"
  local tmp
  tmp="$(mktemp "${DESKTOP_FILE}.tmp.XXXXXX")"
  {
    cat <<EOF
# Managed by switch-agy
[Desktop Entry]
Version=1.0
Type=Application
Name=Antigravity Desktop
Comment=Antigravity - Agentic Desktop Application
Exec=${launcher_exec} %U
Icon=${icon}
Terminal=false
Categories=Development;IDE;
StartupNotify=true
StartupWMClass=antigravity
Keywords=antigravity;ai;agent;desktop;
Actions=${actions}

[Desktop Action LaunchAgy1]
Name=$(format_action_name agy1)
Exec=${launcher_exec} --account=agy1
EOF
    for p in "${profiles[@]}"; do
      cap="LaunchAgy${p#agy}"
      cat <<EOF

[Desktop Action ${cap}]
Name=$(format_action_name "$p")
Exec=${launcher_exec} --account=${p}
EOF
    done
  } > "$tmp"
  chmod 644 "$tmp"
  mv -f -- "$tmp" "$DESKTOP_FILE"

  if command -v desktop-file-validate >/dev/null 2>&1; then
    desktop-file-validate "$DESKTOP_FILE"
  fi
  if command -v update-desktop-database >/dev/null 2>&1; then
    update-desktop-database "$APP_DIR" >/dev/null 2>&1 || true
  fi
}

collect_profiles() {
  local -a merged=()
  local seen="" p n

  if [[ -n "$ACCOUNTS" ]]; then
    [[ "$ACCOUNTS" =~ ^[0-9]+$ && "$ACCOUNTS" -ge 2 ]] || die "--accounts must be an integer >= 2"
    for ((n = 2; n <= ACCOUNTS; n++)); do
      PROFILES+=("agy${n}")
    done
  fi

  if [[ ${#PROFILES[@]} -eq 0 ]]; then
    PROFILES=("agy2")
  fi

  for p in "${PROFILES[@]}"; do
    [[ "$p" =~ ^agy([2-9]|[1-9][0-9]+)$ ]] || die "invalid profile '$p' (expected agy2, agy3, ...)"
    if [[ " $seen " != *" $p "* ]]; then
      seen+=" $p"
      merged+=("$p")
    fi
  done

  printf '%s\n' "${merged[@]}"
}

cmd_status() {
  local agy_bin app_bin proxy_bin mode="agy1"
  agy_bin="$(detect_agy_bin || true)"
  app_bin="$(detect_app_bin || true)"
  proxy_bin="$(command -v xdg-dbus-proxy 2>/dev/null || true)"
  if [[ -f "$MODE_FILE" ]]; then
    mode="$(tr -d '[:space:]' < "$MODE_FILE")"
    [[ -n "$mode" ]] || mode="agy1"
  fi

  echo "HOME:             $REAL_HOME"
  echo "agy CLI binary:   ${agy_bin:-(not found)}"
  echo "Desktop App bin:  ${app_bin:-(not found)}"
  echo "xdg-dbus-proxy:   ${proxy_bin:-(missing - needed for Desktop App switching)}"
  echo "Default desktop:  $mode"
  if [[ -L "$TOKEN_LINK" ]]; then
    echo "Token symlink:    $TOKEN_LINK -> $(readlink -- "$TOKEN_LINK")"
  else
    echo "Token symlink:    (none - GNOME Keyring / agy1 mode)"
  fi

  local f
  for f in agy-profile antigravity-launcher antigravity-switch; do
    if [[ -x "$BIN_DIR/$f" ]]; then
      echo "Installed bin:    $BIN_DIR/$f"
    else
      echo "Missing bin:      $BIN_DIR/$f"
    fi
  done

  local found_profiles=0 w
  for w in "$BIN_DIR"/agy[0-9]*; do
    [[ -e "$w" ]] || continue
    local pname="${w##*/}"
    [[ "$pname" =~ ^agy([2-9]|[1-9][0-9]+)$ ]] || continue
    found_profiles=1
    local tpath="$REAL_HOME/.${pname}-home/.gemini/antigravity-cli/antigravity-oauth-token"
    local tstate="not signed in"
    [[ -f "$tpath" ]] && tstate="token present"
    echo "Profile wrapper:  $w (${tstate})"
  done
  if [[ "$found_profiles" -eq 0 ]]; then
    echo "Profile wrapper:  (none installed)"
  fi

  if [[ -f "$DESKTOP_FILE" ]]; then
    echo "Desktop entry:    $DESKTOP_FILE"
  else
    echo "Desktop entry:    (not installed)"
  fi
}

cmd_uninstall() {
  local runtime_dir="${XDG_RUNTIME_DIR:-/run/user/$(id -u)}"
  local pid_file="${runtime_dir}/antigravity-filtered-dbus.pid"
  local sock_file="${runtime_dir}/antigravity-filtered-dbus.sock"
  local lock_file="${runtime_dir}/antigravity-switch-agy-dbus.lock"

  remove_file() {
    local target="$1"
    if [[ -e "$target" || -L "$target" ]]; then
      if [[ "$DRY_RUN" -eq 1 ]]; then
        echo "[dry-run] remove ${target}"
      else
        rm -f -- "$target"
        echo "Removed: ${target}"
      fi
    fi
  }

  local w
  for w in "$BIN_DIR"/agy[0-9]*; do
    [[ -f "$w" ]] || continue
    local pname="${w##*/}"
    [[ "$pname" =~ ^agy([2-9]|[1-9][0-9]+)$ ]] || continue
    if grep -q '^# Managed by switch-agy$' "$w" 2>/dev/null; then
      remove_file "$w"
    else
      echo "Preserved unmanaged script: $w"
    fi
  done

  local f
  for f in agy-profile antigravity-launcher antigravity-switch; do
    if [[ -f "$BIN_DIR/$f" ]] && grep -q '^# Managed by switch-agy$' "$BIN_DIR/$f" 2>/dev/null; then
      remove_file "$BIN_DIR/$f"
    fi
  done

  if [[ -f "$DESKTOP_FILE" || -L "$DESKTOP_FILE" ]]; then
    if grep -q '^# Managed by switch-agy$' "$DESKTOP_FILE" 2>/dev/null; then
      remove_file "$DESKTOP_FILE"
    else
      echo "Preserved unmanaged desktop entry: $DESKTOP_FILE"
    fi
  fi
  if [[ -L "$TOKEN_LINK" ]]; then
    remove_file "$TOKEN_LINK"
  fi
  remove_file "$MODE_FILE"
  remove_file "$CONF_FILE"

  if [[ -f "$pid_file" ]]; then
    local old_pid old_comm
    old_pid="$(tr -d '[:space:]' < "$pid_file" 2>/dev/null || true)"
    if [[ -n "$old_pid" ]] && kill -0 "$old_pid" 2>/dev/null; then
      old_comm="$(ps -p "$old_pid" -o comm= 2>/dev/null | tr -d '[:space:]' || true)"
      if [[ "$old_comm" == "xdg-dbus-proxy" ]]; then
        if [[ "$DRY_RUN" -eq 1 ]]; then
          echo "[dry-run] stop xdg-dbus-proxy PID ${old_pid}"
        else
          kill "$old_pid" 2>/dev/null || true
        fi
      fi
    fi
    remove_file "$pid_file"
  fi
  remove_file "$sock_file"
  remove_file "$lock_file"

  if [[ "$DRY_RUN" -eq 0 ]] && command -v update-desktop-database >/dev/null 2>&1 && [[ -d "$APP_DIR" ]]; then
    update-desktop-database "$APP_DIR" >/dev/null 2>&1 || true
  fi

  echo "Note: isolated profile directories (~/.agy*-home) and account labels ($LABELS_FILE) were preserved."
}

cmd_install() {
  local profiles_raw
  profiles_raw="$(collect_profiles)"
  local -a target_profiles=()
  while IFS= read -r p; do
    [[ -n "$p" ]] && target_profiles+=("$p")
  done <<< "$profiles_raw"

  local agy_bin app_bin icon
  agy_bin="$(detect_agy_bin || true)"
  app_bin="$(detect_app_bin || true)"
  icon="$(detect_icon)"

  if [[ -n "$AGY_BIN_OPT" && ! -x "$AGY_BIN_OPT" ]]; then
    die "--agy-bin is not executable: $AGY_BIN_OPT"
  fi
  if [[ -n "$APP_BIN_OPT" && ! -x "$APP_BIN_OPT" ]]; then
    die "--app-bin is not executable: $APP_BIN_OPT"
  fi

  if [[ "$DRY_RUN" -eq 0 ]]; then
    mkdir -p "$BIN_DIR" "$APP_DIR" "$CONF_DIR"
    chmod 700 "$CONF_DIR"
  else
    echo "[dry-run] ensure directories: $BIN_DIR, $APP_DIR, $CONF_DIR"
  fi

  install_script "agy-profile"
  install_script "antigravity-launcher"
  install_script "antigravity-switch"

  local p
  for p in "${target_profiles[@]}"; do
    render_profile_wrapper "$p"
  done

  if [[ -n "$AGY_BIN_OPT" ]]; then
    upsert_kv_file "$CONF_FILE" "AGY_BIN" "$AGY_BIN_OPT"
  fi
  if [[ -n "$APP_BIN_OPT" ]]; then
    upsert_kv_file "$CONF_FILE" "APP_BIN" "$APP_BIN_OPT"
  elif [[ -n "$app_bin" && ! -f "$CONF_FILE" ]]; then
    upsert_kv_file "$CONF_FILE" "APP_BIN" "$app_bin"
  fi

  local pair k v
  for pair in "${LABELS[@]+"${LABELS[@]}"}"; do
    k="${pair%%=*}"
    v="${pair#*=}"
    [[ "$k" =~ ^agy[1-9][0-9]*$ ]] || die "invalid label account '$k' (expected agy1, agy2, ...)"
    upsert_kv_file "$LABELS_FILE" "$k" "$v"
  done

  # Include any already-installed managed agy[2-9..N] wrappers so adding --profile agy3 keeps agy2 in Desktop Actions
  local -a desktop_profiles=("${target_profiles[@]}")
  local existing_w pname existing_seen=" ${desktop_profiles[*]} "
  for existing_w in "$BIN_DIR"/agy[0-9]*; do
    [[ -f "$existing_w" ]] || continue
    pname="${existing_w##*/}"
    [[ "$pname" =~ ^agy([2-9]|[1-9][0-9]+)$ ]] || continue
    grep -q '^# Managed by switch-agy$' "$existing_w" 2>/dev/null || continue
    if [[ "$existing_seen" != *" $pname "* ]]; then
      desktop_profiles+=("$pname")
      existing_seen+="$pname "
    fi
  done
  local sorted_raw
  sorted_raw="$(printf '%s\n' "${desktop_profiles[@]}" | sort -V)"
  local -a sorted_desktop_profiles=()
  while IFS= read -r p; do
    [[ -n "$p" ]] && sorted_desktop_profiles+=("$p")
  done <<< "$sorted_raw"

  render_desktop_file "$icon" "${sorted_desktop_profiles[@]}"

  if [[ "$DRY_RUN" -eq 1 ]]; then
    echo "[dry-run] complete (profiles: ${target_profiles[*]})"
    return 0
  fi

  echo "Installed switch-agy profiles: agy1 (default), ${target_profiles[*]}"
  [[ -n "$agy_bin" ]] || echo "Warning: agy CLI binary not detected yet; install agy or pass --agy-bin <path>." >&2
  [[ -n "$app_bin" ]] || echo "Warning: Antigravity Desktop binary not detected yet; pass --app-bin <path> once installed." >&2
  if ! command -v xdg-dbus-proxy >/dev/null 2>&1; then
    echo "Warning: xdg-dbus-proxy not found (required for Desktop App isolated-account switching; install via 'sudo apt install xdg-dbus-proxy')." >&2
  fi
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --accounts)
      [[ $# -ge 2 ]] || die "--accounts requires a number"
      ACCOUNTS="$2"
      shift 2
      ;;
    --accounts=*)
      ACCOUNTS="${1#--accounts=}"
      shift
      ;;
    --profile)
      [[ $# -ge 2 ]] || die "--profile requires a value (e.g. agy2)"
      PROFILES+=("$2")
      shift 2
      ;;
    --profile=*)
      PROFILES+=("${1#--profile=}")
      shift
      ;;
    --app-bin)
      [[ $# -ge 2 ]] || die "--app-bin requires a path"
      APP_BIN_OPT="$2"
      shift 2
      ;;
    --app-bin=*)
      APP_BIN_OPT="${1#--app-bin=}"
      shift
      ;;
    --agy-bin)
      [[ $# -ge 2 ]] || die "--agy-bin requires a path"
      AGY_BIN_OPT="$2"
      shift 2
      ;;
    --agy-bin=*)
      AGY_BIN_OPT="${1#--agy-bin=}"
      shift
      ;;
    --icon)
      [[ $# -ge 2 ]] || die "--icon requires a value"
      ICON_OPT="$2"
      shift 2
      ;;
    --icon=*)
      ICON_OPT="${1#--icon=}"
      shift
      ;;
    --label-agy1)
      [[ $# -ge 2 ]] || die "--label-agy1 requires a label"
      LABELS+=("agy1=$2")
      shift 2
      ;;
    --label-agy1=*)
      LABELS+=("agy1=${1#--label-agy1=}")
      shift
      ;;
    --label-agy2)
      [[ $# -ge 2 ]] || die "--label-agy2 requires a label"
      LABELS+=("agy2=$2")
      shift 2
      ;;
    --label-agy2=*)
      LABELS+=("agy2=${1#--label-agy2=}")
      shift
      ;;
    --label)
      [[ $# -ge 2 && "$2" == *=* ]] || die "--label requires <account>=<label>"
      LABELS+=("$2")
      shift 2
      ;;
    --label=*)
      val="${1#--label=}"
      [[ "$val" == *=* ]] || die "--label requires <account>=<label>"
      LABELS+=("$val")
      shift
      ;;
    --status)
      ACTION="status"
      shift
      ;;
    --dry-run)
      DRY_RUN=1
      shift
      ;;
    --uninstall)
      ACTION="uninstall"
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      die "unknown option: $1 (run with --help for usage)"
      ;;
  esac
done

case "$ACTION" in
  status) cmd_status ;;
  uninstall) cmd_uninstall ;;
  install) cmd_install ;;
esac
