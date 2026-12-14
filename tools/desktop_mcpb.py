"""Metadata and read-only entry point for Orbit's Claude Desktop extension."""
import json
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]

# The client manages Python and the working directory. Import the extension's
# own modules and never accept a workspace or extra permissions from argv.
ENTRY_POINT = '''"""Start Orbit's read-only MCP tools over stdio."""
import os
from pathlib import Path
import stat
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from orbit_mcp.storage import Workspace


def workspace():
    folder = Path.home() / "Orbit Decks"
    if not folder.is_absolute():
        raise SystemExit("Set an absolute home directory to use Orbit.")
    folder.mkdir(mode=0o700, exist_ok=True)
    before = folder.lstat()
    if not stat.S_ISDIR(before.st_mode) or (
        getattr(before, "st_file_attributes", 0) & stat.FILE_ATTRIBUTE_REPARSE_POINT
    ):
        raise SystemExit("Orbit Decks must be a regular folder, not a link.")
    store = Workspace(folder)
    if not os.path.samestat(before, store.identity):
        raise SystemExit("Orbit Decks changed during startup. Restart the extension.")
    return store


if __name__ == "__main__":
    store = workspace()
    from orbit_mcp.server import make_server
    make_server(store).run(transport="stdio")
'''


def files(version: str) -> dict[str, bytes]:
    """Return UTF-8 entries to include alongside Orbit's source in the MCPB."""
    manifest = {
        "manifest_version": "0.4",
        "name": "orbit",
        "display_name": "Orbit",
        "version": version,
        "description": "Review Orbit presentations in your local Orbit Decks folder. Read-only.",
        "long_description": (
            "Save an editable .orbit.json copy in **Orbit Decks** in your home folder. "
            "Ask Claude to list your Orbit presentations or show the story map. "
            "This extension can inspect the decks in that folder but cannot edit them."
        ),
        "author": {"name": "Orbit contributors"},
        "license": "MIT",
        "tools_generated": True,
        "server": {
            "type": "uv",
            "entry_point": "desktop.py",
            # MCPB 0.4 validators require an explicit launch command. Anchor
            # uv's project search in this extension, regardless of the app cwd.
            "mcp_config": {
                "command": "uv",
                "args": ["run", "--directory", "${__dirname}", "desktop.py"],
            },
        },
    }
    requirements = (ROOT / "requirements-mcp.txt").read_text(encoding="utf-8").splitlines()
    dependencies = [line.strip() for line in requirements if line.strip() and not line.lstrip().startswith("#")]
    project = (
        '[project]\n'
        'name = "orbit-desktop"\n'
        f'version = {json.dumps(version)}\n'
        'requires-python = ">=3.11"\n'
        f'dependencies = {json.dumps(dependencies)}\n'
    )
    return {
        "manifest.json": (json.dumps(manifest, indent=2) + "\n").encode(),
        "pyproject.toml": project.encode(),
        "desktop.py": ENTRY_POINT.encode(),
    }
