"""Every feature included in the live editor must also work in offline builds."""
from pathlib import Path
import re
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from browser_assets import browser_assets
from portable import build


class BrowserAssets(unittest.TestCase):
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
