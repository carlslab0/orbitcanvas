"""Embedded clips retain playback settings when shared with an audience."""
import json
import unittest

from server.collab import APIError, audience_deck


def clip(name, kind):
    return dict(id=name, type=kind, x=10, y=12, w=180, h=90, text=name,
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
        public = audience_deck(self.deck)
        self.assertNotIn("PRIVATE", json.dumps(public))
        self.assertEqual(public["frames"][0]["items"], self.clips)

    def test_invalid_clip_ranges(self):
        for bad in (dict(clipEnd=1.2159), dict(clipStart=4.2), dict(clipEnd=-2),
                    dict(clipStart="2"), dict(clipEnd=True), dict(clipStart=-.1)):
            self.clips[0].update(clipStart=1.216, clipEnd=4.2)
            self.clips[0].update(bad)
            with self.subTest(bad=bad), self.assertRaises(APIError):
                audience_deck(self.deck)
