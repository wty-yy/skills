# Job Patterns, Tiered Bundles & 24h Lease Guardrails

Because `colab_handoff.ipynb` stays intentionally minimal (mount Drive + run
`colab_drive_agent.py`), all environment provisioning, code updates, checkpoint
backups, and lease-aware shutdowns live in versioned job scripts submitted via
`colab_ctl.sh submit`.

---

## 1. Environment Variables Injected Into Every Job

`colab_drive_agent.py` automatically sources `<COLAB_WORK_ROOT>/.colab_env.sh`
(if present) and exports:

- `COLAB_BUNDLE_DIR` / `BUNDLE_DIR`: `/content/drive/MyDrive/<DRIVE_ROOT>/bundles`
- `COLAB_SYNC_DIR` / `SYNC_DIR`: `/content/drive/MyDrive/<DRIVE_ROOT>/sync`
- `COLAB_WORK_ROOT`: local workspace root (default `/content/workspace`)
- `COLAB_JOB_NAME`: current script filename (e.g. `001_train.sh`)
- `COLAB_DAEMON_STARTED_AT`: ISO timestamp when this Colab VM daemon started
- `COLAB_EST_24H_DEADLINE`: estimated 24h cutoff ISO timestamp

---

## 2. Pattern A: Idempotent `000_prewarm.sh` (Bootstrap on Fresh VM)

Submit this as the first job after every new GPU handoff. It unpacks base
bundles, creates an isolated `uv` virtualenv on local SSD (never on Drive FUSE),
writes `.colab_env.sh`, verifies CUDA/GPU specs, and exits cleanly leaving
`state=idle` and `0 MiB` VRAM:

```bash
#!/usr/bin/env bash
set -euo pipefail

WORK_ROOT="${COLAB_WORK_ROOT:-/content/workspace}"
VENV_DIR="/content/.venv-project"
LOCAL_CACHE="/content"

# Critical on Colab: disable system-python uv override and keep caches off Drive FUSE!
unset UV_SYSTEM_PYTHON
export UV_CACHE_DIR="${LOCAL_CACHE}/.uv_cache"
export UV_LINK_MODE="copy"
export TRITON_CACHE_DIR="${LOCAL_CACHE}/.triton_cache"
export TORCHINDUCTOR_CACHE_DIR="${LOCAL_CACHE}/.inductor_cache"
mkdir -p "${WORK_ROOT}" "${UV_CACHE_DIR}" "${TRITON_CACHE_DIR}" "${TORCHINDUCTOR_CACHE_DIR}"

# Optional: if your project checkpoints store an absolute canonical repo path
# (e.g. /data/my_project), create that real directory and symlink WORK_ROOT to it
# so checkpoints remain 100% bidirectionally resumable between host and Colab.

if ! command -v uv >/dev/null 2>&1; then
  curl -LsSf https://astral.sh/uv/install.sh | sh
  export PATH="${HOME}/.local/bin:${PATH}"
fi
export PATH="${HOME}/.local/bin:${PATH}"

if [[ ! -x "${VENV_DIR}/bin/python" ]]; then
  uv venv --python 3.11 --seed "${VENV_DIR}"
fi

PY="${VENV_DIR}/bin/python"
if [[ -f "${WORK_ROOT}/requirements.txt" ]]; then
  uv pip install --python "${PY}" -r "${WORK_ROOT}/requirements.txt"
fi

cat > "${WORK_ROOT}/.colab_env.sh" <<EOF
export WORK_ROOT="${WORK_ROOT}"
export PROJECT_VENV="${VENV_DIR}"
export PROJECT_PYTHON="${VENV_DIR}/bin/python"
export UV_CACHE_DIR="${UV_CACHE_DIR}"
export TRITON_CACHE_DIR="${TRITON_CACHE_DIR}"
export TORCHINDUCTOR_CACHE_DIR="${TORCHINDUCTOR_CACHE_DIR}"
export PYTHONPATH="${WORK_ROOT}:\${PYTHONPATH:-}"
cd "${WORK_ROOT}"
EOF

source "${WORK_ROOT}/.colab_env.sh"
"${PROJECT_PYTHON}" - <<'PY'
import json, os, pathlib, torch
assert torch.cuda.is_available(), "CUDA unavailable!"
p = torch.cuda.get_device_properties(0)
info = {
    "gpu_name": p.name,
    "vram_gib": round(p.total_memory / (1024**3), 2),
    "capability": [p.major, p.minor],
    "torch": torch.__version__,
    "cuda": torch.version.cuda,
}
print("[prewarm-probe]", json.dumps(info, indent=2))
out = pathlib.Path(os.environ["COLAB_SYNC_DIR"]) / "agent/prewarm_probe.json"
out.write_text(json.dumps(info, indent=2) + "\n", encoding="utf-8")
PY
```

---

## 3. Pattern B: Tiered Bundles + `<40 KB` SHA256-Verified Overlay Patches

Avoid re-uploading gigabytes (or even tens of megabytes) on every experiment
iteration:

1. **Tier 1 (`bundle_01_code.tar.gz`, ~5–30 MB)**: Base codebase + small assets.
   Watched automatically by `colab_drive_agent.py` (re-extracted only when
   `size_mtime` changes).
2. **Tier 2 (`bundle_02_data.tar`, multi-GB uncompressed)**: Static datasets or
   reference pools. Upload once per Drive account; extract once in prewarm.
3. **Tier 3 (`bundle_03_seed_<tag>.tar`)**: Optional per-experiment checkpoints.
4. **Tier 4 (`patch_<exp>.tar.gz`, `<40 KB` surgical overlay)**: For rapid
   iterations, pack only the 1–3 modified/added experiment files into a tiny
   tarball, upload via `colab_ctl.sh -r <remote> push-bundle patch_<exp>.tar.gz`,
   and verify + extract explicitly at the top of the job script:

```bash
OVERLAY="${COLAB_BUNDLE_DIR}/patch_exp_019.tar.gz"
EXPECTED_SHA="<64-hex-sha256>"
echo "${EXPECTED_SHA}  ${OVERLAY}" | sha256sum -c -
tar -xzf "${OVERLAY}" -C "${COLAB_WORK_ROOT}"
```

---

## 4. Pattern C: FUSE-Safe Periodic Checkpoint Sync + `SHA256SUMS_final`

Never write checkpoints directly to `/content/drive/...` from PyTorch (slow I/O,
`EPERM` risks, partial writes on disconnect). Write to local SSD (`/content/...`),
and run a lightweight background sync thread/loop that atomically copies new
checkpoints and metrics to `${COLAB_SYNC_DIR}/runs/${RUN_NAME}`:

```python
import hashlib, os, shutil
from pathlib import Path

def fuse_atomic_copy(src: Path, dst: Path) -> bool:
    """Copy local file -> Drive FUSE without metadata/flock ops."""
    if not src.is_file():
        return False
    dst.parent.mkdir(parents=True, exist_ok=True)
    st = src.stat()
    if dst.is_file():
        dst_st = dst.stat()
        if dst_st.st_size == st.st_size and int(dst_st.st_mtime) >= int(st.st_mtime):
            return False
    tmp = dst.with_name(f".{dst.name}.sync_tmp")
    shutil.copyfile(src, tmp)
    try:
        os.replace(tmp, dst)
    except OSError:
        tmp.unlink(missing_ok=True)
        shutil.copyfile(src, dst)
    return True
```

At job completion (or graceful lease stop), generate `SHA256SUMS_final` locally
and copy it last to Drive so the host can verify every pulled checkpoint is
complete and bit-exact:

```bash
(cd "${LOCAL_RUN_DIR}" && sha256sum checkpoints/*.pt metrics.jsonl > SHA256SUMS_final)
cp --no-preserve=mode,ownership "${LOCAL_RUN_DIR}/SHA256SUMS_final" \
  "${COLAB_SYNC_DIR}/runs/${RUN_NAME}/SHA256SUMS_final"
```

---

## 5. Pattern D: 24-Hour Lease Pre-Expiry Graceful Shutdown

Use `COLAB_EST_24H_DEADLINE` (injected by `colab_drive_agent.py`) to compute a
hard stop cutoff **15 minutes before** the 24h limit and pass it into your
training loop or wrapper:

```bash
# Compute deadline minus 15 min buffer in Python
LEASE_CUTOFF="$(python3 - <<'PY'
import os
from datetime import datetime, timedelta
raw = os.environ.get("COLAB_EST_24H_DEADLINE", "")
if raw:
    dt = datetime.fromisoformat(raw) - timedelta(minutes=15)
    print(dt.isoformat(timespec="seconds"))
PY
)"
```

Inside the training loop (or a watchdog parent around the training process):
1. Check `datetime.now(cutoff.tzinfo) >= cutoff` at every update/epoch boundary.
2. When reached: save the latest checkpoint, run any quick end-of-run evaluation,
   flush all files + `SHA256SUMS_final` to `COLAB_SYNC_DIR`, and exit `0`.
3. Never queue a 4-hour job onto a card with `<4.5h` remaining in
   `colab_ctl.sh fleet-status` unless it supports mid-run resume + lease stop.
