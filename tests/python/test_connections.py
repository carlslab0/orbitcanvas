"""Styled frame connectors in imported presentations."""
import unittest

if __package__:
    from .browser_model import parse_with_browser_model
else:
    from browser_model import parse_with_browser_model


LINK = {"id": "route", "from": "a", "to": "b", "label": "Next"}
STYLE = dict(color="#17acde", weight=16, dash="dashed", heads="both", bend=-100)


def source():
    frames = [dict(id=key, x=i * 650, y=0, w=560, h=320, theme="white",
                   title=key.upper(), subtitle="", items=[]) for i, key in enumerate(("a", "b"))]
    stop = dict(type="stop", id="overview", title="Overview", notes="PRIVATE",
                target=dict(type="wide", frameIds=["a", "b"]), transition=dict(duration=620, bend=0),
                effects=[], visibility=[])
    return dict(version=8, title="Routes", frames=frames, story=[stop], connections=[])


class ConnectionTests(unittest.TestCase):
    def test_legacy_styles_and_links(self):
        deck = source()
        deck["version"] = 7
        deck["connections"] = [dict(LINK, notes="PRIVATE"),
                               dict(LINK, id="other", **STYLE, metadata={"speaker": "PRIVATE"})]
        imported = parse_with_browser_model(deck)
        self.assertEqual(imported["connections"], [LINK, dict(LINK, id="other", **STYLE)])

    def test_untrusted_styles_are_dropped(self):
        deck = source()
        deck["connections"] = [dict(LINK, color="#aabbcc;url(example)", heads={}, dash="other", weight=17, bend=101)]
        self.assertEqual(parse_with_browser_model(deck)["connections"], [LINK])

    def test_model_round_trip_with_default_and_custom_styles(self):
        deck = source()
        deck["connections"] = [
            LINK, dict(LINK, id="other", **STYLE),
            dict(LINK, id="reverse", weight=1, dash="dotted", heads="none", bend=100),
        ]
        self.assertEqual(parse_with_browser_model(deck), deck)
