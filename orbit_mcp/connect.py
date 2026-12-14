"""Register the local stdio server with a desktop client, on explicit request."""

import json
import os
from pathlib import Path
import shutil
import stat
import subprocess
import sys
import tempfile


def _desktop_config():
    if sys.platform == 'darwin':
        root = Path.home() / 'Library' / 'Application Support'
    elif sys.platform == 'win32':
        root = Path(os.environ.get('APPDATA') or Path.home() / 'AppData' / 'Roaming')
    else:
        root = Path(os.environ.get('XDG_CONFIG_HOME') or Path.home() / '.config')
    return root / 'Claude' / 'claude_desktop_config.json'


def _claude_code_config():
    custom = os.environ.get('CLAUDE_CONFIG_DIR')
    legacy = (Path(custom) if custom else Path.home() / '.claude') / '.config.json'
    if legacy.exists():
        return legacy
    return (Path(custom) if custom else Path.home()) / '.claude.json'


def _snapshot(path):
    if not path.is_absolute():
        raise ValueError('Choose an absolute client settings directory.')
    try:
        mode = path.lstat().st_mode
    except FileNotFoundError:
        return None
    if not stat.S_ISREG(mode):
        raise ValueError(f'Cannot safely edit {path.name}. Use a regular settings file.')
    return path.read_bytes()


def _unique_keys(pairs):
    result = dict(pairs)
    if len(result) != len(pairs):
        raise ValueError('Duplicate JSON keys.')
    return result


def _settings(path, raw):
    if raw is None:
        return {}
    try:
        config = json.loads(raw.decode('utf-8-sig'), object_pairs_hook=_unique_keys)
        if isinstance(config, dict) and isinstance(config.get('mcpServers', {}), dict):
            return config
    except (ValueError, RecursionError):
        pass
    raise ValueError(f'Check the JSON and mcpServers object in {path.name}. No changes made.')


def _save(path, data, previous):
    """Use private files in the destination directory, even with a permissive umask."""
    path.parent.mkdir(parents=True, mode=0o700, exist_ok=True)

    def private_file(content, suffix):
        out = tempfile.NamedTemporaryFile(dir=path.parent, prefix=path.name + '.orbit-',
                                          suffix=suffix, delete=False)
        try:
            with out:
                out.write(content)
                out.flush()
                os.fsync(out.fileno())
        except OSError:
            Path(out.name).unlink(missing_ok=True)
            raise
        return Path(out.name)

    staged = private_file(data, '.tmp')
    try:
        backup = private_file(previous, '.bak') if previous is not None else None
        if _snapshot(path) != previous:
            raise ValueError(f'{path.name} changed during setup. Close the client and try again.')
        os.replace(staged, path)
        return backup
    finally:
        staged.unlink(missing_ok=True)


def _run(executable, *args):
    # Some Windows npm shims invoke cmd.exe even without shell=True.
    if executable.lower().endswith(('.bat', '.cmd')) and any(
            c in arg for arg in args for c in '%!&|^<>"'):
        raise ValueError('Use a native CLI executable or a workspace path without shell symbols.')
    try:
        result = subprocess.run([executable, *args], stdin=subprocess.DEVNULL, capture_output=True,
                                timeout=30, cwd=Path.home())
    except subprocess.TimeoutExpired:
        raise ValueError(f'{Path(executable).name} took too long. Check its MCP settings and retry.') from None
    if result.returncode:
        # CLI output may contain unrelated credentials. Never include it in a diagnostic.
        raise ValueError(f'{Path(executable).name} could not complete MCP setup. Check its settings and run the CLI directly.')
    return result.stdout


def _codex_cli():
    executable = shutil.which('codex')
    if not executable and sys.platform == 'darwin':
        for root in (Path('/Applications'), Path.home() / 'Applications'):
            bundled = root / 'Codex.app' / 'Contents' / 'Resources' / 'codex'
            if bundled.is_file() and os.access(bundled, os.X_OK):
                return str(bundled)
    return executable


def _codex_entry(executable):
    try:
        servers = json.loads(_run(executable, 'mcp', 'list', '--json'))
        if isinstance(servers, list) and all(isinstance(s, dict) and 'name' in s for s in servers):
            for server in servers:
                if server['name'] == 'orbit':
                    return server.get('transport') if server.get('enabled', True) else None
            return _MISSING
    except (json.JSONDecodeError, UnicodeError):
        pass
    raise ValueError('Could not read the Codex server list. Update Codex and try again.')


_MISSING = object()


def _matches(current, entry):
    return (isinstance(current, dict) and current.get('type', 'stdio') == 'stdio'
            and current.get('enabled', True) is True
            and all(current.get(k) == v for k, v in entry.items()))


def _codex_desktop(entry):
    """Without a CLI we can safely append a new table, but never rewrite existing TOML."""
    import tomllib

    path = Path(os.environ.get('CODEX_HOME') or Path.home() / '.codex') / 'config.toml'
    previous = _snapshot(path)
    raw = previous or b''

    def parse(data):
        try:
            servers = tomllib.loads(data.decode('utf-8')).get('mcp_servers', {})
            if isinstance(servers, dict):
                return servers.get('orbit', _MISSING)
        except (ValueError, RecursionError):
            pass
        raise ValueError('Check config.toml and its mcp_servers table. No changes made.')

    current = parse(raw)
    if current is not _MISSING:
        if _matches(current, entry):
            return 'Orbit is already configured for Codex.'
        raise ValueError('Codex already has a different Orbit entry. Edit config.toml or use the Codex CLI to replace it.')

    # JSON's UTF-8 strings are valid TOML basic strings when DEL is escaped.
    newline = '\r\n' if b'\r\n' in raw else '\n'
    lines = ['[mcp_servers.orbit]']
    for key, value in entry.items():
        quoted = json.dumps(value, ensure_ascii=False).replace('\x7f', '\\u007f')
        lines.append(f'{key} = {quoted}')
    prefix = newline if raw else ''
    try:
        data = raw + (prefix + newline.join(lines) + newline).encode()
    except UnicodeError:
        raise ValueError('Use UTF-8 paths for Codex.') from None
    # Inline tables cannot always be extended. Check the combined document first.
    if parse(data) != entry:
        raise ValueError('Cannot safely extend config.toml. No changes made.')
    return _configured('Codex', _save(path, data, previous))


def _configured(name, backup):
    message = f'Orbit is configured for {name}. Restart {name} to load it.'
    if backup:
        message += f' Previous settings saved to {backup}.'
    return message


def connect(client: str, command: list[str], *, replace: bool = False) -> str:
    """Register Orbit once. Repeating an identical registration leaves settings untouched."""
    names = {'codex': 'Codex', 'claude-code': 'Claude Code', 'claude-desktop': 'Claude Desktop'}
    if client not in names:
        raise ValueError('Choose codex, claude-code or claude-desktop.')
    if (not command or not all(isinstance(s, str) and not any(c in s for c in '\r\n\0') for s in command)
            or not Path(command[0]).is_absolute()):
        raise ValueError('Use an absolute executable path and valid command arguments.')
    name = names[client]
    entry = {'command': command[0], 'args': command[1:]}
    if client == 'codex':
        executable = _codex_cli()
        if not executable:
            return _codex_desktop(entry)
        current = _codex_entry(executable)
    else:
        if client == 'claude-code':
            executable = shutil.which('claude')
            if not executable:
                raise ValueError('Install Claude Code and make sure the claude command is on your PATH.')
        path = _desktop_config() if client == 'claude-desktop' else _claude_code_config()
        previous = _snapshot(path)
        config = _settings(path, previous)
        servers = config.setdefault('mcpServers', {})
        current = servers.get('orbit', _MISSING)
    if current is not _MISSING:
        if _matches(current, entry):
            return f'Orbit is already configured for {name}.'
        if not replace:
            raise ValueError(f'{name} already has a different Orbit entry. Review it before running setup with --replace.')

    backup = None
    if client == 'codex':
        _run(executable, 'mcp', 'add', 'orbit', '--', *command)
    elif client == 'claude-code' and current is _MISSING:
        _run(executable, 'mcp', 'add', '--scope', 'user', '--transport', 'stdio', 'orbit', '--', *command)
    else:
        # Claude Code's add refuses duplicate names. On an explicit change, replace
        # only this entry atomically instead of removing the old server first.
        if client == 'claude-code':
            entry['type'] = 'stdio'
        servers['orbit'] = entry
        data = (json.dumps(config, indent=2, allow_nan=False) + '\n').encode()
        backup = _save(path, data, previous)
    return _configured(name, backup)
