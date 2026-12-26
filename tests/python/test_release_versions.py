"""Keep editor and offline versions in sync with stable release notes."""
from pathlib import Path
import re
import unittest


ROOT = Path(__file__).resolve().parents[2]


def read(path):
    return (ROOT / path).read_text(encoding="utf-8")


class ReleaseVersions(unittest.TestCase):
    def test_editor_and_offline_cache(self):
        editor = re.search(r'class="build-version">v([^<]+)<', read("web/index.html"))[1]
        self.assertRegex(editor, r"^\d+\.\d+\.\d+(?:-[\w.-]+)?$")
        self.assertIn(f"const version = prefix + '{editor}';", read("web/offline.js"))
        if "-" not in editor:
            self.assertIn(f"**Orbit {editor} ", read("README.md"))
            self.assertTrue(read("docs/releases.md").startswith(f"# Orbit {editor} "))
