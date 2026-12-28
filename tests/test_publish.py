import hashlib
import unittest
from unittest.mock import patch

from scripts.release import security_headers
from scripts.publish import files, verify, verify_headers, version_assets, versioned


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

    @patch('scripts.publish.subprocess.check_output', return_value=b'cached')
    def test_stale_content_fails(self, curl):
        with self.assertRaisesRegex(RuntimeError, 'Live file mismatch'):
            verify(('assets/example file.png', b'new'))
        self.assertEqual(curl.call_args.args[0][-1],
                         versioned('https://louispthibault.com/assets/example%20file.png', b'new'))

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

    def test_packaged_urls_match_shipped_bytes(self):
        site = files()
        for name, data in site.items():
            if not name.endswith(('.css', '.js', '.pdf', '.png', '.webp', '.woff2')):
                continue
            expected = name + '?v=' + hashlib.sha256(data).hexdigest()[:16]
            self.assertTrue(any(expected.encode() in body for path, body in site.items()
                                if path.endswith(('.html', '.js', '.css'))), name)
        self.assertIn(b'Louis-Philippe-Thibault-FR.pdf?v=', site['content.js'])
        self.assertIn(b'assets/dust.png?v=', site['board.js'])
        self.assertIn(b'observatory.js?v=', site['observatory.html'])
        self.assertIn(b'assets/hand.woff2?v=', site['observatory.css'])

    def test_transitive_version_and_stability(self):
        src = {'index.html': b'<link href="a.css"><script src="b.js"></script>',
               'a.css': b'url(assets/a.png)', 'assets/a.png': b'old', 'b.js': b'unchanged'}
        first = version_assets(src)
        self.assertEqual(first, version_assets(src))
        second = version_assets({**src, 'assets/a.png': b'new'})
        self.assertNotEqual(first['a.css'], second['a.css'])
        self.assertNotEqual(first['index.html'], second['index.html'])
        self.assertEqual(first['index.html'].split(b'<script')[1], second['index.html'].split(b'<script')[1])

    @staticmethod
    def headers(name):
        return ''.join(f'{k}: {v}\r\n' for k, v in security_headers(name).items()).encode()

    def test_security_header_guard(self):
        for name in ('', 'index.html', 'observatory.html', 'assets/hand.woff2'):
            raw = b'HTTP/2 200\r\nCache-Control: no-cache\r\n' + self.headers(name)
            if name.endswith('.woff2'):
                with self.assertRaisesRegex(RuntimeError, 'Font MIME'):
                    verify_headers(name, 'no-cache', raw, name)
                raw += b'Content-Type: font/woff2\r\n'
            verify_headers(name, 'no-cache', raw, name)
            for key in security_headers(name):
                with self.assertRaisesRegex(RuntimeError, 'mismatch'):
                    verify_headers(name, 'no-cache', raw.replace(key.encode(), b'Missing'), name)

    def test_cache_header_guard(self):
        policy = 'public, max-age=3600'
        verify_headers('script', policy, b'HTTP/1.1 200 OK\r\n\r\nHTTP/2 200\r\ncache-control: max-age=3600, public\r\nContent-Type: application/javascript\r\n' + self.headers('app.js'), 'app.js')
        for header in ('', 'Cache-Control: public, max-age=604800', 'Cache-Control: public, max-age=3600\nCache-Control: private'):
            with self.assertRaisesRegex(RuntimeError, 'Cache-Control mismatch'):
                verify_headers('script', policy, ('HTTP/2 200\n' + header).encode(), 'app.js')

    @patch('scripts.publish.subprocess.check_output', return_value=b'error')
    def test_homepage_probe_has_no_retries(self, curl):
        with self.assertRaisesRegex(RuntimeError, 'Live file mismatch'):
            verify(('', b'home'))
        self.assertNotIn('--retry', curl.call_args.args[0])
