"""Motion paths and timing in imported presentations."""
import unittest

if __package__:
    from .browser_model import parse_with_browser_model
else:
    from browser_model import parse_with_browser_model


ROUTE = [[-20, 13], [0, 0], [100_000, -100_000]]
EFFECT = dict(id="fly", itemId="rocket", kind="fade-out", motion="path", path=ROUTE)
INVALID = [None, [], [[0, 0]], [[0, 0], [0, 0]], [[1, 0]] * 65, [[1]], [[1, 2, 3]],
           [1, 2], [[-100_001, 0]], [[0, 100_001]], [[0, True]], [[1.5, 0]], [["1", -1]],
           {"notes": "PRIVATE"}, [[1, {"value": "PRIVATE"}]], [[1, 2], "PRIVATE"]]


def source(*effects):
    item = dict(id="rocket", type="circle", x=8, y=12, w=72, h=72)
    frame = dict(id="scene", x=0, y=0, w=560, h=320, items=[item])
    stop = dict(type="stop", id="launch", target=dict(type="frame", frameId="scene"),
                notes="PRIVATE", transition={}, effects=list(effects), visibility=[])
    return dict(version=8, title="Launch", frames=[frame], story=[stop], connections=[])


def first(deck):
    return deck["story"][0]["effects"][0]


class MotionPathTests(unittest.TestCase):
    def test_explicit_and_legacy_effects(self):
        for version in (5, 6, 7, 8):
            deck = source(EFFECT, dict(id="legacy", itemId="rocket", kind="appear", path=ROUTE))
            deck["version"] = version
            parsed = parse_with_browser_model(deck)
            self.assertEqual(first(parsed), EFFECT)
            self.assertNotIn("path", parsed["story"][0]["effects"][1])

    def test_invalid_paths_are_dropped(self):
        cases = [dict(EFFECT, id=f"case-{i}", path=value) for i, value in enumerate(INVALID)]
        cases += [dict(EFFECT, kind="appear"), dict(id="missing", itemId="rocket", kind="fade-in", motion="path")]
        effects = parse_with_browser_model(source(*cases))["story"][0]["effects"]
        self.assertEqual(len(effects), len(cases))
        for effect in effects:
            with self.subTest(effect=effect):
                self.assertNotIn("path", effect)
                self.assertNotIn("motion", effect)

    def test_timing_survives_import(self):
        deck = source(dict(id="fx", itemId="rocket", kind="fade-in", duration=720, delay=130, motion="pop"))
        effect = first(parse_with_browser_model(deck))
        self.assertEqual((effect["duration"], effect["delay"], effect["motion"]), (720, 130, "pop"))
