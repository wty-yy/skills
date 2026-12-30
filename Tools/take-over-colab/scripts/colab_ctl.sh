#!/usr/bin/env bash
# Hardened Google Drive control plane CLI for taking over Google Colab GPUs.
#
# Uses isolated rclone config (~/.config/rclone/rclone.conf) to manage one or
# more Colab GPU runtimes running scripts/colab_drive_agent.py via
# assets/colab_handoff.ipynb.
#
# Built-in battle-tested hardening:
#   - --disable-http2 + large chunks + pacer/TPS guard (avoids proxy 100%
#     commit hangs and rclone shared client_id 403/429 throttling).
#   - Two-phase atomic job submission (.tmp -> final) + MD5 verification.
#   - Google Drive FUSE cache-busting for control flags (deletefile -> sleep ->
#     copyto fresh Drive File ID).
#   - Per-remote local maintenance freeze lock to prevent accidental writes
#     while swapping GPUs or refreshing 24h leases.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SKILL_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"

# Optional proxy override (e.g., export COLAB_PROXY=http://127.0.0.1:7890)
if [[ -n "${COLAB_PROXY:-}" ]]; then
  export HTTP_PROXY="${COLAB_PROXY}"
  export HTTPS_PROXY="${COLAB_PROXY}"
  export http_proxy="${COLAB_PROXY}"
  export https_proxy="${COLAB_PROXY}"
fi
export NO_PROXY="${NO_PROXY:-127.0.0.1,localhost}"
export no_proxy="${no_proxy:-127.0.0.1,localhost}"

RCLONE_BIN="${RCLONE_BIN:-$(command -v rclone 2>/dev/null || echo "${HOME}/.local/bin/rclone")}"
RCLONE_CONFIG="${RCLONE_CONFIG:-${XDG_CONFIG_HOME:-${HOME}/.config}/rclone/rclone.conf}"
STATE_DIR="${COLAB_CTL_STATE_DIR:-${XDG_STATE_HOME:-${HOME}/.local/state}/take-over-colab}"

GDRIVE_REMOTE="${GDRIVE_REMOTE:-${RCLONE_REMOTE:-gdrive}}"
GDRIVE_ROOT="${COLAB_DRIVE_ROOT:-Colab_TakeOver}"

# Hardened rclone defaults (relax TPSLIMIT/PACER if using a custom OAuth client_id)
RCLONE_DISABLE_HTTP2="${RCLONE_DISABLE_HTTP2:-1}"
RCLONE_DRIVE_CHUNK_SIZE="${RCLONE_DRIVE_CHUNK_SIZE:-256M}"
RCLONE_PACER_MIN_SLEEP="${RCLONE_PACER_MIN_SLEEP:-1000ms}"
RCLONE_TPSLIMIT="${RCLONE_TPSLIMIT:-1}"
RCLONE_TIMEOUT="${RCLONE_TIMEOUT:-180s}"
RCLONE_CONTIMEOUT="${RCLONE_CONTIMEOUT:-30s}"
RCLONE_LOW_LEVEL_RETRIES="${RCLONE_LOW_LEVEL_RETRIES:-3}"
RCLONE_RETRIES="${RCLONE_RETRIES:-1}"
FUSE_BUST_SLEEP="${FUSE_BUST_SLEEP:-6}"

FORCE_UNLOCKED=0

_require_rclone() {
  if [[ ! -x "${RCLONE_BIN}" ]] && ! command -v "${RCLONE_BIN}" >/dev/null 2>&1; then
    echo "[err] rclone not found at '${RCLONE_BIN}'. Install rclone first." >&2
    exit 1
  fi
}

_rc() {
  _require_rclone
  local flags=(
    "--config" "${RCLONE_CONFIG}"
    "--drive-chunk-size" "${RCLONE_DRIVE_CHUNK_SIZE}"
    "--drive-pacer-min-sleep" "${RCLONE_PACER_MIN_SLEEP}"
    "--tpslimit" "${RCLONE_TPSLIMIT}"
    "--timeout" "${RCLONE_TIMEOUT}"
    "--contimeout" "${RCLONE_CONTIMEOUT}"
    "--low-level-retries" "${RCLONE_LOW_LEVEL_RETRIES}"
    "--retries" "${RCLONE_RETRIES}"
    "--no-traverse"
  )
  if [[ "${RCLONE_DISABLE_HTTP2}" == "1" ]]; then
    flags+=("--disable-http2")
  fi
  "${RCLONE_BIN}" "${flags[@]}" "$@"
}

_rc_raw() {
  _require_rclone
  "${RCLONE_BIN}" --config "${RCLONE_CONFIG}" "$@"
}

_freeze_file() {
  printf '%s/freeze_%s.lock\n' "${STATE_DIR}" "$1"
}

_check_not_frozen() {
  local lf
  lf="$(_freeze_file "${GDRIVE_REMOTE}")"
  if [[ -f "${lf}" && "${FORCE_UNLOCKED}" != "1" ]]; then
    echo "[err] Remote '${GDRIVE_REMOTE}' is FROZEN for maintenance ($(cat "${lf}"))." >&2
    echo "      Run: colab_ctl.sh -r ${GDRIVE_REMOTE} unfreeze  (or pass --force)" >&2
    exit 3
  fi
}

_resolve_remote_path() {
  local rel="${1:-}"
  if [[ "${rel}" == "${GDRIVE_REMOTE}:"* ]]; then
    printf '%s\n' "${rel}"
  elif [[ -z "${rel}" || "${rel}" == "." || "${rel}" == "/" ]]; then
    printf '%s:%s\n' "${GDRIVE_REMOTE}" "${GDRIVE_ROOT}"
  else
    printf '%s:%s/%s\n' "${GDRIVE_REMOTE}" "${GDRIVE_ROOT}" "${rel#/}"
  fi
}

_local_md5() {
  if command -v md5sum >/dev/null 2>&1; then
    md5sum "$1" | awk '{print $1}'
  elif command -v md5 >/dev/null 2>&1; then
    md5 -q "$1"
  else
    python3 - "$1" <<'PY'
import hashlib, sys
h = hashlib.md5()
with open(sys.argv[1], "rb") as f:
    for chunk in iter(lambda: f.read(1 << 20), b""):
        h.update(chunk)
print(h.hexdigest())
PY
  fi
}

_verify_remote_md5() {
  local local_file="$1"
  local remote_path="$2"
  local expected actual
  expected="$(_local_md5 "${local_file}")"
  actual="$(_rc md5sum "${remote_path}" 2>/dev/null | awk '{print $1}' | head -n 1 || true)"
  if [[ -z "${actual}" ]]; then
    echo "[warn] Could not fetch remote md5 for ${remote_path} (local=${expected})" >&2
    return 0
  fi
  if [[ "${actual}" != "${expected}" ]]; then
    echo "[err] MD5 mismatch for ${remote_path}: local=${expected} remote=${actual}" >&2
    return 1
  fi
  echo "[ok] MD5 verified (${actual}): ${remote_path}"
}

cmd_about() {
  echo "=== Drive quota (${GDRIVE_REMOTE}:) ==="
  _rc about "${GDRIVE_REMOTE}:"
  echo "=== ${GDRIVE_REMOTE}:${GDRIVE_ROOT} ==="
  _rc lsl "$(_resolve_remote_path "")" 2>/dev/null || echo "(folder not initialized yet)"
}

cmd_ls() {
  local sub="${1:-}"
  _rc lsl "$(_resolve_remote_path "${sub}")"
}

cmd_init_remote() {
  _check_not_frozen
  local agent_src="${1:-${SKILL_DIR}/scripts/colab_drive_agent.py}"
  local nb_src="${2:-${SKILL_DIR}/assets/colab_handoff.ipynb}"
  [[ -f "${agent_src}" ]] || { echo "[err] Missing daemon script: ${agent_src}" >&2; exit 1; }
  [[ -f "${nb_src}" ]] || { echo "[err] Missing handoff notebook: ${nb_src}" >&2; exit 1; }

  echo "[info] Creating folder hierarchy under ${GDRIVE_REMOTE}:${GDRIVE_ROOT} ..."
  for sub in \
    "bundles" \
    "sync/runs" \
    "sync/cache" \
    "sync/agent/inbox" \
    "sync/agent/running" \
    "sync/agent/done" \
    "sync/agent/logs" \
    "sync/agent/control"; do
    _rc mkdir "${GDRIVE_REMOTE}:${GDRIVE_ROOT}/${sub}"
  done

  echo "[info] Uploading colab_drive_agent.py -> bundles/ ..."
  _rc copyto "${agent_src}" "${GDRIVE_REMOTE}:${GDRIVE_ROOT}/bundles/colab_drive_agent.py"
  _verify_remote_md5 "${agent_src}" "${GDRIVE_REMOTE}:${GDRIVE_ROOT}/bundles/colab_drive_agent.py"

  # Render DRIVE_ROOT into a temp copy if customized
  local nb_tmp
  nb_tmp="$(mktemp /tmp/colab_handoff.XXXXXX.ipynb)"
  python3 - "${nb_src}" "${nb_tmp}" "${GDRIVE_ROOT}" <<'PY'
import json, sys
src, dst, root = sys.argv[1], sys.argv[2], sys.argv[3]
nb = json.loads(open(src, encoding="utf-8").read())
for cell in nb.get("cells", []):
    if cell.get("cell_type") == "code":
        cell["source"] = [
            line.replace("'Colab_TakeOver'", repr(root))
            for line in cell.get("source", [])
        ]
with open(dst, "w", encoding="utf-8") as f:
    json.dump(nb, f, indent=2, ensure_ascii=False)
    f.write("\n")
PY
  echo "[info] Uploading colab_handoff.ipynb (preserving existing Drive File ID if present) ..."
  _rc copyto "${nb_tmp}" "${GDRIVE_REMOTE}:${GDRIVE_ROOT}/colab_handoff.ipynb"
  rm -f "${nb_tmp}"

  local nb_id
  nb_id="$(_rc lsjson "${GDRIVE_REMOTE}:${GDRIVE_ROOT}" 2>/dev/null | python3 -c '
import json, sys
try:
    items = json.load(sys.stdin)
except Exception:
    items = []
for it in items:
    if it.get("Name") == "colab_handoff.ipynb" and it.get("ID"):
        print(it["ID"])
        break
' || true)"
  echo "[ok] Remote initialized: ${GDRIVE_REMOTE}:${GDRIVE_ROOT}"
  if [[ -n "${nb_id}" ]]; then
    echo "[handoff-url] https://colab.research.google.com/drive/${nb_id}"
  else
    echo "[handoff-path] Open MyDrive/${GDRIVE_ROOT}/colab_handoff.ipynb in Google Colab."
  fi
}

cmd_push_file() {
  _check_not_frozen
  local src="${1:?usage: push-file <local_file> <drive_rel_path>}"
  local dst_rel="${2:?usage: push-file <local_file> <drive_rel_path>}"
  [[ -f "${src}" ]] || { echo "[err] Local file not found: ${src}" >&2; exit 1; }
  local dst
  dst="$(_resolve_remote_path "${dst_rel}")"
  _rc copyto -v --stats 10s --stats-one-line "${src}" "${dst}"
  _verify_remote_md5 "${src}" "${dst}"
}

cmd_push_bundle() {
  _check_not_frozen
  local src="${1:?usage: push-bundle <local_archive> [remote_name]}"
  local name="${2:-$(basename "${src}")}"
  cmd_push_file "${src}" "bundles/${name}"
}

cmd_pull_file() {
  local src_rel="${1:?usage: pull-file <drive_rel_path> <local_file>}"
  local dst="${2:?usage: pull-file <drive_rel_path> <local_file>}"
  local src
  src="$(_resolve_remote_path "${src_rel}")"
  mkdir -p "$(dirname "${dst}")"
  local attempt
  for attempt in 1 2 3 4 5; do
    if _rc copyto -v --stats 10s --stats-one-line "${src}" "${dst}"; then
      return 0
    fi
    echo "[warn] pull-file attempt ${attempt}/5 failed; retrying in $((attempt * 4))s..." >&2
    sleep $((attempt * 4))
  done
  echo "[err] pull-file failed after 5 attempts: ${src}" >&2
  return 1
}

cmd_pull_run() {
  local run_name="${1:?usage: pull-run <run_name> <local_dest_dir>}"
  local local_dest="${2:?usage: pull-run <run_name> <local_dest_dir>}"
  mkdir -p "${local_dest}"
  echo "=== Pulling ${GDRIVE_REMOTE}:${GDRIVE_ROOT}/sync/runs/${run_name} -> ${local_dest} ==="
  _rc copy --transfers 1 --checkers 2 -v --stats 10s --stats-one-line \
    "${GDRIVE_REMOTE}:${GDRIVE_ROOT}/sync/runs/${run_name}" \
    "${local_dest}"
}

cmd_status() {
  local base="${GDRIVE_REMOTE}:${GDRIVE_ROOT}/sync/agent"
  local lf
  lf="$(_freeze_file "${GDRIVE_REMOTE}")"
  if [[ -f "${lf}" ]]; then
    echo "=== MAINTENANCE LOCK: FROZEN ($(cat "${lf}")) ==="
  fi
  echo "=== Heartbeat (${GDRIVE_REMOTE}) ==="
  _rc cat "${base}/heartbeat.json" 2>/dev/null || echo "(no heartbeat.json yet)"
  echo "=== inbox/ ==="
  _rc lsl "${base}/inbox" 2>/dev/null || true
  echo "=== running/ ==="
  _rc lsl "${base}/running" 2>/dev/null || true
  echo "=== control/ ==="
  _rc lsl "${base}/control" 2>/dev/null || true
  echo "=== done/ (latest 10) ==="
  _rc lsl "${base}/done" 2>/dev/null | sort -k2,3 | tail -n 10 || true
}

cmd_fleet_status() {
  local remotes=("$@")
  if [[ ${#remotes[@]} -eq 0 ]]; then
    mapfile -t remotes < <(_rc_raw listremotes 2>/dev/null | sed 's/:$//' || true)
  fi
  if [[ ${#remotes[@]} -eq 0 ]]; then
    echo "[warn] No rclone remotes configured in ${RCLONE_CONFIG}" >&2
    return 1
  fi
  printf '%-10s %-7s %-8s %-18s %-19s %-14s %-12s %s\n' \
    "REMOTE" "LOCK" "STATE" "GPU" "VRAM (MiB)" "LEASE_LEFT" "HB_UPDATED" "JOB"
  local r hb lf lock_str
  for r in "${remotes[@]}"; do
    lf="$(_freeze_file "${r}")"
    lock_str="open"
    [[ -f "${lf}" ]] && lock_str="FROZEN"
    hb="$(GDRIVE_REMOTE="${r}" _rc cat "${r}:${GDRIVE_ROOT}/sync/agent/heartbeat.json" 2>/dev/null || true)"
    python3 - "${r}" "${lock_str}" "${hb}" <<'PY'
import json, sys
r, lock_str, raw = sys.argv[1], sys.argv[2], sys.argv[3].strip()
if not raw:
    print(f"{r:<10} {lock_str:<7} {'NO_HB':<8} {'-':<18} {'-':<19} {'-':<14} {'-':<12} -")
    sys.exit(0)
try:
    d = json.loads(raw)
except Exception:
    print(f"{r:<10} {lock_str:<7} {'BAD_JSON':<8} {'-':<18} {'-':<19} {'-':<14} {'-':<12} -")
    sys.exit(0)
state = str(d.get("state", "?"))
gpu = d.get("gpu") or {}
gname = str(gpu.get("name", "CPU/none")).replace("NVIDIA ", "")[:18]
if gpu.get("available"):
    vram = f"{gpu.get('vram_used_mib',0)}/{gpu.get('vram_total_mib',0)} ({gpu.get('gpu_util_pct',0)}%)"
else:
    vram = "-"
rem = d.get("lease_remaining_sec")
if isinstance(rem, (int, float)):
    lease_str = f"{int(rem)//3600}h{(int(rem)%3600)//60:02d}m"
else:
    lease_str = "-"
upd = str(d.get("updated_at", "-"))
if "T" in upd:
    upd = upd.split("T", 1)[1][:8]
job = str(d.get("current_job") or "-")
print(f"{r:<10} {lock_str:<7} {state:<8} {gname:<18} {vram:<19} {lease_str:<14} {upd:<12} {job}")
PY
  done
}

cmd_submit() {
  _check_not_frozen
  local local_script="${1:?usage: submit <local_script.sh> [job_name.sh]}"
  local job_name="${2:-$(basename "${local_script}")}"
  [[ -f "${local_script}" ]] || { echo "[err] Local script not found: ${local_script}" >&2; exit 1; }
  if [[ "${job_name}" != *.sh ]]; then
    job_name="${job_name}.sh"
  fi
  if [[ "${job_name}" == .* ]]; then
    echo "[err] Job name must not start with '.': ${job_name}" >&2
    exit 1
  fi
  # Validate shell syntax locally before shipping to GPU
  bash -n "${local_script}"

  local base="${GDRIVE_REMOTE}:${GDRIVE_ROOT}/sync/agent/inbox"
  local tmp_name=".${job_name}.tmp"
  _rc mkdir "${base}"
  _rc copyto "${local_script}" "${base}/${tmp_name}"
  _rc moveto "${base}/${tmp_name}" "${base}/${job_name}"
  _verify_remote_md5 "${local_script}" "${base}/${job_name}"
  echo "[ok] Submitted job atomically -> ${base}/${job_name}"
}

cmd_cancel_queued() {
  _check_not_frozen
  local job_name="${1:?usage: cancel-queued <job_name.sh>}"
  if [[ "${job_name}" != *.sh ]]; then
    job_name="${job_name}.sh"
  fi
  local target="${GDRIVE_REMOTE}:${GDRIVE_ROOT}/sync/agent/inbox/${job_name}"
  _rc deletefile "${target}"
  echo "[ok] Removed queued job from inbox: ${target}"
}

cmd_log() {
  local job_name="${1:?usage: log <job_name.sh> [tail_lines]}"
  local lines="${2:-80}"
  if [[ "${job_name}" != *.sh ]]; then
    job_name="${job_name}.sh"
  fi
  _rc cat "${GDRIVE_REMOTE}:${GDRIVE_ROOT}/sync/agent/logs/${job_name}.log" | tail -n "${lines}"
}

cmd_control() {
  _check_not_frozen
  local flag_name="${1:?usage: control <STOP_CURRENT|RELOAD_CODE|EXIT_DAEMON>}"
  local base="${GDRIVE_REMOTE}:${GDRIVE_ROOT}/sync/agent/control"
  local remote_flag="${base}/${flag_name}"
  local tmp_file
  tmp_file="$(mktemp /tmp/colab_ctrl.XXXXXX)"
  printf '%s %s\n' "$(date -Is)" "${flag_name}" > "${tmp_file}"

  _rc mkdir "${base}"
  # FUSE cache-busting: delete any stale flag first, wait, then upload under a
  # brand-new Google Drive File ID so Colab Drive FUSE refreshes changefeed.
  _rc deletefile "${remote_flag}" >/dev/null 2>&1 || true
  if [[ "${FUSE_BUST_SLEEP}" != "0" ]]; then
    sleep "${FUSE_BUST_SLEEP}"
  fi
  _rc copyto "${tmp_file}" "${remote_flag}"
  rm -f "${tmp_file}"
  echo "[ok] Uploaded fresh control flag (new File ID) -> ${remote_flag}"
  _rc lsl "${base}" 2>/dev/null || true
}

cmd_freeze() {
  local reason="${1:-GPU swap / lease refresh}"
  mkdir -p "${STATE_DIR}"
  local lf
  lf="$(_freeze_file "${GDRIVE_REMOTE}")"
  printf '%s | %s\n' "$(date -Is)" "${reason}" > "${lf}"
  echo "[ok] FROZEN remote '${GDRIVE_REMOTE}' (${lf}): ${reason}"
}

cmd_unfreeze() {
  local lf
  lf="$(_freeze_file "${GDRIVE_REMOTE}")"
  rm -f "${lf}"
  echo "[ok] UNFROZEN remote '${GDRIVE_REMOTE}'"
}

cmd_wait_idle() {
  local timeout_s="${1:-180}"
  local interval_s="${2:-10}"
  local deadline=$(( $(date +%s) + timeout_s ))
  local base="${GDRIVE_REMOTE}:${GDRIVE_ROOT}/sync/agent"
  while [[ $(date +%s) -lt ${deadline} ]]; do
    local hb state job
    hb="$(_rc cat "${base}/heartbeat.json" 2>/dev/null || true)"
    state="$(python3 -c 'import json,sys; d=json.loads(sys.argv[1]); print(d.get("state",""))' "${hb}" 2>/dev/null || true)"
    job="$(python3 -c 'import json,sys; d=json.loads(sys.argv[1]); print(d.get("current_job") or "")' "${hb}" 2>/dev/null || true)"
    if [[ "${state}" == "idle" && -z "${job}" ]]; then
      echo "[ok] Remote '${GDRIVE_REMOTE}' is now idle."
      return 0
    fi
    echo "[wait] state=${state:-unknown} current_job=${job:-none} ..."
    sleep "${interval_s}"
  done
  echo "[err] Timed out after ${timeout_s}s waiting for '${GDRIVE_REMOTE}' to become idle." >&2
  return 1
}

cmd_auth_start() {
  local client_id="${1:-}"
  local client_secret="${2:-}"
  local auth_dir
  auth_dir="$(dirname "${RCLONE_CONFIG}")"
  mkdir -p "${auth_dir}" && chmod 700 "${auth_dir}"
  local auth_log="${auth_dir}/auth_stdout_${GDRIVE_REMOTE}.log"
  rm -f "${auth_log}"
  touch "${auth_log}" && chmod 600 "${auth_log}"

  local cmd=("${RCLONE_BIN}" "authorize" "drive" "--auth-no-open-browser")
  if [[ -n "${client_id}" && -n "${client_secret}" ]]; then
    local cfg_b64
    cfg_b64="$(python3 - "${client_id}" "${client_secret}" <<'PY'
import base64, json, sys
raw = json.dumps({"client_id": sys.argv[1], "client_secret": sys.argv[2]}).encode("utf-8")
print(base64.b64encode(raw).decode("ascii"))
PY
)"
    cmd=("${RCLONE_BIN}" "authorize" "drive" "${cfg_b64}" "--auth-no-open-browser")
  fi
  _require_rclone
  nohup "${cmd[@]}" >"${auth_log}" 2>&1 </dev/null &
  local pid=$!
  local local_url=""
  for _ in $(seq 1 30); do
    local_url="$(grep -Eo 'http://127\.0\.0\.1:53682/auth\?state=[^[:space:]]+' "${auth_log}" 2>/dev/null | head -n 1 || true)"
    [[ -n "${local_url}" ]] && break
    sleep 0.3
  done
  if [[ -z "${local_url}" ]]; then
    echo "[err] Failed to extract rclone auth URL (pid=${pid}). Check ${auth_log}" >&2
    return 1
  fi

  # Resolve the 302 redirect locally so remote headless users get a direct
  # https://accounts.google.com/... URL without needing SSH port forwarding.
  local google_url=""
  google_url="$(python3 - "${local_url}" <<'PY'
import http.client, sys, urllib.parse
u = urllib.parse.urlparse(sys.argv[1])
path = (u.path or "/") + (("?" + u.query) if u.query else "")
conn = http.client.HTTPConnection("127.0.0.1", u.port or 53682, timeout=10)
conn.request("GET", path)
resp = conn.getresponse()
loc = resp.getheader("Location") or ""
resp.read()
if loc.startswith("https://"):
    print(loc)
PY
)"
  echo "[ok] rclone OAuth listener started (pid=${pid}, log=${auth_log})"
  echo "[next] Open GOOGLE_AUTH_URL in your local browser and approve Google Drive."
  echo "       When redirected to http://127.0.0.1:53682/?state=...&code=... (page error is expected),"
  echo "       copy that full address-bar URL and run:"
  echo "       colab_ctl.sh -r ${GDRIVE_REMOTE} auth-complete '<CALLBACK_URL>' '${auth_log}'"
  echo "LOCAL_AUTH_URL=${local_url}"
  if [[ -n "${google_url}" ]]; then
    echo "GOOGLE_AUTH_URL=${google_url}"
  fi
}

cmd_auth_complete() {
  local callback_url="${1:?usage: auth-complete '<http://127.0.0.1:53682/?state=...&code=...>' [auth_log] [client_id] [client_secret]}"
  local auth_log="${2:-$(dirname "${RCLONE_CONFIG}")/auth_stdout_${GDRIVE_REMOTE}.log}"
  local client_id="${3:-}"
  local client_secret="${4:-}"

  if [[ "${callback_url}" != http://127.0.0.1:53682/* ]]; then
    echo "[err] Expected callback URL starting with http://127.0.0.1:53682/, got: ${callback_url}" >&2
    return 2
  fi
  echo "[info] Delivering OAuth callback to local rclone listener on 127.0.0.1:53682..."
  python3 - "${callback_url}" <<'PY'
import http.client, sys, urllib.parse
u = urllib.parse.urlparse(sys.argv[1])
qs = urllib.parse.urlencode(urllib.parse.parse_qsl(u.query, keep_blank_values=True))
conn = http.client.HTTPConnection("127.0.0.1", u.port or 53682, timeout=30)
conn.request("GET", (u.path or "/") + (("?" + qs) if qs else ""))
resp = conn.getresponse()
resp.read()
if resp.status >= 400:
    raise SystemExit(f"Callback HTTP error: {resp.status} {resp.reason}")
PY
  local token_json=""
  for _ in $(seq 1 30); do
    token_json="$(python3 - "${auth_log}" <<'PY'
import re, sys
text = open(sys.argv[1], encoding="utf-8", errors="replace").read()
m = re.search(r"Paste the following into your remote machine --->\s*(\{.*?\})\s*<---End paste", text, re.S)
if m:
    print(m.group(1).strip())
PY
)"
    [[ -n "${token_json}" ]] && break
    sleep 0.5
  done
  if [[ -z "${token_json}" ]]; then
    echo "[err] Timed out waiting for token JSON in ${auth_log}" >&2
    return 1
  fi
  mkdir -p "$(dirname "${RCLONE_CONFIG}")" && chmod 700 "$(dirname "${RCLONE_CONFIG}")"
  local create_args=("config" "create" "${GDRIVE_REMOTE}" "drive" "scope=drive" "token=${token_json}" "config_is_local=false" "--non-interactive")
  if [[ -n "${client_id}" && -n "${client_secret}" ]]; then
    create_args+=("client_id=${client_id}" "client_secret=${client_secret}")
  fi
  _rc_raw "${create_args[@]}" >/dev/null
  chmod 600 "${RCLONE_CONFIG}"
  rm -f "${auth_log}"
  echo "[ok] Saved remote '${GDRIVE_REMOTE}' to ${RCLONE_CONFIG} (mode 600) and deleted temp auth log."
  cmd_about
}

usage() {
  cat <<'EOF'
Usage: colab_ctl.sh [global-options] <command> [args...]

Global options:
  -r, --remote <name>     rclone Drive remote name (default: gdrive or $GDRIVE_REMOTE)
  --root <folder>         Drive root folder name (default: Colab_TakeOver or $COLAB_DRIVE_ROOT)
  --force                 Bypass local maintenance freeze lock

Commands:
  auth-start [cid csec]                  Start headless rclone OAuth listener on 127.0.0.1:53682
  auth-complete <url> [log] [cid csec]   Complete headless OAuth and save isolated rclone remote (600)
  init-remote [agent.py] [handoff.ipynb] Initialize Drive folder tree, upload daemon + notebook, print Colab URL
  about                                  Show Drive quota and root folder contents
  ls [rel_path]                          List files under Drive root
  status                                 Show heartbeat, inbox, running, control, and latest done jobs
  fleet-status [remote1 remote2 ...]     Compact status + 24h lease table across all/selected remotes
  submit <script.sh> [job_name.sh]       Syntax-check, atomically submit job, and verify MD5
  cancel-queued <job_name.sh>            Delete a pending job from inbox/
  log <job_name.sh> [tail_lines]         Print tail of remote job log
  stop-job                               FUSE-cache-busting STOP_CURRENT (deletefile -> sleep -> copyto)
  reload                                 FUSE-cache-busting RELOAD_CODE
  exit-daemon                            FUSE-cache-busting EXIT_DAEMON
  wait-idle [timeout_s] [interval_s]     Poll heartbeat until state==idle
  push-bundle <archive> [remote_name]    Upload bundle/overlay archive into bundles/ with MD5 check
  push-file <local> <drive_rel_path>     Upload arbitrary file with MD5 check
  pull-file <drive_rel_path> <local>     Download file with retry loop
  pull-run <run_name> <local_dest_dir>   Download sync/runs/<run_name> directory
  freeze [reason]                        Set local maintenance lock (blocks submits/controls during GPU swap)
  unfreeze                               Clear local maintenance lock
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    -r|--remote) GDRIVE_REMOTE="$2"; shift 2 ;;
    --root) GDRIVE_ROOT="$2"; shift 2 ;;
    --force) FORCE_UNLOCKED=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) break ;;
  esac
done

cmd="${1:-help}"
shift || true

case "${cmd}" in
  auth-start) cmd_auth_start "$@" ;;
  auth-complete) cmd_auth_complete "$@" ;;
  init-remote) cmd_init_remote "$@" ;;
  about) cmd_about "$@" ;;
  ls) cmd_ls "$@" ;;
  status) cmd_status "$@" ;;
  fleet-status) cmd_fleet_status "$@" ;;
  submit) cmd_submit "$@" ;;
  cancel-queued) cmd_cancel_queued "$@" ;;
  log) cmd_log "$@" ;;
  stop-job) cmd_control "STOP_CURRENT" ;;
  reload) cmd_control "RELOAD_CODE" ;;
  exit-daemon) cmd_control "EXIT_DAEMON" ;;
  wait-idle) cmd_wait_idle "$@" ;;
  push-bundle) cmd_push_bundle "$@" ;;
  push-file) cmd_push_file "$@" ;;
  pull-file) cmd_pull_file "$@" ;;
  pull-run) cmd_pull_run "$@" ;;
  freeze) cmd_freeze "$@" ;;
  unfreeze) cmd_unfreeze "$@" ;;
  help) usage ;;
  *) echo "[err] Unknown command: ${cmd}" >&2; usage >&2; exit 2 ;;
esac
