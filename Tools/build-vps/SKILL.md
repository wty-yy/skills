---
name: build-vps
description: Bootstrap a user-owned VPS with key-only SSH, nftables, RAM-tiered BBR kernel tuning, hardened 3x-ui, dual-origin Cloudflare proxying (pure-AAAA + v4 fallback) with Port-443 Origin Rules, 3-tier Hysteria2 v2.14 + VLESS Reality + CF VMess/XHTTP hybrid Clash/Mihomo profiles (IPv4-first, Google/Gemini/OpenAI/Claude ForceIPv4, split DNS, sniffer, proxy-only QUIC reject), and hardened dual-stack RackNerd usage subscriptions. Use for this provisioning workflow or its maintenance, not unrelated server administration.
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
hardening (`ClientAliveInterval 30`, `UseDNS no`, `MaxStartups 10:30:60`),
inspect effective settings, and reload SSH. A reused multiplexed session does not
prove that key login works.

Verify NTP sync (`timedatectl` / `chrony`, required by VMess AEAD) and deploy
`nftables` allowing ICMPv6 NDP/PTB, SYN `rt mtu` MSS clamping, rate-limited SSH,
global TCP `:443` for direct Reality, and Cloudflare-CIDR-locked origin ports
(`8443`, `2053`, `2087`, optional `2096`). For an IP replacement, follow the
migration section in the same reference; preserve existing subscription URLs
when the hostname and service continue.

### 3. Install and harden 3x-ui

Use the official installer and current upstream documentation. For Debian/Ubuntu:

```bash
apt update -y && apt install -y curl socat
```

Inspect this official script before executing the exact downloaded snapshot:

`https://raw.githubusercontent.com/MHSanaei/3x-ui/master/install.sh`

Record its digest and resolved release. Prefer SQLite (`journal_mode=WAL`,
per-connection `busy_timeout`, nightly online `.backup` + `integrity_check`),
random credentials and paths, and trusted HTTPS. Move the management panel off
public `:443` to `127.0.0.1` + SSH tunnel / Cloudflare Access Zero Trust (or
origin `:2096` behind a Cloudflare Origin Rule and `nftables` CF CIDR allowlist)
so VPS `:443` stays dedicated to direct Reality.

Apply the upgrade-safe `/etc/systemd/system/x-ui.service.d/20-x-ui-local.conf`
(`LimitNOFILE=1048576`, `Restart=always`, `RestartSec=3s`,
`StartLimitIntervalSec=0`, `OOMScoreAdjust=-500`, RAM-calibrated `GOMEMLIMIT`
accounting for inherited child `xray` + `zram` on ≤1 GB VPSes) and the 60s
child-`xray` watchdog in [references/ssh-and-panel.md](references/ssh-and-panel.md).
Keep installer logs and credentials restricted, and verify autostart, HTTPS, and
authenticated login with normal session/CSRF handling.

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
| Hysteria2 (default tier 1) | Primary high-throughput / high-loss (`5–20%`) UDP/QUIC tier | `v2.14+` dual-stack UDP (`:34443` + `nftables` `udp 443 → :34443` dual-stack + IPv4-only `35000-44999 → :34443` port hopping), RAM-calibrated `quic:` windows, `up: "150 Mbps"` / `down: "500 Mbps"`, explicit `ip-version`, `auth.userpass`, loopback-only `trafficStats` (`127.0.0.1:9999` + random secret) with persistent `vps-traffic-stats.timer` & `vps-traffic-report`, zero-RAM inline `acl.rules` (`direct_v4` Google/Gemini/OpenAI/Claude/AI + per-user `bindIPv6` `mode: 64`), `--disable-update-check`, 16 MB UDP buffers, Let's Encrypt cert; always paired with TCP/CF fallback |
| VLESS + TCP + Reality (default tier 2) | Direct dual-stack TCP fallback tier (VPS `:443`; legacy `:24443` migration only) | Shared `:443`, `xtls-rprx-vision`, `minClientVer: "1.8.0"`, client `support-x25519mlkem768: true`, `packet-encoding: xudp`, verified `<20ms` MLKEM768 `dest` |
| VMess + WS + TLS (default tier 3) | Default Cloudflare-proxied rescue tier (Edge `:443` → origin `:8443`) | AEAD, `alterId: 0`, `alpn: [http/1.1]`, 0-RTT `max-early-data: 2048` (`Sec-WebSocket-Protocol`), server `heartbeatPeriod: 30`, wildcard/dual `Host` |
| VLESS + XHTTP + TLS (tier 3 upgrade) | Cloudflare HTTP/2 upgrade tier (Edge `:443` → origin `:2053`) | `alpn: [h2]`, `packet-encoding: xudp`, server `mode: "auto"`, client `mode: packet-up`, XMUX `max-connections: "2-4"` (no `max-concurrency`), `x-padding-bytes: "100-1000"`, `sc-min-posts-interval-ms: 30`, wildcard/dual `Host` |

Check the actual client core version (Reality with
`support-x25519mlkem768: true`, XHTTP XMUX, and `AND` rules require Mihomo
`v1.19+` / recent Clash Verge Rev, FlClash, or Shadowrocket); documented
protocol support is not an end-to-end test.

If the user requests review first, stop before creating listeners. Otherwise,
continue within the authorized scope using
[references/domain-and-nodes.md](references/domain-and-nodes.md) and
[assets/clash-nodes.yaml.template](assets/clash-nodes.yaml.template):

- **VPS kernel & Xray runtime**: Disable unused KVM bloat (`fwupd`, `multipathd`;
  frees ~200 MiB on 1 GB Ubuntu 24.04 KVM), persist `tcp_bbr` (keep mainline
  BBRv1; avoid BBRv3 on >2% loss links) + `fq`, and deploy RAM-tiered
  `/etc/sysctl.d/99-proxy-tuning.conf` (16 MB UDP buffers, RAM-capped `tcp_rmem`/
  `tcp_wmem` + explicit `net.ipv4.tcp_mem` to prevent `PruneCalled`/`TCPOFODrop`
  starvation, `tcp_slow_start_after_idle=0`, `tcp_mtu_probing=1`,
  `tcp_notsent_lowat=131072`, `tcp_retries2=8`, `ip_nonlocal_bind=1`, RAM-tiered
  `nf_conntrack_max` [`32768` on 512 MB, `65536` on 1–2 GB] + shortened UDP/TCP
  conntrack timeouts, FD limits). Configure Xray `sockopt` (`tcpUserTimeout: 15000`,
  `tcpNoDelay`, keepalives), fast US Anycast `dns.servers` + cache, `policy`
  (`handshake: 4`, `bufferSize: 128–256`), standardized `sniffing`
  (`routeOnly: false`), trimmed access logs, and expanded Google/Gemini/OpenAI/
  Claude/AI `ForceIPv4` overrides ahead of per-user IPv6 egress rules.
- **Tiered Hybrid Clash/Mihomo profile**: Emit `ipv6: true`,
  `tcp-concurrent: true`, `unified-delay: true`, `find-process-mode: off`,
  `geodata-loader: standard`, `keep-alive-idle: 30`, `keep-alive-interval: 15`,
  `geodata-mode: true`, `geo-auto-update: true`, Clash-Verge-safe split `dns:`
  (`ipv6: false` to prevent phantom `fake-ip-range6` AAAA breakage while
  top-level `ipv6: true` keeps IPv6 proxy dialing active, `fake-ip`,
  `fake-ip-ttl: 300`, `arc`, `respect-rules: false`, `prefer-h3: false`,
  `+.local: [rcode://name_error]` FIRST ahead of `private-domain` — never
  `system`, which deadlocks under Linux TUN — `#DIRECT` domestic DoH for all
  Chinese AND `fake-ip-filter` system/NTP/NCSI/ZeroTier/RustDesk/STUN domains,
  `tls://1.1.1.1:853#PROXY` + `tls://8.8.8.8:853#PROXY` DoT for foreign queries,
  domestic DoH `proxy-server-nameserver`, multi-label `fake-ip-filter`), and
  `sniffer:` (keeping `QUIC` sniffing for domestic HTTP/3 while omitting `tun:`,
  `dns.listen:`, and `profile.store-selected`). Keep one visible entry per
  logical node/user in `PROXY`, backed by a default 3-tier **Tiered Hybrid**
  hierarchy (`HY2 → Direct Reality → CF`):
  - Hidden `VPS-HY2-Auto` (`url-test`, `interval: 90`, `timeout: 4500`,
    `tolerance: 80`, `max-failed-times: 2`, `expected-status: 204`, `lazy: true`):
    IPv4 HY2 (`<SERVER_IPV4>:34443`, `ports: "35000-44999"`, `hop-interval: 30`,
    `ip-version: ipv4`, `up: "150 Mbps"`, `down: "500 Mbps"`) + IPv6 HY2
    (`<SERVER_IPV6>:443` → `nftables` redirect, `ip-version: ipv6`, single port
    `443` with no high-port hopping) — list IPv4 first so IPv4-only/no-IPv6-gateway
    clients do not hit a cold-start `fallback(url-test)` drop to CF (unless the
    VPS's IPv4 is GFW-blocked, in which case list IPv6 first).
  - Hidden `VPS-Direct-Auto` (`url-test`, `interval: 90`, `timeout: 4500`,
    `tolerance: 80`, `max-failed-times: 2`, `expected-status: 204`, `lazy: true`):
    IPv4 Direct (`ip-version: ipv4`) + IPv6 Direct (`ip-version: ipv6`) (same
    IPv4-first cold-start rule; dual-stack clients auto-select faster IPv6
    within ~2s).
  - Hidden `*-CF` (`url-test`, `interval: 90`, `timeout: 5000`, `tolerance: 80`,
    `max-failed-times: 2`, `expected-status: 204`, `lazy: true`): primary/backup
    optimized CF edges (or self-owned ISP-measured `opt-v4`/`opt-v6` pools),
    `<NODE_DOMAIN>` pure-`AAAA`, and `v4.<NODE_DOMAIN>` pure-`A` fallback.
  - Logical node group (`fallback`, `interval: 90`, `timeout: 5000`,
    `max-failed-times: 2`, `expected-status: 204`, `lazy: true`):
    `[VPS-HY2-Auto, VPS-Direct-Auto, *-CF]` (omit `VPS-HY2-Auto` only when no
    domain/Let's Encrypt cert is available; keep `4500`/`5000` ms — never shrink
    to `2500` ms — to accommodate `unified-delay`'s two sequential HTTPS probes
    over trans-Pacific links).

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
`subscription_server.py` (off-thread TLS pool, async background SWR usage
refresher, `SIGHUP`/mtime zero-downtime cert reload, HTTP/1.1 keep-alive + gzip,
`Type=notify` watchdog, unprivileged `racknerd-sub`/`tls-cert`, served via CF
Origin Rule `:443 -> :2087`), `mihomo -t`-gated profile publishing, persistent
Hysteria2 + 3x-ui per-user traffic accounting (`scripts/vps_traffic_stats.py`,
`vps-traffic-stats.timer`, and `vps-traffic-report`), and 5-minute health/drift
probes. API credentials must never enter the client profile. When
expiry display is requested, use the optional `expires_at` setting with a
verified source and renewal-update procedure.

Generate a complete profile with a selection group and explicit routing. When
automatic regional split routing is requested, merge
[assets/clash-rules.yaml](assets/clash-rules.yaml) following
[references/automatic-rules.md](references/automatic-rules.md) (including
`.mrs` binary rule-sets, top `#DIRECT` domestic DNS IP, NTP & ZeroTier port
bypasses, `googleapis.cn` `PROXY` override ahead of `domestic-domain` for Google
Play on China-ROM devices, and proxy-only UDP/443 QUIC rejection). A final
`MATCH` rule alone is not regional split routing.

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
- RAM-tiered `/etc/sysctl.d/99-proxy-tuning.conf`, `/etc/modules-load.d/bbr.conf`,
  and active `BBR + fq` (not `pfifo_fast`) are persisted and verified; IPv6
  cloud-init lock, `ip_nonlocal_bind=1`, and NDP keepalive timer are in place.
- `x-ui.service.d/20-x-ui-local.conf` (`LimitNOFILE=1048576`, calibrated `GOMEMLIMIT`,
  `OOMScoreAdjust=-500`), 60s child-`xray` watchdog, `hysteria-server` +
  `hysteria-port-redirect` (`table inet hy2_redirect` dual-stack `:443` +
  IPv4-only `35000-44999` → `:34443`), loopback-only HY2 `trafficStats`
  (`127.0.0.1:9999`, 401 unauthenticated, unreachable externally) +
  `vps-traffic-stats.timer` + `hysteria-server` pre-stop flush drop-in
  (restart persistence and `vps-traffic-report` verified), SQLite WAL + online
  backup, and hardened
  `racknerd-subscription.service` (`Type=notify`, dual-stack, `racknerd-sub`)
  run and autostart. DNS-01 (or Origin CA when HY2 is omitted) reload hooks
  cover every certificate consumer (`systemctl reload racknerd-subscription`,
  `x-ui`, and `hysteria-server`).
- The downloaded profile passes `mihomo -t` with `ipv6: true`,
  `tcp-concurrent: true`, `unified-delay: true`, split `dns:`, `sniffer:`, and
  3-tier Hybrid failover (`HY2 → Direct Reality → CF`). Select and test each
  retained tier in an isolated local core, confirming outbound IPv4, per-user
  IPv6, and Google/Gemini/OpenAI/Claude `ForceIPv4` exits. Verify Hysteria2
  (`:34443`, `:443` redirect, IPv4 `35000-44999` hopping, `tx=62500000`,
  `hysteria acl test`), Reality (`:443`, `xtls-rprx-vision`,
  `minClientVer: "1.8.0"`, `support-x25519mlkem768: true`, `xudp`), CF Origin
  Rules `:443 -> 8443/2053/2087`, WS 0-RTT Early Data, XHTTP `mode: "auto"` +
  XMUX, pure-`AAAA` `<NODE_DOMAIN>` IPv6 origin logs, and `v4.<NODE_DOMAIN>`
  IPv4-origin fallback. Isolate diagnostic DNS (using domestic encrypted DoH for
  `proxy-server-nameserver`) when the system resolver returns another core's
  Fake-IP addresses; do not change the user's active proxy/TUN settings to test.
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
