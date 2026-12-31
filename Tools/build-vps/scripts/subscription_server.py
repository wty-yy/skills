import argparse
from concurrent.futures import ThreadPoolExecutor
import datetime as dt
import errno
import gzip
import hmac
from http.server import BaseHTTPRequestHandler, HTTPServer
import ipaddress
import json
import logging
import os
from pathlib import Path
import random
import re
import signal
import socket
import ssl
import subprocess
import tempfile
import threading
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, urlopen


API_URL = 'https://ctrl.racknerd.com/api/client/command.php'
TOKEN_PATTERN = re.compile(r'^[A-Za-z0-9._~-]{16,}$')
MONTH_PATTERN = re.compile(r'^\d{4}-\d{2}$')
SAFE_FILENAME_RE = re.compile(r'^[A-Za-z0-9._-]+$')
GIB = 1024 ** 3

DEFAULT_REFRESH_INTERVAL = 150
DEFAULT_STALE_LIMIT = 3600
DEFAULT_ROLLOVER_GRACE_SECONDS = 3600
DEFAULT_CLI_CACHE_TTL = 15
DEFAULT_UPDATE_INTERVAL_HOURS = 24
DEFAULT_ALERT_THRESHOLDS_PCT = (50, 70, 80, 90, 95)
DEFAULT_ALERT_DAILY_GIB = 100.0
DEFAULT_ALERT_CERT_DAYS = 14.0
DEFAULT_ALERT_EXPIRY_DAYS = 14.0
DEFAULT_ALERT_STALE_MINUTES = 30.0
DEFAULT_WEBHOOK_TIMEOUT = 10.0
DEFAULT_MAX_WORKERS = 64
DEFAULT_TLS_HANDSHAKE_TIMEOUT = 5.0
DEFAULT_HTTP_TIMEOUT = 15.0
DEFAULT_KEEPALIVE_TIMEOUT = 5.0
DEFAULT_MAX_KEEPALIVE_REQUESTS = 100
DEFAULT_CERT_CHECK_INTERVAL = 60.0
DEFAULT_UPSTREAM_TIMEOUT = 15.0
BACKOFF_BASE_SECONDS = 15.0
BACKOFF_MAX_SECONDS = 300.0


def config_dir_from_env():
    return Path(os.environ.get('RACKNERD_SUB_CONFIG', '/etc/racknerd-subscription'))


def data_dir_from_env():
    return Path(os.environ.get('RACKNERD_SUB_DATA', '/var/lib/racknerd-subscription'))


def month_key(ts=None):
    now = dt.datetime.fromtimestamp(ts if ts is not None else time.time(), tz=dt.timezone.utc)
    return now.strftime('%Y-%m')


def previous_month_key(ts=None):
    now = dt.datetime.fromtimestamp(ts if ts is not None else time.time(), tz=dt.timezone.utc)
    first_of_month = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    return (first_of_month - dt.timedelta(days=1)).strftime('%Y-%m')


def seconds_since_month_start(ts=None):
    now = dt.datetime.fromtimestamp(ts if ts is not None else time.time(), tz=dt.timezone.utc)
    first_of_month = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    return (now - first_of_month).total_seconds()


def utc_day_key(ts=None):
    now = dt.datetime.fromtimestamp(ts if ts is not None else time.time(), tz=dt.timezone.utc)
    return now.strftime('%Y-%m-%d')


def sd_notify(message):
    notify_socket = os.environ.get('NOTIFY_SOCKET')
    if not notify_socket:
        return False
    address = '\0' + notify_socket[1:] if notify_socket.startswith('@') else notify_socket
    try:
        with socket.socket(socket.AF_UNIX, socket.SOCK_DGRAM) as sock:
            sock.sendto(message.encode('utf-8'), address)
        return True
    except OSError:
        return False


def _is_positive_int(value):
    return type(value) is int and value > 0


def _is_non_negative_number(value):
    return type(value) in (int, float) and value >= 0


def _validate_profile_path(raw_path, field_name):
    if not isinstance(raw_path, str) or not raw_path.strip() or '\x00' in raw_path:
        raise ValueError(f'{field_name} must be a non-empty file path')
    p = Path(raw_path.strip())
    if not p.is_absolute() and '..' in p.parts:
        raise ValueError(f'{field_name} must not contain parent directory traversal (..)')
    return raw_path.strip()


def _validate_header_token(value, field_name, strict_filename=False):
    if value is None:
        return None
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f'{field_name} must be a non-empty string')
    cleaned = value.strip()
    if any(ch in cleaned for ch in ('\r', '\n', '\x00')):
        raise ValueError(f'{field_name} contains invalid control characters')
    if strict_filename and not SAFE_FILENAME_RE.fullmatch(cleaned):
        raise ValueError(f'{field_name} must match {SAFE_FILENAME_RE.pattern}')
    return cleaned


def validate_settings(raw):
    if not isinstance(raw, dict):
        raise ValueError('settings.json must be a JSON object')
    settings = dict(raw)
    settings['server_ip'] = str(ipaddress.IPv4Address(settings['server_ip']))

    raw_token = settings.get('token')
    if raw_token is not None:
        if not isinstance(raw_token, str) or not TOKEN_PATTERN.fullmatch(raw_token):
            raise ValueError('token must be at least 16 URL-safe characters without placeholders')

    clash_config_path = settings.get('clash_config_path', 'clash.yaml')
    settings['clash_config_path'] = _validate_profile_path(clash_config_path, 'clash_config_path')

    raw_profiles = settings.get('profiles')
    normalized_profiles = {}
    if raw_profiles is not None:
        if not isinstance(raw_profiles, dict):
            raise ValueError('profiles must be a JSON object mapping token to profile config')
        for prof_token, prof_spec in raw_profiles.items():
            if not isinstance(prof_token, str) or not TOKEN_PATTERN.fullmatch(prof_token):
                raise ValueError('profiles token must be at least 16 URL-safe characters without placeholders')
            if isinstance(prof_spec, str):
                entry = {
                    'path': _validate_profile_path(prof_spec, f'profiles[{prof_token}]'),
                    'filename': None,
                    'title': None,
                }
            elif isinstance(prof_spec, dict):
                entry = {
                    'path': _validate_profile_path(prof_spec.get('path'), f'profiles[{prof_token}].path'),
                    'filename': _validate_header_token(
                        prof_spec.get('filename'),
                        f'profiles[{prof_token}].filename',
                        strict_filename=True,
                    ),
                    'title': _validate_header_token(
                        prof_spec.get('title'),
                        f'profiles[{prof_token}].title',
                        strict_filename=False,
                    ),
                }
            else:
                raise ValueError('profiles entries must be a path string or an object with path/filename/title')
            normalized_profiles[prof_token] = entry
    settings['profiles'] = normalized_profiles

    if raw_token is None and not normalized_profiles:
        raise ValueError('token or non-empty profiles is required')

    expires_at = settings.get('expires_at')
    if expires_at is not None and not _is_positive_int(expires_at):
        raise ValueError('expires_at must be a positive Unix timestamp in seconds')
    settings['expires_at'] = expires_at

    listen_host = settings.get('listen_host', '')
    if not isinstance(listen_host, str):
        raise ValueError('listen_host must be a string')
    settings['listen_host'] = listen_host.strip()

    if 'port' in settings and settings['port'] is not None:
        if not _is_positive_int(settings['port']) or settings['port'] > 65535:
            raise ValueError('port must be an integer between 1 and 65535')

    api_credentials = settings.get('api_credentials')
    if not isinstance(api_credentials, str) or not api_credentials:
        raise ValueError('api_credentials must be a non-empty file path')

    refresh_interval = settings.get('usage_refresh_interval', DEFAULT_REFRESH_INTERVAL)
    if not _is_positive_int(refresh_interval) or refresh_interval > DEFAULT_STALE_LIMIT:
        raise ValueError('usage_refresh_interval must be a positive integer <= 3600')
    settings['usage_refresh_interval'] = refresh_interval

    update_hours = settings.get('update_interval_hours', DEFAULT_UPDATE_INTERVAL_HOURS)
    if not _is_positive_int(update_hours):
        raise ValueError('update_interval_hours must be a positive integer')
    settings['update_interval_hours'] = update_hours

    rollover_grace = settings.get('rollover_grace_seconds', DEFAULT_ROLLOVER_GRACE_SECONDS)
    if type(rollover_grace) is not int or rollover_grace < 0 or rollover_grace > 86400:
        raise ValueError('rollover_grace_seconds must be an integer between 0 and 86400')
    settings['rollover_grace_seconds'] = rollover_grace

    # Proactive alerting configuration (all optional)
    webhook_url = settings.get('alert_webhook_url')
    if webhook_url is not None:
        if not isinstance(webhook_url, str):
            raise ValueError('alert_webhook_url must be a string or null')
        webhook_url = webhook_url.strip() or None
        if webhook_url is not None:
            parsed = urlsplit(webhook_url)
            if parsed.scheme not in ('http', 'https') or not parsed.netloc:
                raise ValueError('alert_webhook_url must be a valid http(s) URL')
    settings['alert_webhook_url'] = webhook_url

    webhook_fmt = settings.get('alert_webhook_format', 'auto')
    if webhook_fmt not in ('auto', 'feishu', 'generic'):
        raise ValueError('alert_webhook_format must be one of: auto, feishu, generic')
    settings['alert_webhook_format'] = webhook_fmt

    raw_thresholds = settings.get('alert_thresholds_pct', list(DEFAULT_ALERT_THRESHOLDS_PCT))
    if not isinstance(raw_thresholds, list):
        raise ValueError('alert_thresholds_pct must be a list of numbers in (0, 100]')
    thresholds = []
    for item in raw_thresholds:
        if type(item) not in (int, float) or item <= 0 or item > 100:
            raise ValueError('alert_thresholds_pct values must be numbers in (0, 100]')
        val = int(item) if float(item).is_integer() else float(item)
        if val not in thresholds:
            thresholds.append(val)
    settings['alert_thresholds_pct'] = sorted(thresholds)

    for key, default in (
        ('alert_daily_gib', DEFAULT_ALERT_DAILY_GIB),
        ('alert_cert_days', DEFAULT_ALERT_CERT_DAYS),
        ('alert_expiry_days', DEFAULT_ALERT_EXPIRY_DAYS),
        ('alert_stale_minutes', DEFAULT_ALERT_STALE_MINUTES),
    ):
        val = settings.get(key, default)
        if val is None:
            settings[key] = 0.0
        elif _is_non_negative_number(val):
            settings[key] = float(val)
        else:
            raise ValueError(f'{key} must be a non-negative number or null')

    raw_sni = settings.get('sni_certificates')
    normalized_sni = {}
    if raw_sni is not None:
        if not isinstance(raw_sni, dict):
            raise ValueError('sni_certificates must be a JSON object mapping hostname to certificate/private_key')
        for host, entry in raw_sni.items():
            if not isinstance(host, str) or not host.strip() or any(ch in host for ch in (' ', '\t', '\r', '\n', '\x00')):
                raise ValueError('sni_certificates hostname must be a non-empty string without whitespace')
            if not isinstance(entry, dict):
                raise ValueError(f'sni_certificates[{host}] must be a JSON object')
            cert_p = entry.get('certificate')
            key_p = entry.get('private_key')
            if not isinstance(cert_p, str) or not cert_p.strip() or not isinstance(key_p, str) or not key_p.strip():
                raise ValueError(f'sni_certificates[{host}] must define non-empty certificate and private_key')
            normalized_sni[host.strip().lower()] = {
                'certificate': cert_p.strip(),
                'private_key': key_p.strip(),
            }
    settings['sni_certificates'] = normalized_sni

    return settings


def load_settings(config_dir=None):
    base = Path(config_dir) if config_dir is not None else config_dir_from_env()
    return validate_settings(json.loads((base / 'settings.json').read_text(encoding='utf-8')))


def _resolve_profile_file(config_dir, raw_path):
    p = Path(raw_path)
    if p.is_absolute():
        return p
    base = Path(config_dir).resolve()
    resolved = (base / p).resolve()
    try:
        resolved.relative_to(base)
    except ValueError as exc:
        raise ValueError(f'profile path escapes config_dir: {raw_path}') from exc
    return resolved


def resolve_profile_routes(settings, config_dir):
    """Build normalized route records for legacy token + optional per-user profiles."""
    server_ip = settings['server_ip']
    routes = []
    seen_tokens = set()

    def _add_route(tok, raw_path, filename=None, title=None, is_legacy=False):
        if tok in seen_tokens:
            return
        seen_tokens.add(tok)
        file_path = _resolve_profile_file(config_dir, raw_path)
        stem = file_path.stem
        if title:
            eff_title = title
        elif is_legacy or stem == 'clash':
            eff_title = f'racknerd_{server_ip}'
        else:
            eff_title = f'racknerd_{server_ip}_{stem}'
        if filename:
            eff_filename = filename
        else:
            eff_filename = f'{eff_title}.yaml'
        url_paths = [f'/sub/{tok}/clash.yaml']
        if filename and filename != 'clash.yaml':
            url_paths.append(f'/sub/{tok}/{filename}')
        routes.append({
            'token': tok,
            'path': file_path,
            'filename': eff_filename,
            'title': eff_title,
            'url_paths': url_paths,
        })

    for tok, spec in (settings.get('profiles') or {}).items():
        _add_route(
            tok,
            spec['path'],
            filename=spec.get('filename'),
            title=spec.get('title'),
            is_legacy=False,
        )

    legacy_token = settings.get('token')
    if legacy_token:
        _add_route(
            legacy_token,
            settings.get('clash_config_path', 'clash.yaml'),
            filename=None,
            title=None,
            is_legacy=True,
        )

    return routes


def validate_usage_record(record):
    if not isinstance(record, dict):
        return None
    total = record.get('total')
    used = record.get('used')
    remaining = record.get('remaining')
    checked_at = record.get('checked_at')
    month = record.get('month')
    rollover_pending = record.get('rollover_pending', False)
    if not (
        _is_positive_int(total)
        and type(used) is int and used >= 0
        and type(remaining) is int and remaining >= 0
        and _is_positive_int(checked_at)
        and isinstance(month, str) and MONTH_PATTERN.fullmatch(month)
        and isinstance(rollover_pending, bool)
    ):
        return None
    out = {
        'total': total,
        'used': used,
        'remaining': remaining,
        'checked_at': checked_at,
        'month': month,
    }
    if rollover_pending:
        out['rollover_pending'] = True
    return out


def _atomic_write_json(target_path, payload, prefix):
    target = Path(target_path)
    target.parent.mkdir(parents=True, exist_ok=True)
    temp_path = None
    try:
        with tempfile.NamedTemporaryFile(
            mode='w',
            dir=target.parent,
            prefix=prefix,
            suffix='.tmp',
            delete=False,
            encoding='utf-8',
        ) as handle:
            temp_path = Path(handle.name)
            os.fchmod(handle.fileno(), 0o600)
            json.dump(payload, handle)
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(temp_path, target)
    except Exception:
        if temp_path is not None:
            try:
                temp_path.unlink(missing_ok=True)
            except OSError:
                pass
        raise


def save_usage(data_dir, usage):
    _atomic_write_json(Path(data_dir) / 'usage.json', usage, prefix='usage.')


def _stat_key(stat_result):
    return (stat_result.st_mtime_ns, stat_result.st_size, stat_result.st_ino)


def _format_upstream_error(error):
    if isinstance(error, HTTPError):
        return f'HTTPError status={error.code}'
    if isinstance(error, URLError):
        reason = type(error.reason).__name__ if error.reason is not None else 'unknown'
        return f'URLError reason={reason}'
    if isinstance(error, ValueError):
        return f'ValueError: {error}'
    return type(error).__name__


def read_cert_not_after(cert_path):
    """Return X.509 certificate notAfter as Unix epoch seconds (UTC), or None if unreadable."""
    path = Path(cert_path)
    if not path.is_file():
        return None
    decoder = getattr(getattr(ssl, '_ssl', None), '_test_decode_cert', None)
    if decoder is not None:
        try:
            decoded = decoder(str(path))
            not_after = decoded.get('notAfter')
            if not_after:
                return int(ssl.cert_time_to_seconds(not_after))
        except Exception:
            pass
    try:
        out = subprocess.check_output(
            ['openssl', 'x509', '-enddate', '-noout', '-in', str(path)],
            text=True,
            stderr=subprocess.DEVNULL,
            timeout=5,
        ).strip()
        if out.startswith('notAfter='):
            return int(ssl.cert_time_to_seconds(out.split('=', 1)[1].strip()))
    except Exception:
        pass
    return None


class AlertManager:
    """Deduplicated proactive quota, 24h-spike, cert-expiry, VPS-expiry & stale alerting."""

    def __init__(
        self,
        settings,
        data_dir,
        webhook_timeout=DEFAULT_WEBHOOK_TIMEOUT,
        clock=time.time,
    ):
        self.data_dir = Path(data_dir)
        self.state_path = self.data_dir / 'alerts_state.json'
        self.webhook_timeout = webhook_timeout
        self._clock = clock
        self._lock = threading.Lock()
        self._settings = dict(settings)
        self._ssl_context = ssl.create_default_context()
        self._cert_cache = {}
        self._state = self._load_state_locked()

    def update_settings(self, settings):
        with self._lock:
            self._settings = dict(settings)
            self._cert_cache.clear()

    def _empty_state(self):
        return {'schema_version': 1, 'sent': {}, 'usage_samples': []}

    def _load_state_locked(self):
        try:
            raw = json.loads(self.state_path.read_text(encoding='utf-8'))
            if not isinstance(raw, dict):
                return self._empty_state()
            sent = raw.get('sent')
            samples = raw.get('usage_samples')
            if not isinstance(sent, dict):
                sent = {}
            if not isinstance(samples, list):
                samples = []
            cleaned_samples = []
            for item in samples:
                if (
                    isinstance(item, list)
                    and len(item) == 3
                    and type(item[0]) is int
                    and type(item[1]) is int
                    and isinstance(item[2], str)
                ):
                    cleaned_samples.append(item)
            return {
                'schema_version': 1,
                'sent': {str(k): int(v) for k, v in sent.items() if type(v) is int},
                'usage_samples': cleaned_samples,
            }
        except (OSError, ValueError):
            return self._empty_state()

    def _save_state_locked(self):
        try:
            _atomic_write_json(self.state_path, self._state, prefix='alerts_state.')
        except OSError as exc:
            logging.warning('Failed to persist alerts_state.json: %s', type(exc).__name__)

    def _get_cert_not_after_locked(self, cert_path):
        if not cert_path:
            return None
        key = str(cert_path)
        path = Path(cert_path)
        try:
            st = _stat_key(path.stat())
        except OSError:
            return None
        cached = self._cert_cache.get(key)
        if cached is not None and cached[0] == st:
            return cached[1]
        not_after = read_cert_not_after(path)
        if not_after is not None:
            self._cert_cache[key] = (st, not_after)
        return not_after

    def _is_feishu_webhook(self, url, fmt):
        if fmt == 'feishu':
            return True
        if fmt == 'generic':
            return False
        host = (urlsplit(url).hostname or '').lower()
        return (
            host == 'feishu.cn'
            or host.endswith('.feishu.cn')
            or host == 'larksuite.com'
            or host.endswith('.larksuite.com')
        )

    def _build_webhook_payload(self, alert, url, fmt):
        if self._is_feishu_webhook(url, fmt):
            text = (
                f'[VPS-ALERT][{alert["severity"].upper()}] {alert["title"]}\n'
                f'Host: {alert["hostname"]} ({alert["server_ip"]})\n'
                f'{alert["message"]}'
            )
            return {'msg_type': 'text', 'content': {'text': text}}
        return alert

    def _deliver_alert(self, alert, webhook_url, webhook_fmt):
        if not webhook_url:
            logging.warning(
                'ALERT event=%s severity=%s server_ip=%s title=%r %s '
                '(alert_webhook_url unset; webhook skipped)',
                alert['event'],
                alert['severity'],
                alert['server_ip'],
                alert['title'],
                alert['message'],
            )
            return True

        logging.warning(
            'ALERT event=%s severity=%s server_ip=%s title=%r %s',
            alert['event'],
            alert['severity'],
            alert['server_ip'],
            alert['title'],
            alert['message'],
        )
        payload = json.dumps(
            self._build_webhook_payload(alert, webhook_url, webhook_fmt),
            ensure_ascii=False,
        ).encode('utf-8')
        req = Request(
            webhook_url,
            data=payload,
            method='POST',
            headers={
                'Content-Type': 'application/json; charset=utf-8',
                'User-Agent': 'racknerd-subscription-alerts/1.0',
            },
        )
        try:
            with urlopen(req, timeout=self.webhook_timeout, context=self._ssl_context) as resp:
                status = getattr(resp, 'status', 200)
                if 200 <= status < 300:
                    return True
                logging.warning('Alert webhook returned HTTP %s', status)
                return False
        except Exception as exc:
            logging.warning('Alert webhook delivery failed: %s', _format_upstream_error(exc))
            return False

    def evaluate(self, usage=None, usage_error_since=None, now_ts=None):
        """Evaluate all proactive alert rules; deduplicate via alerts_state.json; deliver outside lock."""
        now = int(self._clock() if now_ts is None else now_ts)
        curr_month = month_key(now)
        curr_day = utc_day_key(now)
        hostname = socket.gethostname()

        candidates = []
        state_dirty = False

        with self._lock:
            cfg = dict(self._settings)
            sent = self._state['sent']
            samples = self._state['usage_samples']
            server_ip = cfg['server_ip']
            webhook_url = cfg.get('alert_webhook_url')
            webhook_fmt = cfg.get('alert_webhook_format', 'auto')

            # Prune stale dedup entries (>90d) and samples (>48h)
            cutoff_sent = now - 90 * 86400
            old_sent_keys = [k for k, ts in sent.items() if ts < cutoff_sent]
            for k in old_sent_keys:
                del sent[k]
                state_dirty = True

            cutoff_samples = now - 48 * 3600
            pruned_samples = [s for s in samples if s[0] >= cutoff_samples]
            if len(pruned_samples) != len(samples):
                self._state['usage_samples'] = pruned_samples
                samples = pruned_samples
                state_dirty = True

            # 1 & 2. Monthly quota thresholds & 24h burn spike (skip during rollover_pending / wrong month)
            if (
                usage is not None
                and not usage.get('rollover_pending')
                and usage.get('month') == curr_month
                and usage.get('total', 0) > 0
            ):
                used = int(usage['used'])
                total = int(usage['total'])
                pct = used * 100.0 / total
                used_gib = used / float(GIB)
                total_gib = total / float(GIB)

                # Record sample for rolling 24h spike calculation
                should_append = (
                    not samples
                    or samples[-1][2] != curr_month
                    or (now - samples[-1][0]) >= 300
                    or abs(used - samples[-1][1]) >= GIB
                )
                if should_append:
                    samples.append([now, used, curr_month])
                    if len(samples) > 600:
                        del samples[:-600]
                    state_dirty = True

                # Monthly quota milestone alerting
                thresholds = cfg.get('alert_thresholds_pct') or []
                crossed = [t for t in thresholds if pct >= t]
                unsent_crossed = [t for t in crossed if f'quota:{curr_month}:{t}' not in sent]
                if unsent_crossed:
                    highest = max(unsent_crossed)
                    severity = 'critical' if highest >= 90 else 'warning'
                    mark_keys = [f'quota:{curr_month}:{t}' for t in crossed]
                    candidates.append((
                        mark_keys,
                        {
                            'event': 'quota_threshold',
                            'severity': severity,
                            'server_ip': server_ip,
                            'hostname': hostname,
                            'title': f'Monthly quota reached {highest}% ({pct:.1f}%)',
                            'message': (
                                f'Month {curr_month} usage is {used_gib:.2f} / {total_gib:.2f} GiB '
                                f'({pct:.1f}%, threshold {highest}%).'
                            ),
                            'details': {
                                'month': curr_month,
                                'threshold_pct': highest,
                                'used_bytes': used,
                                'total_bytes': total,
                                'used_gib': round(used_gib, 2),
                                'total_gib': round(total_gib, 2),
                                'percent': round(pct, 2),
                            },
                            'timestamp': now,
                        },
                    ))

                # 24h burn spike alerting
                daily_gib = cfg.get('alert_daily_gib', 0.0)
                if daily_gib > 0:
                    window_start = now - 86400
                    same_month_window = [
                        s for s in samples if s[2] == curr_month and window_start <= s[0] <= now
                    ]
                    if same_month_window:
                        baseline_ts, baseline_used, _ = same_month_window[0]
                        delta_bytes = used - baseline_used
                        delta_gib = delta_bytes / float(GIB)
                        spike_key = f'spike:{curr_day}'
                        if delta_bytes >= daily_gib * GIB and spike_key not in sent:
                            span_hours = max(0.01, (now - baseline_ts) / 3600.0)
                            candidates.append((
                                [spike_key],
                                {
                                    'event': 'daily_spike',
                                    'severity': 'warning',
                                    'server_ip': server_ip,
                                    'hostname': hostname,
                                    'title': f'24h traffic spike: +{delta_gib:.2f} GiB',
                                    'message': (
                                        f'Burned {delta_gib:.2f} GiB in {span_hours:.1f}h '
                                        f'(threshold {daily_gib:.0f} GiB/24h; '
                                        f'month total {used_gib:.2f}/{total_gib:.2f} GiB).'
                                    ),
                                    'details': {
                                        'month': curr_month,
                                        'delta_bytes': delta_bytes,
                                        'delta_gib': round(delta_gib, 2),
                                        'threshold_gib': daily_gib,
                                        'window_hours': round(span_hours, 2),
                                    },
                                    'timestamp': now,
                                },
                            ))

            # 3. TLS certificate expiry alerting (default cert + any sni_certificates)
            cert_days = cfg.get('alert_cert_days', 0.0)
            if cert_days > 0:
                cert_paths = []
                if cfg.get('certificate'):
                    cert_paths.append(cfg['certificate'])
                for entry in (cfg.get('sni_certificates') or {}).values():
                    cp = entry.get('certificate')
                    if cp and cp not in cert_paths:
                        cert_paths.append(cp)
                for cert_p in cert_paths:
                    not_after = self._get_cert_not_after_locked(cert_p)
                    if not_after is not None:
                        days_left = (not_after - now) / 86400.0
                        if days_left <= cert_days:
                            tier = 'critical' if days_left <= 3.0 else 'warn'
                            cert_key = f'cert:{cert_p}:{not_after}:{tier}'
                            if cert_key not in sent:
                                exp_iso = dt.datetime.fromtimestamp(
                                    not_after, tz=dt.timezone.utc
                                ).strftime('%Y-%m-%d %H:%M UTC')
                                candidates.append((
                                    [cert_key],
                                    {
                                        'event': 'cert_expiry',
                                        'severity': 'critical' if tier == 'critical' else 'warning',
                                        'server_ip': server_ip,
                                        'hostname': hostname,
                                        'title': f'TLS certificate expires in {days_left:.1f}d',
                                        'message': (
                                            f'Certificate {cert_p} expires {exp_iso} '
                                            f'({days_left:.1f} days remaining, threshold {cert_days:.0f}d).'
                                        ),
                                        'details': {
                                            'certificate': cert_p,
                                            'not_after': not_after,
                                            'days_remaining': round(days_left, 2),
                                            'threshold_days': cert_days,
                                        },
                                        'timestamp': now,
                                    },
                                ))

            # 4. VPS billing expires_at alerting
            expiry_days = cfg.get('alert_expiry_days', 0.0)
            expires_at = cfg.get('expires_at')
            if expiry_days > 0 and expires_at is not None:
                days_left = (expires_at - now) / 86400.0
                if days_left <= expiry_days:
                    tier = 'critical' if days_left <= 3.0 else 'warn'
                    exp_key = f'vps_expiry:{expires_at}:{tier}'
                    if exp_key not in sent:
                        exp_iso = dt.datetime.fromtimestamp(
                            expires_at, tz=dt.timezone.utc
                        ).strftime('%Y-%m-%d %H:%M UTC')
                        candidates.append((
                            [exp_key],
                            {
                                'event': 'vps_expiry',
                                'severity': 'critical' if tier == 'critical' else 'warning',
                                'server_ip': server_ip,
                                'hostname': hostname,
                                'title': f'VPS expires in {days_left:.1f}d',
                                'message': (
                                    f'VPS expires_at is {exp_iso} '
                                    f'({days_left:.1f} days remaining, threshold {expiry_days:.0f}d).'
                                ),
                                'details': {
                                    'expires_at': expires_at,
                                    'days_remaining': round(days_left, 2),
                                    'threshold_days': expiry_days,
                                },
                                'timestamp': now,
                            },
                        ))

            # 5. Usage poller stale / upstream outage alerting
            stale_mins = cfg.get('alert_stale_minutes', 0.0)
            if stale_mins > 0 and usage_error_since is not None:
                outage_secs = now - int(usage_error_since)
                if outage_secs >= stale_mins * 60.0:
                    stale_key = f'usage_stale:{curr_day}'
                    if stale_key not in sent:
                        candidates.append((
                            [stale_key],
                            {
                                'event': 'usage_stale',
                                'severity': 'warning',
                                'server_ip': server_ip,
                                'hostname': hostname,
                                'title': f'Usage refresh failing for {outage_secs / 60.0:.0f}m',
                                'message': (
                                    f'RackNerd API usage refresh has been failing for '
                                    f'{outage_secs / 60.0:.1f} minutes (threshold {stale_mins:.0f}m).'
                                ),
                                'details': {
                                    'outage_minutes': round(outage_secs / 60.0, 1),
                                    'threshold_minutes': stale_mins,
                                },
                                'timestamp': now,
                            },
                        ))

            if state_dirty and not candidates:
                self._save_state_locked()

        fired = []
        sent_to_record = []
        for mark_keys, alert in candidates:
            if self._deliver_alert(alert, webhook_url, webhook_fmt):
                sent_to_record.extend(mark_keys)
                fired.append(alert)

        if sent_to_record or state_dirty:
            with self._lock:
                for key in sent_to_record:
                    self._state['sent'][key] = now
                self._save_state_locked()

        return fired


class ProfileCache:
    """mtime-keyed in-memory raw + pre-gzipped YAML cache with last-known-good fallback."""

    def __init__(self, profile_path):
        self.profile_path = Path(profile_path)
        self._lock = threading.Lock()
        self._stat = None
        self._raw = None
        self._gzip = None

    def get(self):
        with self._lock:
            try:
                current_stat = _stat_key(self.profile_path.stat())
                if current_stat == self._stat and self._raw is not None:
                    return self._raw, self._gzip
                raw = self.profile_path.read_bytes()
                if not raw:
                    raise OSError('profile file is empty')
                gz = gzip.compress(raw, compresslevel=6, mtime=0)
                self._stat = current_stat
                self._raw = raw
                self._gzip = gz
                return raw, gz
            except OSError as error:
                if self._raw is not None:
                    logging.warning(
                        'Profile read failed (%s); serving last-known-good cached profile',
                        type(error).__name__,
                    )
                    return self._raw, self._gzip
                logging.error('Profile unavailable: %s', type(error).__name__)
                raise


class TlsContextManager:
    """Zero-downtime TLS context manager with atomic default + SNI cert/key reload."""

    def __init__(self, cert_path, key_path, sni_certificates=None):
        self.cert_path = Path(cert_path)
        self.key_path = Path(key_path)
        self.sni_certificates = self._normalize_sni_map(sni_certificates)
        self._lock = threading.Lock()
        self._stat = None
        self._context = None
        self.reload(force=True, raise_on_error=True)

    @staticmethod
    def _normalize_sni_map(sni_certificates):
        normalized = {}
        for host, entry in (sni_certificates or {}).items():
            normalized[str(host).strip().lower()] = (
                Path(entry['certificate']),
                Path(entry['private_key']),
            )
        return normalized

    @staticmethod
    def _build_context(cert_path, key_path):
        ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        ctx.minimum_version = ssl.TLSVersion.TLSv1_2
        ctx.options |= ssl.OP_NO_COMPRESSION
        ctx.load_cert_chain(str(cert_path), str(key_path))
        return ctx

    def get_context(self):
        with self._lock:
            return self._context

    def update_paths(self, cert_path, key_path, sni_certificates=None):
        with self._lock:
            self.cert_path = Path(cert_path)
            self.key_path = Path(key_path)
            if sni_certificates is not None:
                self.sni_certificates = self._normalize_sni_map(sni_certificates)

    def _compute_stat_locked(self):
        stats = [
            ('__default__', _stat_key(self.cert_path.stat()), _stat_key(self.key_path.stat())),
        ]
        for host in sorted(self.sni_certificates):
            c_path, k_path = self.sni_certificates[host]
            stats.append((host, _stat_key(c_path.stat()), _stat_key(k_path.stat())))
        return tuple(stats)

    def reload(self, force=False, raise_on_error=False):
        with self._lock:
            try:
                new_stat = self._compute_stat_locked()
                if not force and new_stat == self._stat and self._context is not None:
                    return False
                new_ctx = self._build_context(self.cert_path, self.key_path)
                if self.sni_certificates:
                    sni_contexts = {}
                    for host, (c_path, k_path) in self.sni_certificates.items():
                        sni_contexts[host] = self._build_context(c_path, k_path)

                    def _sni_callback(ssl_sock, server_name, _orig_ctx, ctx_map=sni_contexts):
                        if not server_name:
                            return None
                        host_key = server_name.lower()
                        target = ctx_map.get(host_key)
                        if target is None and '.' in host_key:
                            wildcard = '*.' + host_key.split('.', 1)[1]
                            target = ctx_map.get(wildcard)
                        if target is not None:
                            ssl_sock.context = target
                        return None

                    new_ctx.sni_callback = _sni_callback
                had_previous = self._context is not None
                self._context = new_ctx
                self._stat = new_stat
                if had_previous:
                    logging.info(
                        'Reloaded TLS certificate and private key (sni_hosts=%d)',
                        len(self.sni_certificates),
                    )
                return True
            except (OSError, ssl.SSLError) as error:
                if raise_on_error:
                    raise
                logging.warning('TLS certificate reload deferred: %s', type(error).__name__)
                return False


class UsageTracker:
    """Async stale-while-revalidate usage store with single-flight coalescing, rollover guard, and alerts."""

    def __init__(
        self,
        settings,
        data_dir,
        stale_limit=DEFAULT_STALE_LIMIT,
        upstream_timeout=DEFAULT_UPSTREAM_TIMEOUT,
        backoff_base=BACKOFF_BASE_SECONDS,
        backoff_max=BACKOFF_MAX_SECONDS,
        alert_manager=None,
        clock=time.time,
    ):
        self.data_dir = Path(data_dir)
        self.stale_limit = stale_limit
        self.upstream_timeout = upstream_timeout
        self.backoff_base = backoff_base
        self.backoff_max = backoff_max
        self._clock = clock
        self.alert_manager = alert_manager

        self._lock = threading.Lock()
        self._cond = threading.Condition(self._lock)
        self._server_ip = settings['server_ip']
        self._api_credentials_path = Path(settings['api_credentials'])
        self._refresh_interval = settings.get('usage_refresh_interval', DEFAULT_REFRESH_INTERVAL)
        self._rollover_grace_seconds = settings.get('rollover_grace_seconds', DEFAULT_ROLLOVER_GRACE_SECONDS)

        self._cred_stat = None
        self._cred_cache = None
        self._client_ssl_context = ssl.create_default_context()

        self._usage = None
        self._usage_mono = None
        self._in_flight_event = None
        self._consecutive_failures = 0
        self._first_failure_wall = None
        self._next_retry_mono = 0.0
        self._stop_flag = False
        self._wake_requested = False
        self._worker = None

        self._load_disk_cache_locked()

    def update_settings(self, settings):
        with self._lock:
            self._server_ip = settings['server_ip']
            new_cred_path = Path(settings['api_credentials'])
            if new_cred_path != self._api_credentials_path:
                self._api_credentials_path = new_cred_path
                self._cred_stat = None
                self._cred_cache = None
            self._refresh_interval = settings.get('usage_refresh_interval', DEFAULT_REFRESH_INTERVAL)
            self._rollover_grace_seconds = settings.get('rollover_grace_seconds', DEFAULT_ROLLOVER_GRACE_SECONDS)
        if self.alert_manager is not None:
            self.alert_manager.update_settings(settings)

    def _load_disk_cache_locked(self):
        try:
            raw = json.loads((self.data_dir / 'usage.json').read_text(encoding='utf-8'))
        except (OSError, ValueError):
            return
        validated = validate_usage_record(raw)
        if validated is None:
            logging.warning('Ignoring malformed usage.json cache on disk')
            return
        self._usage = validated
        self._usage_mono = None

    def set_cached_usage(self, record, monotonic_age=None):
        """Helper for deterministic tests and warm injection."""
        validated = validate_usage_record(record)
        with self._lock:
            self._usage = validated
            if validated is None:
                self._usage_mono = None
            elif monotonic_age is not None:
                self._usage_mono = time.monotonic() - monotonic_age
            else:
                self._usage_mono = None

    def _compute_age_locked(self, now_wall, now_mono):
        if self._usage is None:
            return None
        if self._usage_mono is not None:
            return max(0.0, now_mono - self._usage_mono)
        wall_age = now_wall - self._usage['checked_at']
        if wall_age < 0:
            return None
        return wall_age

    def _is_rollover_grace_active_locked(self, now_wall):
        if self._usage is None or self._rollover_grace_seconds <= 0:
            return False
        return (
            self._usage['month'] == previous_month_key(now_wall)
            and seconds_since_month_start(now_wall) < self._rollover_grace_seconds
        )

    def _load_credentials(self, cred_path):
        stat_k = _stat_key(cred_path.stat())
        with self._lock:
            if self._cred_cache is not None and self._cred_stat == stat_k and self._api_credentials_path == cred_path:
                return self._cred_cache
        credentials = json.loads(cred_path.read_text(encoding='utf-8'))
        if not isinstance(credentials, dict):
            raise ValueError('api_credentials must be a JSON object')
        with self._lock:
            if self._api_credentials_path == cred_path:
                self._cred_stat = stat_k
                self._cred_cache = credentials
        return credentials

    def _fetch_live_usage(self, server_ip, cred_path, prev_usage=None, rollover_grace_seconds=DEFAULT_ROLLOVER_GRACE_SECONDS):
        credentials = self._load_credentials(cred_path)
        payload = urlencode({
            **credentials,
            'action': 'info',
            'bw': '1',
            'rdtype': 'json',
        }).encode('utf-8')
        request = Request(
            API_URL,
            data=payload,
            method='POST',
            headers={
                'User-Agent': 'curl/8.5.0',
                'Accept': 'application/json',
                'Content-Type': 'application/x-www-form-urlencoded',
            },
        )
        with urlopen(request, timeout=self.upstream_timeout, context=self._client_ssl_context) as response:
            result = json.load(response)
        if not isinstance(result, dict) or result.get('status') != 'success':
            raise ValueError('RackNerd API rejected the usage request')
        if result.get('ipaddress') != server_ip:
            raise ValueError('RackNerd API returned a different VPS')
        bw_raw = result.get('bw')
        if not isinstance(bw_raw, str):
            raise ValueError('Invalid bandwidth payload')
        parts = bw_raw.split(',')
        if len(parts) < 3:
            raise ValueError('Invalid bandwidth counters')
        total, used, remaining = int(parts[0]), int(parts[1]), int(parts[2])
        if min(total, used, remaining) < 0 or total <= 0:
            raise ValueError('Invalid bandwidth counters')

        now_wall = int(self._clock())
        curr_month = month_key(now_wall)
        prev_month = previous_month_key(now_wall)

        # UTC month-rollover guard: if the calendar just rolled into a new UTC month
        # and the provider counter has not yet reset (still >= prior month's used bytes),
        # do NOT mislabel stale pre-reset bytes as the new month.
        rollover_pending = False
        effective_month = curr_month
        if (
            rollover_grace_seconds > 0
            and prev_usage is not None
            and prev_usage.get('month') == prev_month
            and prev_usage.get('used', 0) > 0
            and seconds_since_month_start(now_wall) < rollover_grace_seconds
            and used >= prev_usage['used']
        ):
            rollover_pending = True
            effective_month = prev_month
            logging.info(
                'UTC month rollover pending (%s -> %s): provider counter (%d) has not reset below prior (%d)',
                prev_month,
                curr_month,
                used,
                prev_usage['used'],
            )

        usage = {
            'total': total,
            'used': used,
            'remaining': remaining,
            'checked_at': now_wall,
            'month': effective_month,
        }
        if rollover_pending:
            usage['rollover_pending'] = True
        save_usage(self.data_dir, usage)
        return usage

    def _run_single_flight_refresh(self, ignore_backoff=False, evaluate_alerts=True):
        """Execute or join an in-flight upstream refresh without holding _lock across I/O."""
        is_leader = False
        with self._lock:
            now_mono = time.monotonic()
            if self._in_flight_event is not None:
                event = self._in_flight_event
            elif not ignore_backoff and now_mono < self._next_retry_mono:
                return False
            else:
                event = threading.Event()
                self._in_flight_event = event
                is_leader = True
                server_ip = self._server_ip
                cred_path = self._api_credentials_path
                prev_usage = dict(self._usage) if self._usage is not None else None
                rollover_grace = self._rollover_grace_seconds

        if not is_leader:
            event.wait(timeout=self.upstream_timeout + 1.0)
            with self._lock:
                return self._consecutive_failures == 0 and self._usage is not None

        success = False
        refreshed_usage = None
        first_fail_wall = None
        try:
            refreshed_usage = self._fetch_live_usage(
                server_ip,
                cred_path,
                prev_usage=prev_usage,
                rollover_grace_seconds=rollover_grace,
            )
            now_mono = time.monotonic()
            with self._lock:
                self._usage = refreshed_usage
                self._usage_mono = now_mono
                self._consecutive_failures = 0
                self._first_failure_wall = None
                self._next_retry_mono = 0.0
            success = True
        except Exception as error:
            logging.warning('Usage refresh failed: %s', _format_upstream_error(error))
            now_wall = int(self._clock())
            with self._lock:
                self._consecutive_failures += 1
                if self._first_failure_wall is None:
                    self._first_failure_wall = now_wall
                first_fail_wall = self._first_failure_wall
                exp_delay = min(self.backoff_max, self.backoff_base * (2 ** (self._consecutive_failures - 1)))
                jitter = random.uniform(0.8, 1.2)
                self._next_retry_mono = time.monotonic() + exp_delay * jitter
        finally:
            with self._lock:
                self._in_flight_event = None
                event.set()

        if evaluate_alerts and self.alert_manager is not None:
            try:
                if success:
                    self.alert_manager.evaluate(usage=refreshed_usage, now_ts=refreshed_usage['checked_at'])
                else:
                    self.alert_manager.evaluate(
                        usage=None,
                        usage_error_since=first_fail_wall,
                        now_ts=int(self._clock()),
                    )
            except Exception as exc:
                logging.warning('Alert evaluation error: %s', type(exc).__name__)

        return success

    def trigger_async_refresh(self):
        with self._cond:
            if self._in_flight_event is not None or time.monotonic() < self._next_retry_mono:
                return
            if self._worker is not None and self._worker.is_alive():
                self._wake_requested = True
                self._cond.notify()
                return
        # Fallback if background worker was not started (e.g., direct unit tests)
        threading.Thread(target=self._run_single_flight_refresh, daemon=True).start()

    def start_background(self):
        with self._cond:
            if self._worker is not None and self._worker.is_alive():
                return
            self._stop_flag = False
            self._worker = threading.Thread(target=self._background_loop, name='usage-refresher', daemon=True)
            self._worker.start()

    def stop_background(self):
        with self._cond:
            self._stop_flag = True
            self._cond.notify_all()
            worker = self._worker
        if worker is not None:
            worker.join(timeout=2.0)

    def _background_loop(self):
        while True:
            with self._cond:
                if self._stop_flag:
                    return
                now_wall = self._clock()
                now_mono = time.monotonic()
                curr_month = month_key(now_wall)
                same_month = self._usage is not None and self._usage['month'] == curr_month
                rollover_pending = bool(
                    self._usage is not None
                    and self._usage.get('rollover_pending')
                    and self._is_rollover_grace_active_locked(now_wall)
                )
                age = self._compute_age_locked(now_wall, now_mono) if (same_month or rollover_pending) else None
                cadence = max(1.0, self._refresh_interval * 0.8)
                if rollover_pending:
                    cadence = min(cadence, 60.0)
                need_now = (
                    self._wake_requested
                    or (not same_month and not rollover_pending)
                    or age is None
                    or age >= cadence
                )
                if need_now and now_mono >= self._next_retry_mono:
                    self._wake_requested = False
                    should_fetch = True
                    wait_for = 0.0
                else:
                    should_fetch = False
                    if now_mono < self._next_retry_mono:
                        wait_for = max(0.1, self._next_retry_mono - now_mono)
                    elif age is not None:
                        wait_for = max(0.5, cadence - age)
                    else:
                        wait_for = cadence
                    self._cond.wait(timeout=wait_for)
                    continue
            if should_fetch:
                self._run_single_flight_refresh(ignore_backoff=False)

    def get_for_request(self):
        """Non-blocking SWR read for HTTP requests; single-flight fetch only on cold miss."""
        now_wall = self._clock()
        now_mono = time.monotonic()
        current_month = month_key(now_wall)
        with self._lock:
            same_month = self._usage is not None and self._usage['month'] == current_month
            rollover_pending = bool(
                self._usage is not None
                and self._usage.get('rollover_pending')
                and self._is_rollover_grace_active_locked(now_wall)
            )
            age = self._compute_age_locked(now_wall, now_mono) if (same_month or rollover_pending) else None
            if same_month and age is not None and age < self._refresh_interval:
                return dict(self._usage), 'recent'
            if same_month and age is not None and age <= self.stale_limit:
                cached = dict(self._usage)
                cached_source = 'stale'
                should_trigger = self._in_flight_event is None and now_mono >= self._next_retry_mono
            elif rollover_pending and age is not None and age < min(self._refresh_interval, 60):
                return dict(self._usage), 'rollover-pending'
            elif rollover_pending and age is not None and age <= self.stale_limit:
                cached = dict(self._usage)
                cached_source = 'rollover-pending'
                should_trigger = self._in_flight_event is None and now_mono >= self._next_retry_mono
            else:
                cached = None
                cached_source = None
                should_trigger = False

        if cached is not None:
            if should_trigger:
                self.trigger_async_refresh()
            return cached, cached_source

        # Cold miss or month rollover: coalesce concurrent callers into one upstream request
        if self._run_single_flight_refresh(ignore_backoff=False):
            now_after = self._clock()
            with self._lock:
                if self._usage is not None and self._usage['month'] == month_key(now_after):
                    return dict(self._usage), 'live'
                if (
                    self._usage is not None
                    and self._usage.get('rollover_pending')
                    and self._is_rollover_grace_active_locked(now_after)
                ):
                    return dict(self._usage), 'rollover-pending'

        # Graceful rollover fallback if provider blipped during the 1st-of-month rollover window
        now_fallback = self._clock()
        with self._lock:
            if self._is_rollover_grace_active_locked(now_fallback):
                age = self._compute_age_locked(now_fallback, time.monotonic())
                if age is not None and age <= self.stale_limit:
                    out = dict(self._usage)
                    out['rollover_pending'] = True
                    return out, 'rollover-pending'

        raise RuntimeError('Provider usage temporarily unavailable')

    def get_sync(self, cache_ttl=DEFAULT_CLI_CACHE_TTL, evaluate_alerts=False):
        """Synchronous lookup for --usage CLI (preserves short CLI cache + stale fallback)."""
        now_wall = self._clock()
        now_mono = time.monotonic()
        current_month = month_key(now_wall)
        with self._lock:
            same_month = self._usage is not None and self._usage['month'] == current_month
            age = self._compute_age_locked(now_wall, now_mono) if same_month else None
            if same_month and age is not None and age < cache_ttl:
                return dict(self._usage), 'recent'

        if self._run_single_flight_refresh(ignore_backoff=True, evaluate_alerts=evaluate_alerts):
            now_after = self._clock()
            with self._lock:
                if self._usage is not None and self._usage['month'] == month_key(now_after):
                    return dict(self._usage), 'live'
                if (
                    self._usage is not None
                    and self._usage.get('rollover_pending')
                    and self._is_rollover_grace_active_locked(now_after)
                ):
                    return dict(self._usage), 'rollover-pending'

        now_fallback = self._clock()
        with self._lock:
            same_month = self._usage is not None and self._usage['month'] == month_key(now_fallback)
            age = self._compute_age_locked(now_fallback, time.monotonic()) if same_month else None
            if same_month and age is not None and age <= self.stale_limit:
                return dict(self._usage), 'stale'
            if self._is_rollover_grace_active_locked(now_fallback):
                age_r = self._compute_age_locked(now_fallback, time.monotonic())
                if age_r is not None and age_r <= self.stale_limit:
                    out = dict(self._usage)
                    out['rollover_pending'] = True
                    return out, 'rollover-pending'
        raise RuntimeError('Provider usage temporarily unavailable')


def _accepts_gzip(header_value):
    if not header_value:
        return False
    for part in header_value.split(','):
        tokens = [t.strip().lower() for t in part.split(';')]
        if not tokens or tokens[0] != 'gzip':
            continue
        q_zero = False
        for param in tokens[1:]:
            if param.startswith('q='):
                try:
                    q_zero = float(param[2:]) <= 0.0
                except ValueError:
                    q_zero = True
        if not q_zero:
            return True
    return False


class SubscriptionHandler(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    disable_nagle_algorithm = True
    server_version = 'Subscription'
    sys_version = ''

    def log_message(self, fmt, *args):
        # Never emit default access logs containing secret subscription token paths.
        pass

    def handle(self):
        self.close_connection = True
        self._requests_handled = 0
        self.handle_one_request()
        while not self.close_connection:
            self._requests_handled += 1
            if self._requests_handled >= self.server.max_keepalive_requests or self.server.is_shutting_down:
                break
            try:
                self.connection.settimeout(self.server.keepalive_timeout)
                self.handle_one_request()
            except (TimeoutError, ConnectionError, ssl.SSLError, OSError):
                break

    def send_error(self, code, message=None, explain=None):
        self.close_connection = True
        super().send_error(code, message, explain)

    def do_GET(self):
        self.serve_subscription(False)

    def do_HEAD(self):
        self.serve_subscription(True)

    def serve_subscription(self, head_only):
        try:
            self.connection.settimeout(self.server.http_timeout)
        except OSError:
            return

        req_path = urlsplit(self.path).path
        cfg, route, profile_cache = self.server.match_route(req_path)
        if route is None or profile_cache is None:
            self.send_error(404)
            return

        try:
            usage, source = self.server.usage_tracker.get_for_request()
            raw_content, gz_content = profile_cache.get()
        except (RuntimeError, OSError):
            self.send_error(503, 'Subscription data temporarily unavailable')
            return

        use_gzip = _accepts_gzip(self.headers.get('Accept-Encoding', ''))
        body = gz_content if use_gzip else raw_content

        # Shed keep-alive sockets under >50% worker load, shutdown, or max requests.
        should_close = (
            self.close_connection
            or self.server.is_shutting_down
            or self.server.active_load_ratio() > 0.5
            or (self._requests_handled + 1) >= self.server.max_keepalive_requests
        )
        if should_close:
            self.close_connection = True

        # RackNerd exposes combined billable traffic, not separate RX/TX.
        # Store that total under download so clients sum upload+download correctly.
        self.send_response(200)
        self.send_header('Content-Type', 'application/yaml; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Vary', 'Accept-Encoding')
        if use_gzip:
            self.send_header('Content-Encoding', 'gzip')
        self.send_header('Content-Disposition', f'attachment; filename={route["filename"]}')
        userinfo = f'upload=0; download={usage["used"]}; total={usage["total"]}'
        if cfg['expires_at'] is not None:
            userinfo += f'; expire={cfg["expires_at"]}'
        self.send_header('Subscription-Userinfo', userinfo)
        self.send_header('Profile-Title', route['title'])
        self.send_header('Profile-Update-Interval', str(cfg['update_interval_hours']))
        self.send_header('Cache-Control', 'private, no-store, no-cache, max-age=0')
        self.send_header('CDN-Cache-Control', 'no-store')
        self.send_header('Cloudflare-CDN-Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('X-RackNerd-Usage-Source', source)
        self.send_header('X-RackNerd-Usage-Checked-At', str(usage['checked_at']))
        self.send_header('X-RackNerd-Traffic-Reset', 'monthly-1st-00:00-UTC')
        if source == 'stale':
            self.send_header('Warning', '110 - "Provider usage is temporarily stale"')
        elif source == 'rollover-pending':
            self.send_header('Warning', '110 - "Provider monthly counter reset pending"')
        if should_close:
            self.send_header('Connection', 'close')
        else:
            self.send_header('Connection', 'keep-alive')
            self.send_header(
                'Keep-Alive',
                f'timeout={int(self.server.keepalive_timeout)}, max={self.server.max_keepalive_requests}',
            )
        self.end_headers()
        if not head_only:
            self.wfile.write(body)


def _resolve_bind_target(listen_host, port):
    """Return (address_family, bind_address, dual_stack) with IPv4 fallback when IPv6 is unavailable."""
    if listen_host in ('', '::'):
        if socket.has_ipv6:
            return socket.AF_INET6, ('::', port), True
        return socket.AF_INET, ('0.0.0.0', port), False
    try:
        parsed = ipaddress.ip_address(listen_host)
    except ValueError:
        infos = socket.getaddrinfo(listen_host, port, 0, socket.SOCK_STREAM)
        family = infos[0][0]
        sockaddr = infos[0][4][:2]
        return family, sockaddr, False
    if parsed.version == 6:
        return socket.AF_INET6, (str(parsed), port), False
    return socket.AF_INET, (str(parsed), port), False


class SubscriptionServer(HTTPServer):
    allow_reuse_address = True
    request_queue_size = 128

    def __init__(
        self,
        settings,
        config_dir,
        data_dir,
        handler_class=SubscriptionHandler,
        use_tls=True,
        max_workers=DEFAULT_MAX_WORKERS,
        tls_handshake_timeout=DEFAULT_TLS_HANDSHAKE_TIMEOUT,
        http_timeout=DEFAULT_HTTP_TIMEOUT,
        keepalive_timeout=DEFAULT_KEEPALIVE_TIMEOUT,
        max_keepalive_requests=DEFAULT_MAX_KEEPALIVE_REQUESTS,
        cert_check_interval=DEFAULT_CERT_CHECK_INTERVAL,
        usage_tracker=None,
        alert_manager=None,
    ):
        self.config_dir = Path(config_dir)
        self.data_dir = Path(data_dir)
        self._settings_lock = threading.Lock()
        raw_settings = dict(settings)
        ephemeral_port = raw_settings.get('port') == 0
        if ephemeral_port:
            raw_settings.pop('port', None)
        validated = validate_settings(raw_settings)
        if ephemeral_port:
            validated['port'] = 0
        self._settings = validated
        self._profile_caches = {}
        self._routes = []
        self._rebuild_routes_locked(self._settings)
        self.alert_manager = alert_manager or AlertManager(self._settings, self.data_dir)
        if usage_tracker is not None:
            self.usage_tracker = usage_tracker
            if self.usage_tracker.alert_manager is None:
                self.usage_tracker.alert_manager = self.alert_manager
        else:
            self.usage_tracker = UsageTracker(
                self._settings,
                self.data_dir,
                alert_manager=self.alert_manager,
            )
        self.tls_manager = (
            TlsContextManager(
                self._settings['certificate'],
                self._settings['private_key'],
                sni_certificates=self._settings.get('sni_certificates'),
            )
            if use_tls else None
        )

        self.max_workers = max_workers
        self.tls_handshake_timeout = tls_handshake_timeout
        self.http_timeout = http_timeout
        self.keepalive_timeout = keepalive_timeout
        self.max_keepalive_requests = max_keepalive_requests
        self.cert_check_interval = cert_check_interval

        self._active_lock = threading.Lock()
        self._active_workers = 0
        self._executor = None
        self.is_shutting_down = False
        self._reload_requested = threading.Event()
        self._last_cert_check = time.monotonic()
        self._last_watchdog = 0.0
        self._watchdog_interval = self._parse_watchdog_interval()

        port = self._settings.get('port', 0)
        listen_host = self._settings.get('listen_host', '')
        family, bind_addr, dual_stack = _resolve_bind_target(listen_host, port)
        self.address_family = family
        self._dual_stack = dual_stack
        ipv6_fallback_errnos = {
            errno.EAFNOSUPPORT,
            errno.EPROTONOSUPPORT,
            errno.ENOPROTOOPT,
            errno.EADDRNOTAVAIL,
        }
        try:
            super().__init__(bind_addr, handler_class)
        except OSError as error:
            if dual_stack and error.errno in ipv6_fallback_errnos:
                logging.warning('IPv6 dual-stack bind unavailable; falling back to IPv4 0.0.0.0')
                self.address_family = socket.AF_INET
                self._dual_stack = False
                self.is_shutting_down = False
                super().__init__(('0.0.0.0', port), handler_class)
            else:
                raise
        self._executor = ThreadPoolExecutor(max_workers=max_workers, thread_name_prefix='sub-worker')

    def _rebuild_routes_locked(self, settings):
        routes = resolve_profile_routes(settings, self.config_dir)
        new_caches = {}
        for route in routes:
            path = route['path']
            if path in self._profile_caches:
                new_caches[path] = self._profile_caches[path]
            elif path not in new_caches:
                new_caches[path] = ProfileCache(path)
        self._routes = routes
        self._profile_caches = new_caches
        # Maintain backward-compatible self.profile_cache pointing at legacy/primary route
        primary_path = _resolve_profile_file(self.config_dir, settings.get('clash_config_path', 'clash.yaml'))
        if primary_path in new_caches:
            self.profile_cache = new_caches[primary_path]
        elif routes:
            self.profile_cache = new_caches[routes[0]['path']]
        else:
            self.profile_cache = ProfileCache(primary_path)

    def match_route(self, req_path):
        """Constant-time route match over all configured legacy + per-user subscription tokens."""
        req_bytes = req_path.encode('utf-8')
        with self._settings_lock:
            cfg = dict(self._settings)
            routes = list(self._routes)
            caches = dict(self._profile_caches)
        matched = None
        for route in routes:
            for candidate in route['url_paths']:
                if hmac.compare_digest(req_bytes, candidate.encode('utf-8')):
                    matched = route
        if matched is None:
            return cfg, None, None
        return cfg, matched, caches.get(matched['path'])

    @staticmethod
    def _parse_watchdog_interval():
        raw = os.environ.get('WATCHDOG_USEC')
        if not raw:
            return None
        try:
            usec = int(raw)
        except ValueError:
            return None
        if usec <= 0:
            return None
        return max(1.0, (usec / 1_000_000.0) / 2.0)

    def server_bind(self):
        if self.address_family == socket.AF_INET6:
            self.socket.setsockopt(
                socket.IPPROTO_IPV6,
                socket.IPV6_V6ONLY,
                0 if self._dual_stack else 1,
            )
        # Skip HTTPServer.server_bind()'s reverse-DNS socket.getfqdn() call on startup.
        self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        self.socket.bind(self.server_address)
        self.server_address = self.socket.getsockname()
        self.server_name = self.server_address[0] or 'localhost'
        self.server_port = self.server_address[1]

    def get_settings(self):
        with self._settings_lock:
            return dict(self._settings)

    def active_load_ratio(self):
        with self._active_lock:
            return self._active_workers / float(self.max_workers)

    def request_reload(self):
        self._reload_requested.set()

    def reload_config_and_tls(self):
        sd_notify('RELOADING=1')
        try:
            new_settings = load_settings(self.config_dir)
            if self.tls_manager is not None and (
                not new_settings.get('certificate') or not new_settings.get('private_key')
            ):
                raise ValueError('certificate and private_key are required for TLS server')
            # Validate all profile paths before mutating active config
            resolve_profile_routes(new_settings, self.config_dir)
            with self._settings_lock:
                old_listen = (self._settings.get('listen_host', ''), self._settings.get('port'))
                self._settings = new_settings
                self._rebuild_routes_locked(new_settings)
            if (new_settings.get('listen_host', ''), new_settings.get('port')) != old_listen:
                logging.warning('listen_host/port changes require a full service restart')
            self.usage_tracker.update_settings(new_settings)
            if self.tls_manager is not None:
                self.tls_manager.update_paths(
                    new_settings['certificate'],
                    new_settings['private_key'],
                    sni_certificates=new_settings.get('sni_certificates', {}),
                )
                self.tls_manager.reload(force=True, raise_on_error=False)
            logging.info('Reloaded subscription settings (%d routes)', len(self._routes))
        except Exception as error:
            logging.warning('Settings reload failed (%s); retaining previous config', type(error).__name__)
            if self.tls_manager is not None:
                self.tls_manager.reload(force=True, raise_on_error=False)
        finally:
            sd_notify('READY=1')

    def service_actions(self):
        now = time.monotonic()
        if self._reload_requested.is_set():
            self._reload_requested.clear()
            self.reload_config_and_tls()
            self._last_cert_check = now
        elif self.tls_manager is not None and (now - self._last_cert_check) >= self.cert_check_interval:
            self._last_cert_check = now
            self.tls_manager.reload(force=False, raise_on_error=False)

        if self._watchdog_interval is not None and (now - self._last_watchdog) >= self._watchdog_interval:
            self._last_watchdog = now
            sd_notify('WATCHDOG=1')

    def process_request(self, request, client_address):
        with self._active_lock:
            if self._active_workers >= self.max_workers or self.is_shutting_down:
                self.shutdown_request(request)
                return
            self._active_workers += 1
        try:
            self._executor.submit(self._handle_connection, request, client_address)
        except RuntimeError:
            with self._active_lock:
                self._active_workers -= 1
            self.shutdown_request(request)

    def _handle_connection(self, raw_conn, client_address):
        conn = raw_conn
        try:
            try:
                raw_conn.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)
            except OSError:
                pass
            if self.tls_manager is not None:
                raw_conn.settimeout(self.tls_handshake_timeout)
                tls_ctx = self.tls_manager.get_context()
                conn = tls_ctx.wrap_socket(raw_conn, server_side=True, do_handshake_on_connect=False)
                conn.do_handshake()
            conn.settimeout(self.http_timeout)
            self.finish_request(conn, client_address)
        except (ssl.SSLError, TimeoutError, ConnectionError, OSError):
            pass
        except Exception as error:
            logging.warning('Unhandled worker error: %s', type(error).__name__)
        finally:
            self.shutdown_request(conn)
            with self._active_lock:
                self._active_workers -= 1

    def shutdown(self):
        self.is_shutting_down = True
        super().shutdown()

    def server_close(self):
        self.is_shutting_down = True
        self.usage_tracker.stop_background()
        super().server_close()
        if self._executor is not None:
            self._executor.shutdown(wait=True)


def main(argv=None):
    os.umask(0o077)
    logging.basicConfig(level=logging.INFO, format='%(levelname)s %(message)s')
    parser = argparse.ArgumentParser()
    parser.add_argument('--usage', action='store_true', help='Query official bandwidth usage and exit')
    parser.add_argument(
        '--check-alerts',
        action='store_true',
        help='Evaluate proactive quota/spike/cert/expiry alerts once and exit',
    )
    arguments = parser.parse_args(argv)

    config_dir = config_dir_from_env()
    data_dir = data_dir_from_env()
    settings = load_settings(config_dir)

    if arguments.usage or arguments.check_alerts:
        alerts = AlertManager(settings, data_dir) if arguments.check_alerts else None
        tracker = UsageTracker(settings, data_dir, alert_manager=alerts)
        usage, source = tracker.get_sync(evaluate_alerts=False)
        if arguments.check_alerts:
            fired = alerts.evaluate(usage=usage, now_ts=usage['checked_at'])
            print(json.dumps({'usage': {**usage, 'source': source}, 'alerts_fired': fired}, indent=2))
            return 0
        print(json.dumps({**usage, 'source': source}, indent=2))
        return 0

    if not settings.get('port'):
        raise ValueError('port is required to run the subscription server')
    if not settings.get('certificate') or not settings.get('private_key'):
        raise ValueError('certificate and private_key are required to run the subscription server')

    server = SubscriptionServer(settings, config_dir, data_dir, use_tls=True)

    def _on_sighup(_signum, _frame):
        server.request_reload()

    def _on_shutdown(_signum, _frame):
        if not server.is_shutting_down:
            server.is_shutting_down = True
            sd_notify('STOPPING=1')
            threading.Thread(target=server.shutdown, daemon=True).start()

    if hasattr(signal, 'SIGHUP'):
        signal.signal(signal.SIGHUP, _on_sighup)
    signal.signal(signal.SIGTERM, _on_shutdown)
    signal.signal(signal.SIGINT, _on_shutdown)

    # Start non-fatal background SWR usage refresh and serve immediately.
    server.usage_tracker.start_background()
    sd_notify('READY=1')
    logging.info(
        'Subscription service ready on %s:%s (dual_stack=%s, routes=%d)',
        server.server_name,
        server.server_port,
        server._dual_stack,
        len(server._routes),
    )
    try:
        server.serve_forever(poll_interval=0.5)
    finally:
        server.server_close()
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
