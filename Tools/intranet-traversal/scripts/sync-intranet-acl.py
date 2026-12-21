#!/usr/bin/env python3
"""
Generalized SSOT ACL synchronizer for a zero-public-egress EasyTier intranet hub.

Reads a YAML whitelist SSOT (hub, xray, firewall, targets) and atomically renders:
  1. Standalone Xray VLESS Reality config (fail-closed `blocked` default outbound,
     `direct-easytier` freedom outbound with explicit SSOT `finalRules` for Xray v26
     anti-SSRF compatibility, exact IP+port routing rules, static literal Reality dest).
  2. Hardened nftables guard (default-drop input/forward, anti-loop drop on EasyTier
     interface, kernel `meta skuid` zero-public-egress lock pinned strictly to the
     exact /32 Reality dest on TCP 443 with no DNS exception, and atomic `flush set`
     on every reload so removed whitelist entries never linger).

Dependencies: Python 3.10+ standard library + PyYAML.
"""

from __future__ import annotations

import argparse
import datetime as dt
import grp
import ipaddress
import json
import os
import pwd
import re
import shutil
import subprocess
import sys
import tempfile
from collections import defaultdict
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import yaml

DEFAULT_WHITELIST = "/etc/intranet-gateway/whitelist.yaml"
DEFAULT_BACKUP_ROOT = "/var/backups/intranet-gateway"
DEFAULT_XRAY_BIN = "/usr/local/bin/xray"
DEFAULT_NFT_CMD = "/usr/sbin/nft"

FORBIDDEN_NETWORKS = (
    ipaddress.IPv4Network("127.0.0.0/8"),
    ipaddress.IPv4Network("169.254.0.0/16"),
    ipaddress.IPv4Network("100.100.0.0/16"),
    ipaddress.IPv4Network("0.0.0.0/8"),
    ipaddress.IPv4Network("224.0.0.0/4"),
    ipaddress.IPv4Network("240.0.0.0/4"),
)


class SyncError(RuntimeError):
    """Raised when SSOT validation, pre-flight checks, or apply fails."""


@dataclass(frozen=True)
class PortSpec:
    start: int
    end: int

    def is_single(self) -> bool:
        return self.start == self.end

    def to_str(self) -> str:
        return str(self.start) if self.is_single() else f"{self.start}-{self.end}"


@dataclass(frozen=True)
class TargetRule:
    target_id: str
    network: ipaddress.IPv4Network
    proto: str
    ports: tuple[PortSpec, ...]
    description: str

    def nft_addr(self) -> str:
        return str(self.network.network_address) if self.network.prefixlen == 32 else str(self.network)


@dataclass(frozen=True)
class WhitelistSpec:
    hub_name: str
    et_iface: str
    hub_public_ip: ipaddress.IPv4Address
    hub_vpn_ip: ipaddress.IPv4Address
    vpn_subnet: ipaddress.IPv4Network
    xray_user: str
    xray_port: int
    xray_config_path: Path
    xray_service: str
    reality_dest_ip: ipaddress.IPv4Address
    reality_dest_port: int
    reality_sni: str
    min_client_ver: str
    nft_table: str
    nft_config_path: Path
    nft_service: str
    ssh_port: int
    et_protected_ports: tuple[PortSpec, ...]
    public_tcp_ports: tuple[PortSpec, ...]
    public_udp_ports: tuple[PortSpec, ...]
    targets: tuple[TargetRule, ...]

    @property
    def reality_dest(self) -> str:
        return f"{self.reality_dest_ip}:{self.reality_dest_port}"


def parse_port_spec(raw: Any) -> PortSpec:
    if isinstance(raw, int) and not isinstance(raw, bool):
        start = end = raw
    elif isinstance(raw, str):
        text = raw.strip()
        if "-" in text:
            lo, hi = text.split("-", 1)
            if not (lo.isdigit() and hi.isdigit()):
                raise SyncError(f"Invalid port range: {raw!r}")
            start, end = int(lo), int(hi)
        elif text.isdigit():
            start = end = int(text)
        else:
            raise SyncError(f"Invalid port specification: {raw!r}")
    else:
        raise SyncError(f"Invalid port type: {raw!r}")
    if not (1 <= start <= end <= 65535):
        raise SyncError(f"Port out of valid range 1..65535: {raw!r}")
    return PortSpec(start=start, end=end)


def parse_literal_dest(raw: Any) -> tuple[ipaddress.IPv4Address, int]:
    text = str(raw or "").strip()
    if ":" not in text:
        raise SyncError(
            f"xray.reality_dest must be a static literal 'IPv4:port' (got {raw!r}); "
            "do not use rotating CDN hostnames."
        )
    host_part, port_part = text.rsplit(":", 1)
    try:
        addr = ipaddress.IPv4Address(host_part.strip())
    except ValueError as exc:
        raise SyncError(
            f"xray.reality_dest must use a static literal IPv4 address (got {host_part!r}); "
            "rotating CDN hostnames break kernel-locked egress."
        ) from exc
    if not port_part.isdigit() or not (1 <= int(port_part) <= 65535):
        raise SyncError(f"Invalid port in xray.reality_dest: {raw!r}")
    for bad in FORBIDDEN_NETWORKS:
        if addr in bad:
            raise SyncError(f"xray.reality_dest IP {addr} falls inside forbidden range {bad}")
    return addr, int(port_part)


def parse_port_list(raw_list: Any, field_name: str) -> tuple[PortSpec, ...]:
    if not isinstance(raw_list, list) or not raw_list:
        raise SyncError(f"{field_name} must be a non-empty list of ports")
    specs = sorted({parse_port_spec(p) for p in raw_list}, key=lambda p: (p.start, p.end))
    return tuple(specs)


def load_whitelist(path: Path) -> WhitelistSpec:
    if not path.is_file():
        raise SyncError(f"Whitelist file not found: {path}")
    data = yaml.safe_load(path.read_text(encoding="utf-8"))
    if not isinstance(data, dict) or data.get("version") != 1:
        raise SyncError("whitelist.yaml must be a YAML mapping with version: 1")

    hub = data.get("hub") or {}
    xray = data.get("xray") or {}
    fw = data.get("firewall") or {}
    raw_targets = data.get("targets")
    if raw_targets is None:
        raw_targets = []
    if not isinstance(raw_targets, list):
        raise SyncError("targets must be a list")

    et_iface = str(hub.get("interface", "easytier0")).strip()
    if not et_iface or not re.fullmatch(r"[a-zA-Z0-9_.-]{1,15}", et_iface):
        raise SyncError(f"Invalid hub.interface: {et_iface!r}")

    try:
        hub_public_ip = ipaddress.IPv4Address(str(hub["public_ip"]).strip())
        hub_vpn_ip = ipaddress.IPv4Address(str(hub["vpn_ip"]).strip())
        vpn_subnet = ipaddress.IPv4Network(str(hub["vpn_subnet"]).strip(), strict=True)
    except (KeyError, ValueError) as exc:
        raise SyncError(f"Invalid hub IP/subnet configuration: {exc}") from exc

    xray_user = str(xray.get("user", "xray-intranet")).strip()
    if not xray_user or not re.fullmatch(r"[a-z_][a-z0-9_-]{0,31}", xray_user):
        raise SyncError(f"Invalid xray.user: {xray_user!r}")
    xray_port = parse_port_spec(xray.get("port", 24443))
    if not xray_port.is_single():
        raise SyncError("xray.port must be a single TCP port")

    dest_ip, dest_port = parse_literal_dest(xray.get("reality_dest"))
    reality_sni = str(xray.get("reality_sni", "")).strip()
    if not reality_sni or " " in reality_sni or "<" in reality_sni:
        raise SyncError(f"Invalid xray.reality_sni: {reality_sni!r}")

    nft_table = str(fw.get("table", "intranet_guard")).strip()
    if not re.fullmatch(r"[a-zA-Z_][a-zA-Z0-9_]{0,63}", nft_table):
        raise SyncError(f"Invalid firewall.table: {nft_table!r}")
    ssh_port = parse_port_spec(fw.get("ssh_port", 22))
    if not ssh_port.is_single():
        raise SyncError("firewall.ssh_port must be a single TCP port")

    et_protected = parse_port_list(fw.get("easytier_protected_ports"), "firewall.easytier_protected_ports")
    pub_tcp = parse_port_list(fw.get("public_tcp_ports"), "firewall.public_tcp_ports")
    pub_udp = parse_port_list(fw.get("public_udp_ports"), "firewall.public_udp_ports")

    forbidden = FORBIDDEN_NETWORKS + (
        ipaddress.IPv4Network(f"{hub_public_ip}/32"),
        ipaddress.IPv4Network(f"{hub_vpn_ip}/32"),
    )

    targets: list[TargetRule] = []
    seen_ids: set[str] = set()
    seen_tuples: set[tuple[str, str, PortSpec]] = set()
    for idx, item in enumerate(raw_targets):
        if not isinstance(item, dict):
            raise SyncError(f"targets[{idx}] must be a mapping")
        tid = str(item.get("id", "")).strip()
        if not tid or tid in seen_ids:
            raise SyncError(f"Missing or duplicate target id: {tid!r}")
        seen_ids.add(tid)

        raw_ip = str(item.get("ip", "")).strip()
        try:
            net = ipaddress.IPv4Network(raw_ip, strict=True)
        except ValueError as exc:
            raise SyncError(f"targets[{tid}] invalid strict IPv4/CIDR {raw_ip!r}: {exc}") from exc
        if net.prefixlen < 24:
            raise SyncError(f"targets[{tid}] CIDR {net} is broader than /24")
        for bad in forbidden:
            if net.overlaps(bad):
                raise SyncError(f"targets[{tid}] destination {net} overlaps forbidden network {bad}")

        proto = str(item.get("proto", "")).strip().lower()
        if proto not in ("tcp", "udp"):
            raise SyncError(f"targets[{tid}] proto must be 'tcp' or 'udp', got {proto!r}")

        raw_ports = item.get("ports")
        if not isinstance(raw_ports, list) or not raw_ports:
            raise SyncError(f"targets[{tid}] ports must be a non-empty list")
        parsed_ports: list[PortSpec] = []
        for raw_p in raw_ports:
            ps = parse_port_spec(raw_p)
            tup = (str(net), proto, ps)
            if tup in seen_tuples:
                raise SyncError(f"Duplicate whitelist entry: {net} {proto}/{ps.to_str()}")
            seen_tuples.add(tup)
            parsed_ports.append(ps)

        targets.append(
            TargetRule(
                target_id=tid,
                network=net,
                proto=proto,
                ports=tuple(parsed_ports),
                description=str(item.get("description", "")).strip(),
            )
        )

    return WhitelistSpec(
        hub_name=str(hub.get("name", "intranet-hub")).strip() or "intranet-hub",
        et_iface=et_iface,
        hub_public_ip=hub_public_ip,
        hub_vpn_ip=hub_vpn_ip,
        vpn_subnet=vpn_subnet,
        xray_user=xray_user,
        xray_port=xray_port.start,
        xray_config_path=Path(str(xray.get("config_path", "/etc/xray-intranet/config.json"))),
        xray_service=str(xray.get("service_name", "xray-intranet.service")).strip(),
        reality_dest_ip=dest_ip,
        reality_dest_port=dest_port,
        reality_sni=reality_sni,
        min_client_ver=str(xray.get("min_client_ver", "1.8.0")).strip(),
        nft_table=nft_table,
        nft_config_path=Path(str(fw.get("config_path", "/etc/nftables.d/intranet-guard.nft"))),
        nft_service=str(fw.get("service_name", "intranet-guard.service")).strip(),
        ssh_port=ssh_port.start,
        et_protected_ports=et_protected,
        public_tcp_ports=pub_tcp,
        public_udp_ports=pub_udp,
        targets=tuple(targets),
    )


def extract_existing_xray_secrets(existing_cfg: dict[str, Any]) -> tuple[str, str, list[str]]:
    inbounds = existing_cfg.get("inbounds") or []
    if not inbounds or not isinstance(inbounds[0], dict):
        raise SyncError("Existing Xray config missing Reality inbound[0]")
    ib = inbounds[0]
    clients = (ib.get("settings") or {}).get("clients") or []
    rs = (ib.get("streamSettings") or {}).get("realitySettings") or {}
    uuid = str(clients[0].get("id", "")).strip() if clients and isinstance(clients[0], dict) else ""
    priv_key = str(rs.get("privateKey", "")).strip()
    short_ids = [str(s).strip() for s in (rs.get("shortIds") or []) if str(s).strip()]
    if not uuid or not priv_key or not short_ids:
        raise SyncError("Existing Xray config missing required id, privateKey, or shortIds")
    return uuid, priv_key, short_ids


def render_xray_config(spec: WhitelistSpec, existing_cfg: dict[str, Any]) -> dict[str, Any]:
    uuid, private_key, short_ids = extract_existing_xray_secrets(existing_cfg)

    allowed_cidrs = sorted(
        {str(t.network) for t in spec.targets},
        key=lambda c: (int(ipaddress.IPv4Network(c).network_address), ipaddress.IPv4Network(c).prefixlen),
    )
    final_rules: list[dict[str, Any]] = []
    if allowed_cidrs:
        final_rules.append({"action": "allow", "ip": allowed_cidrs})
    final_rules.append({"action": "block"})

    grouped: dict[tuple[str, str], list[PortSpec]] = defaultdict(list)
    for target in spec.targets:
        grouped[(str(target.network), target.proto)].extend(target.ports)

    routing_rules: list[dict[str, Any]] = []
    for cidr, proto in sorted(
        grouped.keys(),
        key=lambda k: (int(ipaddress.IPv4Network(k[0]).network_address), ipaddress.IPv4Network(k[0]).prefixlen, k[1]),
    ):
        ports_sorted = sorted(grouped[(cidr, proto)], key=lambda p: (p.start, p.end))
        routing_rules.append(
            {
                "type": "field",
                "ip": [cidr],
                "port": ",".join(p.to_str() for p in ports_sorted),
                "network": proto,
                "outboundTag": "direct-easytier",
            }
        )
    routing_rules.append({"type": "field", "network": "tcp,udp", "outboundTag": "blocked"})

    reality_settings: dict[str, Any] = {
        "show": False,
        "dest": spec.reality_dest,
        "xver": 0,
        "serverNames": [spec.reality_sni],
        "privateKey": private_key,
        "shortIds": short_ids,
    }
    if spec.min_client_ver:
        reality_settings["minClientVer"] = spec.min_client_ver

    return {
        "log": {"loglevel": "warning"},
        "inbounds": [
            {
                "tag": "intranet-reality-in",
                "listen": "0.0.0.0",
                "port": spec.xray_port,
                "protocol": "vless",
                "settings": {
                    "clients": [{"id": uuid, "email": "owner-intranet", "flow": "xtls-rprx-vision"}],
                    "decryption": "none",
                },
                "streamSettings": {
                    "network": "tcp",
                    "security": "reality",
                    "realitySettings": reality_settings,
                },
                "sniffing": {
                    "enabled": True,
                    "destOverride": ["http", "tls", "quic"],
                    "routeOnly": True,
                },
            }
        ],
        "outbounds": [
            {
                "tag": "blocked",
                "protocol": "blackhole",
                "settings": {"response": {"type": "none"}},
            },
            {
                "tag": "direct-easytier",
                "protocol": "freedom",
                "settings": {"domainStrategy": "AsIs", "finalRules": final_rules},
            },
        ],
        "routing": {
            "domainStrategy": "AsIs",
            "rules": routing_rules,
        },
    }


def render_nftables_config(spec: WhitelistSpec) -> str:
    tcp_items: list[tuple[ipaddress.IPv4Network, PortSpec, str]] = []
    udp_items: list[tuple[ipaddress.IPv4Network, PortSpec, str]] = []
    for target in spec.targets:
        addr = target.nft_addr()
        for port in target.ports:
            rec = (target.network, port, f"{addr} . {port.to_str()}")
            if target.proto == "tcp":
                tcp_items.append(rec)
            else:
                udp_items.append(rec)

    tcp_items.sort(key=lambda x: (int(x[0].network_address), x[0].prefixlen, x[1].start, x[1].end))
    udp_items.sort(key=lambda x: (int(x[0].network_address), x[0].prefixlen, x[1].start, x[1].end))

    def format_concat_set(name: str, items: list[tuple[Any, Any, str]]) -> str:
        lines = [f"    set {name} {{", "        type ipv4_addr . inet_service", "        flags interval"]
        if items:
            lines.append("        elements = {")
            for idx, (_, _, elem) in enumerate(items):
                comma = "," if idx < len(items) - 1 else ""
                lines.append(f"            {elem}{comma}")
            lines.append("        }")
        lines.append("    }")
        return "\n".join(lines)

    et_prot_str = ", ".join(p.to_str() for p in spec.et_protected_ports)
    pub_tcp_str = ", ".join(p.to_str() for p in spec.public_tcp_ports)
    pub_udp_str = ", ".join(p.to_str() for p in spec.public_udp_ports)
    tbl = spec.nft_table
    iface = spec.et_iface

    return f"""#!/usr/sbin/nft -f
# Auto-generated by sync-intranet-acl.py from SSOT whitelist.yaml.
# Hardened zero-public-egress firewall for EasyTier pure-intranet hub ({spec.hub_name}).

add table inet {tbl}
flush table inet {tbl}

table inet {tbl} {{
    set intranet_tcp_allow {{
        type ipv4_addr . inet_service
        flags interval
    }}
    set intranet_udp_allow {{
        type ipv4_addr . inet_service
        flags interval
    }}
    set easytier_protected_ports {{
        type inet_service
        flags interval
    }}
    set reality_dest_allow {{
        type ipv4_addr
        flags interval
    }}
}}

flush set inet {tbl} intranet_tcp_allow
flush set inet {tbl} intranet_udp_allow
flush set inet {tbl} easytier_protected_ports
flush set inet {tbl} reality_dest_allow

table inet {tbl} {{
{format_concat_set("intranet_tcp_allow", tcp_items)}

{format_concat_set("intranet_udp_allow", udp_items)}

    set easytier_protected_ports {{
        type inet_service
        flags interval
        elements = {{ {et_prot_str} }}
    }}

    set reality_dest_allow {{
        type ipv4_addr
        flags interval
        elements = {{ {spec.reality_dest_ip} }}
    }}

    chain input {{
        type filter hook input priority filter; policy drop;
        iifname "lo" accept
        ct state established,related accept
        ct state invalid counter drop

        # Anti-loop on {iface}: allow only established/related (above) and rate-limited ICMP
        iifname "{iface}" meta nfproto ipv4 icmp type echo-request limit rate 5/second burst 10 packets accept
        iifname "{iface}" meta nfproto ipv4 icmp type {{ destination-unreachable, time-exceeded, parameter-problem }} limit rate 10/second burst 20 packets accept
        iifname "{iface}" meta l4proto {{ tcp, udp }} th dport @easytier_protected_ports limit rate 5/second burst 10 packets log prefix "[ET-IN-LOOP-DENY] " level warn
        iifname "{iface}" meta l4proto {{ tcp, udp }} th dport @easytier_protected_ports counter drop
        iifname "{iface}" limit rate 5/second burst 10 packets log prefix "[ET-IN-DENY] " level warn
        iifname "{iface}" counter drop

        # Public/VPC interface (non-{iface})
        meta nfproto ipv4 icmp type echo-request limit rate 10/second burst 20 packets accept
        meta nfproto ipv4 icmp type {{ destination-unreachable, time-exceeded, parameter-problem }} limit rate 20/second burst 40 packets accept
        udp sport 67 udp dport 68 accept
        tcp dport {spec.ssh_port} ct state new limit rate 15/minute burst 20 packets accept
        tcp dport {spec.ssh_port} ct state new counter drop
        tcp dport {{ {pub_tcp_str} }} accept
        udp dport {{ {pub_udp_str} }} accept
        counter drop
    }}

    chain output {{
        type filter hook output priority filter; policy accept;
        ct state established,related accept

        # Kernel-level zero-public-egress compliance lock for {spec.xray_user}:
        # Literal IP Reality dest requires zero DNS; ONLY the exact /32 dest TCP port
        # is allowed off-{iface}. All other non-{iface} egress is rejected.
        meta skuid "{spec.xray_user}" oifname != "{iface}" ip daddr @reality_dest_allow tcp dport {spec.reality_dest_port} accept
        meta skuid "{spec.xray_user}" oifname != "{iface}" limit rate 5/minute burst 5 packets log prefix "[XRAY-PUB-DENY] " level warn
        meta skuid "{spec.xray_user}" oifname != "{iface}" counter reject with icmpx admin-prohibited

        # Strict SSOT intranet allowlist on {iface}
        oifname != "{iface}" return
        meta nfproto ipv4 ip protocol tcp ip daddr . tcp dport @intranet_tcp_allow accept
        meta nfproto ipv4 ip protocol udp ip daddr . udp dport @intranet_udp_allow accept
        meta nfproto ipv4 icmp type echo-request limit rate 5/second burst 10 packets accept
        limit rate 5/second burst 10 packets log prefix "[ET-OUT-DENY] " level warn
        counter reject with icmpx admin-prohibited
    }}

    chain forward {{
        type filter hook forward priority filter; policy drop;
    }}
}}
"""


def atomic_write(target: Path, content: str, *, mode: int, gid: int = -1) -> None:
    target.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp_name = tempfile.mkstemp(prefix=f".{target.name}.", dir=str(target.parent))
    tmp_path = Path(tmp_name)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as fh:
            fh.write(content)
            fh.flush()
            os.fsync(fh.fileno())
        os.chmod(tmp_path, mode)
        if gid != -1 and os.geteuid() == 0:
            os.chown(tmp_path, 0, gid)
        os.replace(tmp_path, target)
    except Exception:
        tmp_path.unlink(missing_ok=True)
        raise


def run_cmd(cmd: list[str], *, check: bool = True) -> subprocess.CompletedProcess[str]:
    proc = subprocess.run(cmd, text=True, capture_output=True, timeout=30)
    if check and proc.returncode != 0:
        detail = (proc.stderr or proc.stdout or "").strip()
        raise SyncError(f"Command failed ({proc.returncode}): {' '.join(cmd)}\n{detail}")
    return proc


def sync_acl(
    *,
    whitelist_path: Path,
    xray_config_override: Path | None = None,
    nft_config_override: Path | None = None,
    dry_run: bool = False,
    skip_reload: bool = False,
    backup_dir: Path | None = None,
    xray_bin: str = DEFAULT_XRAY_BIN,
    xray_service_override: str | None = None,
    nft_service_override: str | None = None,
    nft_cmd: str = DEFAULT_NFT_CMD,
    no_systemd: bool = False,
) -> dict[str, Any]:
    spec = load_whitelist(whitelist_path)
    xray_cfg_path = xray_config_override or spec.xray_config_path
    nft_cfg_path = nft_config_override or spec.nft_config_path
    xray_service = xray_service_override or spec.xray_service
    nft_service = nft_service_override or spec.nft_service

    if not xray_cfg_path.is_file():
        raise SyncError(f"Existing Xray config not found (initialize secrets first): {xray_cfg_path}")
    orig_xray_text = xray_cfg_path.read_text(encoding="utf-8")
    new_xray_cfg = render_xray_config(spec, json.loads(orig_xray_text))
    new_xray_text = json.dumps(new_xray_cfg, indent=2, ensure_ascii=False) + "\n"

    orig_nft_text = nft_cfg_path.read_text(encoding="utf-8") if nft_cfg_path.is_file() else None
    new_nft_text = render_nftables_config(spec)

    # Pre-flight validation using real binaries when present and not skipped
    with tempfile.TemporaryDirectory(prefix="sync-intranet-acl-") as td:
        tmp_dir = Path(td)
        tmp_xray = tmp_dir / "xray.json"
        tmp_xray.write_text(new_xray_text, encoding="utf-8")
        os.chmod(tmp_xray, 0o600)
        if xray_bin and Path(xray_bin).is_file():
            proc = run_cmd([xray_bin, "run", "-test", "-c", str(tmp_xray)])
            if "Configuration OK." not in (proc.stdout + proc.stderr):
                raise SyncError(f"Xray validation failed:\n{proc.stdout}\n{proc.stderr}")

        tmp_nft = tmp_dir / "guard.nft"
        tmp_nft.write_text(new_nft_text, encoding="utf-8")
        if nft_cmd and Path(nft_cmd).is_file() and os.geteuid() == 0:
            run_cmd([nft_cmd, "-c", "-f", str(tmp_nft)])

    xray_changed = new_xray_text != orig_xray_text
    nft_changed = new_nft_text != orig_nft_text

    result: dict[str, Any] = {
        "dry_run": dry_run,
        "xray_changed": xray_changed,
        "nft_changed": nft_changed,
        "xray_reloaded": False,
        "nft_reloaded": False,
        "backup_dir": None,
    }

    if dry_run:
        return result

    # Back up existing configs only when changes are about to be written
    resolved_backup: Path | None = None
    if xray_changed or nft_changed:
        ts = dt.datetime.now(dt.timezone.utc).strftime("%Y%m%d-%H%M%S")
        resolved_backup = backup_dir or (Path(DEFAULT_BACKUP_ROOT) / ts)
        resolved_backup.mkdir(parents=True, exist_ok=True)
        os.chmod(resolved_backup, 0o700)
        xray_bak = resolved_backup / "xray-config.json.bak"
        shutil.copy2(xray_cfg_path, xray_bak)
        os.chmod(xray_bak, 0o600)
        if orig_nft_text is not None:
            nft_bak = resolved_backup / "guard.nft.bak"
            nft_bak.write_text(orig_nft_text, encoding="utf-8")
            os.chmod(nft_bak, 0o600)
        result["backup_dir"] = str(resolved_backup)

    xray_gid = -1
    if os.geteuid() == 0:
        pwd.getpwnam(spec.xray_user)
        xray_gid = grp.getgrnam(spec.xray_user).gr_gid

    # Apply nftables first (kernel lock before opening Xray), then Xray
    if nft_changed:
        atomic_write(nft_cfg_path, new_nft_text, mode=0o644)
        if not skip_reload:
            if not no_systemd:
                is_active = (
                    subprocess.run(["systemctl", "is-active", "--quiet", nft_service], capture_output=True).returncode
                    == 0
                )
                run_cmd(["systemctl", "reload" if is_active else "start", nft_service])
            else:
                run_cmd([nft_cmd, "-f", str(nft_cfg_path)])
            result["nft_reloaded"] = True

    if xray_changed:
        atomic_write(xray_cfg_path, new_xray_text, mode=0o640 if os.geteuid() == 0 else 0o600, gid=xray_gid)
        if not skip_reload and not no_systemd:
            run_cmd(["systemctl", "restart", xray_service])
            result["xray_reloaded"] = True

    return result


def build_arg_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Synchronize SSOT whitelist.yaml to pure-intranet Xray Reality and nftables."
    )
    parser.add_argument("--whitelist", default=DEFAULT_WHITELIST, help="Path to SSOT whitelist.yaml")
    parser.add_argument("--xray-config", default=None, help="Override Xray config.json path")
    parser.add_argument("--nft-config", default=None, help="Override nftables guard config path")
    parser.add_argument("--dry-run", action="store_true", help="Validate only; do not write or reload")
    parser.add_argument("--skip-reload", action="store_true", help="Write configs without reloading services")
    parser.add_argument("--backup-dir", default=None, help="Directory for 0600 pre-edit backups")
    parser.add_argument("--xray-bin", default=DEFAULT_XRAY_BIN, help="Path to xray binary for -test validation")
    parser.add_argument("--xray-service", default=None, help="Override Xray systemd service name")
    parser.add_argument("--nft-service", default=None, help="Override nftables systemd service name")
    parser.add_argument("--nft-cmd", default=DEFAULT_NFT_CMD, help="Path to nft binary")
    parser.add_argument("--no-systemd", action="store_true", help="Reload nftables directly without systemctl")
    return parser


def main(argv: list[str] | None = None) -> int:
    args = build_arg_parser().parse_args(argv)
    res = sync_acl(
        whitelist_path=Path(args.whitelist),
        xray_config_override=Path(args.xray_config) if args.xray_config else None,
        nft_config_override=Path(args.nft_config) if args.nft_config else None,
        dry_run=args.dry_run,
        skip_reload=args.skip_reload,
        backup_dir=Path(args.backup_dir) if args.backup_dir else None,
        xray_bin=args.xray_bin,
        xray_service_override=args.xray_service,
        nft_service_override=args.nft_service,
        nft_cmd=args.nft_cmd,
        no_systemd=args.no_systemd,
    )
    print(json.dumps(res, sort_keys=True))
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except SyncError as err:
        print(f"ERROR: {err}", file=sys.stderr)
        sys.exit(1)
