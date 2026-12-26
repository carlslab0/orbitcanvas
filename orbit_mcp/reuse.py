"""Reuse one regular frame without sending either deck or its media to a client."""

from copy import deepcopy
import math
import re
from uuid import uuid4

from collab import APIError, audience_deck, identifier

from .operations import heading_ids, visible_bounds
from .render import _donut
from .views import walk


# Chart editing uses the prefixes in charts.js to identify the parts.
_CHART_PART = re.compile(
    r"plot-(card|accent|title|ring|total|caption|axis|rule|zero|(?:guide|tick)[0-4]|(?:series|key)[0-2]|label[0-9]|(?:value|mark|segment)[12]?[0-9])-"
)
_MIME = {
    "image": r"image/(?:jpeg|png|gif|webp)",
    "audio": r"audio/(?:mpeg|mp4|wav|webm|ogg|aac|flac)",
    "video": r"video/(?:mp4|webm|ogg)",
    "poster": r"image/(?:jpeg|png|webp)",
}


def _id(prefix):
    return f"{prefix}-{uuid4().hex}"


def _embedded(kind, value):
    if not isinstance(value, str):
        return False
    if kind == "image" and _donut(value):
        return True
    return bool(re.fullmatch(rf"data:{_MIME[kind]};base64,[a-zA-Z0-9+/]+={{0,2}}", value, re.I | re.ASCII))


def _position(deck, x, y):
    if x is None or y is None:
        boxes = []
        for f in deck["frames"]:
            if f.get("free"):
                boxes.extend(visible_bounds(f, item) for item in f.get("items", []))
            else:
                boxes.append((f["x"], f["y"], f["x"] + f["w"], f["y"] + f["h"]))
        if x is None:
            x = max((box[2] for box in boxes), default=-100) + 100
        if y is None:
            y = min((box[1] for box in boxes), default=0)
    if not all(type(v) in (float, int) and abs(v) <= 10_000_000 and math.isfinite(v) for v in (x, y)):
        raise ValueError("Choose x and y within ten million canvas units of the origin.")
    return x, y


def _remap_items(frame, original):
    """The audience projection excludes grouping and lock state. Restore only those."""
    groups = {}
    ids = {}
    for item, raw in zip(frame["items"], original.get("items", []), strict=True):
        kind = item["type"]
        if kind in ("image", "audio", "video") and not _embedded(kind, item.get("src")):
            raise ValueError("Embed all images and clips in this layout before copying it.")
        if "poster" in item and not _embedded("poster", item["poster"]):
            raise ValueError("Use an embedded video poster before copying this layout.")
        item.pop("jumpId", None)
        item.pop("href", None)
        item.pop("layerName", None)
        if raw.get("locked") is True:
            item["locked"] = True
        group = raw.get("groupId")
        prefix = "item"
        if identifier(group):
            chart = group.startswith("chart-")
            if group not in groups:
                groups[group] = _id("chart" if chart else "group")
            item["groupId"] = groups[group]
            part = _CHART_PART.match(item["id"]) if chart else None
            if part:
                prefix = "plot-" + part[1]
        old_id = item["id"]
        ids[old_id] = item["id"] = _id(prefix)
    return ids


def _frame_stop(source_story, frame_id, frame, ids, title):
    # Repeated stops can have different choreography. Use only the first
    # whole-frame visit, even when it lives in a nested section.
    original = next((node for node, _, _ in walk(source_story)
                     if node["type"] == "stop" and node["target"]["type"] == "frame"
                     and node["target"]["frameId"] == frame_id), {})
    effects = [
        {**e, "id": _id("effect"), "itemId": ids[e["itemId"]]}
        for e in original.get("effects", []) if e["itemId"] in ids
    ]
    animated = {effect["itemId"] for effect in effects}
    visibility = {}
    for entry in original.get("visibility", []):
        old = entry.get("itemId")
        if (identifier(old) and ids.get(old) in animated and
                isinstance(entry.get("visible"), bool)):
            visibility[ids[old]] = entry["visible"]
    return {
        "type": "stop", "id": _id("stop"), "automatic": True,
        "title": title or original.get("title") or frame.get("title") or "Layout",
        "target": {"type": "frame", "frameId": frame["id"]},
        "transition": {"bend": 0, "duration": 620, **original.get("transition", {})},
        "notes": "", "effects": effects,
        "visibility": [{"itemId": key, "visible": value} for key, value in visibility.items()],
    }


def insert_layout(deck: dict, source: dict, frame_id: str, x=None, y=None, title=None) -> dict:
    """Append a fresh frame and stop to a copy of the validated destination.

    The title names the new stop. Replace a built-in frame caption only if
    the original used one, so a custom layout never acquires an extra heading.
    """
    if not identifier(frame_id):
        raise ValueError("Use a regular frame ID from inspect_deck.")
    if title is not None and (not isinstance(title, str) or not title.strip()
                              or len(title.encode("utf-16-le")) > 320):
        raise ValueError("Use a nonempty layout title of up to 160 UTF-16 code units.")
    try:
        public = audience_deck(source)
    except APIError:
        raise ValueError("Choose a valid source deck.") from None
    index = next((i for i, f in enumerate(public["frames"]) if f["id"] == frame_id), None)
    if index is None or public["frames"][index].get("free"):
        raise ValueError("Choose a regular frame from the source deck, not the free canvas.")
    frame = public["frames"][index]
    frame.pop("free", None)
    previous_headings = heading_ids(frame)
    frame.pop("headingIds", None)
    frame["id"] = _id("frame")
    frame["x"], frame["y"] = _position(deck, x, y)
    if title and frame.get("title"):
        frame["title"] = title
    ids = _remap_items(frame, source["frames"][index])
    for field, key in heading_ids(frame).items():
        ids.setdefault(previous_headings[field], key)
    stop = _frame_stop(public["story"], frame_id, frame, ids, title)
    result = deepcopy(deck)
    if any(item.get("runs") for item in frame["items"]):
        result["version"] = 8
    result["frames"].append(frame)
    result["story"].append(stop)
    return result
