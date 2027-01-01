---
name: build-vps
description: Bootstrap a user-owned VPS with key-only SSH, nftables, RAM-tiered BBR+fq kernel tuning, hardened 3x-ui, dual-origin Cloudflare proxying (pure-AAAA + v4 fallback) with Port-443 Origin Rules, lean flat-fallback Hysteria2 v2.14 (QUIC BBR) + VLESS Reality + CF VMess/XHTTP Clash/Mihomo profiles (Google/Gemini/OpenAI/Claude ForceIPv4, split DNS, sniffer, proxy-only QUIC reject, bulk-CDN direct bypass), and hardened dual-stack per-user RackNerd usage subscriptions with proactive webhook alerting. Use for this provisioning workflow or its maintenance, not unrelated server administration.
---

# Build VPS

Follow the requested stages and reuse facts already established in the session.
This workflow does not itself authorize changes to another server or account.

## Inputs and artifacts

Collect only missing inputs: provider, server address, SSH port and user,
bootstrap authentication, key name and host alias, working directory, owned
domain availability, and intended Clash Verge/Mihomo version.

- Keep operational scripts, notes, subscription profiles, API credentials, and
  access information in the current task directory or the user's output directory.
  Restrict secret files to mode `600` and exclude them from version control.
- Use `~/.ssh` for SSH identity files, known hosts, and SSH configuration only.
- Keep this skill free of deployment-specific addresses, domains, credentials,
  UUIDs, and subscription tokens. Use placeholders such as `<SERVER_IPV4>`,
  `<SERVER_IPV6>`, `<NODE_DOMAIN>`, `v4.<NODE_DOMAIN>`, `<SSH_ALIAS>`,
  `<WS_PATH>`, `<XHTTP_PATH>`, and `<SUBSCRIPTION_TOKEN>` in reusable
  instructions.
- Record actual actions, backups, versions, effective settings, and verification
  outside the skill. Distinguish completed work from instructions only.
- Preserve existing identities, services, and clients. Do not regenerate working
  credentials, change ports, or reinstall software without a task-specific reason.

## Six-stage workflow

### 1. Request and harden IPv6 when applicable

Confirm whether the provider is RackNerd unless already known. If IPv6 is already
allocated, inspect that VPS's Network tab and guest configuration; skip the
allocation request. Otherwise, give RackNerd users the path
`Customer area -> Submit Ticket -> Support -> matching VPS`.

**Subject:** Request for IPv6 Address Allocation

```text
Hello RackNerd Support,

Please allocate IPv6 addresses to my VPS with IPv4 address <SERVER_IPV4>.
I would like the maximum number of IPv6 addresses available for this VPS
under your allocation policy.

Thank you!
```

Let the user submit unless they explicitly request submission on their behalf.
A ticket request is not an assigned or configured address. Record the provider's
reply and network parameters before applying network changes. Other providers
require their own process. For assigned addresses, follow
[references/ipv6.md](references/ipv6.md) for Netplan setup, cloud-init overwrite
lock, `accept-ra` verification, `net.ipv6.ip_nonlocal_bind=1`, neighbor cache +
NDP keepalive timer, and ICMPv6/MSS clamping; allocation alone does not prove
IPv6 connectivity.

### 2. Establish key-only SSH, NTP, and `nftables`

Read [references/ssh-and-panel.md](references/ssh-and-panel.md). Generate the
requested local Ed25519 identity, deploy only its public key, and configure the
host alias. Test a fresh key-only connection before disabling passwords. Preserve
a recovery connection, back up the configuration, add SSH keepalive/anti-scan
hardening (`ClientAliveInterval 30`, `UseDNS no`, `X11Forwarding no`,
`MaxStartups 10:30:60`), remove lingering insecure drop-ins
(`/etc/ssh/sshd_config.d/50-cloud-init.conf`, `99-ctrl.conf`), inspect effective
settings, and reload SSH. A reused multiplexed session does not prove that key
login works.

Verify NTP sync (`timedatectl` / `chrony`, required by VMess AEAD) and deploy
`nftables` (non-flushing `/etc/nftables.conf` with `/etc/nftables.d/*.nft`
includes and `nftables.service` enabled) allowing ICMPv6 NDP/PTB, SYN `rt mtu`
MSS clamping, dual-stack v4+v6 rate-limited SSH (`6/minute burst 6`), global
TCP `:443` for direct Reality + UDP `{443, 34443, 35000-44999}` for HY2, and
Cloudflare-CIDR-locked origin ports (`8443`, `2053`, `2087`, optional `2096`).
For an IP replacement, follow the migration section in the same reference;
preserve existing subscription URLs when the hostname and service continue.

### 3. Install and harden 3x-ui

Use the official installer and current upstream documentation. For Debian/Ubuntu:

```bash
apt update -y && apt install -y curl socat
```

Inspect this official script before executing the exact downloaded snapshot:

`https://raw.githubusercontent.com/MHSanaei/3x-ui/master/install.sh`

Record its digest and resolved release. Prefer SQLite (`journal_mode=WAL`,
per-connection `busy_timeout`, nightly `PRAGMA wal_checkpoint(TRUNCATE)` +
online `.backup` + `integrity_check`), random credentials and paths, and
trusted HTTPS. Move the management panel off public `:443` to `127.0.0.1` + SSH
tunnel / Cloudflare Access Zero Trust (or origin `:2096` behind a Cloudflare
Origin Rule and `nftables` CF CIDR allowlist) and **disable 3x-ui's built-in
subscription server (`subEnable=false`)** so VPS `:443` stays dedicated to
direct Reality and `:2096` is not publicly exposed.

Apply the upgrade-safe `/etc/systemd/system/x-ui.service.d/20-x-ui-local.conf`
(`LimitNOFILE=1048576`, `Restart=always`, `RestartSec=3s`,
`StartLimitIntervalSec=0`, `OOMScoreAdjust=-500`, RAM-calibrated `GOMEMLIMIT`
accounting for inherited child `xray` + `zram` on ≤1 GB VPSes), the SIGPIPE-safe
60s child-`xray` watchdog (`grep -qx "$p" <<< "$LISTEN_PORTS"`, never
`printf | grep -q` under `set -euo pipefail`, with `LogLevelMax=warning`),
`/etc/logrotate.d/x-ui`, and `sysstat` `HISTORY=35` in
[references/ssh-and-panel.md](references/ssh-and-panel.md). Keep installer logs
and credentials restricted, and verify autostart, HTTPS, and authenticated login
with normal session/CSRF handling.

### 4. Bind an optional Cloudflare domain (dual-origin + Port-443 Origin Rules)

Ask whether the user owns a domain unless already established. If not, skip
Cloudflare and leave domain-dependent tiers pending (direct VLESS Reality on
`:443` can still be deployed if requested and the client core supports it).

Have the user onboard an owned domain if necessary and inspect existing DNS
records before changing them. When the VPS has verified public IPv6 and all
listeners bind dual-stack (`*:port` / `::` with `IPV6_V6ONLY=0`):

- Configure `<NODE_DOMAIN>` as a proxied **pure `AAAA`** origin record, and add
  a separate proxied **pure `A`** record on `v4.<NODE_DOMAIN>` as an anti-SPOF
  IPv4-origin fallback (never mix `A` and `AAAA` on `<NODE_DOMAIN>`).
- Use **Cloudflare Free Origin Rules** so every Cloudflare client tier and
  subscription endpoint dials **Edge `:443`**: `/<WS_PATH>` → `:8443`,
  `/<XHTTP_PATH>` → `:2053`, `/sub/` → `:2087`, and optional panel → `:2096`.
- Default to a publicly trusted **Let's Encrypt** wildcard/SAN certificate via
  **`acme.sh --dns dns_cf`** (`Zone:DNS:Edit` token, retiring fragile port-80
  HTTP-01) staged into `/etc/tls-certs/racknerd-sub/` (`root:tls-cert`) with a
  unified reload hook covering `racknerd-subscription` (`SIGHUP`), `x-ui`, and
  `hysteria-server` — this serves direct Hysteria2 UDP/QUIC, Cloudflare `Full
  (strict)` origins, and subscription HTTPS from one cert. Use a **Cloudflare
  Origin CA 15-year wildcard** (`*.<NODE_DOMAIN>` + `<NODE_DOMAIN>`) only when
  omitting Hysteria2 and all direct non-CF TLS listeners.
- Apply the Cloudflare Free Zone baseline (disable Bot Fight Mode, BIC, Rocket
  Loader; enable WebSockets, HTTP/2, HTTP/2-to-Origin, TLS 1.3, plus HTTP/3 and
  gRPC on `:443`).

Read [references/domain-and-nodes.md](references/domain-and-nodes.md). Validate
public DNS, Cloudflare responses, Origin Rules, and origin certificate matching.
A saved orange-cloud DNS record alone does not prove connectivity.

### 5. Review the node plan

| Option | Intended use | Essential parameters |
| --- | --- | --- |
| Hysteria2 (default tier 1) | Primary high-throughput / QUIC BBR tier | `v2.14+` dual-stack UDP (`:34443` + `nftables` `udp 443 → :34443` dual-stack + IPv4-only `35000-44999 → :34443` hopping, `hop-interval: 120`), `ignoreClientBandwidth: true` (QUIC BBR default; or strict capped `bandwidth:`), `maxIdleTimeout: 120s`, nested `masquerade: {type: string, string: {statusCode: 404, ...}}`, `fastOpen: false`, `GOMEMLIMIT=150MiB` + `OOMScoreAdjust=-300` + `Restart=always`, `auth.userpass`, loopback-only `trafficStats` (`127.0.0.1:9999` + random secret) with `vps-traffic-stats.timer` & `vps-traffic-report`, zero-RAM inline `acl.rules` (rejecting RFC1918 + `0.0.0.0/8` + `::/128` + VPS self public IPs; `direct_v4` Google/Gemini/OpenAI/Claude/AI + per-user `bindIPv6` `mode: 64`), `--disable-update-check`, 16 MB UDP buffers, `tc fq limit 20000 flow_limit 2000`, Let's Encrypt cert |
| VLESS + TCP + Reality (default tier 2) | Direct dual-stack TCP fallback tier (VPS `:443`; legacy `:24443` migration only) | Shared `:443`, `xtls-rprx-vision`, `minClientVer: "1.8.0"`, client `support-x25519mlkem768: true`, `packet-encoding: xudp`, verified `<20ms` third-party MLKEM768 `dest` (never `127.0.0.1` or own domain) |
| VMess + WS + TLS (default tier 3) | Default Cloudflare-proxied rescue tier (Edge `:443` → origin `:8443`) | AEAD (`disableInsecureEncryption: true`, `minVersion: "1.2"`), `alterId: 0`, `alpn: [http/1.1]`, 0-RTT `max-early-data: 2048` (`Sec-WebSocket-Protocol`), server `heartbeatPeriod: 30`, wildcard/dual `Host` |
| VLESS + XHTTP + TLS (manual tier 3 upgrade) | Optional manual-select Cloudflare H2 tier (Edge `:443` → origin `:2053`) | `alpn: [h2]` (server `["h2", "http/1.1"]`), `packet-encoding: xudp`, server `mode: "auto"`, client `mode: packet-up`, XMUX `max-connections: "1-2"`, `h-max-reusable-secs: "120-300"`, `x-padding-bytes: "50-200"` (server `"100-1000"`), `sc-min-posts-interval-ms: 30`, manual `VPS-XHTTP` `select` only |

Check the actual client core version (Reality with
`support-x25519mlkem768: true`, XHTTP XMUX, and `AND` rules require Mihomo
`v1.19+` / recent Clash Verge Rev, FlClash, or Shadowrocket); documented
protocol support is not an end-to-end test.

If the user requests review first, stop before creating listeners. Otherwise,
continue within the authorized scope using
[references/domain-and-nodes.md](references/domain-and-nodes.md) and
[assets/clash-nodes.yaml.template](assets/clash-nodes.yaml.template):

- **VPS kernel & Xray runtime**: Stop **and** mask unused KVM bloat (`fwupd`,
  `fwupd-refresh.timer`, `multipathd`; verify zero PIDs remain — frees ~200 MiB
  on 1 GB Ubuntu 24.04 KVM), persist `tcp_bbr` and `nf_conntrack` in
  `/etc/modules-load.d/` (keep mainline BBRv1; preloading `nf_conntrack`
  ensures `systemd-sysctl` applies `nf_conntrack_max` on reboot) +
  `tc qdisc replace dev <IFACE> root fq limit 20000 flow_limit 2000` via a
  systemd oneshot unit (`vps-fq-tuning.service` — never bare `root fq`, whose
  `flow_limit 100p` drops single-socket HY2 bursts!), and deploy RAM-tiered
  `/etc/sysctl.d/99-proxy-tuning.conf` (remove duplicate `99-bbr.conf`, 16 MB
  UDP buffers, RAM-capped `tcp_rmem`/`tcp_wmem` + explicit `net.ipv4.tcp_mem`,
  `tcp_fastopen=0`, `tcp_slow_start_after_idle=0`, `tcp_mtu_probing=1`,
  `tcp_notsent_lowat=131072`, `tcp_retries2=8`, `ip_nonlocal_bind=1`,
  RAM-tiered `nf_conntrack_max` + `nf_conntrack_udp_timeout_stream=120`, FD
  limits). Configure Xray `sockopt` (`tcpUserTimeout: 15000`, `tcpNoDelay`,
  keepalives), fast US Anycast `dns.servers` + cache, `policy` (`handshake: 4`,
  `connIdle: 240`, `bufferSize: 128–256`), standardized `sniffing`, SSRF
  blocking (`geoip:private` + `0.0.0.0/8` + `::/128` + VPS self public IPs),
  trimmed access logs, and Google/Gemini/OpenAI/Claude/AI `ForceIPv4` overrides
  ahead of per-user IPv6 egress rules.
- **Lean flat Clash/Mihomo profile**: Emit `ipv6: true`,
  `tcp-concurrent: true`, `unified-delay: false`, `find-process-mode: 'off'`
  (quoted for PyYAML safety), `geodata-loader: standard`, `keep-alive-idle: 30`,
  `keep-alive-interval: 15`, `geodata-mode: false`, `geo-auto-update: false`
  (eliminating 27.5 MiB/wk/device unused GeoIP/GeoSite downloads),
  Clash-Verge-safe split `dns:` (`ipv6: false` — plus Clash Verge Rev 2.6.0
  `Script.js` enforcement in [automatic-rules.md](references/automatic-rules.md),
  `fake-ip`, `fake-ip-ttl: 300`, `arc`, `respect-rules: false`,
  `prefer-h3: false`, `+.local: [rcode://name_error]` FIRST, `#DIRECT` domestic
  DoH for Chinese + `fake-ip-filter` NTP/NCSI/ZeroTier/RustDesk/EasyTier/STUN
  domains, `tls://1.1.1.1:853#PROXY` + `tls://8.8.8.8:853#PROXY` DoT for
  foreign queries), and `sniffer:` (omitting `tun:`, `dns.listen:`, and
  `profile.store-selected`).
  - **Flat `fallback` (`VPS-Auto`, NO nested `url-test`!)**: `lazy: true`,
    `interval: 900`, `timeout: 4500`, `max-failed-times: 2`,
    `url: http://cp.cloudflare.com/generate_204`, `expected-status: 204` over
    lean leaf proxies `[VPS-HY2-IPv4, VPS-HY2-IPv6, VPS-Direct-IPv4,
    VPS-Direct-IPv6, VPS-CF-WS-opt, VPS-CF-WS-origin, VPS-CF-WS-origin-v4]`
    (list IPv4 first unless the VPS IPv4 is GFW-blocked, in which case remove
    dead IPv4 leaves; remove unstable `cf.090227.xyz`).
  - **Manual `select` (`VPS-XHTTP`)**: `[VPS-CF-XHTTP-opt, VPS-CF-XHTTP-origin,
    VPS-CF-XHTTP-origin-v4]` kept outside auto-probing with reduced XMUX reuse
    (`h-max-reusable-secs: "120-300"`, `max-connections: "1-2"`,
    `x-padding-bytes: "50-200"`).
  - **Top-level `PROXY` (`select`)**: `[VPS-Auto, VPS-XHTTP, DIRECT]`.

For multiple dedicated IPv6 exits, configure every allocated address using
[references/ipv6.md](references/ipv6.md), share one `:443` Reality inbound with
per-user UUIDs/emails, and follow the per-user IPv6 routing, IPv4 fallback, and
Google/AI `ForceIPv4` override plan in
[references/domain-and-nodes.md](references/domain-and-nodes.md).

### 6. Deploy nodes, hardened dual-stack subscription, and split routing

Back up `/etc/x-ui/x-ui.db` via SQLite's online `.backup` API + `integrity_check`
before changes. Inspect existing inbounds and ports, use supported panel APIs,
preserve unrelated listeners, reuse matching managed inbounds, and inspect the
generated Xray runtime configuration after applying changes.

Read [references/subscription-and-usage.md](references/subscription-and-usage.md)
for API credentials, the hardened dual-stack (`::` with `IPV6_V6ONLY=0`)
`subscription_server.py` (per-user isolated `profiles` + legacy `token`,
optional `sni_certificates`, `Profile-Update-Interval: 24`, UTC month-rollover
guard, deduplicated proactive webhook alerting via `alerts_state.json`,
off-thread TLS pool, async background SWR usage refresher, `SIGHUP`/mtime
zero-downtime cert/route reload, HTTP/1.1 keep-alive + gzip, `Type=notify`
watchdog, unprivileged `racknerd-sub`/`tls-cert`, served via CF Origin Rule
`:443 -> :2087`), `mihomo -t`-gated profile publishing, persistent Hysteria2 +
3x-ui + `/proc/net/dev` NIC traffic accounting (`scripts/vps_traffic_stats.py`,
`vps-traffic-stats.timer`, and `vps-traffic-report`), complete backups
(`state.json`, `/etc/hysteria`, `/etc/nftables*`, `wal_checkpoint(TRUNCATE)`),
and SIGPIPE-safe 5-minute health/drift probes (`LogLevelMax=warning`). API
credentials must never enter the client profile. When expiry display is
requested, use the optional `expires_at` setting with a verified source and
renewal-update procedure.

Generate a complete profile with a selection group and explicit routing. When
automatic regional split routing is requested, merge
[assets/clash-rules.yaml](assets/clash-rules.yaml) following
[references/automatic-rules.md](references/automatic-rules.md) (including
`.mrs` binary rule-sets, top `#DIRECT` domestic DNS IP, own `<NODE_DOMAIN>`,
NTP, ZeroTier/RustDesk/EasyTier bypasses, `googleapis.cn` `PROXY` override
ahead of `domestic-domain`, mainland-reachable bulk CDN/mirror `DIRECT` rules
for `hf-mirror.com`/Steam/Apple/iCloud/OneDrive ahead of `foreign-domain`, and
proxy-only UDP/443 QUIC rejection). A final `MATCH` rule alone is not regional
split routing.

Apply the selected routing policy to both the generation workflow and the actual
server-served profile. Updating only this skill's templates does not update an
existing subscription. Fetch the public subscription URL after deployment and
assert that its `dns`, `sniffer`, `rule-providers`, and ordered `rules` match
the intended policy.

Derive names from the actual server address:

```text
Content-Disposition: attachment; filename=racknerd_<SERVER_IPV4>.yaml
Profile-Title: racknerd_<SERVER_IPV4>
```

Use an unquoted ASCII filename. Quotes or backslashes must not become part of
the downloaded filename or imported profile name.

## Completion evidence

- Fresh SSH key login succeeds, password login is rejected, NTP clock sync is
  active, and `nftables` enforces ICMPv6 NDP/PTB, SYN `rt mtu` MSS clamping,
  global `:443` Reality, and Cloudflare-CIDR-locked origin ports.
- RAM-tiered `/etc/sysctl.d/99-proxy-tuning.conf` (`tcp_fastopen=0`,
  `nf_conntrack_max`, `nf_conntrack_udp_timeout_stream=120`),
  `/etc/modules-load.d/bbr.conf` (`tcp_bbr` + `nf_conntrack`), and
  active `BBR + fq limit 20000 flow_limit 2000` (persisted via
  `vps-fq-tuning.service`, `flows_plimit 0`) are verified; `fwupd` and
  `multipathd` are stopped and masked; IPv6 cloud-init lock,
  `ip_nonlocal_bind=1`, and `LogLevelMax=warning` NDP keepalive timer are in
  place.
- `x-ui.service.d/20-x-ui-local.conf` (`LimitNOFILE=1048576`, calibrated
  `GOMEMLIMIT`, `OOMScoreAdjust=-500`), `subEnable=false`, SIGPIPE-safe 60s
  child-`xray` watchdog (`grep -qx ... <<< ...`, `LogLevelMax=warning`),
  `/etc/logrotate.d/x-ui`, `sysstat` `HISTORY=35`, hardened `hysteria-server`
  (`ignoreClientBandwidth: true`, `maxIdleTimeout: 120s`, nested
  `masquerade: type: string`, `fastOpen: false`, `GOMEMLIMIT=150MiB`,
  `OOMScoreAdjust=-300`, `Restart=always`, `table inet hy2_redirect` dual-stack
  `:443` + IPv4-only `35000-44999` → `:34443`), loopback-only HY2 `trafficStats`
  (`127.0.0.1:9999`, 401 unauthenticated, unreachable externally) +
  `vps-traffic-stats.timer` (`LogLevelMax=warning`) + `hysteria-server`
  pre-stop flush drop-in (restart persistence, HY2 TX/RX, and `NIC / 2x Proxy`
  verified in `vps-traffic-report`), SQLite WAL + `wal_checkpoint(TRUNCATE)` +
  complete online backup (`x-ui.db`, `state.json`, `/etc/hysteria`,
  `/etc/nftables*`), and hardened `racknerd-subscription.service`
  (`Type=notify`, dual-stack, `racknerd-sub`, `Profile-Update-Interval: 24`,
  per-user `profiles` on multi-user VPSes, proactive alerting) run and
  autostart. DNS-01 (or Origin CA when HY2 is omitted) reload hooks cover every
  certificate consumer (`systemctl reload racknerd-subscription`,
  `systemd-run --on-active=1s systemctl restart x-ui`, and `hysteria-server`).
- The downloaded profile passes `mihomo -t` with `ipv6: true`,
  `tcp-concurrent: true`, `unified-delay: false`, `find-process-mode: 'off'`,
  `geodata-mode: false`, `geo-auto-update: false`, split `dns:`, `sniffer:`,
  and lean flat `VPS-Auto` failover (`interval: 900`, `lazy: true`,
  `http://cp.cloudflare.com/generate_204`) + manual `VPS-XHTTP`. Select and
  test each retained tier in an isolated local core, confirming outbound IPv4,
  per-user IPv6, and Google/Gemini/OpenAI/Claude `ForceIPv4` exits (verifying
  `https://www.google.com/generate_204` returns `204` while AAAA-only
  `https://ipv6.google.com/generate_204` is blocked/`000`). Verify
  Hysteria2 (`:34443`, `:443` redirect, IPv4 `35000-44999` hopping, BBR /
  `NIC / 2x Proxy`, `hysteria acl test` incl. `0.0.0.0`, `[::]`, and self-IP
  reject), Reality (`:443`, third-party `dest`, `xtls-rprx-vision`,
  `minClientVer: "1.8.0"`, `support-x25519mlkem768: true`, `xudp`), CF Origin
  Rules `:443 -> 8443/2053/2087`, WS 0-RTT Early Data, XHTTP `mode: "auto"` +
  compact XMUX, pure-`AAAA` `<NODE_DOMAIN>` IPv6 origin logs, and
  `v4.<NODE_DOMAIN>` IPv4-origin fallback. Isolate diagnostic DNS (using
  domestic encrypted DoH for `proxy-server-nameserver`) when the system
  resolver returns another core's Fake-IP addresses; do not change the user's
  active proxy/TUN settings to test.
- Verify GET/HEAD (with gzip + keep-alive), filename/title, usage headers,
  wrong-token 404 rejection, and absence of provider credentials from
  subscription responses.
- If rule providers are enabled, verify `.mrs` downloads/mirrors, proxy-only
  UDP/443 QUIC rejection, domestic/foreign DNS split, and representative routing
  decisions after provider readiness.
- Stop task-only diagnostic processes. Report final URLs, paths, usage semantics,
  and untested scope. Do not claim speed or UDP validation from a TCP-only check.

After changing the bundled subscription service or skill resources, run its unit
tests and the skill-creator package validator.
