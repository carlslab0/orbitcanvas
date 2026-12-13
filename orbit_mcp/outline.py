"""Arrange an author's own outline as an ordinary editable Orbit deck.

All copy comes from the outline except navigation labels. No files, network,
model providers, images or fonts are needed to lay out the document.
"""
from __future__ import annotations

from dataclasses import dataclass
from math import ceil, sqrt
from typing import Literal
from unicodedata import east_asian_width

from pydantic import Field, field_validator

from .operations import Model


class _Copy(Model):
    @field_validator("title", "subtitle", "body", check_fields=False, mode="before")
    @classmethod
    def paragraph(cls, value):
        # The layout uses one wrapping paragraph per field.
        return " ".join(value.split()) if isinstance(value, str) else value


class Subtopic(_Copy):
    title: str = Field(min_length=1, max_length=36)
    body: str = Field(min_length=1, max_length=120)


class Topic(_Copy):
    title: str = Field(min_length=1, max_length=44)
    body: str = Field(min_length=1, max_length=180)
    subtopics: list[Subtopic] | None = Field(default=None, min_length=1, max_length=4)


class Outline(_Copy):
    """Supply finished copy. Each field wraps as one paragraph."""

    title: str = Field(min_length=1, max_length=64)
    subtitle: str = Field(default="", max_length=140)
    topics: list[Topic] = Field(min_length=1, max_length=8)
    layout: Literal["orbit", "journey"] = "orbit"
    theme: Literal["dusk", "lagoon", "paper"] = "dusk"
    reveals: bool = Field(default=False, description="Fade in the topic body on the next click.")
    return_to_map: bool = Field(default=True, description="Show the overview between chapters.")


@dataclass(frozen=True)
class _Palette:
    cover: str
    cover_ink: str
    chapters: tuple
    ink: str
    colors: tuple


_PALETTES = {
    "dusk": _Palette("violet", "#ffffff", ("white", "aqua", "amber", "coral"),
                     "#231d48", ("#a6efdf", "#fdd471", "#ffb9cf", "#cfc3ff")),
    "lagoon": _Palette("aqua", "#0c393a", ("white", "aqua"),
                       "#0d3a3b", ("#82edc7", "#a9e3ff", "#e7f6a0", "#f7ba97")),
    "paper": _Palette("white", "#202944", ("amber", "white", "coral"),
                      "#282337", ("#ffb1a3", "#f6d773", "#cfbdee", "#b6dcf8")),
}
_WIDTH, _HEIGHT = 1024, 576


def _positions(layout, count):
    """Each point locates one frame. Links travel through the gutters."""
    if layout == "journey":
        cols = ceil(sqrt(count + 1))
        for index in range(count + 1):
            row, col = divmod(index, cols)
            yield (col if row % 2 == 0 else cols - 1 - col) * 1240, row * 774
        return
    yield 0, 0
    early = {
        1: [(1, 0)],
        2: [(-.55, 1), (.55, 1)],
        3: [(0, -1), (1, .7), (-1, .7)],
        4: [(0, -1), (1, 0), (0, 1), (-1, 0)],
        5: [(-1, -1), (0, -1), (1, -1), (1, 1), (-1, 1)],
        6: [(-1, -1), (0, -1), (1, -1), (1, 1), (0, 1), (-1, 1)],
    }
    ring = [(-1, -1), (0, -1), (1, -1), (1, 0), (1, 1), (0, 1), (-1, 1), (-1, 0)]
    for x, y in early.get(count, ring[:count]):
        yield round(x * 1240), round(y * 774)


def _em(char):
    """Conservative system-font width estimates, including broken long words."""
    if ord(char) > 0xffff:
        return 1.4
    if east_asian_width(char) in ("W", "F"):
        return 1.15
    if char in "MW@%&":
        return 1.15
    if char in "ijl.,:;'!|":
        return .39
    if char in "mw" or ord(char) > 0x7f:
        return 1
    return .81 if char.isupper() else .68


def _fit(text, width, height, size, leading):
    words = [sum(map(_em, word)) for word in text.split()]
    for candidate in range(min(size, (width - 3) // 2), 5, -1):
        limit = (width - 3) / candidate
        lines = 1
        used = 0
        for word in words:
            if used and used + .4 + word > limit:
                lines += 1
                used = 0
            while word > limit:
                word -= limit - 1
                lines += 1
            used += word + (.4 if used else 0)
        # Leave space for ascenders and descenders outside the line box.
        if candidate * (leading * lines + .32) <= height - 1:
            return candidate
    return 6


def _frame(key, position, theme):
    x, y = position
    # Titles are movable text objects, so leave the built-in frame caption empty.
    return dict(id=key, title="", subtitle="", x=x, y=y, w=_WIDTH, h=_HEIGHT,
                theme=theme, items=[])


def _item(frame, kind, key, box, color, *, text="", group=None, jump=None, **style):
    x, y, w, h = box
    item = dict(id=f"{frame['id']}-{key}", type=kind, x=x, y=y, w=w, h=h,
                color=color, text=text, **style)
    if group:
        item["groupId"] = f"{frame['id']}-group-{group}"
    if jump:
        item["jumpId"] = jump
    frame["items"].append(item)
    return item["id"]


def _text(frame, key, value, box, color, size, weight=750, *, leading=1.12,
          align="left", valign="middle", **options):
    if any(ord(char) > 0xffff for char in value):
        leading = max(leading, 1.36)
    size = _fit(value, box[2], box[3], size, leading)
    return _item(frame, "text", key, box, color, text=value, fontSize=size, weight=weight,
                 lineHeight=leading, align=align, valign=valign, **options)


def _button(frame, key, text, box, color, ink, jump):
    options = dict(group=key, jump=jump)
    _item(frame, "shape", key, box, color, **options)
    _text(frame, key + "-label", text, box, ink, 17, align="center", **options)


def _stop(key, title, target, bend=0, duration=760):
    return dict(id=key, type="stop", title=title, target=target, notes="", effects=[],
                visibility=[], transition=dict(bend=bend, duration=duration))


def _cover(frame, outline, palette):
    ink = palette.cover_ink
    count = len(outline.topics)
    # A small orbital mark and a two-column table of contents.
    for i, color in enumerate(palette.colors[:3]):
        _item(frame, "circle", f"mark-{i}", (52 + 20 * i, 50, 28, 28), color, group="mark")
    caption = "ONE TOPIC" if count == 1 else f"{count:02} TOPICS"
    _text(frame, "count", caption, (140, 50, 180, 28), ink, 15, spacing=1.8)
    title_box = (52, 108, 456, 196 if outline.subtitle else 312)
    _text(frame, "title", outline.title, title_box, ink, 68, 800, leading=1.04, spacing=-1)
    if outline.subtitle:
        _text(frame, "subtitle", outline.subtitle, (52, 320, 450, 122), ink, 24, 450,
              leading=1.28, valign="top")
    _button(frame, "map", "View map   →", (52, 471, 180, 54), palette.colors[0], palette.ink, "map")
    step = min(90, 480 // count)
    y0 = (576 - step * count) // 2
    for i, topic in enumerate(outline.topics):
        number = i + 1
        y = y0 + step * i + 4
        key = f"entry-{number}"
        options = dict(group=key, jump=f"visit-{number}")
        color = palette.colors[i % 4]
        h = step - 8
        _item(frame, "shape", key, (544, y, 428, h), color, **options)
        _text(frame, key + "-count", f"{number:02}", (560, y, 32, h), palette.ink,
              16, align="center", **options)
        _text(frame, key + "-name", topic.title, (608, y + 3, 304, h - 6), palette.ink,
              23, leading=1.08, **options)
        _text(frame, key + "-go", "→", (922, y, 38, h), palette.ink, 23,
              align="center", **options)


def _illustration(frame, number, palette):
    # Scalable, editable cut-paper eclipse. The central number doubles as a
    # section marker in the wide view.
    x, y = 735, 292
    colors = palette.colors
    for i, (r, color) in enumerate(((193, palette.ink), (158, colors[number % 4]),
                                     (117, colors[(number + 1) % 4]))):
        _item(frame, "circle", f"disc-{i}", (x - r, y - r, 2 * r, 2 * r), color, group="plate")
    _item(frame, "circle", "planet", (x + 92, y - 179, 78, 78), colors[(number + 2) % 4], group="plate")
    _item(frame, "circle", "moon", (x - 182, y + 97, 44, 44), colors[(number + 3) % 4], group="plate")
    _text(frame, "mark", f"{number:02}", (x - 110, y - 96, 220, 192), palette.ink, 112,
          800, align="center", group="plate")


def _card_box(index, count):
    if count == 1:
        return 548, 174, 432, 228
    if count == 2:
        return 552, 112 + index * 228, 380, 196
    col, row = index % 2, index // 2
    return 450 + col * 282, 130 + row * 188, 244, 132


def _card(frame, parent, detail, index, count, palette, chapter):
    number = index + 1
    x, y, w, h = _card_box(index, count)
    key = f"card-{number}"
    stop_id = f"look-{chapter}-{number}"
    options = dict(group=key, jump=stop_id)
    surface = _item(frame, "shape", key, (x, y, w, h), palette.colors[index], **options)

    def area(top, height, width=.86):
        return x + round(.07 * w), y + round(top * h), round(width * w), round(height * h)

    ink = palette.ink
    _text(frame, key + "-title", detail.title, area(.065, .29), ink, round(h * .14),
          leading=1.06, **options)
    _text(frame, key + "-body", detail.body, area(.38, .39), ink, round(h * .085),
          480, leading=1.15, valign="top", **options)
    _text(frame, key + "-number", f"{chapter:02}.{number:02}   +", area(.81, .135, .37),
          ink, round(h * .071), **options)
    _text(frame, key + "-return", "← Topic", (x + w // 2, y + round(.81 * h), round(.43 * w), round(.135 * h)),
          ink, round(h * .071), align="right", group=key, jump=parent["id"])
    return _stop(stop_id, detail.title, dict(type="object", frameId=frame["id"], itemId=surface),
                 34 if index % 2 == 0 else -34, 730)


def _chapter(frame, topic, number, count, palette, reveals):
    teaser = topic.subtopics or []
    target = dict(type="frame", frameId=frame["id"])
    opening = _stop(f"visit-{number}", topic.title, target, 54 if number % 2 else -54, 910)
    children = [opening]
    ink = palette.ink
    _text(frame, "index", f"TOPIC   {number:02}   /   {count:02}", (50, 38, 300, 32),
          ink, 16, spacing=1.4)
    _button(frame, "map", "←   Map", (840, 30, 134, 48), ink, "#ffffff", "map")
    width = 370 if len(teaser) > 2 else 440
    _text(frame, "heading", topic.title, (50, 126, width, 166), ink,
          54, 790, leading=1.06, spacing=-1)
    body_id = _text(frame, "body", topic.body, (50, 309, width, 168), ink,
                    24, 480, leading=1.25, valign="top")
    if reveals:
        opening["effects"].append(dict(id=f"reveal-{number}", kind="fade-in", itemId=body_id))
    for k in range(count):
        _item(frame, "line", f"progress-{k}", (50 + k * 43, 519, 34, 6), ink,
              group="track", opacity=100 if k < number else 20)
    if teaser:
        for index, detail in enumerate(teaser):
            children.append(_card(frame, opening, detail, index, len(teaser), palette, number))
        children.append(_stop(f"back-{number}", "Back to " + topic.title, target.copy(), duration=820))
    else:
        _illustration(frame, number, palette)
    return dict(id=f"chapter-{number}", type="section", title=topic.title, children=children)


def build_outline(outline: Outline) -> dict:
    """Create a fresh deck. Stable IDs make follow-up MCP edits reproducible."""
    outline = Outline.model_validate(outline)
    palette = _PALETTES[outline.theme]
    count = len(outline.topics)
    positions = _positions(outline.layout, count)
    cover = _frame("cover", next(positions), palette.cover)
    _cover(cover, outline, palette)
    frames = [cover]
    connections = []
    story = [_stop("start", outline.title, dict(type="frame", frameId="cover"))]

    def overview(key):
        ids = ["cover"] + [f"panel-{i + 1}" for i in range(count)]
        return _stop(key, "Topic map", dict(type="wide", frameIds=ids), duration=980)

    story.append(overview("map"))
    for i, topic in enumerate(outline.topics):
        number = i + 1
        frame = _frame(f"panel-{number}", next(positions), palette.chapters[i % len(palette.chapters)])
        source = frames[-1] if outline.layout == "journey" else cover
        connections.append({"id": f"edge-{number}", "from": source["id"], "to": frame["id"],
                            "label": f"Topic {number:02}"})
        frames.append(frame)
        story.append(_chapter(frame, topic, number, count, palette, outline.reveals))
        if outline.return_to_map or number == count:
            story.append(overview(f"overview-{number}"))
    return dict(version=8, title=outline.title, frames=frames, story=story, connections=connections)
