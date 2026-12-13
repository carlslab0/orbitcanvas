"""Invoke Orbit's browser layout code on local data, without arbitrary module paths or flags."""
from functools import lru_cache
import json
from pathlib import Path
import re
import shutil
import subprocess
from typing import Literal

Template = Literal["mind-map", "portfolio", "roadmap", "lesson", "report", "workshop"]


_ROOT = Path(__file__).resolve().parents[1]
_MODULES = ("orbit_mcp/native.mjs", "charts.js", "templates.js", "model.js", "story.js",
            "richtext.js", "drawing.js", "animation.js")
@lru_cache(maxsize=1)
def _command():
    """Only trusted source files and runtime options appear on the command line."""
    node = shutil.which("node")
    if not node:
        return None
    node = str(Path(node).resolve())
    try:
        version = subprocess.run([node, "--version"], cwd=_ROOT, env={}, timeout=4, check=True,
                                 stdout=subprocess.PIPE, stderr=subprocess.DEVNULL).stdout
    except (OSError, subprocess.SubprocessError):
        return None
    match = re.match(rb"v(\d+)\.(\d+)\.", version)
    if not match or (parts := tuple(map(int, match.groups()))) < (22, 7):
        return None
    # Node enabled ESM syntax detection in 22.7 and stabilized --permission
    # in 22.13 and 23.5. Grant read access only to the chart module graph.
    flag = "--experimental-permission" if parts < (22, 13) or (23, 0) <= parts < (23, 5) else "--permission"
    return (node, flag, *("--allow-fs-read=" + f for f in _MODULES), _MODULES[0])


def available() -> bool:
    return _command() is not None


def generate(**payload):
    command = _command()
    if not command:
        raise ValueError("Charts and starter templates need Node.js 22.7 or newer.")
    try:
        result = subprocess.run(command, cwd=_ROOT, env={}, timeout=5, check=True,
                                input=json.dumps(payload, allow_nan=False).encode(),
                                stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
        return json.loads(result.stdout)
    except (OSError, subprocess.SubprocessError, ValueError):
        raise ValueError("Cannot build this layout. Check the source files and chart data.") from None


def build_template(template: Template) -> dict:
    return generate(template=template)
