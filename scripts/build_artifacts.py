"""Owned build locks, atomic metadata and fail-closed local artifact checking."""
from contextlib import contextmanager
import fcntl
import hashlib
import json
import os
from pathlib import Path
import re
from urllib.parse import urlsplit
from standards_guard import assert_no_normative_assets


@contextmanager
def artifact_lock(root, name):
    directory = Path(root) / '.local'
    directory.mkdir(mode=0o700, parents=True, exist_ok=True)
    descriptor = os.open(directory / ('.' + name + '.lock'), os.O_CREAT | os.O_RDWR | os.O_NOFOLLOW, 0o600)
    try:
        fcntl.flock(descriptor, fcntl.LOCK_EX)
        yield
    finally:
        fcntl.flock(descriptor, fcntl.LOCK_UN)
        os.close(descriptor)


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def site_inventory(directory):
    result = {}
    for path in sorted(directory.rglob('*')):
        if path.is_symlink():
            raise RuntimeError('A browser artifact is a symlink. Rebuild with npm run build.')
        if path.is_file() and path != directory / 'site-manifest.json':
            result[path.relative_to(directory).as_posix()] = sha(path)
    return result


def seal_site(directory):
    manifest = {'kind': 'evlab-local-site@1', 'files': site_inventory(directory)}
    (directory / 'site-manifest.json').write_text(json.dumps(manifest, indent=2) + '\n')


def verify_browser_imports(directory):
    """Check emitted static local ES module dependencies; no network fetching.

    This is a publication check for static import/export declarations, not a
    JavaScript parser or a claim about dynamic imports or remote resources.
    """
    root = directory.resolve()
    declaration = re.compile(r'''(?m)^\s*(?:import|export)\s+(?:[^'";]*?\bfrom\s*)?['"]([^'"]+)['"]''')
    checked = 0
    for source in (directory / 'assets').rglob('*.js'):
        for specifier in declaration.findall(source.read_text()):
            parsed = urlsplit(specifier)
            if parsed.scheme or parsed.netloc:
                continue
            if parsed.path.startswith('/'):
                target = root / parsed.path.lstrip('/')
            elif parsed.path.startswith('.'):
                target = source.parent / parsed.path
            else:
                raise RuntimeError('A browser module has an unresolved bare import: ' + specifier)
            target = target.resolve()
            if not target.is_relative_to(root) or not target.is_file():
                raise RuntimeError('A browser module dependency is missing: ' + source.relative_to(directory).as_posix() + ' -> ' + specifier)
            checked += 1
    return checked


def verify_site(directory):
    try:
        if directory.is_symlink():
            raise ValueError('symlink')
        manifest = json.loads((directory / 'site-manifest.json').read_text())
        if (manifest['kind'] != 'evlab-local-site@1' or not manifest['files'] or
                manifest['files'] != site_inventory(directory) or
                not {'routes.json', 'private-routes.json', 'assets/site.css'} <= set(manifest['files'])):
            raise ValueError('incomplete inventory')
        assert_no_normative_assets(directory)
        verify_browser_imports(directory)
        return manifest
    except (OSError, ValueError, KeyError, TypeError) as error:
        raise RuntimeError('Browser output is missing, altered or incomplete. Run npm run build before --no-build.') from error


def recover_site(root):
    root = Path(root)
    previous, current = root / '.local/site-previous', root / 'dist'
    if previous.exists() and not current.exists():
        verify_site(previous)
        previous.rename(current)
        return True
    return False


def verify_native(binary):
    try:
        if binary.is_symlink() or not binary.is_file():
            raise ValueError('missing regular binary')
        metadata = binary.with_suffix('.build.json')
        if metadata.is_symlink():
            raise ValueError('manifest must be a regular local file')
        manifest = json.loads(metadata.read_text())
        if sha(binary) != manifest['binary_sha256'] or not binary.stat().st_mode & 0o111:
            raise ValueError('binary digest or executable mode')
        return manifest
    except (OSError, ValueError, KeyError, TypeError) as error:
        raise RuntimeError('Native output is missing, altered or incomplete. Run npm run api:build before --no-build.') from error
