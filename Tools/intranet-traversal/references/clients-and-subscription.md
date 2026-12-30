# EasyTier clients, Clash/Mihomo TUN coexistence, and private Clash subscription

Reference for Stages 2 and 5 of [../SKILL.md](../SKILL.md).

## EasyTier v2.6.4 `[acl.acl_v1]` schema pitfalls

Verified directly against EasyTier v2.6.4 `acl.proto`, `acl_processor.rs`,
`acl_filter.rs`, and `easytier-core --check-config`:

1. **`protocol` MUST be an integer protobuf enum**:
   - `1` = TCP, `2` = UDP, `3` = ICMP, `4` = ICMPv6, `5` = Any.
   - String values (`"TCP"`, `"tcp"`) **fail** `--check-config`.
   - Standard IP protocol numbers (`6` for TCP, `17` for UDP) pass TOML parsing
     as `i32` but silently fall back to `Unspecified` at runtime and match
     **nothing**.
   - **`0` (`Unspecified`) does NOT mean wildcard** — `rule_matches()` checks
     `rule.protocol != Protocol::Any && rule.protocol != packet_info.protocol`,
     so `protocol = 0` matches nothing. Always use `protocol = 5` for Any.
2. **`ports` and `source_ports` MUST be quoted string arrays**:
   - Valid: `ports = ["22", "21118"]`, `ports = ["8000-8010"]`, `ports = []`
     (empty = all ports).
   - Invalid: `ports = [22, 21118]` fails `--check-config`.
3. **Chains, actions, priority, and CIDRs**:
   - `chain_type`: `1` = Inbound (destined to this node's EasyTier IP), `2` =
     Outbound, `3` = Forward (traversing `[[proxy_network]]`).
   - `default_action` / `action`: `1` = Allow, `2` = Drop.
   - `priority`: `u32` — **higher** number is evaluated **first** (e.g., `200`
     for `trusted-pc` all, `100` for `vps-gateway` allowlist).
   - `source_ips` / `destination_ips`: CIDR strings (e.g. `["10.200.0.10/32"]`).
   - Every node participating in group ACLs must declare all group names and
     shared secrets (`trusted-pc`, `vps-gateway`) under `[[acl.acl_v1.group.declares]]`.
4. **Top-level keys vs. `[flags]`**:
   - Top-level: `instance_name`, `hostname`, `ipv4`, `dhcp`, `listeners`,
     `stun_servers` (NOT under `[flags]`!), `[network_identity]`, `[[peer]]`,
     `[[proxy_network]]`.
   - Under `[flags]`: `dev_name`, `enable_ipv6`, `mtu`, `private_mode`,
     `bind_device`, `proxy_forward_by_system`.
5. **Why the hub omits an `Inbound` default-drop chain**:
   - EasyTier's `outbound_allow_records` expires idle reverse-flow entries after
     `30 s`. On server nodes (`chain_type = 1` Inbound), every client-to-server
     packet matches the explicit Inbound allow rule, so idle SSH sessions stay
     alive. On a gateway hub that initiates outbound TCP connections to nodes,
     an EasyTier `Inbound` default-drop chain would kill idle sessions after
     `30 s`. Instead, configure `[acl.acl_v1.group]` only on the hub and rely on
     Linux kernel `nftables` (`ct state established,related`) for stateful hub
     input/output filtering.

## Linux workstation deployment and Clash/Mihomo TUN coexistence

Use [../assets/client-linux-easytier.toml.template](../assets/client-linux-easytier.toml.template)
and [../assets/systemd/easytier-client.service](../assets/systemd/easytier-client.service).

### Root cause and fix for TUN socket hijacking

When Clash Verge / Mihomo TUN is active on Linux (policy routing `table 2022`),
setting `bind_device = true` causes EasyTier to probe the active default route
and bind `SO_BINDTODEVICE("Mihomo")`, looping VPN traffic into the proxy TUN!

Fix all three pieces together:

1. Set `bind_device = false` in `/etc/easytier/config.toml` (`0600 root:root`).
2. Add physical-NIC `/32` host routes for `<HUB_PUBLIC_IP>` (and `<BACKUP_HUB_IP>`)
   in `easytier-client.service` `ExecStartPre`:
   `ip route replace <HUB_PUBLIC_IP>/32 via <LAN_GATEWAY> dev <PHYS_IFACE>`
   (matched by `ip rule` `lookup main suppress_prefixlength 0` ahead of Mihomo
   `table 2022`).
3. Add `<HUB_PUBLIC_IP>/32` (and `<BACKUP_HUB_IP>/32`) alongside RFC1918/CGNAT
   CIDRs in Clash Verge `Merge.yaml` `tun.route-exclude-address` (see
   [../assets/clash-verge-merge.yaml.template](../assets/clash-verge-merge.yaml.template)).
4. Verify after starting `easytier.service`:
   - `ip route get <HUB_PUBLIC_IP>` returns `dev <PHYS_IFACE>` (not `Mihomo`).
   - `ss -tunap | grep easytier` shows sockets bound to `<NODE_LAN_IP>`, and RPC
     strictly on `127.0.0.1:15888`.
   - `easytier-cli peer` shows `p2p` (`~20 ms`, `0.0%` loss) to the domestic hub.

### Exporting LAN targets via `[[proxy_network]]`

To reach a lab/LAN host (`<LAN_TARGET_IP>/32`) behind a Linux workstation
without touching the LAN router or Docker's `FORWARD DROP` chain:

- Set `proxy_forward_by_system = false` (uses EasyTier's userspace NAT instead
  of kernel forwarding) and `mtu = 1360` (yields TUN MTU `1340`, safely below
  `1480` PMTU / PPPoE / GRE paths).
- Add `[[proxy_network]] cidr = "<LAN_TARGET_IP>/32"` and lock down
  `chain_type = 3` (`Forward`, `default_action = 2`): allow `trusted-pc` with
  `protocol = 5`, and allow `vps-gateway` strictly on `destination_ips = ["<LAN_TARGET_IP>/32"]`,
  `protocol = 1`, `ports = ["2222"]` (or the exact target port).

### Switching Linux RustDesk to the domestic hub

When updating `/root/.config/rustdesk/RustDesk2.toml` and
`~/.config/rustdesk/RustDesk2.toml` (`0600`):

- Stop `rustdesk.service` cleanly first (avoid commands whose own shell argument
  matches `rustdesk` process-killing patterns), set:
  - `rendezvous_server = '<HUB_PUBLIC_IP>:21116'`
  - `[options]` `custom-rendezvous-server = '<HUB_PUBLIC_IP>'`,
    `relay-server = '<HUB_PUBLIC_IP>'`, `key = '<RUSTDESK_PUBKEY>'`,
    `local-ip-addr = '<NODE_LAN_IP>'`, preserving `direct-server = 'Y'` and any
    existing allocator/LD_PRELOAD overrides.
- Restart `rustdesk.service` and confirm registration in the hub's
  `/var/lib/rustdesk-server/db_v2.sqlite3`.

## Windows client and Clash Verge global Merge

1. Render `/path/to/easytier-win.toml` (`0600`) from
   [../assets/client-win-easytier.toml.template](../assets/client-win-easytier.toml.template)
   (`bind_device = false`, domestic `<HUB_PUBLIC_IP>` TCP/UDP `11010` as primary
   `[[peer]]`, `<BACKUP_HUB_IP>` as secondary, `acl_v1` Inbound allowing
   `trusted-pc` all and `vps-gateway` only TCP `21118`).
2. Apply [../assets/clash-verge-merge.yaml.template](../assets/clash-verge-merge.yaml.template)
   to Clash Verge global Merge:
   - Include `tun.endpoint-independent-nat: true` (preserves cone NAT for
     EasyTier/RustDesk UDP hole-punching) and `tun.route-exclude-address`
     covering `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `100.64.0.0/10`,
     `<HUB_PUBLIC_IP>/32`, and `<BACKUP_HUB_IP>/32`.
   - **Never put broad `prepend-rules` (such as `DST-PORT,21118,DIRECT` or
     `IP-CIDR,10.0.0.0/8,DIRECT`) into global Merge**: global `prepend-rules`
     override profile rules, breaking `🏠 内网通道` when the PC is later moved
     off-LAN or testing the mobile profile. Let `route-exclude-address` bypass
     the TUN for LAN/VPN/hub IPs cleanly.
   - **Clash Verge Rev in-memory `config.yaml` cache**: Clash Verge Rev merges
     its in-memory `config.yaml` `tun:` block over `Script.js` / `Merge.yaml`.
     If you edit `config.yaml` or `Script.js` on disk, fully exit Clash Verge
     from the system tray and relaunch it so the updated `route-exclude-address`
     takes effect in the generated `clash-verge.yaml`.

### Switching Windows RustDesk to the self-hosted hub

- **CLI `--option` pitfall (RustDesk v1.5+)**: Calling `rustdesk.exe --option`
  without elevation fails with `Installation and administrative privileges required!`;
  even when elevated, `--option` writes `relay-server` but **silently drops**
  `custom-rendezvous-server` and `key` without error — leaving the service
  registered on public `rs-ny.rustdesk.com` so mobile clients pointing at
  `<HUB_PUBLIC_IP>` get `ID does not exist`.
- **Reliable scripted update (elevated PowerShell)** — or unlock Network
  settings manually in the RustDesk GUI and enter `<HUB_PUBLIC_IP>` +
  `<RUSTDESK_PUBKEY>`:
  1. Stop the Windows service first (`Stop-Service -Name RustDesk -Force`) so
     the running daemon cannot overwrite the file.
  2. Back up and update `%APPDATA%\RustDesk\config\RustDesk2.toml` (and, if
     present, `C:\Windows\ServiceProfiles\LocalService\AppData\Roaming\RustDesk\config\RustDesk2.toml`
     and `C:\Windows\System32\config\systemprofile\AppData\Roaming\RustDesk\config\RustDesk2.toml`):

```toml
rendezvous_server = '<HUB_PUBLIC_IP>:21116'
nat_type = 1
serial = 0
unlock_pin = ''

[options]
custom-rendezvous-server = '<HUB_PUBLIC_IP>'
relay-server = '<HUB_PUBLIC_IP>'
key = '<RUSTDESK_PUBKEY>'
local-ip-addr = '<NODE_LAN_IP>'
approve-mode = 'password'
av1-test = 'Y'
verification-method = 'use-permanent-password'
direct-server = 'Y'
```

  3. Make sure `local-ip-addr` is the real LAN IP (or cleared), never a stale
     previous subnet or Clash TUN's `198.18.0.1` — otherwise same-LAN ID lookups
     return an unreachable local IP.
  4. Start the service (`Start-Service -Name RustDesk`), verify the persisted
     `RustDesk2.toml`, and confirm `update_pk <CLIENT_ID>` appears in the hub's
     `journalctl -u rustdesk-hbbs` with the workstation's real public IP.

## Stage 5: Clash subscription integration (isolated overlay vs. trusted small-group merge)

### Option A (default): Isolated personal overlay on a multi-user subscription server

When extending an existing HTTPS subscription host (`<SUB_DOMAIN>`, e.g. from
`build-vps`) that serves multiple untrusted or external users:

1. Store the personal profile separately (e.g.
   `/etc/subscription-proxy/clash-personal-intranet.yaml`, `0600 root:root`),
   exposed to a `DynamicUser=yes` service via a systemd drop-in:

```ini
[Service]
LoadCredential=personal_intranet_profile:/etc/subscription-proxy/clash-personal-intranet.yaml
```

2. Generate a separate 32-char URL-safe `<PRIVATE_SUB_TOKEN>`, route it with
   `hmac.compare_digest` in the subscription handler, and keep the shared
   subscription path and file **100% untouched** (zero intranet rules or personal
   nodes leaked to other users; wrong token returns `404`).
3. Support `?mode=pc` in the handler to swap only the `🏠 内网通道` group order:
   - Default (mobile/iPad): `[Domestic-Intranet, <BACKUP_PROXY>, DIRECT]`
   - `?mode=pc` (desktop/laptop with local EasyTier): `[DIRECT, Domestic-Intranet, <BACKUP_PROXY>]`
4. Set unquoted ASCII response headers (`Content-Disposition: attachment; filename=<PROFILE_NAME>.yaml`,
   `Profile-Title: <PROFILE_NAME>`), preserve `GET`/`HEAD` + gzip, and validate
   both rendered variants with `mihomo -t` before restarting the server.

### Option B (optional): Merging directly into the main subscription for a trusted small group

When the existing subscription already serves only 1–2 tightly trusted personal
or family users who share the same YAML (and the user explicitly prefers not to
maintain a second subscription URL):

1. **Confirm the security boundary first**: Every holder of the main URL will
   receive the `<DOMESTIC_INTRA_PROXY>` Reality credentials and see the intranet
   CIDRs/rules. Normal public browsing for other users in `PROXY` is completely
   unaffected because the intranet rules match only `<VPN_SUBNET_CIDR>` and
   `<LAN_TARGET_IP>/32`, and endpoint services remain protected by their own
   SSH keys, RustDesk passwords, or API tokens.
2. **Merge cleanly without regressions**:
   - Back up `/etc/racknerd-subscription/clash.yaml` (`0600`) first.
   - Keep all existing user proxies, `PROXY` group members, and **every**
     existing `IP-CIDR6` direct rule for the VPS's IPv6 addresses.
   - Append `<DOMESTIC_INTRA_PROXY>` to `proxies`, insert `🏠 内网通道` right
     after `PROXY` in `proxy-groups`, and place the hub `/32` direct rules,
     intranet CIDR rules, and RustDesk/STUN/EasyTier port bypasses ahead of
     `RULE-SET,private-address,DIRECT,no-resolve`.
3. **Add `?mode=pc` support to the main `ProfileCache`**: Pre-render `_raw_pc`
   and `_gzip_pc` on mtime reload by running `_render_pc_intranet_yaml(raw)`
   inside a `try / except OSError` fallback (so non-intranet profiles keep
   working untouched), and pass `pc_mode=(mode_val == 'pc')` for both the main
   and optional private endpoints.
4. **Keep SSOT sync aligned**: Update the backup hub's `sync-intranet-acl.py`
   to validate and sync intranet rules in the main `clash.yaml` (preserving
   allowed trusted co-users) alongside any optional backup private profile.

### Required proxy, DNS, and rule ordering

```yaml
proxies:
  - name: Domestic-Intranet
    type: vless
    server: <HUB_PUBLIC_IP>
    port: 24443
    uuid: <VLESS_UUID>
    network: tcp
    tls: true
    udp: false
    flow: xtls-rprx-vision
    servername: <REALITY_SNI>
    client-fingerprint: chrome
    reality-opts:
      public-key: <REALITY_PUBLIC_KEY>
      short-id: <REALITY_SHORT_ID>

proxy-groups:
  - name: 🏠 内网通道
    type: select
    proxies:
      - Domestic-Intranet
      - <BACKUP_PROXY>
      - DIRECT

dns:
  fake-ip-filter:
    - "+.rustdesk.com"
    - "stun.*.*"
    - "+.stun.*.*"
    - "stun.*.*.*"
  nameserver-policy:
    "+.rustdesk.com": ["https://223.5.5.5/dns-query#DIRECT"]
    "stun.*.*": ["https://223.5.5.5/dns-query#DIRECT"]

rules:
  # 1. Always bypass proxy for hub public IPs first (anti-loop)
  - IP-CIDR,<HUB_PUBLIC_IP>/32,DIRECT,no-resolve
  - IP-CIDR,<BACKUP_HUB_IP>/32,DIRECT,no-resolve
  # 2. SSOT intranet CIDRs MUST appear BEFORE DST-PORT 21118 DIRECT and private-address!
  - IP-CIDR,<VPN_SUBNET_CIDR>,🏠 内网通道,no-resolve
  - IP-CIDR,<LAN_TARGET_IP>/32,🏠 内网通道,no-resolve
  # 3. Direct P2P signaling for RustDesk / EasyTier / STUN (public destinations only)
  - DOMAIN-SUFFIX,rustdesk.com,DIRECT
  - DOMAIN-KEYWORD,stun,DIRECT
  - DST-PORT,11010,DIRECT
  - DST-PORT,11012,DIRECT
  - DST-PORT,21115,DIRECT
  - DST-PORT,21116,DIRECT
  - DST-PORT,21117,DIRECT
  - DST-PORT,21118,DIRECT
  - DST-PORT,21119,DIRECT
  - DST-PORT,3478,DIRECT
  # 4. Existing private-address & regional split rules follow below...
```

### Mobile app notes (Android / iOS)

- **Android (Clash Meta / FlClash + RustDesk)**: Import the default mobile
  subscription URL so browsers and SSH apps reach `<NODE_VPN_IP>` and
  `<LAN_TARGET_IP>` via `🏠 内网通道` (`Domestic-Intranet`) automatically. In
  Clash per-app proxy settings, add RustDesk to the bypass/exclude list when
  connecting by RustDesk ID through direct `<HUB_PUBLIC_IP>` `hbbs`/`hbbr` so
  UDP `21116` hole-punching avoids TUN overhead.
- **iOS (Stash / Shadowrocket)**: Import the default mobile subscription URL;
  the top `IP-CIDR,<HUB_PUBLIC_IP>/32,DIRECT,no-resolve` and port rules keep
  RustDesk signaling direct while routing intranet CIDRs through
  `Domestic-Intranet`.
