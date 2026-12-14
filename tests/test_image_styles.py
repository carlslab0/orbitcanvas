"""Non-destructive image styling, safe sharing and MCP inspection."""
from copy import deepcopy
import json
import unittest

from collab import APIError, audience_deck

try:
    from orbit_mcp.operations import apply_operations, operations_adapter
    from orbit_mcp.reuse import insert_layout
    from orbit_mcp.storage import Snapshot, encode
    from orbit_mcp.views import inspect_frame
except ModuleNotFoundError as error:
    if error.name != "pydantic":
        raise
    apply_operations = None


PHOTO = dict(id="photo", type="image", src="data:image/png;base64,QQ==",
             x=27, y=11, w=210, h=145, color="#d8d1ee", text="Mountain view",
             rotation=15, opacity=85, href="https://example.org/photo", layerName="PRIVATE")
STYLE = dict(zoom=178.5, cropX=0, cropY=32.25, flipX=True, flipY=True, mask="arch",
             filter="warm", brightness=0, contrast=200)


def source():
    frame = dict(id="intro", x=0, y=0, w=560, h=320, theme="white", title="Intro", subtitle="",
                 items=[PHOTO.copy()])
    canvas = dict(frame, id="canvas", free=True, title="Free canvas",
                  items=[dict(PHOTO, id="loose", x=-80)])
    stop = dict(id="start", type="stop", title="", target=dict(type="frame", frameId="intro"),
                transition=dict(duration=620, bend=0), notes="PRIVATE", effects=[], visibility=[])
    return dict(version=8, title="Photos", frames=[frame, canvas], story=[stop], connections=[])


def style(key="photo", **patch):
    return dict(op="set_image", id=key, **patch)


class ImageProjectionTests(unittest.TestCase):
    def test_share_only_valid_image_specific_settings(self):
        deck = source()
        photo = deck["frames"][0]["items"][0]
        photo.update(STYLE, extra={"private": "PRIVATE"})
        deck["frames"][0]["items"].append(dict(id="box", type="shape", mask="PRIVATE", filter="PRIVATE"))
        public = audience_deck(deck)
        self.assertNotIn("PRIVATE", json.dumps(public))
        shared, box = public["frames"][0]["items"]
        self.assertEqual({key: shared[key] for key in STYLE}, STYLE)
        self.assertEqual(shared["src"], PHOTO["src"])
        self.assertFalse({"mask", "filter"}.intersection(box))
        for key, value in (("mask", "url(PRIVATE)"), ("filter", {"notes": "PRIVATE"}),
                           ("brightness", False), ("contrast", 201), ("brightness", 1.5)):
            photo[key] = value
            with self.subTest(key=key), self.assertRaises(APIError) as failure:
                audience_deck(deck)
            self.assertNotIn("PRIVATE", str(failure.exception))
            photo[key] = STYLE[key]

    def test_legacy_crop_and_flip_fields_remain_compatible(self):
        deck = source()
        deck["version"] = 7
        legacy = dict(zoom=132.125, cropX=25.5, cropY=90, flipX=True, flipY=False)
        deck["frames"][0]["items"][0].update(legacy)
        image = audience_deck(deck)["frames"][0]["items"][0]
        self.assertEqual({key: image[key] for key in legacy}, legacy)
        self.assertFalse({"mask", "filter", "brightness", "contrast"}.intersection(image))


@unittest.skipIf(apply_operations is None, "Install the optional MCP dependencies.")
class ImageOperationTests(unittest.TestCase):
    def test_patch_frame_and_canvas_without_touching_originals(self):
        deck = source()
        before = deepcopy(deck)
        batch = operations_adapter.validate_json(json.dumps([
            style(**STYLE), style("loose", zoom=100, cropY=100, mask="diamond", filter="mono"),
            style(cropX=44.5, flipX=False, brightness=100),
        ]))
        updated = apply_operations(deck, batch)
        expected = deepcopy(deck)
        photo = expected["frames"][0]["items"][0]
        photo.update(STYLE, cropX=44.5)
        del photo["flipX"], photo["brightness"]
        expected["frames"][1]["items"][0].update(zoom=100, cropY=100, mask="diamond", filter="mono")
        self.assertEqual(updated, expected)
        self.assertEqual(deck, before)
        self.assertEqual(json.loads(encode(updated)), expected)

    def test_null_clears_one_reset_clears_all_and_preserves_artwork(self):
        deck = apply_operations(source(), [style(**STYLE)])
        for field in STYLE:
            with self.subTest(field=field):
                changed = apply_operations(deck, [style(**{field: None})])
                expected = {**PHOTO, **STYLE}
                del expected[field]
                self.assertEqual(changed["frames"][0]["items"][0], expected)
        self.assertEqual(apply_operations(deck, [style(reset=True)]), source())
        replaced = apply_operations(deck, [style(reset=True, mask="oval", filter="sepia", contrast=100)])
        self.assertEqual(replaced["frames"][0]["items"][0], dict(PHOTO, mask="oval", filter="sepia"))

    def test_inspection_keeps_effects_without_media_or_private_data(self):
        deck = apply_operations(source(), [style(**STYLE)])
        info = inspect_frame(Snapshot("deck", "0" * 64, deck), "intro")
        image = info["objects"]["entries"][0]
        self.assertEqual({key: image[key] for key in STYLE}, STYLE)
        self.assertTrue(image["external_link"])
        for secret in ("PRIVATE", "src", "base64", PHOTO["href"]):
            self.assertNotIn(secret, json.dumps(info))
        copied = insert_layout(source(), deck, "intro")
        clone = copied["frames"][-1]["items"][0]
        self.assertEqual({key: clone[key] for key in STYLE}, STYLE)
        self.assertEqual(clone["src"], PHOTO["src"])

    def test_invalid_inputs_and_unsupported_targets_are_atomic(self):
        schema = operations_adapter.json_schema()
        ref = schema["items"]["discriminator"]["mapping"]["set_image"]
        operation = schema["$defs"][ref.split("/")[-1]]
        self.assertFalse(operation["additionalProperties"])
        self.assertEqual(operation["minProperties"], 3)
        deck = source()
        deck["frames"][0]["items"].extend([
            dict(PHOTO, id="locked", locked=True),
            dict(PHOTO, id="plot-ring-demo", groupId="chart-demo"),
            dict(id="label", type="text", x=0, y=0, w=100, h=50, text="Caption"),
        ])
        before = deepcopy(deck)
        invalid = [style(), style(reset=False), style(reset=None)]
        invalid.extend(style(key, reset=True) for key in ["missing", "locked", "label", "plot-ring-demo"])
        for key, values in {"zoom": [99, 601, True], "cropX": [-1, 101], "cropY": [101, "0"],
                            "flipX": [1], "flipY": ["yes"], "mask": ["circle"], "filter": ["url(PRIVATE)"],
                            "brightness": [False, 1.5, 201], "contrast": [-1, "2", 900],
                            "src": ["PRIVATE"], "x": [40], "text": ["Override"]}.items():
            invalid.extend(style(**{key: value}) for value in values)
        for op in invalid:
            with self.subTest(op=op), self.assertRaises(ValueError) as failure:
                apply_operations(deck, [style("loose", mask="oval"), op])
            self.assertNotIn("PRIVATE", str(failure.exception))
            self.assertEqual(deck, before)

    def test_round_trip_masks_and_filters_through_browser_model(self):
        if __package__:
            from .test_operations import parse_with_browser_model
        else:
            from test_operations import parse_with_browser_model
        for mask, effect in zip(["round", "oval", "diamond", "hexagon", "arch"],
                                ["mono", "sepia", "vivid", "cool", "warm"]):
            patch = dict(STYLE, mask=mask, filter=effect)
            deck = apply_operations(source(), [style(**patch), style("loose", zoom=600, contrast=0)])
            self.assertEqual(parse_with_browser_model(deck), deck)
