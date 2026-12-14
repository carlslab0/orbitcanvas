"""Client registration stays inside isolated home folders and mock CLI sessions."""
import json
import os
from pathlib import Path
import stat
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

if sys.version_info < (3, 11):
    raise unittest.SkipTest('MCP setup requires Python 3.11')

import tomllib

from orbit_mcp.connect import connect


class ClientSetup(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        home = self.home = Path(folder.name)
        env = patch.dict(os.environ, {k: str(home) for k in (
            'HOME', 'USERPROFILE', 'CODEX_HOME', 'CLAUDE_CONFIG_DIR', 'APPDATA', 'XDG_CONFIG_HOME')})
        env.start()
        self.addCleanup(env.stop)
        self.command = [sys.executable, '-P', '-m', 'orbit_mcp', '--workspace', str(home / 'Decks 🚀')]
        self.entry = dict(command=sys.executable, args=self.command[1:])
        self.code = home / '.claude.json'
        root = home / 'Library' / 'Application Support' if sys.platform == 'darwin' else home
        self.desktop = root / 'Claude' / 'claude_desktop_config.json'
        self.desktop.parent.mkdir(parents=True)
        for target in ('shutil.which', 'subprocess.run'):
            mock = patch('orbit_mcp.connect.' + target)
            setattr(self, target.split('.')[-1], mock.start())
            self.addCleanup(mock.stop)
        self.which.side_effect = lambda name: str(home / name)

    def cli(self, result, rc=0):
        self.run.return_value = subprocess.CompletedProcess([], rc, json.dumps(result).encode(), b'secret')

    def test_codex(self):
        self.cli([])
        self.assertIn('Restart', connect('codex', self.command))
        executable = str(self.home / 'codex')
        self.assertEqual(self.run.call_args_list[0].args[0], [executable, 'mcp', 'list', '--json'])
        self.assertEqual(self.run.call_args_list[1].args[0],
                         [executable, 'mcp', 'add', 'orbit', '--', *self.command])
        self.cli([dict(name='orbit', transport=dict(type='stdio', **self.entry))])
        self.run.reset_mock()
        self.assertIn('already', connect('codex', self.command))
        self.assertEqual(self.run.call_count, 1)
        self.cli([dict(name='orbit', transport=dict(type='streamable_http', url='private'))])
        self.run.reset_mock()
        with self.assertRaisesRegex(ValueError, 'different'):
            connect('codex', self.command)
        self.assertEqual(self.run.call_count, 1)
        connect('codex', self.command, replace=True)
        self.assertEqual(self.run.call_args.args[0][1:3], ['mcp', 'add'])

    def test_cli_errors_do_not_leak_settings(self):
        for result, rc in [({'secret': 'secret'}, 0), (['secret'], 0), ([], 1)]:
            self.cli(result, rc)
            with self.assertRaises(ValueError) as error:
                connect('codex', self.command)
            self.assertNotIn('secret', str(error.exception))
        self.which.side_effect = None
        self.which.return_value = None
        with self.assertRaisesRegex(ValueError, 'PATH'):
            connect('claude-code', self.command)
        self.assertFalse((self.home / 'config.toml').exists())

    def test_codex_mac_bundled_cli_precedes_toml_fallback(self):
        self.which.side_effect = None
        self.which.return_value = None
        self.cli([])
        with patch.object(sys, 'platform', 'darwin'), patch.object(Path, 'is_file', return_value=True), \
                patch('os.access', return_value=True):
            connect('codex', self.command)
        executable = self.run.call_args.args[0][0]
        self.assertTrue(executable.endswith(str(Path('Codex.app/Contents/Resources/codex'))))
        self.assertFalse((self.home / 'config.toml').exists())

    def test_codex_missing_cli_preserves_comments_and_existing_settings(self):
        path = self.home / 'config.toml'
        original = b'# unchanged\r\n[mcp_servers.other]\r\ncommand = "other" # secret'
        path.write_bytes(original)
        self.command.append('quotes " and \\ and \x7f')
        with patch('orbit_mcp.connect._codex_cli', return_value=None):
            message = connect('codex', self.command)
            self.assertNotIn('secret', message)
            configured = path.read_bytes()
            self.assertTrue(configured.startswith(original + b'\r\n[mcp_servers.orbit]\r\n'))
            servers = tomllib.loads(configured.decode())['mcp_servers']
            self.assertEqual(servers['other'], {'command': 'other'})
            self.assertEqual(servers['orbit'], dict(command=self.command[0], args=self.command[1:]))
            self.assertIn('already', connect('codex', self.command))
            for replace in [False, True]:
                with self.assertRaisesRegex(ValueError, 'Codex CLI'):
                    connect('codex', self.command + ['--allow-write'], replace=replace)
                self.assertEqual(path.read_bytes(), configured)
        backup, = path.parent.glob('config.toml*.bak')
        self.assertEqual(backup.read_bytes(), original)
        if os.name == 'posix':
            self.assertEqual(stat.S_IMODE(backup.stat().st_mode), 0o600)
        self.run.assert_not_called()

    def test_codex_missing_cli_default_config_home(self):
        path = self.home / '.codex' / 'config.toml'
        with patch.dict(os.environ, {'CODEX_HOME': ''}), patch('orbit_mcp.connect._codex_cli', return_value=None):
            connect('codex', self.command)
        self.assertEqual(tomllib.loads(path.read_text(encoding='utf-8'))['mcp_servers']['orbit'], self.entry)
        self.assertEqual(list(path.parent.iterdir()), [path])

    def test_codex_missing_cli_never_rewrites_invalid_or_unextendable_toml(self):
        path = self.home / 'config.toml'
        for raw in [b'\xff', b'[secret', b'mcp_servers = 12', b'mcp_servers = {other = {command="secret"}}',
                    b'[mcp_servers.orbit]\nenabled=false\nurl="secret"']:
            path.write_bytes(raw)
            with patch('orbit_mcp.connect._codex_cli', return_value=None):
                with self.assertRaises(ValueError) as error:
                    connect('codex', self.command, replace=True)
            self.assertNotIn('secret', str(error.exception))
            self.assertEqual(path.read_bytes(), raw)
            self.assertFalse(list(path.parent.glob('config.toml.*')))
        self.run.assert_not_called()

    def test_claude_code(self):
        self.cli(None)
        connect('claude-code', self.command)
        self.assertEqual(self.run.call_args.args[0], [str(self.home / 'claude'), 'mcp', 'add',
                         '--scope', 'user', '--transport', 'stdio', 'orbit', '--', *self.command])
        self.code.write_text(json.dumps({'mcpServers': {'orbit': dict(type='stdio', **self.entry)}}))
        self.run.reset_mock()
        self.assertIn('already', connect('claude-code', self.command))
        self.run.assert_not_called()

    def test_first_desktop_setup_and_repeat(self):
        connect('claude-desktop', self.command)
        config = json.loads(self.desktop.read_bytes())
        self.assertEqual(config, dict(mcpServers=dict(orbit=self.entry)))
        self.assertIn('already', connect('claude-desktop', self.command))
        self.assertEqual(list(self.desktop.parent.iterdir()), [self.desktop])
        self.run.assert_not_called()

    def test_private_backups_and_preserving_other_servers(self):
        original = b'{"a":"secret","mcpServers":{"orbit":{"url":"secret"},"keep":{"env":{"KEY":"secret"}}}}'
        for client, path in [('claude-desktop', self.desktop), ('claude-code', self.code)]:
            path.write_bytes(original)
            with self.assertRaisesRegex(ValueError, 'different'):
                connect(client, self.command)
            self.assertEqual(path.read_bytes(), original)
            message = connect(client, self.command, replace=True)
            self.assertNotIn('secret', message)
            backup, = path.parent.glob(path.name + '*.bak')
            self.assertEqual(backup.read_bytes(), original)
            if os.name == 'posix':
                for f in (path, backup):
                    self.assertEqual(stat.S_IMODE(f.stat().st_mode), 0o600)
            config = json.loads(path.read_bytes())
            self.assertEqual(config['a'], 'secret')
            self.assertEqual(config['mcpServers']['keep'], {'env': {'KEY': 'secret'}})
            self.assertEqual(config['mcpServers']['orbit']['args'], self.command[1:])

    def test_refuse_damaged_or_ambiguous_settings(self):
        for raw in [b'\xff', b'', b'[1]', b'{"mcpServers":false}', b'{"orbit":1,"orbit":2}']:
            self.desktop.write_bytes(raw)
            with self.assertRaisesRegex(ValueError, 'JSON'):
                connect('claude-desktop', self.command, replace=True)
            self.assertEqual(self.desktop.read_bytes(), raw)

    def test_failed_replace_leaves_original(self):
        self.desktop.write_bytes(b'{"mcpServers":{"before":{}}}')
        with patch('orbit_mcp.connect.os.replace', side_effect=PermissionError()):
            with self.assertRaises(PermissionError):
                connect('claude-desktop', self.command)
        self.assertEqual(self.desktop.read_bytes(), b'{"mcpServers":{"before":{}}}')
        self.assertFalse(list(self.desktop.parent.glob('*.tmp')))

    def test_backup_failure_does_not_change_config_or_leave_partial_files(self):
        self.desktop.write_bytes(b'{"preferences":{}}')
        with patch('orbit_mcp.connect.os.fsync', side_effect=[None, OSError('No space')]):
            with self.assertRaises(OSError):
                connect('claude-desktop', self.command)
        self.assertEqual(self.desktop.read_bytes(), b'{"preferences":{}}')
        self.assertEqual(list(self.desktop.parent.iterdir()), [self.desktop])

    def test_concurrent_update_is_preserved(self):
        self.desktop.write_bytes(b'{}')
        def mutate(_fd):
            self.desktop.write_bytes(b'{"modified":true}')
        with patch('orbit_mcp.connect.os.fsync', side_effect=mutate):
            with self.assertRaisesRegex(ValueError, 'changed during setup'):
                connect('claude-desktop', self.command)
        self.assertEqual(self.desktop.read_bytes(), b'{"modified":true}')

    def test_no_client_access_for_invalid_arguments(self):
        for client, args in [('unknown', self.command), ('codex', []), ('codex', ['python']),
                             ('claude-desktop', [sys.executable, 'line\nbreak'])]:
            with self.assertRaises(ValueError):
                connect(client, args)
        self.run.assert_not_called()
        self.which.assert_not_called()


if __name__ == '__main__':
    unittest.main()
