"""The installed renderer should use the same editor as a source checkout."""
from pathlib import Path
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from browser_assets import browser_assets
from portable import build
from tools.build_mcp import stage


class WheelAssets(unittest.TestCase):
    def test_staged_editor_matches_source(self):
        with tempfile.TemporaryDirectory() as work:
            folder = Path(work)
            stage(folder)
            package = folder / 'orbit_mcp'
            for name in (*browser_assets(), 'offline.js', 'browser_assets.py'):
                target = package / name.removeprefix('orbit_mcp/')
                self.assertEqual(target.read_bytes(), (ROOT / name).read_bytes(), name)
            self.assertEqual((folder / 'check.html').read_text(encoding='utf-8'), build())
