---
name: intranet-traversal
description: Deploy and maintain a hybrid domestic/overseas intranet-traversal stack combining EasyTier v2.6+ mesh networking (with acl_v1 group isolation and Clash/Mihomo TUN coexistence), a kernel-locked zero-public-egress Xray VLESS Reality jump server (static anycast dest, Xray v26 finalRules anti-SSRF, nftables meta skuid egress lock), optional multi-tenant overseas proxy-VPS failover with user-scoped 3-layer isolation and zero-blind-spot nftables traffic/relay accounting, native RustDesk hbbs/hbbr (-k _ enforced keypair and zero-downtime migration), SSOT whitelist automation, and Clash subscription integration (isolated overlay or trusted small-group merge with ?mode=pc). Use when building or operating remote access to private LAN/workstation services (SSH, RustDesk, internal web UIs) across domestic and mobile networks; do not use for overseas public-egress proxy VPS provisioning (use build-vps) or X11/VNC desktop server setup (use linux-vnc-remote-control).
---

# Intranet Traversal

Deploy a least-privilege, low-latency intranet gateway that bridges mobile and
desktop clients into private workstations and proxied LAN targets without
exposing public internet egress on the domestic hub or polluting shared proxy
subscriptions.

## Inputs and secret hygiene

Collect only missing inputs: hub provider and `<HUB_PUBLIC_IP>`, optional
`<BACKUP_HUB_IP>`, `<SSH_ALIAS>`, virtual mesh CIDR (`<VPN_SUBNET_CIDR>`, e.g.
`10.100.0.0/24`), hub and workstation virtual IPs (`<HUB_VPN_IP>`,
`<NODE_VPN_IP>`), LAN subnet-proxy CIDRs (`<LAN_TARGET_IP>/32`), allowed TCP
ports per target, whether a shared Clash subscription host (`<SUB_DOMAIN>`)
already exists, and whether an existing RustDesk `id_ed25519` keypair should be
migrated.

- Keep all secrets (`<NETWORK_NAME>`, `<NETWORK_SECRET>`, `<GROUP_SECRET_PC>`,
  `<GROUP_SECRET_VPS>`, `<VLESS_UUID>`, Reality private/public keys,
  `<REALITY_SHORT_ID>`, `<PRIVATE_SUB_TOKEN>`, `<RUSTDESK_PUBKEY>`) in an
  external mode `700` directory with a mode `600` JSON ledger outside version
  control.
- Never write real IPs, domains, credentials, UUIDs, tokens, or personal paths
  into reusable templates or shared documentation.
- Preserve existing services, firewall tables, and shared user subscriptions on
  multi-tenant hosts. Never grant intranet access to unrelated proxy accounts.

## Architecture decision: domestic hub vs. overseas relay

Cross-border links frequently throttle or drop UDP signaling and inflate tunnel
RTT. Placing the EasyTier signaling/mesh hub, native RustDesk `hbbs`/`hbbr`, and
a **zero-public-egress** Xray Reality intranet jump on a low-latency domestic
cloud VM (for example, a 2C2G China mainland ECS on a CDT 20 GB/mo free egress
tier) dramatically improves convergence and responsiveness while staying
strictly compliant (zero public internet forwarding):

- **PC-to-PC convergence**: Direct P2P settles in `<5 s` at `~4 ms` steady-state
  (vs. multi-hop `~1000 ms` startup relay and `28–69 ms` jittery P2P via an
  overseas hub).
- **Mobile/remote proxied web & SSH**: `~100–130 ms` via a domestic intranet
  jump vs. `550–940 ms` over an overseas relay (`5–8x` faster).
- **RustDesk signaling**: `0%` loss at `~20 ms` on domestic `UDP 21116` vs.
  severe or `100%` cross-border UDP loss on overseas relays.

Keep an optional overseas hub (`<BACKUP_HUB_IP>`) as a secondary EasyTier peer
and Clash failover tier. When co-locating that backup hub on a multi-tenant
proxy VPS (`build-vps`), enforce 3-layer user-scoped isolation (Hysteria2
`auth.id`, Xray `user` — never `inboundTag` on shared inbounds — plus an
independent `nftables` guard at `priority filter + 10`) and deploy kernel-level
traffic-direction accounting to detect accidental EasyTier relaying. Full
anonymized benchmark numbers, port tables, and backup-VPS hardening live in
[references/hub-and-security.md](references/hub-and-security.md).

## Six-stage workflow

### 1. Provision and harden the domestic hub

Follow [references/hub-and-security.md](references/hub-and-security.md):

1. Generate a dedicated Ed25519 SSH key (`600`), install only the public key,
   add `<SSH_ALIAS>` to `~/.ssh/config`, and verify a fresh `BatchMode=yes`
   key-only login before disabling passwords.
2. Deploy `/etc/ssh/sshd_config.d/99-hardening.conf` (`PasswordAuthentication no`,
   `KbdInteractiveAuthentication no`, `PermitRootLogin prohibit-password`,
   `ClientAliveInterval 30`, `UseDNS no`, `MaxStartups 10:30:60`), verify with
   `sshd -T`, reload SSH, and confirm a password-only probe is rejected.
3. Persist `tcp_bbr` + `fq`, keep `net.ipv4.ip_forward = 0` and
   `net.ipv6.conf.all.forwarding = 0` (no kernel IP routing between NICs), confirm
   NTP sync, and add a 1 GiB swapfile if `Swap` is zero.
4. Open only the required inbound ports in the cloud Security Group:
   `22/tcp`, `11010/tcp`, `11010/udp`, `11012/tcp`, `21115/tcp`, `21116/tcp`,
   `21116/udp`, `21117/tcp`, and `<XRAY_PORT>/tcp` (default `24443`). Do not
   expose `15888` (RPC), `21118`, or `21119`.

### 2. Deploy EasyTier v2.6+ mesh hub and client nodes

Follow [references/clients-and-subscription.md](references/clients-and-subscription.md)
and stage the templates in [assets/hub-easytier.toml.template](assets/hub-easytier.toml.template),
[assets/client-linux-easytier.toml.template](assets/client-linux-easytier.toml.template),
[assets/client-win-easytier.toml.template](assets/client-win-easytier.toml.template),
[assets/systemd/easytier-hub.service](assets/systemd/easytier-hub.service), and
[assets/systemd/easytier-client.service](assets/systemd/easytier-client.service).

Critical EasyTier v2.6.4 invariants:

- **`[acl.acl_v1]` schema**: `protocol` MUST be an integer protobuf enum
  (`1=TCP`, `2=UDP`, `3=ICMP`, `4=ICMPv6`, `5=Any`) — strings like `"TCP"` fail
  `--check-config`, IP numbers like `6` silently fail to match, and `0`
  (`Unspecified`) matches **nothing**. `ports` and `source_ports` MUST be quoted
  strings (`["22", "21118"]`), never bare integers. `priority` evaluates higher
  numbers first.
- **Hub config**: Bind `--rpc-portal 127.0.0.1:15888`, set `mtu = 1360`,
  `enable_ipv6 = false`, `private_mode = true`, and declare both `trusted-pc`
  and `vps-gateway` under `[acl.acl_v1.group]` (`members = ["vps-gateway"]` with
  no hub-side `Inbound` default-drop chain, avoiding EasyTier's 30 s
  `outbound_allow_records` idle timeout on hub-initiated sessions; kernel
  `nftables` handles stateful hub enforcement).
- **Linux workstation + Clash/Mihomo TUN coexistence**: Keep
  `bind_device = false` (under Linux TUN policy routing, `bind_device = true`
  can bind sockets to the `Mihomo` TUN device), add physical-NIC `/32` host
  routes via `ExecStartPre` in `easytier-client.service`, and mirror those hub
  `/32`s in [assets/clash-verge-merge.yaml.template](assets/clash-verge-merge.yaml.template)
  `tun.route-exclude-address`.
- **LAN subnet proxy**: Keep `proxy_forward_by_system = false` on exported
  `[[proxy_network]]` CIDRs so Docker `FORWARD DROP` and asymmetric LAN return
  routes never break forwarding, and restrict `chain_type = 3` (Forward) to
  explicit `vps-gateway` IP/port rules.

Always validate every rendered config with `easytier-core --check-config -c <file>`
before starting or restarting the unit.

### 3. Deploy zero-public-egress Xray Reality jump and `nftables` guard

Use [scripts/sync-intranet-acl.py](scripts/sync-intranet-acl.py) with
[assets/whitelist.yaml.template](assets/whitelist.yaml.template) and
[assets/systemd/xray-intranet.service](assets/systemd/xray-intranet.service)
(details in [references/hub-and-security.md](references/hub-and-security.md)):

1. Install standalone `xray` (`v26+`) at `/usr/local/bin/xray`, create system
   user `xray-intranet` and `/etc/xray-intranet` (`750 root:xray-intranet`),
   and seed `/etc/xray-intranet/config.json` (`0640 root:xray-intranet`) once
   with a fresh UUID, Reality X25519 private key, and 8-byte hex `shortId`
   (saving client values to the external mode `600` ledger; `sync-intranet-acl.py`
   reads and preserves those existing secrets on every run rather than rotating
   them).
2. Populate `/etc/intranet-gateway/whitelist.yaml` from the template using a
   **static literal anycast IPv4** for `reality_dest` (for example,
   `223.6.6.6:443` with `reality_sni: dns.alidns.com` on China mainland hubs).
   Never point `reality_dest` at a CDN hostname whose DNS rotates out of the
   kernel egress allowlist. Install and enable `xray-intranet.service` and
   `intranet-guard.service` (unit snippet in
   [references/hub-and-security.md](references/hub-and-security.md)) before the
   first apply.
3. Run `sync-intranet-acl.py --dry-run`, then execute without `--dry-run` to
   render and validate:
   - **Xray fail-closed config**: `blocked` (`blackhole`) outbound at index `0`;
     `direct-easytier` (`freedom`, `domainStrategy: "AsIs"`) with explicit
     `settings.finalRules` allowing ONLY the sorted SSOT `/32` targets followed
     by `{"action": "block"}` (required on Xray v26+, which otherwise
     blackholes private-IP targets via built-in anti-SSRF); routing rules
     matching exact SSOT IP+port+TCP pairs to `direct-easytier` and a catch-all
     `tcp,udp -> blocked`.
   - **Kernel `nftables` guard**: `input` default `drop` with anti-loop drop on
     `iifname "easytier0"` for all hub service ports; `forward` default `drop`;
     `output` locking `meta skuid "xray-intranet"` strictly to `easytier0`
     whitelisted targets plus the exact `/32` `@reality_dest_allow` TCP `443`
     (no `lo:53` DNS loophole when `reality_dest` is a literal IP, rejecting
     all other egress with `[XRAY-PUB-DENY]`); atomic `flush set` before
     repopulating sets so removed entries never linger.
4. Re-run `sync-intranet-acl.py` immediately and confirm zero changes and zero
   service restarts (idempotency check). Run unit tests via
   `python3 -m unittest discover -s scripts -v` ([scripts/test_sync_intranet_acl.py](scripts/test_sync_intranet_acl.py))
   after any script edit.

### 4. Deploy native RustDesk `hbbs` and `hbbr` (default on our hub server)

By default, co-locate both RustDesk `hbbs` (ID/rendezvous) and `hbbr` (relay)
directly on our own domestic hub server so every desktop and mobile client
avoids public overseas `rs-*.rustdesk.com` UDP loss and falls back cleanly to a
low-latency domestic relay when cellular symmetric NAT blocks P2P.

Follow [references/hub-and-security.md](references/hub-and-security.md) with
[assets/systemd/rustdesk-hbbs.service](assets/systemd/rustdesk-hbbs.service)
and [assets/systemd/rustdesk-hbbr.service](assets/systemd/rustdesk-hbbr.service):

1. Install official native `hbbs` and `hbbr` binaries (`1.1.16+`) to
   `/usr/local/bin/` under unprivileged user `rustdesk-srv` with working
   directory `/var/lib/rustdesk-server` (`700`) and `UMask=0077`.
2. Enforce key authentication (`-k _`) on both daemons (`hbbs -r <HUB_PUBLIC_IP>:21117 -k _`,
   `hbbr -k _`). If migrating from an earlier host, copy `id_ed25519` (`600`)
   and `id_ed25519.pub` (`644`) before first start so existing clients keep the
   exact same `<RUSTDESK_PUBKEY>`.
3. Verify both daemons load the expected key and listen on TCP `21115/21116/21117`
   and UDP `21116`. Point Linux/Windows/mobile RustDesk clients to
   `<HUB_PUBLIC_IP>` (ID + Relay) and `<RUSTDESK_PUBKEY>` — on Windows RustDesk
   v1.5+, stop `RustDesk` service and write `RustDesk2.toml` directly (or unlock
   Network settings in GUI) instead of using `rustdesk.exe --option`, which
   silently drops `custom-rendezvous-server` and `key` (see
   [references/clients-and-subscription.md](references/clients-and-subscription.md)).
   Confirm client registration in hub `journalctl -u rustdesk-hbbs` (`update_pk
   <CLIENT_ID>` from the client's real public IP, not a proxy VPS IP).

### 5. Mount Clash subscription integration (isolated overlay or trusted merge)

Follow [references/clients-and-subscription.md](references/clients-and-subscription.md):

- **Default (multi-tenant subscription hosts)**: Serve the intranet profile from
  a separate high-entropy token path (`hmac.compare_digest` matching) backed by
  a dedicated mode `600` file mounted via systemd `LoadCredential` drop-in.
  Never inject intranet CIDRs or private proxies into a shared multi-user
  subscription with untrusted users.
- **Optional trusted small-group merge**: Only when the existing subscription is
  strictly limited to trusted personal/family members (for example, 1–2 users
  who already share the same YAML), you may merge `<DOMESTIC_INTRA_PROXY>`,
  `🏠 内网通道`, and the intranet rules directly into the main `clash.yaml`,
  preserve all existing IPv6 direct rules, and enable `?mode=pc` in the main
  `ProfileCache` (gracefully falling back if `🏠 内网通道` is absent). Confirm
  with the user first because every holder of the main URL receives the domestic
  Reality credentials and intranet CIDRs.
- Include the domestic VLESS Reality proxy (`flow: xtls-rprx-vision`,
  `udp: false`, matching `servername`/`public-key`/`short-id`), an optional
  overseas backup tier, and group `🏠 内网通道`:
  - Default (mobile/iPad): `[<DOMESTIC_INTRA_PROXY>, <BACKUP_PROXY>, DIRECT]`
  - `?mode=pc` query variant: `[DIRECT, <DOMESTIC_INTRA_PROXY>, <BACKUP_PROXY>]`
- Order top `rules:` strictly before `private-address`:
  1. `IP-CIDR,<HUB_PUBLIC_IP>/32,DIRECT,no-resolve` (and `<BACKUP_HUB_IP>/32`)
  2. SSOT intranet CIDRs (`<VPN_SUBNET_CIDR>`, `<LAN_TARGET_IP>/32`) → `🏠 内网通道`
  3. RustDesk/STUN domains and ports (`11010,11012,21115-21119,3478`) → `DIRECT`
     (placed **after** the intranet CIDRs so mobile RustDesk traffic to
     `<NODE_VPN_IP>:21118` still enters `🏠 内网通道`!)
- On Windows Clash Verge, keep global Merge to `tun.route-exclude-address`
  (see [assets/clash-verge-merge.yaml.template](assets/clash-verge-merge.yaml.template));
  never add broad `prepend-rules` that shadow `10.x` or port `21118`. On
  Android Clash, bypass the RustDesk app when using direct `hbbs`/`hbbr`.

### 6. End-to-end verification and day-2 operations

Run the verification suite in [references/hub-and-security.md](references/hub-and-security.md)
before declaring completion:

- **Direct physical-NIC SG & UDP probe**: Confirm every hub port (`22`, `11010`,
  `11012`, `21115`, `21116`, `21117`, `<XRAY_PORT>`) is open from a client's
  physical NIC (bypassing TUN) and send 20 UDP `21116` `RegisterPeer` packets
  verifying `0%` loss and `RegisterPeerResponse(request_pk=true)`.
- **SSH & anti-loop**: Confirm `BatchMode=yes` key login succeeds, password-only
  login fails with `Permission denied (publickey)`, and probes from a mesh node
  to `<HUB_VPN_IP>:{22,11010,21116,<XRAY_PORT>}` are dropped (`[ET-IN-LOOP-DENY]`).
- **Live isolated Mihomo E2E**: Download the actual live subscription URL,
  validate both default and `?mode=pc` with `mihomo -t`, spin up an isolated
  ephemeral SOCKS5 instance (killed immediately after), and verify:
  - Every whitelisted target returns real application data (SSH banner, HTTP
    `200`, or RustDesk handshake) through the domestic proxy.
  - Non-whitelisted ports, loopback (`127.0.0.1:22`), hub VPN IP
    (`<HUB_VPN_IP>:22`), and **public internet targets** (`1.1.1.1:80`,
    `223.5.5.5:443`, a public HTTP host, and even `<REALITY_DEST_IP>:443` /
    `<REALITY_SNI>:443`) are all rejected (proving zero public egress at both
    Xray routing and kernel `meta skuid` layers).
- **Hygiene, accounting & regression**: Confirm shared subscriptions (unless
  explicitly merged for a trusted small group) are unchanged, secret files are
  mode `600`, no secrets leaked into world-readable files, and—on bandwidth-capped
  overseas backup gateways—kernel `nftables` traffic-direction accounting
  (`priority filter + 20`, reconciling `~98–99%` against `/proc/net/dev eth0`
  and tracking `eth0(easytier) - easytier0(TUN)` for unintended relay traffic)
  is active with `0` unattributed leaks.

For onboarding additional client desktops or roaming laptops, adding/removing
ports, auditing full-egress traffic & accidental EasyTier relays, rotating
credentials, migrating expiring annual VMs without breaking client keys, or
tearing down a staging hub, use
[references/operations-and-migration.md](references/operations-and-migration.md).
