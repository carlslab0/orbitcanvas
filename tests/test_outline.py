"""Structural and playback tests for the deterministic MCP outline layout."""
from itertools import combinations
import unittest

try:
    from orbit_mcp.audit import audit
    from orbit_mcp.operations import apply_operations
    from orbit_mcp.outline import Outline, build_outline
    from orbit_mcp.storage import encode
    from orbit_mcp.views import walk
except ModuleNotFoundError as error:
    if error.name != "pydantic":
        raise
    raise unittest.SkipTest("The optional MCP dependencies are not installed.") from error

if __package__:
    from .test_operations import parse_with_browser_model
else:
    from test_operations import parse_with_browser_model


EXAMPLE = {
    "title": "Making space for water",
    "subtitle": "A practical guide to cooler neighborhoods.",
    "topics": [
        {"title": "Collect rainwater", "body": "Catch rain close to where it lands.",
         "subtopics": [{"title": "Green roofs", "body": "Soil absorbs the first millimeters."},
                       {"title": "Rain gardens", "body": "Curb cuts feed planted basins."}]},
        {"title": "Restore wetlands", "body": "Reconnect the river to its floodplain."},
    ],
}


def overlap(a, b):
    return (a["x"] < b["x"] + b["w"] and a["y"] < b["y"] + b["h"]
            and b["x"] < a["x"] + a["w"] and b["y"] < a["y"] + a["h"])


def stops(deck):
    return [s for s, _, _ in walk(deck["story"]) if s["type"] == "stop"]


class OutlineTests(unittest.TestCase):
    def test_strict_schema(self):
        topic = EXAMPLE["topics"][0]
        for patch in (
            dict(title=" "), dict(title="a" * 65), dict(topics=[]), dict(topics=[topic] * 9),
            dict(topics=[dict(title="Only a title")]), dict(topics=[dict(topic, body="\t")]),
            dict(topics=[dict(topic, subtopics=[])]), dict(topics=[dict(topic, notes="Secret")]),
            dict(topics=[dict(topic, subtopics=topic["subtopics"] * 3)]),
            dict(topics=[dict(topic, subtopics=[dict(title="Ink", body="x" * 121)])]),
            dict(topics=[dict(topic, subtopics=[dict(title="Ink", body="Copy", href="link")])]),
            dict(theme="custom"), dict(layout="bad"), dict(reveals="true"), dict(prompt="external"),
        ):
            with self.subTest(patch=patch), self.assertRaises(ValueError):
                Outline.model_validate({**EXAMPLE, **patch})

    def test_ordinary_items_editable_without_outline(self):
        outline = Outline.model_validate(EXAMPLE)
        deck = build_outline(outline)
        self.assertEqual(deck, build_outline(outline))
        self.assertEqual(deck, parse_with_browser_model(deck))
        changed = apply_operations(deck, [
            dict(op="update_item", id="panel-1-card-1-body", text="New description"),
            dict(op="update_stop", id="visit-1", transition=dict(duration=1100, bend=-70)),
            dict(op="move_story", id="chapter-2", index=2),
        ])
        self.assertEqual(changed, parse_with_browser_model(changed))
        self.assertEqual(audit(changed)["summary"]["total"], 0)
        self.assertEqual(deck, build_outline(outline))

    def test_playable_links_and_return_path(self):
        deck = build_outline(Outline(**EXAMPLE, reveals=True))
        nodes = stops(deck)
        self.assertEqual([s["target"]["type"] for s in nodes],
                         ["frame", "wide", "frame", "object", "object", "frame", "wide", "frame", "wide"])
        items = {i["id"]: i for f in deck["frames"] for i in f["items"]}
        self.assertEqual(items["cover-entry-1-name"]["jumpId"], "visit-1")
        self.assertEqual(items["panel-1-card-2-title"]["jumpId"], "look-1-2")
        self.assertEqual(items["panel-1-card-2-return"]["jumpId"], "visit-1")
        self.assertEqual(items["panel-1-map-label"]["jumpId"], "map")
        self.assertEqual(nodes[1]["target"]["frameIds"], [f["id"] for f in deck["frames"]])
        animated = [items[fx["itemId"]] for node in nodes for fx in node["effects"]]
        self.assertEqual(len(animated), 2)
        self.assertFalse(any("jumpId" in item for item in animated))
        self.assertGreater(len({s["transition"]["bend"] for s in nodes}), 1)
        self.assertEqual(parse_with_browser_model(deck), deck)
        compact = stops(build_outline(Outline(**EXAMPLE, return_to_map=False)))
        self.assertEqual(sum(s["target"]["type"] == "wide" for s in compact), 2)
        self.assertFalse(any(s["effects"] for s in compact))

    def test_layouts_from_one_topic_to_eight(self):
        topic = EXAMPLE["topics"][1]
        for layout in ("orbit", "journey"):
            for count in range(1, 9):
                theme = ("dusk", "lagoon", "paper")[count % 3]
                deck = build_outline(Outline(title="Guide", layout=layout, theme=theme, topics=[topic] * count))
                frames = deck["frames"]
                self.assertEqual(len(frames), count + 1)
                self.assertFalse(any(overlap(a, b) for a, b in combinations(frames, 2)))
                self.assertEqual(len(deck["connections"]), count)
                for i, edge in enumerate(deck["connections"]):
                    self.assertEqual(edge["from"], frames[0 if layout == "orbit" else i]["id"])
                    self.assertEqual(edge["to"], frames[i + 1]["id"])
                    self.assertTrue(edge["label"])
                self.assertEqual(audit(deck)["summary"]["total"], 0)

    def test_maximum_copy_keeps_all_content(self):
        topic = dict(title="W" * 44, body="海" * 180,
                     subtopics=[dict(title="🌊" * 36, body="A" * 120)] * 4)
        deck = build_outline(Outline(title="G" * 64, subtitle="H" * 140,
                                     topics=[topic] * 8, layout="journey", reveals=True))
        self.assertEqual(len(stops(deck)), 58)
        self.assertEqual(audit(deck)["summary"]["total"], 0)
        for frame in deck["frames"]:
            labels = [i for i in frame["items"] if i["type"] == "text"]
            self.assertFalse(any(overlap(a, b) for a, b in combinations(labels, 2)))
        encode(deck)
        self.assertEqual(deck, parse_with_browser_model(deck))


if __name__ == "__main__":
    unittest.main()
