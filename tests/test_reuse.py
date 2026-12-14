"""Frame reuse copies visible artwork and the first frame visit, never private content."""

from copy import deepcopy
import json
import unittest

try:
    from orbit_mcp.audit import audit
    from orbit_mcp.charts import build_chart, chart_available, read_chart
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


BLANK = dict(version=8, title="Destination", frames=[], story=[], connections=[])
REMOTE = "https://example.org/picture.jpg"


def original():
    deck = apply_operations(BLANK, [
        dict(op="add_frame", id="intro", x=0, y=0, title="A layout", theme="amber"),
        dict(op="add_item", id="title", frameId="intro", type="text", x=12, y=90, text="Heading",
             runs=[dict(start=0, end=3, bold=True)], color="#261345"),
        dict(op="add_item", id="badge", frameId="intro", type="circle", x=225, y=75),
        dict(op="add_frame", id="other", x=750, y=0, title="unrelated"),
        {"op": "add_connection", "id": "arrow", "from": "intro", "to": "other", "label": "unrelated"},
        dict(op="add_stop", id="detail", target=dict(type="object", frameId="intro", itemId="title")),
        dict(op="add_section", id="nested", title="unrelated"),
        dict(op="add_stop", id="first", parentId="nested", title="First visit",
             target=dict(type="frame", frameId="intro"), transition=dict(bend=120, duration=870)),
        dict(op="add_effect", id="fx1", itemId="title", stopId="first", kind="fade-in", initiallyVisible=False),
        dict(op="add_effect", id="fx2", itemId="badge", stopId="first", kind="fade-out", initiallyVisible=True),
        dict(op="add_stop", id="again", target=dict(type="frame", frameId="intro"), title="Last visit"),
        dict(op="link_item", id="badge", stopId="again"),
    ])
    frame = deck["frames"][0]
    frame["privateData"] = "confidential"
    frame["items"][0].update(groupId="logo", locked=True, href=REMOTE, hiddenMetadata="confidential")
    frame["items"][0]["runs"][0]["extension"] = "confidential"
    frame["items"][1]["groupId"] = "logo"
    stop = deck["story"][1]["children"][0]
    stop.update(notes="confidential", extra="confidential")
    stop["visibility"][0]["extra"] = "confidential"
    stop["effects"][0]["extra"] = "confidential"
    # Preserve the chosen layout even when another frame contains a remote picture.
    deck["frames"][1]["items"].append(dict(id="picture", type="image", src=REMOTE, x=10, y=10, w=50, h=50))
    return deck


class ReuseTests(unittest.TestCase):
    def test_isolated_copy_and_first_whole_visit(self):
        src = original()
        before = deepcopy(src)
        dest = {**BLANK, "version": 7}
        copied = insert_layout(dest, src, "intro")
        frame, stop = copied["frames"][0], copied["story"][0]
        self.assertEqual(copied["version"], 8)
        self.assertEqual(copied["title"], "Destination")
        self.assertFalse(copied["connections"])
        self.assertEqual(len(copied["story"]), 1)
        self.assertEqual(len(copied["frames"]), 1)
        for marker in ["confidential", "unrelated", "Last visit", "https:", "jumpId", "href"]:
            self.assertNotIn(marker, json.dumps(copied))
        self.assertEqual(frame["title"], "A layout")
        self.assertNotEqual(frame["id"], "intro")
        a, b = frame["items"]
        self.assertTrue(a["locked"])
        self.assertEqual(a["groupId"], b["groupId"])
        self.assertNotEqual(a["groupId"], "logo")
        self.assertEqual(a["runs"], [{"start": 0, "end": 3, "bold": True}])
        self.assertFalse({a["id"], b["id"]} & {"title", "badge"})
        self.assertEqual(stop["target"], dict(type="frame", frameId=frame["id"]))
        self.assertNotEqual(stop["id"], "first")
        self.assertEqual(stop["title"], "First visit")
        self.assertEqual(stop["transition"], {"bend": 120, "duration": 870})
        self.assertEqual([fx["itemId"] for fx in stop["effects"]], [a["id"], b["id"]])
        self.assertFalse({fx["id"] for fx in stop["effects"]} & {"fx1", "fx2"})
        self.assertEqual(stop["visibility"], [dict(itemId=a["id"], visible=False), dict(itemId=b["id"], visible=True)])
        self.assertEqual(audit(copied)["summary"]["total"], 0)
        self.assertEqual(copied, parse_with_browser_model(copied))
        copied["frames"][0]["items"][0]["runs"][0]["bold"] = False
        self.assertEqual(src, before)
        self.assertEqual(dest, {**BLANK, "version": 7})

    def test_copy_into_same_deck_and_place_beside_rotated_art(self):
        dest = apply_operations(BLANK, [
            dict(op="add_frame", id="a", title="First", x=0, y=0),
            dict(op="add_canvas", id="free"),
            dict(op="add_item", id="loose", frameId="free", type="arrow",
                 x=900, y=-50, w=100, h=20, rotation=90),
        ])
        copy = insert_layout(dest, dest, "a", title="Second")
        self.assertEqual((copy["frames"][-1]["x"], copy["frames"][-1]["y"]), (1060, -90))
        self.assertEqual(copy["frames"][-1]["title"], "Second")
        self.assertEqual(copy["story"][-1]["title"], "Second")
        again = insert_layout(copy, copy, "a", x=-2000, y=35)
        self.assertEqual((again["frames"][-1]["x"], again["frames"][-1]["y"]), (-2000, 35))
        self.assertEqual(again, parse_with_browser_model(again))
        encode(again)

    def test_local_media_and_freehand_remain_editable(self):
        src = original()
        custom = src["frames"][0]
        custom["title"] = ""
        for kind, attrs in [
            ("image", dict(src="data:image/png;base64,QQ==", flipX=True, zoom=135)),
            ("video", dict(src="data:video/mp4;base64,QQ==", poster="data:image/jpeg;base64,QQ==")),
            ("audio", dict(src="data:audio/wav;base64,QQ==")),
            ("drawing", dict(variant="pen", ink="0,0 100,100", pressure="22ff", strokeColor="#123456", strokeWidth=5)),
        ]:
            custom["items"].append(dict(id=kind, type=kind, text="Media", x=40, y=150, w=120, h=80,
                                        color="#252545", groupId="extras", **attrs))
        result = insert_layout(BLANK, src, "intro", title="Media")
        frame = result["frames"][0]
        self.assertEqual(frame["title"], "")
        self.assertEqual(result["story"][0]["title"], "Media")
        self.assertEqual(len({item["groupId"] for item in frame["items"]}), 2)
        self.assertEqual(frame["items"][-1]["pressure"], "22ff")
        self.assertEqual(result, parse_with_browser_model(result))

    def test_reject_remote_and_unsupported_media_before_copy(self):
        for kind, props in [
            ("image", dict(src=REMOTE)),
            ("image", dict(src="data:image/svg+xml;base64,PHN2Zy8+")),
            ("video", dict(src="data:video/mp4;base64,QQ==", poster=REMOTE)),
            ("audio", dict(src="data:image/jpeg;base64,QQ==")),
            ("audio", dict(src="data:audio/wav;base64," + REMOTE)),
        ]:
            src = original()
            src["frames"][0]["items"].append(dict(id="m", type=kind, x=10, y=10, w=100, h=100, **props))
            with self.subTest(kind=kind, props=props), self.assertRaisesRegex(ValueError, "mbed"):
                insert_layout(BLANK, src, "intro")
        self.assertEqual(BLANK["frames"], [])

    def test_invalid_inputs(self):
        src = original()
        for option in (dict(x=True), dict(y=1e8), dict(x=float("nan")), dict(title=" "),
                       dict(title="🌙" * 81)):
            with self.subTest(option=option), self.assertRaises(ValueError):
                insert_layout(BLANK, src, "intro", **option)
        src["frames"][0]["free"] = True
        for key in ["no-match", "intro", "/file"]:
            with self.subTest(key=key), self.assertRaises(ValueError):
                insert_layout(BLANK, src, key)

    @unittest.skipUnless(chart_available(), "Node.js 22.7+ required for native charts.")
    def test_chart_groups_can_be_edited_independently(self):
        for kind in ("bar", "line", "donut"):
            with self.subTest(kind=kind):
                spec = dict(type=kind, title="Visits", rows=[dict(label="A", value=10), dict(label="B", value=20)])
                chart = build_chart(BLANK, spec)
                copy = insert_layout(chart, chart, chart["frames"][0]["id"])
                old, new = [f["items"][0]["groupId"] for f in copy["frames"]]
                self.assertNotEqual(new, old)
                self.assertEqual(read_chart(copy, new)["spec"]["rows"], spec["rows"])
                edited = build_chart(copy, dict(spec, title="Update"), new)
                self.assertEqual(read_chart(edited, old)["spec"]["title"], "Visits")
                self.assertEqual(read_chart(edited, new)["spec"]["title"], "Update")
                self.assertEqual(edited["story"][-1]["title"], "Update")
                self.assertEqual(edited, parse_with_browser_model(edited))


if __name__ == "__main__":
    unittest.main()
