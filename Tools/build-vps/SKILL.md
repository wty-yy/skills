---
name: build-vps
description: Bootstrap a user-owned VPS with key-only SSH, 3x-ui, optional Cloudflare domain proxying (pure-AAAA IPv6 origin), unified 5-tier VLESS Reality + Cloudflare VMess/VLESS nodes, and Clash Verge subscriptions with RackNerd bandwidth usage. Use for this provisioning workflow or its maintenance, not unrelated server administration.
---

# Build VPS

Follow the requested stages and reuse facts already established in the session.
This workflow does not itself authorize changes to another server or account.

## Inputs and artifacts

Collect only missing inputs: provider, server address, SSH port and user,
bootstrap authentication, key name and host alias, working directory, owned
domain availability, and intended Clash Verge/Mihomo version.

- Keep operational scripts, notes, subscription profiles, API credentials, and
  access information in the current task directory or the user's output directory.
  Restrict secret files to mode `600` and exclude them from version control.
- Use `~/.ssh` for SSH identity files, known hosts, and SSH configuration only.
- Keep this skill free of deployment-specific addresses, domains, credentials,
  UUIDs, and subscription tokens. Use placeholders such as `<SERVER_IPV4>`,
  `<NODE_DOMAIN>`, and `<SSH_ALIAS>` in reusable instructions.
- Record actual actions, backups, versions, effective settings, and verification
  outside the skill. Distinguish completed work from instructions only.
- Preserve existing identities, services, and clients. Do not regenerate working
  credentials, change ports, or reinstall software without a task-specific reason.

## Six-stage workflow

### 1. Request IPv6 when applicable

Confirm whether the provider is RackNerd unless already known. If IPv6 is already
allocated, inspect that VPS's Network tab and guest configuration; skip the
allocation request. Otherwise, give RackNerd users the path
`Customer area -> Submit Ticket -> Support -> matching VPS`.

**Subject:** Request for IPv6 Address Allocation

```text
Hello RackNerd Support,

Please allocate IPv6 addresses to my VPS with IPv4 address <SERVER_IPV4>.
I would like the maximum number of IPv6 addresses available for this VPS
under your allocation policy.

Thank you!
```

Let the user submit unless they explicitly request submission on their behalf.
A ticket request is not an assigned or configured address. Record the provider's
reply and network parameters before applying network changes. Other providers
require their own process. For an assigned address that needs guest configuration,
read [references/ipv6.md](references/ipv6.md); allocation alone does not prove
IPv6 connectivity.

### 2. Establish key-only SSH

Read [references/ssh-and-panel.md](references/ssh-and-panel.md). Generate the
requested local identity, deploy only its public key, and configure the host
alias. Test a fresh key-only connection before disabling passwords. Preserve a
recovery connection, back up the configuration, inspect effective settings, and
reload SSH. A reused multiplexed session does not prove that key login works.
For an IP replacement, follow the migration section in the same reference;
preserve existing subscription URLs when the hostname and service continue.

### 3. Install 3x-ui

Use the official installer and current upstream documentation. For Debian/Ubuntu:

```bash
apt update -y && apt install -y curl socat
```

Inspect this official script before executing the exact downloaded snapshot:

`https://raw.githubusercontent.com/MHSanaei/3x-ui/master/install.sh`

Record its digest and resolved release. Prefer SQLite for a small single-server
setup, random credentials and paths, trusted HTTPS, and automatic renewal.
An initial IP certificate is an option when supported; use a matching hostname
certificate after domain migration. If the owned hostname already points to this
VPS and HTTP-01 reaches it, install with domain TLS directly. Keep installer logs
and credentials restricted.
Verify autostart, HTTPS, and authenticated login with normal session/CSRF handling.
Implementation details are in the SSH/panel reference.

### 4. Bind an optional Cloudflare domain

Ask whether the user owns a domain unless already established. If not, skip
Cloudflare and leave the domain-dependent tiers pending (direct VLESS Reality
tiers can still be deployed if requested and the client core supports them).

Have the user onboard an owned domain if necessary. Inspect existing DNS records
before creating or changing them. When the VPS has verified public IPv6 and all
proxy listeners bind dual-stack (`*:port`), prefer a proxied **pure `AAAA`
(IPv6-only) origin record** for `<NODE_DOMAIN>` so Cloudflare Asian edges fetch
the origin over IPv6 while clients still dial Cloudflare IPv4 edges. Keep an `A`
record on any separate subscription hostname whose HTTPS service listens on
IPv4-only (`0.0.0.0`). Obtain the full hostname or URL from the user when not
yet known.

Read [references/domain-and-nodes.md](references/domain-and-nodes.md). Validate
public DNS, Cloudflare responses, a supported origin port, and a matching origin
certificate. A saved orange-cloud DNS record alone does not prove connectivity.

### 5. Review the node plan

| Option | Intended use | Essential parameters |
| --- | --- | --- |
| VLESS + TCP + Reality | Direct dual-stack tiers (IPv6 + IPv4) | Shared port (e.g. `24443`), `xtls-rprx-vision`, `minClientVer: "1.8.0"`, client `support-x25519mlkem768: true` |
| VMess + WS + TLS | Default Cloudflare-proxied tiers | AEAD, `alterId: 0`, `alpn: [http/1.1]`, separate UUID and WS path |
| VLESS + XHTTP + TLS | Optional Cloudflare upgrade candidate | H2, `packet-encoding: xudp`, `packet-up` initially, separate UUID and path |

Cloudflare-proxied nodes share `<NODE_DOMAIN>` over distinct supported HTTPS
ports, while direct Reality listens dual-stack on a single shared non-Cloudflare
port (`24443`) for all users on the VPS. Check the actual client core version
(Reality with `support-x25519mlkem768: true` requires Mihomo v1.19+ / recent
Clash Verge Rev, FlClash, or Shadowrocket); documented protocol support is not
an end-to-end test.

If the user requests review first, stop before creating listeners. Otherwise,
continue within the authorized scope using the node reference and
[assets/clash-nodes.yaml.template](assets/clash-nodes.yaml.template).
Honor the requested protocol, node names, count, and default selection. By
default, enable VPS TCP `BBR + fq`, set top-level `ipv6: true` and
`tcp-concurrent: true` in the generated Clash/Mihomo profile, and wrap each
logical node/user in a hidden **5-tier `url-test` group** (`tolerance: 150`)
while keeping a single visible entry per node/user in `PROXY`, per
[references/domain-and-nodes.md](references/domain-and-nodes.md):

1. IPv6 direct (`VLESS-Reality` → `<SERVER_IPV6>:24443`, `ip-version: ipv6`)
2. IPv4 direct (`VLESS-Reality` → `<SERVER_IPV4>:24443`, `ip-version: ipv4`)
3. CF primary optimized (`VMess-WS` / `VLESS-XHTTP` → `cloudflare.182682.xyz`, `ip-version: ipv4`)
4. CF backup optimized (`cf.090227.xyz`, `ip-version: ipv4`)
5. CF origin domain (`<NODE_DOMAIN>`, `ip-version: ipv4`, pure-`AAAA` origin when IPv6 is enabled)

For multiple dedicated IPv6 exits, configure every allocated address using the
IPv6 reference, share one `24443` Reality inbound with per-user UUIDs/emails,
and follow the node reference's per-user IPv6 routing, IPv4 fallback, and
Google/Gemini geolocation override plan.

### 6. Deploy nodes, subscription downloads, and official traffic usage

Back up the panel database with SQLite's online backup API. Inspect existing
inbounds and ports. Use supported panel APIs, preserve unrelated listeners,
reuse matching managed inbounds, and reject conflicting identities or ports.
Inspect the generated runtime configuration after applying changes.

Read [references/subscription-and-usage.md](references/subscription-and-usage.md)
for API credentials, subscription deployment, response headers, caching, and
certificate reloads. The bundled service and systemd template are reusable
implementation resources. API credentials must never enter the client profile.
When expiry display is requested, use the reference's optional `expires_at`
setting with a verified source and renewal-update procedure.

Generate a complete profile with a selection group and explicit routing. When
automatic regional split routing is requested, merge
[assets/clash-rules.yaml](assets/clash-rules.yaml) following
[references/automatic-rules.md](references/automatic-rules.md). A final `MATCH`
rule alone is not regional split routing.

Apply the selected routing policy to both the generation workflow and the actual
server-served profile. Updating only this skill's templates does not update an
existing subscription. Fetch the public subscription URL after deployment and
assert that its `rule-providers` and ordered `rules` match the intended policy.

Derive names from the actual server address:

```text
Content-Disposition: attachment; filename=racknerd_<SERVER_IPV4>.yaml
Profile-Title: racknerd_<SERVER_IPV4>
```

Use an unquoted ASCII filename. Quotes or backslashes must not become part of
the downloaded filename or imported profile name.

## Completion evidence

- Fresh SSH key login succeeds, password login is rejected, and the alias uses
  the intended server and identity.
- TCP `BBR + fq` is persisted and active on the VPS network interface (not still
  `pfifo_fast`).
- Panel and subscription services run and autostart. Renewal reload commands
  cover every service consuming the certificates.
- The downloaded profile passes `mihomo -t` with `ipv6: true` and
  `tcp-concurrent: true`. Select and test each retained tier in an isolated
  local core, confirming the actual outbound IPv4 and per-user IPv6 addresses.
  For Reality tiers, verify `flow: xtls-rprx-vision` in active Xray config,
  `minClientVer: "1.8.0"`, client `support-x25519mlkem768: true`, and dual-stack
  port reachability (`24443` over both IPv4 and IPv6). For Cloudflare-proxied
  tiers, verify optimized domains resolve to IPv4 Cloudflare Anycast edges
  supporting every configured HTTPS port, `ip-version: ipv4` prevents unintended
  IPv6 edge dialing, and (when pure-`AAAA` origin is configured) origin logs
  confirm Cloudflare IPv6 upstream connections.
  Isolate diagnostic DNS when the system resolver returns another core's Fake-IP
  addresses. Do not change the user's active proxy/TUN settings just to test.
- Verify GET/HEAD, filename/title, usage headers, wrong-token rejection, and
  absence of provider credentials from subscription responses.
- If rule providers are enabled, check formats, initial downloads, refresh
  settings, and representative routing decisions. Wait for provider readiness
  before testing the full routing profile; a responding controller is insufficient.
- Stop task-only diagnostic processes. Report final URLs, paths, usage semantics,
  and untested scope. Do not claim speed or UDP validation from a TCP-only check.

After changing the bundled subscription service, run its tests and the
skill-creator package validator.
