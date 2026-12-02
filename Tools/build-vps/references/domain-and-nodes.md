# Domain proxying and nodes

## Cloudflare

Obtain the user's full hostname. Query public DNS if the local resolver returns
synthetic proxy addresses. Check Cloudflare response headers as well as DNS.

Standard HTTPS proxy ports currently include `443`, `2053`, `2083`, `2087`,
`2096`, and `8443`; verify the current official list. A random panel port will
not become reachable merely by enabling the DNS proxy.

An adaptable allocation, subject to existing listeners:

| Service | Port | Proxied by Cloudflare |
| --- | --- | --- |
| Management panel | `443` | Yes (HTTPS) |
| VMess WS | `8443` | Yes (HTTPS) |
| VLESS XHTTP (optional) | `2053` | Yes (HTTPS) |
| Subscription | `2087` | Yes (HTTPS) |
| VLESS Reality Direct (shared) | `24443` | No (direct dual-stack TCP) |

Use a certificate matching `<NODE_DOMAIN>`. Full (strict) validates origin
identity; an address-only certificate is not a hostname certificate. Preserve
strict origin validation instead of silently changing zone-wide SSL settings.

### Pure IPv6 (`AAAA`-only) Cloudflare origin

When the VPS has verified public IPv6 and all Cloudflare-proxied Xray listeners
bind dual-stack (`*:<port>`), configure `<NODE_DOMAIN>` in Cloudflare DNS with
a proxied **`AAAA` record only** (delete the `A` record for `<NODE_DOMAIN>`):

- **Client → Cloudflare edge**: Unchanged; clients without local IPv6 still
  connect to Cloudflare's IPv4 Anycast edges via `ip-version: ipv4` on the CF
  tiers.
- **Cloudflare edge → VPS origin**: Shifts exclusively onto IPv6, which often
  avoids congested trans-Pacific IPv4 peering and origin-side IPv4 rate/DDoS
  scrubbing bursts that otherwise trigger Cloudflare `520` / origin TLS
  `i/o timeout` errors.
- **Prerequisites & caveats**:
  - Confirm external IPv6 reachability to every proxied Xray port (`8443`,
    `2053`, `2083`, `443`, etc.) before removing the `A` record.
  - Keep an `A` record on any separate subscription hostname (for example, a
    legacy subscription URL) whose HTTPS server listens only on `0.0.0.0`, or
    bind the subscription server dual-stack (`::` + `0.0.0.0`).
  - Confirm `acme.sh --standalone` binds dual-stack (`TCP4` + `TCP6`) on port
    `80` so HTTP-01 certificate renewals succeed over IPv6 origin too.
  - After switching to pure `AAAA`, verify in VPS Xray logs or `ss -tn` that
    incoming Cloudflare origin connections arrive from Cloudflare IPv6 ranges
    (such as `[2400:cb00:...]`).

HTTP-01 can work through Cloudflare if challenge requests reach the standalone
origin listener on port `80`. Check challenge routing and redirects before
retrying issuance. Account for occupied ports. Do not force renewals just to test
the schedule. Renewal must reload every service using the certificate.

Diagnose layers independently: 521 can indicate no usable origin listener; 526
can indicate origin certificate validation failure. A working panel is not proof
that a node transport works.

## Node parameters

Each node needs its own UUID, path, listener, and matching client configuration.

VMess WS TLS:
- Client: `type: vmess`, `alterId: 0`, `cipher: auto`, `network: ws`, `tls: true`.
- Set SNI and WS Host to the owned hostname, match the WS path, and verify TLS.
- Use `alpn: [http/1.1]`; maintain accurate clocks and test reconnect behavior.
- This is a compatibility option. Check release notices before upgrading a core
  that may deprecate VMess or WS.

VLESS XHTTP TLS:
- Client: `type: vless`, `network: xhttp`, `tls: true`, `packet-encoding: xudp`.
- Start with `alpn: [h2]` and `mode: packet-up`; match host and path on both sides.
- Use ordinary VLESS `decryption: none` on the TLS-backed server. Do not add
  Vision flow to this setup or stack traditional mux over XHTTP multiplexing.
- Streaming modes can require additional CDN configuration; test them separately.

Cloudflare terminates outer TLS. Ordinary VLESS without extra Encryption has a
different trust boundary from VMess's protocol-level payload encryption. Explain
that tradeoff; neither newer transport nor CDN routing guarantees higher speed.

## Unified 5-tier `url-test` architecture and BBR

Enable TCP BBR with `fq` pacing on the VPS so long-RTT origin transfers do not
collapse under `cubic + pfifo_fast`:

```bash
cat <<'EOF' > /etc/sysctl.d/99-bbr.conf
net.core.default_qdisc = fq
net.ipv4.tcp_congestion_control = bbr
EOF
modprobe tcp_bbr || true
sysctl --system
tc qdisc replace dev <PRIMARY_IFACE> root fq
```

Setting `net.core.default_qdisc = fq` alone does not replace `pfifo_fast` on an
already-up interface until reboot, so apply `tc qdisc replace` immediately and
verify with `sysctl net.core.default_qdisc net.ipv4.tcp_congestion_control`,
`lsmod | grep bbr`, and `tc qdisc show dev <PRIMARY_IFACE>`.

To cover all client network environments (campus networks, CERNET2 IPv6, mobile
5G IPv6, daytime broadband, and peak-hour ISP congestion) without exposing
clutter in `PROXY`, set top-level `ipv6: true` and `tcp-concurrent: true` in
the generated Clash/Mihomo profile and wrap each logical node or user in a
single hidden `url-test` group (`hidden: true`, `lazy: true`,
`url: https://www.gstatic.com/generate_204`, `interval: 300`, `timeout: 5000`,
`tolerance: 150`) with **5 tiers**:

| Tier | Node name suffix | Transport & dial target | `ip-version` | When it wins |
| --- | --- | --- | --- | --- |
| 1 | `-IPv6-Direct` / `-IPv6直连` | `VLESS + TCP + Reality` → `<SERVER_IPV6>:24443` | `ipv6` | Client has working public IPv6 (e.g. CERNET2 / 5G); fails fast in background with zero latency penalty on IPv4-only networks |
| 2 | `-IPv4-Direct` / `-IPv4直连` | `VLESS + TCP + Reality` → `<SERVER_IPV4>:24443` | `ipv4` | Direct IPv4 route is clean (campus / daytime), bypassing Cloudflare Asia-to-US origin retransmissions |
| 3 | `-cf-opt` / `-优选` | `VMess-WS` (or `VLESS-XHTTP`) → `cloudflare.182682.xyz` | `ipv4` | Direct IPv4 is congested or blocked; routes via carrier-aware CF Anycast IPv4 + pure-`AAAA` IPv6 origin |
| 4 | `-cf-backup` / `-备用优选` | `VMess-WS` (or `VLESS-XHTTP`) → `cf.090227.xyz` | `ipv4` | Backup carrier-aware CF Anycast IPv4 if primary optimized DNS degrades |
| 5 | `-origin` / `-原域名` | `VMess-WS` (or `VLESS-XHTTP`) → `<NODE_DOMAIN>` | `ipv4` | Self-contained fallback independent of third-party optimized DNS |

Key design rules for this 5-tier group:

- **Keep `ip-version: ipv4` mandatory on tiers 3–5**: On Chinese broadband
  networks, default Cloudflare edge `AAAA` records frequently suffer high packet
  loss or stalls, and Mihomo dials `AAAA` whenever top-level `ipv6: true` is
  set unless `ip-version: ipv4` locks each CF proxy to IPv4 edges. All three CF
  tiers keep `servername` (SNI) and `Host`/`host` fixed to `<NODE_DOMAIN>`.
- **Use `url-test` (`tolerance: 150`) over `fallback`**: `url-test` picks the
  lowest-latency reachable tier automatically (eliminating unreachable IPv6
  direct on IPv4-only networks or blocked IPv4 direct automatically), while
  `tolerance: 150` suppresses flapping when latencies are close.
- **Enable top-level `tcp-concurrent: true`**: Multi-A optimized domains rotate
  several IPv4 Anycast addresses per DNS answer, and top-level `ipv6: true` can
  expose broken/blackholed IPv6 on misconfigured Wi-Fi networks for `DIRECT`
  sites. Racing TCP handshakes across resolved addresses avoids 5-second dial
  stalls on both CF Anycast bad IPs and broken-IPv6 domestic connections.
- **Keep `PROXY` clean**: Only expose the logical node/user names in the
  top-level `PROXY` `select` group so every user sees one entry with automatic
  5-tier selection. Client-side `ip-version` locks only restrict the client-to-
  VPS/edge dial and do not interfere with server-side dedicated IPv6 egress.

Before deploying or refreshing a third-party optimized domain, query its `A`
records directly over the user's ISP (bypassing active proxies) and confirm that
returned IPs are genuine Cloudflare Anycast edges answering `/cdn-cgi/trace` on
every configured non-443 HTTPS port (`8443`, `2053`, `2083`, etc.) with
`SNI=<NODE_DOMAIN>`. Reject reverse-proxy domains that only open port `443`. If
a third-party domain becomes unreachable, replace it or rely on the
`<NODE_DOMAIN>` fallback tier.

## Dedicated IPv6 exits with IPv4 fallback

When requested, create one managed node per assigned IPv6 address. Honor the
user's chosen protocol, display names, and default selection; several IPv6
addresses do not require deploying several different protocols. Give each node
its own UUID, transport path, available listener port, and matching client entry.
For Cloudflare, choose supported HTTPS ports after checking panel and subscription
listeners. Put the requested default first in the profile's selection group.

Configure a distinct Freedom outbound for each node, with `sendThrough` set to
that node's assigned IPv6. Bind traffic to the intended outbound through its
unique `inboundTag` (or authenticated client identity for a shared listener).
Preserve existing API, private-address blocking, and other unrelated rules.

When all supported Cloudflare HTTPS ports are already occupied by panel,
subscription, or other services, add new IPv6 nodes as additional clients (with
distinct UUID and `email`) on an existing VMess/VLESS listener and route them
by `user: ["<EMAIL>"]` ahead of or alongside per-inbound rules. On 3x-ui v3,
observe these operational details when sharing a listener:
- Use `inbounds/update/<id>` (updating `settings.clients`) rather than
  `clients/add` when the new client must share an existing `subId`, because
  `clients/add` rejects duplicate `subId` values.
- Keep `totalGB: 0` and `enable: true` for clients sharing a provider-wide
  quota, and verify `enable` after any update; calling `clients/update` on a
  record with a small integer `totalGB` can evaluate it in bytes and auto-disable
  the client once usage exceeds that byte count.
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

1. For each managed inbound, match destination `ip: ["::/0"]` and select its
   dedicated IPv6 outbound.
2. Follow that rule with the same inbound's catch-all to a shared IPv4 outbound.

Set routing `domainStrategy: IPOnDemand` and configure built-in DNS to query both
families, such as `queryStrategy: UseIP`. This lets a domain with AAAA records
match the IPv6 rule before the IPv4 fallback. `IPIfNonMatch` with an unconditional
inbound catch-all can prevent that second-pass lookup. Routing DNS resolution
does not itself replace the outbound destination domain.

On Xray 26.10.10, the dedicated IPv6 outbound was tested with
`streamSettings.sockopt.domainStrategy: ForceIPv6` and its assigned `sendThrough`.
Use a shared IPv4 outbound with an appropriate IPv4 resolution strategy and
source address. Confirm field support against the installed core and validate
the generated configuration before applying. Do not bind all destinations to
an IPv6 source: an IPv4-only destination needs an IPv4-compatible outbound.

If the client sends an IP instead of a domain, domain recovery through sniffing
may be needed for dual-stack preference. Inspect the actual inbound's
`destOverride` and `routeOnly` behavior; verify the generated configuration and
traffic instead of assuming that a profile's `ipv6` switch controls server egress.

For every node, test an IPv6-only HTTPS endpoint, a dual-stack endpoint, and an
IPv4-only endpoint through the isolated client. Require the first two to report
the assigned IPv6 and the last to report the intended shared IPv4. Also confirm
the selected proxy chain. Document that IPv4-only sites see the shared address,
and all nodes still share the VPS quota.

## VLESS + TCP + Reality (direct dual-stack)

Deploy one shared dual-stack `VLESS + TCP + Reality` inbound per VPS (for
example, port `24443`, `listen: ""` so Xray binds `*:24443` on both IPv4 and
IPv6) for tiers 1 and 2 of the 5-tier architecture. Do not proxy this port
through Cloudflare.

Server parameters:
- Protocol: `vless`, `decryption: "none"`, `network: "tcp"`, `security: "reality"`.
- Generate the X25519 keypair with `/usr/local/x-ui/bin/xray-linux-amd64 x25519`
  and a 16-hex-character `shortId`.
- Use a high-availability TLS 1.3 + H2 target reachable from the VPS (such as
  `www.nvidia.com:443` or `swdist.apple.com:443`) for `target`, `dest`, and
  `serverNames`.
- Set `flow: "xtls-rprx-vision"` for every Reality client.
- **Set `realitySettings.minClientVer: "1.8.0"` explicitly**: On `Xray 26.7.x`,
  leaving `minClientVer` empty defaults to `26.3.27` and rejects Mihomo with
  `REALITY authentication failed` regardless of key/MLKEM settings.

Client parameters (Clash Verge Rev / Mihomo v1.19+):
- Emit two proxies per user referencing the same `port`, `uuid`, `servername`,
  `public-key`, and `short-id`:
  - IPv6 direct: `server: "<SERVER_IPV6>"`, `ip-version: ipv6`
  - IPv4 direct: `server: "<SERVER_IPV4>"`, `ip-version: ipv4`
- **Always set `reality-opts.support-x25519mlkem768: true`**: `Xray 26.10.10+`
  enforces post-quantum `X25519MLKEM768` on Reality handshakes, while Mihomo
  defaults `support-x25519mlkem768` to `false`. Confirm all users run modern
  Mihomo (`v1.19+`, e.g., recent Clash Verge Rev, FlClash, or Shadowrocket);
  outdated Clash / Clash for Windows cores will fail YAML validation or Reality
  authentication.

Multi-user & 3x-ui v3 operational notes:
- **Single shared port for all users**: Add one Reality client (`uuid` + unique
  `email`, e.g. `rn<id>-<user>-reality`) per user on the single `24443` inbound
  rather than allocating one port per user.
- **Keep 3x-ui v3 normalized tables in sync** when scripting SQLite updates
  instead of using the panel UI: populate `inbounds.settings.clients`,
  `clients`, `client_inbounds` (with `flow_override='xtls-rprx-vision'`), and
  `client_traffics`. Always inspect `/usr/local/x-ui/bin/config.json` after
  restarting `x-ui` to verify every Reality client carries
  `"flow": "xtls-rprx-vision"`.
- **Preserve per-user dedicated IPv6 exits**: Include each user's Reality email
  in their Xray `user` routing rules (`ip: ["::/0"]` → user's IPv6 outbound,
  followed by catch-all → `direct`) so Reality and CF tiers share the exact
  same dedicated IPv6 egress per user.
- **Google/Gemini IPv6 geolocation check**: Test
  `https://policies.google.com/terms?hl=en` over the VPS IPv6 exits. If the
  provider's IPv6 `/64` is mis-geolocated (for example, to China while IPv4 is
  US), add a `ForceIPv4` Freedom outbound and place a domain routing rule for
  Google/Gemini (`geosite:google`, `domain:gemini.google.com`,
  `domain:aistudio.google.com`, `domain:googleapis.com`, etc.) *ahead* of
  per-user IPv6 rules with no `inboundTag` restriction so both CF and Reality
  inbounds exit via IPv4 for Google while keeping dedicated IPv6 for other
  dual-stack sites.
- **Blocked IPv4 VPSes**: If a VPS's IPv4 is already GFW-blocked from China,
  keep the 5-tier structure consistent (`IPv4-Direct` times out and is
  automatically skipped by `url-test`), while `IPv6-Direct` (when reachable)
  and the 3 CF tiers carry traffic seamlessly.

## Test actual traffic

Populate the client template and run `mihomo -t`. Use an isolated core bound to
a loopback address with a separate home directory and unused diagnostic ports;
disable TUN in the diagnostic copy and do not change system proxy settings.
Inspect the installed client's actual core version. Testing a separate newer
binary does not establish compatibility with the installed client.

An existing active proxy can return Fake-IP addresses through the system
resolver. The isolated core does not share that core's Fake-IP mapping. If node
or destination DNS returns synthetic addresses, give the diagnostic copy its
own DNS resolver, including `proxy-server-nameserver` for the node hostname.
For example, after checking that the loopback port and upstream are usable:

```yaml
dns:
  enable: true
  listen: 127.0.0.1:10553
  enhanced-mode: redir-host
  nameserver:
    - https://1.1.1.1/dns-query
  proxy-server-nameserver:
    - https://1.1.1.1/dns-query
```

This is a diagnostic override, not a change to the served profile or the user's
system resolver. Confirm real node resolution in the diagnostic logs; do not
silently change the transport or disable certificate verification after a generic
TLS EOF. Preserve logs before deleting a failed test's temporary directory.

First prove node connectivity without rule providers when needed, using a
temporary `MATCH,PROXY` diagnostic copy. Then test the downloaded full profile
with its intended rules restored. When providers are enabled, follow
[automatic-rules.md](automatic-rules.md) for readiness checks before routing
probes. Select each node explicitly, request a small HTTPS endpoint through the
local proxy, and confirm both the selected chain and returned server address.
Stop the diagnostic core in a cleanup path even if an assertion fails, and
confirm its listeners have closed. Record untested UDP applications and
performance separately.

Sources:
- https://developers.cloudflare.com/fundamentals/reference/network-ports/
- https://developers.cloudflare.com/ssl/origin-configuration/ssl-modes/full-strict/
- https://developers.cloudflare.com/network/websockets/
- https://wiki.metacubex.one/config/proxies/vmess/
- https://wiki.metacubex.one/config/proxies/vless/
- https://wiki.metacubex.one/config/proxies/transport/
- https://wiki.metacubex.one/config/proxies/tls/
- https://wiki.metacubex.one/config/dns/
- https://xtls.github.io/config/routing.html
- https://xtls.github.io/config/outbound.html
- https://xtls.github.io/config/transport.html
