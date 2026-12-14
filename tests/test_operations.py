"""MCP mutations must survive Orbit's real browser-side parser and playback math."""

from copy import deepcopy
import json
from pathlib import Path
import shutil
import subprocess
import unittest

try:
    from orbit_mcp.operations import apply_operations, operations_adapter
except ModuleNotFoundError as error:
    if error.name != "pydantic":
        raise
    raise unittest.SkipTest("The optional MCP dependencies are not installed.") from error


ROOT = Path(__file__).resolve().parents[1]
BLANK = dict(version=8, title="Blank", frames=[], story=[], connections=[])
INTRO = dict(op="add_frame", id="intro", x=0, y=0, theme="violet")
LABEL = dict(op="add_item", id="label", frameId="intro", type="text", x=10, y=10, text="Orbit")
OPEN = dict(op="add_stop", id="open", target=dict(type="frame", frameId="intro"))
EFFECT = dict(op="add_effect", id="fx", stopId="open", itemId="label", kind="fade-in")


def parse_with_browser_model(deck):
    if not shutil.which("node"):
        raise unittest.SkipTest("Node required to run the real editor model.")
    source = """
      import {readFileSync} from 'node:fs';
      import {parseDeck} from './model.js';
      import {storySteps, viewForStop} from './story.js';
      import {timelineForStop} from './animation.js';
      const deck = parseDeck(readFileSync(0, 'utf8'));
      for (const step of storySteps(deck)) {
        if (!viewForStop(deck, step)) throw Error('Missing stop target');
        if (timelineForStop(deck, step).effects.length !== step.effects.length)
          throw Error('Unplayable object effect');
      }
      console.log(JSON.stringify(deck));
    """
    result = subprocess.run(
        ["node", "--input-type=module", "-e", source],
        cwd=ROOT, text=True, input=json.dumps(deck), capture_output=True, timeout=15,
    )
    if result.returncode:
        raise AssertionError(result.stderr)
    return json.loads(result.stdout)


class OperationTests(unittest.TestCase):
    def test_timing_and_cloning(self):
        from orbit_mcp.reuse import insert_layout
        from collab import audience_deck
        timing = dict(op="time_effect", id="fx", stopId="open", duration=720, delay=130, motion="pop")
        doc = apply_operations(BLANK, [INTRO, LABEL, OPEN, {**EFFECT,"motion":"rise"},timing])
        parsed = parse_with_browser_model(doc)
        for deck in (parsed,audience_deck(parsed),insert_layout(BLANK,parsed,'intro')):
            effect = deck['story'][0]['effects'][0]
            self.assertEqual((effect['duration'],effect['delay'],effect['motion']),(720,130,'pop'))
        with self.assertRaises(ValueError):
            apply_operations(doc,[{**timing,'id':'missing'}])
        with self.assertRaises(ValueError):
            apply_operations(doc,[{**timing,'delay':-1}])

    def test_grouped_layers_through_browser(self):
        circle = dict(op="add_item", type="circle", frameId="intro", id="dot", x=44, y=120)
        arrow = dict(circle, type="arrow", id="arrow", x=150)
        build = [INTRO, LABEL, circle, arrow, OPEN, EFFECT]
        deck = apply_operations(BLANK, build + [
            dict(op="move_layer", id="label", position="front"),
            dict(op="group_items", ids=["label", "arrow"], groupId="marks"),
            dict(op="translate_items", ids=["arrow", "label"], dx=-2, dy=11),
            dict(op="move_layer", id="label", position="back"),
        ])
        result = parse_with_browser_model(deck)
        items = result["frames"][0]["items"]
        self.assertEqual(["arrow","label","dot"], [item["id"] for item in items])
        self.assertEqual([148,8,44], [item["x"] for item in items])
        self.assertEqual([131,21,120], [item["y"] for item in items])
        self.assertEqual(["marks","marks",None], [item.get("groupId") for item in items])
        self.assertEqual(result["story"][0]["effects"][0]["itemId"], "label")
        changed = apply_operations(result, [
            dict(op="move_layer", id="arrow", position="above", aboveId="dot"),
            dict(op="ungroup_items", id="label"),
        ])
        items = changed["frames"][0]["items"]
        self.assertEqual(["dot","arrow","label"], [item["id"] for item in items])
        self.assertTrue(all("groupId" not in item for item in items))

    def test_invalid_layer_edits_rollback(self):
        deck = apply_operations(BLANK, [INTRO, LABEL, dict(LABEL, id="b"),
            dict(INTRO, id="next"),dict(LABEL, id="elsewhere", frameId="next")])
        group = dict(op="group_items", ids=["label","b"], groupId="pair")
        for op in [dict(group, ids=["label","label"]), dict(group, ids=["label","elsewhere"]),
                   dict(group, groupId="chart-forbidden"), dict(group, groupId="b"),
                   dict(op="move_layer", id="label", position="above", aboveId="elsewhere"),
                   dict(op="move_layer", id="label", position="above"),
                   dict(op="move_layer", id="label", position="front", aboveId="b"),
                   dict(op="translate_items", ids=["label"], dx=800, dy=0)]:
            with self.subTest(op=op), self.assertRaises(ValueError):
                apply_operations(deck, [dict(op="set_title", title="Failed"), op])
        self.assertEqual(deck["title"], "Blank")
        deck = apply_operations(deck, [group])
        with self.assertRaises(ValueError):
            apply_operations(deck, [dict(op="move_layer", id="label", position="above", aboveId="b")])
        deck["frames"][0]["items"][0]["locked"] = True
        for op in [dict(op="translate_items", ids=["b","elsewhere"], dx=18, dy=18),
                   dict(op="move_layer", id="b", position="back"),dict(op="ungroup_items", id="b")]:
            with self.subTest(op=op), self.assertRaisesRegex(ValueError, "Unlock"):
                apply_operations(deck, [op])
        self.assertEqual(deck["frames"][1]["items"][0]["x"], 10)

    def test_build_story_and_round_trip(self):
        operations = [
            dict(op="set_title", title="A launch plan"),
            INTRO, LABEL,
            dict(op="add_frame", id="end", x=700, y=0, illustration="signal", eyebrow="FINISH"),
            dict(op="add_canvas", id="loose"),
            dict(op="add_item", frameId="loose", id="path", type="arrow", direction="up",
                 color="#AABBCC", rotation=90, x=-100, y=-30),
            dict(op="add_item", frameId="end", id="dot", type="circle", x=200, y=100),
            dict(op="add_connection", id="line", **{"from": "intro"}, to="end", label="Then"),
            dict(op="add_section", id="act", title="Act"),
            dict(op="add_stop", id="map", target=dict(type="canvas")),
            {**OPEN, "parentId": "act", "transition": dict(duration=1500, bend=45, travel="custom", pullback=70, easing="smooth")},
            dict(op="add_stop", id="detail", parentId="act",
                 target=dict(type="object", frameId="end", itemId="dot")),
            dict(op="add_stop", id="both", target=dict(type="wide", frameIds=["intro", "end"])),
            dict(op="add_stop", id="cut", target=dict(type="region", rect=dict(x=-50, y=-80, w=70, h=90))),
            dict(op="link_item", id="label", stopId="detail"),
            {**EFFECT, "initiallyVisible": False},
            {**EFFECT, "id": "fx2", "kind": "fade-out"},
            {**EFFECT, "id": "zoom", "stopId": "detail", "itemId": "dot"},
            {**EFFECT, "id": "motion", "stopId": "cut", "itemId": "path"},
            dict(op="move_story", id="map", index=0),
            dict(op="update_stop", id="open", transition={"duration": 900}, title="Hello"),
            dict(op="update_section", id="act", title="The pitch"),
            dict(op="update_item", id="label", italic=True, fontFamily="Georgia", fontSize=26),
            dict(op="update_frame", id="end", w=700, x=600, theme="aqua", title="Final"),
        ]
        parsed = operations_adapter.validate_json(json.dumps(operations))
        deck = apply_operations(BLANK, parsed)
        self.assertEqual(BLANK["frames"], [])
        self.assertEqual(deck["story"][0]["id"], "map")
        start = deck["story"][1]["children"][0]
        self.assertEqual(start["transition"], {"duration": 900, "bend": 45, "travel": "custom",
                                               "pullback": 70, "easing": "smooth"})
        self.assertEqual(start["visibility"], [{"itemId": "label", "visible": False}])
        self.assertEqual(deck["frames"][0]["items"][0]["jumpId"], "detail")
        self.assertEqual(deck["connections"][0]["from"], "intro")
        self.assertEqual(deck, parse_with_browser_model(deck))

    def test_mixed_text_updates_and_v7_upgrade(self):
        operations = [
            {"op": "add_frame", "id": "sky", "x": 0, "y": 0, "theme": "violet"},
            {"op": "add_item", "id": "mission", "frameId": "sky", "type": "text",
             "x": 35, "y": 110, "w": 490, "h": 80, "text": "🚀 Launch day",
             "fontSize": 40, "runs": [{"start": 3, "end": 9, "bold": True, "color": "#AAFFCC"},
                                     {"start": 10, "end": 13, "italic": True}]},
            {"op": "add_stop", "id": "start", "target": {"type": "frame", "frameId": "sky"}},
            {"op": "add_effect", "id": "reveal", "stopId": "start", "itemId": "mission", "kind": "appear"},
        ]
        deck = apply_operations({**BLANK, "version": 7}, operations)
        self.assertEqual(deck["version"], 8)
        self.assertEqual(deck, parse_with_browser_model(deck))
        update = dict(op="update_item", id="mission")
        for patch, count in [
            (dict(x=80), 2), (dict(text="🚀 Launch day"), 2), (dict(text="Lift off"), 0),
            (dict(runs=[]), 0), (dict(text="New", runs=[dict(start=0, end=3, underline=True)]), 1),
            (dict(runs=[dict(start=0, end=2, bold=True), dict(start=2, end=9, bold=True)]), 1)
        ]:
            changed = apply_operations(deck, [{**update, **patch}])
            self.assertEqual(len(changed["frames"][0]["items"][0].get("runs", [])), count)
            self.assertEqual(changed, parse_with_browser_model(changed))
        for runs in [
            [dict(start=0, end=1, bold=True)], [dict(start=2, end=1, bold=True)],
            [dict(start=0, end=2)], [dict(start=3, end=14, italic=True)],
            [dict(start=0, end=4, color="#000000"), dict(start=3, end=7, bold=True)],
        ]:
            with self.subTest(runs=runs), self.assertRaises(ValueError):
                apply_operations(deck, [{**update, "runs": runs}])

    def test_v7_and_private_fields_survive(self):
        deck = apply_operations({**BLANK, "version": 7}, [INTRO, LABEL, OPEN])
        deck["story"][0]["notes"] = "Private"
        frame = deck["frames"][0]
        frame["items"].append(dict(id="clip", type="video", src="data:video/mp4;base64,QQ==",
                                   x=0, y=0, w=100, h=60))
        before = deepcopy(deck)
        updated = apply_operations(deck, [dict(op="update_item", id="label", text="Launch"),
                                          dict(op="update_item", id="clip", x=70)])
        self.assertEqual(updated["version"], 7)
        self.assertEqual(updated["story"][0]["notes"], "Private")
        self.assertEqual(updated["frames"][0]["items"][1]["src"], frame["items"][1]["src"])
        updated["story"][0]["title"] = "Elsewhere"
        self.assertEqual(deck, before)

    def test_invalid_operation_cannot_partially_commit(self):
        deck = apply_operations(BLANK, [INTRO, LABEL, OPEN])
        before = deepcopy(deck)
        for invalid in (
            {**LABEL, "id": "intro"}, {**INTRO, "id": "open"}, {**EFFECT, "id": "label"},
            {**LABEL, "id": "missing", "frameId": "missing"},
            dict(op="update_item", id="label", direction="left"),
            dict(op="link_item", id="label", stopId="intro"),
            dict(op="update_item", id="label", y=-300),
            dict(op="update_frame", id="intro", w=5),
            dict(op="update_stop", id="open", target=dict(type="wide", frameIds=["intro", "intro"])),
            dict(op="update_stop", id="open", target=dict(type="object", frameId="other", itemId="label")),
            dict(op="move_story", id="open", index=2),
            dict(op="add_connection", id="c", **{"from": "intro"}, to="intro"),
        ):
            with self.subTest(operation=invalid), self.assertRaises(ValueError):
                apply_operations(deck, [dict(op="set_title", title="Changed"), invalid])
            self.assertEqual(deck, before)

    def test_reject_arbitrary_fields_and_out_of_contract_values(self):
        for invalid in (
            {**OPEN, "notes": "private"}, {**LABEL, "href": "https://example.org"},
            {**LABEL, "src": "file:data"}, {**LABEL, "type": "video"},
            {**INTRO, "id": "not/valid"}, {**INTRO, "id": "x" * 129},
            {**OPEN, "title": "🌳" * 81},
            {**INTRO, "x": "2"}, {**INTRO, "x": True}, {**INTRO, "w": 0},
            {**INTRO, "x": float("nan")}, {**LABEL, "opacity": -2},
            {**OPEN, "transition": {"duration": 4100}},
            {**OPEN, "transition": {"travel": "jump"}},
            {**OPEN, "transition": {"pullback": 100}},
            {**OPEN, "transition": {"easing": "foo"}}, {**EFFECT, "kind": "unknown"},
            dict(op="reorder_story", ids=["one"]),
            dict(op="reorder_story", ids=["one", "two"], notes="private text"),
            dict(op="reorder_story", ids=["one", "not/valid"]),
            dict(op="delete_item", id="label"),
        ):
            with self.subTest(operation=invalid), self.assertRaises(ValueError):
                operations_adapter.validate_python([invalid])
        for batch in ([], [INTRO] * 101):
            with self.assertRaises(ValueError):
                operations_adapter.validate_python(batch)

    def test_sparse_legacy_lists_and_validation_messages(self):
        deck = dict(version=7, title="Example", frames=[dict(id="intro", x=0, y=0, w=480, h=320)], story=[])
        result = apply_operations(deck, [LABEL, OPEN])
        self.assertEqual(result["frames"][0]["items"][0]["text"], "Orbit")
        self.assertEqual(result["connections"], [])
        self.assertNotIn("connections", deck)
        with self.assertRaises(ValueError) as failure:
            apply_operations(deck, [{**OPEN, "notes": "private text"}])
        self.assertNotIn("private text", str(failure.exception))

    def test_sections_and_canvas_constraints(self):
        section = dict(op="add_section", title="Topics", id="a")
        deck = apply_operations(BLANK, [section, {**section, "id": "b", "parentId": "a"},
                                        dict(op="add_canvas", id="canvas")])
        for invalid in (
            dict(op="move_story", id="a", parentId="b"),
            dict(op="add_canvas", id="second"),
            dict(op="update_frame", id="canvas", x=3),
            dict(op="add_stop", id="s", target=dict(type="frame", frameId="canvas")),
        ):
            with self.subTest(operation=invalid), self.assertRaises(ValueError):
                apply_operations(deck, [invalid])
        deep = [{**section, "id": f"s{i}", "parentId": f"s{i-1}" if i else None} for i in range(13)]
        apply_operations(deck, deep[:12])
        with self.assertRaisesRegex(ValueError, "12"):
            apply_operations(deck, deep)

    def test_reorder_story_round_trip_and_inverse(self):
        deck = apply_operations(BLANK, [
            INTRO, LABEL, dict(op="add_section", id="act", title="Act"),
            {**OPEN, "parentId": "act", "transition": {"duration": 900, "bend": -40}},
            {**EFFECT, "initiallyVisible": False},
            dict(op="add_section", id="topic", parentId="act", title="Topic"),
            {**OPEN, "id": "detail", "parentId": "topic"},
            dict(op="add_stop", id="map", target={"type": "canvas"}),
            dict(op="link_item", id="label", stopId="detail"),
        ])
        deck["story"][0]["children"][0]["notes"] = "Private rehearsal cue"
        changed = apply_operations(deck, [
            dict(op="reorder_story", ids=["map", "act"]),
            dict(op="reorder_story", parentId="act", ids=["topic", "open"]),
        ])
        self.assertEqual(changed["story"][0], deck["story"][1])
        self.assertEqual(changed["story"][1]["children"], deck["story"][0]["children"][::-1])
        self.assertEqual(changed, parse_with_browser_model(changed))
        restored = apply_operations(changed, [
            dict(op="reorder_story", parentId="act", ids=["open", "topic"]),
            dict(op="reorder_story", ids=["act", "map"]),
        ])
        self.assertEqual(restored, deck)

    def test_reorder_story_requires_exact_siblings_and_is_atomic(self):
        deck = apply_operations(BLANK, [
            INTRO, OPEN, {**OPEN, "id": "close"}, dict(op="add_section", id="act", title="Act"),
            {**OPEN, "id": "inner", "parentId": "act"},
        ])
        deck["story"][0]["notes"] = "Private rehearsal cue"
        before = deepcopy(deck)
        for ids in (
            ["open", "close"], ["open", "open", "act"], ["close", "act", "open", "open"],
            ["open", "close", "missing"], ["open", "close", "inner"], ["open", "close", "intro"],
        ):
            with self.subTest(ids=ids):
                with self.assertRaisesRegex(ValueError, "exactly once") as failure:
                    apply_operations(deck, [
                        dict(op="move_story", id="close", index=0), dict(op="reorder_story", ids=ids),
                    ])
                self.assertNotIn("Private rehearsal cue", str(failure.exception))
                self.assertEqual(deck, before)

    def test_effect_targets_must_stay_in_view(self):
        deck = apply_operations(BLANK, [INTRO, LABEL, OPEN, EFFECT, {**INTRO, "id": "other", "x": 600}])
        with self.assertRaisesRegex(ValueError, "effect"):
            apply_operations(deck, [dict(op="update_stop", id="open", target=dict(type="frame", frameId="other"))])
        region = dict(type="region", rect=dict(x=0, y=0, w=60, h=100))
        deck = apply_operations(deck, [dict(op="update_stop", id="open", target=region)])
        with self.assertRaisesRegex(ValueError, "effect"):
            apply_operations(deck, [dict(op="update_frame", id="intro", x=600)])
        edited = apply_operations(deck, [dict(op="update_frame", id="intro", x=600),
                                         dict(op="update_stop", id="open", target=OPEN["target"])])
        self.assertEqual(edited, parse_with_browser_model(edited))

    def test_locked_objects_and_external_links_are_preserved(self):
        deck = apply_operations(BLANK, [INTRO, LABEL, OPEN])
        item = deck["frames"][0]["items"][0]
        item["locked"] = True
        with self.assertRaisesRegex(ValueError, "Unlock"):
            apply_operations(deck, [dict(op="update_item", id="label", text="Surprise")])
        item["locked"] = False
        item["href"] = "https://example.org"
        with self.assertRaisesRegex(ValueError, "external link"):
            apply_operations(deck, [dict(op="link_item", id="label", stopId="open")])

    def test_chart_guard_without_node_preserves_styling_and_ungrouped_edits(self):
        key = "plot-value0-demo"
        deck = apply_operations(BLANK, [INTRO, {**LABEL, "id": key, "text": "10"}, OPEN])
        change = dict(op="update_item", id=key, text="95")
        self.assertEqual(apply_operations(deck, [change])["frames"][0]["items"][0]["text"], "95")
        deck["frames"][0]["items"][0]["groupId"] = "chart-demo"
        deck["story"][0]["notes"] = "Private rehearsal cue"
        with self.assertRaisesRegex(ValueError, "edit_chart") as failure:
            apply_operations(deck, [dict(op="set_title", title="Changed"), change])
        self.assertNotIn("Private rehearsal cue", str(failure.exception))
        self.assertEqual(deck["title"], "Blank")
        marks = [dict(start=0, end=2, bold=True)]
        styled = apply_operations(deck, [
            dict(op="update_item", id=key, text="10", runs=marks, opacity=85),
            dict(op="link_item", id=key, stopId="open"),
        ])
        item = styled["frames"][0]["items"][0]
        self.assertEqual((item["text"], item["runs"], item["opacity"], item["jumpId"]), ("10", marks, 85, "open"))

    def test_generated_chart_values_totals_and_geometry_stay_in_sync(self):
        from orbit_mcp.charts import ChartSpec, build_chart, chart_available
        if not chart_available():
            self.skipTest("Node.js 22.7+ required for native charts.")
        rows = [dict(label="A", value=10), dict(label="B", value=100)]
        for kind, edits in (
            ("bar", [("value0", dict(text="95")), ("mark0", dict(h=1)), ("axis", dict(y=0))]),
            ("line", [("segment1", dict(rotation=90)), ("mark1", dict(x=0)), ("accent", dict(color="#ff0000"))]),
            ("donut", [("total", dict(text="99")), ("ring", dict(w=20)), ("mark0", dict(color="#ff0000"))]),
        ):
            deck = build_chart(BLANK, ChartSpec(title="Example", type=kind, rows=rows))
            before = deepcopy(deck)
            for role, patch in edits:
                key = next(item["id"] for item in deck["frames"][0]["items"] if item["id"].startswith(f"plot-{role}-"))
                with self.subTest(kind=kind, role=role), self.assertRaisesRegex(ValueError, "edit_chart"):
                    apply_operations(deck, [dict(op="update_item", id=key, **patch)])
            self.assertEqual(deck, before)


if __name__ == "__main__":
    unittest.main()
