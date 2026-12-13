"""Client configuration and the offline setup check."""
import importlib.util
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

if sys.version_info < (3, 11):
    raise unittest.SkipTest('MCP setup requires Python 3.11')

import tomllib

SCRIPT = Path(__file__).resolve().parents[1] / 'orbit_mcp_server.py'


class ClientConfigs(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name, 'Decks 🚀 with spaces')
        self.root.mkdir()

    def cli(self, *args, status=0):
        proc = subprocess.run([sys.executable, str(SCRIPT), '--workspace', self.root.name, *args],
                              cwd=self.root.parent, capture_output=True, timeout=15, encoding='utf-8')
        self.assertEqual(proc.returncode, status, proc.stderr)
        return proc.stdout

    def test_formats(self):
        base = json.loads(self.cli('--print-config'))['mcpServers']['orbit']
        self.assertEqual(base['args'], [str(SCRIPT), '--workspace', str(self.root.resolve())])
        self.assertTrue(Path(base['command']).is_absolute())
        for client in ('vscode', 'codex', 'standard'):
            raw = self.cli('--print-config', '--client', client, '--allow-write', '--allow-render')
            if client == 'codex':
                entry = tomllib.loads(raw)['mcp_servers']['orbit']
            elif client == 'vscode':
                entry = json.loads(raw)['servers']['orbit']
                self.assertEqual(entry['type'], 'stdio')
            else:
                entry = json.loads(raw)['mcpServers']['orbit']
            self.assertEqual(entry['command'], base['command'])
            self.assertEqual(entry['args'], base['args'] + ['--allow-write', '--allow-render'])
        self.assertFalse(list(self.root.iterdir()))

    def test_invalid_combinations(self):
        self.cli('--client', 'vscode', status=2)
        self.cli('--print-config', '--transport', 'streamable-http', status=2)
        self.cli('--check', '--print-config', status=2)

    @unittest.skipUnless(importlib.util.find_spec('mcp'), 'Optional MCP SDK required')
    def test_check_does_not_change_or_show_deck_contents(self):
        path = self.root / 'private.orbit.json'
        path.write_text('private')
        raw = self.cli('--check', '--allow-write')
        result = json.loads(raw)
        self.assertTrue(result['ready'])
        self.assertEqual(result['eligible_files'], 1)
        self.assertNotIn('private', raw)
        self.assertNotIn(self.root.name, raw)
        self.assertEqual(list(self.root.iterdir()), [path])
        self.assertEqual(path.read_text(), 'private')
