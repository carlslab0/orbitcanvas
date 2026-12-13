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
            {**OPEN, "parentId": "act", "transition": dict(duration=1500, bend=45)},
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
        self.assertEqual(start["transition"], {"duration": 900, "bend": 45})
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
            {**OPEN, "transition": {"duration": 4100}}, {**EFFECT, "kind": "unknown"},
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


if __name__ == "__main__":
    unittest.main()
