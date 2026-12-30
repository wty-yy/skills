# Architecture & Battle-Tested Pitfalls

This document explains why `take-over-colab` uses a Google Drive file-based
control plane instead of `google-colab-cli` GPU provisioning or public SSH
tunnels, and records the four major failure modes observed across multi-day
multi-GPU Colab operations along with their verified mitigations.

---

## 1. Why Not `google-colab-cli` GPU Provisioning or Direct SSH?

Empirical verification against `google-colab-cli 0.8.1` with valid `gcloud` ADC
credentials (`colaboratory` + `cloud-platform` scopes, positive Compute Unit
balance):

1. **Upstream HTTP 503 on all GPU tiers (`googlecolab/google-colab-cli` `#273`, `#282`, `#292`)**:
   - `colab --auth=adc new --gpu <G4|H100|A100|L4>` hits
     `POST https://colab.research.google.com/tun/m/assign?...&variant=GPU&accelerator=<TIER>`
     and times out after ~30.4s with `HTTP 503 Service Unavailable`.
   - CPU allocation (`variant=DEFAULT&accelerator=NONE`) succeeds in <3s on the
     same credentials and proxy, proving credentials and ToS acceptance are fine.
   - Passing `--public-api` does not bypass 503 in `0.8.1` because
     `Client.use_public_api` only affects `list_assignments()`, while `assign()`
     still calls `/tun/m/assign`.
   - **Anti-abuse warning**: Continuous retry loops against `/tun/m/assign` 503s
     can trigger Colab's `outcome: 5` denylist/rate-limit guard. Never loop
     `colab new --gpu` blindly.
2. **Cannot attach `colab ssh` / `colab exec` to Web-UI-allocated GPUs**:
   - `colab ssh` and `colab exec` only target sessions created by local
     `colab new` and saved in local `sessions.json`. Web-UI-allocated instances
     show up as external assignments and cannot be attached via `colab ssh`
     (though read-only `usage` / `sessions` and `stop` still work).
3. **Why Google Drive queue beats ad-hoc public SSH tunnels (`cloudflared` / `ngrok`)**:
   - Zero public inbound attack surface and no third-party relay token to manage.
   - Survives local network/proxy drops cleanly: Colab keeps executing and
     flushing logs/checkpoints to Drive while the host is offline; when the host
     reconnects, `colab_ctl.sh status` immediately catches up.
   - Naturally fits a 1-cell notebook handoff (`assets/colab_handoff.ipynb`)
     paired with Colab Pro+ Background Execution (close the browser tab in ~10s).

---

## 2. Control-Plane Directory Contract

Every Colab account uses its own isolated Drive root (default
`MyDrive/Colab_TakeOver/`):

```text
MyDrive/<COLAB_DRIVE_ROOT>/
├── colab_handoff.ipynb                 # 1-cell handoff notebook (File ID preserved on update)
├── bundles/
│   ├── colab_drive_agent.py            # Copied to /tmp by notebook at VM boot
│   ├── bundle_01_code.tar.gz           # Tier 1: lightweight code/assets (auto-extracted on change)
│   ├── bundle_02_pool.tar              # Tier 2: large static data/pools (upload once)
│   ├── bundle_03_seed_<tag>.tar        # Tier 3: per-experiment seed inputs (auto-extracted)
│   └── patch_<exp>.tar.gz              # Ultra-light (<40 KB) job-applied overlays
└── sync/
    ├── cache/                          # Optional reusable model/weight caches
    ├── runs/<run_name>/                # Periodic checkpoint/metrics/status backups + SHA256SUMS_final
    └── agent/
        ├── heartbeat.json              # Updated every 20s (GPU, VRAM, state, 24h lease countdown)
        ├── inbox/                      # Atomic .tmp -> .sh job queue (lexicographic FIFO)
        ├── running/                    # Active job marker (stale markers archived on next VM boot)
        ├── done/                       # Per-job JSON summary (exit_code, duration, stopped_by_control)
        ├── logs/                       # Local /tmp log snapshots synced every 15s + final flush
        └── control/                    # STOP_CURRENT | RELOAD_CODE | EXIT_DAEMON
```

---

## 3. Four Battle-Tested Pitfalls & Built-in Mitigations

### Pitfall 1: Google Drive FUSE Negative-Cache Lag Hides Overwritten `STOP_CURRENT`

- **Symptom**: Overwriting an existing/reused `control/STOP_CURRENT` with plain
  `rclone copyto` keeps the same Google Drive File ID. Colab's Drive FUSE mount
  can cache directory/stat metadata for 20+ minutes, causing `stop_flag.exists()`
  to return `False` even though `rclone lsl` confirms the file exists on Drive.
- **Mitigation (baked into both sides)**:
  1. **Host side (`scripts/colab_ctl.sh`)**: Every control flag write (`stop-job`,
     `reload`, `exit-daemon`) runs `rclone deletefile` → `sleep 6` → `rclone copyto`,
     forcing Google Drive to allocate a brand-new File ID and emit a changefeed event.
  2. **Colab side (`scripts/colab_drive_agent.py`)**: Polls `control/` and
     `inbox/` via `os.listdir()` (`readdir`) before falling back to `Path.exists()`,
     flushing negative dentry entries much faster.

### Pitfall 2: Proxy HTTP/2 100%-Commit Hangs & Shared `client_id` Rate Limits

- **Symptom A**: Uploading large files (>100 MB) through a local HTTP proxy
  reaches 100% progress, hangs for ~90s during finalization/MD5 commit, then
  times out and restarts from 0%.
- **Symptom B**: Running 2–3 Colab remotes concurrently with `rclone`'s built-in
  shared Google Drive `client_id` triggers HTTP 403/429 rate-limit stalls
  (and `rclone` warns the shared `client_id` will be heavily throttled from
  April 1, 2027).
- **Mitigation (baked into `scripts/colab_ctl.sh`)**:
  - Default flags:
    ```text
    --disable-http2
    --drive-chunk-size 256M
    --drive-pacer-min-sleep 1000ms
    --tpslimit 1
    --timeout 180s --contimeout 30s
    --low-level-retries 3 --retries 1
    --no-traverse
    ```
  - For higher throughput on multi-account fleets, configure a personal Google
    Cloud OAuth `client_id`/`client_secret` (see
    [multi-account-and-auth.md](multi-account-and-auth.md)) and override
    `RCLONE_TPSLIMIT=8 RCLONE_PACER_MIN_SLEEP=100ms`.

### Pitfall 3: Google Drive FUSE `EPERM` & Mid-Job Disconnects

- **Symptom**: `uv` venv/cache, compiler caches (Warp / Triton / TorchInductor),
  `flock`, `hardlink`, `chmod`, `utime`, or `shutil.copy2` on `/content/drive/...`
  fail with `EPERM` or `OSError`; executing a `.sh` script directly from Drive
  can fail mid-run if Drive FUSE hiccups.
- **Mitigation**:
  - `colab_drive_agent.py` copies every job script to `/tmp` before running,
    streams logs to `/tmp` first, and copies back to Drive using `shutil.copyfile`
    + `.tmp` -> `os.replace` with direct-write fallback and `OSError` guards.
  - All environment setup scripts MUST set `UV_CACHE_DIR=/content/.uv_cache`,
    `UV_LINK_MODE=copy`, `unset UV_SYSTEM_PYTHON`, and put any JIT/compiler cache
    on local SSD `/content/` or `/tmp/`.

### Pitfall 4: 24-Hour Runtime Hard Cutoff & Mid-Swap Mis-Submissions

- **Symptom**: Colab Pro+ background sessions hard-terminate at ~24h (or earlier
  under preemption), potentially losing unsynced final checkpoints and leaving a
  stale file in `sync/agent/running/`. Sending a new job while the operator is
  mid-swap can cause the old VM to grab the job seconds before dying.
- **Mitigation**:
  - `heartbeat.json` publishes `daemon_started_at`, `est_24h_deadline_iso`, and
    `lease_remaining_sec`; job scripts receive `COLAB_EST_24H_DEADLINE` in env
    and should gracefully stop and flush 10–15 minutes before cutoff.
  - Operators lock the remote with `colab_ctl.sh -r <remote> freeze` before
    restarting/swapping GPUs and only `unfreeze` after verifying a fresh
    `daemon_started_at` and expected GPU model in `status`.
  - Fresh `colab_drive_agent.py` boots automatically archive leftover
    `running/*.sh` files from the prior VM to `done/<job>.interrupted.json`.
