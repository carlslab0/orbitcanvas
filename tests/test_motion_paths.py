"""MCP path editing, note-free sharing and compatibility with earlier motion presets."""
from copy import deepcopy
import json
import unittest

from collab import APIError, audience_deck

try:
    from orbit_mcp.operations import apply_operations, operations_adapter
    from orbit_mcp.storage import Snapshot, encode
    from orbit_mcp.views import inspect_detail, inspect_frame, inspect_story
except ModuleNotFoundError as error:
    if error.name != "pydantic":
        raise
    apply_operations = None


ROUTE = [[-20, 13], [0, 0], [100_000, -100_000]]
EFFECT = dict(id="fly", itemId="rocket", kind="fade-out", motion="path", path=ROUTE)
ADD = dict(EFFECT, op="add_effect", stopId="launch")
UPDATE = dict(op="update_effect", id="fly", stopId="launch")
TIMING = dict(UPDATE, op="time_effect")
INVALID = [None, [], [[0, 0]], [[0, 0], [0, 0]], [[1, 0]] * 65, [[1]], [[1, 2, 3]],
           [1, 2], [[-100_001, 0]], [[0, 100_001]], [[0, True]], [[1.0, 0]], [["1", -1]],
           {"notes": "PRIVATE"}, [[1, {"value": "PRIVATE"}]], [[1, 2], "PRIVATE"]]


def source(*effects):
    item = dict(id="rocket", type="circle", x=8, y=12, w=72, h=72)
    frame = dict(id="scene", x=0, y=0, w=560, h=320, items=[item])
    stop = dict(type="stop", id="launch", target=dict(type="frame", frameId="scene"),
                notes="PRIVATE", transition={}, effects=deepcopy(list(effects)), visibility=[])
    return dict(version=8, title="Launch", frames=[frame], story=[stop], connections=[])


def first(deck):
    return deck["story"][0]["effects"][0]


class MotionSharingTests(unittest.TestCase):
    def test_explicit_and_legacy_effects_only_project_public_data(self):
        for version in (5, 6, 7, 8):
            deck = source(dict(EFFECT, notes="PRIVATE"),
                          dict(id="legacy", itemId="rocket", kind="appear", path={"notes": "PRIVATE"}))
            deck["version"] = version
            public = audience_deck(deck)
            self.assertNotIn("PRIVATE", json.dumps(public))
            self.assertEqual(first(public), EFFECT)
            self.assertNotIn("path", public["story"][0]["effects"][1])
            first(public)["path"][0][0] = 900
            self.assertEqual(first(deck)["path"], ROUTE)

    def test_invalid_active_paths_rejected_without_echo(self):
        cases = [dict(EFFECT, path=value) for value in INVALID]
        cases += [dict(EFFECT, kind="appear"), dict(id="fly", itemId="rocket", kind="fade-in", motion="path")]
        for case in cases:
            with self.subTest(case=case), self.assertRaises(APIError) as failure:
                audience_deck(source(case))
            self.assertNotIn("PRIVATE", str(failure.exception))


@unittest.skipIf(apply_operations is None, "Install the optional MCP dependencies.")
class MotionEditTests(unittest.TestCase):
    def test_add_and_inspect_preserve_offsets_in_both_directions(self):
        for kind in ("fade-in", "fade-out"):
            points = [[-1, 0]] + [[0, 0]] * 62 + [[100_000, -100_000]]
            add = dict(ADD, kind=kind, path=points, initiallyVisible=False, duration=870, delay=130)
            batch = operations_adapter.validate_json(json.dumps([add]))
            deck = apply_operations(source(), batch)
            expected = dict(EFFECT, kind=kind, path=points, duration=870, delay=130)
            self.assertEqual(first(deck), expected)
            self.assertEqual(deck["story"][0]["visibility"], [dict(itemId="rocket", visible=False)])
            first(deck)["private"] = {"notes": "PRIVATE"}
            deck["frames"][0]["items"][0]["path"] = ["PRIVATE"]
            snapshot = Snapshot("demo", "a" * 64, json.loads(encode(deck)))
            story = inspect_story(snapshot)
            detail = inspect_detail(snapshot, "launch", "effects")
            frame = inspect_frame(snapshot, "scene")
            self.assertEqual(story["story"]["entries"][0]["effects"], [expected])
            self.assertEqual(detail["detail"]["entries"], [expected])
            self.assertNotIn("PRIVATE", json.dumps([story, detail, frame]))

    def test_motion_and_timing_updates_keep_or_remove_geometry(self):
        deck = source(EFFECT)
        updated = apply_operations(deck, [
            dict(UPDATE, kind="fade-in"), dict(TIMING, delay=200), dict(UPDATE, duration=800, start="after"),
            dict(op="update_item", id="rocket", x=150, y=20)])
        self.assertEqual(first(updated), dict(EFFECT, kind="fade-in", delay=200, duration=800, start="after"))
        rerouted = apply_operations(updated, [dict(UPDATE, path=[[0, -180]])])
        self.assertEqual(first(rerouted)["path"], [[0, -180]])
        self.assertEqual(first(updated)["path"], ROUTE)
        for edit in (dict(UPDATE, motion="rise"), dict(TIMING, motion="fade"), dict(UPDATE, kind="appear")):
            changed = first(apply_operations(rerouted, [edit]))
            self.assertNotIn("path", changed)
            self.assertEqual(changed.get("motion"), edit.get("motion"))
            self.assertEqual(changed["delay"], 200)
        self.assertEqual(first(deck), EFFECT)

    def test_existing_timing_command_and_update_can_switch_to_path(self):
        for op in (UPDATE, TIMING):
            deck = source(dict(id="fly", itemId="rocket", kind="fade-out", motion="pop"))
            edit = dict(op, motion="path", path=ROUTE)
            self.assertEqual(first(apply_operations(deck, [edit])), EFFECT)
        deck = source(dict(id="fly", itemId="rocket", kind="appear"))
        edit = dict(UPDATE, motion="path", kind="fade-out", path=ROUTE)
        self.assertEqual(first(apply_operations(deck, [edit])), EFFECT)

    def test_malformed_operations_rejected_without_echo(self):
        for op in (ADD, UPDATE, TIMING):
            for value in INVALID:
                invalid = dict(op, motion="path", path=value)
                with self.subTest(op=invalid), self.assertRaises(ValueError) as failure:
                    operations_adapter.validate_python([invalid])
                self.assertNotIn("PRIVATE", str(failure.exception))
        no_path = {key: value for key, value in ADD.items() if key != "path"}
        for invalid in (no_path, dict(UPDATE, motion="path"), dict(ADD, kind="appear"),
                        dict(UPDATE, kind="appear", path=ROUTE), dict(ADD, motion="fade"), UPDATE,
                        dict(UPDATE, path=ROUTE, motion="pop"), dict(UPDATE, itemId="elsewhere"),
                        {key: value for key, value in ADD.items() if key != "motion"}):
            with self.subTest(op=invalid), self.assertRaises(ValueError):
                operations_adapter.validate_python([invalid])

    def test_failed_patch_is_atomic(self):
        deck = source(dict(id="fly", kind="appear", itemId="rocket"))
        before = deepcopy(deck)
        for patch in (dict(UPDATE, path=ROUTE), dict(UPDATE, motion="path", path=ROUTE),
                      dict(UPDATE, stopId="wrong", delay=20), dict(UPDATE, id="absent", delay=20)):
            with self.subTest(op=patch), self.assertRaisesRegex(ValueError, "Operation 2"):
                apply_operations(deck, [dict(op="set_title", title="Changed"), patch])
            self.assertEqual(deck, before)
