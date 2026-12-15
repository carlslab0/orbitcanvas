"""Small launchers shared by the standalone editor and static ZIP."""
from io import BytesIO
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

POSIX = r'''#!/bin/sh
# Run only the installer beside this launcher. Leave the client settings
# untouched until a client is chosen.
cd -P "$(dirname "$0")" || exit 1
export PATH="$PATH:$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin"
run_orbit_menu() {
    if command -v uv >/dev/null 2>&1; then
        uv run --no-project ./Orbit-Connect.py menu
        return $?
    fi
    for runner in python3 python3.14 python3.13 python3.12 python3.11 python; do
        if command -v "$runner" >/dev/null 2>&1 &&
           "$runner" -I -c 'import sys; sys.exit(sys.version_info < (3, 11))' 2>/dev/null; then
            "$runner" -I ./Orbit-Connect.py menu
            return $?
        fi
    done
    echo "Install uv from https://docs.astral.sh/uv/ or Python 3.11+ from https://www.python.org/ and reopen this file."
    return 1
}
run_orbit_menu
result=$?
if [ -t 0 ]; then
    printf '\nPress Return to close. '
    read -r done
fi
exit "$result"
'''

WINDOWS = r'''@echo off
setlocal
cd /d "%~dp0" || exit /b 1
where uv >nul 2>nul
if not errorlevel 1 (
  uv run --no-project Orbit-Connect.py menu
  goto finished
)
where py >nul 2>nul
if not errorlevel 1 (
  py -3 -I Orbit-Connect.py menu
  goto finished
)
python -I Orbit-Connect.py menu
:finished
if errorlevel 1 echo If Python is missing, install uv or Python 3.11+ and reopen this file.
pause
'''

GUIDE = """Orbit MCP   /   Start here

Use this folder on the computer running your assistant. Keep the website
you already use. No web server installation, account or container is needed
for local setup. Extract all files before starting.

Mac          Open Start Orbit.command in Finder.
Windows      Open Start Windows.cmd.
Linux        Run sh Start-Linux.sh in a terminal in this folder.

The launchers use uv or Python 3.11+. First setup needs internet to prepare
a private Python environment. The files are unsigned. If local policy blocks
a launcher, review the Python installer and run it in this folder with
    uv run --no-project Orbit-Connect.py menu
or  python3 -I Orbit-Connect.py menu
On Windows use py -3 instead of python3.

Press Return to test Orbit. This checks that the server starts, answers MCP
requests and can list the local folder. Press Return again to choose a client.
Quit Claude Desktop before registering it. Codex setup can add a new entry
without the codex command. Restart the app after registration.
Claude Desktop can also open Orbit.mcpb directly if your version accepts
unsigned MCPB 0.4 extensions with uv. Use just one setup method per client.

Share one deck
1. Open https://orbit.carlslab.de, any other Orbit installation or Orbit.html.
2. In File → MCP workspace → Deck files, choose Orbit Decks in your home
   folder and save a copy. Or download a .orbit.json file and move it there.
   The Deck files workflow leaves out speaker notes by default.
3. Restart the client. Ask it to list your Orbit decks and show a story map.
4. To see edits in the browser, review the changed file or import a copy.

Only place files in Orbit Decks that you want the client to read. Your model
provider may receive the content it requests. Access starts read-only.
Disconnect a local client by removing its orbit server entry or extension.
Your presentations remain in the folder.

ChatGPT
First check Plugins → Add custom MCP server → Connection → Tunnel.
Availability depends on your plan and workspace permissions. If the option
is missing, installing this package cannot enable it. You can exchange
.orbit.json attachments instead, where supported.
For eligible workspaces, install OpenAI's official tunnel-client and set up
a tunnel associated with that workspace. Use a restricted runtime key with
Tunnels Read + Use. Never paste the key into chat. Choose ChatGPT in the
launcher and keep it open while connecting and using Orbit. It shares the
whole selected folder read-only with authorized callers through the tunnel.
Press Ctrl+C to stop it. No incoming network port is needed.
https://platform.openai.com/settings/organization/tunnels
https://developers.openai.com/api/docs/guides/secure-mcp-tunnels
"""

EXTRAS = {
    'START HERE.txt': GUIDE,
    'Start Orbit.command': POSIX,
    'Start-Linux.sh': POSIX,
    'Start Windows.cmd': WINDOWS.replace('\n', '\r\n'),
}


def package(script, extension):
    result = BytesIO()
    with ZipFile(result, 'w') as archive:
        for name, body in {**EXTRAS, 'Orbit-Connect.py': script, 'Orbit.mcpb': extension}.items():
            info = ZipInfo(name)
            info.create_system = 3
            info.external_attr = (0o100755 if name.endswith(('.command', '.sh')) else 0o100644) << 16
            archive.writestr(info, body, compress_type=ZIP_DEFLATED)
    return result.getvalue()
