"""Prevent the editor, updates and companion downloads drifting across releases."""
import ast
import base64
from io import BytesIO
import json
from pathlib import Path
import re
import unittest
from zipfile import ZipFile


ROOT = Path(__file__).resolve().parents[1]


def read(path):
    return (ROOT / path).read_text(encoding="utf-8")


def assignment(path, name):
    for line in ast.parse(read(path)).body:
        if isinstance(line, ast.Assign) and getattr(line.targets[0], "id", None) == name:
            return ast.literal_eval(line.value)
    raise AssertionError(f"Missing {name} in {path}")


class ReleaseVersions(unittest.TestCase):
    def test_editor_and_offline_cache(self):
        editor = re.search(r'class="build-version">v([^<]+)<', read("index.html"))[1]
        self.assertRegex(editor, r"^\d+\.\d+\.\d+(?:-[\w.-]+)?$")
        self.assertIn(f"const version = prefix + '{editor}';", read("offline.js"))
        # Preview builds can advance independently of the stable MCP package.
        if "-" not in editor:
            self.assertIn(f"**Orbit {editor} ", read("README.md"))
            self.assertTrue(read("RELEASE.md").startswith(f"# Orbit {editor} "))
            self.assertEqual(editor, assignment("orbit_mcp/server.py", "VERSION"))

    def test_companion_versions_and_install_examples(self):
        server = assignment("orbit_mcp/server.py", "VERSION")
        self.assertIn(f"hostInfo:{{name:'Orbit',version:'{server}'", read("workspace.js"))
        self.assertIn(f"appInfo:{{name:'Orbit story map',version:'{server}'", read("orbit_mcp/story_map.html"))
        installer = "assets/orbit-connect.py"
        self.assertEqual(assignment(installer, "VERSION"), server)
        with ZipFile(BytesIO(base64.b64decode(assignment(installer, "PAYLOAD")))) as bundle:
            self.assertEqual(json.loads(bundle.read("manifest.json"))["version"], server)
            self.assertEqual(bundle.read("orbit_mcp/server.py"), (ROOT / "orbit_mcp/server.py").read_bytes())
        for path in ("workspace.js", "MCP.md", "tests/wheel_install.py"):
            examples = re.findall(r"orbitcanvas_mcp-([\d.]+)-py3-none-any\.whl", read(path))
            self.assertEqual(set(examples), {server}, path)
