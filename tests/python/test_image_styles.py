"""Image styles in imported presentations."""
import unittest

if __package__:
    from .browser_model import parse_with_browser_model
else:
    from browser_model import parse_with_browser_model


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


class ImageStyleTests(unittest.TestCase):
    def test_legacy_crop_and_flip_fields_remain_compatible(self):
        deck = source()
        deck["version"] = 7
        legacy = dict(zoom=132.125, cropX=25.5, cropY=90, flipX=True)
        deck["frames"][0]["items"][0].update(legacy)
        image = parse_with_browser_model(deck)["frames"][0]["items"][0]
        self.assertEqual({key: image[key] for key in legacy}, legacy)
        self.assertFalse({"mask", "filter", "brightness", "contrast"}.intersection(image))

    def test_round_trip_masks_and_filters_through_browser_model(self):
        for mask, effect in zip(["round", "oval", "diamond", "hexagon", "arch"],
                                ["mono", "sepia", "vivid", "cool", "warm"]):
            deck = source()
            deck["frames"][0]["items"][0].update(STYLE, mask=mask, filter=effect)
            deck["frames"][1]["items"][0].update(zoom=600, contrast=0)
            self.assertEqual(parse_with_browser_model(deck), deck)
