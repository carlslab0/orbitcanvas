"""Invoke Orbit's browser layout code on local data, without arbitrary module paths or flags."""
from copy import deepcopy
from functools import lru_cache
import json
from pathlib import Path
import re
import shutil
import subprocess
from typing import Literal

Style = Literal["spectrum", "tidepool", "paper", "daybreak", "midnight"]
Template = Literal["mind-map", "portfolio", "roadmap", "lesson", "report", "workshop", "first-flight", "bloom", "coastlines"]


_ROOT = Path(__file__).resolve().parents[1]
_MODULES = ("orbit_mcp/native.mjs", "charts.js", "bloom.js", "flightpath.js", "templates.js", "model.js", "story.js",
            "richtext.js", "drawing.js", "photo.js", "animation.js", "stylesets.js")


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
        raise ValueError("Deck styles, charts and starter templates need Node.js 22.7 or newer.")
    try:
        result = subprocess.run(command, cwd=_ROOT, env={}, timeout=5, check=True,
                                input=json.dumps(payload, allow_nan=False).encode(),
                                stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
        return json.loads(result.stdout)
    except (OSError, subprocess.SubprocessError, ValueError):
        raise ValueError("Cannot build this layout. Check the source files and chart data.") from None


def build_template(template: Template) -> dict:
    return generate(template=template)

def style_deck(deck: dict, style: Style, include_free_text: bool = False):
    """Use the browser's contrast rules and change only frame themes, plain text fonts and default inks."""
    frames = []
    fields = ("id", "type", "groupId", "x", "y", "w", "h", "color", "fontFamily", "locked", "opacity", "rotation")
    for frame in deck["frames"]:
        items = []
        for obj in frame.get("items", []):
            item = {key: obj[key] for key in fields if key in obj}
            if obj.get("type") == "text":
                item.setdefault("color", "#26233e")
                item["text"] = bool(obj.get("text"))
                item["runs"] = [{"color": run.get("color")} for run in obj.get("runs", [])]
            items.append(item)
        frames.append({"items": items, "theme": frame.get("theme", "white"), "backdrop": bool(frame.get("backdrop")),
                       "free": bool(frame.get("free")), "locked": bool(frame.get("locked"))})
    styled = generate(style=style, frames=frames, includeFreeText=include_free_text)["frames"]
    updated = deepcopy(deck)
    counts = {"frame_colors": 0, "text_boxes": 0}
    for frame, before, after in zip(updated["frames"], frames, styled, strict=True):
        if before["theme"] != after["theme"]:
            frame["theme"] = after["theme"]
            counts["frame_colors"] += 1
        for item, old, new in zip(frame.get("items", []), before["items"], after["items"], strict=True):
            patch = {key: new[key] for key in ("color", "fontFamily") if new.get(key) != old.get(key)}
            if patch:
                item.update(patch)
                counts["text_boxes"] += 1
    return updated, counts
