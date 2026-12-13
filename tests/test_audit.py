"""MCP preflight checks on ordinary Orbit documents. No browser required."""
from copy import deepcopy
import json
import unittest

from orbit_mcp.audit import audit
from orbit_mcp.storage import validate


def box(key, kind="text", **properties):
    return {"id": key, "type": kind, "x": 20, "y": 10, "w": 120, "h": 50,
            "text": "PRIVATE object", **properties}


def frame(key, *items, **properties):
    return {"id": key, "x": 0, "y": 0, "w": 600, "h": 400, "items": list(items), **properties}


def stop(key, kind="frame", **target):
    return {"id": key, "type": "stop", "title": "PRIVATE title", "notes": "PRIVATE speaker notes",
            "target": {"type": kind, **target}}


def check(test, frames, story, *, version=8, connections=None):
    deck = {"version": version, "title": "PRIVATE presentation", "frames": frames, "story": story,
            "connections": connections or []}
    validate(deck)
    original = deepcopy(deck)
    result = audit(deck)
    test.assertEqual(original, deck)
    test.assertNotIn("PRIVATE", json.dumps(result))
    return result


class AuditTests(unittest.TestCase):
    def test_nested_stops_effects_and_chart_groups(self):
        for version in (7, 8):
            layer = frame("canvas", box("sky", x=-900, y=-700, jumpId="zoom"), free=True)
            regular = frame("data", box("plot-a", groupId="chart-A", runs=[{"start": 0, "end": 7,
                                                                           "bold": True}]),
                            box("plot-b", groupId="chart-A", jumpId="home"))
            zoom = stop("zoom", "region", rect={"x": -910, "y": -705, "w": 50, "h": 50})
            zoom["effects"] = [{"id": "pop", "kind": "appear", "itemId": "sky"}]
            nodes = [{"id": "map", "type": "section", "children": [
                stop("home", "canvas"), zoom, stop("detail", "object", frameId="data", itemId="plot-b")
            ]}]
            report = check(self, [layer, regular], nodes, version=version)
            self.assertEqual(report["issues"], [])
            self.assertEqual(report["summary"], dict(total=0, errors=0, warnings=0, suggestions=0,
                                                     objects=3, frames=2, stops=3))

    def test_skipped_stop_cannot_be_a_jump_target(self):
        data = frame("data", box("bad", jumpId="lost"))
        nodes = [stop("lost", "object", frameId="data", itemId="deleted"),
                 stop("same", "wide", frameIds=["data", "data"]),
                 stop("gone", frameId="deleted")]
        report = check(self, [data], nodes)
        codes = [i["code"] for i in report["issues"]]
        self.assertEqual(codes.count("missing_target"), 3)
        self.assertIn("no_playable_stop", codes)
        self.assertIn("broken_jump", codes)
        self.assertEqual(report["summary"]["errors"], 5)

    def test_wide_view_partial_effects_and_connections(self):
        wide = stop("overview", "wide", frameIds=["A", "B", "lost"])
        wide["effects"] = [{"id": "e1", "kind": "fade-in", "itemId": "label"},
                           {"id": "e2", "kind": "appear", "itemId": "removed"}]
        report = check(self, [frame("A"), frame("B", x=700), frame("C", box("label"), x=1400)],
                       [wide], connections=[{"id": "line", "from": "A", "to": "missing"}])
        by_code = {row["code"]: row for row in report["issues"]}
        self.assertEqual(report["summary"]["errors"], 0)
        self.assertEqual(report["summary"]["warnings"], 4)
        self.assertEqual(by_code["partial_wide_view"]["stopId"], "overview")
        self.assertEqual(by_code["unused_effect"]["stopId"], "overview")
        self.assertEqual(by_code["broken_connection"]["frameId"], "A")

    def test_layout_uses_rotated_geometry_and_explicit_lines(self):
        card = frame("card", box("caption", text="PRIVATE\nline", fontSize=30, x=540),
                     box("rotated", "shape", y=414, h=10, w=110, rotation=90),
                     box("lost", x=710))
        report = check(self, [card], [stop("one", frameId="card"),
                                      stop("two", "object", frameId="card", itemId="lost")])
        self.assertEqual({i["code"] for i in report["issues"]},
                         {"clipped_object", "text_height", "outside_frame", "missing_target"})
        self.assertTrue(all(i.get("itemId") != "rotated" for i in report["issues"]))

    def test_only_exact_coincident_unanimated_text_reported(self):
        first = frame("A", box("first"), box("second"), box("animated"), box("box", "shape"))
        view = stop("view", frameId="A")
        view["effects"] = [{"id": "e", "kind": "fade-in", "itemId": "animated"}]
        report = check(self, [first, frame("B")], [view])
        self.assertEqual([i["code"] for i in report["issues"]], ["stacked_frames", "stacked_text"])
        self.assertEqual(report["issues"][1]["itemId"], "second")

    def test_media_and_external_links_do_not_leak_data(self):
        card = frame("main", box("image", "image", src="https://example.com/PRIVATE", text=""),
                     box("clip", "video", src="data:video/mp4;base64,PRIVATE", text="  "),
                     box("silent", "audio", src=""), box("link", "shape", href="file:///PRIVATE"),
                     box("web", "shape", href="https://example.com/PRIVATE"))
        report = check(self, [card], [stop("s", frameId="main")])
        self.assertCountEqual([i["code"] for i in report["issues"]],
                              ["missing_label", "missing_media", "missing_alt", "online_media", "invalid_link"])
        self.assertEqual(report["issues"][0]["severity"], "error")

    def test_bound_and_priority(self):
        pictures = [box(f"pic{i}", "image", text="", src="data:image/png;base64,PRIVATE") for i in range(110)]
        card = frame("main", *pictures, box("last", jumpId="missing"))
        report = check(self, [card], [stop("one", frameId="main")])
        self.assertTrue(report["truncated"])
        self.assertEqual(report["summary"]["total"], 111)
        self.assertEqual(len(report["issues"]), 100)
        self.assertEqual(report["issues"][0]["code"], "broken_jump")


if __name__ == "__main__":
    unittest.main()
