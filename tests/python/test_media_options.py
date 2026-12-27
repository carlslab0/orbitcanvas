"""Embedded clips retain playback settings on import."""
import unittest

if __package__:
    from .browser_model import parse_with_browser_model
else:
    from browser_model import parse_with_browser_model


def clip(name, kind):
    return dict(id=name, type=kind, x=10, y=12, w=180, h=90, text=name, color="#22203e",
                src=f"data:{kind}/mp4;base64,QQ==")


class MediaOptionsTests(unittest.TestCase):
    def setUp(self):
        self.clips = [
            dict(clip("voice", "audio"), loop=True, playOnEntry=True, clipStart=1.216, clipEnd=4.2),
            dict(clip("film", "video"), poster="data:image/jpeg;base64,QQ==", muted=True, playOnEntry=True),
        ]
        frame = dict(id="intro", items=self.clips)
        stop = dict(type="stop", id="opening", target=dict(type="frame", frameId="intro"), notes="PRIVATE")
        self.deck = dict(version=8, title="Launch", frames=[frame], story=[stop], connections=[])

    def test_playback_settings_and_sources(self):
        parsed = parse_with_browser_model(self.deck)
        self.assertEqual(parsed["frames"][0]["items"], self.clips)

    def test_invalid_clip_ranges(self):
        for bad in (dict(clipEnd=1.2159), dict(clipStart=4.2), dict(clipEnd=-2), dict(clipEnd=True)):
            self.clips[0].update(clipStart=1.216, clipEnd=4.2)
            self.clips[0].update(bad)
            with self.subTest(bad=bad):
                voice = parse_with_browser_model(self.deck)["frames"][0]["items"][0]
                self.assertNotIn("clipEnd", voice)
