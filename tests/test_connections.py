"""Styled frame connectors, atomic MCP edits and public sharing projections."""
from copy import deepcopy
import json
import unittest

from collab import APIError, audience_deck

try:
    from orbit_mcp.operations import apply_operations, operations_adapter
    from orbit_mcp.storage import Snapshot, encode
    from orbit_mcp.views import inspect_story
except ModuleNotFoundError as error:
    if error.name != "pydantic":
        raise
    apply_operations = None


LINK = {"id": "route", "from": "a", "to": "b", "label": "Next"}
STYLE = dict(color="#17acde", weight=16, dash="dashed", heads="both", bend=-100)
DEFAULTS = dict(weight=4, dash="solid", heads="end", bend=0)
ADD = dict(LINK, op="add_connection")
UPDATE = dict(op="update_connection", id="route")
DELETE = dict(op="delete_connection", id="route")


def source():
    frames = [dict(id=key, x=i * 650, y=0, w=560, h=320, theme="white",
                   title=key.upper(), subtitle="", items=[]) for i, key in enumerate(("a", "b"))]
    stop = dict(type="stop", id="overview", title="Overview", notes="PRIVATE",
                target=dict(type="wide", frameIds=["a", "b"]), transition=dict(duration=620, bend=0),
                effects=[], visibility=[])
    return dict(version=8, title="Routes", frames=frames, story=[stop], connections=[])


class ConnectionProjectionTests(unittest.TestCase):
    def test_public_styles_and_legacy_links(self):
        deck = source()
        deck["version"] = 7
        deck["connections"] = [dict(LINK, notes="PRIVATE"),
                               dict(LINK, id="other", **STYLE, metadata={"speaker": "PRIVATE"})]
        public = audience_deck(deck)
        self.assertNotIn("PRIVATE", json.dumps(public))
        self.assertEqual(public["connections"], [LINK, dict(LINK, id="other", **STYLE)])

    def test_untrusted_style_values_are_rejected(self):
        deck = source()
        for key, value in [("weight", False), ("weight", 17), ("bend", 101), ("bend", -2.5),
                           ("dash", "PRIVATE"), ("heads", {"note": "PRIVATE"}),
                           ("color", "#aabbcc;url(PRIVATE)")]:
            deck["connections"] = [{**LINK, key: value}]
            with self.subTest(key=key), self.assertRaises(APIError) as failure:
                audience_deck(deck)
            self.assertNotIn("PRIVATE", str(failure.exception))


@unittest.skipIf(apply_operations is None, "Install the optional MCP dependencies.")
class ConnectionEditTests(unittest.TestCase):
    def test_create_patch_and_read_public_styles(self):
        deck = source()
        operations = [dict(ADD, **STYLE), dict(UPDATE, color="#AB13EB", label="Look here", bend=75)]
        batch = operations_adapter.validate_json(json.dumps(operations))
        changed = apply_operations(deck, batch)
        expected = {**LINK, **STYLE, "color": "#ab13eb", "label": "Look here", "bend": 75}
        self.assertEqual(changed["connections"], [expected])
        self.assertEqual(deck["connections"], [])
        changed["connections"][0]["notes"] = "PRIVATE"
        updated = apply_operations(changed, [dict(UPDATE, heads="none", weight=1)])
        self.assertIn("PRIVATE", json.loads(encode(updated))["connections"][0]["notes"])
        view = inspect_story(Snapshot("routes", "a" * 64, updated))
        self.assertNotIn("PRIVATE", json.dumps(view))
        self.assertEqual(view["connections"]["entries"], [dict(expected, heads="none", weight=1)])

    def test_clear_one_style_or_restore_all_defaults(self):
        deck = apply_operations(source(), [dict(ADD, **STYLE)])
        for key in STYLE:
            with self.subTest(key=key):
                result = apply_operations(deck, [{**UPDATE, key: None}])
                expected = {**LINK, **STYLE}
                del expected[key]
                self.assertEqual(result["connections"], [expected])
        cleared = apply_operations(deck, [dict(UPDATE, **DEFAULTS, color=None, label="")])
        self.assertEqual(cleared["connections"], [dict(LINK, label="")])
        self.assertEqual(apply_operations(source(), [dict(ADD, **DEFAULTS)])["connections"], [LINK])

    def test_delete_is_scoped_and_batch_lookup_stays_current(self):
        deck = source()
        second = dict(LINK, id="second", label="Another route")
        deck["connections"].append(second)
        edited = apply_operations(deck, [ADD, dict(UPDATE, dash="dotted"), DELETE])
        self.assertEqual(edited, deck)
        changed = apply_operations(deck, [dict(DELETE, id="second"), ADD])
        self.assertEqual(changed["connections"], [LINK])
        self.assertEqual(changed["story"], deck["story"])
        self.assertEqual(changed["frames"], deck["frames"])
        self.assertEqual(deck["connections"], [second])

    def test_schema_rejects_bad_styles_endpoints_and_empty_updates(self):
        schema = operations_adapter.json_schema()
        operations = schema["items"]["discriminator"]["mapping"]
        for name in ("add_connection", "update_connection", "delete_connection"):
            definition = schema["$defs"][operations[name].split("/")[-1]]
            self.assertFalse(definition["additionalProperties"])
        invalid = [UPDATE, dict(UPDATE, to="a"), {**UPDATE, "from": "b"}, dict(DELETE, label="X")]
        for key, values in {"weight": [0, 17, 1.5, True], "bend": [-101, 101, False, "-4"],
                            "dash": ["dots"], "heads": ["start"], "color": ["red", "#abc", "#abcdef00"],
                            "label": [None, "🚀" * 31], "notes": ["PRIVATE"]}.items():
            invalid.extend({**op, key: value} for value in values for op in (ADD, UPDATE))
        for op in invalid:
            with self.subTest(op=op), self.assertRaises(ValueError) as failure:
                operations_adapter.validate_python([op])
            self.assertNotIn("PRIVATE", str(failure.exception))

    def test_failed_connection_batches_are_atomic(self):
        deck = apply_operations(source(), [dict(op="add_canvas", id="canvas"), ADD])
        before = deepcopy(deck)
        for op in [ADD, dict(ADD, id="loop", to="a"), dict(ADD, id="free", to="canvas"),
                   dict(ADD, id="bad", to="missing"), dict(UPDATE, id="overview", color="#aabbcc"),
                   dict(DELETE, id="missing"), dict(DELETE, id="a")]:
            with self.subTest(op=op), self.assertRaisesRegex(ValueError, "Operation 2"):
                apply_operations(deck, [dict(UPDATE, label="Changed"), op])
            self.assertEqual(deck, before)
        with self.assertRaisesRegex(ValueError, "Unknown connection"):
            apply_operations(deck, [DELETE, dict(UPDATE, bend=20)])
        self.assertEqual(deck, before)

    def test_model_round_trip_with_default_and_custom_styles(self):
        if __package__:
            from .test_operations import parse_with_browser_model
        else:
            from test_operations import parse_with_browser_model
        deck = apply_operations(source(), [
            ADD, dict(ADD, id="other", **STYLE),
            dict(ADD, id="reverse", weight=1, dash="dotted", heads="none", bend=100),
        ])
        self.assertEqual(parse_with_browser_model(deck), deck)
