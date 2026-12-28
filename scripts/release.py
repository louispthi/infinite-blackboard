"""PlanetHoster side of the deployment. Runs via SSH using only Python 3."""
import hashlib
import json
import os
import re
from pathlib import Path
import shutil
import signal
import sys
import tempfile
import zipfile


def cache_policy(name):
    if not name or name.endswith(('.html', '.pdf')):
        return 'no-cache'
    if name.endswith(('.js', '.css')):
        return 'public, max-age=3600'
    if name.endswith(('.woff2', '.png', '.webp', '.jpg', '.svg')):
        return 'public, max-age=2592000'


# Start small. A browser retains HSTS even if a deployment is rolled back.
HSTS_SECONDS = 300
BASE_CSP = ("default-src 'self'; script-src 'self'; base-uri 'none'; object-src 'none'; "
            "connect-src 'self'; font-src 'self'; form-action 'none'; ")
BOARD_CSP = BASE_CSP + ("style-src 'self'; img-src 'self' data:; "
                        "frame-src 'none'; frame-ancestors 'self'")
DASHBOARD_CSP = BASE_CSP + ("style-src 'self' 'unsafe-inline'; img-src 'self'; "
                            "frame-src 'self'; frame-ancestors 'none'")


def security_headers(name):
    dashboard = name == 'observatory.html'
    headers = {
        'Strict-Transport-Security': f'max-age={HSTS_SECONDS}',
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'no-referrer' if dashboard else 'strict-origin-when-cross-origin',
        'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    }
    if not name or name.endswith('.html'):
        headers['Content-Security-Policy'] = DASHBOARD_CSP if dashboard else BOARD_CSP
    return headers


BEGIN = b'# BEGIN blackboard cache'
END = b'# END blackboard cache'


def cache_config(original, names):
    # Keep hosting rules byte-for-byte, including non-UTF8 comments.
    groups = {}
    for name in sorted(names):
        policy = cache_policy(name)
        if policy:
            if not re.fullmatch(r'[A-Za-z0-9_.-]+(?:/[A-Za-z0-9_.-]+)*', name):
                raise ValueError('Invalid cache filename')
            key = (policy, tuple(security_headers(name).items()), name.endswith('.woff2'))
            groups.setdefault(key, []).append(re.escape(name))
            if name == 'index.html':
                groups[key].append('')  # DirectoryIndex may expose / or /index.html.
    rules = []
    for (policy, headers, font), filenames in groups.items():
        rules.extend([
            f'<If "%{{REQUEST_URI}} =~ m#^/(?:{"|".join(filenames)})$#">',
            '    Header unset Expires',
            '    Header always unset Expires',
            '    Header always unset Cache-Control',
            f'    Header set Cache-Control "{policy}"',
        ])
        if font:
            rules.append('    ForceType font/woff2')
        for key, value in headers:
            rules.append(f'    Header unset {key}')
            rules.append(f'    Header always set {key} "{value}"')
        rules.append('</If>')
    block = BEGIN + b'\n' + '\n'.join(rules).encode() + b'\n' + END
    if BEGIN not in original and END not in original:
        return original + (b'\n' if original and not original.endswith(b'\n') else b'') + block + b'\n'
    if original.count(BEGIN) != 1 or original.count(END) != 1:
        raise ValueError('Ambiguous cache markers')
    match = re.search(rb'(?ms)^' + BEGIN + rb'\r?\n.*?^' + END + rb'(?=\r?$)', original)
    if not match:
        raise ValueError('Invalid cache markers')
    return original[:match.start()] + block + original[match.end():]


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def site_file(root, name):
    parts = name.split('/')
    if (not name or any(not p or p.startswith('.') for p in parts)
            or (len(parts) > 1 and (parts[0] != 'assets' or not name.lower().endswith(
                ('.js', '.png', '.webp', '.woff2', '.txt', '.jpg', '.svg'))))
            or (len(parts) == 1 and name != 'insights.php' and not name.endswith(('.html', '.css', '.js', '.pdf')))):
        raise ValueError('Invalid site file: ' + name)
    path = root
    for part in parts:
        path = path / part
        if path.is_symlink():
            raise ValueError('Unexpected symlink: ' + name)
    return path


def install(root, state, stage, confirm):
    # Keep a private list of files we own, never clean the entire web root.
    manifest = state / 'files.json'
    previous = json.loads(manifest.read_text()) if manifest.exists() else {}
    with zipfile.ZipFile(stage / 'upload.zip') as archive:
        incoming = {}
        for name in archive.namelist():
            path = site_file(stage / 'new', name)
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(archive.read(name))
            path.chmod(0o644)
            incoming[name] = digest(path)
    if 'index.html' not in incoming or not (root / 'index.html').is_file():
        raise RuntimeError('Expected an existing blackboard and a new homepage')
    (stage / 'manifest').write_text(json.dumps(incoming, sort_keys=True))

    # Validate and back up everything before touching live files.
    changes = []
    for name in sorted(set(previous) | set(incoming), key=lambda n: n == 'index.html'):
        target = site_file(root, name)
        backup = stage / 'old' / name
        if target.exists():
            if not target.is_file():
                raise ValueError('Expected a regular file: ' + name)
            current = digest(target)
            if name not in incoming and current != previous[name]:
                raise RuntimeError('Refusing to remove a modified file: ' + name)
            if current == incoming.get(name) and target.stat().st_mode & 0o777 == 0o644:
                continue
            backup.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(target, backup)
        elif name not in incoming:
            continue
        changes.append((name, target, backup))

    # Never accept .htaccess from the archive or record it as a removable site file.
    config = root / '.htaccess'
    if config.is_symlink() or (config.exists() and not config.is_file()):
        raise ValueError('Unsafe .htaccess')
    original = config.read_bytes() if config.exists() else b''
    updated = cache_config(original, incoming)
    if updated != original:
        backup = stage / 'old' / '.htaccess'
        if config.exists():
            backup.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(config, backup)
        staged = stage / 'new' / '.htaccess'
        staged.write_bytes(updated)
        staged.chmod(config.stat().st_mode & 0o777 if config.exists() else 0o644)
        # Install last so reversed rollback restores hosting rules first.
        changes.append(('.htaccess', config, backup))

    applied = []
    try:
        for name, target, backup in changes:
            target.parent.mkdir(parents=True, exist_ok=True)
            applied.append((target, backup))
            if name == '.htaccess' or name in incoming:
                os.replace(stage / 'new' / name, target)
            else:
                target.unlink()
        for name, expected in incoming.items():
            if digest(root / name) != expected:
                raise RuntimeError('Checksum mismatch: ' + name)
        confirm()
        os.replace(stage / 'manifest', manifest)
    except BaseException:
        for target, backup in reversed(applied):
            if backup.exists():
                os.replace(backup, target)
            elif target.exists():
                target.unlink()
        raise


def confirm_live():
    print('READY', flush=True)
    signal.alarm(150)
    try:
        if sys.stdin.buffer.readline() != b'CONFIRM\n':
            raise RuntimeError('Verification failed or connection closed')
    finally:
        signal.alarm(0)


def interrupted(*args):
    raise RuntimeError('Deployment interrupted')


if __name__ == '__main__':
    import fcntl

    for sig in (signal.SIGHUP, signal.SIGTERM, signal.SIGALRM):
        signal.signal(sig, interrupted)
    home = Path.home()
    state = home / '.blackboard-deploy'
    state.mkdir(mode=0o700, exist_ok=True)
    with (state / 'lock').open('w') as lock, tempfile.TemporaryDirectory(dir=str(state)) as tmp:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        stage = Path(tmp)
        package = stage / 'upload.zip'
        package.write_bytes(sys.stdin.buffer.read(int(sys.argv[1])))
        if digest(package) != sys.argv[2]:
            raise RuntimeError('Incomplete package')
        install(home / 'public_html', state, stage, confirm_live)
        print('Published and verified')
