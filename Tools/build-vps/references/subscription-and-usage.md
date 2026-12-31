# RackNerd usage and subscription deployment

## Account and API

Use the current provider interface. RackNerd's ctrl panel superseded older
SolusVM workflows; do not assume an old API host still applies. Open the matching
VPS by its address and inspect its API tab.

- Reuse valid enabled credentials. Generate and enable them only within the
  user's authorized scope and applicable browser confirmation requirements.
  Do not regenerate an existing key just to obtain a copy.
- These per-VPS credentials also permit power operations. They are not read-only
  and must remain separate from the subscription token and downloaded profile.
- Store local credentials in the task directory, server credentials in a
  restricted configuration directory, and use mode `600` for both.

The observed API endpoint is:

```text
https://ctrl.racknerd.com/api/client/command.php
```

POST `key`, `hash`, `action=info`, `bw=1`, and `rdtype=json`. Verify both HTTP
success and JSON `status=success`; provider errors can also use HTTP 200. Confirm
the returned `ipaddress` matches `<SERVER_IPV4>` before using the counters.

The `bw` field is CSV:

```text
total_bytes,used_bytes,free_bytes,percent_used
```

The observed official meter updates about every five minutes and resets on the
first day of each month at midnight UTC. Reconfirm the panel's current policy.
These are provider-wide billed counters, not guest interface counters or per-node
3x-ui totals. Preserve byte units instead of guessing from rounded GB/TB labels.

Use HTTPS verification and POST bodies, not credential-bearing URLs. A normal
curl-style User-Agent resolved an observed HTTP 403 from this API; if a request
is challenged or rejected, inspect the response rather than disabling TLS or
attempting to solve a challenge through unsupported automation.

## Bundled implementation

Resources:
- `scripts/subscription_server.py`: zero-dependency standard-library HTTPS server
  and usage/alert CLI with dual-stack `::` (`IPV6_V6ONLY=0`, automatic IPv4
  fallback), backward-compatible per-user `profiles` routing (coexisting with
  legacy `token` + `clash_config_path`), optional multi-domain
  `sni_certificates` SNI selection, off-thread TLS handshakes in a bounded
  `ThreadPoolExecutor(max_workers=64)` (`request_queue_size=128`, 5s TLS
  handshake timeout -> 15s HTTP timeout), async background stale-while-revalidate
  (SWR) usage refresh (`150s` default + UTC month-rollover grace guard preventing
  mislabeled pre-reset bytes + exponential backoff + non-fatal startup),
  deduplicated proactive webhook alerting (`alerts_state.json` covering quota
  milestones, 24h burn spikes, cert expiry, VPS `expires_at`, and stale poller
  outages; Feishu + generic JSON; clean WARNING no-op when unset), HTTP/1.1
  Keep-Alive (5s idle, `TCP_NODELAY`, `Connection: close` on 404/503 or >50%
  active worker load), per-profile mtime-cached raw + pre-gzipped YAML with
  last-known-good fallback, `SIGHUP` + 60s mtime zero-downtime
  certificate/settings/route reload, graceful `SIGTERM` drain, and stdlib
  `AF_UNIX` systemd `READY=1`/`WATCHDOG=1` notifications.
- `assets/subscription-settings.json.template`: backward-compatible settings
  template (`usage_refresh_interval` defaults to `150`, `update_interval_hours`
  defaults to **`24`**, plus optional `profiles`, `clash_config_path`,
  `sni_certificates`, and `alert_*` keys).
- `assets/racknerd-subscription.service`: hardened `Type=notify` systemd unit
  with `WatchdogSec=60s`, `Restart=always`, `User=racknerd-sub`,
  `Group=racknerd-sub`, `SupplementaryGroups=tls-cert`,
  `ExecReload=/bin/kill -HUP $MAINPID`, `MemoryMax=128M`, `CPUQuota=50%`,
  `LimitNOFILE=4096`, and `python3 -B -u`.

Create the unprivileged account and shared TLS reader group before installing:

```bash
groupadd --system tls-cert 2>/dev/null || true
useradd --system --no-create-home --shell /usr/sbin/nologin --user-group -G tls-cert racknerd-sub 2>/dev/null || true
usermod -aG tls-cert racknerd-sub
install -d -m 0755 -o root -g root /usr/local/lib/racknerd-subscription
install -d -m 0700 -o racknerd-sub -g racknerd-sub /etc/racknerd-subscription
install -d -m 0750 -o root -g tls-cert /etc/tls-certs /etc/tls-certs/racknerd-sub
```

Install populated operational files at these paths, or adapt the unit and
environment variables consistently:

| File | Destination | Owner | Mode |
| --- | --- | --- | --- |
| Python program | `/usr/local/lib/racknerd-subscription/subscription_server.py` | `root:root` | `755` |
| Populated settings | `/etc/racknerd-subscription/settings.json` | `racknerd-sub:racknerd-sub` | `600` |
| API key/hash JSON | `/etc/racknerd-subscription/api.json` | `racknerd-sub:racknerd-sub` | `600` |
| Complete client YAML | `/etc/racknerd-subscription/clash.yaml` | `racknerd-sub:racknerd-sub` | `600` |
| Staged TLS certificate chain | `/etc/tls-certs/racknerd-sub/fullchain.pem` | `root:tls-cert` | `644` |
| Staged TLS private key | `/etc/tls-certs/racknerd-sub/privkey.pem` | `root:tls-cert` | `640` |
| Service unit | `/etc/systemd/system/racknerd-subscription.service` | `root:root` | `644` |

Keep `/usr/local/lib/racknerd-subscription` mode `755` so `racknerd-sub` can
traverse it, and keep `/etc/racknerd-subscription` mode `700` owned by
`racknerd-sub:racknerd-sub` (do not add systemd `ConfigurationDirectory=`,
which leaves root ownership). When `acme.sh` or `3x-ui` stores certificates
under `0700` `/root` (for example, `/root/cert/<NODE_DOMAIN>/`), unprivileged
`racknerd-sub` (`SupplementaryGroups=tls-cert`) cannot traverse `/root` — stage
validated copies into `/etc/tls-certs/racknerd-sub/` (`0750 root:tls-cert`,
`0644`/`0640`) inside `/usr/local/sbin/deploy-tls-certs.sh` and point
`settings.json` to those staged paths while leaving `x-ui`'s own paths intact.
The API JSON has exactly `key` and `hash` fields. Generate at least 128 bits of
URL-safe randomness (`>= 16` chars, no placeholders or slashes) for `token` and
keep its URL private. An empty `listen_host` binds dual-stack (`::` with
`IPV6_V6ONLY=0`, falling back to `0.0.0.0` only if kernel IPv6 is unavailable),
serving both `<NODE_DOMAIN>` (pure `AAAA`) and `v4.<NODE_DOMAIN>` (pure `A`)
origin traffic on `:2087`.

After placement, run `systemctl daemon-reload`, `systemctl enable --now racknerd-subscription`,
and verify `systemctl status racknerd-subscription` reports `active (running)`
with `ss -tlnp | grep 2087` showing dual-stack `*:2087` / `[::]:2087`.

Query official counters (or run a one-shot proactive alert check) from inside
the VPS (using unique temp files + `fsync`, safe alongside the running daemon):

```bash
sudo -u racknerd-sub python3 -B /usr/local/lib/racknerd-subscription/subscription_server.py --usage
sudo -u racknerd-sub python3 -B /usr/local/lib/racknerd-subscription/subscription_server.py --check-alerts
```

### Multi-user isolated subscriptions (`profiles`) and proactive alerting

For multi-user VPSes, **never** distribute one shared `clash.yaml` containing
all users' UUIDs and Hysteria2 passwords — shared multi-user subscriptions leak
cross-user credentials and cause N× simultaneous HY2 probe storms on every
client reload. Use the optional `profiles` mapping in `settings.json` (which
coexists backward-compatibly with legacy `token` + `clash_config_path`, or can
replace top-level `token` completely) to issue one random URL-safe token per
user pointing at `/etc/racknerd-subscription/users/<user>.yaml`:

```json
{
  "profiles": {
    "<USER_A_TOKEN>": {
      "path": "users/<user_a>.yaml",
      "filename": "racknerd_<SERVER_IPV4>_<user_a>.yaml",
      "title": "racknerd_<SERVER_IPV4>_<user_a>"
    }
  },
  "alert_webhook_url": "https://<WEBHOOK_HOST>/<HOOK_PATH>",
  "alert_webhook_format": "auto",
  "alert_thresholds_pct": [50, 70, 80, 90, 95],
  "alert_daily_gib": 100,
  "alert_cert_days": 14,
  "alert_expiry_days": 14
}
```

- Every per-user token serves `/sub/<token>/clash.yaml` (and
  `/sub/<token>/<filename>` when `filename` is set) using constant-time route
  matching and per-file mtime-cached gzip/raw buffers; `systemctl reload
  racknerd-subscription` (`SIGHUP`) adds or rotates user tokens with zero
  downtime.
- Optional `sni_certificates: {"<host>": {"certificate": "...", "private_key": "..."}}`
  enables multi-domain SNI selection and automatic mtime reload on `:2087`.
- **Proactive alerting (`alerts_state.json`, mode `0600`)**: On every usage
  refresh cycle, `subscription_server.py` evaluates monthly quota thresholds
  (`50/70/80/90/95%`), rolling 24h burn spikes (`>100 GiB`), TLS certificate
  expiry (`<14d`, covering both default and `sni_certificates`), VPS
  `expires_at` (`<14d`), and upstream poller outages (`>30m`). When
  `alert_webhook_url` is unset/`null`, it logs structured `WARNING` entries
  and deduplicates cleanly without outbound HTTP calls; when set, it delivers
  Feishu (`msg_type: text`, auto-detected for `feishu.cn`/`larksuite.com`) or
  generic JSON payloads without ever blocking HTTP subscription traffic.

The script accepts `RACKNERD_SUB_CONFIG` and `RACKNERD_SUB_DATA` directory
overrides. Those paths contain task-specific data, not skill resources.

## Unified Port 443 routing and origin lockdown

Client subscriptions dial standard HTTPS port `443` through Cloudflare rather
than exposing non-443 ports to campus/corporate firewalls:

- **Primary URL (pure-`AAAA` IPv6 origin)**:
  `https://<NODE_DOMAIN>/sub/<SUBSCRIPTION_TOKEN>/clash.yaml`
- **IPv4-origin fallback URL (pure-`A`)**:
  `https://v4.<NODE_DOMAIN>/sub/<SUBSCRIPTION_TOKEN>/clash.yaml`

Configure a Cloudflare Free **Origin Rule** (`Rules -> Origin Rules`):
- Match: `URI Path` starts with `/sub/` on `<NODE_DOMAIN>` or `v4.<NODE_DOMAIN>`.
- Action: Override destination port to `2087`.

Lock VPS port `2087` in `nftables` strictly to Cloudflare's published IPv4 and
IPv6 CIDR sets (see [ssh-and-panel.md](ssh-and-panel.md)). Legacy direct
`https://<NODE_DOMAIN>:2087/sub/<SUBSCRIPTION_TOKEN>/clash.yaml` URLs only apply
during migration before Origin Rules and `nftables` lockdown are active.

## TLS certificates and zero-downtime reload

Choose the certificate strategy matching the deployment's exposure:

- **Default (full 3-tier stack with Hysteria2 UDP/QUIC + CF `Full (strict)`)**:
  Issue a wildcard/SAN certificate via `acme.sh --dns dns_cf --keylength ec-384`
  (modern `acme.sh` rejects deprecated `ec-256`) using a Cloudflare
  API token scoped strictly to `Zone:DNS:Edit` for the single zone (retiring
  fragile port-80 standalone HTTP-01). Point only the node domain's `acme.sh`
  `--install-cert --reloadcmd` (do not alter unrelated co-hosted app certs) at a
  single atomic deploy hook (`/usr/local/sbin/deploy-tls-certs.sh`) that:
  1. Validates cert/key match (`openssl x509 -noout -pubkey` vs `openssl pkey -pubout`)
     and checks remaining validity (`> 30d`).
  2. Stages copies atomically from root-only paths (such as `/root/cert/<NODE_DOMAIN>/`)
     via temp file + `mv -f` into `/etc/tls-certs/racknerd-sub/` (`0750 root:tls-cert`,
     `0644` cert / `0640` key) so `racknerd-sub` and `hysteria` (`SupplementaryGroups=tls-cert`)
     never need `/root` traversal.
  3. Runs zero-downtime `systemctl reload racknerd-subscription` (`SIGHUP`). Even
     if a 3x-ui upgrade overwrites `Le_ReloadCmd`, `subscription_server.py` also
     auto-reloads changed cert/key files within 60 seconds (deferring cleanly if
     files are mid-write).
  4. Schedules `systemd-run --on-active=1s systemctl restart x-ui` (never
     restarts `x-ui` synchronously in case SSH transits the proxy) and restarts
     `hysteria-server` when active.
  5. Verifies the live TLS certificate serial on every listening HTTPS/QUIC
     service (`racknerd-subscription`, `x-ui`, and `hysteria-server`) matches
     `/etc/tls-certs/racknerd-sub/fullchain.pem`.
- **Alternative (100% Cloudflare-proxied HTTPS + Reality only, omitting Hysteria2)**:
  Issue a free **15-year Cloudflare Origin CA wildcard** covering `*.<NODE_DOMAIN>`
  and `<NODE_DOMAIN>` under SSL/TLS `Full (strict)`. Install to
  `/etc/tls-certs/racknerd-sub/{fullchain,privkey}.pem` (`0644`/`0640 root:tls-cert`).
  This eliminates 60-day ACME renewal risk and port-80 exposure. (Note: Origin CA
  certs are trusted only by Cloudflare edges, not direct Hysteria2 or non-CF HTTPS clients.)

## Download semantics

Every authorized download serves official usage without blocking on the
upstream API during normal warm operation:
- A background refresher polls RackNerd every `usage_refresh_interval` (`150s`
  default, aligned to RackNerd's ~5-minute meter) and persists `usage.json`
  atomically (`tempfile` + `0600` + `fsync` + `os.replace`).
- Provider outages trigger exponential backoff with jitter (`15s` -> `300s`)
  while continuing to serve same-month cached usage up to one hour old, marked
  `stale` with `Warning: 110`. Startup is non-fatal if the provider API is
  temporarily down.
- **UTC month-rollover guard (`rollover_grace_seconds`, default `3600`)**: At
  `00:00 UTC` on the 1st of a new month, RackNerd's SolusVM billing counter may
  lag several minutes before resetting to `0`. If the API still reports
  `used >= prior_month_used` within the rollover grace window,
  `subscription_server.py` keeps the prior month label with
  `rollover_pending: true` (`X-RackNerd-Usage-Source: rollover-pending`,
  `Warning: 110`), polls every `60s` until the counter resets, avoids false
  `503`s at midnight, and never mislabels stale prior-month bytes as the new
  month (or fires bogus new-month alerts). Outside the rollover grace window,
  prior-month caches are never served and missing current-month counters return
  `503` with `Connection: close`.
- Always return HTTP `200` (not `304`) with `no-store` cache headers so Clash
  Verge Rev reliably refreshes `Subscription-Userinfo` and Cloudflare never
  caches private credentials. Negotiate `Content-Encoding: gzip` + `Vary: Accept-Encoding`
  from pre-compressed in-memory bytes when clients advertise gzip support.

Send these response headers:

```text
Subscription-Userinfo: upload=0; download=<USED_BYTES>; total=<TOTAL_BYTES>
Content-Disposition: attachment; filename=racknerd_<SERVER_IPV4>.yaml
Profile-Title: racknerd_<SERVER_IPV4>
Profile-Update-Interval: 24
Cache-Control: private, no-store, no-cache, max-age=0
CDN-Cache-Control: no-store
Cloudflare-CDN-Cache-Control: no-store
Vary: Accept-Encoding
```

RackNerd exposes combined usage, so `download` carries the combined total and
`upload=0` is not a claim that no upload occurred. All nodes share the same VPS
quota, including its non-proxy traffic. Do not represent monthly reset as a
subscription expiration date. Keep `update_interval_hours` at `24` (not `1`) so
clients do not trigger hourly profile reloads and connection bursts.

## Optional server expiry display

When requested, set `expires_at` in the populated settings JSON to a positive
integer Unix timestamp in seconds. Omit it or leave it `null` when unverified.
The bundled service appends this field to both GET and HEAD responses:

```text
Subscription-Userinfo: upload=0; download=<USED_BYTES>; total=<TOTAL_BYTES>; expire=<EXPIRY_UNIX_SECONDS>
```

Clash Verge reads `expire` as subscription metadata. Putting a date only in a
YAML comment does not populate its subscription card. Refresh/import the remote
subscription to receive the header; preserve the user's active proxy/TUN state.
Distinguish verified response headers from a display actually observed in the UI.

### Source and renewal maintenance

Inspect the current API documentation and actual `action=info` response before
claiming expiry comes from the API. The observed ctrl response, including all
documented info flags (`status`, `ipaddr`, `bw`, `hdd`, `mem`), had no expiry or
billing-date field. Do not invent a field, derive expiry from the monthly traffic
reset, or assume that a future API has the same limitations.

When the API lacks expiry, use the matching VPS's billing product page and its
next due date, or a date explicitly supplied by the user. Match the service to
the target IP and hostname. Record the source, check time, date precision, and
timestamp convention in task artifacts. For a date-only source, UTC midnight
can represent the calendar date; verify the displayed date in the intended
client timezone and do not describe it as an exact shutdown time.

Official usage continues to refresh through the API; a manually configured
expiry does not. After renewal, recheck the billing date, update the operational
settings and its local source, run `systemctl reload racknerd-subscription`
(`SIGHUP`, zero downtime), fetch GET/HEAD, and refresh the client subscription.
State this maintenance requirement at delivery. Do not schedule future checks
unless requested.

## Imported profile names

Use the filename exactly as shown without surrounding quotes or escape
characters. Already imported profile names may require manual renaming or
re-importing even after the response header is corrected.

## Operational resilience: publishing, backups, and drift monitoring

### Atomic gated profile publishing (`publish-profile.sh`)

Never write directly to `/etc/racknerd-subscription/clash.yaml` with redirection
or `scp`. Although `subscription_server.py` retains the last-known-good YAML in
memory if a read hits a zero-byte file, deploy every update via an atomic gated
helper (`/usr/local/sbin/publish-profile.sh <candidate.yaml>`):

1. Verify YAML syntax, non-empty `proxies`/`proxy-groups`/`rules`, and zero
   leakage of `api.json` secrets (`key`/`hash`).
2. Run `mihomo -t -f <candidate.yaml>` when `mihomo` is installed locally.
3. Back up the current live file to `/etc/racknerd-subscription/clash.yaml.prev`
   (`0600 racknerd-sub:racknerd-sub`).
4. Write a sibling temp file (`0600 racknerd-sub:racknerd-sub`), `fsync`, and
   atomically `mv -f` onto `/etc/racknerd-subscription/clash.yaml`.
5. Self-probe local `GET` and `HEAD`; if status != `200` or body mismatch,
   immediately restore `.prev` atomically and exit non-zero.

### Persistent Hysteria2 + 3x-ui per-user traffic accounting (`vps-traffic-report`)

When Hysteria2 is deployed alongside `3x-ui`, enable loopback-only
`trafficStats` (`listen: 127.0.0.1:9999`, per-VPS strong random `secret`) in
`/etc/hysteria/config.yaml` (`0640 root:hysteria`) and install the bundled
stdlib-only collector and merged reporting tool:

| File | Destination | Owner | Mode |
| --- | --- | --- | --- |
| `scripts/vps_traffic_stats.py` | `/usr/local/bin/vps-traffic-stats` (symlink `/usr/local/bin/vps-traffic-report`) | `root:root` | `755` |
| `assets/vps-traffic-stats.service` | `/etc/systemd/system/vps-traffic-stats.service` | `root:root` | `644` |
| `assets/vps-traffic-stats.timer` | `/etc/systemd/system/vps-traffic-stats.timer` | `root:root` | `644` |
| `assets/hysteria-traffic-stats-dropin.conf` | `/etc/systemd/system/hysteria-server.service.d/20-traffic-stats.conf` | `root:root` | `644` |
| State directory & file | `/var/lib/vps-traffic-stats/` & `state.json` | `root:root` | `700` / `600` |

Key properties:
- **Loopback & secret safety**: Refuses non-loopback `trafficStats.listen`
  addresses, verifies `401` on unauthenticated `/traffic` requests, and never
  writes `secret` into `state.json`, stdout, or logs.
- **Zero-loss restart persistence**: Polls every 60s under an exclusive file
  lock (`fcntl.flock`), flushes final pre-restart counters via
  `ExecStop=-+/usr/local/bin/vps-traffic-stats collect --quiet` before
  `hysteria-server` stops, and tracks `MainPID:ExecMainStartTimestampMonotonic`
  so post-restart counters always add cleanly to both UTC monthly (`YYYY-MM`)
  and cumulative buckets without subtraction bugs or double-counting.
- **Merged per-user visibility & amplification detection**: Opens
  `/etc/x-ui/x-ui.db` read-only (`mode=ro`) keyed by `(inbound_id, email)` (so
  shared emails across distinct inbounds never collide), normalizes
  multi-protocol client emails (`rn<id>-<user>`, `rn<id>-<user>-reality`,
  `rn<id>-<user>-xhttp`, `racknerd<id>-*`, plus optional
  `/etc/vps-traffic-stats/aliases.json`), tracks `/proc/net/dev` WAN NIC
  monthly deltas safely across reboots, validates `usage.json["month"] ==
  target_month` (flagging `MONTH MISMATCH`, `ROLLOVER PENDING`, or `STALE >30m`
  instead of printing wrong-month numbers), displays the official RackNerd
  meter in GiB (`3000.00 GiB` rather than confusing `2.93 TiB`), clamps the
  monthly rollover label to `max(created_at, month_start)`, and renders unified
  tables with per-protocol breakdown (`HY2`, `HY2-TX`, `HY2-RX`, `VMess`,
  `XHTTP`, `Reality`), `HY2 direction` TX/RX ratio, `NIC / 2x Proxy` overhead
  ratio (immediately exposing Brutal/retransmit amplification), user share `%`,
  and live HY2 `/online` count:

```bash
systemctl daemon-reload
systemctl restart hysteria-server.service
systemctl enable --now vps-traffic-stats.timer
vps-traffic-report                  # Monthly (UTC) + Cumulative merged table
vps-traffic-report --period month   # Current UTC month only
vps-traffic-report --gib            # Display table totals in GiB (matching RackNerd)
vps-traffic-report --month 2026-12  # Specific historical UTC month
vps-traffic-report --json           # Machine-readable JSON
```

### Nightly SQLite online backup and config snapshot

Run a daily `systemd.timer` writing to `/var/backups/vps-control/` (`0700 root:root`,
14-day rolling retention). Prune stale `clash.yaml.bak.*` copies inside
`/etc/racknerd-subscription/` (retain only live `clash.yaml` / `users/*.yaml`
and `clash.yaml.prev` so backups do not clone redundant secret sprawl),
checkpoint/truncate `x-ui.db-wal` (`PRAGMA wal_checkpoint(TRUNCATE);`), include
`/etc/hysteria`, `/var/lib/vps-traffic-stats/state.json`, and `/etc/nftables*`
(plus `/etc/nftables.d` and `/root/.acme.sh` when present), and sync encrypted
archives off-box so backups remain recoverable if the provider suspends the VPS:

```bash
STAMP=$(date -u +%Y%m%dT%H%M%SZ)
DST="/var/backups/vps-control/${STAMP}"
install -d -m 0700 "$DST"
if command -v sqlite3 >/dev/null 2>&1; then
  sqlite3 -cmd '.timeout 5000' /etc/x-ui/x-ui.db "PRAGMA wal_checkpoint(TRUNCATE);" >/dev/null
  sqlite3 -cmd '.timeout 5000' /etc/x-ui/x-ui.db ".backup '${DST}/x-ui.db'"
  sqlite3 "${DST}/x-ui.db" "PRAGMA integrity_check;" | grep -qx ok
else
  python3 -B -c "
import os, sqlite3, sys
dst = sys.argv[1]
w = sqlite3.connect('/etc/x-ui/x-ui.db', timeout=5.0)
try:
    w.execute('PRAGMA wal_checkpoint(TRUNCATE);')
finally:
    w.close()
src = sqlite3.connect('file:/etc/x-ui/x-ui.db?mode=ro', uri=True, timeout=5.0)
out = sqlite3.connect(dst)
try:
    src.backup(out)
finally:
    out.close(); src.close()
os.chmod(dst, 0o600)
chk = sqlite3.connect(dst)
rows = chk.execute('PRAGMA integrity_check;').fetchall()
chk.close()
assert rows == [('ok',)], f'integrity_check failed: {rows}'
" "${DST}/x-ui.db"
fi
cp -a /etc/racknerd-subscription /usr/local/x-ui/bin/config.json /etc/netplan /etc/sysctl.d "$DST/"
[ -d /etc/hysteria ] && cp -a /etc/hysteria "$DST/hysteria"
[ -f /var/lib/vps-traffic-stats/state.json ] && cp -a /var/lib/vps-traffic-stats/state.json "$DST/vps-traffic-state.json"
[ -f /etc/nftables.conf ] && cp -a /etc/nftables.conf "$DST/"
[ -d /etc/nftables.d ] && cp -a /etc/nftables.d "$DST/"
find /var/backups/vps-control -mindepth 1 -maxdepth 1 -type d -mtime +14 -exec rm -rf {} +
```

### 5-minute self-health and drift detection timer

Run a lightweight `systemd.timer` (`OnUnitActiveSec=5min`, with
**`LogLevelMax=warning`** in `[Service]` and silent routine success — no
`Health OK` stdout — bounded self-healing only; never auto-edit Netplan,
firewall rules, or `x-ui.db`; **never** use `printf ... | grep -q` under
`set -euo pipefail`, always use `grep -qx ... <<< ...` to prevent SIGPIPE
false triggers!):

- **Kernel & IPv6**: Assert `net.ipv4.tcp_congestion_control == bbr` and active
  root qdisc is `fq` with `flow_limit 2000p` (auto-run
  `tc qdisc replace dev <PRIMARY_IFACE> root fq limit 20000 flow_limit 2000` if
  reverted). Verify all assigned global IPv6 addresses are present (non-tentative)
  and pass outbound IPv6 check.
- **Listeners, HY2 & TLS**: Verify `x-ui`, child `xray`, and `racknerd-subscription`
  listen dual-stack on expected TCP ports (`443`, `8443`, `2053`, `2087`), and
  when Hysteria2 is deployed verify `hysteria-server.service` is active, UDP
  `:34443` is listening, `trafficStats` listens strictly on `127.0.0.1:9999`,
  `vps-traffic-stats.timer` is active, and `nft list table inet hy2_redirect` is
  present (auto-restarting `hysteria-server` or `hysteria-port-redirect` if
  missing).
  Probe **every** TLS listener locally (`racknerd-subscription`, `x-ui`, and
  `hysteria-server`) to compare the live served certificate serial against
  `/etc/tls-certs/racknerd-sub/fullchain.pem` — actually reloading/restarting
  whichever service mismatched (`systemctl reload racknerd-subscription`,
  `systemd-run --on-active=1s systemctl restart x-ui`, or
  `systemctl restart hysteria-server`) — and alert if `notAfter < 14 days`.
- **Xray & Profile drift**: Check `/usr/local/x-ui/bin/config.json` invariants
  (`flow: xtls-rprx-vision`, `minClientVer: "1.8.0"`, client `enable: true`,
  per-user IPv6 outbound rules, non-loopback third-party Reality `target`) and
  `/etc/racknerd-subscription/clash.yaml` (plus `users/*.yaml`) validity.
- **Usage & Billing guard**: Proactive webhook alerting is built directly into
  `subscription_server.py` (`alerts_state.json`); health scripts may also invoke
  `subscription_server.py --check-alerts` or verify `usage.json` freshness
  (`< 30 min`).

## Verify before delivery

Test populated GET and HEAD requests over Cloudflare Edge `:443` (and local
loopback/dual-stack `:2087`) with normal TLS validation. Check:
- YAML parses, contains only intended nodes, and passes the intended Mihomo core.
- Wrong tokens return `404` with `Connection: close` without calling the provider API.
- API keys/hashes do not occur in response bodies, headers, logs, or subscription URLs.
- Counters match the target VPS and units; CDN responses are not stale cache hits;
  `Accept-Encoding: gzip` returns compressed YAML with `Vary: Accept-Encoding`
  over HTTP/1.1 Keep-Alive.
- Filename/title contain the complete server address and no quotes/backslashes.
- If expiry is configured, GET/HEAD contain the verified `expire` timestamp and
  it renders as the intended calendar date; report any UI verification limits.
- `ss -tlnp` confirms dual-stack listening on `:2087`; `systemctl status` confirms
  `racknerd-sub` least-privilege user and `Type=notify` active state;
  `systemctl reload racknerd-subscription` (`SIGHUP`) reloads cert/settings with
  zero downtime.
- Origin Rules route `/sub/` on `:443 -> :2087` for both `<NODE_DOMAIN>` and
  `v4.<NODE_DOMAIN>`, and `nftables` restricts `:2087` to Cloudflare CIDRs.

Run the bundled behavior tests without contacting a real provider:

```bash
PYTHONDONTWRITEBYTECODE=1 python3 -B -m unittest discover -s scripts -p 'test_*.py' -v
```

Sources:
- https://www.racknerd.com/ctrl-control-panel
- https://blog.racknerd.com/racknerd-launches-ctrl-a-proprietary-platform-built-for-the-ai-era/
- https://github.com/clash-verge-rev/clash-verge-rev/blob/dev/src-tauri/src/config/prfitem.rs
- https://developers.cloudflare.com/rules/origin-rules/
- https://developers.cloudflare.com/ssl/origin-configuration/origin-ca/
