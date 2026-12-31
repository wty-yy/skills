#!/usr/bin/env python3
"""Collect persistent Hysteria2 + 3x-ui per-user traffic stats and NIC deltas, and render merged reports.

Zero third-party dependencies (Python 3 stdlib only).
"""

import argparse
import contextlib
import datetime as dt
import fcntl
import ipaddress
import json
import os
from pathlib import Path
import re
import socket
import sqlite3
import subprocess
import sys
import tempfile
import time
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen


DEFAULT_HY2_CONFIG = '/etc/hysteria/config.yaml'
DEFAULT_XUI_DB = '/etc/x-ui/x-ui.db'
DEFAULT_STATE_DIR = '/var/lib/vps-traffic-stats'
DEFAULT_ALIASES_FILE = '/etc/vps-traffic-stats/aliases.json'
DEFAULT_USAGE_CANDIDATES = (
    '/var/lib/racknerd-subscription/usage.json',
    '/var/cache/racknerd-traffic/status.json',
)
DEFAULT_HY2_SERVICE = 'hysteria-server.service'
DEFAULT_PROC_NET_DEV = '/proc/net/dev'
DEFAULT_PROC_NET_ROUTE = '/proc/net/route'
HTTP_TIMEOUT = 3.0
SCHEMA_VERSION = 1
STALE_USAGE_SECONDS = 1800

VIRTUAL_IFACE_PREFIXES = (
    'lo', 'docker', 'br-', 'veth', 'virbr', 'zt', 'et', 'tun', 'tap', 'Meta', 'utun', 'wg', 'tailscale',
)

TRANSPORT_SUFFIX_RE = re.compile(
    r'[-_](?:reality|vmess|vless|xhttp|splithttp|ws|hy2|hysteria2?|direct|cf)$',
    re.IGNORECASE,
)
NODE_PREFIX_RE = re.compile(r'^(?:rn|racknerd)(\d+)[-_](.+)$', re.IGNORECASE)
RACKNERD_NODE_RE = re.compile(r'^racknerd(\d+)$', re.IGNORECASE)
COMPOSITE_XRAY_KEY_RE = re.compile(r'^(\d+):(.*)$')


def utc_now_ts() -> int:
    return int(time.time())


def utc_month_key(ts: int | None = None) -> str:
    now = dt.datetime.fromtimestamp(ts if ts is not None else time.time(), tz=dt.timezone.utc)
    return now.strftime('%Y-%m')


def utc_month_start_ts(month_str: str) -> int | None:
    try:
        year_s, mon_s = month_str.split('-', 1)
        return int(dt.datetime(int(year_s), int(mon_s), 1, tzinfo=dt.timezone.utc).timestamp())
    except Exception:
        return None


def format_bytes(num_bytes: int, max_unit: str = 'TiB') -> str:
    """Format byte counts cleanly; set max_unit='GiB' to match RackNerd 3000.00 GiB billing display."""
    units = ('B', 'KiB', 'MiB', 'GiB', 'TiB')
    cap = max_unit if max_unit in units else 'TiB'
    val = float(max(0, int(num_bytes)))
    for unit in units:
        if val < 1024.0 or unit == cap:
            if unit == 'B':
                return f'{int(val)} B'
            return f'{val:.2f} {unit}'
        val /= 1024.0
    return f'{val:.2f} {cap}'


def is_loopback_listen(listen_addr: str) -> bool:
    raw = (listen_addr or '').strip()
    if not raw:
        return False
    host = raw
    if raw.startswith('['):
        end = raw.find(']')
        if end == -1:
            return False
        host = raw[1:end]
    elif ':' in raw:
        host = raw.rsplit(':', 1)[0]
    host = host.strip().lower()
    if host == 'localhost':
        return True
    try:
        return ipaddress.ip_address(host).is_loopback
    except ValueError:
        return False


def _strip_yaml_scalar(value: str) -> str:
    """Parse single-quoted, double-quoted, or unquoted YAML scalars with optional trailing # comments."""
    value = value.strip()
    if not value:
        return ''
    if value[0] == '"':
        chars = []
        i = 1
        n = len(value)
        while i < n:
            ch = value[i]
            if ch == '\\' and i + 1 < n:
                nxt = value[i + 1]
                escapes = {'"': '"', '\\': '\\', 'n': '\n', 'r': '\r', 't': '\t'}
                chars.append(escapes.get(nxt, nxt))
                i += 2
                continue
            if ch == '"':
                return ''.join(chars)
            chars.append(ch)
            i += 1
        return ''.join(chars)
    if value[0] == "'":
        chars = []
        i = 1
        n = len(value)
        while i < n:
            ch = value[i]
            if ch == "'":
                if i + 1 < n and value[i + 1] == "'":
                    chars.append("'")
                    i += 2
                    continue
                return ''.join(chars)
            chars.append(ch)
            i += 1
        return ''.join(chars)
    # Unquoted scalar: strip inline YAML comment preceded by whitespace
    for idx, ch in enumerate(value):
        if ch == '#' and (idx == 0 or value[idx - 1] in (' ', '\t')):
            return value[:idx].strip()
    return value


def parse_hysteria_config(config_path: Path) -> dict:
    """Parse trafficStats and auth.userpass keys from Hysteria2 YAML using stdlib only."""
    result = {'listen': None, 'secret': None, 'users': []}
    if not config_path.is_file():
        return result
    text = config_path.read_text(encoding='utf-8', errors='replace')

    lines = text.splitlines()
    section = None
    section_indent = -1
    sub_section = None
    sub_indent = -1

    for raw_line in lines:
        stripped = raw_line.strip()
        if not stripped or stripped.startswith('#'):
            continue
        indent = len(raw_line) - len(raw_line.lstrip(' '))

        if indent == 0:
            sub_section = None
            sub_indent = -1
            if stripped.startswith('trafficStats:'):
                section = 'trafficStats'
                section_indent = indent
                inline = stripped[len('trafficStats:'):].strip()
                if inline.startswith('{') and inline.endswith('}'):
                    for part in inline[1:-1].split(','):
                        if ':' in part:
                            k, v = part.split(':', 1)
                            k = k.strip().strip('"\'')
                            if k == 'listen':
                                result['listen'] = _strip_yaml_scalar(v)
                            elif k == 'secret':
                                result['secret'] = _strip_yaml_scalar(v)
            elif stripped.startswith('auth:'):
                section = 'auth'
                section_indent = indent
            else:
                section = None
                section_indent = -1
            continue

        if section == 'trafficStats' and indent > section_indent:
            if ':' in stripped:
                k, v = stripped.split(':', 1)
                k = k.strip().strip('"\'')
                if k == 'listen':
                    result['listen'] = _strip_yaml_scalar(v)
                elif k == 'secret':
                    result['secret'] = _strip_yaml_scalar(v)
        elif section == 'auth' and indent > section_indent:
            if sub_section == 'userpass' and indent <= sub_indent:
                sub_section = None
                sub_indent = -1
            if sub_section is None and stripped.startswith('userpass:'):
                sub_section = 'userpass'
                sub_indent = indent
                inline = stripped[len('userpass:'):].strip()
                if inline.startswith('{') and inline.endswith('}'):
                    for part in inline[1:-1].split(','):
                        if ':' in part:
                            user = part.split(':', 1)[0].strip().strip('"\'')
                            if user and user not in result['users']:
                                result['users'].append(user)
            elif sub_section == 'userpass' and indent > sub_indent and ':' in stripped:
                user = stripped.split(':', 1)[0].strip().strip('"\'')
                if user and user not in result['users']:
                    result['users'].append(user)

    return result


def get_hysteria_instance_id(service_name: str = DEFAULT_HY2_SERVICE) -> str | None:
    """Return a unique instance identifier for the currently running hysteria-server process."""
    try:
        out = subprocess.check_output(
            [
                'systemctl', 'show',
                '-p', 'MainPID',
                '-p', 'ExecMainStartTimestampMonotonic',
                service_name,
            ],
            text=True,
            stderr=subprocess.DEVNULL,
            timeout=3,
        )
        props = {}
        for line in out.splitlines():
            if '=' in line:
                k, v = line.split('=', 1)
                props[k.strip()] = v.strip()
        pid = int(props.get('MainPID', '0') or '0')
        start_mono = props.get('ExecMainStartTimestampMonotonic', '0') or '0'
        if pid > 0:
            return f'{pid}:{start_mono}'
    except Exception:
        pass
    return None


def fetch_hysteria_endpoint(
    listen_addr: str,
    secret: str,
    endpoint: str,
    timeout: float = HTTP_TIMEOUT,
) -> dict:
    if not is_loopback_listen(listen_addr):
        raise ValueError(f'Refusing non-loopback trafficStats listen address: {listen_addr}')
    url = f'http://{listen_addr}/{endpoint.lstrip("/")}'
    headers = {'User-Agent': 'vps-traffic-stats/1.0'}
    if secret:
        headers['Authorization'] = secret
    req = Request(url, headers=headers, method='GET')
    try:
        with urlopen(req, timeout=timeout) as resp:
            if resp.status != 200:
                raise RuntimeError(f'HTTP {resp.status} from trafficStats /{endpoint}')
            data = json.loads(resp.read().decode('utf-8'))
    except HTTPError as exc:
        raise RuntimeError(f'HTTP {exc.code} from trafficStats /{endpoint}') from None
    except URLError as exc:
        raise RuntimeError(f'Connection error to trafficStats /{endpoint}: {exc.reason}') from None
    if not isinstance(data, dict):
        raise RuntimeError(f'Unexpected JSON payload from /{endpoint}')
    return data


def _xray_client_key(inbound_id: int, email: str) -> str:
    return f'{int(inbound_id)}:{email}'


def _extract_xray_email(key: str, entry: dict) -> str:
    if isinstance(entry, dict) and entry.get('email'):
        return str(entry['email'])
    m = COMPOSITE_XRAY_KEY_RE.match(key)
    if m:
        return m.group(2)
    return key


def read_xui_traffics(db_path: Path) -> dict[str, dict]:
    """Read per-client cumulative traffic keyed by (inbound_id, email) from 3x-ui SQLite DB (read-only)."""
    if not db_path.is_file():
        return {}
    uri = f'file:{db_path}?mode=ro'
    conn = sqlite3.connect(uri, uri=True, timeout=5.0)
    try:
        inbound_proto: dict[int, str] = {}
        try:
            for row in conn.execute('SELECT id, protocol, stream_settings, remark FROM inbounds'):
                inb_id, proto, stream_raw, remark = row
                proto = (proto or 'unknown').lower()
                label = proto
                if proto == 'vless':
                    try:
                        stream = json.loads(stream_raw) if stream_raw else {}
                    except Exception:
                        stream = {}
                    sec = (stream.get('security') or '').lower()
                    net = (stream.get('network') or '').lower()
                    if sec == 'reality':
                        label = 'reality'
                    elif net in ('xhttp', 'splithttp'):
                        label = 'xhttp'
                    elif net == 'ws':
                        label = 'vless-ws'
                    else:
                        label = f'vless-{net}' if net else 'vless'
                inbound_proto[int(inb_id)] = label
        except sqlite3.OperationalError:
            pass

        clients: dict[str, dict] = {}
        for row in conn.execute('SELECT inbound_id, email, up, down, enable FROM client_traffics'):
            inb_id, email, up_b, down_b, enable = row
            if not email:
                continue
            inb_int = int(inb_id)
            proto = inbound_proto.get(inb_int, 'xray')
            up_i = max(0, int(up_b or 0))
            down_i = max(0, int(down_b or 0))
            key = _xray_client_key(inb_int, email)
            if key in clients:
                clients[key]['up'] += up_i
                clients[key]['down'] += down_i
            else:
                clients[key] = {
                    'email': email,
                    'up': up_i,
                    'down': down_i,
                    'protocol': proto,
                    'inbound_id': inb_int,
                    'enable': bool(enable),
                }
        return clients
    finally:
        conn.close()


def detect_default_nic(
    proc_net_dev: Path = Path(DEFAULT_PROC_NET_DEV),
    proc_net_route: Path = Path(DEFAULT_PROC_NET_ROUTE),
) -> str | None:
    """Detect the primary WAN network interface from /proc/net/route or /proc/net/dev."""
    if proc_net_route.is_file():
        try:
            lines = proc_net_route.read_text(encoding='utf-8', errors='replace').splitlines()
            for line in lines[1:]:
                fields = line.split()
                if len(fields) >= 2 and fields[1] == '00000000':
                    return fields[0]
        except OSError:
            pass
    counters = read_proc_net_dev(proc_net_dev)
    for iface in counters:
        if not any(iface.startswith(prefix) for prefix in VIRTUAL_IFACE_PREFIXES):
            return iface
    return None


def read_proc_net_dev(proc_net_dev: Path = Path(DEFAULT_PROC_NET_DEV)) -> dict[str, dict[str, int]]:
    """Parse /proc/net/dev into {iface: {'rx': rx_bytes, 'tx': tx_bytes}}."""
    if not proc_net_dev.is_file():
        return {}
    result: dict[str, dict[str, int]] = {}
    try:
        lines = proc_net_dev.read_text(encoding='utf-8', errors='replace').splitlines()
    except OSError:
        return {}
    for line in lines[2:]:
        if ':' not in line:
            continue
        iface_raw, rest = line.split(':', 1)
        iface = iface_raw.strip()
        cols = rest.split()
        if not iface or len(cols) < 9:
            continue
        try:
            rx_bytes = max(0, int(cols[0]))
            tx_bytes = max(0, int(cols[8]))
        except ValueError:
            continue
        result[iface] = {'rx': rx_bytes, 'tx': tx_bytes}
    return result


def load_aliases(aliases_path: Path | None) -> dict[str, str]:
    if not aliases_path or not aliases_path.is_file():
        return {}
    try:
        data = json.loads(aliases_path.read_text(encoding='utf-8'))
        if isinstance(data, dict):
            return {str(k): str(v) for k, v in data.items()}
    except Exception:
        pass
    return {}


def normalize_user(
    email: str,
    known_hy2_users: set[str] | list[str] | None = None,
    aliases: dict[str, str] | None = None,
) -> str:
    """Map protocol-scoped client emails (rn101-alice-reality, rn202-bob-xhttp, racknerd303-vmess) to canonical user."""
    raw = (email or '').strip()
    if not raw:
        return 'unknown'
    if aliases and raw in aliases:
        return aliases[raw]
    known = set(known_hy2_users or ())
    if raw in known:
        return raw

    base = raw
    m = NODE_PREFIX_RE.match(base)
    if m:
        node_num, rest = m.group(1), m.group(2)
        stripped = TRANSPORT_SUFFIX_RE.sub('', rest)
        if rest.lower() in (
            'vmess', 'vless', 'xhttp', 'splithttp', 'reality', 'ws', 'hy2', 'hysteria', 'hysteria2', 'direct',
        ):
            for cand in (f'rn{node_num}', f'racknerd{node_num}'):
                if cand in known:
                    return cand
            return f'rn{node_num}'
        if stripped:
            return stripped

    stripped_raw = TRANSPORT_SUFFIX_RE.sub('', base)
    if stripped_raw in known:
        return stripped_raw
    m_rn = RACKNERD_NODE_RE.match(stripped_raw)
    if m_rn:
        cand = f'rn{m_rn.group(1)}'
        if cand in known:
            return cand
    return raw


def empty_state(now_ts: int) -> dict:
    return {
        'schema_version': SCHEMA_VERSION,
        'created_at': now_ts,
        'updated_at': now_ts,
        'hysteria': {
            'instance_id': None,
            'last_raw': {},
            'cumulative': {},
            'monthly': {},
        },
        'xray': {
            'monthly_since': None,
            'last_raw': {},
            'monthly': {},
        },
        'nic': {
            'iface': None,
            'monthly_since': None,
            'last_raw': None,
            'cumulative': {'rx': 0, 'tx': 0},
            'monthly': {},
        },
    }


def load_state(state_file: Path, now_ts: int) -> dict:
    if not state_file.is_file():
        return empty_state(now_ts)
    try:
        data = json.loads(state_file.read_text(encoding='utf-8'))
        if not isinstance(data, dict) or 'hysteria' not in data:
            raise ValueError('invalid state structure')
        data.setdefault('schema_version', SCHEMA_VERSION)
        data.setdefault('created_at', now_ts)
        data.setdefault('updated_at', now_ts)
        hy = data.setdefault('hysteria', {})
        hy.setdefault('instance_id', None)
        hy.setdefault('last_raw', {})
        hy.setdefault('cumulative', {})
        hy.setdefault('monthly', {})
        xr = data.setdefault('xray', {})
        xr.setdefault('monthly_since', None)
        xr.setdefault('last_raw', {})
        xr.setdefault('monthly', {})
        nic = data.setdefault('nic', {})
        nic.setdefault('iface', None)
        nic.setdefault('monthly_since', None)
        nic.setdefault('last_raw', None)
        nic.setdefault('cumulative', {'rx': 0, 'tx': 0})
        nic.setdefault('monthly', {})
        return data
    except Exception as exc:
        backup = state_file.with_name(f'{state_file.name}.corrupt.{now_ts}')
        try:
            os.replace(state_file, backup)
        except OSError:
            pass
        print(f'vps-traffic-stats: recovered from corrupt state ({exc})', file=sys.stderr)
        return empty_state(now_ts)


def save_state_atomic(state_file: Path, state: dict) -> None:
    state_file.parent.mkdir(parents=True, exist_ok=True)
    os.chmod(state_file.parent, 0o700)
    fd, tmp_name = tempfile.mkstemp(dir=state_file.parent, prefix='.state.', suffix='.tmp')
    try:
        with os.fdopen(fd, 'w', encoding='utf-8') as out:
            json.dump(state, out, indent=2, sort_keys=True)
            out.write('\n')
            out.flush()
            os.fsync(out.fileno())
        os.chmod(tmp_name, 0o600)
        os.replace(tmp_name, state_file)
    finally:
        if os.path.exists(tmp_name):
            os.unlink(tmp_name)


@contextlib.contextmanager
def state_lock(state_dir: Path):
    state_dir.mkdir(parents=True, exist_ok=True)
    os.chmod(state_dir, 0o700)
    lock_path = state_dir / '.lock'
    fd = os.open(lock_path, os.O_CREAT | os.O_RDWR, 0o600)
    try:
        fcntl.flock(fd, fcntl.LOCK_EX)
        yield
    finally:
        try:
            fcntl.flock(fd, fcntl.LOCK_UN)
        finally:
            os.close(fd)


def _add_pair(bucket: dict, user: str, k1: str, v1: int, k2: str, v2: int, extra: dict | None = None) -> None:
    entry = bucket.setdefault(user, {k1: 0, k2: 0})
    entry[k1] = int(entry.get(k1, 0)) + int(v1)
    entry[k2] = int(entry.get(k2, 0)) + int(v2)
    if extra:
        entry.update(extra)


def apply_hysteria_sample(
    state: dict,
    raw_traffic: dict,
    instance_id: str | None,
    month_key: str,
) -> dict[str, tuple[int, int]]:
    """Accumulate Hysteria2 traffic deltas into cumulative and monthly buckets, restart-safely."""
    hy = state['hysteria']
    prev_instance = hy.get('instance_id')
    prev_raw = hy.get('last_raw') or {}
    restarted = (
        instance_id is not None
        and prev_instance is not None
        and instance_id != prev_instance
    )

    deltas: dict[str, tuple[int, int]] = {}
    new_raw: dict[str, dict[str, int]] = {}
    month_bucket = hy['monthly'].setdefault(month_key, {})

    for user, counters in raw_traffic.items():
        if not isinstance(counters, dict):
            continue
        curr_tx = max(0, int(counters.get('tx', 0) or 0))
        curr_rx = max(0, int(counters.get('rx', 0) or 0))
        new_raw[user] = {'tx': curr_tx, 'rx': curr_rx}

        if restarted or user not in prev_raw:
            d_tx = curr_tx
            d_rx = curr_rx
        else:
            prev_tx = max(0, int(prev_raw[user].get('tx', 0) or 0))
            prev_rx = max(0, int(prev_raw[user].get('rx', 0) or 0))
            d_tx = (curr_tx - prev_tx) if curr_tx >= prev_tx else curr_tx
            d_rx = (curr_rx - prev_rx) if curr_rx >= prev_rx else curr_rx

        if d_tx > 0 or d_rx > 0:
            _add_pair(hy['cumulative'], user, 'tx', d_tx, 'rx', d_rx)
            _add_pair(month_bucket, user, 'tx', d_tx, 'rx', d_rx)
            deltas[user] = (d_tx, d_rx)

    hy['last_raw'] = new_raw
    if instance_id is not None:
        hy['instance_id'] = instance_id
    return deltas


def apply_xray_sample(
    state: dict,
    live_xray: dict[str, dict],
    month_key: str,
    now_ts: int,
) -> dict[str, tuple[int, int]]:
    """Track Xray monthly deltas keyed by (inbound_id, email), seamlessly migrating legacy plain-email keys."""
    xr = state['xray']
    prev_raw = xr.get('last_raw') or {}
    deltas: dict[str, tuple[int, int]] = {}

    if xr.get('monthly_since') is None:
        xr['monthly_since'] = now_ts
        xr['last_raw'] = {
            key: {
                'email': _extract_xray_email(key, info),
                'inbound_id': info.get('inbound_id'),
                'up': info['up'],
                'down': info['down'],
                'protocol': info['protocol'],
            }
            for key, info in live_xray.items()
        }
        xr['monthly'].setdefault(month_key, {})
        return deltas

    month_bucket = xr['monthly'].setdefault(month_key, {})
    new_raw = dict(prev_raw)

    # Count how many live inbounds share each email to migrate legacy plain-email keys safely
    email_counts: dict[str, int] = {}
    for key, info in live_xray.items():
        em = _extract_xray_email(key, info)
        email_counts[em] = email_counts.get(em, 0) + 1

    migrated_legacy: set[str] = set()
    for key, info in live_xray.items():
        email = _extract_xray_email(key, info)
        curr_up = max(0, int(info['up']))
        curr_down = max(0, int(info['down']))
        proto = info['protocol']
        inb_id = info.get('inbound_id')

        prev_entry = None
        if key in prev_raw:
            prev_entry = prev_raw[key]
        elif email in prev_raw and email not in migrated_legacy:
            # Seamless upgrade from legacy state.json keyed by email alone:
            # avoid fabricating huge deltas from all-time counters.
            legacy = prev_raw[email]
            if email_counts.get(email, 0) == 1:
                prev_entry = legacy
                migrated_legacy.add(email)
                new_raw.pop(email, None)
            else:
                # Multiple inbounds share this legacy email: baseline without double-counting
                prev_entry = {'up': curr_up, 'down': curr_down}

        if prev_entry is None:
            d_up = curr_up
            d_down = curr_down
        else:
            prev_up = max(0, int(prev_entry.get('up', 0) or 0))
            prev_down = max(0, int(prev_entry.get('down', 0) or 0))
            d_up = (curr_up - prev_up) if curr_up >= prev_up else curr_up
            d_down = (curr_down - prev_down) if curr_down >= prev_down else curr_down

        new_raw[key] = {
            'email': email,
            'inbound_id': inb_id,
            'up': curr_up,
            'down': curr_down,
            'protocol': proto,
        }
        if d_up > 0 or d_down > 0:
            _add_pair(
                month_bucket,
                key,
                'up',
                d_up,
                'down',
                d_down,
                extra={'email': email, 'inbound_id': inb_id, 'protocol': proto},
            )
            deltas[key] = (d_up, d_down)

    xr['last_raw'] = new_raw
    return deltas


def apply_nic_sample(
    state: dict,
    nic_counters: dict[str, dict[str, int]],
    iface: str | None,
    month_key: str,
    now_ts: int,
) -> tuple[int, int] | None:
    """Track /proc/net/dev RX/TX monthly & cumulative deltas safely across reboots."""
    if not iface or iface not in nic_counters:
        return None
    nic = state.setdefault('nic', {
        'iface': None,
        'monthly_since': None,
        'last_raw': None,
        'cumulative': {'rx': 0, 'tx': 0},
        'monthly': {},
    })
    curr_rx = max(0, int(nic_counters[iface].get('rx', 0) or 0))
    curr_tx = max(0, int(nic_counters[iface].get('tx', 0) or 0))
    prev_iface = nic.get('iface')
    prev_raw = nic.get('last_raw')

    if nic.get('monthly_since') is None or prev_raw is None or (prev_iface and prev_iface != iface):
        nic['iface'] = iface
        nic['monthly_since'] = now_ts
        nic['last_raw'] = {'rx': curr_rx, 'tx': curr_tx}
        nic['monthly'].setdefault(month_key, {'rx': 0, 'tx': 0})
        return (0, 0)

    prev_rx = max(0, int(prev_raw.get('rx', 0) or 0))
    prev_tx = max(0, int(prev_raw.get('tx', 0) or 0))
    d_rx = (curr_rx - prev_rx) if curr_rx >= prev_rx else curr_rx
    d_tx = (curr_tx - prev_tx) if curr_tx >= prev_tx else curr_tx

    nic['iface'] = iface
    nic['last_raw'] = {'rx': curr_rx, 'tx': curr_tx}
    cum = nic.setdefault('cumulative', {'rx': 0, 'tx': 0})
    cum['rx'] = int(cum.get('rx', 0)) + d_rx
    cum['tx'] = int(cum.get('tx', 0)) + d_tx
    m_bucket = nic['monthly'].setdefault(month_key, {'rx': 0, 'tx': 0})
    m_bucket['rx'] = int(m_bucket.get('rx', 0)) + d_rx
    m_bucket['tx'] = int(m_bucket.get('tx', 0)) + d_tx
    return (d_rx, d_tx)


def collect_once(
    hy2_config_path: Path,
    xui_db_path: Path,
    state_dir: Path,
    service_name: str = DEFAULT_HY2_SERVICE,
    now_ts: int | None = None,
    quiet: bool = False,
    nic_iface: str | None = None,
    proc_net_dev: Path = Path(DEFAULT_PROC_NET_DEV),
    proc_net_route: Path = Path(DEFAULT_PROC_NET_ROUTE),
) -> dict:
    ts = utc_now_ts() if now_ts is None else now_ts
    month_key = utc_month_key(ts)
    state_file = state_dir / 'state.json'
    hy_cfg = parse_hysteria_config(hy2_config_path)

    with state_lock(state_dir):
        state = load_state(state_file, ts)
        hy_deltas = {}
        hy_error = None
        if hy_cfg.get('listen'):
            try:
                raw_traffic = fetch_hysteria_endpoint(
                    hy_cfg['listen'],
                    hy_cfg.get('secret') or '',
                    'traffic',
                )
                inst_id = get_hysteria_instance_id(service_name)
                hy_deltas = apply_hysteria_sample(state, raw_traffic, inst_id, month_key)
            except Exception as exc:
                hy_error = str(exc)
                if not quiet:
                    print(f'vps-traffic-stats: Hysteria2 poll skipped: {exc}', file=sys.stderr)

        xr_deltas = {}
        xr_error = None
        try:
            live_xray = read_xui_traffics(xui_db_path)
            if live_xray:
                xr_deltas = apply_xray_sample(state, live_xray, month_key, ts)
        except Exception as exc:
            xr_error = str(exc)
            if not quiet:
                print(f'vps-traffic-stats: 3x-ui poll skipped: {exc}', file=sys.stderr)

        nic_delta = None
        try:
            nic_counters = read_proc_net_dev(proc_net_dev)
            if nic_counters:
                target_iface = nic_iface or state.get('nic', {}).get('iface') or detect_default_nic(
                    proc_net_dev=proc_net_dev,
                    proc_net_route=proc_net_route,
                )
                if target_iface and target_iface not in nic_counters:
                    target_iface = detect_default_nic(
                        proc_net_dev=proc_net_dev,
                        proc_net_route=proc_net_route,
                    )
                if target_iface:
                    nic_delta = apply_nic_sample(state, nic_counters, target_iface, month_key, ts)
        except Exception as exc:
            if not quiet:
                print(f'vps-traffic-stats: NIC poll skipped: {exc}', file=sys.stderr)

        state['updated_at'] = ts
        save_state_atomic(state_file, state)

    return {
        'state': state,
        'month': month_key,
        'hy2_deltas': hy_deltas,
        'xray_deltas': xr_deltas,
        'nic_delta': nic_delta,
        'hy2_error': hy_error,
        'xray_error': xr_error,
    }


def load_official_usage(
    explicit_path: Path | None = None,
    target_month: str | None = None,
    now_ts: int | None = None,
) -> dict | None:
    """Load official usage.json and validate its month and freshness against target_month."""
    candidates = [explicit_path] if explicit_path else [Path(p) for p in DEFAULT_USAGE_CANDIDATES]
    ts = utc_now_ts() if now_ts is None else now_ts
    for path in candidates:
        if not path or not path.is_file():
            continue
        try:
            data = json.loads(path.read_text(encoding='utf-8'))
            if 'used' in data and 'total' in data:
                used = int(data['used'])
                total = int(data['total'])
                rem = int(data.get('remaining', max(0, total - used)))
                checked = int(data.get('checked_at', 0))
            elif 'used_bytes' in data and 'total_bytes' in data:
                used = int(data['used_bytes'])
                total = int(data['total_bytes'])
                rem = int(data.get('free_bytes', max(0, total - used)))
                checked = int(data.get('updated', 0))
            else:
                continue

            usage_month = data.get('month') if isinstance(data.get('month'), str) else None
            rollover_pending = bool(data.get('rollover_pending', False))
            month_match = (usage_month == target_month) if (target_month and usage_month) else None
            stale = bool(checked > 0 and (ts - checked) > STALE_USAGE_SECONDS)
            return {
                'source': str(path),
                'used': used,
                'total': total,
                'remaining': rem,
                'percent': (used * 100.0 / total) if total > 0 else 0.0,
                'checked_at': checked,
                'month': usage_month,
                'target_month': target_month,
                'month_match': month_match,
                'rollover_pending': rollover_pending,
                'stale': stale,
            }
        except Exception:
            continue
    return None


def _build_merged_table(
    hy2_map: dict[str, dict],
    xray_map: dict[str, dict],
    known_hy2_users: list[str],
    aliases: dict[str, str],
    online_map: dict[str, int] | None = None,
) -> dict:
    users: dict[str, dict] = {}

    def get_row(name: str) -> dict:
        return users.setdefault(
            name,
            {
                'user': name,
                'hy2_tx': 0,
                'hy2_rx': 0,
                'hy2': 0,
                'vmess': 0,
                'xhttp': 0,
                'reality': 0,
                'other_xray': 0,
                'xray_up': 0,
                'xray_down': 0,
                'total': 0,
                'share_pct': 0.0,
                'online': 0,
            },
        )

    for u in known_hy2_users:
        get_row(normalize_user(u, known_hy2_users, aliases))

    for u, c in (hy2_map or {}).items():
        canon = normalize_user(u, known_hy2_users, aliases)
        row = get_row(canon)
        tx = max(0, int(c.get('tx', 0) or 0))
        rx = max(0, int(c.get('rx', 0) or 0))
        row['hy2_tx'] += tx
        row['hy2_rx'] += rx
        row['hy2'] += tx + rx

    for key, c in (xray_map or {}).items():
        email = _extract_xray_email(key, c)
        canon = normalize_user(email, known_hy2_users, aliases)
        row = get_row(canon)
        up_b = max(0, int(c.get('up', 0) or 0))
        down_b = max(0, int(c.get('down', 0) or 0))
        proto = (c.get('protocol') or 'xray').lower()
        row['xray_up'] += up_b
        row['xray_down'] += down_b
        sub = up_b + down_b
        if proto == 'vmess':
            row['vmess'] += sub
        elif proto == 'xhttp':
            row['xhttp'] += sub
        elif proto == 'reality':
            row['reality'] += sub
        else:
            row['other_xray'] += sub

    for u, cnt in (online_map or {}).items():
        canon = normalize_user(u, known_hy2_users, aliases)
        row = get_row(canon)
        row['online'] += int(cnt or 0)

    grand_total = 0
    totals = {
        'hy2_tx': 0,
        'hy2_rx': 0,
        'hy2': 0,
        'vmess': 0,
        'xhttp': 0,
        'reality': 0,
        'other_xray': 0,
        'xray_up': 0,
        'xray_down': 0,
        'total': 0,
        'online': 0,
    }
    for row in users.values():
        row['total'] = row['hy2'] + row['vmess'] + row['xhttp'] + row['reality'] + row['other_xray']
        grand_total += row['total']
        for k in totals:
            totals[k] += row[k]

    for row in users.values():
        row['share_pct'] = (row['total'] * 100.0 / grand_total) if grand_total > 0 else 0.0

    rows = sorted(users.values(), key=lambda r: (-r['total'], r['user']))
    return {'rows': rows, 'totals': totals}


def _build_nic_summary(nic_bucket: dict | None, proxy_total: int, iface: str | None, since: int | None) -> dict | None:
    if not nic_bucket or not iface:
        return None
    rx = max(0, int(nic_bucket.get('rx', 0) or 0))
    tx = max(0, int(nic_bucket.get('tx', 0) or 0))
    nic_total = rx + tx
    est_bilateral = proxy_total * 2
    overhead_ratio = (nic_total / float(est_bilateral)) if est_bilateral > 0 else None
    nic_to_proxy = (nic_total / float(proxy_total)) if proxy_total > 0 else None
    tx_rx_ratio = (tx / float(rx)) if rx > 0 else None
    unaccounted_bytes = nic_total - est_bilateral
    unaccounted_pct = (unaccounted_bytes * 100.0 / est_bilateral) if est_bilateral > 0 else None
    return {
        'iface': iface,
        'since': since,
        'rx': rx,
        'tx': tx,
        'total': nic_total,
        'tx_rx_ratio': round(tx_rx_ratio, 3) if tx_rx_ratio is not None else None,
        'proxy_total': proxy_total,
        'est_bilateral': est_bilateral,
        'overhead_ratio': round(overhead_ratio, 3) if overhead_ratio is not None else None,
        'nic_to_proxy_ratio': round(nic_to_proxy, 3) if nic_to_proxy is not None else None,
        'unaccounted_bytes': unaccounted_bytes,
        'unaccounted_pct': round(unaccounted_pct, 2) if unaccounted_pct is not None else None,
    }


def build_report(
    hy2_config_path: Path,
    xui_db_path: Path,
    state_dir: Path,
    aliases_path: Path | None = None,
    usage_path: Path | None = None,
    period: str = 'both',
    month: str | None = None,
    do_collect: bool = True,
    service_name: str = DEFAULT_HY2_SERVICE,
    now_ts: int | None = None,
    nic_iface: str | None = None,
    proc_net_dev: Path = Path(DEFAULT_PROC_NET_DEV),
    proc_net_route: Path = Path(DEFAULT_PROC_NET_ROUTE),
) -> dict:
    ts = utc_now_ts() if now_ts is None else now_ts
    target_month = month or utc_month_key(ts)
    hy_cfg = parse_hysteria_config(hy2_config_path)
    known_hy2_users = hy_cfg.get('users') or []
    aliases = load_aliases(aliases_path)

    if do_collect:
        collect_info = collect_once(
            hy2_config_path,
            xui_db_path,
            state_dir,
            service_name=service_name,
            now_ts=ts,
            quiet=True,
            nic_iface=nic_iface,
            proc_net_dev=proc_net_dev,
            proc_net_route=proc_net_route,
        )
        state = collect_info['state']
    else:
        state = load_state(state_dir / 'state.json', ts)

    online_map = {}
    if hy_cfg.get('listen'):
        try:
            raw_online = fetch_hysteria_endpoint(
                hy_cfg['listen'],
                hy_cfg.get('secret') or '',
                'online',
            )
            online_map = {str(k): int(v) for k, v in raw_online.items() if int(v or 0) > 0}
        except Exception:
            online_map = {}

    live_xray = read_xui_traffics(xui_db_path)
    official = load_official_usage(usage_path, target_month=target_month, now_ts=ts)
    nic_state = state.get('nic') or {}
    nic_name = nic_state.get('iface')
    nic_since = nic_state.get('monthly_since')

    out = {
        'hostname': socket.gethostname(),
        'generated_at': ts,
        'month': target_month,
        'period': period,
        'hy2_enabled': bool(hy_cfg.get('listen')),
        'hy2_listen': hy_cfg.get('listen'),
        'hy2_instance_id': state.get('hysteria', {}).get('instance_id'),
        'state_created_at': state.get('created_at'),
        'xray_monthly_since': state.get('xray', {}).get('monthly_since'),
        'nic_iface': nic_name,
        'nic_monthly_since': nic_since,
        'official_usage': official,
        'online': online_map,
        'tables': {},
        'nic': {},
    }

    if period in ('month', 'both'):
        hy_month = state.get('hysteria', {}).get('monthly', {}).get(target_month, {})
        xr_month = state.get('xray', {}).get('monthly', {}).get(target_month, {})
        month_table = _build_merged_table(
            hy_month, xr_month, known_hy2_users, aliases, online_map=online_map
        )
        out['tables']['month'] = month_table
        nic_m = nic_state.get('monthly', {}).get(target_month)
        nic_summary = _build_nic_summary(nic_m, month_table['totals']['total'], nic_name, nic_since)
        if nic_summary is not None:
            out['nic']['month'] = nic_summary

    if period in ('total', 'both'):
        hy_cum = state.get('hysteria', {}).get('cumulative', {})
        total_table = _build_merged_table(
            hy_cum, live_xray, known_hy2_users, aliases, online_map=online_map
        )
        out['tables']['total'] = total_table
        nic_c = nic_state.get('cumulative')
        if nic_name and nic_c and (nic_c.get('rx', 0) > 0 or nic_c.get('tx', 0) > 0):
            out['nic']['total'] = _build_nic_summary(nic_c, total_table['totals']['total'], nic_name, nic_since)

    return out


def _fmt_utc(ts: int | None) -> str:
    if not ts:
        return '-'
    return dt.datetime.fromtimestamp(int(ts), tz=dt.timezone.utc).strftime('%Y-%m-%d %H:%M UTC')


def render_table(
    title: str,
    table: dict,
    note: str = '',
    max_unit: str = 'TiB',
    nic_summary: dict | None = None,
) -> str:
    rows = table['rows']
    totals = table['totals']
    show_other = totals.get('other_xray', 0) > 0
    col_w = max(12, max((len(r['user']) for r in rows), default=10))
    tot_share = '100.0%' if totals['total'] > 0 else '0.0%'
    fmt = lambda b: format_bytes(b, max_unit=max_unit)

    lines = [f'=== {title} ===']
    if note:
        lines.append(f'  {note}')

    if show_other:
        hdr = (
            f'{"User":<{col_w}} {"HY2":>11} {"HY2-TX":>11} {"HY2-RX":>11} '
            f'{"VMess":>11} {"XHTTP":>11} {"Reality":>11} {"Other":>11} {"Total":>11} {"Share":>7} {"Online":>6}'
        )
    else:
        hdr = (
            f'{"User":<{col_w}} {"HY2":>11} {"HY2-TX":>11} {"HY2-RX":>11} '
            f'{"VMess":>11} {"XHTTP":>11} {"Reality":>11} {"Total":>11} {"Share":>7} {"Online":>6}'
        )
    sep = '-' * len(hdr)
    lines.append(hdr)
    lines.append(sep)

    for r in rows:
        on_s = str(r['online']) if r['online'] > 0 else '-'
        if show_other:
            lines.append(
                f'{r["user"]:<{col_w}} {fmt(r["hy2"]):>11} {fmt(r["hy2_tx"]):>11} {fmt(r["hy2_rx"]):>11} '
                f'{fmt(r["vmess"]):>11} {fmt(r["xhttp"]):>11} {fmt(r["reality"]):>11} '
                f'{fmt(r["other_xray"]):>11} {fmt(r["total"]):>11} {r["share_pct"]:6.1f}% {on_s:>6}'
            )
        else:
            lines.append(
                f'{r["user"]:<{col_w}} {fmt(r["hy2"]):>11} {fmt(r["hy2_tx"]):>11} {fmt(r["hy2_rx"]):>11} '
                f'{fmt(r["vmess"]):>11} {fmt(r["xhttp"]):>11} {fmt(r["reality"]):>11} '
                f'{fmt(r["total"]):>11} {r["share_pct"]:6.1f}% {on_s:>6}'
            )

    lines.append(sep)
    on_tot = str(totals['online']) if totals['online'] > 0 else '-'
    if show_other:
        lines.append(
            f'{"TOTAL":<{col_w}} {fmt(totals["hy2"]):>11} {fmt(totals["hy2_tx"]):>11} {fmt(totals["hy2_rx"]):>11} '
            f'{fmt(totals["vmess"]):>11} {fmt(totals["xhttp"]):>11} {fmt(totals["reality"]):>11} '
            f'{fmt(totals["other_xray"]):>11} {fmt(totals["total"]):>11} {tot_share:>7} {on_tot:>6}'
        )
    else:
        lines.append(
            f'{"TOTAL":<{col_w}} {fmt(totals["hy2"]):>11} {fmt(totals["hy2_tx"]):>11} {fmt(totals["hy2_rx"]):>11} '
            f'{fmt(totals["vmess"]):>11} {fmt(totals["xhttp"]):>11} {fmt(totals["reality"]):>11} '
            f'{fmt(totals["total"]):>11} {tot_share:>7} {on_tot:>6}'
        )

    lines.append(
        f'  Proxy sum: {fmt(totals["total"])} (est. ~2x bilateral ISP billing: {fmt(totals["total"] * 2)})'
    )
    if totals['hy2'] > 0:
        hy2_ratio = (totals['hy2_tx'] / float(totals['hy2_rx'])) if totals['hy2_rx'] > 0 else None
        ratio_s = f'{hy2_ratio:.2f}x' if hy2_ratio is not None else 'n/a'
        lines.append(
            f'  HY2 direction: TX {fmt(totals["hy2_tx"])} / RX {fmt(totals["hy2_rx"])} (TX/RX: {ratio_s})'
        )
    if nic_summary is not None:
        tx_rx_s = f'{nic_summary["tx_rx_ratio"]:.2f}x' if nic_summary['tx_rx_ratio'] is not None else 'n/a'
        nic_line = (
            f'  NIC ({nic_summary["iface"]}) delta: {fmt(nic_summary["total"])} '
            f'(RX {fmt(nic_summary["rx"])} + TX {fmt(nic_summary["tx"])}, TX/RX: {tx_rx_s})'
        )
        if nic_summary['overhead_ratio'] is not None:
            sign = '+' if nic_summary['unaccounted_bytes'] >= 0 else '-'
            nic_line += (
                f' | NIC / 2x Proxy: {nic_summary["overhead_ratio"]:.2f}x '
                f'({sign}{abs(nic_summary["unaccounted_pct"]):.1f}%, '
                f'{sign}{fmt(abs(nic_summary["unaccounted_bytes"]))} overhead; '
                f'{nic_summary["nic_to_proxy_ratio"]:.2f}x proxy)'
            )
        lines.append(nic_line)
    return '\n'.join(lines)


def format_report_text(report: dict, prefer_gib: bool = False) -> str:
    table_unit = 'GiB' if prefer_gib else 'TiB'
    lines = [
        f'VPS User Traffic Report | host={report["hostname"]} | time={_fmt_utc(report["generated_at"])}',
        f'HY2 trafficStats: {"enabled (" + str(report["hy2_listen"]) + ")" if report["hy2_enabled"] else "DISABLED"}',
    ]
    off = report.get('official_usage')
    if off:
        stale_tag = ' [STALE >30m]' if off.get('stale') else ''
        if off.get('rollover_pending'):
            lines.append(
                f'RackNerd Official Monthly Meter: [ROLLOVER PENDING - provider still on {off.get("month")}, '
                f'awaiting {report["month"]} reset; checked {_fmt_utc(off["checked_at"])}]{stale_tag}'
            )
        elif off.get('month_match') is False:
            lines.append(
                f'RackNerd Official Monthly Meter: [STALE / MONTH MISMATCH - usage.json month={off.get("month")} '
                f'!= report month={report["month"]}; checked {_fmt_utc(off["checked_at"])}]{stale_tag}'
            )
        else:
            # Always display official RackNerd meter in GiB-capped units (e.g. 3000.00 GiB, never confusing 2.93 TiB)
            lines.append(
                f'RackNerd Official Monthly Meter: {format_bytes(off["used"], max_unit="GiB")} / '
                f'{format_bytes(off["total"], max_unit="GiB")} '
                f'({off["percent"]:.1f}% used, {format_bytes(off["remaining"], max_unit="GiB")} remaining; '
                f'checked {_fmt_utc(off["checked_at"])}){stale_tag}'
            )
    lines.append('')

    month_start = utc_month_start_ts(report['month'])
    if 'month' in report['tables']:
        created = report.get('state_created_at')
        xr_since = report.get('xray_monthly_since')
        hy2_label_ts = max(created, month_start) if (created and month_start) else (created or month_start)
        xr_label_ts = max(xr_since, month_start) if (xr_since and month_start) else (xr_since or month_start)
        note = (
            f'UTC month {report["month"]} | HY2 tracked since {_fmt_utc(hy2_label_ts)}; '
            f'3x-ui monthly delta since {_fmt_utc(xr_label_ts)}'
        )
        lines.append(
            render_table(
                f'Monthly ({report["month"]} UTC)',
                report['tables']['month'],
                note=note,
                max_unit=table_unit,
                nic_summary=(report.get('nic') or {}).get('month'),
            )
        )
        lines.append('')

    if 'total' in report['tables']:
        note = (
            f'HY2 persistent cumulative since {_fmt_utc(report["state_created_at"])} + '
            f'3x-ui live cumulative (all-time client_traffics)'
        )
        lines.append(
            render_table(
                'Cumulative (HY2 Persistent + 3x-ui All-Time)',
                report['tables']['total'],
                note=note,
                max_unit=table_unit,
                nic_summary=(report.get('nic') or {}).get('total'),
            )
        )

    return '\n'.join(lines).rstrip() + '\n'


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description='Collect persistent Hysteria2 + 3x-ui per-user traffic stats and render merged reports.'
    )
    parser.add_argument('--hy2-config', default=os.environ.get('HY2_CONFIG', DEFAULT_HY2_CONFIG))
    parser.add_argument('--xui-db', default=os.environ.get('XUI_DB', DEFAULT_XUI_DB))
    parser.add_argument('--state-dir', default=os.environ.get('VPS_TRAFFIC_STATE_DIR', DEFAULT_STATE_DIR))
    parser.add_argument('--aliases', default=os.environ.get('VPS_TRAFFIC_ALIASES', DEFAULT_ALIASES_FILE))
    parser.add_argument('--usage-json', default=os.environ.get('VPS_USAGE_JSON', ''))
    parser.add_argument('--service', default=os.environ.get('HY2_SERVICE', DEFAULT_HY2_SERVICE))
    parser.add_argument('--nic', default=os.environ.get('VPS_TRAFFIC_NIC', ''), help='Override WAN NIC name (e.g. eth0)')

    sub = parser.add_subparsers(dest='command')

    p_col = sub.add_parser('collect', help='Poll Hysteria2 trafficStats, 3x-ui DB, and NIC deltas.')
    p_col.add_argument('--quiet', action='store_true', help='Suppress non-fatal stderr warnings and stdout.')
    p_col.add_argument('--json', action='store_true', help='Output collection result as JSON.')

    p_rep = sub.add_parser('report', help='Display merged HY2 + 3x-ui per-user bandwidth report.')
    p_rep.add_argument('--period', choices=('month', 'total', 'both'), default=argparse.SUPPRESS)
    p_rep.add_argument('--month', default=argparse.SUPPRESS, help='Specific UTC month (YYYY-MM), implies monthly view.')
    p_rep.add_argument('--no-collect', action='store_true', default=argparse.SUPPRESS, help='Skip live poll before reporting.')
    p_rep.add_argument('--gib', action='store_true', default=argparse.SUPPRESS, help='Display table totals in GiB instead of TiB.')
    p_rep.add_argument('--json', action='store_true', default=argparse.SUPPRESS, help='Output machine-readable JSON.')

    # Convenience flags when invoked as vps-traffic-report without explicit subcommand
    parser.add_argument('--period', choices=('month', 'total', 'both'), default='both')
    parser.add_argument('--month', default=None)
    parser.add_argument('--no-collect', action='store_true')
    parser.add_argument('--gib', action='store_true')
    parser.add_argument('--json', action='store_true')
    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    cmd = args.command or 'report'

    hy2_cfg = Path(args.hy2_config)
    xui_db = Path(args.xui_db)
    state_dir = Path(args.state_dir)
    aliases = Path(args.aliases) if args.aliases else None
    usage_json = Path(args.usage_json) if args.usage_json else None
    nic_iface = args.nic or None

    if cmd == 'collect':
        res = collect_once(
            hy2_cfg,
            xui_db,
            state_dir,
            service_name=args.service,
            quiet=args.quiet,
            nic_iface=nic_iface,
        )
        if args.json:
            print(json.dumps({
                'month': res['month'],
                'hy2_deltas': res['hy2_deltas'],
                'xray_deltas': res['xray_deltas'],
                'nic_delta': res['nic_delta'],
                'hy2_error': res['hy2_error'],
                'xray_error': res['xray_error'],
            }, ensure_ascii=False))
        elif not args.quiet:
            print(
                f'Collected {res["month"]}: '
                f'hy2_users_updated={len(res["hy2_deltas"])}, '
                f'xray_clients_updated={len(res["xray_deltas"])}, '
                f'nic_delta={res["nic_delta"]}'
            )
        return 0

    period = 'month' if (args.month and args.period == 'both') else args.period
    rep = build_report(
        hy2_cfg,
        xui_db,
        state_dir,
        aliases_path=aliases,
        usage_path=usage_json,
        period=period,
        month=args.month,
        do_collect=not args.no_collect,
        service_name=args.service,
        nic_iface=nic_iface,
    )
    if args.json:
        print(json.dumps(rep, ensure_ascii=False, indent=2))
    else:
        sys.stdout.write(format_report_text(rep, prefer_gib=bool(args.gib)))
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
