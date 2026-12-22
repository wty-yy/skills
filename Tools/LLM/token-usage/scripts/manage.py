#!/usr/bin/env python3
import argparse
from datetime import datetime, timezone
import hashlib
import io
import json
import os
from pathlib import Path
import platform
import re
import secrets
import shlex
import shutil
import subprocess
import sys
import tarfile
import urllib.request
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo

SKILL = Path(__file__).resolve().parents[1]
ASSETS = SKILL / 'assets'
VERSIONS = json.loads((ASSETS / 'versions.json').read_text(encoding='utf-8'))
CLIENT_FILE_RE = re.compile(r'^[a-z0-9][a-z0-9._-]*\.cjs$')
QUOTA_ACCOUNT_ID_RE = re.compile(r'^(?:agy|codex)_[0-9a-f]{12}$')
CLIENT_RELEASE_MAX_FILES = 16
CLIENT_RELEASE_MAX_BYTES = 1024 * 1024
REQUIRED_CLIENT_FILES = ('run.cjs', 'agy-accounts.cjs')


def write(file, content, mode=0o644):
    file.parent.mkdir(parents=True, exist_ok=True)
    temp = file.with_name(file.name + '.' + secrets.token_hex(4) + '.tmp')
    fd = os.open(temp, os.O_WRONLY | os.O_CREAT | os.O_EXCL, mode)
    with os.fdopen(fd, 'w', encoding='utf-8') as stream:
        stream.write(content)
    os.chmod(temp, mode)
    os.replace(temp, file)


def write_bytes(file, content, mode=0o644):
    file.parent.mkdir(parents=True, exist_ok=True)
    temp = file.with_name(file.name + '.' + secrets.token_hex(4) + '.tmp')
    flags = os.O_WRONLY | os.O_CREAT | os.O_EXCL | getattr(os, 'O_BINARY', 0)
    fd = os.open(temp, flags, mode)
    with os.fdopen(fd, 'wb') as stream:
        stream.write(content)
    os.chmod(temp, mode)
    os.replace(temp, file)


def detect_skill_commit():
    try:
        result = subprocess.run(
            ['git', '-C', str(SKILL), 'rev-parse', 'HEAD'],
            capture_output=True, text=True, timeout=5, check=True
        )
        sha = result.stdout.strip().lower()
        if re.fullmatch(r'[0-9a-f]{7,64}', sha):
            return sha
    except (OSError, subprocess.SubprocessError):
        pass
    return 'local'


def populate_client_release(root, commit=None):
    client_dir = ASSETS / 'client'
    release_dir = root / 'client-release'
    release_dir.mkdir(parents=True, exist_ok=True)
    os.chmod(release_dir, 0o755)

    raw_files = {}
    for entry in client_dir.iterdir():
        if entry.is_symlink() or not entry.is_file():
            continue
        if not CLIENT_FILE_RE.fullmatch(entry.name):
            continue
        raw_files[entry.name] = entry.read_bytes().replace(b'\r\n', b'\n')

    sorted_names = sorted(raw_files.keys())
    if len(sorted_names) > CLIENT_RELEASE_MAX_FILES:
        raise ValueError(f'Too many client release files: {len(sorted_names)} > {CLIENT_RELEASE_MAX_FILES}')
    for required in REQUIRED_CLIENT_FILES:
        if required not in raw_files:
            raise ValueError(f'Missing required client release file: {required}')

    total_bytes = 0
    files_meta = {}
    for name in sorted_names:
        data = raw_files[name]
        data.decode('utf-8')
        total_bytes += len(data)
        if total_bytes > CLIENT_RELEASE_MAX_BYTES:
            raise ValueError(f'Client release exceeds {CLIENT_RELEASE_MAX_BYTES} bytes')
        files_meta[name] = {
            'sha256': hashlib.sha256(data).hexdigest(),
            'size': len(data)
        }

    canonical_input = ''.join(f'{name}:{files_meta[name]["sha256"]}\n' for name in sorted_names).encode('utf-8')
    version = hashlib.sha256(canonical_input).hexdigest()[:16]
    min_node_major = int(str(VERSIONS.get('node', '22')).split('.')[0])
    manifest = {
        'schemaVersion': 1,
        'version': version,
        'commit': commit or detect_skill_commit(),
        'updatedAt': datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
        'minNodeMajor': min_node_major,
        'files': files_meta
    }

    for name in sorted_names:
        write_bytes(release_dir / name, raw_files[name], 0o644)
    write(release_dir / 'manifest.json', json.dumps(manifest, indent=2) + '\n', 0o644)
    for existing in list(release_dir.iterdir()):
        if existing.is_file() and existing.name.endswith('.cjs') and existing.name not in raw_files:
            existing.unlink()
    return manifest


def quoted(value):
    return '"' + str(value).replace('\\', '\\\\').replace('"', '\\"').replace('%', '%%') + '"'


def unit_section(name, settings):
    return '[' + name + ']\n' + '\n'.join(f'{key}={value}' for key, value in settings) + '\n\n'


def service_name(value):
    if not re.fullmatch(r'[a-zA-Z0-9_-]+', value):
        raise ValueError('Service name must contain letters, numbers, hyphens or underscores')
    return value


def base_url(value):
    url = urlsplit(value)
    if any(character.isspace() for character in value) or url.scheme not in ('http', 'https') or not url.hostname or url.username or url.password or url.path not in ('', '/') or url.query or url.fragment:
        raise ValueError('Use an HTTP(S) origin without a path or credentials')
    url.port
    return value.rstrip('/')


def display_name(value, prompt):
    if not value:
        if not sys.stdin.isatty():
            raise ValueError(prompt + '；请先询问用户，再通过参数传入名称')
        value = input(prompt + '：')
    value = value.strip()
    if not 1 <= len(value) <= 80 or any(ord(character) < 32 or ord(character) == 127 for character in value):
        raise ValueError('名称需为 1–80 个字符，不能包含换行或控制字符')
    return value


def unpack(root):
    bundle = ASSETS / 'upstream.tar.xz'
    if hashlib.sha256(bundle.read_bytes()).hexdigest() != VERSIONS['upstream']['bundle_sha256']:
        raise ValueError('Upstream bundle checksum mismatch')
    with tarfile.open(bundle) as archive:
        for member in archive.getmembers():
            destination = (root / member.name).resolve()
            destination.relative_to(root.resolve())
            if not member.isfile():
                raise ValueError('The upstream bundle must contain only ordinary files')
            destination.parent.mkdir(parents=True, exist_ok=True)
            destination.write_bytes(archive.extractfile(member).read())
            destination.chmod(0o644)


def server(args):
    root = args.root.resolve()
    public_url = base_url(args.url)
    node = (args.node or root / 'runtime/bin/node').resolve()
    name = service_name(args.service)
    root.mkdir(parents=True, exist_ok=True)
    for directory in ['config', 'data', 'logs', 'backups', 'deploy/tls', 'deploy/acme']:
        (root / directory).mkdir(parents=True, exist_ok=True)
        (root / directory).chmod(0o700)
    for file in (ASSETS / 'app').rglob('*'):
        if file.is_file():
            relative = file.relative_to(ASSETS / 'app')
            destination = root / relative
            destination.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(file, destination)
    unpack(root)
    populate_client_release(root)
    users_file = root / 'config/users.json'
    users = json.loads(users_file.read_text(encoding='utf-8'))['users'] if users_file.exists() else []
    entries = args.user or []
    if not users and not entries:
        entries = [identifier + '=' + display_name('', f'请输入 {identifier} 的 Hub/token 名称') for identifier in ['user-a', 'user-b']]
    changed = not users_file.exists()
    for entry in entries:
        identifier, separator, label = entry.partition('=')
        if not separator or not re.fullmatch(r'[a-z0-9-]{1,40}', identifier):
            raise ValueError('Use --user id=DisplayName with a lowercase ID')
        if any(user['id'] == identifier for user in users):
            continue
        users.append({'id': identifier, 'name': display_name(label, f'请输入 {identifier} 的 Hub/token 名称'), 'token': 'th_' + secrets.token_urlsafe(32), 'devices': {}})
        changed = True
    if changed:
        write(users_file, json.dumps({'users': users}, ensure_ascii=False, indent=2) + '\n', 0o600)
    users_file.chmod(0o600)
    users = json.loads(users_file.read_text(encoding='utf-8'))['users']
    for user in users:
        identifier = user['id']
        if not re.fullmatch(r'[a-z0-9-]{1,40}', identifier):
            raise ValueError('Invalid existing user ID')
        env = (
            f'TOKEN_MONITOR_HUB_URL={public_url}\n'
            f'TOKEN_MONITOR_SECRET={user["token"]}\n'
            'TOKEN_MONITOR_PROJECTS_ENABLED=0\n'
            'TOKEN_MONITOR_SYNC_SESSION_TITLES=0\n'
            'TOKEN_MONITOR_LIMITS_ENABLED=0\n'
            'TOKEN_MONITOR_INTERVAL_MS=3600000\n'
            'TOKEN_MONITOR_WATCH=0\n'
        )
        write(root / f'config/{identifier}-agent.env', env, 0o600)
    deployment = {'publicUrl': public_url, 'timeZone': args.timezone, 'port': args.port}
    write(root / 'config/deployment.json', json.dumps(deployment, indent=2) + '\n')
    worker = root / 'deploy/cf-worker.mjs'
    write(worker, worker.read_text(encoding='utf-8').replace("'usage.example.com'", json.dumps(urlsplit(public_url).hostname)))
    settings = [
        ('Type', 'simple'), ('WorkingDirectory', str(root).replace('%', '%%')),
        ('Environment', quoted('TZ=' + args.timezone)), ('Environment', 'NODE_ENV=production'),
        ('Environment', quoted('HUB_PERSIST_INTERVAL_MS=30000')),
        ('Environment', quoted('PUBLIC_STATS_SCHEMA=2')),
        ('Environment', f'PORT={args.port}'), ('Environment', f'TLS_PORT={args.tls_port}'),
        ('Environment', f'HTTP_PORT={args.http_port}'),
        ('Environment', quoted(f'TLS_CERT={root}/deploy/tls/fullchain.pem')),
        ('Environment', quoted(f'TLS_KEY={root}/deploy/tls/key.pem')),
        ('ExecStart', f'{quoted(node)} --max-old-space-size=96 {quoted(root / "src/server.js")}'),
        ('ExecReload', '/bin/kill -HUP $MAINPID'), ('Restart', 'always'), ('RestartSec', '5'),
        ('TimeoutStopSec', '15'), ('UMask', '0077'), ('NoNewPrivileges', 'true'),
        ('PrivateTmp', 'true'), ('ProtectSystem', 'strict'), ('ProtectHome', 'read-only'),
        ('ReadWritePaths', f'{quoted(root / "data")} {quoted(root / "logs")}'),
        ('MemoryMax', '256M'), ('TasksMax', '64')
    ]
    unit = unit_section('Unit', [('Description', 'Token Usage dashboard and isolated hubs'), ('After', 'network-online.target'), ('Wants', 'network-online.target')])
    unit += unit_section('Service', settings) + unit_section('Install', [('WantedBy', 'multi-user.target')])
    write(root / f'deploy/{name}.service', unit)
    backup = unit_section('Unit', [('Description', 'Token Usage daily backup'), ('After', f'{name}.service')])
    backup += unit_section('Service', [('Type', 'oneshot'), ('UMask', '0077'), ('ExecStart', f'/usr/bin/python3 {quoted(root / "deploy/backup.py")}')])
    write(root / f'deploy/{name}-backup.service', backup)
    timer = unit_section('Unit', [('Description', 'Token Usage daily backup')])
    timer += unit_section('Timer', [('OnCalendar', '*-*-* 04:20:00'), ('Persistent', 'true'), ('RandomizedDelaySec', '300')])
    timer += unit_section('Install', [('WantedBy', 'timers.target')])
    write(root / f'deploy/{name}-backup.timer', timer)
    push = unit_section('Unit', [('Description', 'Push Token Usage public snapshot to Cloudflare'), ('After', f'network-online.target {name}.service'), ('Wants', 'network-online.target')])
    push += unit_section('Service', [
        ('Type', 'oneshot'), ('WorkingDirectory', str(root).replace('%', '%%')),
        ('EnvironmentFile', quoted(root / 'config/cloudflare.env')),
        ('ExecStart', f'/usr/bin/python3 {quoted(root / "deploy/cf-push.py")}'),
        ('TimeoutStartSec', '240'), ('UMask', '0077')
    ])
    write(root / f'deploy/{name}-cf-push.service', push)
    push_timer = unit_section('Unit', [('Description', 'Publish Token Usage to Cloudflare every ten minutes')])
    push_timer += unit_section('Timer', [('OnCalendar', '*:0/10'), ('RandomizedDelaySec', '10'), ('Persistent', 'true'), ('Unit', f'{name}-cf-push.service')])
    push_timer += unit_section('Install', [('WantedBy', 'timers.target')])
    write(root / f'deploy/{name}-cf-push.timer', push_timer)
    updater = unit_section('Unit', [('Description', 'Token Usage automatic updater'), ('After', f'network-online.target {name}.service'), ('Wants', 'network-online.target')])
    updater += unit_section('Service', [
        ('Type', 'oneshot'), ('WorkingDirectory', str(root).replace('%', '%%')),
        ('Environment', quoted('AUTO_UPDATE_SERVICE=' + name)),
        ('ExecStart', f'/usr/bin/python3 {quoted(root / "deploy/auto-update.py")}'),
        ('Nice', '15'), ('IOSchedulingClass', 'idle'), ('MemoryHigh', '256M'),
        ('TimeoutStartSec', '300'), ('UMask', '0077')
    ])
    write(root / f'deploy/{name}-update.service', updater)
    updater_timer = unit_section('Unit', [('Description', 'Check Token Usage updates every six hours')])
    updater_timer += unit_section('Timer', [('OnCalendar', '00/6:15:00'), ('RandomizedDelaySec', '300'), ('Persistent', 'true'), ('Unit', f'{name}-update.service')])
    updater_timer += unit_section('Install', [('WantedBy', 'timers.target')])
    write(root / f'deploy/{name}-update.timer', updater_timer)
    service = shlex.quote(name + '.service')
    write(root / 'deploy/reload-tls.sh', f'#!/bin/sh\nset -eu\nif systemctl is-active --quiet {service}; then\n  systemctl reload {service}\nfi\n', 0o700)
    print(f'Prepared server: {root}; {len(users)} users; public URL {public_url}')
    print('Existing credentials and usage data preserved; system services were not changed.')


def read_env(file):
    values = {}
    for line in file.read_text(encoding='utf-8').splitlines():
        if line.strip() and not line.lstrip().startswith('#'):
            key, separator, value = line.partition('=')
            if separator:
                value = value.strip()
                values[key.strip()] = json.loads(value) if value.startswith('"') else value.strip("'")
    return values


def client(args):
    root = args.root.resolve()
    node = (args.node or Path(shutil.which('node') or '/usr/bin/node')).resolve()
    isolated = bool(getattr(args, 'isolated', False))
    root.mkdir(parents=True, exist_ok=True)
    env_file = root / '.env'
    existing = read_env(env_file) if env_file.exists() else {}
    device_name = display_name(args.name or existing.get('TOKEN_MONITOR_DEVICE_NAME'), '请输入客户端设备展示名称（--name）')
    if not env_file.exists():
        if not args.credentials:
            raise ValueError('First setup requires --credentials /path/to/user-agent.env')
        env = read_env(args.credentials)
        base_url(env.get('TOKEN_MONITOR_HUB_URL', ''))
        if len(env.get('TOKEN_MONITOR_SECRET', '')) < 24:
            raise ValueError('The credentials file must contain the user token')
        device = args.device or re.sub(r'[^a-z0-9_-]+', '-', platform.node().lower()).strip('-')
        if not device or '\n' in device or '\r' in device:
            raise ValueError('Use a nonblank device ID without newlines')
        env.setdefault('TOKEN_MONITOR_INTERVAL_MS', '3600000')
        env.setdefault('TOKEN_MONITOR_WATCH', '0')
        env.update(TOKEN_MONITOR_DEVICE_ID=device, TOKEN_MONITOR_PROJECTS_ENABLED='0',
                   TOKEN_MONITOR_SYNC_SESSION_TITLES='0', TOKEN_MONITOR_LIMITS_ENABLED='0',
                   TOKEN_MONITOR_HISTORY_ENABLED='1', TOKEN_MONITOR_SESSION_USAGE_ARCHIVE_ENABLED='1')
        proxy_http = (os.environ.get('HTTP_PROXY') or os.environ.get('http_proxy') or '').strip()
        proxy_https = (os.environ.get('HTTPS_PROXY') or os.environ.get('https_proxy') or '').strip()
        proxy_no = (os.environ.get('NO_PROXY') or os.environ.get('no_proxy') or '').strip()
        for pk, pv in [('HTTP_PROXY', proxy_http), ('HTTPS_PROXY', proxy_https)]:
            if pv and '\n' not in pv and '\r' not in pv and pv.lower().startswith(('http://', 'https://')):
                env.setdefault(pk, pv)
        if 'HTTP_PROXY' in env or 'HTTPS_PROXY' in env:
            env.setdefault('NO_PROXY', proxy_no if (proxy_no and '\n' not in proxy_no and '\r' not in proxy_no) else '127.0.0.1,localhost,::1')
        write(env_file, ''.join(f'{key}={value}\n' for key, value in env.items()), 0o600)
    current_env = read_env(env_file)
    raw_service = args.service
    if isolated and not getattr(args, 'service_explicit', False):
        hub_host = urlsplit(current_env.get('TOKEN_MONITOR_HUB_URL', '')).hostname or 'hub2'
        slug = re.sub(r'[^a-zA-Z0-9_-]+', '-', hub_host.lower()).strip('-')[:36] or 'hub2'
        raw_service = f'token-usage-agent-{slug}'
    name = service_name(raw_service)
    lines = [line for line in env_file.read_text(encoding='utf-8').splitlines() if not line.startswith('TOKEN_MONITOR_DEVICE_NAME=')]
    if isolated:
        shared_dir = root / 'tm-shared'
        tokscale_dir = root / 'tokscale-cfg'
        shared_dir.mkdir(parents=True, exist_ok=True)
        tokscale_dir.mkdir(parents=True, exist_ok=True)
        shared_dir.chmod(0o700)
        tokscale_dir.chmod(0o700)
        lines = [line for line in lines if not line.startswith(('TOKEN_MONITOR_SHARED_DIR=', 'TOKSCALE_CONFIG_DIR='))]
        lines.append('TOKEN_MONITOR_SHARED_DIR=' + str(shared_dir))
        lines.append('TOKSCALE_CONFIG_DIR=' + str(tokscale_dir))
        if not any(line.startswith('TOKEN_MONITOR_STARTUP_JITTER_MS=') for line in lines):
            lines.append('TOKEN_MONITOR_STARTUP_JITTER_MS=60000')
    if getattr(args, 'agy_homes', None) is not None:
        lines = [line for line in lines if not line.startswith('TOKEN_MONITOR_AGY_HOMES=')]
        if args.agy_homes.strip():
            lines.append('TOKEN_MONITOR_AGY_HOMES=' + args.agy_homes.strip())
    write(env_file, '\n'.join(lines) + '\nTOKEN_MONITOR_DEVICE_NAME=' + json.dumps(device_name, ensure_ascii=False) + '\n', 0o600)
    env_file.chmod(0o600)
    pin = VERSIONS['upstream']
    package = {
        'name': 'token-usage-agent', 'version': '1.0.0', 'private': True,
        'scripts': {
            'start': 'node run.cjs',
            'once': 'node run.cjs --once',
            'preview': 'node run.cjs --once --dry-run',
            'accounts': 'node run.cjs --accounts',
            'test': 'node --test name.test.cjs agy-accounts.test.cjs updater.test.cjs quota-windows.test.cjs'
        },
        'dependencies': {'token-monitor': f'git+https://github.com/{pin["repository"]}.git#{pin["commit"]}'},
        'overrides': {'tokscale': pin['binary_base']}
    }
    write(root / 'package.json', json.dumps(package, indent=2) + '\n')
    for file in (ASSETS / 'client').glob('*.cjs'):
        write_bytes(root / file.name, file.read_bytes().replace(b'\r\n', b'\n'), 0o644)
    write(root / '.gitignore', '.env\nnode_modules/\nlogs/\nstate/\ntm-shared/\ntokscale-cfg/\n')
    environment_path = str(node.parent) + ':/usr/local/bin:/usr/bin:/bin'
    unit = unit_section('Unit', [('Description', f'Headless Token Usage collector ({name})'), ('After', 'network-online.target')])
    unit += unit_section('Service', [
        ('Type', 'simple'), ('WorkingDirectory', str(root).replace('%', '%%')),
        ('Environment', quoted('PATH=' + environment_path)), ('Environment', quoted('TZ=' + args.timezone)),
        ('Environment', quoted('RAYON_NUM_THREADS=2')), ('Environment', quoted('NODE_USE_ENV_PROXY=1')),
        ('ExecStart', f'{quoted(node)} {quoted(root / "run.cjs")}'), ('Restart', 'always'),
        ('RestartSec', '15'), ('TimeoutStopSec', '15'), ('UMask', '0077'), ('NoNewPrivileges', 'true'),
        ('Nice', '15'), ('IOSchedulingClass', 'idle'), ('IOWeight', '10'),
        ('CPUQuota', '50%'), ('MemoryHigh', '512M')
    ])
    unit += unit_section('Install', [('WantedBy', 'default.target')])
    write(root / f'{name}.service', unit)
    if args.install:
        existing_path = os.environ.get('PATH', '')
        install_path = os.pathsep.join([p for p in [str(node.parent), existing_path] if p])
        env = {**os.environ, 'PATH': install_path}
        npm_bin = shutil.which('npm', path=install_path) or ('npm.cmd' if platform.system() == 'Windows' else 'npm')
        subprocess.run([npm_bin, 'install', '--omit=dev', '--no-audit', '--no-fund'], cwd=root, env=env, check=True)
    mode_note = f' (isolated dual-hub mode; service={name}.service)' if isolated else ''
    print(f'Prepared client: {root}{mode_note}; credentials preserved at .env; GUI is not installed.')
    print('No data uploaded. Use npm run preview, npm run once or npm start in this directory.')


def download(url):
    with urllib.request.urlopen(url, timeout=60) as response:
        return response.read()


def install_node(args):
    if platform.system() != 'Linux':
        raise ValueError('This runtime installer targets Linux servers; use an existing Node.js on other systems')
    arch = {'x86_64': 'x64', 'aarch64': 'arm64'}.get(platform.machine())
    if arch is None:
        raise ValueError('Use a supported Linux Node.js installation for this architecture')
    version = VERSIONS['node']
    name = f'node-v{version}-linux-{arch}'
    origin = f'https://nodejs.org/dist/v{version}/'
    sums = download(origin + 'SHASUMS256.txt').decode()
    expected = next(line.split()[0] for line in sums.splitlines() if line.endswith(' ' + name + '.tar.xz'))
    data = download(origin + name + '.tar.xz')
    if hashlib.sha256(data).hexdigest() != expected:
        raise ValueError('Node.js archive checksum mismatch')
    destination = args.root.resolve() / 'runtime/bin/node'
    destination.parent.mkdir(parents=True, exist_ok=True)
    with tarfile.open(fileobj=io.BytesIO(data), mode='r:xz') as archive:
        member = archive.getmember(name + '/bin/node')
        if not member.isfile():
            raise ValueError('Expected an ordinary Node.js executable')
        temp = destination.with_name('node.download')
        temp.write_bytes(archive.extractfile(member).read())
        temp.chmod(0o755)
        os.replace(temp, destination)
    subprocess.run([str(destination), '--version'], check=True)
    print(f'Installed verified runtime: {destination}')


def load_groups(root):
    groups_file = root / 'config/groups.json'
    if groups_file.exists():
        data = json.loads(groups_file.read_text(encoding='utf-8'))
        if isinstance(data, dict):
            data.setdefault('accounts', {})
            data.setdefault('groups', [])
            return groups_file, data
    return groups_file, {'accounts': {}, 'groups': []}


def list_accounts(args):
    root = args.root.resolve()
    _, groups_cfg = load_groups(root)
    private_file = root / 'data/agy-accounts-private.json'
    private_meta = json.loads(private_file.read_text(encoding='utf-8')) if private_file.exists() else {}
    all_keys = sorted(set(private_meta.keys()) | set((groups_cfg.get('accounts') or {}).keys()))
    if not all_keys:
        print('No AGY/Codex accounts recorded on this server yet.')
        return
    for key in all_keys:
        meta = private_meta.get(key) or {}
        raw_alias = (groups_cfg.get('accounts') or {}).get(key)
        alias = raw_alias.get('alias') if isinstance(raw_alias, dict) else (raw_alias or '(auto)')
        seen_by = ','.join(sorted((meta.get('seenBy') or {}).keys())) or '-'
        print(f'{key}  hint={meta.get("hint") or "-"}  alias={alias}  users={seen_by}  last={meta.get("lastSeen") or "-"}')


def account_alias(args):
    root = args.root.resolve()
    key = args.id.strip().lower()
    if not QUOTA_ACCOUNT_ID_RE.fullmatch(key):
        raise ValueError('Account ID must match agy_<12 hex chars> or codex_<12 hex chars>')
    alias = display_name(args.alias, '请输入脱敏账号别名（--alias）')
    groups_file, data = load_groups(root)
    data['accounts'][key] = {'alias': alias}
    write(groups_file, json.dumps(data, ensure_ascii=False, indent=2) + '\n', 0o600)
    print(f'Updated account alias: {key} -> {alias} (hot-reloaded by server)')


def manage_group(args):
    root = args.root.resolve()
    gid = args.id.strip().lower()
    if not re.fullmatch(r'[a-z0-9-]{1,40}', gid):
        raise ValueError('Group ID must be lowercase letters, numbers or hyphens')
    groups_file, data = load_groups(root)
    existing = [g for g in data.get('groups', []) if g.get('id') != gid]
    if args.delete:
        data['groups'] = existing
        write(groups_file, json.dumps(data, ensure_ascii=False, indent=2) + '\n', 0o600)
        print(f'Removed group: {gid}')
        return
    name = display_name(args.name, '请输入家庭/分组展示名称（--name）')
    if args.accounts:
        accounts = [a.strip().lower() for a in args.accounts.split(',') if a.strip()]
        if not accounts or not all(re.fullmatch(r'agy_[0-9a-f]{12}', a) for a in accounts):
            raise ValueError('Each account ID in --accounts must match agy_<12 hex chars>')
        entry = {'id': gid, 'name': name, 'mode': 'accounts', 'accounts': list(dict.fromkeys(accounts))}
    elif args.users:
        users_list = [u.strip().lower() for u in args.users.split(',') if u.strip()]
        if not users_list:
            raise ValueError('Provide at least one user ID in --users')
        clients = [c.strip().lower() for c in (args.clients or '').split(',') if c.strip()]
        entry = {'id': gid, 'name': name, 'mode': 'users', 'users': list(dict.fromkeys(users_list)), 'clients': list(dict.fromkeys(clients))}
    else:
        raise ValueError('Specify either --accounts agy_...,agy_... or --users id1,id2')
    existing.append(entry)
    data['groups'] = existing
    write(groups_file, json.dumps(data, ensure_ascii=False, indent=2) + '\n', 0o600)
    print(f'Saved group: {gid} ({name}) -> {groups_file} (hot-reloaded by server)')


def main():
    parser = argparse.ArgumentParser(description='Prepare Token Usage server and headless client files')
    commands = parser.add_subparsers(dest='command', required=True)
    node = commands.add_parser('node', help='Download and verify the pinned Linux Node.js runtime')
    node.add_argument('--root', type=Path, required=True)
    node.set_defaults(run=install_node)
    la = commands.add_parser('list-accounts', help='List detected masked AGY/Codex account IDs and hints on the server')
    la.add_argument('--root', type=Path, required=True)
    la.set_defaults(run=list_accounts)
    aa = commands.add_parser('account-alias', help='Assign a public masked alias to an AGY or Codex account ID')
    aa.add_argument('--root', type=Path, required=True)
    aa.add_argument('--id', required=True, help='Hashed account ID (agy_xxxxxxxxxxxx or codex_xxxxxxxxxxxx)')
    aa.add_argument('--alias', required=True, help='Public masked alias shown on the webpage')
    aa.set_defaults(run=account_alias)
    grp = commands.add_parser('group', help='Create, update or delete a family/user group in config/groups.json')
    grp.add_argument('--root', type=Path, required=True)
    grp.add_argument('--id', required=True, help='Lowercase group ID')
    grp.add_argument('--name', help='Display name for the group')
    grp.add_argument('--accounts', help='Comma-separated agy_... IDs (account-based family group)')
    grp.add_argument('--users', help='Comma-separated Hub user IDs (user-based group)')
    grp.add_argument('--clients', default='', help='Optional comma-separated client filter for --users mode (e.g. antigravity,gemini)')
    grp.add_argument('--delete', action='store_true', help='Delete this group')
    grp.set_defaults(run=manage_group)
    for command, callback in [('server', server), ('client', client)]:
        child = commands.add_parser(command)
        child.add_argument('--root', type=Path, required=True)
        child.add_argument('--node', type=Path)
        child.add_argument('--timezone', default='Asia/Shanghai')
        child.add_argument('--service', default='token-usage' if command == 'server' else 'token-usage-agent')
        child.set_defaults(run=callback)
        if command == 'server':
            child.add_argument('--url', required=True)
            child.add_argument('--port', type=int, default=17320)
            child.add_argument('--tls-port', type=int, default=9443)
            child.add_argument('--http-port', type=int, default=80)
            child.add_argument('--user', action='append', help='Repeat id=HubTokenName; new IDs add hubs without replacing existing users')
        else:
            child.add_argument('--credentials', type=Path)
            child.add_argument('--device')
            child.add_argument('--name', help='Device display name; required on first setup without an interactive terminal')
            child.add_argument('--agy-homes', help='Optional comma-separated extra AGY profile home dirs (e.g. ~/.agy2-home)')
            child.add_argument('--isolated', action='store_true', help='Isolate TOKEN_MONITOR_SHARED_DIR, TOKSCALE_CONFIG_DIR and systemd service name to coexist cleanly with another Token Hub collector on the same machine')
            child.add_argument('--install', action='store_true')
    args = parser.parse_args()
    if args.command == 'client':
        args.service_explicit = any(a == '--service' or a.startswith('--service=') for a in sys.argv[1:])
    try:
        if hasattr(args, 'timezone'):
            ZoneInfo(args.timezone)
        for key in ['port', 'tls_port', 'http_port']:
            if hasattr(args, key) and not 1 <= getattr(args, key) <= 65535:
                raise ValueError('Ports must be between 1 and 65535')
        args.run(args)
    except (OSError, ValueError, KeyError, subprocess.CalledProcessError) as error:
        parser.exit(1, f'Error: {error}\n')


if __name__ == '__main__':
    main()
