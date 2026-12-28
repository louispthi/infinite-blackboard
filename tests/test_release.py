import os
import re
from unittest.mock import patch
import tempfile
import unittest
import zipfile
from pathlib import Path

from scripts.release import install


class ReleaseTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.base = Path(tmp.name)
        self.root = self.base / 'public_html'
        self.root.mkdir()
        (self.root / 'index.html').write_text('original')
        (self.root / '.well-known').mkdir()
        (self.root / '.well-known/token').write_text('keep')
        self.publish({'index.html': 'first', 'assets/old.png': 'old'})

    def publish(self, entries, confirm=lambda: None):
        with tempfile.TemporaryDirectory(dir=self.base) as work:
            stage = Path(work)
            with zipfile.ZipFile(stage / 'upload.zip', 'w') as archive:
                for key, content in entries.items():
                    archive.writestr(key, content)
            install(self.root, self.base, stage, confirm)

    def test_upgrade(self):
        (self.root / 'extra.txt').write_text('keep')
        self.publish({'index.html': 'new', 'assets/new.png': 'new'})
        self.assertFalse((self.root / 'assets/old.png').exists())
        self.assertEqual((self.root / '.well-known/token').read_text(), 'keep')
        self.assertEqual((self.root / 'extra.txt').read_text(), 'keep')
        self.assertEqual((self.root / 'assets/new.png').stat().st_mode & 0o777, 0o644)

    def test_failed_verification(self):
        def fail():
            self.assertEqual((self.root / 'index.html').read_text(), 'new')
            raise RuntimeError('simulated outage')
        before = (self.base / 'files.json').read_bytes()
        with self.assertRaisesRegex(RuntimeError, 'simulated outage'):
            self.publish({'index.html': 'new', 'new.js': 'test'}, fail)
        self.assertEqual((self.root / 'index.html').read_text(), 'first')
        self.assertEqual((self.root / 'assets/old.png').read_text(), 'old')
        self.assertFalse((self.root / 'new.js').exists())
        self.assertEqual((self.base / 'files.json').read_bytes(), before)

    def test_manual_edit(self):
        (self.root / 'assets/old.png').write_text('manual')
        with self.assertRaisesRegex(RuntimeError, 'modified file'):
            self.publish({'index.html': 'new'})
        self.assertEqual((self.root / 'index.html').read_text(), 'first')

    def test_site_boundary(self):
        for name in ['.htaccess', '.well-known/token', 'assets/../bad.js', '.git/config', 'scripts/release.py', 'assets/demo.php', 'config.php']:
            with self.assertRaises(ValueError):
                self.publish({'index.html': 'new', name: 'bad'})
        self.assertEqual((self.root / 'index.html').read_text(), 'first')

    def test_retire_php_before_reverting_validator(self):
        self.publish({'index.html': 'analytics', 'insights.php': 'endpoint'})
        self.publish({'index.html': 'static'})
        self.assertFalse((self.root / 'insights.php').exists())
        self.assertNotIn('insights.php', (self.base / 'files.json').read_text())

    def test_host_rules_and_permissions_survive_upgrades(self):
        path = self.root / '.htaccess'
        original = b'# hosting settings\r\nOptions -Indexes\r\n'
        path.write_bytes(original)
        path.chmod(0o640)
        site = {'index.html': 'new', 'board.js': 'one', 'assets/a.png': 'image', 'cv.pdf': 'cv'}
        self.publish(site)
        config = path.read_bytes()
        self.assertTrue(config.startswith(original))
        for value in (b'no-cache', b'max-age=3600"', b'max-age=2592000"'):
            self.assertIn(value, config)
        path.write_bytes(config + b'# added by host')
        self.publish(site)
        self.assertEqual(path.read_bytes(), config + b'# added by host')
        self.assertEqual(path.stat().st_mode & 0o777, 0o640)

    def test_cache_rollback(self):
        path = self.root / '.htaccess'
        for existing in (None, b'# host settings'):
            if existing is None:
                path.unlink()
            else:
                path.write_bytes(existing)
            def fail():
                self.assertIn(b'max-age=3600', path.read_bytes())
                raise RuntimeError('wrong live headers')
            with self.assertRaisesRegex(RuntimeError, 'wrong live headers'):
                self.publish({'index.html': 'new', 'app.js': 'one'}, fail)
            self.assertEqual(path.read_bytes() if path.exists() else None, existing)

    def test_unsafe_host_config_stops_release(self):
        path = self.root / '.htaccess'
        path.write_bytes(b'# BEGIN blackboard cache\n')
        with self.assertRaises(ValueError):
            self.publish({'index.html': 'new'})
        path.unlink()
        path.symlink_to(self.root / 'index.html')
        with self.assertRaises(ValueError):
            self.publish({'index.html': 'new'})
        self.assertEqual((self.root / 'index.html').read_text(), 'first')

    def test_exact_cache_scope(self):
        self.publish({'index.html': 'home', 'board.js': 'app', 'assets/mark.png': 'logo'})
        config = (self.root / '.htaccess').read_text()
        patterns = re.findall(r'<If "%\{REQUEST_URI\} =~ m#([^#]+)#">', config)
        for path in ('/', '/index.html', '/board.js', '/assets/mark.png'):
            self.assertEqual(sum(bool(re.search(p, path)) for p in patterns), 1, path)
        for path in ('/other/index.html', '/other/board.js', '/mark.png', '/boardXjs',
                     '/other/assets/mark.png', '/assets/mark.png/extra', '/insights.php'):
            self.assertFalse(any(re.search(p, path) for p in patterns), path)

    def test_host_rules_installed_last_and_restored_first(self):
        original = (self.root / '.htaccess').read_bytes()
        with patch('scripts.release.os.replace', wraps=os.replace) as replace:
            def reject():
                raise RuntimeError('server error')
            with self.assertRaisesRegex(RuntimeError, 'server error'):
                self.publish({'index.html': 'new', 'board.js': 'app'}, reject)
            targets = [call.args[1].name for call in replace.call_args_list]
        self.assertEqual(targets, ['board.js', 'index.html', '.htaccess', '.htaccess', 'index.html', 'old.png'])
        self.assertEqual((self.root / '.htaccess').read_bytes(), original)

    def test_separate_document_policies(self):
        self.publish({'index.html': 'board', 'observatory.html': 'owner', 'assets/a.woff2': 'font'})
        config = (self.root / '.htaccess').read_text()
        self.assertIn('ForceType font/woff2', config)
        self.assertIn('Strict-Transport-Security "max-age=300"', config)
        self.assertNotIn('includeSubDomains', config)
        board, owner = [rule for rule in config.split('</If>') if 'Content-Security-Policy' in rule]
        self.assertIn("img-src 'self' data:", board)
        self.assertNotIn('unsafe-inline', board)
        self.assertIn("frame-ancestors 'self'", board)
        self.assertIn("frame-ancestors 'none'", owner)
        self.assertIn("frame-src 'self'", owner)
