#!/usr/bin/env python3
"""Zero-overhead, verified, diff-aware auto-updater for Token Usage Hub."""
import argparse
from contextlib import contextmanager
from datetime import datetime, timezone
import hashlib
import io
import json
import os
from pathlib import Path, PurePosixPath
import re
import secrets
import shutil
import subprocess
import sys
import tarfile
import tempfile
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, urlopen

try:
    import fcntl
except ImportError:  # pragma: no cover - non-POSIX fallback
    fcntl = None

DEFAULT_REPO = 'wty-yy/kata-token-usage'
DEFAULT_BRANCH = 'main'
DEFAULT_SUBPATH = ''
DEFAULT_SERVICE = 'token-usage'
USER_AGENT = 'token-usage-auto-updater'

CLIENT_FILE_RE = re.compile(r'^[a-z0-9][a-z0-9._-]*\.cjs$')
CLIENT_VERSION_RE = re.compile(r'^[0-9a-f]{16,64}$')
CLIENT_SHA256_RE = re.compile(r'^[0-9a-f]{64}$')
CLIENT_RELEASE_MAX_FILES = 16
CLIENT_RELEASE_MAX_BYTES = 1024 * 1024
REQUIRED_CLIENT_FILES = ('run.cjs', 'agy-accounts.cjs')

REPO_RE = re.compile(r'^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$')
SERVICE_RE = re.compile(r'^[a-zA-Z0-9_-]+$')
SHA_RE = re.compile(r'^[0-9a-f]{7,64}$')

PRESERVED_TOP_DIRS = frozenset({'config', 'data', 'runtime', 'logs', 'backups', 'node_modules', '.git', 'client-release', 'vendor'})
PRESERVED_DEPLOY_DIRS = frozenset({'tls', 'acme'})
TRACKED_APP_DIRS = ('src', 'public', 'tests', 'deploy')
MAX_GITHUB_API_BYTES = 2 * 1024 * 1024
MAX_TARBALL_BYTES = 50 * 1024 * 1024


class FetchError(RuntimeError):
    """Transient network or fetch failure; does not poison lastFailedSha."""


class VerificationError(RuntimeError):
    """Validation or test failure; records lastFailedSha without applying."""


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def compute_canonical_client_version(file_hashes: dict) -> str:
    sorted_names = sorted(file_hashes.keys())
    payload = ''.join(f'{name}:{file_hashes[name]}\n' for name in sorted_names).encode('utf-8')
    return hashlib.sha256(payload).hexdigest()[:16]


def write_bytes_atomic(file_path: Path, content: bytes, mode: int = 0o644) -> None:
    file_path.parent.mkdir(parents=True, exist_ok=True)
    temp = file_path.with_name(file_path.name + '.' + secrets.token_hex(4) + '.tmp')
    fd = os.open(temp, os.O_WRONLY | os.O_CREAT | os.O_EXCL, mode)
    try:
        with os.fdopen(fd, 'wb') as stream:
            stream.write(content)
        os.chmod(temp, mode)
        os.replace(temp, file_path)
    except Exception:
        try:
            temp.unlink(missing_ok=True)
        except OSError:
            pass
        raise


def write_text_atomic(file_path: Path, content: str, mode: int = 0o644) -> None:
    write_bytes_atomic(file_path, content.encode('utf-8'), mode=mode)


def is_ignored_rel_path(rel_posix: str) -> bool:
    parts = PurePosixPath(rel_posix).parts
    if not parts:
        return True
    return '__pycache__' in parts or rel_posix.endswith('.pyc') or rel_posix.endswith('.tmp')


def is_preserved_app_path(rel_posix: str) -> bool:
    parts = PurePosixPath(rel_posix).parts
    if not parts or parts[0] in ('/', '') or '..' in parts:
        return True
    if parts[0] in PRESERVED_TOP_DIRS:
        return True
    if parts[0] == 'deploy':
        if len(parts) >= 2 and parts[1] in PRESERVED_DEPLOY_DIRS:
            return True
        if len(parts) == 2 and (parts[1] in ('reload-tls.sh', 'operations.md') or parts[1].endswith(('.service', '.timer'))):
            return True
    return False


def validate_repo(repo: str) -> str:
    if not REPO_RE.fullmatch(repo):
        raise ValueError(f'Invalid repository slug: {repo!r}')
    return repo


def validate_branch(branch: str) -> str:
    if not branch or any(c.isspace() or ord(c) < 32 for c in branch) or '..' in branch or branch.startswith('-'):
        raise ValueError(f'Invalid branch name: {branch!r}')
    return branch


def validate_subpath(subpath: str) -> str:
    cleaned = str(subpath or '').strip().strip('/')
    if not cleaned or cleaned == '.':
        return ''
    raw_parts = cleaned.split('/')
    if any(part in ('', '.', '..') or part.startswith('-') for part in raw_parts):
        raise ValueError(f'Invalid subpath: {subpath!r}')
    return '/'.join(raw_parts)


def resolve_source_layout(base_dir: Path) -> dict:
    base = base_dir.resolve()
    if (base / 'src/app').is_dir() and (base / 'src/client').is_dir():
        return {
            'layout': 'src',
            'app_dir': base / 'src/app',
            'client_dir': base / 'src/client',
            'versions_file': base / 'assets/versions.json',
            'bundle_path': base / 'assets/upstream.tar.xz',
        }
    if (base / 'assets/app').is_dir() and (base / 'assets/client').is_dir():
        return {
            'layout': 'assets',
            'app_dir': base / 'assets/app',
            'client_dir': base / 'assets/client',
            'versions_file': base / 'assets/versions.json',
            'bundle_path': base / 'assets/upstream.tar.xz',
        }
    if (base / 'app').is_dir() and (base / 'client').is_dir():
        versions_file = base / 'versions.json'
        bundle_path = base / 'upstream.tar.xz'
        if base.name == 'src':
            if not versions_file.is_file() and (base.parent / 'assets/versions.json').is_file():
                versions_file = base.parent / 'assets/versions.json'
            if not bundle_path.is_file() and (base.parent / 'assets/upstream.tar.xz').is_file():
                bundle_path = base.parent / 'assets/upstream.tar.xz'
        return {
            'layout': 'direct',
            'app_dir': base / 'app',
            'client_dir': base / 'client',
            'versions_file': versions_file,
            'bundle_path': bundle_path,
        }
    raise ValueError(
        f'Source dir must contain src/{{app,client}}, assets/{{app,client}}, or app & client: {base}'
    )


def validate_service(service: str) -> str:
    if not SERVICE_RE.fullmatch(service):
        raise ValueError(f'Invalid systemd service name: {service!r}')
    return service


def read_state(root: Path) -> dict:
    state_file = root / 'data/auto-update-state.json'
    base = {'source': None, 'etag': None, 'lastAppliedSha': None, 'lastFailedSha': None, 'lastCheckedAt': None}
    if not state_file.is_file():
        return base
    try:
        loaded = json.loads(state_file.read_text(encoding='utf-8'))
        if isinstance(loaded, dict):
            base.update(loaded)
    except (OSError, json.JSONDecodeError):
        pass
    return base


def write_state(root: Path, state: dict) -> None:
    data_dir = root / 'data'
    data_dir.mkdir(parents=True, exist_ok=True)
    try:
        os.chmod(data_dir, 0o700)
    except OSError:
        pass
    state_file = data_dir / 'auto-update-state.json'
    write_text_atomic(state_file, json.dumps(state, indent=2, sort_keys=True) + '\n', mode=0o600)


@contextmanager
def update_lock(root: Path):
    if fcntl is None:
        yield
        return
    lock_path = root / 'data/auto-update.lock'
    lock_path.parent.mkdir(parents=True, exist_ok=True)
    fd = os.open(lock_path, os.O_CREAT | os.O_RDWR, 0o600)
    try:
        try:
            fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            raise RuntimeError('Another auto-update process is already running')
        yield
    finally:
        try:
            fcntl.flock(fd, fcntl.LOCK_UN)
        except OSError:
            pass
        os.close(fd)


def collect_client_files(client_dir: Path) -> dict:
    if not client_dir.is_dir():
        raise VerificationError(f'Missing client directory: {client_dir}')
    raw_files = {}
    for entry in client_dir.iterdir():
        if entry.is_symlink():
            raise VerificationError(f'Symlinks are not allowed in client release: {entry.name}')
        if not entry.is_file():
            continue
        if not CLIENT_FILE_RE.fullmatch(entry.name):
            continue
        raw_files[entry.name] = entry.read_bytes()

    sorted_names = sorted(raw_files.keys())
    if len(sorted_names) > CLIENT_RELEASE_MAX_FILES:
        raise VerificationError(f'Too many client files: {len(sorted_names)} > {CLIENT_RELEASE_MAX_FILES}')
    for required in REQUIRED_CLIENT_FILES:
        if required not in raw_files:
            raise VerificationError(f'Missing required client file: {required}')

    total_bytes = 0
    for name in sorted_names:
        data = raw_files[name]
        try:
            data.decode('utf-8')
        except UnicodeDecodeError as error:
            raise VerificationError(f'Client file is not valid UTF-8: {name}') from error
        total_bytes += len(data)
        if total_bytes > CLIENT_RELEASE_MAX_BYTES:
            raise VerificationError(f'Client release exceeds {CLIENT_RELEASE_MAX_BYTES} bytes')
    return raw_files


def build_client_manifest(raw_files: dict, commit: str, min_node_major: int = 22, updated_at: str = None) -> dict:
    sorted_names = sorted(raw_files.keys())
    file_hashes = {}
    files_meta = {}
    for name in sorted_names:
        data = raw_files[name]
        digest = sha256_bytes(data)
        file_hashes[name] = digest
        files_meta[name] = {'sha256': digest, 'size': len(data)}
    version = compute_canonical_client_version(file_hashes)
    return {
        'schemaVersion': 1,
        'version': version,
        'commit': commit or 'local',
        'updatedAt': updated_at or utc_now_iso(),
        'minNodeMajor': int(min_node_major),
        'files': files_meta
    }


def write_client_release_atomic(dest_dir: Path, raw_files: dict, manifest: dict) -> None:
    dest_dir.mkdir(parents=True, exist_ok=True)
    os.chmod(dest_dir, 0o755)
    sorted_names = sorted(raw_files.keys())
    # Write all .cjs payloads first so manifest.json is never observed ahead of its files.
    for name in sorted_names:
        write_bytes_atomic(dest_dir / name, raw_files[name], mode=0o644)
    write_text_atomic(dest_dir / 'manifest.json', json.dumps(manifest, indent=2) + '\n', mode=0o644)
    # Remove obsolete .cjs files only after manifest.json points to the new file set.
    for existing in list(dest_dir.iterdir()):
        if existing.is_file() and existing.name.endswith('.cjs') and existing.name not in raw_files:
            existing.unlink()


def validate_client_release_dir(release_dir: Path):
    manifest_path = release_dir / 'manifest.json'
    try:
        if manifest_path.is_symlink() or not manifest_path.is_file():
            return None
        if manifest_path.stat().st_size > 64 * 1024:
            return None
        manifest = json.loads(manifest_path.read_text(encoding='utf-8'))
    except (OSError, json.JSONDecodeError, UnicodeDecodeError):
        return None
    if not isinstance(manifest, dict) or manifest.get('schemaVersion') != 1:
        return None
    version = manifest.get('version')
    if not isinstance(version, str) or not CLIENT_VERSION_RE.fullmatch(version):
        return None
    min_node = manifest.get('minNodeMajor')
    if not isinstance(min_node, int) or isinstance(min_node, bool) or min_node < 1:
        return None
    files = manifest.get('files')
    if not isinstance(files, dict):
        return None
    names = list(files.keys())
    if len(names) < len(REQUIRED_CLIENT_FILES) or len(names) > CLIENT_RELEASE_MAX_FILES:
        return None
    for required in REQUIRED_CLIENT_FILES:
        if required not in files:
            return None
    for name in names:
        if not isinstance(name, str) or not CLIENT_FILE_RE.fullmatch(name):
            return None

    sorted_names = sorted(names)
    file_hashes = {}
    total_bytes = 0
    for name in sorted_names:
        meta = files[name]
        if not isinstance(meta, dict):
            return None
        expected_sha = meta.get('sha256')
        expected_size = meta.get('size')
        if not isinstance(expected_sha, str) or not CLIENT_SHA256_RE.fullmatch(expected_sha):
            return None
        if not isinstance(expected_size, int) or isinstance(expected_size, bool) or expected_size < 0:
            return None
        fp = release_dir / name
        try:
            if fp.is_symlink() or not fp.is_file():
                return None
            stat = fp.stat()
            if stat.st_size != expected_size or total_bytes + stat.st_size > CLIENT_RELEASE_MAX_BYTES:
                return None
            raw = fp.read_bytes()
            raw.decode('utf-8')
        except (OSError, UnicodeDecodeError):
            return None
        if len(raw) != expected_size:
            return None
        total_bytes += len(raw)
        if total_bytes > CLIENT_RELEASE_MAX_BYTES:
            return None
        actual_sha = sha256_bytes(raw)
        if actual_sha != expected_sha:
            return None
        file_hashes[name] = actual_sha

    if compute_canonical_client_version(file_hashes) != version:
        return None
    return manifest


def check_remote_commit(repo: str, branch: str, subpath: str, etag: str = None, timeout: int = 15) -> dict:
    params = {'sha': branch, 'per_page': '1'}
    if subpath:
        params = {'path': f'{subpath}/assets', 'sha': branch, 'per_page': '1'}
    query = urlencode(params)
    url = f'https://api.github.com/repos/{repo}/commits?{query}'
    headers = {
        'User-Agent': USER_AGENT,
        'Accept': 'application/vnd.github+json'
    }
    if etag:
        headers['If-None-Match'] = etag
    req = Request(url, headers=headers, method='GET')
    try:
        with urlopen(req, timeout=timeout) as response:
            raw = response.read(MAX_GITHUB_API_BYTES + 1)
            if len(raw) > MAX_GITHUB_API_BYTES:
                raise FetchError('GitHub API response exceeded size limit')
            new_etag = response.headers.get('ETag')
    except HTTPError as error:
        if error.code == 304:
            return {'status': 304, 'etag': error.headers.get('ETag') or etag, 'sha': None}
        raise FetchError(f'GitHub API returned HTTP {error.code}: {error.reason}') from error
    except (URLError, OSError) as error:
        raise FetchError(f'GitHub API request failed: {error}') from error

    try:
        commits = json.loads(raw.decode('utf-8'))
    except (UnicodeDecodeError, json.JSONDecodeError) as error:
        raise FetchError(f'Invalid GitHub API JSON: {error}') from error
    if not isinstance(commits, list) or not commits or not isinstance(commits[0], dict):
        raise FetchError('GitHub API returned no commits for target path')
    sha = str(commits[0].get('sha', '')).strip().lower()
    if not SHA_RE.fullmatch(sha):
        raise FetchError(f'Invalid commit SHA from GitHub API: {sha!r}')
    return {'status': 200, 'etag': new_etag, 'sha': sha}


def fetch_assets_git(repo: str, branch: str, subpath: str, sha: str, work_dir: Path) -> Path:
    repo_dir = work_dir / 'repo'
    sparse_paths = [f'{subpath}/src', f'{subpath}/assets'] if subpath else ['src', 'assets']
    git_env = {**os.environ, 'GIT_TERMINAL_PROMPT': '0'}
    subprocess.run(
        [
            'git', 'clone', '--depth=1', '--filter=blob:none', '--no-checkout', '--sparse',
            '--branch', branch, f'https://github.com/{repo}.git', str(repo_dir)
        ],
        check=True, timeout=60, env=git_env, stdout=subprocess.PIPE, stderr=subprocess.PIPE
    )
    subprocess.run(
        ['git', '-C', str(repo_dir), 'sparse-checkout', 'set', *sparse_paths],
        check=True, timeout=30, env=git_env, stdout=subprocess.PIPE, stderr=subprocess.PIPE
    )
    checkout = subprocess.run(
        ['git', '-C', str(repo_dir), 'checkout', '--detach', sha],
        timeout=60, env=git_env, stdout=subprocess.PIPE, stderr=subprocess.PIPE
    )
    if checkout.returncode != 0:
        subprocess.run(
            ['git', '-C', str(repo_dir), 'fetch', '--depth=1', '--filter=blob:none', 'origin', sha],
            check=True, timeout=60, env=git_env, stdout=subprocess.PIPE, stderr=subprocess.PIPE
        )
        subprocess.run(
            ['git', '-C', str(repo_dir), 'checkout', '--detach', sha],
            check=True, timeout=60, env=git_env, stdout=subprocess.PIPE, stderr=subprocess.PIPE
        )
    base_dir = (repo_dir / subpath) if subpath else repo_dir
    try:
        resolve_source_layout(base_dir)
    except ValueError as error:
        raise FetchError(f'Sparse checkout missing expected app/client layout: {error}') from error
    return base_dir


def fetch_assets_tarball(repo: str, subpath: str, sha: str, work_dir: Path) -> Path:
    url = f'https://codeload.github.com/{repo}/tar.gz/{sha}'
    req = Request(url, headers={'User-Agent': USER_AGENT}, method='GET')
    try:
        with urlopen(req, timeout=60) as response:
            raw = response.read(MAX_TARBALL_BYTES + 1)
    except (HTTPError, URLError, OSError) as error:
        raise FetchError(f'Tarball download failed: {error}') from error
    if len(raw) > MAX_TARBALL_BYTES:
        raise FetchError('Tarball exceeded maximum allowed size')

    dest = (work_dir / 'tarball_source').resolve()
    dest.mkdir(parents=True, exist_ok=True)
    prefix = f'{subpath}/' if subpath else ''
    wanted_prefixes = (f'{prefix}src/', f'{prefix}assets/')
    extracted = 0
    try:
        with tarfile.open(fileobj=io.BytesIO(raw), mode='r:gz') as archive:
            for member in archive.getmembers():
                parts = PurePosixPath(member.name).parts
                if len(parts) < 2:
                    continue
                inner = '/'.join(parts[1:])
                if not inner.startswith(wanted_prefixes):
                    continue
                rel = inner[len(prefix):]
                if not rel or member.isdir():
                    continue
                if not member.isfile():
                    raise FetchError(f'Unsupported non-file entry in tarball: {member.name}')
                rel_parts = PurePosixPath(rel).parts
                if any(part in ('', '.', '..') for part in rel_parts):
                    raise FetchError(f'Invalid path in tarball: {member.name}')
                target = (dest / rel).resolve()
                target.relative_to(dest)
                target.parent.mkdir(parents=True, exist_ok=True)
                extracted_stream = archive.extractfile(member)
                if extracted_stream is None:
                    raise FetchError(f'Unable to extract tarball entry: {member.name}')
                target.write_bytes(extracted_stream.read())
                os.chmod(target, 0o755 if (member.mode & 0o111) else 0o644)
                extracted += 1
    except (tarfile.TarError, ValueError, OSError) as error:
        raise FetchError(f'Tarball extraction failed: {error}') from error

    if extracted == 0:
        raise FetchError('Tarball missing expected src/ or assets/ app & client files')
    try:
        resolve_source_layout(dest)
    except ValueError as error:
        raise FetchError(f'Tarball missing expected app/client layout: {error}') from error
    return dest


def fetch_assets(repo: str, branch: str, subpath: str, sha: str, work_dir: Path) -> Path:
    git_error = None
    if shutil.which('git'):
        try:
            return fetch_assets_git(repo, branch, subpath, sha, work_dir)
        except (OSError, subprocess.SubprocessError, FetchError) as error:
            git_error = error
            shutil.rmtree(work_dir / 'repo', ignore_errors=True)
    try:
        return fetch_assets_tarball(repo, subpath, sha, work_dir)
    except FetchError as tar_error:
        if git_error is not None:
            raise FetchError(f'git sparse fetch failed ({git_error}); tarball fallback failed ({tar_error})') from tar_error
        raise


def resolve_source_dir(source_dir: Path, explicit_commit: str = None):
    src = source_dir.resolve()
    resolve_source_layout(src)

    commit = explicit_commit.strip().lower() if isinstance(explicit_commit, str) and explicit_commit.strip() else None
    if commit and commit != 'local' and not SHA_RE.fullmatch(commit):
        raise ValueError(f'Invalid --commit value: {explicit_commit!r}')
    if not commit:
        try:
            out = subprocess.run(
                ['git', '-C', str(src), 'rev-parse', 'HEAD'],
                capture_output=True, text=True, timeout=5, check=True
            ).stdout.strip().lower()
            if SHA_RE.fullmatch(out):
                commit = out
        except (OSError, subprocess.SubprocessError):
            pass
    return src, (commit or 'local')


def resolve_node_bin(root: Path) -> str:
    candidate = root / 'runtime/bin/node'
    if candidate.is_file() and os.access(candidate, os.X_OK):
        return str(candidate)
    found = shutil.which('node')
    if found:
        return found
    raise VerificationError('Node.js executable not found')


def unpack_upstream_bundle(bundle_path: Path, versions: dict, dest_root: Path) -> dict:
    expected_sha = ((versions or {}).get('upstream') or {}).get('bundle_sha256')
    if not isinstance(expected_sha, str) or not CLIENT_SHA256_RE.fullmatch(expected_sha):
        raise VerificationError('Missing or invalid upstream.bundle_sha256 in versions.json')
    raw = bundle_path.read_bytes()
    actual_sha = sha256_bytes(raw)
    if actual_sha != expected_sha:
        raise VerificationError(f'Upstream bundle checksum mismatch: expected {expected_sha}, got {actual_sha}')

    dest_resolved = dest_root.resolve()
    vendor_files = {}
    try:
        with tarfile.open(fileobj=io.BytesIO(raw), mode='r:xz') as archive:
            for member in archive.getmembers():
                if not member.isfile():
                    raise VerificationError(f'Upstream bundle must contain only ordinary files: {member.name}')
                parts = PurePosixPath(member.name).parts
                if not parts or parts[0] != 'vendor' or any(p in ('', '.', '..') for p in parts):
                    raise VerificationError(f'Upstream bundle entry outside vendor/: {member.name}')
                rel_posix = '/'.join(parts)
                target = (dest_root / rel_posix).resolve()
                target.relative_to(dest_resolved)
                target.parent.mkdir(parents=True, exist_ok=True)
                data = archive.extractfile(member).read()
                target.write_bytes(data)
                os.chmod(target, 0o644)
                vendor_files[rel_posix] = data
    except (tarfile.TarError, ValueError, OSError) as error:
        raise VerificationError(f'Failed to unpack upstream.tar.xz: {error}') from error
    if not vendor_files:
        raise VerificationError('Upstream bundle contained no vendor files')
    return vendor_files


def collect_live_vendor_files(root: Path) -> dict:
    vendor_dir = root / 'vendor'
    files = {}
    if not vendor_dir.is_dir():
        return files
    for path_obj in sorted(vendor_dir.rglob('*')):
        if path_obj.is_symlink() or not path_obj.is_file():
            continue
        rel = path_obj.relative_to(root).as_posix()
        if is_ignored_rel_path(rel):
            continue
        files[rel] = path_obj.read_bytes()
    return files


def collect_live_app_files(root: Path, staged_root_level_names: set, tracked_root_files: set) -> dict:
    files = {}
    for top in TRACKED_APP_DIRS:
        base = root / top
        if not base.is_dir():
            continue
        for path_obj in sorted(base.rglob('*')):
            if path_obj.is_symlink() or not path_obj.is_file():
                continue
            rel = path_obj.relative_to(root).as_posix()
            if is_ignored_rel_path(rel) or is_preserved_app_path(rel):
                continue
            files[rel] = path_obj.read_bytes()
    candidate_roots = set(staged_root_level_names) | set(tracked_root_files) | {'package.json', '.gitignore'}
    for name in sorted(candidate_roots):
        if '/' in name or is_ignored_rel_path(name) or is_preserved_app_path(name):
            continue
        candidate = root / name
        if candidate.is_file() and not candidate.is_symlink():
            files[name] = candidate.read_bytes()
    return files


def prepare_staging(fetched_assets: Path, live_root: Path, staging_root: Path, commit: str) -> dict:
    staging_root.mkdir(parents=True, exist_ok=True)
    try:
        layout = resolve_source_layout(fetched_assets)
    except ValueError as error:
        raise VerificationError(str(error)) from error
    app_src = layout['app_dir']

    staged_app_files = {}
    staged_app_modes = {}
    staged_root_level_names = set()
    for path_obj in sorted(app_src.rglob('*')):
        if path_obj.is_symlink():
            raise VerificationError(f'Symlinks are not allowed in app source: {path_obj}')
        if not path_obj.is_file():
            continue
        rel = path_obj.relative_to(app_src).as_posix()
        if is_ignored_rel_path(rel):
            continue
        if is_preserved_app_path(rel):
            raise VerificationError(f'Staged app attempted to overwrite preserved path: {rel}')
        data = path_obj.read_bytes()
        mode = 0o755 if (path_obj.stat().st_mode & 0o111) else 0o644
        dest = staging_root / rel
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(data)
        os.chmod(dest, mode)
        staged_app_files[rel] = data
        staged_app_modes[rel] = mode
        if '/' not in rel:
            staged_root_level_names.add(rel)

    # Apply live config/deployment.json hostname substitution to cf-worker.mjs before test & diff.
    deployment_file = live_root / 'config/deployment.json'
    if deployment_file.is_file():
        raw_deployment = deployment_file.read_text(encoding='utf-8')
        try:
            deployment = json.loads(raw_deployment)
        except json.JSONDecodeError as error:
            raise VerificationError(f'Invalid live config/deployment.json: {error}') from error
        write_text_atomic(staging_root / 'config/deployment.json', raw_deployment, mode=0o600)
        public_url = deployment.get('publicUrl') if isinstance(deployment, dict) else None
        worker_rel = 'deploy/cf-worker.mjs'
        if public_url and worker_rel in staged_app_files:
            hostname = urlsplit(public_url).hostname
            if hostname:
                substituted = staged_app_files[worker_rel].decode('utf-8').replace(
                    "'usage.example.com'", json.dumps(hostname)
                ).encode('utf-8')
                staged_app_files[worker_rel] = substituted
                write_bytes_atomic(staging_root / worker_rel, substituted, mode=staged_app_modes[worker_rel])

    versions = {}
    versions_file = layout['versions_file']
    if versions_file.is_file():
        try:
            versions = json.loads(versions_file.read_text(encoding='utf-8'))
        except (OSError, json.JSONDecodeError) as error:
            raise VerificationError(f'Invalid versions.json: {error}') from error

    min_node_major = 22
    if isinstance(versions, dict) and versions.get('node'):
        try:
            min_node_major = int(str(versions['node']).split('.')[0])
        except ValueError as error:
            raise VerificationError(f'Invalid node version in versions.json: {versions.get("node")!r}') from error

    bundle_path = layout['bundle_path']
    if bundle_path.is_file():
        staged_vendor_files = unpack_upstream_bundle(bundle_path, versions, staging_root)
    else:
        staged_vendor_files = None
        live_vendor = live_root / 'vendor'
        if live_vendor.is_dir():
            shutil.copytree(live_vendor, staging_root / 'vendor')

    client_raw_files = collect_client_files(layout['client_dir'])
    client_manifest = build_client_manifest(client_raw_files, commit=commit, min_node_major=min_node_major)
    write_client_release_atomic(staging_root / 'client-release', client_raw_files, client_manifest)
    if validate_client_release_dir(staging_root / 'client-release') is None:
        raise VerificationError('Generated client-release failed self-validation')

    return {
        'app_files': staged_app_files,
        'app_modes': staged_app_modes,
        'root_level_names': staged_root_level_names,
        'vendor_files': staged_vendor_files,
        'client_files': client_raw_files,
        'client_manifest': client_manifest
    }


def _run_checked(cmd: list, cwd: Path, env: dict, timeout: int, label: str) -> None:
    try:
        result = subprocess.run(
            cmd, cwd=str(cwd), env=env, timeout=timeout,
            stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True
        )
    except (OSError, subprocess.TimeoutExpired) as error:
        raise VerificationError(f'{label} failed: {error}') from error
    if result.returncode != 0:
        detail = (result.stderr or result.stdout or '').strip()[-1200:]
        raise VerificationError(f'{label} failed (exit {result.returncode}): {detail}')


def run_verification_gate(staging_root: Path, client_raw_files: dict, live_root: Path, tmp_base: Path) -> None:
    node_bin = resolve_node_bin(live_root)
    py_bin = sys.executable
    verify_env = {
        **os.environ,
        'TZ': 'Asia/Shanghai',
        'PYTHONPYCACHEPREFIX': str(tmp_base / 'pycache')
    }

    js_tests = sorted((staging_root / 'tests').glob('*.test.js'))
    if not js_tests:
        raise VerificationError('No tests/*.test.js found in staged app')
    _run_checked([node_bin, '--test', *[str(p) for p in js_tests]], staging_root, verify_env, 120, 'server JS tests')

    cf_push_test = staging_root / 'tests/cf-push.test.py'
    if not cf_push_test.is_file():
        raise VerificationError('Missing tests/cf-push.test.py in staged app')
    _run_checked([py_bin, str(cf_push_test)], staging_root, verify_env, 60, 'cf-push Python tests')

    deploy_py = sorted((staging_root / 'deploy').glob('*.py'))
    if not deploy_py:
        raise VerificationError('No deploy/*.py files found in staged app')
    _run_checked([py_bin, '-m', 'py_compile', *[str(p) for p in deploy_py]], staging_root, verify_env, 60, 'deploy py_compile')

    for deploy_js in sorted((staging_root / 'deploy').glob('*.js')):
        _run_checked([node_bin, '--check', str(deploy_js)], staging_root, verify_env, 30, f'deploy syntax check ({deploy_js.name})')

    client_work = tmp_base / 'client-test-work'
    client_work.mkdir(parents=True, exist_ok=True)
    for name in sorted(client_raw_files.keys()):
        (client_work / name).write_bytes(client_raw_files[name])
    for name in sorted(client_raw_files.keys()):
        _run_checked([node_bin, '--check', str(client_work / name)], client_work, verify_env, 30, f'client syntax check ({name})')

    client_env = dict(verify_env)
    extra_node_path = os.environ.get('AUTO_UPDATE_CLIENT_NODE_PATH', '').strip()
    if extra_node_path:
        existing_np = client_env.get('NODE_PATH', '')
        client_env['NODE_PATH'] = os.pathsep.join(p for p in [extra_node_path, existing_np] if p)

    dotenv_probe = subprocess.run(
        [node_bin, '-e', "require.resolve('dotenv/package.json')"],
        cwd=str(client_work), env=client_env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=15
    )
    dotenv_available = (dotenv_probe.returncode == 0)

    for test_name in sorted(n for n in client_raw_files if n.endswith('.test.cjs')):
        if test_name == 'name.test.cjs' and not dotenv_available:
            print('Skipping client test name.test.cjs (dotenv not installed on Hub)', file=sys.stderr)
            continue
        _run_checked(
            [node_bin, '--test', str(client_work / test_name)],
            client_work, client_env, 60, f'client test ({test_name})'
        )


def compute_diff(live_root: Path, staged: dict, state: dict) -> dict:
    tracked_root_files = set(state.get('trackedRootFiles') or [])
    live_app_files = collect_live_app_files(live_root, staged['root_level_names'], tracked_root_files)
    staged_app_files = staged['app_files']

    live_app_hashes = {k: sha256_bytes(v) for k, v in live_app_files.items()}
    staged_app_hashes = {k: sha256_bytes(v) for k, v in staged_app_files.items()}
    app_to_write = {k: staged_app_files[k] for k in sorted(staged_app_files) if live_app_hashes.get(k) != staged_app_hashes[k]}
    app_to_delete = sorted(k for k in live_app_files if k not in staged_app_files)
    app_changed = bool(app_to_write or app_to_delete)

    vendor_to_write = {}
    vendor_to_delete = []
    vendor_changed = False
    if staged['vendor_files'] is not None:
        live_vendor_files = collect_live_vendor_files(live_root)
        live_v_hashes = {k: sha256_bytes(v) for k, v in live_vendor_files.items()}
        staged_v_hashes = {k: sha256_bytes(v) for k, v in staged['vendor_files'].items()}
        vendor_to_write = {k: staged['vendor_files'][k] for k in sorted(staged['vendor_files']) if live_v_hashes.get(k) != staged_v_hashes[k]}
        vendor_to_delete = sorted(k for k in live_vendor_files if k not in staged['vendor_files'])
        vendor_changed = bool(vendor_to_write or vendor_to_delete)

    live_manifest = validate_client_release_dir(live_root / 'client-release')
    staged_manifest = staged['client_manifest']
    if live_manifest is None:
        client_changed = True
    else:
        live_cjs_names = sorted(
            p.name for p in (live_root / 'client-release').iterdir()
            if p.is_file() and not p.is_symlink() and p.name.endswith('.cjs')
        )
        client_changed = (
            live_manifest.get('version') != staged_manifest['version']
            or live_manifest.get('minNodeMajor') != staged_manifest['minNodeMajor']
            or live_cjs_names != sorted(staged['client_files'].keys())
        )

    return {
        'app_changed': app_changed,
        'vendor_changed': vendor_changed,
        'client_changed': client_changed,
        'app_to_write': app_to_write,
        'app_to_delete': app_to_delete,
        'vendor_to_write': vendor_to_write,
        'vendor_to_delete': vendor_to_delete,
        'live_app_files': live_app_files
    }


def _prune_empty_dirs(root: Path, base_rel: str) -> None:
    base = root / base_rel
    if not base.is_dir():
        return
    for directory in sorted((p for p in base.rglob('*') if p.is_dir()), key=lambda p: len(p.parts), reverse=True):
        try:
            directory.rmdir()
        except OSError:
            pass


def create_rollback_backup(live_root: Path, live_app_files: dict, include_vendor: bool, applied_app_files: list, applied_vendor_files: list) -> Path:
    backups_dir = live_root / 'backups'
    backups_dir.mkdir(parents=True, exist_ok=True)
    os.chmod(backups_dir, 0o700)

    tmp_backup = backups_dir / f'auto-rollback.{secrets.token_hex(4)}.tmp'
    tmp_backup.mkdir(parents=True, exist_ok=False)
    os.chmod(tmp_backup, 0o700)

    try:
        backed_up_app = []
        for rel in sorted(live_app_files.keys()):
            src = live_root / rel
            dst = tmp_backup / 'files' / rel
            dst.parent.mkdir(parents=True, exist_ok=True)
            dst.write_bytes(live_app_files[rel])
            os.chmod(dst, 0o755 if (src.stat().st_mode & 0o111) else 0o644)
            backed_up_app.append(rel)

        backed_up_vendor = []
        if include_vendor:
            live_vendor = collect_live_vendor_files(live_root)
            for rel in sorted(live_vendor.keys()):
                dst = tmp_backup / 'files' / rel
                dst.parent.mkdir(parents=True, exist_ok=True)
                dst.write_bytes(live_vendor[rel])
                os.chmod(dst, 0o644)
                backed_up_vendor.append(rel)

        client_release_dir = live_root / 'client-release'
        client_existed = client_release_dir.is_dir()
        backed_up_client = []
        if client_existed:
            for entry in sorted(client_release_dir.iterdir()):
                if entry.is_symlink() or not entry.is_file():
                    continue
                if entry.name == 'manifest.json' or entry.name.endswith('.cjs'):
                    dst = tmp_backup / 'client-release' / entry.name
                    dst.parent.mkdir(parents=True, exist_ok=True)
                    dst.write_bytes(entry.read_bytes())
                    os.chmod(dst, 0o644)
                    backed_up_client.append(entry.name)

        meta = {
            'createdAt': utc_now_iso(),
            'includeVendor': include_vendor,
            'clientReleaseExisted': client_existed,
            'backedUpAppFiles': backed_up_app,
            'backedUpVendorFiles': backed_up_vendor,
            'backedUpClientFiles': backed_up_client,
            'appliedAppFiles': sorted(applied_app_files),
            'appliedVendorFiles': sorted(applied_vendor_files)
        }
        write_text_atomic(tmp_backup / 'rollback-meta.json', json.dumps(meta, indent=2) + '\n', mode=0o600)

        target = backups_dir / 'auto-rollback'
        old_slot = backups_dir / f'auto-rollback.old.{secrets.token_hex(4)}'
        moved_old = False
        if target.exists():
            os.replace(target, old_slot)
            moved_old = True
        try:
            os.replace(tmp_backup, target)
        except Exception:
            if moved_old and old_slot.exists() and not target.exists():
                os.replace(old_slot, target)
            raise
        finally:
            if old_slot.exists():
                shutil.rmtree(old_slot, ignore_errors=True)
        return target
    except Exception:
        shutil.rmtree(tmp_backup, ignore_errors=True)
        raise


def restore_rollback_backup(live_root: Path) -> None:
    backup_dir = live_root / 'backups/auto-rollback'
    meta_file = backup_dir / 'rollback-meta.json'
    if not meta_file.is_file():
        raise RuntimeError(f'Missing rollback backup metadata at {meta_file}')
    meta = json.loads(meta_file.read_text(encoding='utf-8'))

    backed_up_app = set(meta.get('backedUpAppFiles') or [])
    applied_app = set(meta.get('appliedAppFiles') or [])
    for rel in sorted(backed_up_app):
        if is_preserved_app_path(rel):
            continue
        src = backup_dir / 'files' / rel
        if src.is_file():
            mode = 0o755 if (src.stat().st_mode & 0o111) else 0o644
            write_bytes_atomic(live_root / rel, src.read_bytes(), mode=mode)
    for rel in sorted(applied_app - backed_up_app):
        if is_preserved_app_path(rel):
            continue
        (live_root / rel).unlink(missing_ok=True)
    for top in ('src', 'public', 'tests'):
        _prune_empty_dirs(live_root, top)

    if meta.get('includeVendor'):
        backed_up_vendor = set(meta.get('backedUpVendorFiles') or [])
        applied_vendor = set(meta.get('appliedVendorFiles') or [])
        for rel in sorted(backed_up_vendor):
            src = backup_dir / 'files' / rel
            if src.is_file():
                write_bytes_atomic(live_root / rel, src.read_bytes(), mode=0o644)
        for rel in sorted(applied_vendor - backed_up_vendor):
            (live_root / rel).unlink(missing_ok=True)
        _prune_empty_dirs(live_root, 'vendor')

    live_client_dir = live_root / 'client-release'
    if meta.get('clientReleaseExisted'):
        backed_up_client = set(meta.get('backedUpClientFiles') or [])
        live_client_dir.mkdir(parents=True, exist_ok=True)
        os.chmod(live_client_dir, 0o755)
        for name in sorted(n for n in backed_up_client if n != 'manifest.json'):
            src = backup_dir / 'client-release' / name
            if src.is_file():
                write_bytes_atomic(live_client_dir / name, src.read_bytes(), mode=0o644)
        manifest_src = backup_dir / 'client-release/manifest.json'
        if manifest_src.is_file():
            write_bytes_atomic(live_client_dir / 'manifest.json', manifest_src.read_bytes(), mode=0o644)
        for entry in list(live_client_dir.iterdir()):
            if entry.is_file() and (entry.name.endswith('.cjs') or entry.name == 'manifest.json') and entry.name not in backed_up_client:
                entry.unlink(missing_ok=True)
    elif live_client_dir.exists():
        shutil.rmtree(live_client_dir, ignore_errors=True)


def apply_staged_files(live_root: Path, staged: dict, diff: dict) -> None:
    for rel, data in diff['app_to_write'].items():
        if is_preserved_app_path(rel):
            raise RuntimeError(f'Refusing to write preserved path: {rel}')
        mode = staged['app_modes'].get(rel, 0o644)
        write_bytes_atomic(live_root / rel, data, mode=mode)
    for rel in diff['app_to_delete']:
        if is_preserved_app_path(rel):
            continue
        (live_root / rel).unlink(missing_ok=True)
    for top in ('src', 'public', 'tests'):
        _prune_empty_dirs(live_root, top)

    if diff['vendor_changed']:
        for rel, data in diff['vendor_to_write'].items():
            write_bytes_atomic(live_root / rel, data, mode=0o644)
        for rel in diff['vendor_to_delete']:
            (live_root / rel).unlink(missing_ok=True)
        _prune_empty_dirs(live_root, 'vendor')

    if diff['client_changed']:
        write_client_release_atomic(live_root / 'client-release', staged['client_files'], staged['client_manifest'])


def read_hub_port(live_root: Path) -> int:
    deployment_file = live_root / 'config/deployment.json'
    if deployment_file.is_file():
        try:
            data = json.loads(deployment_file.read_text(encoding='utf-8'))
            port = int(data.get('port', 17320))
            if 1 <= port <= 65535:
                return port
        except (OSError, ValueError, TypeError, json.JSONDecodeError):
            pass
    return 17320


def restart_service(service: str) -> None:
    subprocess.run(['systemctl', 'restart', f'{service}.service'], check=True, timeout=60)


def wait_for_health(port: int, timeout: float = 30.0) -> None:
    deadline = time.monotonic() + timeout
    url = f'http://127.0.0.1:{port}/api/health'
    last_error = 'health check timed out'
    while time.monotonic() < deadline:
        try:
            with urlopen(url, timeout=5) as response:
                if response.status == 200:
                    payload = json.loads(response.read().decode('utf-8'))
                    if isinstance(payload, dict) and payload.get('ok') is True:
                        return
                last_error = f'HTTP {response.status}'
        except (URLError, HTTPError, OSError, json.JSONDecodeError, UnicodeDecodeError) as error:
            last_error = str(error)
        time.sleep(0.5)
    raise RuntimeError(f'Hub health check failed at {url} after {timeout:.0f}s: {last_error}')


def trigger_cf_push(service: str) -> None:
    unit = f'{service}-cf-push.service'
    probe = subprocess.run(
        ['systemctl', 'cat', unit],
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=10
    )
    if probe.returncode == 0:
        subprocess.run(['systemctl', 'start', unit], check=True, timeout=180)


def run_verify_script(node_bin: str, live_root: Path) -> None:
    verify_js = live_root / 'deploy/verify.js'
    if not verify_js.is_file():
        raise RuntimeError(f'Missing verification script: {verify_js}')
    result = subprocess.run(
        [node_bin, str(verify_js)],
        cwd=str(live_root), timeout=60,
        stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True
    )
    if result.returncode != 0:
        detail = (result.stderr or result.stdout or '').strip()[-1000:]
        raise RuntimeError(f'verify.js failed (exit {result.returncode}): {detail}')


def is_disabled(env: dict) -> bool:
    return str(env.get('AUTO_UPDATE_DISABLED', '0')).strip().lower() in ('1', 'true', 'yes', 'on')


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description='Token Usage Hub auto-updater')
    parser.add_argument('--check-only', action='store_true', help='Check for updates without fetching or applying')
    parser.add_argument('--dry-run', action='store_true', help='Fetch, stage, verify and show diff without applying')
    parser.add_argument('--force', action='store_true', help='Force re-check/apply even if SHA matches applied or failed state')
    parser.add_argument('--source-dir', type=Path, help='Offline local skill/assets directory for testing')
    parser.add_argument('--commit', help='Explicit commit SHA label when using --source-dir')
    parser.add_argument('--root', type=Path, help='Override Token Usage server root directory')
    parser.add_argument('--service', help='Override systemd service name')
    parser.add_argument('--skip-systemd', action='store_true', help='Skip systemd restart, health wait, cf-push and verify.js')
    return parser


def run_update(args) -> int:
    if is_disabled(os.environ):
        print('Auto-update is disabled via AUTO_UPDATE_DISABLED')
        return 0

    default_root = Path(__file__).resolve().parent.parent
    live_root = (args.root or (Path(os.environ['AUTO_UPDATE_ROOT']) if os.environ.get('AUTO_UPDATE_ROOT') else default_root)).resolve()
    repo = validate_repo(os.environ.get('AUTO_UPDATE_REPO', DEFAULT_REPO))
    branch = validate_branch(os.environ.get('AUTO_UPDATE_BRANCH', DEFAULT_BRANCH))
    subpath = validate_subpath(os.environ.get('AUTO_UPDATE_SUBPATH', DEFAULT_SUBPATH))
    service = validate_service(args.service or os.environ.get('AUTO_UPDATE_SERVICE', DEFAULT_SERVICE))
    current_source = f'{repo}@{branch}:{subpath}'

    with update_lock(live_root):
        state = read_state(live_root)
        checked_at = utc_now_iso()
        source_changed = (args.source_dir is None and state.get('source') != current_source)
        new_etag = None if source_changed else state.get('etag')
        source_assets_local = None

        if args.source_dir is not None:
            source_assets_local, sha = resolve_source_dir(args.source_dir, explicit_commit=args.commit)
            if not args.force:
                if sha != 'local' and sha == state.get('lastAppliedSha') and validate_client_release_dir(live_root / 'client-release') is not None:
                    state['lastCheckedAt'] = checked_at
                    if not args.check_only and not args.dry_run:
                        write_state(live_root, state)
                    print(f'Already up to date ({sha})')
                    return 0
                if sha != 'local' and sha == state.get('lastFailedSha'):
                    state['lastCheckedAt'] = checked_at
                    if not args.check_only and not args.dry_run:
                        write_state(live_root, state)
                    print(f'Skipping previously failed commit {sha} (use --force to retry)')
                    return 0
            if args.check_only:
                print(f'Update available from local source ({sha})')
                return 0
        else:
            req_etag = None if (args.force or source_changed) else state.get('etag')
            remote = check_remote_commit(repo, branch, subpath, etag=req_etag)
            if remote['status'] == 304:
                state['source'] = current_source
                state['lastCheckedAt'] = checked_at
                if remote.get('etag'):
                    state['etag'] = remote['etag']
                if not args.check_only and not args.dry_run:
                    write_state(live_root, state)
                print('No changes (304 Not Modified)')
                return 0

            sha = remote['sha']
            if remote.get('etag'):
                new_etag = remote['etag']

            if not args.force and not source_changed:
                if sha == state.get('lastAppliedSha') and validate_client_release_dir(live_root / 'client-release') is not None:
                    state['source'] = current_source
                    state['etag'] = new_etag
                    state['lastCheckedAt'] = checked_at
                    if not args.check_only and not args.dry_run:
                        write_state(live_root, state)
                    print(f'Already up to date ({sha})')
                    return 0
                if sha == state.get('lastFailedSha'):
                    state['source'] = current_source
                    state['etag'] = new_etag
                    state['lastCheckedAt'] = checked_at
                    if not args.check_only and not args.dry_run:
                        write_state(live_root, state)
                    print(f'Skipping previously failed commit {sha} (use --force to retry)')
                    return 0

            if args.check_only:
                print(f'Update available: {sha}')
                return 0

        tmp_base = Path(tempfile.mkdtemp(prefix='token-usage-update-'))
        try:
            fetched_assets = source_assets_local if source_assets_local is not None else fetch_assets(repo, branch, subpath, sha, tmp_base)
            staging_root = tmp_base / 'staging'
            staged = prepare_staging(fetched_assets, live_root, staging_root, commit=sha)
            run_verification_gate(staging_root, staged['client_files'], live_root, tmp_base)
            diff = compute_diff(live_root, staged, state)

            if args.dry_run:
                print(
                    f'Dry-run verified ({sha}): '
                    f'app_changed={diff["app_changed"]} vendor_changed={diff["vendor_changed"]} '
                    f'client_changed={diff["client_changed"]} client_version={staged["client_manifest"]["version"]}'
                )
                return 0

            if not diff['app_changed'] and not diff['vendor_changed']:
                if diff['client_changed']:
                    write_client_release_atomic(live_root / 'client-release', staged['client_files'], staged['client_manifest'])
                    summary = f'Updated client-release only ({staged["client_manifest"]["version"]}) without restarting Hub'
                else:
                    summary = f'No effective file changes for {sha}; recorded applied state'
                if args.source_dir is None:
                    state['source'] = current_source
                state['etag'] = new_etag
                state['lastAppliedSha'] = sha
                if source_changed or state.get('lastFailedSha') == sha:
                    state['lastFailedSha'] = None
                state['lastCheckedAt'] = checked_at
                state['trackedRootFiles'] = sorted(staged['root_level_names'])
                state.pop('lastError', None)
                write_state(live_root, state)
                print(summary)
                return 0

            # Full apply with single-slot backup and automatic rollback on failure.
            create_rollback_backup(
                live_root=live_root,
                live_app_files=diff['live_app_files'],
                include_vendor=diff['vendor_changed'],
                applied_app_files=list(staged['app_files'].keys()),
                applied_vendor_files=list((staged['vendor_files'] or {}).keys())
            )
            node_bin = resolve_node_bin(live_root)
            port = read_hub_port(live_root)
            try:
                apply_staged_files(live_root, staged, diff)
                if not args.skip_systemd:
                    restart_service(service)
                    wait_for_health(port, timeout=30.0)
                    trigger_cf_push(service)
                    run_verify_script(node_bin, live_root)
            except Exception as apply_error:
                print(f'Apply/verification failed ({apply_error}); rolling back...', file=sys.stderr)
                try:
                    restore_rollback_backup(live_root)
                    if not args.skip_systemd:
                        try:
                            restart_service(service)
                            wait_for_health(port, timeout=15.0)
                        except Exception as restart_err:
                            print(f'Rollback service restart warning: {restart_err}', file=sys.stderr)
                except Exception as rb_error:
                    print(f'CRITICAL: Rollback restore error: {rb_error}', file=sys.stderr)
                if args.source_dir is None:
                    state['source'] = current_source
                    if source_changed:
                        state['lastAppliedSha'] = None
                state['etag'] = new_etag
                state['lastFailedSha'] = sha
                state['lastCheckedAt'] = checked_at
                state['lastError'] = str(apply_error)[:500]
                write_state(live_root, state)
                return 1

            if args.source_dir is None:
                state['source'] = current_source
            state['etag'] = new_etag
            state['lastAppliedSha'] = sha
            if source_changed or state.get('lastFailedSha') == sha:
                state['lastFailedSha'] = None
            state['lastCheckedAt'] = checked_at
            state['trackedRootFiles'] = sorted(staged['root_level_names'])
            state.pop('lastError', None)
            write_state(live_root, state)
            print(
                f'Applied update {sha}: app={diff["app_changed"]} vendor={diff["vendor_changed"]} '
                f'client={diff["client_changed"]} ({staged["client_manifest"]["version"]})'
            )
            return 0
        except VerificationError as error:
            print(f'Verification failed for {sha}: {error}', file=sys.stderr)
            if not args.dry_run:
                if args.source_dir is None:
                    state['source'] = current_source
                    if source_changed:
                        state['lastAppliedSha'] = None
                state['etag'] = new_etag
                state['lastFailedSha'] = sha
                state['lastCheckedAt'] = checked_at
                state['lastError'] = str(error)[:500]
                write_state(live_root, state)
            return 1
        finally:
            shutil.rmtree(tmp_base, ignore_errors=True)


def main(argv=None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    try:
        return run_update(args)
    except Exception as error:
        print(f'Auto-update error: {error}', file=sys.stderr)
        return 1


if __name__ == '__main__':
    sys.exit(main())
