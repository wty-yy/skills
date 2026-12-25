# Domain proxying and nodes

## Cloudflare and unified port `443` architecture

Obtain the user's full hostname. Query public DNS if the local resolver returns
synthetic proxy addresses. Check Cloudflare response headers as well as DNS.

Cloudflare proxies HTTPS traffic on `443`, `2053`, `2083`, `2087`, `2096`, and
`8443` (verify the current official list), while **HTTP/3 (QUIC)** and **gRPC**
are supported at Cloudflare's edge **exclusively on port `443`**. Placing proxy
transports on non-443 client ports also fails on strict campus/corporate
firewalls and excludes port-443-only optimized edge pools.

Use the **unified port `443` layout** so every client tier dials `:443` without
adding an extra reverse-proxy daemon on small (`512 MB`–`1 GB`) VPSes:

- **VPS `:443` (dual-stack TCP `*:443`)**: Dedicated to direct
  `VLESS + TCP + Reality + xtls-rprx-vision` (migrating off legacy `:24443`,
  preserving zero-copy Vision splicing; direct scanners hitting `<SERVER_IPV4>:443`
  see the verified Reality `dest` target rather than the management panel).
- **Cloudflare Edge `:443` → VPS origin ports via Cloudflare Free Origin Rules**:
  Cloudflare's Free plan includes up to **10 Origin Rules** supporting
  **Destination Port override**. Clients connect to Cloudflare edge on `:443`
  for every proxied service, and Cloudflare rewrites the origin destination port
  by path:

| Service | Client dial port | VPS origin port | Proxied by Cloudflare | Origin routing / exposure |
| --- | --- | --- | --- | --- |
| VLESS Reality Direct (shared) | `443` | `443` | No (direct dual-stack TCP) | Public dual-stack TCP (legacy `:24443` migration only) |
| VMess WS (or HTTPUpgrade) | `443` (CF edge) | `8443` | Yes (HTTPS) | CF Origin Rule `/<WS_PATH>` → `:8443`; `nftables` CF CIDRs only |
| VLESS XHTTP (optional) | `443` (CF edge) | `2053` | Yes (HTTPS) | CF Origin Rule `/<XHTTP_PATH>` → `:2053`; `nftables` CF CIDRs only |
| Subscription (`subscription_server.py`) | `443` (CF edge) | `2087` | Yes (HTTPS) | CF Origin Rule `/sub/` → `:2087` (dual-stack `::`); `nftables` CF CIDRs only |
| 3x-ui Management Panel | SSH tunnel / CF Access | `127.0.0.1` (or `2096`) | Optional | Moved **off** public `:443`; use SSH tunnel, Cloudflare Access, or Origin Rule `/<PANEL_PATH>` → `:2096` |

Lock origin-only ports (`8443`, `2053`, `2087`, and optional `2096`) in
`nftables` strictly to Cloudflare's published IPv4/IPv6 CIDR sets (see
[ssh-and-panel.md](ssh-and-panel.md)) so internet scanners cannot probe origin
TLS certificates directly.

**Optional Nginx `stream` (`ssl_preread`) alternative (`≥1–2 GB` RAM only):**
If a deployment explicitly requires single-binary TLS termination plus a local
decoy website on `:443`, terminate `stream` SNI routing on `*:443` (`<REALITY_SNI>`
→ local Reality with `proxy_protocol`; `<NODE_DOMAIN>` and `v4.<NODE_DOMAIN>` →
local Nginx HTTPS → Unix Domain Sockets for Xray/subscription/panel). Ensure
Nginx disables buffering (`proxy_buffering off; proxy_request_buffering off;`),
sets `proxy_read_timeout 3600s`, and forwards
`proxy_set_header Sec-WebSocket-Protocol $http_sec_websocket_protocol;`.

### Dual-origin anti-SPOF (`<NODE_DOMAIN>` pure `AAAA` + `v4.<NODE_DOMAIN>` pure `A`)

When the VPS has verified public IPv6 and all Cloudflare-proxied listeners bind
dual-stack (`*:<port>` / `::` with `IPV6_V6ONLY=0`), configure two separate
proxied DNS hostnames:

1. **`<NODE_DOMAIN>` — proxied pure `AAAA` only** (delete any `A` record on
   `<NODE_DOMAIN>`): Shifts Cloudflare edge → VPS origin exclusively onto IPv6,
   which often avoids congested trans-Pacific IPv4 peering and origin-side IPv4
   DDoS scrubbing bursts that trigger Cloudflare `520` / origin TLS `i/o timeout`
   errors. Clients without local IPv6 still dial Cloudflare IPv4 Anycast edges
   via `ip-version: ipv4`.
2. **`v4.<NODE_DOMAIN>` — proxied pure `A` only**: Eliminates the pure-`AAAA`
   correlated single point of failure where a VPS IPv6 flap or provider NDP
   drop would simultaneously knock out Tier 1 (`IPv6-Direct`) and all CF tiers.
   Exposed as the `-origin-v4` backup member in the hidden CF `url-test` group.

**Never mix `A` and `AAAA` records on `<NODE_DOMAIN>` itself:** Cloudflare Free
does not offer active health-checked origin failover (Load Balancing is paid)
and unpredictably round-robins IPv4/IPv6 origin dials. Splitting `<NODE_DOMAIN>`
(pure `AAAA`) and `v4.<NODE_DOMAIN>` (pure `A`) lets Mihomo fail over
deterministically at zero cost.

Prerequisites and verification:
- Confirm external IPv6 reachability to every proxied origin port (`8443`,
  `2053`, `2087`, etc.) before removing the `A` record on `<NODE_DOMAIN>`.
- Configure Xray WS and XHTTP inbounds to leave `host` empty/wildcard (or
  explicitly accept both `<NODE_DOMAIN>` and `v4.<NODE_DOMAIN>`); hardcoding
  only `<NODE_DOMAIN>` causes `v4.<NODE_DOMAIN>` fallback requests to fail.
  Wildcard `host` acceptance is safe once `nftables` restricts origin ports
  strictly to Cloudflare CIDRs.
- Ensure `subscription_server.py` binds dual-stack (`::` with `IPV6_V6ONLY=0`)
  so `/sub/` works seamlessly over both `<NODE_DOMAIN>` and `v4.<NODE_DOMAIN>`.
- Verify in VPS Xray logs or `ss -tn` that `<NODE_DOMAIN>` origin connections
  arrive from Cloudflare IPv6 ranges (`[2400:cb00:...]`), and confirm
  `v4.<NODE_DOMAIN>` reaches the same listeners over IPv4.

### Origin TLS certificates and Cloudflare Free Zone baseline

Keep Cloudflare SSL/TLS mode at **`Full (strict)`** so origin identity is
validated end-to-end. Retire fragile port-80 HTTP-01 (`acme.sh --standalone`
breaks silently under Cloudflare `Always Use HTTPS` redirects, IPv6 `:80`
filtering, or occupied ports) in favor of two clean options:

1. **Default (full 3-tier stack including direct Hysteria2 UDP/QUIC): Let's
   Encrypt wildcard/SAN via `acme.sh --dns dns_cf`** using a scoped Cloudflare
   `Zone:DNS:Edit` API token. Requires no port `80`, covers `<NODE_DOMAIN>` +
   `v4.<NODE_DOMAIN>` (or `*.<NODE_DOMAIN>`), works natively with Cloudflare
   `Full (strict)` **and** direct Hysteria2 clients, and must run a unified
   reload hook covering every consumer (`systemctl reload racknerd-subscription`,
   `x-ui` restart, and `hysteria-server` restart).
2. **Alternative (CF-proxied TLS + Reality-only deployments omitting Hysteria2):
   Cloudflare Origin CA 15-year wildcard certificate** covering
   `*.<NODE_DOMAIN>` and `<NODE_DOMAIN>` (`SSL/TLS -> Origin Server -> Create
   Certificate`). Eliminates 60-day ACME renewal risk and public CT logs, but is
   trusted **only** by Cloudflare (direct Hysteria2 / non-CF HTTPS clients fail
   certificate verification).

**Mandatory Cloudflare Free Zone settings checklist:**
- **Disable (prevent silent `403` / buffering / handshake breaks):**
  - **Bot Fight Mode** (`Security -> Settings -> Bot traffic`): On Free plans
    it runs outside WAF rules and cannot be skipped; it actively breaks
    WebSocket/XHTTP/subscription handshakes.
  - **Browser Integrity Check (BIC)**, **Rocket Loader**, **Auto Minify**, and
    **Scrape Shield** on proxy hostnames.
- **Enable:**
  - **SSL/TLS `Full (strict)`**, **TLS 1.3**, **WebSockets**, **HTTP/2**, and
    **HTTP/2 to Origin** (verify origin TLS advertises `alpn: ["h2", "http/1.1"]`
    for XHTTP/Nginx; disable HTTP/2 to Origin only if an origin listener throws
    `520` under H2 multiplexing).
  - **HTTP/3 (with QUIC)** and **gRPC** (active on Cloudflare Edge `:443`).
- **Nuanced Free-tier behaviors:**
  - **TLS 1.3 `0-RTT`**: Edge-only for idempotent `GET`s; Mihomo uTLS does not
    rely on it for proxy streams — do not expect RTT savings here (use WS
    Early Data / XHTTP XMUX instead).
  - **Smart Tiered Cache**: WebSockets bypass cache completely (zero benefit).
    For uncached `DYNAMIC` XHTTP traffic, it funnels lower-tier edge requests
    through one origin-closest upper-tier PoP (reducing origin churn or
    occasionally adding hop RTT); A/B benchmark latency and `520`/`522` rates
    before leaving enabled.
  - **Free-plan hard limits**: `100 MB` max request body (`413`), `100s` origin
    read timeout (`524`), ~`15–19s` TCP origin connect timeout (`522`).

Diagnose layers independently: `520` indicates origin reset / H2-to-origin or
header anomaly; `521` no usable origin listener; `522` origin TCP/IPv6 connect
timeout or firewall drop; `524` origin read timeout (>100s); `525`/`526` origin
TLS handshake or certificate validation failure. A working panel is not proof
that a node transport works.

## Node parameters

Each node needs its own UUID, secret path, listener, and matching client
configuration. All Cloudflare client tiers dial **port `443`** (routed to
origin ports via Cloudflare Origin Rules) with `skip-cert-verify: false`,
`client-fingerprint: chrome`, and `servername` / `Host` matched to `<NODE_DOMAIN>`
(or `v4.<NODE_DOMAIN>` on the IPv4-origin fallback tier).

### VMess + WS + TLS (default Cloudflare transport with 0-RTT Early Data)

- **Client**: `type: vmess`, `port: 443`, `alterId: 0`, `cipher: auto`,
  `udp: true`, `network: ws`, `tls: true`, `alpn: [http/1.1]`,
  `client-fingerprint: chrome`.
- **0-RTT Early Data (saves 1 full end-to-end RTT ~180–350ms)**:
  ```yaml
  ws-opts:
    path: "/<WS_PATH>"
    headers:
      Host: "<NODE_DOMAIN>"
    max-early-data: 2048
    early-data-header-name: Sec-WebSocket-Protocol
  ```
  Keep `path` clean (`/<WS_PATH>`, **do not** append `?ed=2048` when using
  `early-data-header-name`), and **never** set `max-early-data` without
  `early-data-header-name: Sec-WebSocket-Protocol` (omitting the header causes
  Mihomo to append base64 to the URL path and fail Xray path matching). Xray
  server decodes `Sec-WebSocket-Protocol` automatically without path edits.
- **Server (`wsSettings`)**: Leave `host` empty/wildcard (or accept both
  `<NODE_DOMAIN>` and `v4.<NODE_DOMAIN>`) and set `"heartbeatPeriod": 30`
  (30–45s) so idle SSH/IM tunnels survive Cloudflare edge idle cleanup. Maintain
  accurate system clocks via `chrony`/`systemd-timesyncd` (VMess AEAD ±90s).
- **Optional plain HTTPUpgrade note**: `network: httpupgrade` on Xray paired
  with Mihomo `network: ws` + `v2ray-http-upgrade: true` and
  `v2ray-http-upgrade-fast-open: false` eliminates WebSocket RFC 6455 masking
  CPU overhead on Cloudflare, but does **not** save 1 RTT (see `DO NOT ENABLE`
  below regarding `fast-open: true`).

### VLESS + XHTTP + TLS (multiplexed Cloudflare upgrade)

- **Server (`xhttpSettings`)**: Set `"mode": "auto"` (supports `packet-up`,
  `stream-up`, and `stream-one` clients without server edits), leave `host`
  empty/wildcard (or accept both `<NODE_DOMAIN>` and `v4.<NODE_DOMAIN>`), set
  `"xPaddingBytes": "100-1000"`, and use ordinary VLESS `"decryption": "none"`
  (never add Vision flow or stack Clash `smux`).
- **Client (`xhttp-opts`)**: `type: vless`, `port: 443`, `network: xhttp`,
  `tls: true`, `udp: true`, `packet-encoding: xudp`, `alpn: [h2]`,
  `client-fingerprint: chrome`:
  ```yaml
  xhttp-opts:
    host: "<NODE_DOMAIN>"
    path: "/<XHTTP_PATH>"
    mode: packet-up
    x-padding-bytes: "100-1000"
    sc-min-posts-interval-ms: 30
    reuse-settings:
      max-connections: "2-4"
      h-max-request-times: "600-900"
      h-max-reusable-secs: "1800-3000"
      h-keep-alive-period: 30
  ```
  - **XMUX rule**: In Xray-core and Mihomo, `max-connections` and
    `max-concurrency` are **mutually exclusive** — specify
    `max-connections: "2-4"` **only** (omit `max-concurrency` or set `"0"`) to
    spread H2 streams across 2–4 TCP flows and cut head-of-line blocking blast
    radius. (`sc-max-each-post-bytes: 1000000` is already Mihomo's default and
    stays well below Cloudflare's `100 MB` `413` cap.)
- **Optional edge `:443` A/B upgrades**:
  - **`mode: stream-up`** (`no-grpc-header: false` with Cloudflare `gRPC: ON`
    on Edge `:443`): Cuts upload POST request count and boosts sustained upload
    throughput; verify empirically across Origin Rules (`:443 -> :2053`) for
    non-buffering before replacing `packet-up`. Keep **`stream-one` disabled**
    behind Cloudflare CDN.
  - **Additive `alpn: [h3]` tier** (QUIC/UDP `:443` Client → CF Edge, H2/TCP
    IPv6 CF → Origin): Cuts Client → CF TCP HoL stalls on lossy Wi-Fi/5G; keep
    strictly additive alongside `h2` because some ISPs throttle UDP `443`.
  - **Experimental `download-settings`**: Supports asymmetric upload/download
    splitting across distinct CF edges or Direct+CF hybrid under severe
    directional ISP throttling (either leg failing breaks the session;
    keep strictly additive and test on the target Mihomo binary).

Note on **VLESS + gRPC**: Officially requires Cloudflare Edge `:443`, suffers
single-H2-connection TCP HoL blocking under loss, and is strictly superseded by
XHTTP (`reuse-settings`) on Mihomo `v1.19+` / Xray `26.x`.

Cloudflare terminates outer TLS. Ordinary VLESS without extra encryption has a
different trust boundary from VMess's protocol-level AEAD payload encryption.
Explain that tradeoff; neither newer transport nor CDN routing guarantees
higher speed.

## Kernel TCP/UDP tuning and Xray runtime optimization

First reclaim unused KVM daemon RAM on low-memory Ubuntu/Debian VPSes (on 1 GB
Ubuntu 24.04 KVM, `fwupd` + `multipathd` alone consume ~`213 MiB` / `22%` RAM):

```bash
systemctl disable --now fwupd.service fwupd.socket fwupd-refresh.timer \
  multipathd.service multipathd.socket 2>/dev/null || true
systemctl mask fwupd.service 2>/dev/null || true
```

Persist `tcp_bbr` across reboots and deploy RAM-calibrated sysctls. Keep UDP
`rmem_max`/`wmem_max` at `16777216` for Hysteria2/QUIC, but calibrate
`tcp_rmem`/`tcp_wmem` max **and** explicit `net.ipv4.tcp_mem` (4 KiB pages) to
VPS RAM so concurrent proxy flows never trigger global TCP memory pressure
(`PruneCalled` / `TCPOFODrop` / `TCPMemoryPressures`):

- **`512 MB` RAM**: `tcp_rmem/wmem` max = `4194304` (4 MB), `tcp_mem = 8192 12288 16384` (32/48/64 MiB)
- **`1–2 GB` RAM** (default below): `tcp_rmem/wmem` max = `8388608` (8 MB), `tcp_mem = 16384 24576 32768` (64/96/128 MiB)
- **`≥4 GB` RAM**: `rmem/wmem_max` & `tcp_rmem/wmem` max = `33554432` (32 MB), let kernel auto-scale `tcp_mem`

```bash
echo tcp_bbr > /etc/modules-load.d/bbr.conf
modprobe tcp_bbr || true

cat <<'EOF' > /etc/sysctl.d/99-proxy-tuning.conf
# Congestion control & pacing (keep mainline BBRv1; do not use BBRv3 on >2% loss paths)
net.core.default_qdisc = fq
net.ipv4.tcp_congestion_control = bbr

# BDP-calibrated UDP/TCP buffers + explicit tcp_mem (1-2 GB RAM default; see tiers above)
net.core.rmem_max = 16777216
net.core.wmem_max = 16777216
net.core.rmem_default = 262144
net.core.wmem_default = 262144
net.ipv4.tcp_rmem = 4096 131072 8388608
net.ipv4.tcp_wmem = 4096 131072 8388608
net.ipv4.tcp_mem = 16384 24576 32768
net.ipv4.udp_rmem_min = 16384
net.ipv4.udp_wmem_min = 16384

# Idle-burst TTFB, MLKEM768/IPv6 PMTUD safety, H2 pacing & dead-flow bounds
net.ipv4.tcp_slow_start_after_idle = 0
net.ipv4.tcp_mtu_probing = 1
net.ipv4.tcp_base_mss = 1024
net.ipv4.tcp_notsent_lowat = 131072
net.ipv4.tcp_retries2 = 8
net.ipv4.tcp_tw_reuse = 1
net.ipv4.tcp_fin_timeout = 15
net.ipv4.ip_local_port_range = 10240 65535
net.ipv4.tcp_keepalive_time = 60
net.ipv4.tcp_keepalive_intvl = 15
net.ipv4.tcp_keepalive_probes = 4

# Listen queues, FD ceiling & IPv6 DAD boot-race safety
net.core.somaxconn = 4096
net.ipv4.tcp_max_syn_backlog = 4096
net.core.netdev_max_backlog = 8192
net.ipv4.tcp_syncookies = 1
fs.file-max = 2097152
net.ipv6.ip_nonlocal_bind = 1
net.ipv4.ip_nonlocal_bind = 1
EOF

sysctl --system
tc qdisc replace dev <PRIMARY_IFACE> root fq
```

If `nf_conntrack` is loaded (`lsmod | grep nf_conntrack`, which is automatic
whenever `nftables` NAT such as `hy2_redirect` or `ufw` is active), always raise
`nf_conntrack_max` from the tiny low-RAM kernel defaults (`4096` on 512 MB /
`8192` on 1 GB, which easily overflow under multi-user traffic or UDP port
hopping) using RAM-tiered caps: **`32768`** on `512 MB` RAM, **`65536`** on
`1–2 GB` RAM, or **`131072`** on `≥4 GB` RAM (avoid setting `262144` on ≤1 GB
KVM, which can consume ~84 MiB of unswappable slab RAM), paired with
`net.netfilter.nf_conntrack_tcp_timeout_established = 3600`,
`net.netfilter.nf_conntrack_udp_timeout = 30`, and
`net.netfilter.nf_conntrack_udp_timeout_stream = 60`. Setting
`net.core.default_qdisc = fq` alone does not replace `pfifo_fast` on an
already-up interface until reboot, so apply `tc qdisc replace` immediately and
verify with `sysctl net.core.default_qdisc net.ipv4.tcp_congestion_control net.ipv4.tcp_mtu_probing net.ipv4.tcp_slow_start_after_idle`,
`lsmod | grep bbr`, and `tc qdisc show dev <PRIMARY_IFACE>`.

Note on dead-socket timeouts: `tcp_retries2 = 8` bounds kernel TCP retransmission
hangs from ~`924s` down to ~`51–102s` on `180–250ms` CN↔US RTT paths; the faster
**15-second** proxy dead-flow cleanup comes from Xray's per-socket
`sockopt.tcpUserTimeout: 15000` below.

### Xray runtime tuning (`sockopt`, DNS, `policy`, `sniffing`, logging)

Apply these runtime settings in the Xray template (via 3x-ui `panel/api/xray/update`):

- **`sockopt` (all inbounds and Freedom outbounds)**:
  ```json
  "sockopt": {
    "tcpNoDelay": true,
    "tcpKeepAliveIdle": 60,
    "tcpKeepAliveInterval": 15,
    "tcpUserTimeout": 15000
  }
  ```
  Keep `tcpFastOpen` disabled (see `DO NOT ENABLE`).
  On **Cloudflare-fronted WS and XHTTP inbounds**, also add
  `"trustedXForwardedFor": ["CF-Connecting-IP"]` inside `streamSettings.sockopt`
  to eliminate `received "X-Forwarded-For" ... not configured` warning spam in
  `x-ui` logs. **Warning:** Xray-core's `trustedXForwardedFor` expects trusted
  **HTTP header names**, **not** IP CIDRs — passing CIDR strings triggers
  `ignored potentially forged` errors; rely on `nftables` Cloudflare CIDR
  lockdown ([ssh-and-panel.md](ssh-and-panel.md)) to ensure only Cloudflare
  edges can reach origin ports.
- **Fast US Anycast `dns` with cache** (prevents `20–150ms` uncached lookups or
  `2–5s` AAAA stalls under `routing.domainStrategy: "IPOnDemand"`):
  ```json
  "dns": {
    "servers": ["1.1.1.1", "8.8.8.8", "9.9.9.9"],
    "queryStrategy": "UseIP",
    "disableCache": false
  }
  ```
- **`policy.levels["0"]`** (prevents slow-handshake FD exhaustion and low-RAM
  OOMs; use `"bufferSize": 128`–`256` KB on `≤1 GB` RAM, `512` on `≥2 GB`;
  never set `"bufferSize": 0` on low-RAM VPSes):
  ```json
  "policy": {
    "levels": {
      "0": {
        "handshake": 4,
        "connIdle": 240,
        "uplinkOnly": 1,
        "downlinkOnly": 1,
        "bufferSize": 256
      }
    }
  }
  ```
- **Standardized inbound `sniffing`** (guarantees hostname visibility for
  per-user IPv6 egress and AI/Google `ForceIPv4` rules even if a client dials a
  raw IP):
  ```json
  "sniffing": {
    "enabled": true,
    "destOverride": ["http", "tls", "quic"],
    "routeOnly": false
  }
  ```
- **Trimmed logging** (cuts KVM disk I/O jitter; RackNerd API provides official
  usage metering):
  `"log": { "loglevel": "warning", "access": "none", "dnsLog": false }`.

## Tiered Hybrid failover and Cloudflare edge pools

To cover all client networks (campus networks, CERNET2 IPv6, 5G IPv6, daytime
broadband, and peak-hour congestion) without cluttering `PROXY`, set top-level
`ipv6: true`, `tcp-concurrent: true`, `unified-delay: true`,
`keep-alive-idle: 30`, and `keep-alive-interval: 15` in the Mihomo profile
([clash-nodes.yaml.template](../assets/clash-nodes.yaml.template)). Keep a
single visible entry per logical node/user in `PROXY` (`select`:
`[VPS-VMess-WS, VPS-VLESS-XHTTP, DIRECT]`), backed by a **Tiered Hybrid**
structure (`fallback` over two hidden `url-test` pools) rather than one flat
`300s` group:

1. **`VPS-HY2-Auto` & `VPS-Direct-Auto`** (`url-test`, `hidden: true`,
   `lazy: true`, `interval: 90`, `timeout: 4500`, `tolerance: 80`,
   `max-failed-times: 2`, `expected-status: 204`): list **IPv4 first, IPv6
   second** (`[VPS-HY2-IPv4, VPS-HY2-IPv6]` and `[VPS-IPv4-Direct,
   VPS-IPv6-Direct]`). **Why IPv4-first matters under nested `fallback(url-test)`:**
   Immediately after a subscription refresh or core reload (`t=0s`), an inner
   `url-test` defaults to its first member until its first probe finishes; if
   IPv6 is listed first on an IPv4-only host or a host missing an IPv6 default
   route, the outer `fallback`'s simultaneous cold probe hits IPv6 (`ENETUNREACH`
   in 1 ms → `0 ms`), falsely skips HY2/Direct, and pins new long-lived
   connections to `*-CF` until the next `90s` outer probe interval. Putting IPv4
   first avoids that cold-start mis-fallback completely, while dual-stack
   clients with faster IPv6 still auto-switch to IPv6 within ~2 seconds once
   `url-test` completes. *(Exception: if the VPS's IPv4 is completely
   GFW-blocked, put IPv6 first or omit the dead IPv4 leaf, and omit
   `IP-CIDR,<SERVER_IPV4>/32,DIRECT` so SSH to the VPS can still transit the
   proxy when that profile is active.)*
2. **`VPS-VMess-WS-CF` / `VPS-VLESS-XHTTP-CF`** (`url-test`, `hidden: true`,
   `lazy: true`, `interval: 90`, `timeout: 5000`, `tolerance: 80`,
   `max-failed-times: 2`, `expected-status: 204`): selects among 4 CF `:443`
   tiers:
   - `-cf-opt`: primary optimized edge (`opt-v4.<NODE_DOMAIN>` or `cloudflare.182682.xyz`, `ip-version: ipv4`)
   - `-cf-backup`: backup optimized edge (`cf.090227.xyz`, `ip-version: ipv4`)
   - `-origin`: self-contained `<NODE_DOMAIN>` (pure-`AAAA` origin, `ip-version: ipv4`)
   - `-origin-v4`: `v4.<NODE_DOMAIN>` (pure-`A` origin anti-SPOF fallback, `ip-version: ipv4`)
3. **Logical `VPS-VMess-WS` / `VPS-VLESS-XHTTP`** (`fallback`, `hidden: true`,
   `lazy: true`, `interval: 90`, `timeout: 5000`, `max-failed-times: 2`,
   `expected-status: 204`): prefers `[VPS-HY2-Auto, VPS-Direct-Auto, VPS-*-CF]`
   (or `[VPS-Direct-Auto, VPS-*-CF]` without HY2). Direct/HY2 stays preferred
   whenever healthy (avoiding CDN detours), and hard drops fail over to
   Cloudflare within **~9–10s** (`max-failed-times: 2`).

**Why `timeout: 4500` / `5000` is required with `unified-delay: true`:**
When `unified-delay: true` is paired with an `https://` probe URL, Mihomo runs
**two sequential requests inside a single `timeout` budget** (cold DNS/TCP/TLS +
inner TLS + HTTP `204`, followed by the steady-state `204` measurement — roughly
`2.1–3.7s` total wall time on healthy CN↔US paths). Setting `timeout: 2500`–`3000`
falsely evicts healthy `220–270ms` Direct Reality and Cloudflare tiers and can
stall empty-cache `rule-providers` bootstrap; `4500ms` (`VPS-Direct-Auto`) and
`5000ms` (`VPS-*-CF` and outer `fallback`) absorb that 2-request HTTPS wall
budget safely.

Use `https://www.gstatic.com/generate_204` once server-side Google `ForceIPv4`
is active (or `https://cp.cloudflare.com/generate_204` if VPS IPv6 encounters
Google blocks).

### Self-owned ISP-measured Cloudflare edge pools (`opt-v4` / `opt-v6`)

Public third-party optimized domains (`cloudflare.182682.xyz`, `cf.090227.xyz`)
are convenient defaults, but suffer crowd congestion (thousands of users sharing
the same Anycast prefixes), ISP/ASN mismatch across Telecom/Unicom/Mobile/CERNET,
and third-party domain availability/routing risk.

- **Self-owned `opt-v4.<NODE_DOMAIN>` (recommended upgrade)**: Periodically run
  bounded local ISP measurements (e.g., `CloudflareST` testing real download
  throughput, loss, and latency on `:443` — never aggressive high-thread floods)
  to pick 3–4 low-loss Cloudflare IPv4 Anycast IPs across distinct `/24`
  prefixes/colos (confirm `/cdn-cgi/trace` `colo=` diversity with
  `SNI=<NODE_DOMAIN>`). Publish them as **grey-cloud (unproxied) multi-`A`**
  records on `opt-v4.<NODE_DOMAIN>`; Mihomo's `tcp-concurrent: true` races them
  automatically while keeping third-party domains only as backup.
- **Additive measured IPv6 edge tier (`opt-v6.<NODE_DOMAIN>`, `ip-version: ipv6`)**:
  Keep **`ip-version: ipv4` mandatory** on `-cf-opt`, `-cf-backup`, `-origin`,
  and `-origin-v4` because default Cloudflare `AAAA` edges frequently stall on
  residential Chinese broadband. On CERNET2, China Mobile 5G, or Unicom IPv6
  networks where measured CF IPv6 Anycast edges (`2606:4700::/32`,
  `2a06:98c1::/29`) outperform IPv4, add a separate `ip-version: ipv6` proxy
  pointing exclusively to verified grey-cloud `opt-v6.<NODE_DOMAIN>` inside
  `VPS-*-CF` — it fails fast on IPv4-only networks and wins automatically where
  IPv6→CF is cleaner.

Before deploying or refreshing any third-party optimized domain, query its `A`
records directly over the user's ISP (bypassing active proxies) and confirm the
returned IPs are genuine Cloudflare Anycast edges answering `/cdn-cgi/trace` on
port `443` (and any legacy non-443 ports still in use) with `SNI=<NODE_DOMAIN>`.

## Dedicated IPv6 exits with IPv4 fallback

When requested, create one managed node/client per assigned IPv6 address. Honor
the user's chosen protocol, display names, and default selection; several IPv6
addresses do not require deploying several different protocols or burning
separate Cloudflare HTTPS ports. With unified Edge `:443`, share **one Xray
inbound per protocol** (`8443` WS, `2053` XHTTP, `443` Reality) across users
using distinct UUIDs and `email` identities routed by `user: ["<EMAIL>"]`.

Configure a distinct Freedom outbound for each node, with `sendThrough` set to
that node's assigned IPv6 and `streamSettings.sockopt.domainStrategy: "ForceIPv6"`
(plus the `sockopt` timeouts above). Bind traffic to the intended outbound
through its `user: ["<EMAIL>"]` (or unique `inboundTag`). Preserve existing API,
private-address blocking, and other unrelated rules.

On 3x-ui v3, observe these operational details when sharing a listener:
- Use `inbounds/update/<id>` (updating `settings.clients`) rather than
  `clients/add` when the new client must share an existing `subId`, because
  `clients/add` rejects duplicate `subId` values.
- Keep `totalGB: 0` and `enable: true` for clients sharing a provider-wide
  quota, and verify `enable` after any update; calling `clients/update` on a
  record with a small integer `totalGB` can evaluate it in bytes and
  auto-disable the client once usage exceeds that byte count.
- For 3x-ui native Clash subscriptions serving multiple clients from one
  inbound, set both `remarkTemplate={{EMAIL}}` and
  `subShowIdentityOnAllLinks=true` (and align existing client emails with their
  intended proxy names); otherwise secondary clients fall back to deduplicated
  inbound names such as `<inbound>-2`. Restart `x-ui` to reload cached
  subscription settings.
- If the active SSH session may transit the VPS being restarted, schedule the
  restart with `systemd-run --on-active=1s systemctl restart x-ui` so the remote
  command exits cleanly before the proxy briefly drops.

Use this routing order after existing safety rules:

1. **AI/Google/IPv6-hostile `ForceIPv4` override** (no `inboundTag` restriction
   so both Reality and CF inbounds match): route `geosite:google`,
   `domain:gemini.google.com`, `domain:aistudio.google.com`,
   `domain:googleapis.com`, `domain:googleusercontent.com`, `domain:gstatic.com`,
   `domain:google.com`, `domain:g.co`, `domain:goo.gl`, `domain:withgoogle.com`,
   `domain:deepmind.com`, `domain:deepmind.google`, `domain:labs.google`,
   `domain:notebooklm.google`, `domain:notebooklm.google.com`,
   `domain:antigravity.google`, `geosite:openai`, `domain:openai.com`,
   `domain:chatgpt.com`, `domain:oaistatic.com`, `domain:oaiusercontent.com`,
   `domain:anthropic.com`, `domain:claude.ai`, `domain:claude.com`,
   `domain:claudeusercontent.com`, and any user-verified IPv6-blocked streaming
   domains to a shared `ForceIPv4` Freedom outbound.
2. For each managed user/inbound, match destination `ip: ["::/0"]` and select
   its dedicated IPv6 `ForceIPv6` outbound.
3. Follow that rule with the same user/inbound's catch-all to a shared IPv4
   outbound.

Set routing `domainStrategy: "IPOnDemand"` paired with the fast US Anycast
built-in DNS (`queryStrategy: "UseIP"`, `disableCache: false`) above. This lets
a domain with `AAAA` records match the IPv6 rule before the IPv4 fallback.
`IPIfNonMatch` with an unconditional catch-all prevents that second-pass lookup.
Never bind all destinations to an IPv6 `sendThrough` outbound: an IPv4-only
destination (or IPv4 fallback) requires a non-IPv6-bound outbound.

For every node, test an IPv6-only HTTPS endpoint, a dual-stack endpoint, and an
IPv4-only endpoint through the isolated client, plus
`https://policies.google.com/terms?hl=en` to check datacenter IPv6 geolocation.
Require the first two to report the assigned IPv6 and the IPv4-only / override
sites to report the intended shared IPv4. Document that IPv4-only sites see the
shared address, and all nodes still share the VPS monthly quota.

## VLESS + TCP + Reality (direct dual-stack on `:443`)

Deploy one shared dual-stack `VLESS + TCP + Reality` inbound per VPS on **port
`443`** (`listen: ""` so Xray binds `*:443` on both IPv4 and IPv6) for
`VPS-Direct-Auto`. Do not proxy this port through Cloudflare. *(Existing
deployments still on `:24443` may keep `:24443` temporarily during migration,
then cut over both server and client template together to `:443`.)*

Server parameters:
- Protocol: `vless`, `decryption: "none"`, `network: "tcp"`,
  `security: "reality"`.
- Generate the X25519 keypair with `/usr/local/x-ui/bin/xray-linux-amd64 x25519`
  and a 16-hex-character `shortId`.
- **Verify the Reality `dest` directly from the VPS** before deploying using
  `/usr/local/x-ui/bin/xray-linux-amd64 tls ping <host>` to compare nearby
  high-availability candidates (for example, `www.apple.com:443` vs
  `www.nvidia.com:443` vs `swdist.apple.com:443`): confirm `<20ms` RTT from the
  VPS, TLS 1.3 + `h2`, native `X25519MLKEM768` support, dual-stack
  reachability, and no WAF `403`/block to the VPS IP. Set `target`, `dest`, and
  `serverNames` to match. When migrating a live deployment to a faster `dest`,
  keep **both the new and old SNIs in `serverNames`** (`["<NEW_SNI>", "<OLD_SNI>"]`)
  for zero-downtime backward compatibility while existing clients refresh their
  subscriptions.
- Set `flow: "xtls-rprx-vision"` for every Reality client.
- **Set `realitySettings.minClientVer: "1.8.0"` explicitly**: On `Xray 26.7.x`,
  leaving `minClientVer` empty defaults to `26.3.27` and rejects Mihomo with
  `REALITY authentication failed` regardless of key/MLKEM settings.

Client parameters (Clash Verge Rev / Mihomo `v1.19+`):
- Emit two proxies per user referencing the same `port: 443`, `uuid`,
  `servername`, `public-key`, `short-id`, `flow: xtls-rprx-vision`,
  `packet-encoding: xudp`, and `client-fingerprint: chrome`:
  - IPv6 direct: `server: "<SERVER_IPV6>"`, `ip-version: ipv6`
  - IPv4 direct: `server: "<SERVER_IPV4>"`, `ip-version: ipv4`
- **Always set `reality-opts.support-x25519mlkem768: true`**: `Xray 26.10.10+`
  enforces post-quantum `X25519MLKEM768` on Reality handshakes, while Mihomo
  defaults `support-x25519mlkem768` to `false`. Confirm all users run modern
  Mihomo (`v1.19+`, e.g., recent Clash Verge Rev, FlClash, or Shadowrocket);
  ensure `tcp_mtu_probing = 1` and IPv6 MSS clamping ([ipv6.md](ipv6.md)) are
  active so the larger ~`1.6–1.8 KB` post-quantum `ClientHello` never hangs on
  sub-1500 MTU links.

Multi-user & 3x-ui v3 operational notes:
- **Single shared port for all users**: Add one Reality client (`uuid` + unique
  `email`, e.g. `rn<id>-<user>-reality`) per user on the single `:443` inbound.
- **Keep 3x-ui v3 normalized tables in sync** when scripting SQLite updates
  instead of using the panel UI: populate `inbounds.settings.clients`,
  `clients`, `client_inbounds` (with `flow_override='xtls-rprx-vision'`), and
  `client_traffics`. Prefer the 3x-ui HTTP API ([ssh-and-panel.md](ssh-and-panel.md)),
  and always inspect `/usr/local/x-ui/bin/config.json` after restarting `x-ui`
  to verify every Reality client carries `"flow": "xtls-rprx-vision"`.
- **Preserve per-user dedicated IPv6 exits**: Include each user's Reality email
  in their Xray `user` routing rules (`ip: ["::/0"]` → user's IPv6 outbound,
  followed by catch-all → `direct`) so Reality and CF tiers share the exact
  same dedicated IPv6 egress per user.
- **Blocked IPv4 VPSes**: If a VPS's IPv4 is already GFW-blocked from China,
  override the default IPv4-first order and list `VPS-IPv6-Direct` /
  `VPS-HY2-IPv6` first (or omit the dead IPv4 leaf) so cold-start `fallback`
  probes hit reachable IPv6 immediately without a 60s detour to CF.

### Default Tier 1: Hysteria2 v2.14+ (high-throughput / high-loss UDP/QUIC)

On CN↔US paths where TCP slow-start caps single-stream throughput (~`15–45 Mbps`)
or peak-hour loss reaches `5–20%`, deploying dual-stack **Hysteria2 v2.14+**
(QUIC + Brutal CC) as **default tier 1** recovers **2x–10x+** single-stream
throughput, cuts cold TTFB in half (~`400 ms` vs `850–1000 ms`), and pairs
cleanly ahead of TCP Reality + Cloudflare fallback
(`[VPS-HY2-Auto, VPS-Direct-Auto, VPS-*-CF]`):

- **TLS certificate**: Requires a publicly trusted **Let's Encrypt** cert
  (`acme.sh --dns dns_cf` or existing SAN cert; Cloudflare Origin CA will **not**
  validate for direct UDP clients). Stage certs into a `tls-cert` group dir and
  include `systemctl restart hysteria-server` in the renewal deploy hook.
- **IPv6 UDP `:443` redirect + IPv4-only UDP port hopping (critical for Chinese ISPs)**:
  Chinese ISPs and upstream transit frequently **drop IPv6 UDP on high ports**
  (e.g., `24443`, `34443`, or `30000–40000` hopping ranges) while passing
  **UDP `:443`** cleanly, and UDP `:443` does **not** conflict with TCP `:443`
  (Reality/panel). Meanwhile, single high-port IPv4 UDP flows can trigger
  per-5-tuple ISP UDP QoS throttling. Run `hysteria-server` as unprivileged
  `User=hysteria` (`After=network-online.target hysteria-port-redirect.service`,
  `Wants=network-online.target hysteria-port-redirect.service`) on `:34443` with
  `--disable-update-check` and deploy a persistent `nftables` redirect table
  (never `flush ruleset`, and **never** hop high ports on IPv6 or redirect to
  `:443` where nothing listens):
  ```nft
  table inet hy2_redirect {
      chain prerouting {
          type nat hook prerouting priority dstnat; policy accept;
          udp dport 443 redirect to :34443
          ip protocol udp udp dport 35000-44999 redirect to :34443
      }
  }
  ```
  Allow `443/udp` and `34443/udp` in the firewall (`dstnat` runs before `INPUT`,
  so redirected IPv4 `35000-44999` packets hit `INPUT` as `:34443`). Point
  `*-HY2-IPv4` at `<SERVER_IPV4>:34443` with `ports: "35000-44999"`,
  `hop-interval: 30`, `ip-version: ipv4`, and point `*-HY2-IPv6` strictly at
  `<SERVER_IPV6>:443` with `ip-version: ipv6` and **no** `ports` hopping (always
  use the VPS's **real IP**, never an orange-cloud CF domain, as `server`, while
  keeping `<NODE_DOMAIN>` as `sni`).
- **RAM-calibrated server `quic:` windows**: Server `ReceiveWindow` caps
  client-to-server upload flow control; size it conservatively for low-RAM
  multi-user VPSes (never `64 MB` per connection on ≤1 GB RAM):
  - `1–2 GB` RAM: `initStreamReceiveWindow: 8388608`, `maxStreamReceiveWindow: 16777216`,
    `initConnReceiveWindow: 20971520`, `maxConnReceiveWindow: 33554432`,
    `maxIdleTimeout: 30s`, `maxIncomingStreams: 1024`, `disablePathMTUDiscovery: false`
  - `512 MB` RAM: `initStreamReceiveWindow: 8388608`, `maxStreamReceiveWindow: 12582912`,
    `initConnReceiveWindow: 16777216`, `maxConnReceiveWindow: 25165824`,
    `maxIdleTimeout: 30s`, `maxIncomingStreams: 512`, `disablePathMTUDiscovery: false`
- **Multi-user `auth.userpass` + per-user IPv6 + AI `ForceIPv4` (`v2.14+` `acl.rules`)**:
  - **CRITICAL YAML key trap**: Hysteria2 direct outbound bind keys are strictly
    **`bindIPv4`** and **`bindIPv6`** (`bindIP4`/`bindIP6` are silently ignored,
    causing outbound traffic to leak onto the kernel's default IPv6!).
  - **CRITICAL RAM trap on ≤1 GB VPSes**: **Never** load `geosite.dat` or
    `geoip.dat` in Hysteria2's ACL on `512 MB–1 GB` VPSes — parsing the full
    databases balloons `hysteria-server` from **`3–8 MiB` to `>260 MiB` RAM**!
    Instead, use pure inline `acl.rules` (compiled `expr` AST, **~`3–20 MiB` RAM**),
    covering the full Google/Gemini/OpenAI/Claude/AI suffix list (`google.com`,
    `googleapis.com`, `gstatic.com`, `googleusercontent.com`, `googlevideo.com`,
    `youtube.com`, `youtu.be`, `ytimg.com`, `ggpht.com`, `g.co`, `goo.gl`,
    `withgoogle.com`, `deepmind.com`, `deepmind.google`, `labs.google`,
    `notebooklm.google`, `notebooklm.google.com`, `aistudio.google.com`,
    `gemini.google.com`, `antigravity.google`, `openai.com`, `chatgpt.com`,
    `oaistatic.com`, `oaiusercontent.com`, `sora.com`, `anthropic.com`,
    `claude.ai`, `claude.com`, `claudeusercontent.com`, plus other AI services
    such as `x.ai`, `grok.com`, `perplexity.ai`, `cursor.com`, `copilot.microsoft.com`):
    ```yaml
    auth:
      type: userpass
      userpass:
        <USER_A>: <STRONG_PASSWORD_A>
    outbounds:
      - name: direct_v4
        type: direct
        direct: { mode: 4, bindIPv4: "<SERVER_IPV4>", fastOpen: true }
      - name: out_<USER_A>
        type: direct
        direct: { mode: 64, bindIPv4: "<SERVER_IPV4>", bindIPv6: "<USER_A_IPV6>", fastOpen: true }
    acl:
      rules:
        - outbound: reject
          match: legacy("127.0.0.0/8") || legacy("10.0.0.0/8") || legacy("100.64.0.0/10") || legacy("172.16.0.0/12") || legacy("192.168.0.0/16") || legacy("169.254.0.0/16") || legacy("::1/128") || legacy("fc00::/7") || legacy("fe80::/10")
        - outbound: direct_v4
          match: legacy("suffix:googleapis.com") || legacy("suffix:google.com") || legacy("suffix:gstatic.com") || legacy("suffix:googleusercontent.com") || legacy("suffix:deepmind.com") || legacy("suffix:deepmind.google") || legacy("suffix:labs.google") || legacy("suffix:notebooklm.google") || legacy("suffix:antigravity.google") || legacy("suffix:openai.com") || legacy("suffix:chatgpt.com") || legacy("suffix:oaistatic.com") || legacy("suffix:oaiusercontent.com") || legacy("suffix:anthropic.com") || legacy("suffix:claude.ai") || legacy("suffix:claude.com") || legacy("suffix:claudeusercontent.com")
        - outbound: out_<USER_A>
          match: auth.id == "<USER_A>"
        - outbound: direct_v4
    ```
    In Mihomo client proxies, pass `password: "<USER_A>:<STRONG_PASSWORD_A>"`.
    Pre-verify every user, AI domain (`labs.google`, `notebooklm.google`,
    `gemini.google.com`, `api.openai.com`, `claude.com`), and loopback reject
    rule offline via
    `hysteria acl test --disable-update-check -c /etc/hysteria/config.yaml --auth <USER_A> <host>:443`
    before restarting `hysteria-server`.
- **Bandwidth & fallback discipline**: Keep `16 MB` UDP buffers in
  `99-proxy-tuning.conf`. Keep **Brutal** enabled (empirical evening-peak CN↔US
  A/B tests show Brutal outperforms Hysteria2's BBR fallback by ~`20%+` under
  packet loss), setting client `up: "150 Mbps"`, `down: "500 Mbps"` (unlocks
  `>200 Mbps` on gigabit/campus links without blind `1000 Mbps` retransmission
  floods on mobile/WiFi; omit `bandwidth:` on the server so client rates
  negotiate cleanly). **Always** keep Hysteria2 additive ahead of TCP Reality +
  Cloudflare fallback so ISP UDP QoS or campus firewalls fail over cleanly.
- **Loopback-only `trafficStats` & restart-safe per-user accounting**:
  Because `hysteria-server` runs independently of `3x-ui`, its per-user traffic
  is invisible in `x-ui.db` unless Hysteria2's built-in `trafficStats` API is
  enabled. Always configure `trafficStats` in `/etc/hysteria/config.yaml`
  (`0640 root:hysteria`) bound **exclusively** to loopback with a strong
  per-VPS random secret (≥192-bit hex/URL-safe; **never** bind `0.0.0.0` or
  `::`):
  ```yaml
  trafficStats:
    listen: 127.0.0.1:9999
    secret: "<STRONG_RANDOM_SECRET>"
  ```
  Because Hysteria2 resets in-memory `/traffic` counters on every restart, pair
  this with the bundled zero-dependency collector and merged report tool
  (`scripts/vps_traffic_stats.py` + `assets/vps-traffic-stats.{service,timer}`
  + `assets/hysteria-traffic-stats-dropin.conf` — see
  [subscription-and-usage.md](subscription-and-usage.md)) so traffic is
  persisted every 60 seconds, flushed immediately before graceful restarts via
  `ExecStop=-+`, tracked across process restarts via systemd `instance_id`, and
  merged cleanly with `3x-ui` (`VMess` / `XHTTP` / `Reality`) per user via
  `vps-traffic-report`.

## `DO NOT ENABLE` guardrails

Do **not** enable the following anti-patterns in this architecture:

- **`cipher: zero` on Xray VMess AEAD inbounds**: Modern `Xray 26.x` VMess AEAD
  rejects `cipher: zero` with `SSL_ERROR_SYSCALL`; keep `cipher: auto`.
- **Loading `geosite.dat`/`geoip.dat` inside Hysteria2 ACL on ≤1 GB VPSes**:
  Consumes `~255 MiB` Go heap; use zero-RAM inline `acl.rules` (`~3–20 MiB`).
- **Oversized sysctl defaults on ≤1 GB KVM (`rmem_default=4M`, `tcp_rmem/wmem=32M`
  without `tcp_mem`, `nf_conntrack_max=262144`, `tcp_notsent_lowat=16384`, or
  `64 MB` per-conn HY2 QUIC windows)**: Causes `PruneCalled`/`TCPOFODrop` or
  OOM kills on `512 MB–1 GB` multi-user VPSes, while `16 KB` `tcp_notsent_lowat`
  starves 210ms-RTT proxy relays (keep `131072`).
- **High-port UDP hopping on `HY2-IPv6` or `timeout: 2500` under `unified-delay`**:
  Chinese ISPs drop high-port IPv6 UDP (keep `HY2-IPv6` locked to `:443`), and
  `2500ms` prematurely fails healthy nodes during `unified-delay`'s two
  sequential trans-Pacific HTTPS probes (keep `4500/5000ms`).

- **`smux` on Reality Vision, XHTTP, or CF-WS**: Breaks `xtls-rprx-vision`
  padding/splice and stacks double multiplexing over XHTTP's native XMUX or
  Cloudflare H2/WS.
- **`tfo: true` / `net.ipv4.tcp_fastopen = 3` on CN↔US direct paths**: Chinese
  ISP middleboxes frequently blackhole `SYN+data` packets, causing `1–3s` stalls
  far worse than saving 1 RTT.
- **Out-of-tree BBRv3 on `>2%` loss direct links**: BBRv3's `2%` loss backoff
  (`inflight_hi`) can regress peak throughput `20–50%` under `5–15%` peak-hour
  China↔US loss; keep mainline **BBRv1**.
- **`v2ray-http-upgrade-fast-open: true` behind Cloudflare by default**:
  Pipelining raw bytes before `101 Switching Protocols` frequently triggers
  Cloudflare `400 Bad Request` / dropped payloads (treat only as an empirical
  experimental check; use WS Early Data `2048` or XHTTP XMUX for 0-RTT).
- **Simultaneous `max-connections` and `max-concurrency` in XHTTP `reuse-settings`**:
  Mutually exclusive in Xray/Mihomo; set `max-connections: "2-4"` only.
- **`client-fingerprint: randomized` or `global-client-fingerprint`**: Creates
  inconsistent TLS handshakes; keep explicit `client-fingerprint: chrome`.
- **`cloudflared` Tunnel / Workers / Pages for proxy data plane**: High
  Cloudflare ToS Section 2.8 suspension risk, extra jitter, and `100k req/day`
  Workers caps; restrict `cloudflared` / Cloudflare Access strictly to private
  3x-ui management panel access.
- **Mixing `A` + `AAAA` on `<NODE_DOMAIN>`**: Causes unpredictable Cloudflare
  Free origin selection; use separate `<NODE_DOMAIN>` (pure `AAAA`) and
  `v4.<NODE_DOMAIN>` (pure `A`).

## Test actual traffic

Populate the client template and run `mihomo -t`. Use an isolated core bound to
a loopback address with a separate home directory and unused diagnostic ports;
disable TUN in the diagnostic copy and do not change system proxy settings.
Inspect the installed client's actual core version. Testing a separate newer
binary does not establish compatibility with the installed client.

An existing active proxy can return Fake-IP addresses through the system
resolver. The isolated core does not share that core's Fake-IP mapping. If node
or destination DNS returns synthetic addresses, give the diagnostic copy its
own DNS resolver using **domestic encrypted DoH** for `proxy-server-nameserver`
(never `1.1.1.1`, which defeats Chinese ISP GeoDNS and Cloudflare Anycast
steering):

```yaml
dns:
  enable: true
  listen: 127.0.0.1:10553
  enhanced-mode: redir-host
  nameserver:
    - https://1.1.1.1/dns-query
  proxy-server-nameserver:
    - https://223.5.5.5/dns-query
    - https://1.12.12.12/dns-query
```

This is a diagnostic override, not a change to the served profile's omitted
`dns.listen` or the user's system resolver. Confirm real node resolution in the
diagnostic logs; do not silently change the transport or disable certificate
verification after a generic TLS EOF. Preserve logs before deleting a failed
test's temporary directory.

First prove node connectivity without rule providers when needed, using a
temporary `MATCH,PROXY` diagnostic copy. Then test the downloaded full profile
with its intended rules restored. When providers are enabled, follow
[automatic-rules.md](automatic-rules.md) for readiness checks before routing
probes. Select each tier explicitly (`VPS-IPv6-Direct`, `VPS-IPv4-Direct`,
`-cf-opt`, `-cf-backup`, `-origin`, and `-origin-v4`), request a small HTTPS
endpoint through the local proxy, and confirm both the selected chain and
returned exit IPv4/IPv6 addresses. Stop the diagnostic core in a cleanup path
even if an assertion fails, and confirm its listeners have closed. Record
untested UDP applications and performance separately.

Sources:
- https://developers.cloudflare.com/fundamentals/reference/network-ports/
- https://developers.cloudflare.com/rules/origin-rules/
- https://developers.cloudflare.com/ssl/origin-configuration/ssl-modes/full-strict/
- https://developers.cloudflare.com/ssl/origin-configuration/origin-ca/
- https://developers.cloudflare.com/network/websockets/
- https://wiki.metacubex.one/config/proxies/vmess/
- https://wiki.metacubex.one/config/proxies/vless/
- https://wiki.metacubex.one/config/proxies/transport/
- https://wiki.metacubex.one/config/proxies/tls/
- https://wiki.metacubex.one/config/dns/
- https://xtls.github.io/config/routing.html
- https://xtls.github.io/config/outbound.html
- https://xtls.github.io/config/transport.html
