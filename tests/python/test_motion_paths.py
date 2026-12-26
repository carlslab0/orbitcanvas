"""Note-free sharing and compatibility with earlier motion presets."""
from copy import deepcopy
import json
import unittest

from server.collab import APIError, audience_deck

if __package__:
    from .browser_model import parse_with_browser_model
else:
    from browser_model import parse_with_browser_model


ROUTE = [[-20, 13], [0, 0], [100_000, -100_000]]
EFFECT = dict(id="fly", itemId="rocket", kind="fade-out", motion="path", path=ROUTE)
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

    def test_timing_survives_import_and_sharing(self):
        deck = source(dict(id="fx", itemId="rocket", kind="fade-in", duration=720, delay=130, motion="pop"))
        parsed = parse_with_browser_model(deck)
        for doc in (parsed, audience_deck(parsed)):
            effect = first(doc)
            self.assertEqual((effect["duration"], effect["delay"], effect["motion"]), (720, 130, "pop"))
