"""Regression tests for the three GitHub Pages paths and their offline data."""
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'tools'))
import build_pages as pages
from browser_assets import site_files


class OrbitPages(unittest.TestCase):
    def test_scoped_bundle_from_this_checkout(self):
        # CI checks out only a single commit. Use that commit for both paths.
        sha = pages.git('rev-parse', 'HEAD').decode().strip()
        with TemporaryDirectory() as work:
            for channel in ('main', 'beta'):
                site = Path(work) / channel
                version = pages.extract_site(channel, sha, site)
                self.assertEqual(set(site_files()), {p.relative_to(site).as_posix()
                                                     for p in site.rglob('*') if p.is_file()})
                self.assertIn(f'orbitcanvas.{channel}.orbit.library', (site / 'files/library.js').read_text())
                self.assertIn(f'-pages-{sha}', (site / 'offline.js').read_text())
                self.assertIn(f'content="{sha}"', (site / 'index.html').read_text())
                self.assertIn(version, (site / 'index.html').read_text())

    def test_keep_deployed_channel_without_reading_its_new_tip(self):
        with TemporaryDirectory() as work:
            previous, out = Path(work) / 'published', Path(work) / 'new'
            (previous / 'beta').mkdir(parents=True)
            (previous / 'beta/index.html').write_bytes(b'last green')
            beta = {'sha': 'b' * 40, 'version': 'v1.2-beta'}
            (previous / 'versions.json').write_text(json.dumps({'beta': beta}))
            with patch.object(pages, 'git', side_effect=[b'a' * 40, b'c' * 40]), \
                    patch.object(pages, 'extract_site', return_value='v1.3') as extract:
                pages.build(out, previous, ['beta'])
                self.assertEqual([x.args[0] for x in extract.call_args_list], ['main', 'infinitezoom'])
            versions = json.loads((out / 'versions.json').read_text())
            self.assertEqual(versions['beta'], beta)
            self.assertEqual((out / 'beta/index.html').read_bytes(), b'last green')
            self.assertIn('v1.2-beta', (out / 'index.html').read_text())
            self.assertNotIn('{{', (out / 'index.html').read_text())
            self.assertTrue((out / '.nojekyll').is_file())
