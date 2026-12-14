"""Verify Claude Desktop's generated metadata and isolated, read-only launch."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

if sys.version_info < (3, 11):
    raise unittest.SkipTest("Orbit MCP requires Python 3.11")

import tomllib
from tools.desktop_mcpb import files


ROOT = Path(__file__).resolve().parents[1]


class DesktopExtension(unittest.TestCase):
    def test_manifest(self):
        entries = files("1.2.3")
        manifest = json.loads(entries["manifest.json"])
        project = tomllib.loads(entries["pyproject.toml"].decode())["project"]
        self.assertEqual(manifest["manifest_version"], "0.4")
        self.assertEqual(manifest["version"], "1.2.3")
        self.assertEqual(project["version"], manifest["version"])
        self.assertEqual(project["requires-python"], ">=3.11")
        self.assertTrue(any(dep.startswith("mcp>=") for dep in project["dependencies"]))
        server = manifest["server"]
        self.assertEqual(server["type"], "uv")
        self.assertIn(server["entry_point"], entries)
        self.assertEqual(server["mcp_config"], {
            "command": "uv",
            "args": ["run", "--directory", "${__dirname}", server["entry_point"]],
        })

    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.home = Path(temp.name) / "User home"
        self.home.mkdir()
        self.decks = self.home / "Orbit Decks"
        extension = Path(temp.name) / "Orbit Desktop"
        package = extension / "orbit_mcp"
        package.mkdir(parents=True)
        self.entry = extension / "desktop.py"
        self.entry.write_bytes(files("1.2.3")["desktop.py"])
        shutil.copy(ROOT / "collab.py", extension)
        for module in ("__init__.py", "storage.py"):
            shutil.copy(ROOT / "orbit_mcp" / module, package)
        # Inspect the real Workspace before it enters the MCP event loop.
        (package / "server.py").write_text("""
class Probe:
    def run(self, transport):
        assert transport == "stdio"

def make_server(store):
    assert not store.writable and not store.render
    print(store.root.name)
    return Probe()
""", encoding="utf-8")

    def launch(self):
        return subprocess.run(
            [sys.executable, "-I", str(self.entry), "--allow-write", "--workspace", "."],
            cwd=self.home, env=dict(os.environ, HOME=str(self.home), USERPROFILE=str(self.home)),
            capture_output=True, timeout=10, encoding="utf-8",
        )

    def test_read_only_default_without_client_setup(self):
        proc = self.launch()
        self.assertEqual(proc.returncode, 0, proc.stderr)
        self.assertEqual(proc.stdout.strip(), self.decks.name)
        if os.name == "posix":
            self.assertEqual(self.decks.stat().st_mode & 0o077, 0)
        existing = self.decks / "Example.orbit.json"
        existing.write_bytes(b"untouched")
        self.assertEqual(self.launch().returncode, 0)
        self.assertEqual(existing.read_bytes(), b"untouched")

    def test_refuse_redirected_workspace(self):
        other = self.home / "Other"
        other.mkdir()
        try:
            self.decks.symlink_to(other, target_is_directory=True)
        except OSError:
            self.skipTest("Directory symlinks are unavailable")
        proc = self.launch()
        self.assertNotEqual(proc.returncode, 0)
        self.assertIn("Orbit Decks", proc.stderr)
        self.assertFalse(list(other.iterdir()))
