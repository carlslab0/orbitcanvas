"""Check the files served during development and included in offline builds."""
from html import unescape
from http.client import HTTPConnection
from pathlib import Path
import posixpath
import re
import sys
from tempfile import TemporaryDirectory
from threading import Thread
import unittest
from unittest.mock import patch
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
import serve
from tools.browser_assets import WEB, browser_assets
from tools.portable import build


class BrowserAssets(unittest.TestCase):
    def test_site_contains_only_browser_files_and_licenses(self):
        from tools.build_site import pack
        expected = {*browser_assets(), 'offline.js', 'LICENSE',
                    'assets/EXPORT-LICENSES.txt', 'assets/media-LICENSE.txt'}
        with TemporaryDirectory() as work:
            output = Path(work) / 'site.zip'
            pack(output)
            with ZipFile(output) as archive:
                self.assertCountEqual(archive.namelist(), expected)
                for name in expected:
                    self.assertEqual(archive.read(name), ((ROOT if name == "LICENSE" else WEB) / name).read_bytes(), name)

    def test_local_preview_serves_only_listed_files(self):
        with TemporaryDirectory() as work, patch.object(serve, "WEB", Path(work).resolve()) as web:
            (web / "index.html").write_bytes(b"editor")
            (web / "assets").mkdir()
            (web / "assets/private.txt").write_bytes(b"private")
            with serve.OrbitServer(("127.0.0.1", 0), serve.OrbitHandler) as server, \
                    patch.object(serve.OrbitHandler, "log_message") as log:
                thread = Thread(target=server.serve_forever, daemon=True)
                thread.start()
                client = HTTPConnection(*server.server_address, timeout=5)
                try:
                    client.request("GET", "/?demo=water-cycle")
                    response = client.getresponse()
                    self.assertEqual(response.status, 200)
                    self.assertEqual(response.read(), b"editor")
                    self.assertEqual(response.getheader('Referrer-Policy'), 'no-referrer')
                    self.assertNotIn("water-cycle", str(log.call_args_list))
                    for method, path, status in (
                        ("HEAD", "/index.html", 200), ("GET", "/assets/", 404),
                        ("GET", "/assets/private.txt", 404), ("HEAD", "/assets/private.txt", 404),
                        ("GET", "/assets/../index.html", 404), ("POST", "/index.html", 501),
                    ):
                        with self.subTest(method=method, path=path):
                            client.request(method, path)
                            response = client.getresponse()
                            self.assertEqual(response.status, status)
                            response.read()
                finally:
                    client.close()
                    server.shutdown()
                    thread.join()

    def test_imports_and_styles_are_cached(self):
        assets = set(browser_assets())
        sources = {p.relative_to(WEB).as_posix() for p in WEB.rglob('*')
                   if p.suffix in {'.js', '.css', '.html'}}
        self.assertSetEqual(assets | {'offline.js'}, sources)
        for path in assets:
            self.assertTrue((WEB / path).is_file(), path)
            if path.startswith('assets/') or not path.endswith(('.html', '.js')):
                continue
            source = (WEB / path).read_text(encoding='utf-8')
            for ref in re.findall(r"""(?:from\s+|import\(\s*|(?:href|src)=)['"](\.\.?/[\w./-]+\.(?:js|css))['"]""", source):
                self.assertIn(posixpath.normpath(posixpath.join(posixpath.dirname(path), ref)), assets, f'{path} needs {ref}')

    def test_portable_editor_includes_every_module(self):
        html = build()
        for path in browser_assets():
            if path.startswith('assets/'):
                continue
            if path.endswith('.js'):
                self.assertIn('"orbit/' + path[:-3] + '":', html, path)
            if path.endswith('.css'):
                self.assertIn('id="portable-' + Path(path).stem + '"', html, path)
        self.assertNotIn('<link rel="stylesheet" href="./', html)
        self.assertNotIn('src="./app.js"', html)

    def test_portable_help_reuses_editor_assets(self):
        html = build()
        template = html.split('<template id="portable-help">', 1)[1].split('</template>', 1)[0]
        self.assertNotIn('<', template)
        guide = unescape(template)
        self.assertEqual(guide.count('<!--portable-head-->'), 1)
        self.assertNotIn('data:text/javascript', guide)
        self.assertNotIn('<style>', guide)
        self.assertIn("from 'orbit/i18n/index'", guide)
        self.assertIn('id="help-de"', guide)
        self.assertIn('onclick="window.close();return false"', guide)
