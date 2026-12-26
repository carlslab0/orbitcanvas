"""Frame heading styles must round-trip cleanly and stay safe for viewers."""
from copy import deepcopy
import json
import unittest

from server.collab import APIError, audience_deck

if __package__:
    from .browser_model import parse_with_browser_model
else:
    from browser_model import parse_with_browser_model


BLANK = dict(version=8, title="Headings", frames=[], story=[], connections=[])
TITLE = dict(x=12, y=14, width=52, size=48, color="#16219A", align="left",
             fontFamily="Georgia", bold=True, italic=False)
SECRET = "PRIVATE-NOTES"


def imported_deck():
    # An edited file may have arbitrarily nested metadata beside valid styles.
    frame = dict(id="intro", title="Intro", x=0, y=0, w=600, h=400, items=[],
                 headings={"title": {**TITLE, "notes": SECRET, "extra": {"secret": SECRET}},
                           "subtitle": {}, "eyebrow": {"notes": SECRET}, "private": SECRET})
    stop = dict(type="stop", id="start", target=dict(type="frame", frameId="intro"), notes=SECRET)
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

    def test_browser_model_round_trip(self):
        deck = imported_deck()
        headings = {
            "title": dict(TITLE, color="#16219a"),
            "subtitle": dict(x=0, y=98, width=100, align="center", size=480, bold=False),
            "eyebrow": dict(x=98, y=0, width=2, italic=True, fontFamily="Times New Roman"),
        }
        deck["frames"][0]["headings"] = headings
        self.assertEqual(parse_with_browser_model(deck)["frames"][0]["headings"], headings)
