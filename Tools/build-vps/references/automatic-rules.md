# Automatically updated Clash routing

Use Mihomo HTTP `rule-providers` when the user wants rule-based regional split
routing. The providers download public routing lists; they are separate from
the private subscription profile and provider usage API.

Use MetaCubeX's `meta-rules-dat` repository, `meta` branch. The accompanying
`assets/clash-rules.yaml` is a merge fragment, not a complete subscription. Keep
the populated node definitions, `dns:`, `sniffer:`, and tiered `PROXY` groups
from `assets/clash-nodes.yaml.template`. Confirm URLs and file availability when
using the skill.

## Ordered routing policy

The fragment implements this ordered policy:
1. VPS own IPv4/IPv6 (`<SERVER_IPV4>/32`, `<SERVER_IPV6>/128`, `no-resolve`),
   domestic encrypted DNS upstreams (`223.5.5.5/32`, `1.12.12.12/32`,
   `119.29.29.29/32`, `no-resolve`), NTP (`DST-PORT,123`), and standard ZeroTier
   UDP/TCP (`DST-PORT,9993`, `SRC-PORT,9993`) go `DIRECT` so direct SSH to the
   VPS and cold-start DNS never hairpin through the proxy, local clock sync
   stays accurate for VMess AEAD's ±90s window, and ZeroTier P2P control/data
   planes stay off `MATCH,PROXY`.
2. WeChat traffic goes direct via WeChat domain suffixes (`weixin.qq.com`,
   `wechat.com`, `qpic.cn`, `qlogo.cn`) and Tencent CDN `IP-ASN` fallbacks
   (`132203`, `139341`, `no-resolve`).
3. Private domains and private networks (`no-resolve`) go direct.
4. `googleapis.cn` (`services.googleapis.cn`) rejects proxied QUIC (`UDP/443`)
   and routes via `PROXY` ahead of `domestic-domain` so Google Play on China-ROM
   devices does not fetch mainland China GGC download URLs
   (`rr*---sn-2x3e*.xn--ngstr-lra8j.com`) over `DIRECT` and then stall when
   `foreign-domain` forwards those domestic GGC connections through an overseas
   proxy.
5. Chinese domains go direct.
6. Proxied QUIC (`UDP/443`) to known non-Chinese domains is rejected (`REJECT`)
   so browsers fall back instantaneously to HTTP/2 over TCP (avoiding
   QUIC-over-TCP and QUIC-over-QUIC double congestion control).
7. Known non-Chinese domains use `PROXY`.
8. Other Chinese destination addresses (`domestic-address`, `no-resolve`) go direct.
9. Remaining unmatched QUIC (`UDP/443`) is rejected (`REJECT`) ahead of
   `MATCH,PROXY`.
10. Unmatched traffic uses `PROXY`.

Domain rules alone do not catch WeChat image uploads/downloads that connect to
bare Tencent IPs, so keep the `IP-ASN` rules (`132203`, `139341`, `no-resolve`)
ahead of broad regional rules. Because `IP-ASN` carries `no-resolve`,
domain-based foreign requests skip it and only bare-IP flows match; note that
`AS132203` (Tencent Cloud) and `AS139341` (Aceville Pte. Ltd.) also include
overseas Tencent Cloud IPs, so bare-IP connections to those non-WeChat hosts
will also go direct.

`IP-ASN` requires `GeoLite2-ASN.mmdb` / `ASN.mmdb` in the Mihomo home directory
(bundled in Clash Verge Rev). `assets/clash-nodes.yaml.template` sets
`geodata-mode: true`, `geodata-loader: standard`, `geo-auto-update: true`,
`geo-update-interval: 168`, and `geox-url.asn` so standalone Mihomo clients
fetch and refresh it automatically; omit the `IP-ASN` lines only if a target
client lacks ASN database support.

**Why `find-process-mode: off` and no default `PROCESS-NAME` rules**: Measured
nanosecond rule evaluation on Linux desktops shows that `find-process-mode:
strict` paired with `PROCESS-NAME` rules walks `/proc/*/fd/*` on **every** new
connection, adding **`11.4–12.5 ms` per connection** (`99.95%` of total rule
evaluation time, vs `~2–6 µs` for all remaining rules combined). Relying on
WeChat's domains + Tencent `IP-ASN` rules with `find-process-mode: off` delivers
**>2,000x faster rule matching** across Linux, macOS, Windows, and routers. Add
platform-specific `PROCESS-NAME` rules only via a local client override when a
bare-IP app genuinely cannot be matched by domain or ASN.

Rules are first-match wins. Keep explicit user overrides before broad regional
rules. This baseline does not claim a separate classification for every service.
Ask for service-specific exceptions only when they matter to the user's task.

## Split-DNS and `domestic-address` joint contract

`assets/clash-nodes.yaml.template` ships a complete Fake-IP split-DNS block
(`ipv6: false`, `enhanced-mode: fake-ip`, `fake-ip-ttl: 300`,
`cache-algorithm: arc`, `respect-rules: false`, `prefer-h3: false`) plus
`sniffer:` so client domains are preserved for both split routing and VPS-side
`IPOnDemand` IPv6 / Google-IPv4 egress rules:

- **Never use `system` in `nameserver-policy` under TUN**: On Linux desktops
  running `systemd-resolved` + Clash Verge TUN (`127.0.0.53 -> 198.18.0.2`),
  pointing `+.local`, `+.lan`, or `rule-set:private-domain` to `system` creates
  a **100% recursive DNS deadlock (`5,000–20,019 ms` timeouts)** and breaks
  `libnss_mdns4_minimal`. Always place `"+.local": [rcode://name_error]`
  **first** (ahead of `rule-set:private-domain`) so mDNS/Avahi/Bonjour handles
  `.local` instantaneously, and route `+.lan` / `rule-set:private-domain` to
  fast direct resolvers (`[223.5.5.5#DIRECT, 119.29.29.29#DIRECT]` in shared
  profiles, or the local gateway IP in a single-LAN client override).
- **`dns.ipv6: false` + `fake-ip-ttl: 300`**: Setting `dns.ipv6: false` while
  keeping top-level `ipv6: true` preserves IPv6 proxy dialing (`*-HY2-IPv6`,
  `*-IPv6-Direct`) and VPS IPv6 exits, while preventing Clash Verge Rev v2.5+'s
  auto-injected `fake-ip-range6: 2001:2::0/64` from synthesizing phantom `AAAA`
  records for IPv4-only UDP apps (such as RustDesk) or causing Fake-IP/Real-IP
  CNAME split-brain. Setting `fake-ip-ttl: 300` (instead of Mihomo's default `1`
  or `60`) raises OS DNS cache hit rate (`systemd-resolved` / Windows DNS
  Client) and eliminates repeated cold lookups.
- **Multi-label `fake-ip-filter` globs + matching `nameserver-policy` `#DIRECT`
  entries**: Mihomo `*` matches only one DNS label (`ntp.*` fails to match
  `ntp1.aliyun.com` or `ntp.ubuntu.com`). Use multi-label patterns
  (`time.*.com`, `ntp.*.com`, `+.ntp.org`, `+.pool.ntp.org`, `stun.*.*`,
  `stun.*.*.*`, `+.stun.*.*`, `connectivity-check.ubuntu.com`, `+.zerotier.com`,
  `+.rustdesk.com`). **Critical**: every non-Chinese domain placed in
  `fake-ip-filter` (NTP, Windows NCSI, STUN, ZeroTier, RustDesk) must **also**
  appear in `dns.nameserver-policy` pointed at domestic `#DIRECT` DoH —
  otherwise real-IP queries fall through to default `#PROXY` DNS across the
  Pacific (`387–2,427 ms` latency + wrong US GeoDNS IPs for NCSI/STUN/ZeroTier).
- `proxy-server-nameserver` and `direct-nameserver` use domestic IP-literal DoH
  suffixed with `#DIRECT` (`https://223.5.5.5/dns-query#DIRECT`,
  `https://1.12.12.12/dns-query#DIRECT`). `#DIRECT` combined with the top
  `IP-CIDR` bypasses prevents cold-start DNS hairpinning when `./rules/*.mrs` is
  still empty, while preserving Chinese ISP GeoDNS for optimized Cloudflare
  domains and domestic CDNs.
- `nameserver` uses foreign encrypted DoT suffixed with `#PROXY`
  (`tls://1.1.1.1:853#PROXY`, `tls://8.8.8.8:853#PROXY`) so uncategorized
  foreign lookups avoid HTTP/2 framing overhead and never leak to ISP DNS or
  hit GFW poisoning.
- When merging `assets/clash-rules.yaml`, merge the `rule-providers:` and
  `rules:` sections **and** append these rule-set entries into the template's
  `dns:` block (do not overwrite `dns:` with a shallow merge):
  - `dns.nameserver-policy`: keep `"+.local": [rcode://name_error]` **first**,
    then `"rule-set:private-domain": [223.5.5.5#DIRECT, 119.29.29.29#DIRECT]`,
    keep `"+.googleapis.cn": [tls://1.1.1.1:853#PROXY, tls://8.8.8.8:853#PROXY]`
    **ahead of** `"rule-set:domestic-domain": [https://223.5.5.5/dns-query#DIRECT, https://1.12.12.12/dns-query#DIRECT]`
    and `"+.cn"` so `services.googleapis.cn` resolves via overseas DNS even in
    non-Fake-IP or direct-DNS paths
  - `dns.fake-ip-filter`: `"rule-set:private-domain"`
- **Why `RULE-SET,domestic-address,DIRECT,no-resolve` includes `no-resolve`**:
  Omitting `no-resolve` forces every unmatched (`MATCH`, ~`20%` of flows) domain
  to block for `+173–823 ms` on a synchronous trans-Pacific `#PROXY` DoH query
  before routing to `PROXY` anyway. Since `domestic-domain.mrs` already covers
  `110,000+` Chinese domains, appending `,no-resolve` eliminates that cold-start
  penalty while still matching bare Chinese IP literals. (Remove `,no-resolve`
  only if catching unlisted Chinese domains matters more than cold-start TTFB.)

## Proxy-only QUIC (`UDP/443`) rejection

All baseline proxy tiers run over TCP (`tcp`, `ws`, `xhttp`). Tunneling browser
HTTP/3 (QUIC over `UDP/443`) inside TCP triggers double congestion-control
stalls, bypasses Reality `xtls-rprx-vision` TLS splicing, and floods Cloudflare
XHTTP `packet-up` with POST bursts.

Placing `AND,((NETWORK,UDP),(DST-PORT,443),(DOMAIN-SUFFIX,googleapis.cn)),REJECT`
ahead of `DOMAIN-SUFFIX,googleapis.cn,PROXY`, and placing the two
`AND,((NETWORK,UDP),(DST-PORT,443),...),REJECT` rules *after* `WeChat`,
`private-*`, `domestic-domain`, and `domestic-address`, rejects QUIC only for
proxied traffic while preserving native domestic HTTP/3. **Keep
`sniffer.sniff.QUIC` enabled** so bare-IP UDP/443 flows to domestic CDNs still
extract their SNI and match `RULE-SET,domestic-domain,DIRECT` instead of being
rejected. Use `REJECT`
(never `REJECT-DROP`) so browsers receive immediate close feedback and fall back
to HTTP/2 over TCP without handshake timeouts. Keep `udp: true` on proxies so
non-443 UDP (WebRTC, voice, STUN, gaming) remains functional.

## Rule providers and bootstrap mirrors

Each provider uses `type: http`, `format: mrs`, and `interval: 86400` for daily
refresh. Domain lists use `behavior: domain`; address lists use `behavior:
ipcidr`. MRS does not support `classical` behavior. Relative cache paths must
stay inside the core's allowed home directory.

The fragment uses `proxy: PROXY` for downloading rules through a configured
node, which helps when `raw.githubusercontent.com` is blocked directly. Confirm
that the selected node and hostname resolution work without those rule files
first. To eliminate `raw.githubusercontent.com` cold-start bootstrap deadlocks
on fresh imports, you can mirror the five `.mrs` binaries (<1.5 MB total,
refreshed daily on the VPS) behind your own Cloudflare-proxied domain (via an
Origin Rule path such as `https://<NODE_DOMAIN>/rules/*.mrs`) or use a CDN
mirror (`https://cdn.jsdelivr.net/gh/MetaCubeX/meta-rules-dat@meta/geo/...`)
while keeping `proxy: PROXY` or direct CF reachability verified.

Advertising blocking is optional and can break application functionality. When
requested, add a domain provider using this URL and place its REJECT rule before
broad direct/proxy matches:

```text
https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/meta/geo/geosite/category-ads-all.mrs
```

Do not send the private node subscription URL to a public subscription converter
to obtain these rules. They can be merged locally or generated directly by the
subscription service's configuration workflow.

## ZeroTier and P2P VPN routing

`assets/clash-nodes.yaml.template` already resolves `+.zerotier.com` via
domestic `#DIRECT` DoH and `fake-ip-filter`, and `assets/clash-rules.yaml`
bypasses the standard ZeroTier port (`DST-PORT,9993,DIRECT`,
`SRC-PORT,9993,DIRECT`). When a deployment relies on ZeroTier (including dual
instances on `9994`, official/self-hosted Planet/Moon roots, or virtual LAN
subnets), pair two complementary layers:

1. **Top-of-`rules:` direct bypasses (in the served profile)**: Place ahead of
   `RULE-SET,private-domain,DIRECT` so secondary ephemeral UDP ports and
   cold-start traffic (before `.mrs` rule-sets finish loading) never hit
   `MATCH,PROXY`:
   - Secondary instance ports (when running dual ZeroTier instances):
     `DST-PORT,9994,DIRECT` and `SRC-PORT,9994,DIRECT`.
   - Self-hosted Planet/Moon and official ZeroTier Planet root IPs (using
     `IP-CIDR,<PLANET_IPV4>/32,DIRECT,no-resolve` and
     `IP-CIDR6,<PLANET_IPV6>/128,DIRECT,no-resolve` — keep private/self-hosted
     root IPs out of reusable skill files and supply them per deployment).
   - Explicit ZeroTier virtual LAN CIDRs (`IP-CIDR,<ZEROTIER_SUBNET>,DIRECT,no-resolve`)
     as a rule-layer fallback.
2. **Local client TUN exclusion (never in shared remote subscriptions)**:
   To avoid TUN double-NAT on UDP hole-punching and OS ARP-miss hijacking of
   virtual subnets, configure `tun.endpoint-independent-nat: true` and add the
   ZeroTier virtual subnets plus Planet root CIDRs to `tun.route-exclude-address`
   in the **local client's TUN configuration** (for example, Clash Verge Rev
   Settings → TUN → Route Exclude Address). Do not inject a `tun:` block into
   the shared remote subscription (see guardrails below).

## Clash Verge Rev merge guardrails

Keep client-specific TUN and controller overrides out of shared remote
subscriptions. Do not put `tun:` blocks (such as Windows PPPoE/dial-up `/1`
route takeovers `tun.route-address: [0.0.0.0/1, 128.0.0.0/1, "::/1", "8000::/1"]`),
`dns.listen:`, or `profile.store-selected` into the served profile. Clash Verge
Rev manages its own `tun:`, DNS listener port, and UI selection state at
runtime; injecting those keys into a multi-user or cross-platform subscription
can conflict with local TUN toggles, DNS port bindings, LAN/WSL2/Docker routes,
or IPv6-disabled hosts. Apply TUN tuning only in the local client's TUN settings
or Profile Enhancement Script:

- **Recommended Linux desktop local TUN baseline (Mihomo v1.19+ / Linux 6.x + `nftables`)**:
  Replace default `stack: gvisor` + `mtu: 9000` (which imposes a 64 KiB `rwnd`
  ceiling, drops domestic throughput ~`24%`, and burns `~22%` CPU at 200 Mbps)
  with `stack: mixed`, `auto-redirect: true` (kernel `nftables` TCP fast-path),
  `gso: true`, `gso-max-size: 65536`, `mtu: 1400` (safely below common `1480 B`
  ISP WAN PMTU), `endpoint-independent-nat: true`, and local
  `exclude-uid`/`exclude-interface`/`route-exclude-address` for ZeroTier/Docker/LAN.
  Also note that users who enable Clash Verge Rev's global DNS Override setting
  must reconcile it with the profile's `dns:` block.

## Validation and atomic rollout

Validate both standalone and merged profiles with `mihomo -t` (using the target
Mihomo v1.19+ binary) before publishing. Note that `rule-set:` references inside
`dns.nameserver-policy` and `dns.fake-ip-filter` require matching entries under
`rule-providers:`, so keep them out of standalone `MATCH,PROXY` diagnostic
copies.

Verify the complete profile with the user's actual core, initial provider
downloads, and representative private, domestic, foreign, QUIC-fallback, and
split-DNS routing. Keep provider refresh distinct from full-subscription refresh
and quota updates.

Start the full-profile test from an empty provider cache. A responding
`/version` endpoint only proves controller readiness; provider downloads may
still be running. Poll `/providers/rules` with a bounded deadline and require
every expected provider to be loaded, with a nonzero `ruleCount` for these
bundled lists, before switching nodes or making routing assertions. Keep the
bootstrap selection stable during initial downloads. On timeout, preserve logs
and inspect DNS, transport and download errors rather than treating an empty
rule set or a temporary `MATCH` configuration as a successful split-routing test.

For an existing subscription, back up and update the served profile atomically,
and update its generator so future regeneration preserves the rule providers and
`dns:` rule-set policies. When a deployment serves Clash profiles directly from
3x-ui's `subClashRules` setting in `x-ui.db`, back up the database with SQLite's
online backup API and apply via the panel API or restart `x-ui` after updating
the database, because 3x-ui caches `subClashRules` in memory. Fetch the public
URL and inspect the returned configuration; a changed local template alone is
not evidence that a subscribed client receives the new rules. Verify an
empty-cache core can download providers through the configured node. In the
client, confirm rule mode and refresh/reselect the subscribed profile.
`RULE-SET` entries reference many downloaded matches rather than expanding every
domain into the profile's top-level rule list. If old rules persist, inspect any
local merge or script that replaces the subscription's `rules` section.

Sources:
- https://wiki.metacubex.one/config/rule-providers/
- https://wiki.metacubex.one/config/rules/
- https://wiki.metacubex.one/config/dns/
- https://wiki.metacubex.one/config/sniff/
- https://github.com/MetaCubeX/meta-rules-dat
- https://wiki.metacubex.one/api/
