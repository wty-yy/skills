# Configure an allocated IPv6 address

Use this reference only when the VPS has an assigned IPv6 address and guest
network configuration needs attention. Keep an existing working setup.

## Establish the parameters

Select the provider instance by the requested IPv4 address. Record its assigned
IPv6 address, prefix length and gateway from that instance's Network tab or a
provider reply that identifies the same VPS. A ticket about another instance or
a generic setup article is not evidence for this server. Do not derive a gateway
or an allocation size from an example.

Compare the allocation with `ip -6 address`, `ip -6 route`, and the configuration
owned by the guest's network manager. A global address listed in the control
panel may still be absent from the guest. A link-local address alone does not
establish public IPv6 access.

## Apply and verify

For a Netplan guest:

1. Back up the active configuration and identify whether cloud-init or the
   provider manages it. Preserve the working IPv4 address, routes, DNS and renderer.
2. Add the confirmed IPv6 address/prefix and IPv6 default route without replacing
   existing entries or appending duplicates. Keep Netplan files restricted.
3. Run `netplan generate` before applying. Preserve an SSH recovery session and
   use `netplan try` or a short scheduled restore when remote access could be lost.
   Verify the actual restored state if a trial expires or is canceled.
4. Inspect the resulting address and route. Wait for an address marked
   `tentative` to finish Duplicate Address Detection before interpreting an early
   failed probe. A persistent `tentative` state or `dadfailed` requires diagnosis;
   do not disable DAD to force success.
5. Check the gateway and a public IPv6 destination, then make an HTTPS request
   with IPv6 forced and inspect the returned source address. Also verify a fresh
   IPv4 SSH connection. A gateway response alone does not prove public routing;
   an ICMP timeout alone does not prove HTTPS is unavailable.
6. Cancel any scheduled rollback after connectivity is verified. If verification
   fails, restore the known configuration and check access instead of repeatedly
   applying guessed parameters. Do not reboot solely to test persistence without
   a task-specific reason; lock cloud-init persistence explicitly below.

Use the equivalent validation and recovery steps for other network managers.
Configuring server IPv6 does not itself require changing client DNS; however,
the default tiered hybrid profile in [domain-and-nodes.md](domain-and-nodes.md)
enables top-level `ipv6: true` (for direct IPv6 Reality on `:443`) and pairs a
proxied pure-`AAAA` Cloudflare origin on `<NODE_DOMAIN>` with a separate proxied
pure-`A` fallback on `v4.<NODE_DOMAIN>` once dual-stack listeners are verified.

## Persistence, boot safety, and NDP/PMTUD resilience

Because pure-`AAAA` makes VPS IPv6 a critical path for both direct IPv6 Reality
and primary Cloudflare tiers, harden IPv6 against reboot wipes, DAD boot races,
NDP eviction, and PMTUD blackholes:

1. **Lock cloud-init against reboot overwrites**: After verifying the active
   static Netplan configuration, prevent cloud-init from regenerating
   `/etc/netplan/50-cloud-init.yaml` on reboot:

   ```yaml
   # /etc/cloud/cloud.cfg.d/99-disable-network-config.cfg
   network: {config: disabled}
   ```

2. **Gate `accept-ra` on observed route provenance**: Inspect `ip -6 route`
   first. Set `accept-ra: false` explicitly in Netplan (and
   `net.ipv6.conf.<PRIMARY_IFACE>.accept_ra = 0`) whenever the default route is
   `proto static` and confirmed reachable without Router Advertisements — do
   not rely on implicit `networkd` defaults. If the hypervisor supplies the
   gateway via `proto ra`, keep `accept-ra: true` so static lockdown does not
   sever IPv6 routing.
3. **Eliminate boot-time DAD bind races**: Set `net.ipv6.ip_nonlocal_bind = 1`
   in `/etc/sysctl.d/99-proxy-tuning.conf` and order `x-ui.service` with
   `After=network-online.target` / `Wants=network-online.target` (see
   [ssh-and-panel.md](ssh-and-panel.md)) so Xray `sendThrough` and dual-stack
   listeners do not fail with `EADDRNOTAVAIL` while addresses are still
   `tentative`.
4. **Prevent upstream NDP eviction**: Increase kernel neighbor thresholds in
   `/etc/sysctl.d/99-proxy-tuning.conf`:

   ```ini
   net.ipv6.neigh.default.gc_thresh1 = 512
   net.ipv6.neigh.default.gc_thresh2 = 2048
   net.ipv6.neigh.default.gc_thresh3 = 4096
   ```

   On budget KVM providers where upstream switches age out idle NDP entries for
   low-traffic origin or secondary IPv6 addresses, run a lightweight 60–120s
   systemd timer that emits one ICMPv6 probe per assigned address
   (`ping -6 -c 1 -W 2 -I '<ASSIGNED_IPV6>' '<IPV6_GATEWAY_OR_PUBLIC_TARGET>'`)
   to keep neighbor entries warm. Add `LogLevelMax=warning` to the oneshot
   service unit so high-frequency timer runs do not flood `journald` with
   thousands of routine start/stop lines per day. Deploy `ndppd` only when the
   provider routes a subnet explicitly requiring proxy-NDP.
5. **Protect ICMPv6 and clamp MSS for `X25519MLKEM768` PMTUD safety**: IPv6 does
   not permit in-network router fragmentation, and post-quantum Reality
   `X25519MLKEM768` expands TLS `ClientHello` beyond a single 1280–1500B
   segment. In `nftables` (see [ssh-and-panel.md](ssh-and-panel.md)), always
   permit ICMPv6 Types `1, 2, 3, 4, 128, 129, 133, 134, 135, 136` (never block
   Type 2 Packet Too Big or NDP Types 133–136), enable
   `net.ipv4.tcp_mtu_probing = 1` and `net.ipv4.tcp_base_mss = 1024`, and load
   SYN MSS clamping in its own dedicated table under `/etc/nftables.d/vps-tuning.nft`
   included by a non-flushing `/etc/nftables.conf` with `nftables.service`
   enabled (never `flush ruleset`, so `fail2ban`'s `table inet f2b-table` and
   `hy2_redirect` stay intact across reboots; clamp IPv6 proxy MSS to `1360` or
   `1220` only if empirical probes still hit PMTUD blackholes):

   ```nft
   # /etc/nftables.d/vps-tuning.nft (validate with: nft -c -f)
   add table inet vps_tuning
   flush table inet vps_tuning

   table inet vps_tuning {
       chain output {
           type filter hook output priority mangle; policy accept;
           tcp flags syn tcp option maxseg size set rt mtu
       }
       chain forward {
           type filter hook forward priority mangle; policy accept;
           tcp flags syn tcp option maxseg size set rt mtu
       }
   }
   ```
6. **Eliminate the pure-`AAAA` single point of failure**: Never mix `A` and
   `AAAA` on `<NODE_DOMAIN>`; instead pair pure-`AAAA` `<NODE_DOMAIN>` with a
   separate proxied `A`-only `v4.<NODE_DOMAIN>` fallback tier as documented in
   [domain-and-nodes.md](domain-and-nodes.md).

## Multiple allocated addresses

Record every assigned address with its confirmed prefix and gateway. Add only
the assigned addresses to the guest configuration; several addresses on one
subnet normally share the provider-confirmed IPv6 default route. Do not add
duplicate routes or infer that an allocated subnet permits arbitrary addresses.
Include every allocated address in the periodic NDP keepalive timer above.

After DAD completes, test each address as an explicit source:

```bash
curl --noproxy '*' -6 --interface '<ASSIGNED_IPV6>' \
  -fsS --max-time 15 https://api64.ipify.org
```

Require the returned address to match the selected source. A successful test
without `--interface` proves only the address the kernel happened to select.
Keep the node-name-to-IPv6 mapping in task artifacts. Configure proxy egress
separately using [domain-and-nodes.md](domain-and-nodes.md); adding addresses
alone does not give different nodes different exits.

Sources:
- https://netplan.readthedocs.io/en/stable/netplan-try/
- https://docs.kernel.org/networking/ip-sysctl.html
- https://wiki.nftables.org/wiki-nftables/index.php/Mangling_packet_headers
