#!/usr/bin/env python3
"""Unit tests for sync-intranet-acl.py using isolated RFC 5737 / 10.100.0.x fixtures."""

from __future__ import annotations

import copy
import importlib.util
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import yaml

SCRIPT_PATH = Path(__file__).resolve().parent / "sync-intranet-acl.py"
SPEC = importlib.util.spec_from_file_location("sync_intranet_acl", SCRIPT_PATH)
assert SPEC and SPEC.loader
MOD = importlib.util.module_from_spec(SPEC)
sys.modules["sync_intranet_acl"] = MOD
SPEC.loader.exec_module(MOD)


def make_base_whitelist(xray_path: Path, nft_path: Path) -> dict:
    return {
        "version": 1,
        "hub": {
            "name": "example-hub",
            "interface": "easytier0",
            "public_ip": "198.51.100.10",
            "vpn_ip": "10.100.0.1",
            "vpn_subnet": "10.100.0.0/24",
        },
        "xray": {
            "user": "xray-intranet",
            "port": 24443,
            "config_path": str(xray_path),
            "service_name": "xray-intranet.service",
            "reality_dest": "223.6.6.6:443",
            "reality_sni": "dns.alidns.com",
            "min_client_ver": "1.8.0",
        },
        "firewall": {
            "table": "intranet_guard",
            "config_path": str(nft_path),
            "service_name": "intranet-guard.service",
            "ssh_port": 22,
            "easytier_protected_ports": [22, 11010, 11012, 21115, 21116, 21117, 24443],
            "public_tcp_ports": [11010, 11012, 21115, 21116, 21117, 24443],
            "public_udp_ports": [11010, 21116],
        },
        "targets": [
            {
                "id": "node-a-ssh",
                "ip": "10.100.0.10/32",
                "proto": "tcp",
                "ports": [22, 21118],
                "description": "Linux node SSH + RustDesk",
            },
            {
                "id": "node-b-rustdesk",
                "ip": "10.100.0.20/32",
                "proto": "tcp",
                "ports": [21118],
                "description": "Windows node RustDesk",
            },
            {
                "id": "lan-server-ssh",
                "ip": "10.200.0.50/32",
                "proto": "tcp",
                "ports": [2222],
                "description": "LAN server via EasyTier subnet proxy",
            },
        ],
    }


def make_seed_xray() -> dict:
    return {
        "inbounds": [
            {
                "protocol": "vless",
                "settings": {"clients": [{"id": "00000000-0000-4000-8000-000000000001"}]},
                "streamSettings": {
                    "realitySettings": {
                        "privateKey": "EXAMPLE_PRIVATE_KEY_BASE64URL",
                        "shortIds": ["0123456789abcdef"],
                    }
                },
            }
        ],
        "outbounds": [{"tag": "blocked", "protocol": "blackhole"}],
    }


class TestSyncIntranetAcl(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory(prefix="test-intranet-acl-")
        self.root = Path(self.tmp.name)
        self.wl_path = self.root / "whitelist.yaml"
        self.xray_path = self.root / "xray.json"
        self.nft_path = self.root / "guard.nft"
        self.bak_dir = self.root / "backups"
        self.base_wl = make_base_whitelist(self.xray_path, self.nft_path)
        self.wl_path.write_text(yaml.safe_dump(self.base_wl, sort_keys=False), encoding="utf-8")
        self.xray_path.write_text(json.dumps(make_seed_xray(), indent=2), encoding="utf-8")

    def tearDown(self) -> None:
        self.tmp.cleanup()

    def _write_wl(self, cfg: dict) -> None:
        self.wl_path.write_text(yaml.safe_dump(cfg, sort_keys=False), encoding="utf-8")

    def test_schema_validation_rejects_bad_inputs(self) -> None:
        bad_mutations = [
            ("non-strict CIDR", lambda c: c["targets"][0].update({"ip": "10.100.0.10/24"})),
            ("broad /16 CIDR", lambda c: c["targets"][0].update({"ip": "10.100.0.0/16"})),
            ("loopback target", lambda c: c["targets"][0].update({"ip": "127.0.0.1/32"})),
            ("metadata target", lambda c: c["targets"][0].update({"ip": "169.254.169.254/32"})),
            ("cloud meta 100.100", lambda c: c["targets"][0].update({"ip": "100.100.100.200/32"})),
            ("hub vpn self IP", lambda c: c["targets"][0].update({"ip": "10.100.0.1/32"})),
            ("hub public self IP", lambda c: c["targets"][0].update({"ip": "198.51.100.10/32"})),
            ("port out of range", lambda c: c["targets"][0].update({"ports": [70000]})),
            ("reversed port range", lambda c: c["targets"][0].update({"ports": ["9000-8000"]})),
            ("bad proto", lambda c: c["targets"][0].update({"proto": "icmp"})),
            ("duplicate target id", lambda c: c["targets"].append(dict(c["targets"][1], ports=[8080]))),
            ("duplicate ip/proto/port", lambda c: c["targets"].append({
                "id": "dup-entry", "ip": "10.100.0.20/32", "proto": "tcp", "ports": [21118],
            })),
            ("non-literal reality dest", lambda c: c["xray"].update({"reality_dest": "cdn.example.com:443"})),
        ]
        for label, mutate in bad_mutations:
            with self.subTest(label=label):
                cfg = copy.deepcopy(self.base_wl)
                mutate(cfg)
                self._write_wl(cfg)
                with self.assertRaises(MOD.SyncError):
                    MOD.load_whitelist(self.wl_path)

    def test_rendered_xray_config_structure_and_secret_preservation(self) -> None:
        spec = MOD.load_whitelist(self.wl_path)
        rendered = MOD.render_xray_config(spec, make_seed_xray())

        # Fail-closed default outbound MUST be blackhole 'blocked' at index 0
        self.assertEqual(rendered["outbounds"][0]["tag"], "blocked")
        self.assertEqual(rendered["outbounds"][0]["protocol"], "blackhole")

        # direct-easytier freedom outbound with Xray v26 finalRules anti-SSRF allowlist
        direct_out = rendered["outbounds"][1]
        self.assertEqual(direct_out["tag"], "direct-easytier")
        self.assertEqual(direct_out["protocol"], "freedom")
        self.assertEqual(direct_out["settings"]["domainStrategy"], "AsIs")
        self.assertEqual(
            direct_out["settings"]["finalRules"],
            [
                {"action": "allow", "ip": ["10.100.0.10/32", "10.100.0.20/32", "10.200.0.50/32"]},
                {"action": "block"},
            ],
        )

        # Routing rules: exact IP+port -> direct-easytier, catch-all -> blocked
        rules = rendered["routing"]["rules"]
        self.assertEqual(rendered["routing"]["domainStrategy"], "AsIs")
        self.assertEqual(rules[-1], {"type": "field", "network": "tcp,udp", "outboundTag": "blocked"})
        self.assertEqual(
            rules[:-1],
            [
                {"type": "field", "ip": ["10.100.0.10/32"], "port": "22,21118", "network": "tcp", "outboundTag": "direct-easytier"},
                {"type": "field", "ip": ["10.100.0.20/32"], "port": "21118", "network": "tcp", "outboundTag": "direct-easytier"},
                {"type": "field", "ip": ["10.200.0.50/32"], "port": "2222", "network": "tcp", "outboundTag": "direct-easytier"},
            ],
        )

        # Inbound Reality secrets preserved and literal dest applied
        ib = rendered["inbounds"][0]
        self.assertEqual(ib["settings"]["clients"][0]["id"], "00000000-0000-4000-8000-000000000001")
        rs = ib["streamSettings"]["realitySettings"]
        self.assertEqual(rs["privateKey"], "EXAMPLE_PRIVATE_KEY_BASE64URL")
        self.assertEqual(rs["shortIds"], ["0123456789abcdef"])
        self.assertEqual(rs["dest"], "223.6.6.6:443")
        self.assertEqual(rs["serverNames"], ["dns.alidns.com"])
        self.assertEqual(rs["minClientVer"], "1.8.0")
        self.assertTrue(ib["sniffing"]["routeOnly"])

        # Empty targets emits fail-closed finalRules=[{"action": "block"}]
        cfg_empty = copy.deepcopy(self.base_wl)
        cfg_empty["targets"] = []
        self._write_wl(cfg_empty)
        empty_rendered = MOD.render_xray_config(MOD.load_whitelist(self.wl_path), rendered)
        self.assertEqual(empty_rendered["outbounds"][1]["settings"]["finalRules"], [{"action": "block"}])
        self.assertEqual(empty_rendered["routing"]["rules"], [{"type": "field", "network": "tcp,udp", "outboundTag": "blocked"}])

    def test_rendered_nftables_guard_security_invariants(self) -> None:
        spec = MOD.load_whitelist(self.wl_path)
        nft_text = MOD.render_nftables_config(spec)

        # Atomic set flushes so removed entries never linger on reload
        for set_name in ("intranet_tcp_allow", "intranet_udp_allow", "easytier_protected_ports", "reality_dest_allow"):
            self.assertIn(f"flush set inet intranet_guard {set_name}", nft_text)

        # Exact /32 pinned Reality dest & zero-public-egress skuid lock (NO lo:53 DNS hole)
        self.assertIn("elements = { 223.6.6.6 }", nft_text)
        self.assertNotIn("127.0.0.53", nft_text)
        self.assertIn(
            'meta skuid "xray-intranet" oifname != "easytier0" ip daddr @reality_dest_allow tcp dport 443 accept',
            nft_text,
        )
        self.assertIn(
            'meta skuid "xray-intranet" oifname != "easytier0" limit rate 5/minute burst 5 packets log prefix "[XRAY-PUB-DENY] " level warn',
            nft_text,
        )
        self.assertIn(
            'meta skuid "xray-intranet" oifname != "easytier0" counter reject with icmpx admin-prohibited',
            nft_text,
        )

        # Anti-loop on easytier0 & default-drop input/forward
        self.assertIn("type filter hook input priority filter; policy drop;", nft_text)
        self.assertIn("type filter hook forward priority filter; policy drop;", nft_text)
        self.assertIn('iifname "easytier0" meta l4proto { tcp, udp } th dport @easytier_protected_ports counter drop', nft_text)
        self.assertIn("10.100.0.10 . 22", nft_text)
        self.assertIn("10.100.0.10 . 21118", nft_text)
        self.assertIn("10.100.0.20 . 21118", nft_text)
        self.assertIn("10.200.0.50 . 2222", nft_text)

    def test_dry_run_writes_nothing(self) -> None:
        orig_xray = self.xray_path.read_text(encoding="utf-8")
        res = MOD.sync_acl(
            whitelist_path=self.wl_path,
            dry_run=True,
            backup_dir=self.bak_dir,
            xray_bin="/nonexistent/xray",
            nft_cmd="/nonexistent/nft",
        )
        self.assertTrue(res["dry_run"])
        self.assertTrue(res["xray_changed"])
        self.assertTrue(res["nft_changed"])
        self.assertFalse(res["xray_reloaded"])
        self.assertFalse(res["nft_reloaded"])
        self.assertEqual(self.xray_path.read_text(encoding="utf-8"), orig_xray)
        self.assertFalse(self.nft_path.exists())
        self.assertFalse(self.bak_dir.exists())

    def test_idempotency_and_reload_skip_on_second_run(self) -> None:
        with mock.patch.object(MOD, "run_cmd") as mock_run, mock.patch.object(
            MOD.subprocess, "run", return_value=mock.Mock(returncode=0)
        ):
            # Run 1: both files change -> reloads both services
            res1 = MOD.sync_acl(
                whitelist_path=self.wl_path,
                backup_dir=self.bak_dir,
                xray_bin="/nonexistent/xray",
                nft_cmd="/nonexistent/nft",
            )
            self.assertTrue(res1["xray_changed"])
            self.assertTrue(res1["nft_changed"])
            self.assertTrue(res1["xray_reloaded"])
            self.assertTrue(res1["nft_reloaded"])
            self.assertTrue((self.bak_dir / "xray-config.json.bak").is_file())
            self.assertEqual(mock_run.call_count, 2)

            # Run 2: unchanged SSOT -> zero changes, zero reloads
            mock_run.reset_mock()
            res2 = MOD.sync_acl(
                whitelist_path=self.wl_path,
                backup_dir=self.root / "backups2",
                xray_bin="/nonexistent/xray",
                nft_cmd="/nonexistent/nft",
            )
            self.assertFalse(res2["xray_changed"])
            self.assertFalse(res2["nft_changed"])
            self.assertFalse(res2["xray_reloaded"])
            self.assertFalse(res2["nft_reloaded"])
            self.assertEqual(mock_run.call_count, 0)
            self.assertFalse((self.root / "backups2").exists())

            # Run 3: --skip-reload writes updated target without invoking systemctl
            cfg_mod = copy.deepcopy(self.base_wl)
            cfg_mod["targets"] = [cfg_mod["targets"][0]]
            self._write_wl(cfg_mod)
            res3 = MOD.sync_acl(
                whitelist_path=self.wl_path,
                skip_reload=True,
                backup_dir=self.root / "backups3",
                xray_bin="/nonexistent/xray",
                nft_cmd="/nonexistent/nft",
            )
            self.assertTrue(res3["xray_changed"])
            self.assertTrue(res3["nft_changed"])
            self.assertFalse(res3["xray_reloaded"])
            self.assertFalse(res3["nft_reloaded"])
            self.assertEqual(mock_run.call_count, 0)
            self.assertNotIn("10.200.0.50", self.nft_path.read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main()
