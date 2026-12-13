"""Optional local chart tools. Share the browser's chart layout engine via Node."""
from __future__ import annotations

from copy import deepcopy
import re
from typing import Annotated, Literal

from pydantic import Field, StringConstraints, field_validator, model_validator

from .native import available as chart_available, generate as _generate
from .operations import Color, Model, _browser_length, visible_bounds
from .views import walk


_SINGLE_LINE = StringConstraints(strip_whitespace=True, min_length=1, pattern=r"^[^\x00-\x1f]+$")


class ChartRow(Model):
    label: Annotated[str, _SINGLE_LINE, Field(max_length=24), _browser_length(24)]
    value: float = Field(gt=-1e9, lt=1e9, description="Up to 9 digits and 4 decimal places.")

    @field_validator("value")
    @classmethod
    def precision(cls, value):
        if round(value, 4) != value:
            raise ValueError("Use up to four decimal places.")
        return value


class ChartSpec(Model):
    """Single data series. Donuts need nonnegative values and a positive total."""

    type: Literal["bar", "line", "donut"]
    title: Annotated[str, _SINGLE_LINE, Field(max_length=48), _browser_length(48)]
    rows: list[ChartRow] = Field(min_length=2, max_length=10)
    color: Color = "#6447db"

    @model_validator(mode="after")
    def check_donut(self):
        if self.type == "donut" and (any(row.value < 0 for row in self.rows)
                                     or not any(row.value for row in self.rows)):
            raise ValueError("Use nonnegative values with a positive total for donuts.")
        return self


def _group(deck, group_id):
    if not isinstance(group_id, str) or not re.fullmatch(r"chart-[a-zA-Z0-9_-]{1,122}", group_id):
        raise ValueError("Use a chart group ID from inspect_frame.")
    matches = [(frame, item) for frame in deck["frames"] for item in frame.get("items", [])
               if item.get("groupId") == group_id]
    if not matches or len(matches) > 48 or len({f["id"] for f, _ in matches}) != 1:
        raise ValueError("Unknown or ambiguous chart group. Check inspect_frame.")
    # Only small, public fields cross the subprocess boundary. Keep notes,
    # links, formatting, images, drawing paths and unrelated objects in Python.
    data = []
    for _, item in matches:
        if not item["id"].startswith("plot-") or item["type"] in ("audio", "video"):
            raise ValueError("This is not a chart group.")
        part = {key: item[key] for key in ("id", "groupId", "x", "y", "w", "h")}
        for key in ("color", "text"):
            value = item.get(key, "")
            if not isinstance(value, str) or len(value) > 128:
                raise ValueError("Invalid chart text or color.")
            part[key] = value
        if type(item.get("rotation")) in (float, int):
            part["rotation"] = item["rotation"]
        data.append(part)
    return matches[0][0], data


def read_chart(deck: dict, group_id: str) -> dict:
    """Return one chart specification without links, media or private fields."""
    frame, previous = _group(deck, group_id)
    spec = ChartSpec.model_validate(_generate(previous=previous)["spec"])
    return {"group_id": group_id, "frame_id": frame["id"], "spec": spec.model_dump()}


def _origin(deck):
    boxes = []
    for frame in deck["frames"]:
        if frame.get("free"):
            boxes.extend(visible_bounds(frame, item) for item in frame.get("items", []))
        else:
            boxes.append((frame["x"], frame["y"], frame["x"] + frame["w"], frame["y"] + frame["h"]))
    x = max((box[2] for box in boxes), default=-100) + 100
    y = min((box[1] for box in boxes), default=0)
    if max(abs(x), abs(y)) > 1e7:
        raise ValueError("Move the canvas contents closer to the origin before adding a chart.")
    return {"x": x, "y": y}


def build_chart(deck: dict, spec: ChartSpec, group_id: str | None = None) -> dict:
    """Append a chart frame and stop, or redraw one group in a private deck copy."""
    data = ChartSpec.model_validate(spec).model_dump()
    result = deepcopy(deck)
    if group_id is None:
        created = _generate(previous=[], spec=data, origin=_origin(result))
        result["frames"].append(created["frame"])
        result["story"].append(created["stop"])
        return result

    frame, previous = _group(result, group_id)
    original = {item["id"]: item for item in frame["items"] if item.get("groupId") == group_id}
    if any(item.get("locked") for item in original.values()):
        raise ValueError("Unlock the chart in Orbit before editing.")
    generated = _generate(previous=previous, spec=data)
    items = generated["items"]
    removed = original.keys() - {item["id"] for item in items}
    for node, _, _ in walk(result["story"]):
        if node["type"] != "stop":
            continue
        target = node["target"]
        if target.get("itemId") in removed or any(
                entry.get("itemId") in removed for key in ("effects", "visibility") for entry in node.get(key, [])):
            raise ValueError("A story stop or animation uses a chart part that would disappear.")
        if (node.get("automatic") and target == {"type": "frame", "frameId": frame["id"]}
                and node.get("title") == generated["oldTitle"]):
            node["title"] = data["title"]
    for item in items:
        old = original.get(item["id"], {})
        for key in ("opacity", "href", "jumpId"):
            if key in old:
                item[key] = old[key]
        if old.get("runs") and old.get("text") == item.get("text"):
            item["runs"] = old["runs"]
    first = next(i for i, item in enumerate(frame["items"]) if item["id"] in original)
    frame["items"] = [item for item in frame["items"] if item["id"] not in original]
    frame["items"][first:first] = items
    return result
