import unittest
from unittest.mock import patch

from scripts.publish import files, verify


class WebsiteTests(unittest.TestCase):
    def test_release_contents(self):
        public = files()
        self.assertIn('index.html', public)
        self.assertIn('assets/mark.png', public)
        self.assertIn('board.js', public)
        self.assertIn('style.css', public)
        self.assertEqual([name for name in public if name.endswith('.php')], ['insights.php'])
        self.assertFalse(any(name.startswith('analytics/') for name in public))
        self.assertNotIn('README.md', public)
        self.assertFalse(any(path.startswith(('.', 'tests/', 'scripts/')) for path in public))

    @patch.dict('os.environ', GITHUB_RUN_ID='123', GITHUB_RUN_ATTEMPT='2')
    @patch('scripts.publish.subprocess.check_output', return_value=b'cached')
    def test_stale_content_fails(self, curl):
        with self.assertRaisesRegex(RuntimeError, 'Live file mismatch'):
            verify(('assets/example file.png', b'new'))
        self.assertEqual(curl.call_args.args[0][-1],
                         'https://louispthibault.com/assets/example%20file.png?deploy=123-2')

    @patch('scripts.publish.subprocess.check_output', return_value=b'{"error":405}405')
    def test_php_requires_method_guard(self, curl):
        verify(('insights.php', b'<?php'))
        curl.return_value = b'<?php'
        with self.assertRaisesRegex(RuntimeError, 'method guard'):
            verify(('insights.php', b'<?php'))

    def test_manifest_covers_site_sources(self):
        import subprocess
        expected = subprocess.check_output([
            'git','ls-files','-z',':(top,glob)*.html',':(top,glob)*.css',
            ':(top,glob)*.js',':(top,glob)*.pdf','assets/','insights.php',
        ]).decode().strip('\0').split('\0')
        self.assertEqual(set(files()), set(expected))
