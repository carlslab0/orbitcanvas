"""MCP charts use the editor model without exposing notes, media or shell options."""
from copy import deepcopy
import json
import subprocess
import unittest
from unittest.mock import patch

try:
    from orbit_mcp import native
    from orbit_mcp.charts import ChartSpec, build_chart, chart_available, read_chart
    from orbit_mcp.operations import apply_operations
    from orbit_mcp.reuse import insert_layout
    from orbit_mcp.storage import encode
except ModuleNotFoundError as error:
    if error.name != "pydantic":
        raise
    raise unittest.SkipTest("The optional MCP dependencies are not installed.") from error

if __package__:
    from .test_operations import parse_with_browser_model
else:
    from test_operations import parse_with_browser_model


BLANK = dict(version=8, title="Charts", frames=[], story=[], connections=[])
ROWS = [{"label": "East", "value": 14}, {"label": "West", "value": 27.1234}]
SPEC = dict(type="bar", title="Visits", rows=ROWS)


def role(deck, name):
    return next(i for i in deck["frames"][-1]["items"] if i["id"].startswith("plot-" + name + "-"))


class ChartInputTests(unittest.TestCase):
    def test_strict_schema(self):
        for fields in [dict(type="pie"), dict(title=" "), dict(title="🚀" * 25),
                       dict(color="#zzzzzz"), dict(rows=ROWS[:1]), dict(rows=ROWS * 6),
                       dict(rows=[ROWS[0], dict(label="x" * 25, value=4)]),
                       dict(type="donut", rows=[ROWS[0], dict(label="No", value=-1)]),
                       dict(type="donut", rows=[dict(label="A", value=0)] * 2),
                       dict(executable="/tmp/chart-tool")]:
            with self.subTest(fields=fields), self.assertRaises(ValueError):
                ChartSpec.model_validate({**SPEC, **fields})
        for raw in [1.77777, float("nan"), float("inf"), True, -1e9, "42", "=1+2"]:
            with self.subTest(raw=raw), self.assertRaises(ValueError):
                ChartSpec.model_validate({**SPEC, "rows": [ROWS[0], dict(label="East", value=raw)]})

    def test_unavailable_runtime(self):
        with patch.object(native, "_command", return_value=None):
            self.assertFalse(chart_available())
            with self.assertRaisesRegex(ValueError, "Node.js"):
                build_chart(BLANK, ChartSpec(**SPEC))

    def test_comparisons_require_complete_named_series(self):
        names = ["East", "West"]
        row = dict(label="Q1", value=[12, 4])
        multi = {**SPEC, "series": names, "rows": [row, {"label": "Q2", "value": [-8, 1]}]}
        for fields in [dict(type="donut"), dict(series=None), dict(series=["North"]),
                       dict(series=["East", "east"]), dict(series=["North", "X" * 17]),
                       dict(series=["A", "B", "C", "D"]), dict(rows=ROWS),
                       dict(rows=[row, {"label": "Q2", "value": [7, 8, 9]}]),
                       dict(rows=[row, {"label": "Q2", "value": [None, 4]}]),
                       dict(rows=[row, {"label": "Q2", "value": [7.00001, 4]}])]:
            with self.subTest(fields=fields), self.assertRaises(ValueError):
                ChartSpec.model_validate({**multi, **fields})


@unittest.skipUnless(chart_available(), "Node.js 22.7+ required for native charts.")
class ChartTests(unittest.TestCase):
    def test_native_round_trips(self):
        deck = BLANK
        for kind in ("bar", "line", "donut"):
            with self.subTest(kind=kind):
                spec = ChartSpec(**{**SPEC, "type": kind})
                deck = build_chart(deck, spec)
                group = role(deck, "card")["groupId"]
                self.assertEqual(read_chart(deck, group), dict(group_id=group,
                                 frame_id=deck["frames"][-1]["id"], spec=spec.model_dump(exclude_none=True)))
                self.assertEqual(deck["story"][-1]["target"]["frameId"], deck["frames"][-1]["id"])
                self.assertEqual(deck, parse_with_browser_model(deck))
                encode(deck)
        self.assertEqual([frame["x"] for frame in deck["frames"]], [0, 900, 1800])
        self.assertEqual(role(deck, "ring")["type"], "image")
        self.assertEqual(BLANK["frames"], [])

    def test_grouped_bar_and_line_edits_keep_first_series_targets(self):
        rows = [dict(label=f"Site {i}", value=[i * 3, 5 - i, i / 10]) for i in range(10)]
        for kind in ("bar", "line"):
            spec = ChartSpec(type=kind, title="Visits", rows=rows, series=["East", "West", "Central"])
            deck = build_chart(BLANK, spec)
            group = role(deck, "card")["groupId"]
            original = role(deck, "value1")["id"]
            self.assertEqual(deck, parse_with_browser_model(deck))
            self.assertEqual(read_chart(deck, group)["spec"], spec.model_dump())
            self.assertEqual(role(deck, "value29")["text"], "0.9")
            self.assertEqual(role(deck, "series2")["text"], "Central")
            for j in range(3):
                self.assertEqual(role(deck, "key" + str(j))["color"], role(deck, "mark" + str(j * 10 + 1))["color"])
            changed = ChartSpec(type="line", title="Revised", series=["Old", "New"],
                                rows=[dict(label="A", value=[1, 2]), dict(label="B", value=[4, 3])])
            edited = build_chart(deck, changed, group)
            self.assertEqual(read_chart(edited, group)["spec"], changed.model_dump())
            self.assertEqual(role(edited, "value1")["id"], original)
            self.assertEqual(len(edited["story"]), 1)
            legacy = build_chart(edited, ChartSpec(**SPEC), group)
            self.assertNotIn("series", read_chart(legacy, group)["spec"])
            self.assertEqual(role(legacy, "value1")["id"], original)
            expanded = build_chart(legacy, spec, group)
            self.assertEqual(role(expanded, "value1")["id"], original)
            self.assertEqual(expanded, parse_with_browser_model(expanded))

    def test_edit_preserves_objects_runs_and_story(self):
        deck = build_chart(BLANK, ChartSpec(**SPEC))
        card = role(deck, "card")
        label = role(deck, "label0")
        frame = deck["frames"][0]
        stop = deck["story"][0]
        stop["notes"] = "Keep this private"
        card.update(x=15, y=22, w=400, h=225, rotation=12, opacity=85)
        marks = [{"start": 0, "end": 2, "bold": True}]
        deck = apply_operations(deck, [
            dict(op="add_item", id="external", frameId=frame["id"], type="text",
                 x=40, y=20, text="Existing text", runs=marks),
            dict(op="update_item", id=label["id"], runs=marks),
            dict(op="link_item", id=label["id"], stopId=stop["id"]),
            dict(op="add_stop", id="zoom", target=dict(type="object", frameId=frame["id"], itemId=card["id"])),
            dict(op="add_effect", id="show", stopId="zoom", itemId=card["id"], kind="appear"),
        ])
        before = deepcopy(deck)
        spec = ChartSpec(type="line", title="Visitors", color="#aa2784", rows=ROWS)
        updated = build_chart(deck, spec, card["groupId"])
        self.assertEqual(deck, before)
        self.assertEqual(updated["story"][0]["title"], spec.title)
        self.assertEqual(updated["story"][0]["notes"], stop["notes"])
        self.assertEqual(updated["story"][1], deck["story"][1])
        for key in ("id", "groupId", "x", "y", "w", "h", "rotation", "opacity"):
            self.assertEqual(role(updated, "card")[key], card[key])
        self.assertEqual(role(updated, "label0")["runs"], marks)
        self.assertEqual(role(updated, "label0")["jumpId"], stop["id"])
        self.assertEqual(updated["frames"][0]["items"][-1], deck["frames"][0]["items"][-1])
        self.assertEqual(updated, parse_with_browser_model(updated))

    def test_reused_comparison_is_independently_editable(self):
        spec = ChartSpec(type="line", title="Plan", series=["East", "West", "Central"],
                         rows=[dict(label="Q1", value=[4, 3, 10]), dict(label="Q2", value=[8, -2, 9])])
        deck = build_chart(BLANK, spec)
        original_group = role(deck, "card")["groupId"]
        copied = insert_layout(deck, deck, deck["frames"][0]["id"])
        group = role(copied, "card")["groupId"]
        self.assertNotEqual(group, original_group)
        self.assertEqual(read_chart(copied, group)["spec"], spec.model_dump())
        changed = build_chart(copied, ChartSpec(**SPEC), group)
        self.assertEqual(read_chart(changed, original_group)["spec"], spec.model_dump())
        self.assertEqual(read_chart(changed, group)["spec"]["rows"], ROWS)

    def test_guard_locks_unknown_groups_and_references(self):
        deck = build_chart(BLANK, ChartSpec(**{**SPEC, "type": "donut"}))
        ring = role(deck, "ring")
        group = ring["groupId"]
        with self.assertRaisesRegex(ValueError, "Unknown"):
            read_chart(deck, "chart-unknown")
        ring["locked"] = True
        with self.assertRaisesRegex(ValueError, "Unlock"):
            build_chart(deck, ChartSpec(**SPEC), group)
        del ring["locked"]
        stop = deck["story"].pop()
        stop["visibility"].append({"itemId": ring["id"], "visible": False})
        deck["story"].append(dict(id="section", type="section", title="Zoom", children=[stop]))
        with self.assertRaisesRegex(ValueError, "disappear"):
            build_chart(deck, ChartSpec(**SPEC), group)
        self.assertEqual(role(deck, "ring"), ring)

    def test_worker_input_is_minimal_and_data_only(self):
        deck = build_chart(BLANK, ChartSpec(**{**SPEC, "type": "donut"}))
        deck["story"][0]["notes"] = "NO-NOTES"
        role(deck, "title")["href"] = "https://example.com/NO-LINK"
        frame = deck["frames"][0]
        frame["items"].append(dict(id="clip", type="video", src="NO-VIDEO", x=1, y=1, w=50, h=20))
        group = role(deck, "card")["groupId"]
        spec = ChartSpec(**{**SPEC, "title": "--help $(literal) 🚀"})
        with patch.object(native.subprocess, "run", wraps=subprocess.run) as run:
            updated = build_chart(deck, spec, group)
            read = read_chart(updated, group)
        self.assertEqual(read["spec"]["title"], spec.title)
        self.assertEqual(role(updated, "title")["href"], role(deck, "title")["href"])
        self.assertEqual(run.call_count, 2)
        for args, kwargs in run.call_args_list:
            self.assertEqual(kwargs["env"], {})
            self.assertFalse(kwargs.get("shell"))
            self.assertEqual(args[0], native._command())
            data = json.dumps(json.loads(kwargs["input"]))
            for secret in ["NO-NOTES", "NO-LINK", "NO-VIDEO", "data:image"]:
                self.assertNotIn(secret, data)
                self.assertNotIn(secret, json.dumps(read))
