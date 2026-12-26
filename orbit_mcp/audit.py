"""Read-only preflight of a structurally validated Orbit deck.

Only constant messages and validated IDs leave this module. Slide text, URLs,
speaker notes, embedded assets and extension fields stay out of the report.
"""
from collections import Counter
from urllib.parse import urlsplit

from .operations import heading_targets, in_view, visible_bounds


_LIMIT = 100
_PRIORITIES = ("error", "warning", "suggestion")


def _steps(nodes):
    for node in nodes:
        if node["type"] == "section":
            yield from _steps(node["children"])
        else:
            yield node


def _text(value):
    return value.strip() if isinstance(value, str) else ""


def _number(value, default):
    return value if type(value) in (float, int) else default


def _web_link(value):
    if not isinstance(value, str) or len(value) > 2048:
        return False
    try:
        url = urlsplit(value)
        port = url.port  # Raises ValueError for invalid port syntax or range.
        return bool(url.scheme in ("https", "http") and url.hostname and
                    not url.username and not url.password and (port is None or port > 0))
    except ValueError:
        return False


def _visible(frame, item):
    left, top, right, bottom = visible_bounds(frame, item)
    return max(0, right - left) * max(0, bottom - top)


def audit(deck: dict) -> dict:
    """Check links, camera targets, effects, accessibility and likely layout defects."""
    counts = Counter()
    groups = {severity: [] for severity in _PRIORITIES}

    def report(severity, code, message, **location):
        counts[severity] += 1
        # A long list of suggestions must not displace a later broken link.
        if len(groups[severity]) < _LIMIT:
            groups[severity].append(dict(code=code, severity=severity, message=message, **location))

    frames = {f["id"]: f for f in deck["frames"]}
    headings = heading_targets(frames.values())
    objects = {}
    for frame in frames.values():
        for item in frame.get("items", []):
            # An optional rotation from an imported file can be a non-number.
            if type(item.get("rotation", 0)) not in (int, float):
                item = {**item, "rotation": 0}
            objects[item["id"]] = (frame, item)

    steps = list(_steps(deck["story"]))
    playable = set()
    animated = set()
    for stop in steps:
        key, target = stop["id"], stop["target"]
        kind = target["type"]
        bad = False
        if kind == "frame":
            bad = target["frameId"] not in frames
        elif kind == "object":
            pair = objects.get(target["itemId"])
            bad = not pair or pair[0]["id"] != target["frameId"] or not _visible(*pair)
        elif kind == "wide":
            requested = set(target["frameIds"])
            # Check every effect against a set, even in a very large zoom-out.
            target = {**target, "frameIds": requested}
            present = requested.intersection(frames)
            bad = len(present) < 2
            if not bad and requested != present:
                report("warning", "partial_wide_view", "Re-select the frames in this zoom-out step. "
                       "At least one referenced frame is missing.", stopId=key)
        if bad:
            report("error", "missing_target", "Repair the camera target. Playback skips this stop.",
                   stopId=key)
            continue
        playable.add(key)
        for effect in stop.get("effects", []):
            pair = objects.get(effect["itemId"]) or headings.get(effect["itemId"])
            if not pair or not in_view(*pair, target):
                where = {"frameId": pair[0]["id"], "itemId": pair[1]["id"]} if pair else {}
                report("warning", "unused_effect", "Reassign or remove the effect. Its object "
                       "is missing or outside this stop.", stopId=key, **where)
            else:
                animated.add(effect["itemId"])

    if not playable:
        report("error", "no_playable_stop", "Add or repair a story stop before presenting or exporting.")

    for edge in deck.get("connections", []):
        start, end = _text(edge.get("from")), _text(edge.get("to"))
        if start not in frames or end not in frames or start == end:
            where = {"frameId": start} if start in frames else {"frameId": end} if end in frames else {}
            report("warning", "broken_connection", "Reconnect the arrow between two existing frames.",
                   **where)

    # Detect coincident rectangles, not arbitrary background/foreground overlaps.
    # Layered decorations, chart groups and animated reveals are often intentional.
    frame_boxes = set()
    for frame in frames.values():
        if frame.get("free"):
            continue
        rect = tuple(frame[k] for k in "xywh")
        if rect in frame_boxes:
            report("suggestion", "stacked_frames", "Two frames occupy the same space. Move one "
                   "if the overlap hides content.", frameId=frame["id"])
        frame_boxes.add(rect)

    text_boxes = set()
    for key, (frame, item) in objects.items():
        here = {"frameId": frame["id"], "itemId": key}
        kind, text = item["type"], _text(item.get("text"))
        if item.get("jumpId") and _text(item["jumpId"]) not in playable:
            report("error", "broken_jump", "Choose a playable stop for this object's click action.",
                   **here)
        elif item.get("href") and not _web_link(item["href"]):
            report("warning", "invalid_link", "Use a complete HTTP or HTTPS link without "
                   "embedded credentials.", **here)
        area = _visible(frame, item)
        if not area:
            report("warning", "outside_frame", "Move this object into its frame or detach it "
                   "to make it visible.", **here)
        elif (kind in ("text", "audio", "video") and not item.get("rotation") and
              area < .8 * item["w"] * item["h"]):
            report("warning", "clipped_object", "Part of this object is clipped. Move it inward "
                   "or enlarge its frame.", **here)

        if kind in ("image", "audio", "video"):
            source = item.get("src")
            if not isinstance(source, str) or not source:
                report("error", "missing_media", "Insert the missing picture or clip again.", **here)
            elif not source.startswith("data:"):
                report("warning", "online_media", "Embed a local copy for offline playback and "
                       "MCP rendering.", **here)
            if not text:
                if kind == "image":
                    report("suggestion", "missing_alt", "Add alt text if this picture conveys "
                           "information.", **here)
                else:
                    report("suggestion", "missing_label", "Give this clip a descriptive media label.",
                           **here)
        if kind != "text" or not text or not area or item.get("opacity") == 0:
            continue
        if key not in animated and not item.get("groupId"):
            box = (frame["id"], item["x"], item["y"], item["w"], item["h"],
                   _number(item.get("rotation"), 0), _text(item.get("align")) or "left",
                   _text(item.get("valign")) or "top")
            if box in text_boxes:
                report("suggestion", "stacked_text", "Two text boxes share the same position "
                       "and size. Check readability or move one.", **here)
            text_boxes.add(box)
        # Explicit lines alone can establish overflow without estimating font metrics.
        size = _number(item.get("fontSize"), min(36, max(12, frame["w"] * .042)))
        leading = _number(item.get("lineHeight"), 1.14)
        if (text.count("\n") + 1) * size * leading > item["h"] + 2:
            report("suggestion", "text_height", "Check the last line for clipping. Increase "
                   "the box height or reduce the text size.", **here)

    total = sum(counts.values())
    summary = dict(errors=counts["error"], warnings=counts["warning"], suggestions=counts["suggestion"],
                   total=total, frames=len(frames), objects=len(objects), stops=len(steps))
    issues = [issue for level in _PRIORITIES for issue in groups[level]]
    return {"summary": summary, "truncated": total > _LIMIT, "issues": issues[:_LIMIT]}
