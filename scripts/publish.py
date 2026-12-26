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
    paths = subprocess.check_output([
        'git', 'ls-files', '-z', ':(top,glob)*.html', ':(top,glob)*.css',
        ':(top,glob)*.js', ':(top,glob)*.pdf', 'assets/',
    ]).decode().split('\0')
    return {name: Path(name).read_bytes() for name in paths if name}


def verify(item):
    name, content = item
    url = 'https://louispthibault.com/' + quote(name)
    live = subprocess.check_output(['curl', '--fail', '--silent', '--show-error',
                                    '--retry', '2', '--max-time', '10', '--retry-max-time', '20',
                                    url + '?deploy=' + os.environ['GITHUB_RUN_ID'] + '-' + os.environ['GITHUB_RUN_ATTEMPT']])
    if live != content:
        raise RuntimeError('Live file mismatch: ' + url)


def publish(ssh):
    site = files()
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, 'w', zipfile.ZIP_DEFLATED) as archive:
        for name, data in site.items():
            archive.writestr(name, data)
    package = buffer.getvalue()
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
