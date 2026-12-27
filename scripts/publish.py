"""GitHub runner side. Transfer only tracked website files and confirm over HTTPS."""
import concurrent.futures
import hashlib
import io
import os
from pathlib import Path
import shlex
import subprocess
import zipfile
from urllib.parse import quote


def files():
    names = Path(__file__).with_name('public-files.txt').read_text().splitlines()
    tracked = set(subprocess.check_output(['git','ls-files','-z']).decode().split('\0'))
    if not names or not set(names) <= tracked or any(Path(n).is_symlink() for n in names):
        raise ValueError('Release manifest must contain tracked regular files')
    return {name: Path(name).read_bytes() for name in names}


def make_package(site):
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, 'w', zipfile.ZIP_DEFLATED) as archive:
        for name, data in site.items():
            archive.writestr(name, data)
    return buffer.getvalue()


def verify(item):
    name, content = item
    url = 'https://louispthibault.com/' + quote(name)
    if name == 'insights.php':
        # PHP bytes are verified on the server. GET must execute and refuse.
        result = subprocess.check_output(['curl', '--silent', '--show-error', '--max-time', '10',
                                         '--write-out', '%{http_code}', url])
        if result != b'{"error":405}405':
            raise RuntimeError('The analytics endpoint did not return the expected method guard')
        return
    live = subprocess.check_output(['curl', '--fail', '--silent', '--show-error',
                                    '--retry', '2', '--max-time', '10', '--retry-max-time', '20',
                                    url + '?deploy=' + os.environ['GITHUB_RUN_ID'] + '-' + os.environ['GITHUB_RUN_ATTEMPT']])
    if live != content:
        raise RuntimeError('Live file mismatch: ' + url)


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
        with concurrent.futures.ThreadPoolExecutor(6) as pool:
            list(pool.map(verify, [*site.items(), ('', site['index.html'])]))
        output, _ = remote.communicate(b'CONFIRM\n')
        if remote.returncode or b'Published and verified' not in output:
            raise RuntimeError('Server did not confirm publication')
        print('Verified', len(site), 'files and the homepage')


if __name__ == '__main__':
    import sys
    publish(sys.argv[1:])
