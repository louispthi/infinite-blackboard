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
        for name in ['.well-known/token', 'assets/../bad.js', '.git/config', 'scripts/release.py', 'assets/demo.php', 'config.php']:
            with self.assertRaises(ValueError):
                self.publish({'index.html': 'new', name: 'bad'})
        self.assertEqual((self.root / 'index.html').read_text(), 'first')

    def test_retire_php_before_reverting_validator(self):
        self.publish({'index.html': 'analytics', 'insights.php': 'endpoint'})
        self.publish({'index.html': 'static'})
        self.assertFalse((self.root / 'insights.php').exists())
        self.assertNotIn('insights.php', (self.base / 'files.json').read_text())
