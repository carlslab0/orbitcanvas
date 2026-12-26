"""Typed, atomic changes to an Orbit document. No file or network access."""

from __future__ import annotations

from copy import deepcopy
from math import cos, radians, sin
from typing import Annotated, Literal

from collab import (ConnectionDash, ConnectionHeads, EffectKind, EffectMotion, Font,
                    ImageFilter, ImageMask, embedded_photo, identifier)
from pydantic import AfterValidator, BaseModel, ConfigDict, Field, TypeAdapter, model_validator


def _browser_length(limit: int):
    # JavaScript's String.slice and HTML maxlength count UTF-16 code units.
    def check(value: str) -> str:
        if len(value.encode("utf-16-le")) > 2 * limit:
            raise ValueError(f"Limit to {limit} UTF-16 code units.")
        return value

    return AfterValidator(check)


# Keep these limits aligned with model.js. IDs are client-chosen so later
# operations in the same request can refer to an earlier addition.
Id = Annotated[str, Field(pattern=r"^[a-zA-Z0-9_-]{1,128}$")]
Title = Annotated[str, Field(max_length=160), _browser_length(160)]
Text = Annotated[str, Field(max_length=500), _browser_length(500)]
Position = Annotated[float, Field(ge=-10_000_000, le=10_000_000)]
Size = Annotated[float, Field(ge=1, le=100_000)]
Color = Annotated[str, Field(pattern=r"^#[a-fA-F0-9]{6}$")]
Theme = Literal["violet", "aqua", "amber", "coral", "white"]
Illustration = Literal["orbit", "globe", "signal", "spark"]


class Model(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False,
                              hide_input_in_errors=True, frozen=True)


class SetTitle(Model):
    op: Literal["set_title"]
    title: Title


class AddCanvas(Model):
    """Add the single free layer for objects placed in world coordinates."""

    op: Literal["add_canvas"]
    id: Id


class FrameFields(Model):
    id: Id
    x: Position | None = None
    y: Position | None = None
    w: Size | None = None
    h: Size | None = None
    title: Title | None = None
    subtitle: Text | None = None
    eyebrow: Title | None = None
    theme: Theme | None = None
    illustration: Illustration | None = None


class AddFrame(FrameFields):
    """Add a frame in world coordinates. Add its camera stop separately."""

    op: Literal["add_frame"]
    x: Position
    y: Position
    w: Size = 560
    h: Size = 320
    title: Title = ""
    subtitle: Text = ""
    theme: Theme = "white"


class UpdateFrame(FrameFields):
    op: Literal["update_frame"]


class HeadingStyle(Model):
    """Set x, y and width in frame percentages and size in canvas pixels."""

    x: int | None = Field(default=None, ge=0, le=98)
    y: int | None = Field(default=None, ge=0, le=98)
    width: int | None = Field(default=None, ge=2, le=100)
    size: int | None = Field(default=None, ge=6, le=480)
    color: Color | None = None
    align: Literal["left", "center", "right"] | None = None
    fontFamily: Font | None = None
    bold: bool | None = None
    italic: bool | None = None


class SetHeading(Model):
    """Replace one frame heading style. Clear it with null or {}. Change the text via update_frame."""

    op: Literal["set_heading"]
    frameId: Id
    field: Literal["title", "subtitle", "eyebrow"]
    value: HeadingStyle | None


class TextRun(Model):
    """Non-overlapping UTF-16 range [start, end). Supply at least one mark or color."""

    start: int = Field(ge=0)
    end: int = Field(gt=0)
    bold: bool = False
    italic: bool = False
    underline: bool = False
    color: Color | None = None


class ItemFields(Model):
    id: Id
    x: Position | None = None
    y: Position | None = None
    w: Size | None = None
    h: Size | None = None
    color: Color | None = None
    rotation: int | None = Field(default=None, ge=-359, le=359)
    opacity: float | None = Field(default=None, ge=0, le=100)
    direction: Literal["right", "down", "left", "up"] | None = None
    text: Text | None = None
    runs: list[TextRun] | None = Field(default=None, max_length=256)
    fontFamily: Font | None = None
    fontSize: float | None = Field(default=None, ge=6, le=500)
    weight: float | None = Field(default=None, ge=100, le=900)
    spacing: float | None = Field(default=None, ge=-5, le=50)
    lineHeight: float | None = Field(default=None, ge=0.7, le=3)
    align: Literal["left", "center", "right"] | None = None
    valign: Literal["top", "middle", "bottom"] | None = None
    italic: bool | None = None
    underline: bool | None = None


class NewPhoto(Model):
    """Place a new local picture in frame coordinates. Leave h out to keep its proportions."""

    action: Literal["add"]
    id: Id
    frameId: Id
    x: Position
    y: Position
    w: Size = 240
    h: Size | None = None
    alt: Text


class ReplacePhoto(Model):
    """Change one image and its alternative text while retaining style, story and crop."""

    action: Literal["replace"]
    id: Id
    alt: Text


PhotoTarget = Annotated[NewPhoto | ReplacePhoto, Field(discriminator="action")]


class AddItem(ItemFields):
    """Use local coordinates inside a frame. Text needs text. Direction is for arrows."""

    op: Literal["add_item"]
    type: Literal["text", "shape", "circle", "arrow", "line"]
    frameId: Id
    x: Position
    y: Position


class UpdateItem(ItemFields):
    """Change one unlocked object. Replacing text resets inline formatting. Use edit_chart for chart data."""

    op: Literal["update_item"]


Ink = Literal["auto", "dark", "light"]


class Solid(Model):
    kind: Literal["solid"]
    color: Color
    ink: Ink = "auto"


class Gradient(Model):
    kind: Literal["gradient"]
    color: Color
    color2: Color
    angle: int = Field(default=135, ge=0, le=360)
    ink: Ink = "auto"


class Photo(Model):
    """Use an existing, embedded image object from this deck."""

    kind: Literal["photo"]
    imageId: Id
    x: int = Field(default=50, ge=0, le=100)
    y: int = Field(default=50, ge=0, le=100)
    shade: int = Field(default=35, ge=0, le=100)
    ink: Ink = "auto"


class SetBackground(Model):
    """Set a frame background or omit frameId for the canvas. A null value removes the background."""

    op: Literal["set_background"]
    frameId: Id | None = None
    value: Annotated[Solid | Gradient | Photo, Field(discriminator="kind")] | None
    adaptText: bool = False


def background_ink(value: dict) -> str:
    """Choose ink by the same contrast rule used by backdropInk in model.js."""
    light, dark = "#ffffff", "#16182e"
    if value.get("ink") in ("light", "dark"):
        return light if value["ink"] == "light" else dark
    if value["kind"] == "photo":
        return dark if value.get("shade", 35) < 25 else light

    def channel(digits):
        v = int(digits, 16) / 255
        return v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4

    def luminance(rgb):
        r, g, b = [channel(rgb[i:i+2]) for i in (1, 3, 5)]
        return .2126 * r + .7152 * g + .0722 * b

    values = [luminance(value["color"]), luminance(value.get("color2", value["color"]))]
    return light if 1.05 / (.05 + max(values)) > (.05 + min(values)) / .06 else dark


class GroupItems(Model):
    """Combine two or more ungrouped objects in one frame. Their paint order stays intact."""

    op: Literal["group_items"]
    groupId: Id
    ids: list[Id] = Field(min_length=2, max_length=500, json_schema_extra={"uniqueItems": True})


class UngroupItems(Model):
    """Release every member of an ordinary group by supplying a member object ID."""

    op: Literal["ungroup_items"]
    id: Id


class TranslateItems(Model):
    """Move objects by a relative offset. Include one or more member IDs to move an entire group once."""

    op: Literal["translate_items"]
    ids: list[Id] = Field(min_length=1, max_length=500, json_schema_extra={"uniqueItems": True})
    dx: Position
    dy: Position


class MoveLayer(Model):
    """Move an object or group to the back, to the front, or immediately above another object."""

    op: Literal["move_layer"]
    id: Id
    position: Literal["back", "front", "above"]
    aboveId: Id | None = None

    @model_validator(mode="after")
    def check_anchor(self):
        if (self.position == "above") != (self.aboveId is not None):
            raise ValueError("Provide aboveId only for an above move.")
        return self


class SetImage(Model):
    """Style an existing unlocked image without changing its source or dimensions.
    Omit settings to keep them, or set one to null to clear it. Reset clears all
    image styles before applying any other settings in this operation.
    """

    model_config = ConfigDict(json_schema_extra={"minProperties": 3})
    op: Literal["set_image"]
    id: Id
    reset: bool = False
    zoom: float | None = Field(default=None, ge=100, le=600, description="Crop zoom in percent.")
    cropX: float | None = Field(default=None, ge=0, le=100, description="Horizontal focal point in percent.")
    cropY: float | None = Field(default=None, ge=0, le=100, description="Vertical focal point in percent.")
    flipX: bool | None = None
    flipY: bool | None = None
    mask: ImageMask | None = None
    filter: ImageFilter | None = None
    brightness: int | None = Field(default=None, ge=0, le=200, description="Percent. 100 is neutral.")
    contrast: int | None = Field(default=None, ge=0, le=200, description="Percent. 100 is neutral.")

    @model_validator(mode="after")
    def require_setting(self):
        if not self.reset and not self.model_fields_set.difference({"op", "id", "reset"}):
            raise ValueError("Provide at least one image setting or reset=true.")
        return self


_IMAGE_FIELDS = tuple(key for key in SetImage.model_fields if key not in ("op", "id", "reset"))


class SetMedia(Model):
    """Set playback on an unlocked audio or video item. Specify at least one flag.
    Omitted flags stay unchanged. False restores the manual, unmuted, single-play defaults.
    """

    model_config = ConfigDict(json_schema_extra={"minProperties": 3})
    op: Literal["set_media"]
    id: Id
    playOnEntry: bool = Field(default_factory=bool, title="Play on entry", description=(
        "Start when revealed at this frame or clip stop. Wider views use manual playback."))
    loop: bool = Field(default_factory=bool, description="Repeat until paused, hidden or the stop changes.")
    muted: bool = Field(default_factory=bool, description="Start with the sound off.")
    clipStart: float | None = Field(default=None, ge=0, le=9_007_199_254_740,
                                    description="Start in seconds. Null resets to the beginning.")
    clipEnd: float | None = Field(default=None, gt=0, le=9_007_199_254_740,
                                  description="End in seconds. Null restores the rest of the file.")

    @model_validator(mode="after")
    def require_setting(self):
        if not self.model_fields_set.difference({"op", "id"}):
            raise ValueError("Provide playOnEntry, loop, muted, clipStart or clipEnd.")
        return self


class LinkItem(Model):
    """Make an object jump to an existing story stop during playback."""

    op: Literal["link_item"]
    id: Id
    stopId: Id


class ConnectionFields(Model):
    id: Id
    label: Annotated[str, Field(max_length=60), _browser_length(60)] = ""
    color: Color | None = None
    weight: int | None = Field(default=None, ge=1, le=16)
    dash: ConnectionDash | None = None
    heads: ConnectionHeads | None = None
    bend: int | None = Field(default=None, ge=-100, le=100,
                             description="Curve offset as a percentage of the distance between frame centers.")


class AddConnection(ConnectionFields):
    """Draw a labeled, directed connector between distinct regular frames."""

    op: Literal["add_connection"]
    source: Id = Field(alias="from")
    to: Id


class UpdateConnection(ConnectionFields):
    """Change the label or styling. Omit settings to keep them, use null to clear a style or "" to clear the label."""

    model_config = ConfigDict(json_schema_extra={"minProperties": 3})
    op: Literal["update_connection"]

    @model_validator(mode="after")
    def require_setting(self):
        if not self.model_fields_set.difference({"op", "id"}):
            raise ValueError("Provide a connection label or at least one style setting.")
        return self


class DeleteConnection(Model):
    """Remove a connector while keeping both frames and their story stops."""

    op: Literal["delete_connection"]
    id: Id


class FrameTarget(Model):
    type: Literal["frame"]
    frameId: Id


class ObjectTarget(Model):
    type: Literal["object"]
    frameId: Id
    itemId: Id


class Rect(Model):
    x: Position
    y: Position
    w: Size
    h: Size


class RegionTarget(Model):
    type: Literal["region"]
    rect: Rect
    fit: bool | None = Field(default=None, description="Allow a tight fit for small details captured during rehearsal.")


class WideTarget(Model):
    type: Literal["wide"]
    frameIds: list[Id] = Field(min_length=2, max_length=500)


class CanvasTarget(Model):
    type: Literal["canvas"]


Target = Annotated[
    FrameTarget | ObjectTarget | RegionTarget | WideTarget | CanvasTarget,
    Field(discriminator="type"),
]


class Transition(Model):
    """Incoming camera move. Duration is in milliseconds."""

    travel: Literal["direct", "wide", "custom", "cut"] | None = None
    easing: Literal["classic", "smooth", "linear"] | None = None
    pullback: int | None = Field(default=None, ge=0, le=95,
                                description="Reduction in scale at midpoint, percent. Only for custom travel.")
    bend: float | None = Field(default=None, ge=-2000, le=2000)
    duration: int | None = Field(default=None, ge=100, le=4000)


class StoryPosition(Model):
    id: Id
    parentId: Id | None = Field(default=None, description="Parent section ID. Omit for root.")
    index: int | None = Field(default=None, ge=0, description="Final zero-based position. Omit to append.")


class AddSection(StoryPosition):
    op: Literal["add_section"]
    title: Title


class UpdateSection(Model):
    op: Literal["update_section"]
    id: Id
    title: Title


class AddStop(StoryPosition):
    op: Literal["add_stop"]
    target: Target
    title: Title = ""
    transition: Transition | None = None


class UpdateStop(Model):
    op: Literal["update_stop"]
    id: Id
    title: Title | None = None
    target: Target | None = None
    transition: Transition | None = None


class MoveStory(StoryPosition):
    """Move a section with its descendants, or a single stop."""

    op: Literal["move_story"]


class ReorderStory(Model):
    """Reorder siblings together. Reapply the original order from inspect_story to undo."""

    op: Literal["reorder_story"]
    parentId: Id | None = Field(default=None, description="Parent section ID. Omit for root.")
    ids: list[Id] = Field(min_length=2, max_length=500, json_schema_extra={"uniqueItems": True},
                          description="Every direct stop and section ID exactly once, in the desired order.")


MotionOffset = Annotated[int, Field(ge=-100_000, le=100_000)]
MotionPoint = Annotated[list[MotionOffset], Field(min_length=2, max_length=2)]


class Timing(Model):
    id: Id
    stopId: Id
    start: Literal["click", "with", "after"] | None = None
    motion: EffectMotion | None = None
    path: list[MotionPoint] | None = Field(default=None, min_length=1, max_length=64, description=(
        "For path motion, give [x, y] offsets outward from the object's resting center. "
        "The origin is implicit. Fade-out follows the route, fade-in reverses it."))
    duration: int | None = Field(default=None, ge=50, le=5000)
    delay: int | None = Field(default=None, ge=0, le=5000)

    @model_validator(mode="after")
    def check_path(self):
        if self.motion == "path" and self.path is None:
            raise ValueError("Provide path offsets with path motion.")
        if self.path is not None:
            if self.motion not in (None, "path"):
                raise ValueError("Only path motion supports path offsets.")
            if not any(x or y for x, y in self.path):
                raise ValueError("Provide at least one nonzero path offset.")
        return self


class TimeEffect(Timing):
    """Adjust the start, motion or timing of an existing effect, in milliseconds."""
    op: Literal["time_effect"]


class UpdateEffect(Timing):
    """Patch one effect. Change motion to a preset or kind to appear to remove its path."""

    model_config = ConfigDict(json_schema_extra={"minProperties": 4})
    op: Literal["update_effect"]
    kind: EffectKind | None = None

    @model_validator(mode="after")
    def check_changes(self):
        if not self.model_fields_set.difference({"op", "id", "stopId"}):
            raise ValueError("Provide at least one effect setting.")
        if self.path is not None and self.kind == "appear":
            raise ValueError("Use path motion with a fade-in or fade-out effect.")
        return self


class AddEffect(Timing):
    """Append an effect for an object visible at this stop."""

    op: Literal["add_effect"]
    itemId: Id
    kind: EffectKind
    initiallyVisible: bool | None = None

    @model_validator(mode="after")
    def check_motion(self):
        if self.path is not None and (self.motion != "path" or self.kind == "appear"):
            raise ValueError("Use path motion with a fade-in or fade-out effect.")
        return self


Operation = Annotated[
    SetTitle | AddCanvas | AddFrame | UpdateFrame | SetHeading | AddItem | UpdateItem |
    GroupItems | UngroupItems | TranslateItems | MoveLayer | SetBackground |
    SetImage | SetMedia | LinkItem | AddConnection | UpdateConnection | DeleteConnection |
    AddSection | UpdateSection | AddStop | UpdateStop | MoveStory | ReorderStory | AddEffect | UpdateEffect | TimeEffect,
    Field(discriminator="op"),
]
Batch = Annotated[list[Operation], Field(min_length=1, max_length=100)]
operations_adapter = TypeAdapter(Batch, config=ConfigDict(strict=True, hide_input_in_errors=True))

# Frame-relative dimensions and colors mirror the defaults in model.js.
_SIZES = {"text": (200, 48), "shape": (120, 72), "circle": (72, 72),
          "arrow": (140, 54), "line": (140, 4)}
_TEXT_FIELDS = {"text", "runs", "fontFamily", "fontSize", "weight", "spacing",
                "lineHeight", "align", "valign", "italic", "underline"}
_DEFAULT_MOVE = {"bend": 0, "duration": 620}
_CONNECTION_DEFAULTS = {"weight": 4, "dash": "solid", "heads": "end", "bend": 0}


def _changes(op: Model, *extra_exclude: str) -> dict:
    patch = op.model_dump(by_alias=True, exclude_none=True,
                          exclude={"op", "id", *extra_exclude})
    if not patch:
        raise ValueError("Provide at least one field to update.")
    return patch


def _format_runs(text: str, runs: list[dict]) -> list[dict]:
    # The browser indexes strings in UTF-16 units. Do not silently split an
    # emoji in two or shift formatting to a neighbouring character.
    boundaries = {run[key] for run in runs for key in ("start", "end")}
    index = 0
    boundaries.discard(0)
    for char in text:
        if not boundaries:
            break
        index += 2 if ord(char) > 0xFFFF else 1
        boundaries.discard(index)
    if boundaries:
        raise ValueError("Text run offsets must land on UTF-16 character boundaries inside the text.")
    result = []
    previous_end, previous_style = 0, None
    for run in runs:
        start, end = run["start"], run["end"]
        if start < previous_end or end <= start:
            raise ValueError("Text runs must be nonempty, ordered and non-overlapping.")
        style = {k: True for k in ("bold", "italic", "underline") if run.get(k)}
        if run.get("color"):
            style["color"] = run["color"].lower()
        if not style:
            raise ValueError("Supply at least one mark or color per run. Use runs=[] to clear all marks.")
        if previous_end == start and style == previous_style:
            result[-1]["end"] = end
        else:
            result.append({"start": start, "end": end, **style})
        previous_end, previous_style = end, style
    return result


def _style_image(item: dict, op: SetImage) -> None:
    if item["type"] != "image":
        raise ValueError("Choose an image object for image settings.")
    if item.get("locked"):
        raise ValueError("Unlock the image in Orbit before editing it.")
    group = item.get("groupId")
    if isinstance(group, str) and group.startswith("chart-") and item["id"].startswith("plot-"):
        raise ValueError("Use edit_chart to keep chart data and artwork in sync.")

    for key in _IMAGE_FIELDS:
        if not op.reset and key not in op.model_fields_set:
            continue
        value = getattr(op, key)
        if value is None or value is False or (key in ("brightness", "contrast") and value == 100):
            item.pop(key, None)
        else:
            item[key] = value


def _item_patch(item: dict, patch: dict) -> None:
    if item.get("locked"):
        raise ValueError("Unlock the object in Orbit before editing it.")
    # charts.js reads the labels back as data. Only the chart editor can
    # redraw bars, lines and embedded donut slices to match a new series.
    group = item.get("groupId")
    if isinstance(group, str) and group.startswith("chart-") and item["id"].startswith("plot-"):
        protected = {"text", "x", "y", "w", "h", "rotation"}
        if item["id"].startswith(("plot-accent-", "plot-mark", "plot-segment")):
            protected.add("color")
        if any(patch[key] != item.get(key) for key in protected.intersection(patch)):
            raise ValueError("Use edit_chart or Orbit's chart editor to keep chart data and artwork in sync.")
    text_fields = _TEXT_FIELDS.intersection(patch)
    if item["type"] in ("image", "audio", "video"):
        text_fields.discard("text")  # The editor uses this field for alt text and media labels.
    if item["type"] != "text" and text_fields:
        raise ValueError("Text and typography require a text object.")
    if "direction" in patch and item["type"] != "arrow":
        raise ValueError("Only arrows have a direction.")
    if "color" in patch:
        if item["type"] in ("audio", "video", "image"):
            raise ValueError("Media objects have no editable color.")
        patch["color"] = patch["color"].lower()
    if "text" in patch and item.get("text") != patch["text"]:
        item.pop("runs", None)
    if "runs" in patch:
        runs = _format_runs(patch.get("text", item.get("text", "")), patch.pop("runs"))
        if runs:
            item["runs"] = runs
        else:
            item.pop("runs", None)
    item.update(patch)
    for key in ("italic", "underline", "playOnEntry", "loop", "muted"):
        if patch.get(key) is False:
            del item[key]


def visible_bounds(frame: dict, item: dict) -> tuple[float, float, float, float]:
    """World-space visible bounds, following visualBox and objectsInStop in JS."""
    angle = radians(item.get("rotation", 0))
    c, s = abs(cos(angle)), abs(sin(angle))
    w = c * item["w"] + s * item["h"]
    h = s * item["w"] + c * item["h"]
    x = item["x"] + (item["w"] - w) / 2
    y = item["y"] + (item["h"] - h) / 2
    if frame.get("free"):
        return x, y, x + w, y + h
    return (frame["x"] + max(0, x), frame["y"] + max(0, y),
            frame["x"] + min(frame["w"], x + w), frame["y"] + min(frame["h"], y + h))


def heading_ids(frame: dict) -> dict:
    """Mirror the browser's frame-local slots without creating movable items."""
    if frame.get("free"):
        return {}
    overrides = frame.get("headingIds")
    if not isinstance(overrides, dict):
        overrides = {}
    return {field: overrides[field] if identifier(overrides.get(field)) else f'heading-{field}-{frame["id"]}'
            for field in ("eyebrow", "title", "subtitle")}


def heading_targets(frames):
    return {key: (frame, {"id": key, "type": "heading"})
            for frame in frames for field, key in heading_ids(frame).items()
            if isinstance(frame.get(field), str) and frame[field].strip() and identifier(key)}


def in_view(frame: dict, item: dict, target: dict) -> bool:
    kind = target["type"]
    if item.get("type") == "heading" and kind in ("object", "region"):
        return False
    if kind == "frame":
        return frame["id"] == target["frameId"]
    if kind == "wide":
        return frame["id"] in target["frameIds"]
    if kind == "object":
        return item["id"] == target["itemId"] and frame["id"] == target["frameId"]
    if kind == "region":
        rect = target["rect"]
        left, top, right, bottom = visible_bounds(frame, item)
        return (max(left, rect["x"]) < min(right, rect["x"] + rect["w"]) and
                max(top, rect["y"]) < min(bottom, rect["y"] + rect["h"]))
    return kind == "canvas"


def _lookup(index: dict, key: str, kind: str):
    if key not in index:
        raise ValueError(f"Unknown {kind} ID '{key}'. Create it before referring to it.")
    return index[key]


class _Editor:
    """Indexes are local to one batch and point into its private deck copy."""

    def __init__(self, deck: dict):
        self.deck = deck
        self.ids = set()
        self.frames: dict[str, dict] = {}
        self.items: dict[str, tuple[dict, dict]] = {}
        self.connections: dict[str, dict] = {}
        self.story: dict[str, dict] = {}
        self.parents: dict[str, str | None] = {}
        self.edited_items = set()
        self.edited_frames = set()
        self.edited_stops = set()
        for frame in deck["frames"]:
            self.reserve(frame["id"])
            self.frames[frame["id"]] = frame
            for item in frame.setdefault("items", []):
                self.reserve(item["id"])
                self.items[item["id"]] = frame, item
        for connection in deck.setdefault("connections", []):
            self.reserve(connection["id"])
            self.connections[connection["id"]] = connection
        self.index_story(deck["story"])

    def reserve(self, key: str) -> None:
        if key in self.ids:
            raise ValueError("Duplicate ID. Choose an ID unique across the deck.")
        self.ids.add(key)

    def index_story(self, nodes: list, parent=None, depth=0) -> None:
        if depth > 12:
            raise ValueError("Story nesting exceeds 12 sections.")
        for node in nodes:
            key = node["id"]
            self.reserve(key)
            self.story[key] = node
            self.parents[key] = parent
            if node["type"] == "section":
                self.index_story(node["children"], key, depth + 1)
            elif node["type"] == "stop":
                for effect in node.get("effects", []):
                    self.reserve(effect["id"])
            else:
                raise ValueError("Unknown story entry type.")

    def regular_frame(self, key: str) -> dict:
        frame = _lookup(self.frames, key, "frame")
        if frame.get("free"):
            raise ValueError("Expected a regular frame, not the free canvas layer.")
        return frame

    def node(self, key: str, kind: str) -> dict:
        node = _lookup(self.story, key, kind)
        if node["type"] != kind:
            raise ValueError(f"Expected a {kind} ID.")
        return node

    def children(self, key: str | None) -> list:
        return self.deck["story"] if key is None else self.node(key, "section")["children"]

    def place(self, op: StoryPosition, node: dict) -> None:
        """Insert at the final position, after removing a moved node."""
        siblings = self.children(op.parentId)
        if op.id in self.story:
            parent = op.parentId
            while parent is not None:
                if parent == op.id:
                    raise ValueError("Cannot move a section into its own subtree.")
                parent = self.parents[parent]
            self.children(self.parents[op.id]).remove(node)
        else:
            self.reserve(op.id)
            self.story[op.id] = node
        if op.index is not None and op.index > len(siblings):
            raise ValueError(f"Final story index must be between 0 and {len(siblings)}.")
        siblings.insert(len(siblings) if op.index is None else op.index, node)
        self.parents[op.id] = op.parentId

    def check_target(self, target: Target) -> None:
        if isinstance(target, FrameTarget):
            self.regular_frame(target.frameId)
        elif isinstance(target, ObjectTarget):
            frame, _ = _lookup(self.items, target.itemId, "object")
            if frame["id"] != target.frameId:
                raise ValueError("The target object belongs to a different frame.")
        elif isinstance(target, WideTarget):
            if len(set(target.frameIds)) != len(target.frameIds):
                raise ValueError("Each frame in a wide view must be distinct.")
            for key in target.frameIds:
                self.regular_frame(key)

    def add_item(self, op: AddItem) -> None:
        self.reserve(op.id)
        frame = _lookup(self.frames, op.frameId, "frame")
        if op.type == "text" and not op.text:
            raise ValueError("Provide text for a new text object.")
        w, h = _SIZES[op.type]
        color = "#774ce0"
        if op.type == "text":
            surface = self.deck if frame.get("free") else frame
            if surface.get("backdrop"):
                color = background_ink(surface["backdrop"])
            else:
                color = "#ffffff" if frame.get("theme") == "violet" else "#26233e"
        item = {"id": op.id, "type": op.type, "text": "", "w": w, "h": h, "color": color}
        if op.type == "arrow":
            item["direction"] = "right"
        _item_patch(item, _changes(op, "type", "frameId"))
        self.items[op.id] = frame, item
        frame["items"].append(item)
        self.edited_items.add(op.id)

    def set_background(self, op: SetBackground) -> None:
        surface = self.deck if op.frameId is None else self.regular_frame(op.frameId)
        if op.value is None:
            surface.pop("backdrop", None)
            return
        value = op.value.model_dump()
        if isinstance(op.value, Photo):
            _, image = _lookup(self.items, value.pop("imageId"), "object")
            if image["type"] != "image" or not embedded_photo(image.get("src")):
                raise ValueError("Choose an embedded JPEG, PNG or WebP under 4.2 MB of encoded data.")
            value["src"] = image["src"]
        for key in ("color", "color2"):
            if key in value:
                value[key] = value[key].lower()
        surface["backdrop"] = value
        if op.adaptText:
            owner = surface if op.frameId else next((f for f in self.frames.values() if f.get("free")), {})
            ink = background_ink(value)
            for item in owner.get("items", []):
                if (item["type"] == "text" and not item.get("locked") and not item.get("runs")
                        and not str(item.get("groupId", "")).startswith("chart-")):
                    item["color"] = ink

    def arrange_items(self, op: GroupItems | UngroupItems | TranslateItems | MoveLayer) -> None:
        ids = op.ids if isinstance(op, (GroupItems, TranslateItems)) else [op.id]
        chosen = set(ids)
        if len(chosen) != len(ids):
            raise ValueError("Include each object ID only once.")
        pairs = [_lookup(self.items, key, "object") for key in ids]
        frame = pairs[0][0]
        if not isinstance(op, TranslateItems) and any(f is not frame for f, _ in pairs):
            raise ValueError("Choose objects in a single frame.")
        # Group IDs in old files can be reused in another frame. Always scope
        # membership to the parent, including cross-frame translations.
        groups = {(f["id"], obj["groupId"]) for f, obj in pairs if obj.get("groupId")}
        members = [obj for f, obj in self.items.values() if
                   obj["id"] in chosen or (f["id"], obj.get("groupId")) in groups]
        if any(obj.get("locked") for obj in members):
            raise ValueError("Unlock every affected object in Orbit before arranging it.")

        if isinstance(op, GroupItems):
            if groups:
                raise ValueError("Ungroup existing members before creating a new group.")
            if op.groupId.startswith("chart-") or any(o.get("groupId") == op.groupId for _, o in self.items.values()):
                raise ValueError("Use a new group ID without the reserved chart- prefix.")
            self.reserve(op.groupId)
            for obj in members:
                obj["groupId"] = op.groupId
        elif isinstance(op, UngroupItems):
            if not groups or any(group.startswith("chart-") for _, group in groups):
                raise ValueError("Choose a member of an ordinary group. Charts must remain intact.")
            for obj in members:
                obj.pop("groupId", None)
        elif isinstance(op, TranslateItems):
            for obj in members:
                for name, delta in (("x", op.dx), ("y", op.dy)):
                    value = obj[name] + delta
                    if not -10_000_000 <= value <= 10_000_000:
                        raise ValueError("The translation would exceed the canvas limits.")
                    obj[name] = value
                self.edited_items.add(obj["id"])
        else:
            # Read the current paint order. The lookup index was built before
            # this batch and may predate another layer move.
            moving = {obj["id"] for obj in members}
            block = [obj for obj in frame["items"] if obj["id"] in moving]
            others = [obj for obj in frame["items"] if obj["id"] not in moving]
            index = len(others) if op.position == "front" else 0
            if op.aboveId is not None:
                parent, anchor = _lookup(self.items, op.aboveId, "object")
                if parent is not frame or op.aboveId in moving:
                    raise ValueError("Choose a different layer in the same frame as the anchor.")
                anchor_group = anchor.get("groupId")
                index = max(i + 1 for i, obj in enumerate(others)
                            if obj is anchor or (anchor_group and obj.get("groupId") == anchor_group))
            others[index:index] = block
            frame["items"] = others

    def edit_connection(self, op: AddConnection | UpdateConnection | DeleteConnection) -> None:
        if isinstance(op, AddConnection):
            self.reserve(op.id)
            self.regular_frame(op.source)
            self.regular_frame(op.to)
            if op.source == op.to:
                raise ValueError("Connect two different frames.")
            connection = {"id": op.id, "from": op.source, "to": op.to, "label": ""}
            self.deck["connections"].append(connection)
            self.connections[op.id] = connection
        else:
            connection = _lookup(self.connections, op.id, "connection")
            if isinstance(op, DeleteConnection):
                self.deck["connections"].remove(connection)
                del self.connections[op.id]
                self.ids.remove(op.id)
                return

        patch = op.model_dump(exclude_unset=True, exclude={"op", "id", "source", "to"})
        for key, value in patch.items():
            if value is None or value == _CONNECTION_DEFAULTS.get(key):
                connection.pop(key, None)
            else:
                connection[key] = value.lower() if key == "color" else value

    def edit_stop(self, op: AddStop | UpdateStop) -> None:
        if op.target is not None:
            self.check_target(op.target)
        if isinstance(op, AddStop):
            node = {"type": "stop", "id": op.id, "notes": "", "effects": [],
                    "visibility": [], "transition": _DEFAULT_MOVE.copy()}
            self.place(op, node)
        else:
            node = self.node(op.id, "stop")
        patch = _changes(op, "parentId", "index")
        transition = patch.pop("transition", None)
        if not patch and not transition:
            raise ValueError("Provide a target, title or transition setting.")
        if transition:
            node.setdefault("transition", _DEFAULT_MOVE.copy()).update(transition)
        node.update(patch)
        self.edited_stops.add(op.id)

    def apply(self, op: Operation) -> None:
        if isinstance(op, (AddItem, UpdateItem)) and op.runs:
            self.deck["version"] = 8
        if isinstance(op, SetTitle):
            self.deck["title"] = op.title
        elif isinstance(op, (AddCanvas, AddFrame)):
            self.reserve(op.id)
            if isinstance(op, AddCanvas):
                if any(f.get("free") for f in self.frames.values()):
                    raise ValueError("This deck already has a free canvas layer.")
                frame = {"free": True, "title": "Free canvas", "subtitle": "",
                         "x": 0, "y": 0, "w": 560, "h": 320, "theme": "white"}
            else:
                frame = _changes(op)
            frame.update(id=op.id, items=[])
            self.frames[op.id] = frame
            self.deck["frames"].append(frame)
        elif isinstance(op, UpdateFrame):
            frame = self.regular_frame(op.id)
            frame.update(_changes(op))
            self.edited_frames.add(op.id)
        elif isinstance(op, SetHeading):
            frame = self.regular_frame(op.frameId)
            headings = {key: value for key, value in (frame.get("headings") or {}).items() if value}
            style = op.value.model_dump(exclude_none=True) if op.value is not None else {}
            if "color" in style:
                style["color"] = style["color"].lower()
            if style:
                headings[op.field] = style
            else:
                headings.pop(op.field, None)
            if headings:
                frame["headings"] = headings
            else:
                frame.pop("headings", None)
        elif isinstance(op, SetBackground):
            self.set_background(op)
        elif isinstance(op, AddItem):
            self.add_item(op)
        elif isinstance(op, SetImage):
            _, item = _lookup(self.items, op.id, "object")
            _style_image(item, op)
            self.edited_items.add(op.id)
        elif isinstance(op, (UpdateItem, SetMedia)):
            _, item = _lookup(self.items, op.id, "object")
            if isinstance(op, SetMedia):
                if item["type"] not in ("audio", "video"):
                    raise ValueError("Choose an audio or video object for playback settings.")
                patch = op.model_dump(exclude_unset=True, exclude={"op", "id"})
                for key in ("clipStart", "clipEnd"):
                    if key not in patch:
                        continue
                    seconds = patch.pop(key)
                    if seconds is None:
                        item.pop(key, None)
                        continue
                    rounded = int(seconds * 1000 + .5) / 1000
                    if not rounded and key == "clipStart":
                        item.pop(key, None)
                    else:
                        item[key] = rounded
                if "clipEnd" in item and item["clipEnd"] <= item.get("clipStart", 0):
                    raise ValueError("The clip end must follow the start by at least one millisecond.")
            else:
                patch = _changes(op)
            _item_patch(item, patch)
            self.edited_items.add(op.id)
        elif isinstance(op, (GroupItems, UngroupItems, TranslateItems, MoveLayer)):
            self.arrange_items(op)
        elif isinstance(op, LinkItem):
            _, item = _lookup(self.items, op.id, "object")
            if item["type"] in ("audio", "video") or item.get("href") or item.get("locked"):
                raise ValueError("Choose an unlocked non-player object without an external link.")
            self.node(op.stopId, "stop")
            item["jumpId"] = op.stopId
        elif isinstance(op, (AddConnection, UpdateConnection, DeleteConnection)):
            self.edit_connection(op)
        elif isinstance(op, AddSection):
            self.place(op, {"type": "section", "id": op.id, "title": op.title, "children": []})
        elif isinstance(op, UpdateSection):
            self.node(op.id, "section")["title"] = op.title
        elif isinstance(op, (AddStop, UpdateStop)):
            self.edit_stop(op)
        elif isinstance(op, MoveStory):
            self.place(op, _lookup(self.story, op.id, "story entry"))
        elif isinstance(op, ReorderStory):
            siblings = self.children(op.parentId)
            if len(op.ids) != len(siblings) or set(op.ids) != {node["id"] for node in siblings}:
                raise ValueError("List every direct stop and section ID exactly once. Use move_story to change parents.")
            siblings[:] = [self.story[key] for key in op.ids]
        elif isinstance(op, (TimeEffect, UpdateEffect)):
            stop = self.node(op.stopId, "stop")
            target = next((e for e in stop.get("effects", []) if e["id"] == op.id), None)
            if not target:
                raise ValueError("Choose an effect in the specified stop.")
            patch = _changes(op, "stopId")
            target.update(patch)
            if "path" in patch and (target.get("motion") != "path" or target["kind"] == "appear"):
                raise ValueError("Use path motion with a fade-in or fade-out effect.")
            if target["kind"] == "appear" and target.get("motion") == "path":
                target.pop("motion")
            if target.get("motion") != "path" and ("motion" in patch or "kind" in patch):
                target.pop("path", None)
        elif isinstance(op, AddEffect):
            self.reserve(op.id)
            stop = self.node(op.stopId, "stop")
            if op.itemId not in self.items:
                _lookup(heading_targets(self.frames.values()), op.itemId, "object")
            stop.setdefault("effects", []).append({"id": op.id, **_changes(op, "stopId", "initiallyVisible")})
            if op.initiallyVisible is not None:
                visibility = stop.setdefault("visibility", [])
                visibility[:] = [v for v in visibility if v["itemId"] != op.itemId]
                visibility.append({"itemId": op.itemId, "visible": op.initiallyVisible})
            self.edited_stops.add(op.stopId)

    def check_layout(self) -> None:
        # Validate geometry only after the whole batch. A frame and the items
        # inside it can move or resize together. Preserve unrelated legacy gaps.
        for key, (frame, item) in self.items.items():
            if key in self.edited_items or frame["id"] in self.edited_frames:
                left, top, right, bottom = visible_bounds(frame, item)
                if left >= right or top >= bottom:
                    raise ValueError("An object is entirely outside its frame. Use frame-local coordinates.")
        headings = heading_targets(self.frames.values())
        for key, node in self.story.items():
            if node["type"] == "section":
                parent, depth = key, 0
                while parent is not None:
                    depth += 1
                    if depth > 12:
                        raise ValueError("Story nesting exceeds 12 sections.")
                    parent = self.parents[parent]
                continue
            for effect in node.get("effects", []):
                pair = self.items.get(effect["itemId"]) or headings.get(effect["itemId"])
                if (key in self.edited_stops or effect["itemId"] in self.edited_items or
                        (pair and pair[0]["id"] in self.edited_frames)):
                    if pair is None or not in_view(*pair, node["target"]):
                        raise ValueError("An effect must target an object in its stop's view.")


def place_photo(deck: dict, target: PhotoTarget, image: dict) -> dict:
    """Use a decoded library image. Raw sources are never accepted as tool arguments."""
    if type(deck.get("version")) is not int or deck["version"] not in (7, 8):
        raise ValueError("Open the deck in Orbit and export version 7 or 8 before editing.")
    try:
        editor = _Editor(deepcopy(deck))
        if isinstance(target, NewPhoto):
            editor.reserve(target.id)
            frame = _lookup(editor.frames, target.frameId, "frame")
            h = target.h if target.h is not None else max(1, round(target.w * image["height"] / image["width"], 3))
            if h > 100_000:
                raise ValueError("The scaled image is too tall. Reduce the width or set h.")
            item = {"id": target.id, "type": "image", "x": target.x, "y": target.y,
                    "w": target.w, "h": h, "color": "#d8d1ee"}
            frame["items"].append(item)
            editor.items[target.id] = (frame, item)
        else:
            _, item = _lookup(editor.items, target.id, "object")
            if item.get("type") != "image":
                raise ValueError("Choose an image to replace.")
            if item.get("locked") or (item.get("groupId") or "").startswith("chart-"):
                raise ValueError("Choose an unlocked photo outside of a chart.")
        item.update(src=image["src"], text=target.alt)
        editor.edited_items.add(target.id)
        editor.check_layout()
        return editor.deck
    except (KeyError, TypeError, AttributeError, RecursionError, OverflowError) as exc:
        raise ValueError("Invalid source deck. Re-export it from Orbit before editing.") from exc


def apply_operations(deck: dict, operations: list[Operation]) -> dict:
    """Edit a private copy. Any failure discards the entire batch."""
    if not isinstance(deck, dict) or type(deck.get("version")) is not int or deck["version"] not in (7, 8):
        raise ValueError("Open the deck in Orbit and export version 7 or 8 before editing.")
    batch = operations_adapter.validate_python(operations)
    try:
        editor = _Editor(deepcopy(deck))
        for index, op in enumerate(batch, 1):
            try:
                editor.apply(op)
            except ValueError as exc:
                raise ValueError(f"Operation {index} ({op.op}): {exc}") from exc
        editor.check_layout()
        return editor.deck
    except (KeyError, TypeError, AttributeError, RecursionError, OverflowError) as exc:
        raise ValueError("Invalid source deck. Re-export it from Orbit before editing.") from exc
