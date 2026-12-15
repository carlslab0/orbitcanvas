"""Portable setup permissions and the exact code delivered by Orbit."""
from contextlib import redirect_stdout
import io
import os
from pathlib import Path
import runpy
import shlex
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / 'assets' / 'orbit-connect.py'
CONNECT = runpy.run_path(str(SCRIPT))
TUNNEL = 'tunnel_' + '12345678' * 4
ARGV = ['/usr/local/bin/python3', '-E', '-s', '/local/Orbit/server.py',
        '--workspace', "/home/Chris's slides/Orbit Decks"]


class PortableSetup(unittest.TestCase):
    def test_empty_menu_does_not_register_anything(self):
        with patch('builtins.input', return_value=''), redirect_stdout(io.StringIO()):
            self.assertEqual(CONNECT['choose'](), 'check')

    def test_tunnel_args(self):
        args = CONNECT['tunnel_args']
        for field in (TUNNEL, TUNNEL.replace('tunnel_', 'tunnel_a1b2_')):
            line = args('tunnel-client', ARGV, field)
            self.assertEqual(shlex.split(line[line.index('--mcp.command') + 1]), ARGV)
            self.assertIn('127.0.0.1:0', line)
        for bad in ('', 'https://orbit.carlslab.de', TUNNEL + ' --log', TUNNEL + '\n'):
            with self.assertRaises(ValueError):
                args('tunnel-client', ARGV, bad)
        for arg in ('--allow-write', 'line\nbreak'):
            with self.assertRaises(ValueError):
                args('tunnel-client', ARGV + [arg], TUNNEL)

    def test_tunnel_requires_consent_and_keeps_secret_off_command_line(self):
        start = CONNECT['start_tunnel']
        with patch.dict(start.__globals__, terminal_required=lambda: None), \
                patch('subprocess.Popen') as launch, patch('getpass.getpass', return_value='dummy-key') as prompt, \
                patch('builtins.input', side_effect=['no', 'SHARE', TUNNEL]), \
                patch.dict(os.environ, {'CONTROL_PLANE_BASE_URL': 'https://example.invalid',
                                        'TUNNEL_CLIENT_PROFILE': 'other', 'OPENAI_API_KEY': 'private'}), \
                redirect_stdout(io.StringIO()) as output:
            launch.return_value.__enter__.return_value.wait.return_value = 0
            start('tunnel-client', ARGV, ROOT, ARGV[-1])
            launch.assert_not_called()
            prompt.assert_not_called()
            start('tunnel-client', ARGV, ROOT, ARGV[-1])
            launch.assert_called_once()
            env = launch.call_args.kwargs['env']
            self.assertEqual(env['CONTROL_PLANE_API_KEY'], 'dummy-key')
            self.assertFalse({'CONTROL_PLANE_BASE_URL','TUNNEL_CLIENT_PROFILE','OPENAI_API_KEY'} & env.keys())
            self.assertNotIn('dummy-key', str(launch.call_args.args) + output.getvalue())

    def test_sensitive_modes_fail_before_installation(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp) / 'shared'
            for mode in ('http', 'chatgpt', 'check'):
                result = subprocess.run([sys.executable, '-I', str(SCRIPT), mode, '--workspace', str(folder),
                                         '--allow-write'], capture_output=True, text=True, stdin=subprocess.DEVNULL)
                self.assertNotEqual(result.returncode, 0)
                self.assertIn('read-only', result.stderr)
                self.assertFalse(folder.exists())

    def test_local_token_never_printed_to_a_pipe(self):
        with tempfile.TemporaryDirectory() as tmp:
            result = subprocess.run([sys.executable, str(ROOT / 'orbit_mcp_server.py'), '--workspace', tmp,
                                     '--transport', 'streamable-http', '--local-session'], capture_output=True,
                                    stdin=subprocess.DEVNULL, text=True, timeout=10)
            self.assertNotEqual(result.returncode, 0)
            self.assertIn('interactive terminal', result.stderr)
            self.assertNotIn('Bearer token:', result.stderr + result.stdout)
