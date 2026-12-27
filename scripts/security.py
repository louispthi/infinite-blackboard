"""Check staged bytes before commit, or check all refs and release bytes in CI."""
import fnmatch
import io
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import zipfile

if __package__:
    from .publish import files, make_package
else:
    from publish import files, make_package

PRIVATE = ('.env*', '.ssh', '.netrc', '.npmrc', '*.key', '*.pem', '*.p12', '*.pfx',
           '*.ppk', '*.jks', '*.kdbx', 'id_rsa*', 'id_ed25519*', 'blackboard_actions*',
           'blackboard-private*', 'credentials.json', 'secrets.*', '*.dump', '*.sql.gz', '*.sqlite*')


def check_path(name):
    if any(fnmatch.fnmatchcase(part.lower(), pattern)
           for part in Path(name).parts for pattern in PRIVATE):
        raise SystemExit('Credential-like path blocked. Keep private files outside the checkout.')


def scan(mode, *args):
    if not shutil.which('gitleaks'):
        raise SystemExit('Install Gitleaks 8.30.1 or newer before committing. See SECURITY.md.')
    subprocess.run(['gitleaks', mode, '--redact=100', '--no-banner', '--ignore-gitleaks-allow',
                    '--max-archive-depth=2', *args], check=True)


def staged(root):
    # Read Git blobs, never unstaged worktree edits or local untracked secrets.
    for item in subprocess.check_output(['git','ls-files','--stage','-z']).split(b'\0'):
        if not item:
            continue
        meta, path = item.split(b'\t', 1)
        mode, oid, stage = meta.split()
        if mode not in (b'100644',b'100755') or stage != b'0':
            raise SystemExit('Only regular tracked files are allowed.')
        name = path.decode()
        check_path(name)
        target = root/name
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(subprocess.check_output(['git','cat-file','blob',oid]))
    scan('dir', str(root))


def release(root):
    site = files()
    archive = make_package(site)
    with zipfile.ZipFile(io.BytesIO(archive)) as bundle:
        if set(bundle.namelist()) != set(site):
            raise SystemExit('Unexpected release contents')
        for name in bundle.namelist():
            check_path(name)
            path = Path(name)
            if name != 'insights.php' and not (
                (len(path.parts)==1 and path.suffix in {'.html','.css','.js','.pdf'}) or
                (path.parts[0]=='assets' and path.suffix in {'.png','.webp','.woff2','.js','.txt'})):
                raise SystemExit('Unexpected public file type or location')
            if any(p.startswith('.') for p in path.parts):
                raise SystemExit('Hidden files are private')
        bundle.extractall(root)
    scan('dir', str(root))


if __name__ == '__main__':
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        if sys.argv[1:] == ['staged']:
            staged(root)
        elif sys.argv[1:] == ['ci']:
            if subprocess.check_output(['git','rev-parse','--is-shallow-repository']).strip()!=b'false':
                raise SystemExit('Full history required')
            scan('git','--log-opts=--all','.')
            staged(root/'index')
            release(root/'release')
        else:
            raise SystemExit('Choose staged or ci')
