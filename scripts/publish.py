"""GitHub runner side. Transfer only tracked website files and confirm over HTTPS."""
import concurrent.futures
import hashlib
import io
import re
import tempfile
from email.parser import BytesParser
from pathlib import Path
import shlex
import subprocess
import zipfile
from urllib.parse import quote


if __package__:
    from .release import cache_policy, security_headers
else:
    from release import cache_policy, security_headers


def versioned(name, data):
    return name + '?v=' + hashlib.sha256(data).hexdigest()[:16]


def version_assets(site):
    # Rewrite leaf dependencies first so a font change also changes the CSS URL.
    result = site.copy()
    urls = {name: versioned(name, data) for name, data in site.items()
            if cache_policy(name) and not name.endswith(('.html', '.js', '.css'))}
    # Match literal relative paths in quotes or CSS url(...), never arbitrary URLs.
    pattern = re.compile(r"""(?<=["'(])([A-Za-z0-9_./-]+)(?=["')])""")
    for suffixes in [('.js', '.css'), ('.html',)]:
        built = {}
        for name, data in site.items():
            if name.endswith(suffixes):
                result[name] = pattern.sub(lambda m: urls.get(m[0], m[0]), data.decode()).encode()
                built[name] = versioned(name, result[name])
        urls.update(built)
    return result


def files():
    names = Path(__file__).with_name('public-files.txt').read_text().splitlines()
    tracked = set(subprocess.check_output(['git','ls-files','-z']).decode().split('\0'))
    if not names or not set(names) <= tracked or any(Path(n).is_symlink() for n in names):
        raise ValueError('Release manifest must contain tracked regular files')
    return version_assets({name: Path(name).read_bytes() for name in names})


def make_package(site):
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, 'w', zipfile.ZIP_DEFLATED) as archive:
        for name, data in site.items():
            archive.writestr(name, data)
    return buffer.getvalue()


SITE = 'https://louispthibault.com/'


def verify(item):
    name, content = item
    url = SITE + quote(name)
    if name == 'insights.php':
        # PHP bytes are verified on the server. GET must execute and refuse.
        result = subprocess.check_output(['curl', '--silent', '--show-error', '--max-time', '10',
                                         '--write-out', '%{http_code}', url])
        if result != b'{"error":405}405':
            raise RuntimeError('The analytics endpoint did not return the expected method guard')
        return
    policy = cache_policy(name)
    if policy and name and not name.endswith('.html'):
        url = versioned(url, content)
    with tempfile.NamedTemporaryFile() as headers:
        retries = ['--retry', '2', '--retry-max-time', '20'] if name else []
        live = subprocess.check_output([
            'curl', '--fail', '--silent', '--show-error', *retries, '--max-time', '10',
            '--dump-header', headers.name, url,
        ])
        if live != content:
            raise RuntimeError('Live file mismatch: ' + url)
        if policy:
            headers.seek(0)
            verify_headers(url, policy, headers.read(), name)


def verify_headers(url, policy, raw, name):
    # A CONNECT proxy or a retry can precede the final response.
    response = raw.replace(b'\r\n', b'\n').strip().split(b'\n\n')[-1]
    headers = BytesParser().parsebytes(response.partition(b'\n')[2])
    actual = sorted(d.strip().lower() for h in headers.get_all('Cache-Control', []) for d in h.split(','))
    if actual != sorted(policy.split(', ')):
        raise RuntimeError('Cache-Control mismatch: ' + url + ' expected ' + policy + ' got ' + str(actual))
    for key, value in security_headers(name).items():
        if headers.get_all(key, []) != [value]:
            raise RuntimeError(f'{key} mismatch: {url}')
    if name.endswith('.woff2') and headers.get_content_type() != 'font/woff2':
        raise RuntimeError('Font MIME mismatch: ' + url)
    if name.endswith(('.js', '.css')):
        allowed = ('text/css',) if name.endswith('.css') else ('application/javascript', 'text/javascript')
        if headers.get_content_type() not in allowed:
            raise RuntimeError('Asset MIME mismatch: ' + url)


def publish(ssh):
    site = files()
    package = make_package(site)
    server = Path(__file__).with_name('release.py').read_text()
    command = shlex.join(['/opt/alt/python312/bin/python3', '-I', '-c', server, str(len(package)), hashlib.sha256(package).hexdigest()])
    with subprocess.Popen(ssh + [command], stdin=subprocess.PIPE, stdout=subprocess.PIPE) as remote:
        remote.stdin.write(package)
        remote.stdin.flush()
        if remote.stdout.readline() != b'READY\n':
            raise RuntimeError('Server staging failed')
        # Closing stdin without confirmation asks the host to restore its backup.
        # Detect a rejected .htaccess before starting retries or waiting on other files.
        verify(('', site['index.html']))
        with concurrent.futures.ThreadPoolExecutor(6) as pool:
            list(pool.map(verify, site.items()))
        output, _ = remote.communicate(b'CONFIRM\n')
        if remote.returncode or b'Published and verified' not in output:
            raise RuntimeError('Server did not confirm publication')
        print('Verified', len(site), 'files and the homepage')


if __name__ == '__main__':
    import sys
    publish(sys.argv[1:])
