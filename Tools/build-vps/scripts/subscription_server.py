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
import tempfile
import threading
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, urlopen


API_URL = 'https://ctrl.racknerd.com/api/client/command.php'
TOKEN_PATTERN = re.compile(r'^[A-Za-z0-9._~-]{16,}$')
MONTH_PATTERN = re.compile(r'^\d{4}-\d{2}$')

DEFAULT_REFRESH_INTERVAL = 150
DEFAULT_STALE_LIMIT = 3600
DEFAULT_CLI_CACHE_TTL = 15
DEFAULT_UPDATE_INTERVAL_HOURS = 1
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


def month_key():
    return dt.datetime.now(dt.timezone.utc).strftime('%Y-%m')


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


def validate_settings(raw):
    if not isinstance(raw, dict):
        raise ValueError('settings.json must be a JSON object')
    settings = dict(raw)
    settings['server_ip'] = str(ipaddress.IPv4Address(settings['server_ip']))

    token = settings.get('token')
    if not isinstance(token, str) or not TOKEN_PATTERN.fullmatch(token):
        raise ValueError('token must be at least 16 URL-safe characters without placeholders')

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
    return settings


def load_settings(config_dir=None):
    base = Path(config_dir) if config_dir is not None else config_dir_from_env()
    return validate_settings(json.loads((base / 'settings.json').read_text(encoding='utf-8')))


def validate_usage_record(record):
    if not isinstance(record, dict):
        return None
    total = record.get('total')
    used = record.get('used')
    remaining = record.get('remaining')
    checked_at = record.get('checked_at')
    month = record.get('month')
    if not (
        _is_positive_int(total)
        and type(used) is int and used >= 0
        and type(remaining) is int and remaining >= 0
        and _is_positive_int(checked_at)
        and isinstance(month, str) and MONTH_PATTERN.fullmatch(month)
    ):
        return None
    return {
        'total': total,
        'used': used,
        'remaining': remaining,
        'checked_at': checked_at,
        'month': month,
    }


def save_usage(data_dir, usage):
    data_path = Path(data_dir)
    temp_path = None
    try:
        with tempfile.NamedTemporaryFile(
            mode='w',
            dir=data_path,
            prefix='usage.',
            suffix='.tmp',
            delete=False,
            encoding='utf-8',
        ) as handle:
            temp_path = Path(handle.name)
            os.fchmod(handle.fileno(), 0o600)
            json.dump(usage, handle)
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(temp_path, data_path / 'usage.json')
    except Exception:
        if temp_path is not None:
            try:
                temp_path.unlink(missing_ok=True)
            except OSError:
                pass
        raise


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
    """Zero-downtime TLS context manager with atomic cert/key reload."""

    def __init__(self, cert_path, key_path):
        self.cert_path = Path(cert_path)
        self.key_path = Path(key_path)
        self._lock = threading.Lock()
        self._stat = None
        self._context = None
        self.reload(force=True, raise_on_error=True)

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

    def update_paths(self, cert_path, key_path):
        with self._lock:
            self.cert_path = Path(cert_path)
            self.key_path = Path(key_path)

    def reload(self, force=False, raise_on_error=False):
        with self._lock:
            try:
                new_stat = (_stat_key(self.cert_path.stat()), _stat_key(self.key_path.stat()))
                if not force and new_stat == self._stat and self._context is not None:
                    return False
                new_ctx = self._build_context(self.cert_path, self.key_path)
                had_previous = self._context is not None
                self._context = new_ctx
                self._stat = new_stat
                if had_previous:
                    logging.info('Reloaded TLS certificate and private key')
                return True
            except (OSError, ssl.SSLError) as error:
                if raise_on_error:
                    raise
                logging.warning('TLS certificate reload deferred: %s', type(error).__name__)
                return False


class UsageTracker:
    """Async stale-while-revalidate usage store with single-flight coalescing and backoff."""

    def __init__(
        self,
        settings,
        data_dir,
        stale_limit=DEFAULT_STALE_LIMIT,
        upstream_timeout=DEFAULT_UPSTREAM_TIMEOUT,
        backoff_base=BACKOFF_BASE_SECONDS,
        backoff_max=BACKOFF_MAX_SECONDS,
    ):
        self.data_dir = Path(data_dir)
        self.stale_limit = stale_limit
        self.upstream_timeout = upstream_timeout
        self.backoff_base = backoff_base
        self.backoff_max = backoff_max

        self._lock = threading.Lock()
        self._cond = threading.Condition(self._lock)
        self._server_ip = settings['server_ip']
        self._api_credentials_path = Path(settings['api_credentials'])
        self._refresh_interval = settings.get('usage_refresh_interval', DEFAULT_REFRESH_INTERVAL)

        self._cred_stat = None
        self._cred_cache = None
        self._client_ssl_context = ssl.create_default_context()

        self._usage = None
        self._usage_mono = None
        self._in_flight_event = None
        self._consecutive_failures = 0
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

    def _fetch_live_usage(self, server_ip, cred_path):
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
        now_wall = int(time.time())
        usage = {
            'total': total,
            'used': used,
            'remaining': remaining,
            'checked_at': now_wall,
            'month': month_key(),
        }
        save_usage(self.data_dir, usage)
        return usage

    def _run_single_flight_refresh(self, ignore_backoff=False):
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

        if not is_leader:
            event.wait(timeout=self.upstream_timeout + 1.0)
            with self._lock:
                return self._consecutive_failures == 0 and self._usage is not None

        success = False
        try:
            usage = self._fetch_live_usage(server_ip, cred_path)
            now_mono = time.monotonic()
            with self._lock:
                self._usage = usage
                self._usage_mono = now_mono
                self._consecutive_failures = 0
                self._next_retry_mono = 0.0
            success = True
        except Exception as error:
            logging.warning('Usage refresh failed: %s', _format_upstream_error(error))
            with self._lock:
                self._consecutive_failures += 1
                exp_delay = min(self.backoff_max, self.backoff_base * (2 ** (self._consecutive_failures - 1)))
                jitter = random.uniform(0.8, 1.2)
                self._next_retry_mono = time.monotonic() + exp_delay * jitter
        finally:
            with self._lock:
                self._in_flight_event = None
                event.set()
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
        # Immediate non-fatal initial refresh if cache is absent or older than refresh window
        while True:
            with self._cond:
                if self._stop_flag:
                    return
                now_wall = time.time()
                now_mono = time.monotonic()
                same_month = self._usage is not None and self._usage['month'] == month_key()
                age = self._compute_age_locked(now_wall, now_mono) if same_month else None
                cadence = max(1.0, self._refresh_interval * 0.8)
                need_now = (
                    self._wake_requested
                    or not same_month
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
        now_wall = time.time()
        now_mono = time.monotonic()
        current_month = month_key()
        with self._lock:
            same_month = self._usage is not None and self._usage['month'] == current_month
            age = self._compute_age_locked(now_wall, now_mono) if same_month else None
            if same_month and age is not None and age < self._refresh_interval:
                return dict(self._usage), 'recent'
            if same_month and age is not None and age <= self.stale_limit:
                cached = dict(self._usage)
                should_trigger = self._in_flight_event is None and now_mono >= self._next_retry_mono
            else:
                cached = None
                should_trigger = False

        if cached is not None:
            if should_trigger:
                self.trigger_async_refresh()
            return cached, 'stale'

        # Cold miss or month rollover: coalesce concurrent callers into one upstream request
        if self._run_single_flight_refresh(ignore_backoff=False):
            with self._lock:
                if self._usage is not None and self._usage['month'] == month_key():
                    return dict(self._usage), 'live'
        raise RuntimeError('Provider usage temporarily unavailable')

    def get_sync(self, cache_ttl=DEFAULT_CLI_CACHE_TTL):
        """Synchronous lookup for --usage CLI (preserves short CLI cache + stale fallback)."""
        now_wall = time.time()
        now_mono = time.monotonic()
        current_month = month_key()
        with self._lock:
            same_month = self._usage is not None and self._usage['month'] == current_month
            age = self._compute_age_locked(now_wall, now_mono) if same_month else None
            if same_month and age is not None and age < cache_ttl:
                return dict(self._usage), 'recent'

        if self._run_single_flight_refresh(ignore_backoff=True):
            with self._lock:
                if self._usage is not None and self._usage['month'] == month_key():
                    return dict(self._usage), 'live'

        with self._lock:
            same_month = self._usage is not None and self._usage['month'] == month_key()
            age = self._compute_age_locked(time.time(), time.monotonic()) if same_month else None
            if same_month and age is not None and age <= self.stale_limit:
                return dict(self._usage), 'stale'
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
        # Never emit default access logs containing the secret subscription token path.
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

        cfg = self.server.get_settings()
        expected = '/sub/' + cfg['token'] + '/clash.yaml'
        if not hmac.compare_digest(urlsplit(self.path).path.encode('utf-8'), expected.encode('utf-8')):
            self.send_error(404)
            return

        try:
            usage, source = self.server.usage_tracker.get_for_request()
            raw_content, gz_content = self.server.profile_cache.get()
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
        profile_name = f'racknerd_{cfg["server_ip"]}'
        self.send_header('Content-Disposition', f'attachment; filename={profile_name}.yaml')
        userinfo = f'upload=0; download={usage["used"]}; total={usage["total"]}'
        if cfg['expires_at'] is not None:
            userinfo += f'; expire={cfg["expires_at"]}'
        self.send_header('Subscription-Userinfo', userinfo)
        self.send_header('Profile-Title', profile_name)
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
    ):
        self.config_dir = Path(config_dir)
        self.data_dir = Path(data_dir)
        self._settings_lock = threading.Lock()
        self._settings = dict(settings)
        self.profile_cache = ProfileCache(self.config_dir / 'clash.yaml')
        self.usage_tracker = usage_tracker or UsageTracker(self._settings, self.data_dir)
        self.tls_manager = (
            TlsContextManager(self._settings['certificate'], self._settings['private_key'])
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
            with self._settings_lock:
                old_listen = (self._settings.get('listen_host', ''), self._settings.get('port'))
                self._settings = new_settings
            if (new_settings.get('listen_host', ''), new_settings.get('port')) != old_listen:
                logging.warning('listen_host/port changes require a full service restart')
            self.usage_tracker.update_settings(new_settings)
            if self.tls_manager is not None:
                self.tls_manager.update_paths(new_settings['certificate'], new_settings['private_key'])
                self.tls_manager.reload(force=True, raise_on_error=False)
            logging.info('Reloaded subscription settings')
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
    arguments = parser.parse_args(argv)

    config_dir = config_dir_from_env()
    data_dir = data_dir_from_env()
    settings = load_settings(config_dir)

    if arguments.usage:
        tracker = UsageTracker(settings, data_dir)
        usage, source = tracker.get_sync()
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
        'Subscription service ready on %s:%s (dual_stack=%s)',
        server.server_name,
        server.server_port,
        server._dual_stack,
    )
    try:
        server.serve_forever(poll_interval=0.5)
    finally:
        server.server_close()
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
