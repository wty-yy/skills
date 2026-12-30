# Hub provisioning, zero-public-egress Xray Reality, nftables, and RustDesk

Reference for Stages 1, 3, 4, and 6 of [../SKILL.md](../SKILL.md).

## Overseas vs. domestic hub benchmarks (anonymized)

Observed before/after measurements comparing an overseas relay hub against a
domestic mainland cloud hub (2C2G VM, CDT 20 GB/mo free tier, same workstation
and mobile clients):

| Metric | Overseas hub | Domestic mainland hub |
| --- | --- | --- |
| Startup convergence (5 s after PC launch) | Multi-hop relay (`~1000 ms`) | Direct `p2p` (`~4 ms`, `<5 s`) |
| First-round PC-to-PC ping after startup | `567 -> 207 -> 89 ms` (avg `~287 ms`) | `7 / 22 / 3 ms` (avg `~10 ms`, `0%` loss) |
| Steady-state PC-to-PC P2P latency | `28–69 ms` (spikes to `~193 ms`) | Steady `~4 ms` |
| Hub coordination / relay backbone RTT | `200–314 ms` | `~20–31 ms` (`udp,tcp`, `0%` loss) |
| Mobile/remote proxied web & SSH | `550–940 ms` | `100–130 ms` (`5–8x` faster) |
| RustDesk `UDP 21116` signaling | Severe / `100%` cross-border loss | `0%` loss (`~20 ms`, 20/20 probes) |

## Stage 1: Hub hardening and cloud Security Group

### Cloud Security Group inbound table

| Port / Proto | Service | Notes |
| --- | --- | --- |
| `22/tcp` | OpenSSH | Key-only; rate-limited in guest `nftables` |
| `11010/tcp` | EasyTier TCP listener | Primary mesh signaling & fallback tunnel |
| `11010/udp` | EasyTier UDP listener | Low-latency P2P / hole-punch coordination |
| `11012/tcp` | EasyTier WSS listener | Firewall-friendly WebSocket TLS fallback |
| `21115/tcp` | RustDesk `hbbs` NAT test | NAT type probing |
| `21116/tcp` | RustDesk `hbbs` ID/TCP | Peer registration & hole-punch signaling |
| `21116/udp` | RustDesk `hbbs` heartbeat | Peer keepalive & `RegisterPeer` |
| `21117/tcp` | RustDesk `hbbr` relay | Encrypted relay fallback when P2P fails |
| `24443/tcp` | Xray VLESS Reality | Pure-intranet mobile/remote jump (`<XRAY_PORT>`) |

Do **not** open `15888/tcp` (EasyTier localhost RPC), `21118/tcp` (`hbbs` WebSocket),
or `21119/tcp` (`hbbr` WebSocket) in the cloud Security Group or guest `nftables`.

### Key-only SSH hardening

1. Generate `/path/to/.ssh/<KEY_NAME>` (`ssh-keygen -t ed25519 -N ""`), add the
   host alias to `~/.ssh/config`, deploy only `<KEY_NAME>.pub` to
   `/root/.ssh/authorized_keys` (`700`/`600`), and verify a fresh non-multiplexed
   `ssh -o BatchMode=yes <SSH_ALIAS> true` before editing `sshd`.
2. Inspect `/etc/ssh/sshd_config` and `/etc/ssh/sshd_config.d/`. Because OpenSSH
   uses **first-match-wins**, ensure no earlier cloud-init drop-in overrides
   `/etc/ssh/sshd_config.d/99-hardening.conf`:

```sshdconfig
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin prohibit-password
ClientAliveInterval 30
ClientAliveCountMax 3
UseDNS no
MaxStartups 10:30:60
```

3. Validate and reload:

```bash
sshd -t
systemctl reload ssh
sshd -T | grep -E '^(passwordauthentication|kbdinteractiveauthentication|permitrootlogin|clientaliveinterval|usedns|maxstartups) '
```

4. Confirm rejection from the client:

```bash
ssh -o BatchMode=no -o PubkeyAuthentication=no -o PreferredAuthentications=password \
  -o NumberOfPasswordPrompts=1 root@<HUB_PUBLIC_IP> true
# Expected: Permission denied (publickey).
```

### Kernel tuning, NTP, and swap

```bash
modprobe tcp_bbr
echo "tcp_bbr" > /etc/modules-load.d/bbr.conf
cat <<'EOF' > /etc/sysctl.d/99-intranet-tuning.conf
net.core.default_qdisc = fq
net.ipv4.tcp_congestion_control = bbr
net.ipv4.ip_forward = 0
net.ipv6.conf.all.forwarding = 0
vm.swappiness = 10
EOF
sysctl --system
timedatectl status
```

Keeping `ip_forward = 0` ensures the kernel never routes packets between the
public NIC and `easytier0`. If `free -m` reports `Swap: 0`, allocate a 1 GiB
swapfile (`fallocate -l 1G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile`
plus `/swapfile none swap sw 0 0` in `/etc/fstab`).

## Stage 3: Zero-public-egress Xray VLESS Reality and `nftables`

### Staging the binary, unprivileged user, and initial seed

```bash
# Install Xray v26+ (amd64) to /usr/local/bin/xray (0755)
/usr/local/bin/xray version
useradd --system --no-create-home --shell /usr/sbin/nologin xray-intranet
install -d -m 750 -o root -g xray-intranet /etc/xray-intranet
install -d -m 755 /etc/intranet-gateway /etc/nftables.d
```

Because `sync-intranet-acl.py` intentionally refuses to invent or silently
rotate Reality credentials on re-runs, seed `/etc/xray-intranet/config.json`
once on a fresh hub and record the UUID, client public key (labelled `Password:`
in Xray v26 `x25519` output), and `shortId` in the external mode `600` secret
ledger:

```bash
UUID="$(/usr/local/bin/xray uuid)"
/usr/local/bin/xray x25519            # Record PrivateKey (server) and Password/Public key (client)
SHORT_ID="$(openssl rand -hex 8)"

umask 027
cat <<EOF > /etc/xray-intranet/config.json
{
  "inbounds": [
    {
      "settings": { "clients": [{ "id": "${UUID}" }] },
      "streamSettings": {
        "realitySettings": {
          "privateKey": "<REALITY_PRIVATE_KEY>",
          "shortIds": ["${SHORT_ID}"]
        }
      }
    }
  ]
}
EOF
chown root:xray-intranet /etc/xray-intranet/config.json
chmod 0640 /etc/xray-intranet/config.json
```

Install [../assets/systemd/xray-intranet.service](../assets/systemd/xray-intranet.service)
and `/etc/systemd/system/intranet-guard.service` before running
`sync-intranet-acl.py` without `--no-systemd`:

```ini
[Unit]
Description=Intranet hub nftables guard (zero-public-egress & anti-loop)
After=network-online.target
Wants=network-online.target

[Service]
Type=oneshot
RemainAfterExit=yes
ExecStart=/usr/sbin/nft -f /etc/nftables.d/intranet-guard.nft
ExecReload=/usr/sbin/nft -f /etc/nftables.d/intranet-guard.nft
ExecStop=/usr/sbin/nft delete table inet intranet_guard

[Install]
WantedBy=multi-user.target
```

```bash
systemctl daemon-reload
systemctl enable intranet-guard.service xray-intranet.service
```

### Three critical Xray v26 + Reality invariants

1. **Xray v26 built-in anti-SSRF blackhole (`finalRules`)**: Starting with Xray
   v26, `freedom` outbounds block private/RFC1918 destinations dialed from proxy
   inbounds (`blocked target: tcp:<NODE_VPN_IP>:22, blackholing connection`)
   unless `settings.finalRules` explicitly allows them. Always generate
   `direct-easytier.settings.finalRules` from the SSOT whitelist:

```json
{
  "tag": "direct-easytier",
  "protocol": "freedom",
  "settings": {
    "domainStrategy": "AsIs",
    "finalRules": [
      { "action": "allow", "ip": ["10.100.0.101/32", "10.100.0.200/32", "10.200.0.10/32"] },
      { "action": "block" }
    ]
  }
}
```

2. **Fail-closed outbound order and routing**: Place `{"tag": "blocked", "protocol": "blackhole"}`
   at `outbounds[0]`, set `routing.domainStrategy = "AsIs"`, emit explicit
   `ip + port + network: "tcp"` rules to `direct-easytier`, and terminate with a
   catch-all `{"network": "tcp,udp", "outboundTag": "blocked"}`.
3. **Static literal anycast IPv4 for `realitySettings.dest`**: Never use a CDN
   hostname (e.g. a mirror CDN) as `reality_dest` when `xray-intranet` egress is
   kernel-locked — CDN DNS rotates within minutes, causing `nftables` to reject
   Reality's outbound TLS probe (`[XRAY-PUB-DENY]`) and RST every client.
   Instead, pin a permanent static anycast TLS 1.3 + H2 IPv4 literal — for
   China mainland hubs, AliDNS public anycast **`223.6.6.6:443`** with
   `serverNames: ["dns.alidns.com"]` requires zero DNS lookup, keeps
   `223.5.5.5:443` outside the allowlist, and lets `nftables` drop the `lo:53`
   DNS exception completely.

### Kernel `nftables` guard and atomic `flush set` hygiene

[../scripts/sync-intranet-acl.py](../scripts/sync-intranet-acl.py) renders both
`/etc/xray-intranet/config.json` and `/etc/nftables.d/intranet-guard.nft` from
`/etc/intranet-gateway/whitelist.yaml` (see
[../assets/whitelist.yaml.template](../assets/whitelist.yaml.template)) and
enforces:

- **`input` (`policy drop`)**: Allows `lo`, `established,related`, rate-limited
  ICMP, VPC DHCP (`udp sport 67 dport 68`), rate-limited SSH, and the declared
  hub TCP/UDP service ports on external interfaces. On `iifname "easytier0"`,
  allows only `established,related` and rate-limited ICMP, and explicitly drops
  all hub service ports (`[ET-IN-LOOP-DENY]`) plus catch-all (`[ET-IN-DENY]`).
- **`forward` (`policy drop`)**: Drops all forwarded traffic unconditionally.
- **`output` (`policy accept`)**:
  - `ct state established,related accept` first (allows `xray-intranet` to reply
    to inbound `:24443` client sockets).
  - **Zero-public-egress lock**: For `meta skuid "xray-intranet"`:
    - Allows only `tcp dport 443 ip daddr @reality_dest_allow` (exact `/32`
      literal Reality `dest`, e.g. `{ 223.6.6.6 }`, for TLS handshake probing;
      note Xray routing still blocks clients from proxying to `<REALITY_DEST_IP>:443`).
    - Rejects any other non-`easytier0` egress with log prefix `[XRAY-PUB-DENY] `
      and `reject with icmpx admin-prohibited`.
  - **Intranet allowlist**: On `oifname "easytier0"`, allows only
    `ip daddr . tcp dport @intranet_tcp_allow`, `@intranet_udp_allow`, and
    rate-limited ICMP `echo-request`; logs `[ET-OUT-DENY] ` and rejects all else.
- **Atomic `flush set`**: Every reload flushes `@intranet_tcp_allow`,
  `@intranet_udp_allow`, and `@reality_dest_allow` before repopulating them,
  preventing stale IPs/ports from surviving edits in `nft -f`.

Deploy and verify idempotency:

```bash
python3 /usr/local/sbin/sync-intranet-acl.py --dry-run
python3 /usr/local/sbin/sync-intranet-acl.py
# Second run must report zero changes and leave PIDs untouched:
python3 /usr/local/sbin/sync-intranet-acl.py
```

## Stage 4: Native RustDesk `hbbs` and `hbbr` (default on our hub, with zero-downtime key migration)

**Default policy**: Always deploy both `hbbs` (ID/rendezvous) and `hbbr` (relay)
directly on our own domestic hub server (`<HUB_PUBLIC_IP>`) alongside EasyTier
and the zero-public-egress Xray jump server, rather than relying on public
overseas `rs-*.rustdesk.com` servers.

1. Extract official `rustdesk-server` `1.1.16+` (`hbbs` and `hbbr` only) to
   `/usr/local/bin/` (`0755`).
2. Create the unprivileged account and data directory:

```bash
useradd --system --no-create-home --shell /usr/sbin/nologin rustdesk-srv
install -d -m 700 -o rustdesk-srv -g rustdesk-srv /var/lib/rustdesk-server
```

3. **Migrating an existing keypair** (before first start so clients keep the
   exact same `<RUSTDESK_PUBKEY>`): stream `/var/lib/rustdesk-server/id_ed25519`
   (`0600 rustdesk-srv:rustdesk-srv`) and `id_ed25519.pub` (`0644`) via SSH
   stdin under `umask 077`, and immediately wipe any local temporary staging
   directory.
4. Install [../assets/systemd/rustdesk-hbbs.service](../assets/systemd/rustdesk-hbbs.service)
   (`ExecStart=/usr/local/bin/hbbs -r <HUB_PUBLIC_IP>:21117 -k _`) and
   [../assets/systemd/rustdesk-hbbr.service](../assets/systemd/rustdesk-hbbr.service)
   (`ExecStart=/usr/local/bin/hbbr -k _`), both with `UMask=0077` and
   `MemoryMax=64M`, then enable and start both.
5. Check `journalctl -u rustdesk-hbbs -u rustdesk-hbbr -n 20` to confirm both
   logged `Private key comes from id_ed25519` and the expected public key, and
   `relay-servers=["<HUB_PUBLIC_IP>:21117"]`.
6. **Verify live client registration**: After switching each Linux/Windows
   workstation to `<HUB_PUBLIC_IP>` + `<RUSTDESK_PUBKEY>`, check
   `journalctl -u rustdesk-hbbs -n 20 --no-pager` for
   `update_pk <CLIENT_ID> [::ffff:<CLIENT_PUBLIC_IP>]:<PORT>` with zero
   `invalid key` warnings — and confirm `<CLIENT_PUBLIC_IP>` is the workstation's
   real ISP/campus public IP rather than a proxy VPS IP (proving Clash TUN did
   not hijack UDP `21116`).

*Lightweight staging note*: On RAM- or bandwidth-constrained overseas backup
VPSes (`<=512 MB` RAM), run `hbbs -k _` **only** (omit `hbbr` and never open
`21117/tcp`) so relay traffic cannot exhaust tiny monthly quotas.

## Stage 6: Verification commands

### Direct physical-NIC TCP + 20-packet UDP `21116` `RegisterPeer` probe

Run from a client workstation bound to its physical LAN IP (`<NODE_LAN_IP>`) so
the probe bypasses any active Clash/Mihomo TUN:

```python
import socket, statistics, time

TARGET = "<HUB_PUBLIC_IP>"
SRC_IP = "<NODE_LAN_IP>"
for port in (22, 11010, 11012, 21115, 21116, 21117, 24443):
    rtts = []
    for _ in range(3):
        s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        s.settimeout(3.0)
        s.bind((SRC_IP, 0))
        t0 = time.perf_counter()
        try:
            s.connect((TARGET, port))
            rtts.append((time.perf_counter() - t0) * 1000)
        finally:
            s.close()
    print(f"TCP {port}: {len(rtts)}/3 avg={statistics.mean(rtts):.1f}ms")

# Protobuf RendezvousMessage { register_peer(6): RegisterPeer { id(1): ... } }
id_b = b"probe-udp-21116"
inner = bytes([0x0A, len(id_b)]) + id_b
pkt = bytes([0x32, len(inner)]) + inner
udp_rtts, replies = [], set()
for _ in range(20):
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    s.settimeout(2.0)
    s.bind((SRC_IP, 0))
    t0 = time.perf_counter()
    try:
        s.sendto(pkt, (TARGET, 21116))
        data, _ = s.recvfrom(1024)
        udp_rtts.append((time.perf_counter() - t0) * 1000)
        replies.add(data.hex())  # Expect 3a021001 (request_pk=true)
    except TimeoutError:
        pass
    finally:
        s.close()
print(f"UDP 21116: {len(udp_rtts)}/20 loss={(20-len(udp_rtts))*5}% replies={sorted(replies)}")
```

### Kernel zero-public-egress and anti-loop verification

On the hub:

```bash
# 1. Kernel meta skuid lock must reject public IPs & non-whitelisted mesh ports in <1ms
for target in "1.1.1.1 80" "223.5.5.5 443" "10.100.0.200 5900"; do
  su -s /bin/sh xray-intranet -c "python3 -c 'import socket; s=socket.create_connection((\"$target\".split()[0], int(\"$target\".split()[1])), 2)'" 2>&1 || true
done
nft list table inet intranet_guard | grep -E 'XRAY-PUB-DENY|ET-OUT-DENY|ET-IN-LOOP-DENY|reality_dest_allow'

# 2. Verify RustDesk peer registration in hbbs SQLite DB
python3 -c 'import sqlite3; c=sqlite3.connect("/var/lib/rustdesk-server/db_v2.sqlite3"); print(c.execute("SELECT id, status FROM peer").fetchall())'
```

### Isolated live Mihomo E2E test (allowed + 8-point negative compliance proof)

Download the live subscription into a mode `700` temp directory, validate with
`mihomo -t -f <profile>`, run an ephemeral `mihomo` with a temp localhost
`mixed-port` (with `tun.enable: false`, killed in a `finally:` block), and test:

1. **Allowed intranet targets** via `🏠 内网通道`: SSH banner (`<NODE_VPN_IP>:22`,
   `<LAN_TARGET_IP>:2222`), HTTP `200` on whitelisted web ports, and TCP
   connect/handshake on `<NODE_VPN_IP>:21118`.
2. **Negative & zero-public-egress proof** (dialing `<DOMESTIC_INTRA_PROXY>`
   directly — all MUST be rejected):
   - `<NODE_VPN_IP>:5900` (unlisted port)
   - `127.0.0.1:22` (hub loopback)
   - `<HUB_VPN_IP>:22` (hub VPN IP)
   - `1.1.1.1:80` (overseas public IP)
   - `223.5.5.5:443` (domestic public IP outside `@reality_dest_allow`)
   - `www.example.com:80` (public domain)
   - `<REALITY_DEST_IP>:443` and `<REALITY_SNI>:443` (even the Reality `dest`
     must be rejected by Xray routing when requested by a proxy client).

## Production overseas backup gateway on a multi-tenant proxy VPS (`build-vps` coexistence)

When running `<BACKUP_HUB_IP>` (`<BACKUP_VPN_IP>/24`, `group: vps-gateway`) on
an existing multi-tenant overseas proxy VPS (Hysteria2 v2.14+, 3x-ui / Xray
v26+, pure `nftables`), enforce strict 3-layer user-scoped isolation without
disturbing shared users or existing firewall tables:

1. **EasyTier only (no `hbbs`/`hbbr`)**: Open only `11010/tcp`, `11010/udp`,
   and `11012/tcp` in the existing origin firewall (`vps_origin`). Never deploy
   RustDesk relay (`hbbr`) on a bandwidth-capped overseas backup.
2. **Layer 1 — Hysteria2 v2.14+**: Add a non-default `out_easytier` outbound
   (`type: direct`, `direct: { mode: 4, fastOpen: false }`) and insert
   user-scoped `acl.rules` strictly **ahead** of the RFC1918 `reject` rule:
   ```yaml
   - outbound: out_easytier
     match: auth.id == "<ADMIN_USER>" && (legacy("<TARGET_CIDR>") && proto == "tcp" && dst.port == <PORT>)
   ```
   Verify every allow/deny combination (admin vs. shared users, wrong proto,
   loopback, hub self-IPs, public regression) with `hysteria acl test`.
3. **Layer 2 — 3x-ui / Xray v26+ (`xrayTemplateConfig`)**: Add a non-default
   `direct-easytier` `freedom` outbound with `settings.finalRules` allowing only
   the sorted SSOT target CIDRs followed by `{"action": "block"}`. Place routing
   rules ahead of `geoip:private -> blocked` matching **`user: ["<ADMIN_XRAY_EMAILS>..."]`**
   explicitly — **NEVER match by `inboundTag` on a shared inbound**! Take an
   online SQLite `.backup` + `PRAGMA integrity_check` of `/etc/x-ui/x-ui.db`
   before updating and validate the rendered runtime config with `xray run -test`.
4. **Layer 3 — Independent `nftables` guard (`priority filter + 10`)**: Load an
   isolated `table inet easytier_guard` from its own systemd unit
   (`easytier-guard.service`) at `priority filter + 10` (running after
   `vps_origin` at `priority 0`, untouched by `cf-nft-refresh` reloads):
   - `output` (`oifname != "easytier0" return`): allow `established,related`,
     `@intranet_tcp_allow`, `@intranet_udp_allow`, rate-limited ICMP; reject
     all else with `[ET-OUT-DENY]`.
   - `input` (`iifname != "easytier0" return`): drop all VPS proxy, SSH,
     subscription, API, and EasyTier ports (`@vps_protected_ports`) with
     `[ET-IN-LOOP-DENY]` plus catch-all `[ET-IN-DENY]`.
   - `forward`: unconditionally drop `iifname "easytier0"` and `oifname "easytier0"`.
5. **Hub-hosted internal services (`local_services`)**: When the domestic hub
   itself serves private web UIs on `<HUB_VPN_IP>:<PORT>` (high ports `>=1024`),
   whitelist only explicit source `/32`s (`allow_easytier_sources`) on the
   domestic hub and let the backup gateway derive those authorized
   `<HUB_VPN_IP>:<PORT>` entries from SSOT while keeping hub management/proxy
   ports (`22`, `24443`, `11010`, etc.) hard-dropped across every layer.

## Zero-blind-spot kernel `nftables` traffic-direction accounting & relay detection

Application-level proxy counters (such as Hysteria2 `trafficStats` + 3x-ui
SQLite stats) leave a major observability blind spot on multi-purpose gateways:
they cannot see `easytier` mesh/relay traffic, per-intranet-target volume on
`easytier0`, web/subscription daemons, SSH, or rogue unattributed egress on
`eth0`. On a bandwidth-capped VPS, undetected EasyTier peer relaying can
silently exhaust monthly quotas.

### Independent accounting table pattern (`priority filter + 20`)

Deploy a dedicated read-only table (`table inet vps_traffic_acct`, managed by
its own `vps-traffic-acct.service`) at **`priority filter + 20`** — after both
`vps_origin` (`0`) and `easytier_guard` (`10`) — so dropped port scans and
rejected probes are excluded, and firewall/ACL reloads never wipe counters:

- **100% `eth0` service coverage (`egress_eth0`, `ingress_eth0`, `forward_eth0`)**:
  - Stamp connections with a `ct mark` per service (`0x101..0x107`) on first
    match and check `ct mark` at the top of both `output` and `input` chains so
    established return packets, retransmits, and `TIME_WAIT` FIN/RST packets
    never leak into `other`.
  - Use **`meta skuid`** for dedicated-UID daemons (e.g. `hysteria`,
    `racknerd-sub`) because UIDs never drift across restarts.
  - Use **`socket cgroupv2 level 2 "system.slice/<unit>.service"`** for
    root-owned daemons (`x-ui.service`, `easytier.service`, etc.) so both
    listening sockets and ephemeral upstream / UDP P2P sockets are attributed,
    with known-port fallbacks behind them.
  - Match SSH by port (`tcp sport 22` / `tcp dport 22`) because accepted SSH
    sessions migrate into `user.slice/session-*.scope`.
  - Separate system noise (`icmp`/`ipv6-icmp`, `udp/tcp 53`, `udp 123`) into
    `sys-net`, monitor `hook forward` (`oifname/iifname "eth0"`) in `forward`
    (expected `0 B`), and terminate every chain with an unconditional catch-all
    `counter comment "svc:other:{tx,rx}"` so `sum(all buckets) == 100%` of
    accepted L3 `eth0` traffic (typically `98–99.5%` of `/proc/net/dev eth0`
    L2 bytes; the remaining `~1–2%` is Ethernet framing + pre-filter drops).
- **Per-target `easytier0` counters (`egress_easytier0`, `ingress_easytier0`)**:
  - Auto-generate `ip daddr <IP> <proto> dport <PORT>` (`tx`) and `ip saddr`
    / `sport` (`rx`) rules from `easytier-guard.nft`'s `@intranet_tcp_allow`
    and `@intranet_udp_allow` sets, plus `et0:icmp` and `et0:other` catch-all.

### Three production pitfalls to prevent

1. **`socket cgroupv2` inode drift on daemon restart**: `nft` resolves
   `system.slice/<unit>.service` to a kernel cgroup inode ID at load time. When
   `systemctl restart <unit>` recreates the cgroup with a new inode, old rules
   silently stop matching. Have the 1-minute collector compare live
   `stat("/sys/fs/cgroup/system.slice/<unit>").st_ino` against the loaded inode
   map: on drift (or `easytier-guard.nft` mtime change), **snapshot current
   counters into the monotonic ledger first**, reload `vps_traffic_acct`, and
   reset the `last_nft` baseline for zero-byte-loss reloads.
2. **Only emit cgroup rules for existing cgroups**: `nft -f` fails with
   `No such file or directory` if a referenced cgroup path does not currently
   exist (e.g. a stopped daemon or short-lived `oneshot` timer). Dynamically
   omit missing cgroups at render time and rely on port fallbacks + auto-reload
   when the unit starts.
3. **`systemd.timer` `Trigger: n/a` trap**: A timer containing only
   `OnBootSec=` and `OnUnitActiveSec=` will show `Trigger: n/a` and never fire
   until reboot if enabled after boot! Always include **`OnActiveSec=30s`**
   alongside `OnBootSec=30s` and `OnUnitActiveSec=60s`.

### Accidental EasyTier relay detection formula

Legitimate gateway forwarding passes through **both** `easytier0` (TUN) and
`eth0` (encapsulated tunnel), whereas accidental peer-to-peer relaying inside
`easytier-core` traverses **`eth0` only** and never touches `easytier0`. Track:

```text
est_relay_overhead = max(0, eth0_easytier_bytes - easytier0_tun_bytes)
```

Trigger a warning (`journald` / report banner) if `est_relay_overhead` or
unattributed `other` exceeds threshold (e.g. `>200 MiB/h` or `>1 GiB/day`),
`forward` exceeds `10 MiB/day`, `nft / nic` coverage drops below `88%` under
load, or `easytier-cli -o json peer` reports non-`p2p` peers.
