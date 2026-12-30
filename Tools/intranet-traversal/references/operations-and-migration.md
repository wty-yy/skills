# Day-2 operations, rotation, annual hub migration, and teardown

Operational runbook for maintaining an active deployment from
[../SKILL.md](../SKILL.md).

## Adding or removing a whitelisted port or LAN target

All hub enforcement layers derive from a single SSOT file
(`/etc/intranet-gateway/whitelist.yaml`):

1. **Edit `whitelist.yaml`**: Add or remove the target entry (`id`, `ip`, `proto`,
   `ports`) in both your local copy and `/etc/intranet-gateway/whitelist.yaml`
   on the hub (and backup hub if applicable).
2. **Sync the hub**:
   ```bash
   python3 /usr/local/sbin/sync-intranet-acl.py --dry-run
   python3 /usr/local/sbin/sync-intranet-acl.py
   ```
   Verify `xray run -test` and `nft -c -f` pass, and confirm removed entries
   disappeared from `nft list set inet intranet_guard intranet_tcp_allow`
   (guaranteed by atomic `flush set`).
3. **Update the destination node's EasyTier `acl_v1`**:
   - For a local service on a workstation (`chain_type = 1` Inbound), add/remove
     the quoted port string (e.g. `"8080"`) in the `vps-gateway` rule.
   - For a new LAN subnet-proxy target behind a Linux workstation, add
     `[[proxy_network]] cidr = "<LAN_TARGET_IP>/32"` and a matching
     `chain_type = 3` (`Forward`) rule with `destination_ips = ["<LAN_TARGET_IP>/32"]`
     and quoted `ports`.
   - Validate with `easytier-core --check-config -c /etc/easytier/config.toml`
     before restarting `easytier.service`.
   - Confirm the target service listens on `0.0.0.0` (or the EasyTier IP), not
     `127.0.0.1` only (`ss -tlnp`).
4. **Update private Clash subscription CIDRs** (only needed if a new subnet/host
   outside `<VPN_SUBNET_CIDR>` was added): add `IP-CIDR,<LAN_TARGET_IP>/32,🏠 内网通道,no-resolve`
   above the `DST-PORT,21118,DIRECT` rule, validate with `mihomo -t`, and reload
   the subscription service.
5. **Verify end-to-end**: Probe the new port via an isolated Mihomo client
   (confirm real app response) and confirm a neighboring non-whitelisted port is
   still rejected.

## Adding a new client computer (desktop or roaming laptop)

1. **Allocate a unique virtual IP and identity**:
   - Check active peers (`easytier-cli peer` on an existing node) and the
     external mode `600` secret/IP ledger, then pick an unused
     `<NEW_NODE_VPN_IP>` inside `<VPN_SUBNET_CIDR>` (e.g. `10.100.0.102`) plus a
     unique `instance_name` and `hostname`.
2. **Reuse existing credentials and `trusted-pc` membership**:
   - Render a config from
     [../assets/client-win-easytier.toml.template](../assets/client-win-easytier.toml.template)
     or [../assets/client-linux-easytier.toml.template](../assets/client-linux-easytier.toml.template)
     using the existing `<NETWORK_NAME>`, `<NETWORK_SECRET>`, `[[peer]]` hub
     URIs, and `[[acl.acl_v1.group.declares]]` secrets, with
     `members = ["trusted-pc"]`.
   - Validate with `easytier-core --check-config -c <config.toml>` and restrict
     the file to mode `600`.
   - Because existing nodes already allow `trusted-pc` full access, **no
     changes on the hub or existing workstations are required** when the new
     machine only initiates outbound connections.
   - Add `<NEW_NODE_VPN_IP>/32` to `/etc/intranet-gateway/whitelist.yaml` and
     run `sync-intranet-acl.py` **only** if mobile or remote devices need to
     reach the new machine *through* the hub's Xray jump proxy (for example,
     direct RustDesk `:21118` or SSH `:22`).
3. **Desktop vs. roaming laptop networking**:
   - **Windows desktop or laptop**: Run EasyTier elevated (Admin UAC or Task
     Scheduler at startup with highest privileges so Wintun can bind), apply
     [../assets/clash-verge-merge.yaml.template](../assets/clash-verge-merge.yaml.template)
     (`tun.route-exclude-address` + `endpoint-independent-nat: true`, with zero
     `prepend-rules` shadowing), import the `?mode=pc` personal Clash
     subscription, and restart Clash Verge once. If EasyTier is temporarily
     stopped while traveling, switch `🏠 内网通道` from `DIRECT` to
     `Domestic-Intranet` to fall back seamlessly through the hub.
   - **Linux roaming laptop (Wi-Fi / hotspot)**: Do **not** hardcode a fixed
     `<LAN_GATEWAY>` in `easytier-client.service` `ExecStartPre` (static
     gateway host routes are for stationary Ethernet desktops only). Rely on
     `bind_device = false` plus Clash/Mihomo `tun.route-exclude-address` (or a
     NetworkManager dispatcher hook if strict TUN routing without
     `route-exclude-address` is used).
4. **RustDesk onboarding and quick verification**:
   - Point RustDesk ID and Relay server to our self-hosted hub `<HUB_PUBLIC_IP>`
     with the existing `<RUSTDESK_PUBKEY>` (on Windows v1.5+, stop `RustDesk`
     service and write `RustDesk2.toml` directly or use the unlocked GUI — do
     not rely on `rustdesk.exe --option`, which silently ignores
     `custom-rendezvous-server` and `key`; see
     [clients-and-subscription.md](clients-and-subscription.md)).
   - Confirm `journalctl -u rustdesk-hbbs` on the hub logs `update_pk <CLIENT_ID>`
     from the client's real public IP (not a proxy VPS IP), confirm
     `easytier-cli peer` reports `p2p` to both the domestic hub and existing
     workstations, and verify `ping <NODE_VPN_IP>` plus target SSH or web
     access succeed.

## Rotating secrets and credentials

Always update the external mode `600` secret ledger first, then roll out:

- **EasyTier `network_secret` or group secrets**: Update `/etc/easytier/config.toml`
  on the hub, backup hub, and all workstations, run `--check-config` on each,
  and restart `easytier.service` (hubs first, then clients).
- **Xray Reality UUID / keypair / `shortId`**: Generate new credentials with
  `/usr/local/bin/xray uuid` and `/usr/local/bin/xray x25519`, update
  `/etc/xray-intranet/config.json` (mode `0640 root:xray-intranet`), restart
  `xray-intranet.service`, update the private Clash profile, validate with
  `mihomo -t`, and refresh mobile/desktop subscriptions.
- **Private subscription token**: Generate a new 32+ char URL-safe token, update
  the subscription server's settings file (`0600`), reload the service, verify
  the old URL returns `404` and the new URL returns `200`, then re-import on
  personal devices.
- **RustDesk keypair** (only if compromised): Stop `rustdesk-hbbs` and
  `rustdesk-hbbr`, back up and remove `/var/lib/rustdesk-server/id_ed25519*`,
  start `rustdesk-hbbs` to generate a fresh keypair, verify `id_ed25519` is mode
  `600`, start `rustdesk-hbbr`, and update `<RUSTDESK_PUBKEY>` on every client.

## Annual domestic VPS expiry migration (zero client key break)

When replacing a promotional 1-year domestic VM (`<OLD_HUB_IP>` -> `<NEW_HUB_IP>`):

1. **Provision the replacement hub in parallel** following Stages 1–3 of
   [../SKILL.md](../SKILL.md) (temporary EasyTier IP or staged swap, same
   `cluster-secrets.json` network/group secrets, same `whitelist.yaml` synced
   with `sync-intranet-acl.py`). Open the cloud Security Group ports and verify
   direct `UDP 21116` + TCP probes from a workstation physical NIC.
2. **Migrate RustDesk identity before starting `hbbs`/`hbbr`**: Stream
   `/var/lib/rustdesk-server/id_ed25519` (`600`) and `id_ed25519.pub` (`644`)
   from `<OLD_HUB_IP>` to `<NEW_HUB_IP>`, configure `hbbs -r <NEW_HUB_IP>:21117 -k _`,
   and start both services. Clients keep the identical `<RUSTDESK_PUBKEY>`.
3. **Cut over clients**:
   - Update Linux/Windows `easytier` `[[peer]]` URIs, `ExecStartPre` `/32`
     physical routes, and Clash `Merge.yaml` `tun.route-exclude-address` from
     `<OLD_HUB_IP>` to `<NEW_HUB_IP>`.
   - Update Linux/Windows/mobile RustDesk ID & Relay server from `<OLD_HUB_IP>`
     to `<NEW_HUB_IP>` (key unchanged).
   - Update the private Clash subscription's `Domestic-Intranet` server/Reality
     credentials and `IP-CIDR,<NEW_HUB_IP>/32,DIRECT,no-resolve`, validate with
     `mihomo -t`, and refresh subscriptions.
4. **Verify and retire `<OLD_HUB_IP>`**: Confirm `easytier-cli peer` shows P2P
   on `<NEW_HUB_IP>`, `hbbs` DB registers workstations, and live Mihomo E2E +
   zero-public-egress checks pass before decommissioning the old VM.

## Clean staging hub teardown

When removing a temporary staging hub (especially a multi-user proxy VPS that
hosted temporary EasyTier / `hbbs` / whitelist rules alongside production proxy
services):

1. **Always dry-run first** and back up all modified configs before executing.
2. **Stop and remove staging units & binaries**: Disable/stop `easytier.service`,
   `rustdesk-hbbs.service`, `rustdesk-hbbr.service` (if present),
   `xray-intranet.service`, and the `nftables` guard service; remove their unit
   files, `/etc/easytier`, `/etc/intranet-gateway`, `/etc/nftables.d/*guard*.nft`,
   and `nft delete table inet <guard_table>`.
3. **Reverse multi-tenant proxy edits cleanly (if staged on a `build-vps` host)**:
   - **Hysteria2 v2.14+ pitfall**: `acl.rules` entries are YAML dicts
     (`{"outbound": "out_easytier", "match": ...}`), not just strings. Filter
     **both** `isinstance(r, dict) and r.get("outbound") == "out_easytier"` and
     string entries before removing the `out_easytier` outbound — leaving a
     dangling rule crashes `hysteria-server` on restart!
   - **3x-ui / Xray**: Take an online SQLite `.backup` + `integrity_check` of
     `/etc/x-ui/x-ui.db`, remove only the managed `direct-easytier` outbound and
     intranet routing rules from `xrayTemplateConfig`, restart `x-ui`, and verify
     all remaining users' listeners.
   - **Isolated private subscription**: Remove the systemd `LoadCredential`
     drop-in, the private YAML file, and the private route key from the
     subscription server's `settings.json`, restore `subscription_proxy.py` from
     its pre-change backup if needed, reload systemd, restart the subscription
     service, and verify the shared subscription URL still returns `200`.
4. **Close staging UFW/SG ports** (`11010/tcp`, `11010/udp`, `11012/tcp`,
   `21115/tcp`, `21116/tcp`, `21116/udp`, `21117/tcp`) without disturbing
   production SSH or proxy ports, and confirm all remaining production services
   are active.

## Auditing full-egress traffic & diagnosing accidental EasyTier relaying

On a bandwidth-capped overseas backup gateway running `vps_traffic_acct`
(see [hub-and-security.md](hub-and-security.md)):

1. **Routine audit**: Run the unified collector/reporter (`vps-traffic-flow report`,
   `--period hour`, or `--period month`) and check four invariants:
   - **Coverage**: `nft_eth0_total / nic_eth0_delta` stays `~97–99.5%`.
   - **Zero unknown leak**: `other` stays near `0` (only ad-hoc `curl`/`apt` or
     scheduled push jobs), and `forward` stays `0 B`.
   - **Zero unintended relay**: `est_relay_overhead = max(0, eth0_easytier - easytier0_tun)`
     stays tiny (heartbeat + encapsulation only), and `easytier-cli -p 127.0.0.1:15888 peer`
     shows `p2p` for every peer.
   - **Timer armed**: `systemctl list-timers vps-traffic-flow.timer` shows a
     live `NEXT` timestamp (never `n/a`; verify `OnActiveSec=` is present).
2. **Testing zero-loss reload after daemon restart or whitelist sync**:
   Run `systemctl reload vps-traffic-acct.service` (executes `sync-nft --preserve-counters`)
   and confirm the cumulative `nft_eth0_total` in `ledger.json` increases
   monotonically without dropping bytes.
3. **Responding to an `EASYTIER_RELAY_SUSPECT` alert**:
   - Inspect `easytier-cli -p 127.0.0.1:15888 peer` and `easytier-cli -p 127.0.0.1:15888 route`
     to identify which peer fell back to `relay` or is routing through `<BACKUP_VPN_IP>`.
   - Verify the domestic hub (`<HUB_PUBLIC_IP>`) is reachable over TCP/UDP
     `11010` from the affected client and that Clash TUN `route-exclude-address`
     still excludes `<HUB_PUBLIC_IP>/32`.
