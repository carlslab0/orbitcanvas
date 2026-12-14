"""MCP playback flags operate only on embedded clips and survive Orbit round trips."""
import asyncio
from copy import deepcopy
import json
from tempfile import TemporaryDirectory
import unittest

try:
    from orbit_mcp.operations import apply_operations, operations_adapter
except ModuleNotFoundError as error:
    if error.name != "pydantic":
        raise
    raise unittest.SkipTest("The optional MCP dependencies are not installed.") from error

from collab import audience_deck


def clip(name, kind):
    return dict(id=name, type=kind, x=10, y=12, w=180, h=90, text=name,
                src=f"data:{kind}/mp4;base64,QQ==")


class MediaOptionsTests(unittest.TestCase):
    def setUp(self):
        blank = dict(version=8, title="Launch", frames=[], story=[], connections=[])
        self.deck = apply_operations(blank, [
            dict(op="add_frame", id="intro", x=0, y=0),
            dict(op="add_item", id="label", type="text", text="Hello", frameId="intro", x=20, y=50),
            dict(op="add_stop", id="opening", target=dict(type="frame", frameId="intro")),
        ])
        self.deck["story"][0]["notes"] = "PRIVATE"
        self.deck["frames"][0]["items"].extend([
            dict(clip("voice", "audio"), loop=True),
            dict(clip("film", "video"), poster="data:image/jpeg;base64,QQ=="),
            dict(clip("locked", "audio"), locked=True),
        ])

    def test_patch_preserves_unmentioned_settings_and_sources(self):
        before = deepcopy(self.deck)
        patch = operations_adapter.validate_json(json.dumps([
            dict(op="set_media", id="voice", playOnEntry=True),
            dict(op="set_media", id="film", loop=True, muted=True, playOnEntry=True),
            dict(op="set_media", id="film", loop=False),
        ]))
        changed = apply_operations(self.deck, patch)
        self.assertEqual(self.deck, before)
        before["frames"][0]["items"][1]["playOnEntry"] = True
        before["frames"][0]["items"][2].update(playOnEntry=True, muted=True)
        self.assertEqual(changed, before)
        public = audience_deck(changed)
        self.assertNotIn("PRIVATE", json.dumps(public))
        self.assertEqual(public["frames"][0]["items"][1:3], before["frames"][0]["items"][1:3])
        restored = apply_operations(changed, [
            dict(op="set_media", id="voice", playOnEntry=False),
            dict(op="set_media", id="film", playOnEntry=False, muted=False),
        ])
        self.assertEqual(restored, self.deck)

    def test_partial_clip_edits_round_and_clear(self):
        def patch(deck, **changes):
            return apply_operations(deck, [dict(op="set_media", id="voice", **changes)])
        trimmed = patch(self.deck, clipStart=1.2155, clipEnd=4.2)
        voice = trimmed["frames"][0]["items"][1]
        self.assertEqual((voice["clipStart"], voice["clipEnd"]), (1.216, 4.2))
        self.assertTrue(voice["loop"])
        for bad in (dict(clipEnd=1.2159), dict(clipStart=4.2), dict(clipEnd=-2),
                    dict(clipStart="2"), dict(clipEnd=True), dict(clipStart=-.1)):
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                patch(trimmed, **bad)
        self.assertEqual((voice["clipStart"], voice["clipEnd"]), (1.216, 4.2))
        rest = patch(trimmed, clipEnd=None)
        self.assertEqual(rest["frames"][0]["items"][1]["clipStart"], 1.216)
        self.assertEqual(patch(rest, clipStart=0), self.deck)

    def test_operation_schema_and_strict_flags(self):
        schema = operations_adapter.json_schema()
        ref = schema["items"]["discriminator"]["mapping"]["set_media"]
        operation = schema["$defs"][ref.split("/")[-1]]
        self.assertFalse(operation["additionalProperties"])
        self.assertEqual(operation["minProperties"], 3)
        for flag in ("playOnEntry", "loop", "muted"):
            self.assertEqual(operation["properties"][flag]["type"], "boolean")
        for patch in ({}, {"loop": 1}, {"muted": "false"}, {"playOnEntry": None, "loop": True},
                      {"src": "https://example.invalid/clip", "loop": True}, {"autoPlay": True}):
            with self.subTest(patch=patch), self.assertRaises(ValueError):
                operations_adapter.validate_python([dict(op="set_media", id="voice", **patch)])

    def test_rejects_locked_missing_and_non_media_targets_atomically(self):
        before = deepcopy(self.deck)
        for key in ("locked", "label", "intro", "unknown"):
            with self.subTest(key=key), self.assertRaisesRegex(ValueError, "Operation 2"):
                apply_operations(self.deck, [
                    dict(op="set_media", id="film", loop=True),
                    dict(op="set_media", id=key, muted=True),
                ])
            self.assertEqual(self.deck, before)

    def test_discovery_preview_commit_and_public_inspection(self):
        try:
            from orbit_mcp.server import make_server
        except ModuleNotFoundError as error:
            if error.name != "mcp":
                raise
            self.skipTest("The optional MCP SDK is not installed.")
        from orbit_mcp.storage import Workspace
        from orbit_mcp.views import inspect_frame

        async def exercise(store):
            server = make_server(store)
            schema = next(tool.inputSchema for tool in await server.list_tools() if tool.name == "edit_deck")
            self.assertIn("set_media", json.dumps(schema))
            initial = store.save("launch", self.deck)
            args = dict(deck_id="launch", expected_revision=initial.revision,
                        operations=[dict(op="set_media", id="voice", playOnEntry=True)])
            await server.call_tool("edit_deck", {**args, "mode": "validate"})
            self.assertEqual(store.load("launch").revision, initial.revision)
            await server.call_tool("edit_deck", {**args, "mode": "commit"})
            result = inspect_frame(store.load("launch"), "intro")
            voice = result["objects"]["entries"][1]
            self.assertEqual((voice["playOnEntry"], voice["loop"], voice["muted"]), (True, True, False))
            for private in ("src", "poster", "PRIVATE", "base64"):
                self.assertNotIn(private, json.dumps(result))

        with TemporaryDirectory() as work:
            asyncio.run(exercise(Workspace(work, writable=True)))


if __name__ == "__main__":
    unittest.main()
