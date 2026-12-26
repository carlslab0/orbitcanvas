"""Every feature included in the live editor must also work in offline builds."""
from pathlib import Path
import re
import sys
from tempfile import TemporaryDirectory
import unittest
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from browser_assets import browser_assets
from portable import build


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
                    self.assertEqual(archive.read(name), (ROOT / name).read_bytes(), name)

    def test_preview_includes_only_browser_assets_and_server(self):
        from tools.build_preview import files
        bundle = files()
        self.assertTrue(set(browser_assets()).issubset(bundle))
        self.assertEqual({name for name in bundle if name.endswith('.py')},
                         {'serve.py', 'collab.py', 'live.py', 'browser_assets.py'})
        self.assertIn('offline.js', bundle)
        self.assertEqual(len(bundle), len(set(bundle)))
        self.assertFalse(any(name.endswith(('.db', '.sqlite', '.json', '.log')) or
                             name.startswith(('tests/', 'examples/', '.git/')) for name in bundle))

    def test_imports_and_styles_are_cached(self):
        assets = set(browser_assets())
        for path in assets:
            self.assertTrue((ROOT / path).is_file(), path)
            if '/' in path or not path.endswith(('.html', '.js')):
                continue
            source = (ROOT / path).read_text(encoding='utf-8')
            for ref in re.findall(r"""(?:from\s+|import\(\s*|(?:href|src)=)['"]\./([\w.-]+\.(?:js|css))['"]""", source):
                self.assertIn(ref, assets, f'{path} needs {ref}')

    def test_portable_editor_includes_every_module(self):
        html = build()
        for path in browser_assets():
            if '/' in path:
                continue
            if path.endswith('.js'):
                self.assertIn('"orbit/' + path[:-3] + '":', html, path)
            if path.endswith('.css'):
                self.assertIn('id="portable-' + path[:-4] + '"', html, path)
        self.assertNotIn('<link rel="stylesheet" href="./', html)
        self.assertNotIn('src="./app.js"', html)
