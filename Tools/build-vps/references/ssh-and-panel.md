# SSH and panel implementation

## SSH bootstrap

Inspect existing identities and effective SSH settings. Back up the local config;
never overwrite an existing identity. Connect using the supplied bootstrap method
and normal host-key verification. Create the requested Ed25519 identity locally,
choosing passphrase handling for the user's interactive/unattended requirements.
Deploy only its public key. Preserve existing authorized keys, line boundaries,
and ownership; avoid duplicate entries. Use mode `700` for SSH directories and
`600` for private keys, authorized keys, and client configuration.

Add a specific alias before broader matching blocks when necessary:

```sshconfig
Host <SSH_ALIAS>
  HostName <SERVER_IPV4>
  User <SSH_USER>
  Port <SSH_PORT>
  IdentityFile ~/.ssh/<KEY_NAME>
  IdentitiesOnly yes
  PubkeyAuthentication yes
  PreferredAuthentications publickey
  PasswordAuthentication no
  KbdInteractiveAuthentication no
```

`IdentityFile` can accumulate. Inspect `ssh -G <SSH_ALIAS>` instead of assuming
`IdentitiesOnly` alone selects exactly the intended identity.

When the user requests a concise configuration and the effective defaults fit,
use this four-line form; add `Port` only for a non-default port and other options
only when needed for the actual environment:

```sshconfig
Host <SSH_ALIAS>
  HostName <SERVER_IPV4>
  User <SSH_USER>
  IdentityFile ~/.ssh/<KEY_NAME>
```

Server-side key-only enforcement and fresh-login tests still apply.

Verify without connection reuse:

```bash
ssh -S none -o ControlMaster=no -o BatchMode=yes <SSH_ALIAS> 'id -un; hostname'
```

Before disabling passwords, retain a recovery session and back up server config.
Inspect the main file, included files, and `Match` blocks. OpenSSH commonly uses
the first obtained value: a late `99-` file may not override earlier cloud-init
settings. Choose a drop-in position based on the actual include order (for
example, `/etc/ssh/sshd_config.d/00-hardening.conf`), **and remove or neutralize
lingering vendor drop-ins** such as `/etc/ssh/sshd_config.d/50-cloud-init.conf`
(`PasswordAuthentication yes`) and `/etc/ssh/sshd_config.d/99-ctrl.conf`
(`PermitRootLogin yes`, `PasswordAuthentication yes`) rather than relying solely
on first-match shadowing.

```text
PubkeyAuthentication yes
AuthenticationMethods publickey
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin prohibit-password
X11Forwarding no
UseDNS no
ClientAliveInterval 30
ClientAliveCountMax 3
LoginGraceTime 30
MaxAuthTries 3
MaxStartups 10:30:60
```

Apply the root directive only when root key access is intended. Validate with
`sshd -t` and `sshd -T -C` for the intended user and peer. Reload the correct
service. A short scheduled rollback can protect remote-only changes; cancel it
after fresh login verification. Never leave a success-invalidating rollback armed.
On scan-heavy VPSes where internet bots exhaust `MaxStartups` slots, rate-limit
new SSH connections for **both IPv4 and IPv6** (`6/minute burst 6`) in
`table inet vps_origin` below (and ensure any `fail2ban` nftables jail covers
both `ipv4_addr` and `ipv6_addr`, not IPv4 alone) or isolate a
source-IP-allowlisted SSH instance.

Finally, test a fresh key connection and a new batch-mode connection with public
keys disabled and password/keyboard-interactive preferred. Expect rejection with
only public-key authentication offered; do not submit repeated password guesses.

## Host time sync and `nftables` origin lockdown

1. **Enforce NTP synchronization**: Check `timedatectl status` and confirm
   `System clock synchronized: yes` (enable `chrony` or `systemd-timesyncd` if
   inactive). VMess AEAD rejects connections when client/server clock skew
   exceeds 90 seconds.
2. **Lock origin ports to Cloudflare CIDRs in a dedicated `nftables` table**:
   Under the unified Port-443 architecture
   ([domain-and-nodes.md](domain-and-nodes.md)), VPS `:443` serves direct
   `VLESS + TCP + Reality`, while Cloudflare Free Origin Rules forward Edge
   `:443` paths to origin ports (`8443` VMess WS, `2053` VLESS XHTTP, `2087`
   subscription, and optional `2096` panel).
   - **NEVER run `nft flush ruleset`** (and replace any stock
     `/etc/nftables.conf` containing `flush ruleset` with clean `include
     "/etc/nftables.d/*.nft"` lines before enabling `nftables.service`): manage
     dedicated tables such as `table inet vps_tuning` (MSS clamping),
     `table inet hy2_redirect` (Hysteria2 UDP redirects), and
     `table inet vps_origin` (default-drop input policy + port/CIDR policy)
     using `add table` + `flush table` so `fail2ban`'s `table inet f2b-table`
     and other co-hosted tables remain intact across reloads and reboots.
   - Permit `ct state established,related`, loopback, ICMP echo/frag-needed,
     and required ICMPv6 Types `1, 2, 3, 4, 128, 129, 133, 134, 135, 136`
     (mandatory for NDP and Packet Too Big PMTUD).
   - Clamp SYN MSS in `table inet vps_tuning` (`output` and `forward` mangle
     chains) with `tcp flags syn tcp option maxseg size set rt mtu` to prevent
     PMTUD blackholes with post-quantum `X25519MLKEM768` handshakes.
   - Rate-limit new SSH connections on `<SSH_PORT>` for **both IPv4 and IPv6**
     (`6/minute burst 6`, avoiding overly permissive `30/minute` limits), allow
     global TCP `:443` for direct Reality (and Hysteria2 UDP `{443, 34443,
     35000-44999}`), and restrict origin ports `8443`, `2053`, `2087`, and
     optional `2096` strictly to Cloudflare's published IPv4/IPv6 CIDR sets
     (`https://www.cloudflare.com/ips-v4` and `ips-v6`), refreshed daily/weekly
     via `cf-nft-refresh.timer` (with `LogLevelMax=warning`). Validate rules
     atomically with `nft -c -f` before applying.
   - Keep TCP `:80` closed when using Cloudflare Origin CA or
     `acme.sh --dns dns_cf` (retiring fragile port-80 HTTP-01).
   - Origin-port CIDR lockdown eliminates scanner noise and makes wildcard/dual
     `Host` matching (`<NODE_DOMAIN>` + `v4.<NODE_DOMAIN>`) safe on Xray
     Cloudflare inbounds.

## Replace a server address

When the user identifies a new IP as the replacement for an old server:

1. Back up the local SSH configuration and known hosts in the task directory.
   Establish and test the replacement server's intended key and alias.
2. Remove or update only the retired host block requested by the user. Use
   `ssh-keygen -R <OLD_SERVER_IPV4>` for its known-host entries, including the
   `[<OLD_SERVER_IPV4>]:<OLD_SSH_PORT>` form when applicable. Remove an old alias
   entry only if present. Preserve private keys unless their deletion is requested.
3. Check `ssh -G <SSH_ALIAS>` and a fresh login against the new address. Keep
   unrelated host blocks intact; verify the new host key normally.
4. If the owned hostname and subscription service continue, retain the existing
   subscription path and token when valid. Update dual-origin DNS
   (`<NODE_DOMAIN>` pure-`AAAA` and `v4.<NODE_DOMAIN>` pure-`A`), origin
   certificates, node definitions, `nftables` rules, usage API credentials, and
   the expected server IP together. Never assume per-VPS API credentials remain
   valid after a migration.
5. Fetch the original subscription URL and verify that it serves the new nodes,
   filename/title, and matching VPS usage. Record the old deployment as retired
   in task notes and provide current access metadata. Existing clients can
   refresh the subscription; an old imported display name may need renaming.

## Official 3x-ui installation

Inspect installed software, ports, architecture, disk, and memory. Do not blindly
reinstall a panel or perform an unrelated full-system package upgrade.

Fetch, inspect, and record the digest of the official installer before running
that snapshot. The observed installer supported `XUI_NONINTERACTIVE=1`,
`XUI_DB_TYPE=sqlite`, `XUI_SSL_MODE=ip`, and domain mode with
`XUI_SSL_MODE=domain` plus `XUI_DOMAIN=<NODE_DOMAIN>`. It also supported
`XUI_PANEL_PORT` and `XUI_SERVER_IP`. Verify these in the downloaded script
rather than assuming a moving branch has the same interface.

Move the 3x-ui management panel off public `:443` so VPS `:443` stays dedicated
to direct `VLESS + TCP + Reality` ([domain-and-nodes.md](domain-and-nodes.md)),
and **disable 3x-ui's built-in subscription server (`subEnable=false`)** in
panel settings / `x-ui.db` so `:2096` is not left publicly exposed alongside
`racknerd-subscription`:
- **Preferred**: Bind the panel to `127.0.0.1` (for example `127.0.0.1:2096`)
  and access it over an SSH local tunnel (`ssh -L`) or Cloudflare Access Zero
  Trust.
- **Optional Cloudflare web access**: Bind the panel to origin port `2096`
  behind a Cloudflare Origin Rule (`443 -> 2096`), locked to Cloudflare CIDRs in
  `nftables`.

For TLS certificates, default to a publicly trusted **Let's Encrypt**
wildcard/SAN certificate issued via `acme.sh --dns dns_cf` (scoped
`Zone:DNS:Edit` token, retiring fragile port-80 HTTP-01) so Hysteria2 UDP/QUIC,
Cloudflare `Full (strict)` origins, and subscription HTTPS share one valid
cert. Ensure renewal hooks reload every certificate consumer
(`systemctl reload racknerd-subscription`, `systemctl restart x-ui`, and
`systemctl restart hysteria-server`). When omitting Hysteria2 and all direct
non-CF TLS listeners, a **Cloudflare Origin CA 15-year wildcard** certificate
(`*.<NODE_DOMAIN>` and `<NODE_DOMAIN>`, zone SSL `Full (strict)`) is a clean
zero-renewal alternative. Confirm the actual
incoming address before IP certificate issuance when used only for bootstrap:
outbound detection can report another NAT/routed address.

Record releases, service units, database, port, base path, certificate paths, and
renewal commands. Installer logs can contain passwords/tokens: restrict them and
keep secrets out of general notes. Initial result files may become stale after
URL changes; maintain current access metadata in the task directory.

### Systemd hardening, KVM RAM cleanup, child-`xray` watchdog, log hygiene, and SQLite WAL

On ≤1 GB Ubuntu/Debian KVM VPSes, **stop AND mask** unused desktop/SAN bloat
daemons (`fwupd` and `multipathd`, which waste ~`200–214 MiB` / `~22%` RAM and
trigger `TCPMemoryPressures`/`PruneCalled`/`TCPOFODrop`). **Critical**:
masking `fwupd.service` without `--now` leaves an already-running `fwupd` PID
alive consuming `~180 MiB` RSS — always stop first and verify with `pgrep`:

```bash
systemctl disable --now fwupd.service fwupd.socket fwupd-refresh.timer \
  multipathd.service multipathd.socket 2>/dev/null || true
systemctl mask fwupd.service fwupd-refresh.timer multipathd.service multipathd.socket 2>/dev/null || true
pkill -x fwupd 2>/dev/null || true
pgrep -af 'fwupd|multipathd' || echo "clean: 0 bloat daemons running"
```

Do not edit upstream `x-ui.service` or `10-xui-sandbox.conf` directly (`3x-ui`
`3.10.2+` regenerates `10-xui-sandbox.conf` on install/update). Create a
layered drop-in at `/etc/systemd/system/x-ui.service.d/20-x-ui-local.conf`:

```ini
[Unit]
After=network-online.target
Wants=network-online.target
StartLimitIntervalSec=0

[Service]
LimitNOFILE=1048576
LimitNPROC=65535
Restart=always
RestartSec=3s
OOMScoreAdjust=-500
Environment="GOMEMLIMIT=500MiB"
Environment="GOGC=80"
```

Calibrate `GOMEMLIMIT` carefully: `x-ui` spawns child `xray-linux-amd64`, which
**inherits** `GOMEMLIMIT`, giving two Go runtimes that soft limit alongside
`hysteria-server` (`150MiB`), `racknerd-subscription` (`128M`), kernel socket
buffers, and OS overhead. Use `256MiB` on 512 MB RAM VPSes, `500MiB` on 1 GB
RAM, and `1000MiB` on 2 GB RAM. On ≤1 GB VPSes, also enable **256–512 MB `zram`**
(`zstd`, `vm.swappiness=10`) as a zero-SSD-wear OOM airbag. Reload systemd and
verify `/proc/<PID>/limits` and `/proc/<PID>/oom_score_adj` for `x-ui`, `xray`,
and `hysteria`.

Because a child `xray` crash can leave the parent `x-ui` process running (so
systemd `Restart=always` never triggers), add a lightweight **60-second
watchdog timer** verifying both an active `xray-linux-amd64` child PID (note:
`x-ui` launches it with a relative `bin/xray-linux-amd64` command line, so
match `xray-linux-amd64` rather than an absolute path) and listening proxy
ports (`:443` and configured origin ports), restarting `x-ui` on failure.

- **CRITICAL SIGPIPE bug under `set -euo pipefail`**: **NEVER** write
  `printf '%s\n' "$LISTEN_PORTS" | grep -qx "$p"` in a watchdog or health
  script with `set -euo pipefail`. When `grep -q` matches early, it closes
  stdin immediately, sending `SIGPIPE` (exit `141`) to `printf`; `pipefail`
  treats that match as a **failure** and kills healthy `x-ui`/`xray`! Always
  use a pipe-free here-string:
  ```bash
  if ! grep -qx "$p" <<< "$LISTEN_PORTS"; then
    systemctl restart x-ui
    exit 0
  fi
  ```
- **Silence high-frequency oneshot journald churn**: Add `LogLevelMax=warning`
  in `[Service]` on every 60s–5min oneshot unit (`xray-watchdog.service`,
  `vps-traffic-stats.service`, `ipv6-ndp-keepalive.service`,
  `vps-health.service`) so routine ticks emit ~`0` systemd lines/day instead of
  `~13,000–14,000` lines/day rotating out real incident logs.
- **Rotate `/var/log/x-ui/*.log` and extend `sysstat` history**: Install
  `/etc/logrotate.d/x-ui` so `3xui.log` cannot grow unbounded:
  ```text
  /var/log/x-ui/*.log {
      daily
      rotate 7
      maxsize 10M
      missingok
      notifempty
      compress
      delaycompress
      copytruncate
  }
  ```
  When `sysstat` (`sar`) is installed for NIC/bandwidth diagnostics, set
  `HISTORY=35` in `/etc/sysstat/sysstat` (default `7`) so full-month NIC
  history is retained for billing reconciliation.

For `/etc/x-ui/x-ui.db` (SQLite):
- Enable persistent WAL mode once:
  `sqlite3 /etc/x-ui/x-ui.db "PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL;"`
- Remember that `busy_timeout` is **per-connection** (it does not persist in the
  database file). Pass `-cmd '.timeout 5000'` (or `PRAGMA busy_timeout=5000;`)
  on every CLI backup or inspection session.
- Periodically checkpoint and truncate bloated `x-ui.db-wal` files (which
  otherwise stay permanently pinned at `~4 MB`, 10x the database size) during
  the nightly backup job via `PRAGMA wal_checkpoint(TRUNCATE);`.
- Schedule nightly online backups with integrity verification rather than raw
  `cp` on a live WAL database. On minimal Ubuntu hosts where the `sqlite3` CLI
  package is absent, use Python's standard-library `sqlite3` `.backup()` API:

  ```bash
  # With sqlite3 CLI:
  sqlite3 -cmd '.timeout 5000' /etc/x-ui/x-ui.db ".backup '/var/backups/x-ui/x-ui.db'"
  sqlite3 '/var/backups/x-ui/x-ui.db' "PRAGMA integrity_check;"

  # Zero-dependency fallback with Python stdlib sqlite3:
  python3 -c 'import sqlite3; s=sqlite3.connect("file:/etc/x-ui/x-ui.db?mode=ro",uri=True,timeout=10); d=sqlite3.connect("/var/backups/x-ui/x-ui.db"); s.backup(d); s.close(); assert d.execute("PRAGMA integrity_check;").fetchall()==[("ok",)]; d.close()'
  ```

- Prefer the 3x-ui HTTP API below over direct SQL edits to avoid lock contention
  or table drift.

For a session-authenticated API, GET the login page, retain cookies, read the
CSRF meta token, and POST credentials with matching Origin/Referer. Refresh the
authenticated page/token before mutations. A missing CSRF token can cause 403;
do not disable CSRF or certificate verification to make requests work.

Observed routes, relative to the configured base path:

```text
panel/api/inbounds/list
panel/api/inbounds/add
panel/api/inbounds/update/<INBOUND_ID>
panel/api/server/restartXrayService
```

Confirm these against the installed release. Wire responses may decode
`settings`, `streamSettings`, and `sniffing` as objects while writes expect JSON
strings. Decode conditionally. Verify actual runtime configuration and traffic.

In 3x-ui 3.10.2, settings and Xray management were also registered under
`panel/api`, relative to the configured base path:

| Method | Route | Purpose |
| --- | --- | --- |
| POST | `panel/api/setting/all` | Read panel settings |
| POST | `panel/api/setting/update` | Update panel settings |
| POST | `panel/api/xray/` | Read the Xray template and related metadata |
| POST | `panel/api/xray/update` | Save/apply the Xray template |

For that release, the Xray update takes form field `xraySetting` containing the
template JSON; preserve `outboundTestUrl` when supplied. Its read response's
`obj` may itself be a JSON string. Decode the wrapper before editing the actual
template. Do not submit the entire response wrapper as the template.

On 404, check the installed release's route registration, HTTP method, base path,
and trailing slash. A GET returning the HTML application shell does not prove
that a POST API exists at that path. The relevant upstream sources in 3.10.2 are
`internal/web/controller/{api,setting,xray_setting}.go`; paths can change by release.

Sources:
- https://github.com/MHSanaei/3x-ui
- https://github.com/MHSanaei/3x-ui/blob/master/install.sh
- https://github.com/MHSanaei/3x-ui/blob/v3.10.2/internal/web/controller/api.go
- https://github.com/MHSanaei/3x-ui/blob/v3.10.2/internal/web/controller/xray_setting.go
