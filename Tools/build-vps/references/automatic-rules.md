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
1. Domestic encrypted DNS upstreams (`223.5.5.5/32`, `1.12.12.12/32`,
   `119.29.29.29/32`, `no-resolve`) and NTP (`DST-PORT,123`) go `DIRECT` so
   cold-start DNS never hairpins through the VPS and local clock sync stays
   accurate for VMess AEAD's ±90s window.
2. WeChat traffic goes direct via cross-platform `PROCESS-NAME` rules (Linux,
   macOS, and Windows including `Weixin.exe` and `WeChatAppEx`), WeChat domains,
   and Tencent CDN `IP-ASN` fallbacks (`132203`, `139341`, `no-resolve`).
3. Private domains and private networks (`no-resolve`) go direct.
4. Chinese domains go direct.
5. Proxied QUIC (`UDP/443`) to known non-Chinese domains is rejected (`REJECT`)
   so browsers fall back instantaneously to HTTP/2 over TCP.
6. Known non-Chinese domains use `PROXY`.
7. Other Chinese destination addresses (`domestic-address`) go direct.
8. Remaining unmatched QUIC (`UDP/443`) is rejected (`REJECT`) ahead of
   `MATCH,PROXY`.
9. Unmatched traffic uses `PROXY`.

Domain rules alone do not catch WeChat image uploads/downloads that connect to
bare Tencent IPs, so keep the `PROCESS-NAME` and `IP-ASN` rules ahead of broad
regional rules. Because `IP-ASN` carries `no-resolve`, domain-based foreign
requests skip it and only bare-IP flows match; note that `AS132203` (Tencent
Cloud) and `AS139341` (Aceville Pte. Ltd.) also include overseas Tencent Cloud
IPs, so bare-IP connections to those non-WeChat hosts will also go direct.

`IP-ASN` requires `GeoLite2-ASN.mmdb` / `ASN.mmdb` in the Mihomo home directory
(bundled in Clash Verge Rev). `assets/clash-nodes.yaml.template` sets
`geodata-mode: true`, `geo-auto-update: true`, `geo-update-interval: 168`, and
`geox-url.asn` so standalone Mihomo clients fetch and refresh it automatically;
omit the `IP-ASN` lines only if a target client lacks ASN database support.

On desktop clients, keep `find-process-mode: strict` so the WeChat
`PROCESS-NAME` rules work without forcing lookups on profiles that lack process
rules. On OpenWrt or Linux gateway routers where remote LAN client process names
are unavailable, strip the `PROCESS-NAME` lines and set `find-process-mode: off`
to save per-connection CPU overhead.

Rules are first-match wins. Keep explicit user overrides before broad regional
rules. This baseline does not claim a separate classification for every service.
Ask for service-specific exceptions only when they matter to the user's task.

## Split-DNS and `domestic-address` joint contract

`assets/clash-nodes.yaml.template` ships a complete Fake-IP split-DNS block
(`enhanced-mode: fake-ip`, `cache-algorithm: arc`, `respect-rules: true`,
`prefer-h3: false`) plus `sniffer:` so client domains are preserved for both
split routing and VPS-side `IPOnDemand` IPv6 / Google-IPv4 egress rules:

- `proxy-server-nameserver` and `direct-nameserver` use domestic IP-literal DoH
  suffixed with `#DIRECT` (`https://223.5.5.5/dns-query#DIRECT`,
  `https://1.12.12.12/dns-query#DIRECT`). `#DIRECT` combined with the top
  `IP-CIDR` bypasses prevents cold-start DNS hairpinning when `./rules/*.mrs` is
  still empty, while preserving Chinese ISP GeoDNS for optimized Cloudflare
  domains and domestic CDNs.
- `nameserver` uses foreign DoH suffixed with `#PROXY`
  (`https://1.1.1.1/dns-query#PROXY`, `https://8.8.8.8/dns-query#PROXY`) so
  uncategorized foreign lookups never leak to ISP DNS or hit GFW poisoning.
- When merging `assets/clash-rules.yaml`, merge the `rule-providers:` and
  `rules:` sections **and** append these rule-set entries into the template's
  `dns:` block (do not overwrite `dns:` with a shallow merge):
  - `dns.nameserver-policy`: `"rule-set:private-domain": [system]` and
    `"rule-set:domestic-domain": [https://223.5.5.5/dns-query#DIRECT, https://1.12.12.12/dns-query#DIRECT]`
  - `dns.fake-ip-filter`: `"rule-set:private-domain"`
- **Why `RULE-SET,domestic-address,DIRECT` omits `no-resolve`**: With the
  split-DNS block above active, uncategorized foreign domains resolve cleanly
  via `#PROXY` DoH (zero leaks, cached by ARC) while uncategorized Chinese
  domains match `domestic-address` and re-resolve via `direct-nameserver`
  (`#DIRECT`) for local CDN IPs. Never leave `domestic-address` without
  `no-resolve` if split DNS is disabled or removed. If lowest first-hit latency
  on uncategorized foreign domains is preferred over catching domains absent
  from `geosite/cn.mrs`, append `,no-resolve` to `domestic-address`.

## Proxy-only QUIC (`UDP/443`) rejection

All baseline proxy tiers run over TCP (`tcp`, `ws`, `xhttp`). Tunneling browser
HTTP/3 (QUIC over `UDP/443`) inside TCP triggers double congestion-control
stalls, bypasses Reality `xtls-rprx-vision` TLS splicing, and floods Cloudflare
XHTTP `packet-up` with POST bursts.

Placing the two `AND,((NETWORK,UDP),(DST-PORT,443),...),REJECT` rules *after*
`WeChat`, `private-*`, `domestic-domain`, and `domestic-address` rejects QUIC
only for proxied traffic while preserving native domestic HTTP/3. Use `REJECT`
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

## Clash Verge Rev merge guardrails

Keep client-specific TUN and controller overrides out of shared remote
subscriptions. Do not put `tun:` blocks (such as Windows PPPoE/dial-up `/1`
route takeovers `tun.route-address: [0.0.0.0/1, 128.0.0.0/1, "::/1", "8000::/1"]`),
`dns.listen:`, or `profile.store-selected` into the served profile. Clash Verge
Rev manages its own `tun:`, DNS listener port, and UI selection state at
runtime; injecting those keys into a multi-user or cross-platform subscription
can conflict with local TUN toggles, DNS port bindings, LAN/WSL2/Docker routes,
or IPv6-disabled hosts. Apply TUN workarounds only in the affected client's
local Profile Enhancement Merge template (or enable Clash Verge's built-in
`strict-route` setting), and note that users who enable Clash Verge Rev's global
DNS Override setting must reconcile it with the profile's `dns:` block.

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
