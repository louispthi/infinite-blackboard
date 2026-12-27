"""Isolated scanner controls. Never use a real credential."""
import os
from pathlib import Path
import secrets
import subprocess
import sys
import tempfile

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from scripts.security import check_path, staged

for path in ['.env.production','assets/blackboard-private.php','id_ed25519','nested/token.pem']:
    try:
        check_path(path)
    except SystemExit:
        continue
    raise AssertionError('Forbidden path accepted')

with tempfile.TemporaryDirectory() as temp:
    os.chdir(temp)
    subprocess.run(['git','init','-q'], check=True)
    sample = Path('example.js')
    sample.write_text('github_token = ghp_' + secrets.token_hex(18))
    subprocess.run(['git','add','example.js'], check=True)
    sample.write_text('clean working tree copy')
    try:
        staged(Path(temp)/'snapshot')
    except subprocess.CalledProcessError as e:
        if e.returncode != 1:
            raise
    else:
        raise AssertionError('Staged synthetic credential was missed')
    subprocess.run(['git','add','example.js'], check=True)
    staged(Path(temp)/'clean')
print('Scanner rejected the synthetic staged token and accepted the clean control.')
