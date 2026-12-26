"""Browser and public projection checks for frame and canvas backgrounds."""
import unittest

from server.collab import APIError, audience_deck

if __package__:
    from .browser_model import parse_with_browser_model
else:
    from browser_model import parse_with_browser_model


MINT = dict(kind="gradient", color="#072442", color2="#056665", angle=55)
PHOTO = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII="


class BackgroundTests(unittest.TestCase):
    def setUp(self):
        frame = dict(id="intro", items=[], title="Intro")
        stop = dict(type="stop", id="open", target=dict(type="frame", frameId="intro"))
        self.deck = dict(version=8, frames=[frame], story=[stop], connections=[])

    def test_frame_and_canvas_fills(self):
        self.deck["frames"][0]["backdrop"] = MINT
        self.deck["backdrop"] = dict(kind="solid", color="#fafafa", ink="auto")
        for parsed in (parse_with_browser_model(self.deck), audience_deck(self.deck)):
            self.assertEqual(parsed["frames"][0]["backdrop"], dict(MINT, ink="auto"))
            self.assertEqual(parsed["backdrop"], self.deck["backdrop"])

    def test_existing_photo_projection_excludes_private_fields(self):
        backdrop = dict(kind="photo", x=80, y=68, shade=50, ink="auto", src=PHOTO)
        self.deck["frames"][0]["backdrop"] = dict(backdrop, privateField="speaker", color="speaker")
        audience = audience_deck(self.deck)
        self.assertNotIn("speaker", str(audience))
        self.assertEqual(audience["frames"][0]["backdrop"], backdrop)
        self.assertEqual(parse_with_browser_model(self.deck)["frames"][0]["backdrop"], backdrop)

    def test_invalid_fills(self):
        for bad in (dict(MINT, angle=420), dict(kind="solid", color="red"), dict(kind="photo")):
            self.deck["backdrop"] = bad
            with self.subTest(bad=bad), self.assertRaises(APIError):
                audience_deck(self.deck)
        for src in ("javascript:void(0)", "https://example.org/bg.jpg", "file:///example.png",
                    "data:image/svg+xml;base64,QQ==", PHOTO + "; color:red", "data:image/png;base64,AA'"):
            self.deck["backdrop"] = dict(kind="photo", src=src)
            with self.assertRaises(APIError):
                audience_deck(self.deck)
            self.assertNotIn("backdrop", parse_with_browser_model(self.deck))
