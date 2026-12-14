"""Frame heading styles must be editable, round-trip cleanly and stay safe for viewers."""

from copy import deepcopy
import json
import unittest

from collab import APIError, audience_deck

try:
    from orbit_mcp.operations import apply_operations, operations_adapter
    from orbit_mcp.reuse import insert_layout
    from orbit_mcp.storage import Snapshot, encode
    from orbit_mcp.views import inspect_deck, inspect_frame
except ModuleNotFoundError as error:
    if error.name != "pydantic":
        raise
    apply_operations = None


BLANK = dict(version=8, title="Headings", frames=[], story=[], connections=[])
INTRO = dict(op="add_frame", id="intro", x=0, y=0, title="Changing skies",
             subtitle="Views of the city", eyebrow="CHAPTER 1")
STOP = dict(op="add_stop", id="start", target=dict(type="frame", frameId="intro"))
TITLE = dict(x=12, y=14, width=52, size=48, color="#16219A", align="left",
             fontFamily="Georgia", bold=True, italic=False)
SECRET = "PRIVATE-NOTES"


def heading(field, value):
    return dict(op="set_heading", frameId="intro", field=field, value=value)


def imported_deck():
    # An edited file may have arbitrarily nested metadata beside valid styles.
    frame = dict(id="intro", title="Intro", x=0, y=0, w=600, h=400, items=[],
                 headings={"title": {**TITLE, "notes": SECRET, "extra": {"secret": SECRET}},
                           "subtitle": {}, "eyebrow": {"notes": SECRET}, "private": SECRET})
    stop = dict(type="stop", id="start", target=STOP["target"], notes=SECRET)
    return {**BLANK, "frames": [frame], "story": [stop]}


class HeadingAudienceTests(unittest.TestCase):
    def test_only_public_heading_fields_are_shared(self):
        deck = imported_deck()
        original = deepcopy(deck)
        public = audience_deck(deck)
        self.assertNotIn(SECRET, json.dumps(public))
        self.assertEqual(public["frames"][0]["headings"], {"title": {**TITLE, "color": "#16219a"}})
        self.assertEqual(deck, original)
        deck["frames"][0]["free"] = True
        self.assertNotIn("headings", audience_deck(deck)["frames"][0])

    def test_reject_malformed_or_unsafe_public_style_values(self):
        for style in [False, SECRET, {"size": True}, {"x": 99}, {"width": 1}, {"y": 2.5},
                      {"align": SECRET}, {"bold": 1}, {"italic": {"secret": SECRET}},
                      {"color": "#112233;background:red"}, {"fontFamily": "Georgia;" + SECRET}]:
            deck = imported_deck()
            deck["frames"][0]["headings"]["title"] = style
            with self.subTest(style=style), self.assertRaises(APIError) as failure:
                audience_deck(deck)
            self.assertNotIn(SECRET, str(failure.exception))


@unittest.skipIf(apply_operations is None, "Install the optional MCP dependencies.")
class HeadingOperationTests(unittest.TestCase):
    def test_replace_clear_and_change_text_independently(self):
        batch = [INTRO, STOP, heading("title", TITLE), heading("subtitle", {"bold": False}),
                 heading("eyebrow", {"align": "right", "size": 6})]
        deck = apply_operations(BLANK, operations_adapter.validate_json(json.dumps(batch)))
        self.assertEqual(deck["frames"][0]["headings"], {
            "title": {**TITLE, "color": "#16219a"}, "subtitle": {"bold": False},
            "eyebrow": {"align": "right", "size": 6}})
        before = deepcopy(deck)
        changed = apply_operations(deck, [
            heading("title", {"size": 480}),
            dict(op="update_frame", id="intro", title="New skies"),
            heading("eyebrow", None),
        ])
        frame = changed["frames"][0]
        self.assertEqual(frame["headings"], {"title": {"size": 480}, "subtitle": {"bold": False}})
        self.assertEqual((frame["title"], frame["subtitle"], frame["eyebrow"]),
                         ("New skies", INTRO["subtitle"], INTRO["eyebrow"]))
        cleared = apply_operations(changed, [heading("title", {}), heading("subtitle", None)])
        self.assertNotIn("headings", cleared["frames"][0])
        self.assertEqual(deck, before)

    def test_inspection_and_reuse_omit_private_metadata(self):
        deck = imported_deck()
        snapshot = Snapshot("demo", "f" * 64, deck)
        detail = inspect_frame(snapshot, "intro")
        summary = inspect_deck(snapshot)
        copied = insert_layout(BLANK, deck, "intro")
        for public in (detail, summary, copied):
            self.assertNotIn(SECRET, json.dumps(public))
        for frame in (detail["frame"], summary["frame_page"]["entries"][0], copied["frames"][0]):
            self.assertEqual(frame["headings"], {"title": {**TITLE, "color": "#16219a"}})
        self.assertIn(SECRET, encode(deck).decode())

    def test_browser_model_round_trip(self):
        if __package__:
            from .test_operations import parse_with_browser_model
        else:
            from test_operations import parse_with_browser_model
        deck = apply_operations(BLANK, [INTRO, STOP, heading("title", TITLE),
            heading("subtitle", dict(x=0, y=98, width=100, align="center", size=480, bold=False)),
            heading("eyebrow", dict(x=98, y=0, width=2, italic=True, fontFamily="Times New Roman"))])
        self.assertEqual(parse_with_browser_model(deck), deck)

    def test_invalid_assignments_reject_the_whole_batch(self):
        deck = apply_operations(BLANK, [INTRO, dict(op="add_canvas", id="canvas")])
        original = deepcopy(deck)
        invalid = [heading("text", {}), dict(op="set_heading", field="title", frameId="intro"),
                   dict(heading("title", TITLE), frameId="missing"),
                   dict(heading("title", None), frameId="canvas"),
                   dict(heading("title", TITLE), frameId="canvas")]
        for key, values in {"x": [-1, 99, 1.5], "y": [-1, 99, True], "width": [1, 101, "2"],
                            "size": [5, 481, 6.5], "align": ["justify"], "fontFamily": ["serif"],
                            "color": ["red", "#abc", "#abcdef00"], "italic": [0], "bold": ["true"],
                            "text": ["Do not edit text here"], "notes": [SECRET]}.items():
            invalid.extend(heading("title", {key: value}) for value in values)
        for op in invalid:
            with self.subTest(op=op), self.assertRaises(ValueError) as failure:
                apply_operations(deck, [heading("title", TITLE), op])
            self.assertNotIn(SECRET, str(failure.exception))
            self.assertEqual(deck, original)
