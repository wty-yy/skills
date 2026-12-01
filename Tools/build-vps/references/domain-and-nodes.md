# Domain proxying and nodes

## Cloudflare

Obtain the user's full hostname. Query public DNS if the local resolver returns
synthetic proxy addresses. Check Cloudflare response headers as well as DNS.

Standard HTTPS proxy ports currently include `443`, `2053`, `2083`, `2087`,
`2096`, and `8443`; verify the current official list. A random panel port will
not become reachable merely by enabling the DNS proxy.

An adaptable allocation, subject to existing listeners:

| Service | HTTPS port |
| --- | --- |
| Management panel | 443 |
| VMess WS | 8443 |
| VLESS XHTTP | 2053 |
| Subscription | 2087 |

Use a certificate matching `<NODE_DOMAIN>`. Full (strict) validates origin
identity; an address-only certificate is not a hostname certificate. Preserve
strict origin validation instead of silently changing zone-wide SSL settings.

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

## Cloudflare edge optimization and BBR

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

For Cloudflare-proxied nodes accessed from Chinese broadband networks (such as
China Unicom/Telecom/Mobile), default Cloudflare `AAAA` records frequently suffer
high packet loss or stalls—and Mihomo/Clash Verge can still dial `AAAA` records
even when top-level `ipv6: false` is set unless `ip-version: ipv4` is configured
per proxy. Default `A` records can also land on congested Anycast blocks.

Because `VMess + WS + TLS` and `VLESS + XHTTP + TLS` separate the dial `server`
from TLS `servername` (SNI) and transport `Host`/`host`, wrap each logical node
(or per-user entry) in a hidden Mihomo `url-test` group (`hidden: true`,
`lazy: true`, `url: https://www.gstatic.com/generate_204`, `interval: 300`,
`timeout: 5000`, `tolerance: 150`) whose underlying proxies all set
`ip-version: ipv4` and keep `servername` and `Host`/`host` fixed to
`<NODE_DOMAIN>`:

1. Primary (`<NODE>-cf-opt`): `server: cloudflare.182682.xyz` (carrier-aware
   GeoDNS Cloudflare Anycast IPv4)
2. Secondary (`<NODE>-cf-backup`): `server: cf.090227.xyz` (backup carrier-aware
   GeoDNS Cloudflare Anycast IPv4)
3. Origin fallback (`<NODE>-origin`): `server: <NODE_DOMAIN>` (owned domain
   forced to IPv4, independent of third-party DNS)

Prefer `url-test` with `tolerance: 150` over `fallback` here: `fallback` only
checks reachability within `timeout` and stays pinned to the first tier even if
a particular ISP (such as CERNET/campus networks) receives a detoured high-RTT
Anycast IP from a multi-A optimized domain. `url-test` automatically selects the
lowest-latency reachable tier while `tolerance: 150` suppresses flapping when
latencies are similar (it is a switch-hysteresis delta, not an absolute ceiling,
so slow networks still select the fastest reachable tier and fall back to the
first entry if all probes time out).

Also enable top-level `tcp-concurrent: true` in the generated Clash/Mihomo
profile. Multi-A optimized domains such as `cloudflare.182682.xyz` rotate
several IPv4 Anycast addresses per DNS response; without `tcp-concurrent: true`,
Mihomo dials sequentially and can stall for the 5-second dial timeout (producing
intermittent TLS `SSL_ERROR_SYSCALL` drops during peak-hour congestion) whenever
a single degraded or packet-dropping IP lands first in the DNS answer. Racing
TCP handshakes across all resolved IPv4 addresses lets Mihomo bypass individual
bad Anycast IPs automatically while `url-test` handles tier-level failover.

Keep only the logical node/user names in the top-level `PROXY` `select` group so
each user still sees one clean entry with automatic carrier adaptation and
failover. Client-side `ip-version: ipv4` only restricts the client-to-Cloudflare
edge dial and does not interfere with server-side dedicated IPv6 egress routing.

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

## REALITY boundary

REALITY is excluded from the default workflow. It was abandoned after actual
client compatibility failures and the user selected two domain-based options.
Reassess exact versions if explicitly requested in a future task. Do not silently
lower protocol requirements, install another engine, or move the management panel
to pursue an unrequested fallback.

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
