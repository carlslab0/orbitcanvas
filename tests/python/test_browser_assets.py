"""Every feature included in the live editor must also work in offline builds."""
from html import unescape
from pathlib import Path
import posixpath
import re
import sys
from tempfile import TemporaryDirectory
import unittest
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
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

    def test_preview_includes_only_browser_assets_and_server(self):
        from tools.build_preview import files
        bundle = files()
        self.assertTrue({f"web/{asset}" for asset in browser_assets()}.issubset(bundle))
        self.assertEqual({name for name in bundle if name.endswith('.py')},
                         {'serve.py', 'server/__init__.py', 'server/collab.py', 'server/live.py', 'tools/browser_assets.py'})
        self.assertIn('web/offline.js', bundle)
        self.assertEqual(len(bundle), len(set(bundle)))
        self.assertFalse(any(name.endswith(('.db', '.sqlite', '.json', '.log')) or
                             name.startswith(('tests/', 'examples/', '.git/')) for name in bundle))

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
