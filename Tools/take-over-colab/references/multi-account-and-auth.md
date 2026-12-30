# Multi-Account Isolation & Authentication Guide

This guide covers installing `rclone`, onboarding multiple Google accounts on
headless Linux hosts without credential collisions, creating a personal Google
Cloud OAuth `client_id` to lift shared rate limits, and optionally adding
read-only `google-colab-cli` visibility for Compute Unit (CU) balances.

---

## 1. Install `rclone` (User-Local, No `sudo` Required)

```bash
mkdir -p ~/.local/bin
curl -fL https://downloads.rclone.org/rclone-current-linux-amd64.zip -o /tmp/rclone.zip
unzip -q -o /tmp/rclone.zip -d /tmp/rclone_extract
install -m 755 /tmp/rclone_extract/rclone-*/rclone ~/.local/bin/rclone
rm -rf /tmp/rclone.zip /tmp/rclone_extract
~/.local/bin/rclone version
```

Ensure `~/.local/bin` is on `PATH` (or set `export RCLONE_BIN=~/.local/bin/rclone`).

---

## 2. Multi-Account Naming & Isolation

One Google account maps to one isolated `rclone` remote inside
`~/.config/rclone/rclone.conf` (mode `600`, parent dir `700`):

| Slot | rclone remote | Typical role |
|---|---|---|
| Account #1 | `gdrive` | Primary GPU runtime (e.g. A100 / G4) |
| Account #2 | `gdrive2` | Secondary parallel GPU runtime |
| Account #3 | `gdrive3` | Third parallel GPU runtime |

Add a new account cleanly without touching existing remotes:

```bash
# Optional proxy when host cannot reach googleapis.com directly
# export COLAB_PROXY="http://127.0.0.1:<PORT>"

# 1. Start headless listener on 127.0.0.1:53682 and resolve direct Google OAuth URL
bash "$SKILL_DIR/scripts/colab_ctl.sh" -r gdrive2 auth-start

# 2. Open GOOGLE_AUTH_URL in any browser (sign into Account #2, click Allow).
#    When redirected to http://127.0.0.1:53682/?state=...&code=... ("Unable to connect"),
#    copy the full address-bar URL and pass it back:
bash "$SKILL_DIR/scripts/colab_ctl.sh" -r gdrive2 auth-complete '<CALLBACK_URL>'

# 3. Initialize Drive folder hierarchy and print direct Colab handoff URL
bash "$SKILL_DIR/scripts/colab_ctl.sh" -r gdrive2 init-remote
```

Repeat with `-r gdrive3`, etc. Verify all configured cards at once:

```bash
bash "$SKILL_DIR/scripts/colab_ctl.sh" fleet-status
```

---

## 3. Recommended Upgrade: Personal Google Cloud OAuth `client_id`

Using `rclone`'s default shared `client_id` works with zero GCP setup, but
shares quota with all public rclone users (forcing `--tpslimit 1
--drive-pacer-min-sleep 1000ms` and triggering a heavy-throttling notice
effective April 1, 2027).

To lift throughput and eliminate shared throttling:

1. In [Google Cloud Console](https://console.cloud.google.com/), create (or
   select) a personal project and enable **Google Drive API**.
2. Under **APIs & Services → OAuth consent screen**, choose **External** (or
   Internal), keep status **Testing**, and add each of your Google accounts
   under **Test users**.
3. Under **Credentials → Create Credentials → OAuth client ID**, choose
   **Desktop app** and record `<CLIENT_ID>` and `<CLIENT_SECRET>`.
4. Pass them when authorizing each remote:
   ```bash
   bash "$SKILL_DIR/scripts/colab_ctl.sh" -r gdrive auth-start '<CLIENT_ID>' '<CLIENT_SECRET>'
   bash "$SKILL_DIR/scripts/colab_ctl.sh" -r gdrive auth-complete '<CALLBACK_URL>' "" '<CLIENT_ID>' '<CLIENT_SECRET>'
   ```
5. With a personal `client_id`, you may safely relax the pacer when syncing
   large runs:
   ```bash
   export RCLONE_TPSLIMIT=8
   export RCLONE_PACER_MIN_SLEEP=100ms
   ```

Keep `<CLIENT_ID>`, `<CLIENT_SECRET>`, and `rclone.conf` strictly out of version
control and shared artifacts.

---

## 4. Optional: Read-Only `google-colab-cli` for CU Balance & Active Assignments

While `google-colab-cli` cannot reliably allocate GPUs (HTTP 503) or attach SSH
to Web-UI sessions, it remains useful for read-only CU monitoring and emergency
termination across accounts.

### Install (isolated via `uv`)

```bash
uv tool install google-colab-cli
# Also requires Google Cloud SDK (`gcloud`) on PATH for `--auth=adc`
```

### Multi-Account ADC Isolation

Never overwrite Account #1's default `~/.config/gcloud`. Give each additional
account its own `CLOUDSDK_CONFIG` directory (mode `700`):

```bash
# Account #1 (default ~/.config/gcloud)
gcloud auth application-default login --no-launch-browser \
  --scopes="openid,https://www.googleapis.com/auth/userinfo.email,https://www.googleapis.com/auth/cloud-platform,https://www.googleapis.com/auth/colaboratory"

# Account #2 (isolated directory)
mkdir -p ~/.config/gcloud-acct2 && chmod 700 ~/.config/gcloud-acct2
CLOUDSDK_CONFIG=~/.config/gcloud-acct2 gcloud auth application-default login --no-launch-browser \
  --scopes="openid,https://www.googleapis.com/auth/userinfo.email,https://www.googleapis.com/auth/cloud-platform,https://www.googleapis.com/auth/colaboratory"
```

### Safe Read-Only Commands (Never Run Bare Interactive `colab ssh` / `colab repl`)

```bash
# Account #1
colab --auth=adc whoami
colab --auth=adc usage
colab --auth=adc sessions

# Account #2
CLOUDSDK_CONFIG=~/.config/gcloud-acct2 \
  colab --auth=adc --config ~/.config/colab-cli/acct2_sessions.json usage
CLOUDSDK_CONFIG=~/.config/gcloud-acct2 \
  colab --auth=adc --config ~/.config/colab-cli/acct2_sessions.json sessions
```

Note: Do NOT put `colab new --gpu` in a retry loop — repeated 503 retries risk
Colab's `outcome: 5` rate-limit denylist.
