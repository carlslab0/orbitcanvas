"""Filesystem boundary and revision checks for Orbit MCP."""
import copy
import hashlib
import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from orbit_mcp.storage import Workspace, WorkspaceError


def sample():
    return {
        "version": 8, "title": "Field notes",
        "frames": [{"id": "intro", "x": 0, "y": 0, "w": 560, "h": 320, "items": [
            {"id": "greeting", "type": "text", "text": "Hi", "x": 40, "y": 30, "w": 120, "h": 35},
        ]}],
        "story": [{"id": "start", "type": "stop", "target": {"type": "frame", "frameId": "intro"},
                   "notes": "private", "effects": [], "visibility": [], "transition": {"duration": 800}}],
        "connections": [],
    }


class Files(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.directory = Path(tmp.name) / "Local projects"
        self.directory.mkdir()
        self.store = Workspace(self.directory, writable=True)
        self.name = "Field_01-EN"
        self.path = self.directory / (self.name + ".orbit.json")
        self.start = self.store.save(self.name, sample())

    def test_open_revisions_and_listing(self):
        self.assertEqual(self.start.revision, hashlib.sha256(self.path.read_bytes()).hexdigest())
        self.assertEqual(self.store.load(self.name).deck, sample())
        for unrelated in ["draft.orbit.json.txt", "a.pdf", "foo.json", ".private.orbit.json", "LPT1.orbit.json"]:
            (self.directory / unrelated).write_text("non-deck")
        (self.directory / "folder.orbit.json").mkdir()
        self.assertEqual(self.store.names(), [self.name])

    def test_filename_boundary(self):
        for name in ["..", ".hidden", "../outside", "sub/file", "foo%20", "/file", "NUL", "con", "aux",
                     "D:\\test", "large" * 20, "-leading", "a.orbit.json", "a\n", ""]:
            with self.subTest(name=name), self.assertRaises(WorkspaceError):
                self.store.save(name, sample())
        self.assertEqual(self.store.names(), [self.name])

    def test_reject_links(self):
        for kind in ("symlink", "hardlink"):
            link = self.directory / (kind + ".orbit.json")
            outside = self.directory.parent / (kind + ".orbit.json")
            outside.write_text(json.dumps(sample()))
            try:
                if kind == 'symlink':
                    link.symlink_to(outside)
                else:
                    os.link(outside, link)
            except OSError:
                self.skipTest("Links unavailable on this filesystem")
            self.assertNotIn(kind, self.store.names())
            with self.assertRaises(WorkspaceError):
                self.store.load(kind)
            with self.assertRaises(WorkspaceError):
                self.store.save(kind, sample(), expected=hashlib.sha256(outside.read_bytes()).hexdigest())
            self.assertEqual(json.loads(outside.read_text()), sample())

    def test_no_overwrite_on_collision_or_stale_revision(self):
        before = self.path.read_bytes()
        with self.assertRaisesRegex(WorkspaceError, "exists"):
            self.store.save(self.name, {**sample(), "title": "Other"})
        self.assertEqual(before, self.path.read_bytes())
        self.path.write_bytes(before + b"\n")
        with self.assertRaisesRegex(WorkspaceError, "conflict"):
            self.store.save(self.name, sample(), expected=self.start.revision)
        self.assertEqual(self.path.read_bytes(), before + b"\n")
        new = self.store.save(self.name, {**sample(), "title": "New"},
                              expected=self.store.load(self.name).revision)
        self.assertEqual(new.deck['title'], 'New')
        self.assertNotEqual(new.revision, self.start.revision)

    def test_atomic_replacement_during_open_is_a_revision_conflict(self):
        # Another process commits after lstat() but before open(). Even a
        # perfectly valid new file must not be used as if it were the old one.
        replacement = self.directory / 'replacement.tmp'
        replacement.write_text(json.dumps({**sample(), "title": "New version"}))
        original_open = os.open

        def replace_then_open(path, flags):
            os.replace(replacement, path)
            return original_open(path, flags)

        with patch("orbit_mcp.storage.os.open", side_effect=replace_then_open):
            with self.assertRaisesRegex(WorkspaceError, "conflict"):
                self.store.load(self.name)
        self.assertEqual(self.store.load(self.name).deck["title"], "New version")
        with self.assertRaisesRegex(WorkspaceError, "conflict"):
            self.store.save(self.name, sample(), expected=self.start.revision)

    def test_detached_regular_file_is_rejected_as_conflict(self):
        old = self.path.lstat()
        detached = os.stat_result((*old[:3], 0, *old[4:]))
        original = Path.lstat
        with patch.object(Path, 'lstat', lambda path: detached if path == self.path else original(path)):
            with self.assertRaisesRegex(WorkspaceError, "conflict"):
                self.store.load(self.name)

    def test_read_only_never_creates_a_lock_or_file(self):
        folder = self.directory / "read-only"
        folder.mkdir()
        file = folder / 'test.orbit.json'
        file.write_bytes(self.path.read_bytes())
        store = Workspace(folder, render=True)
        self.assertEqual(store.load('test').deck, sample())
        with self.assertRaises(WorkspaceError):
            store.save('new', sample())
        with self.assertRaises(WorkspaceError):
            store.export('new', 'html', b'hi')
        self.assertEqual(list(folder.iterdir()), [file])

    def test_invalid_decks(self):
        for data in [b"{}", b"null", b"\xff", b'{"a":1,"a":2}', b'{"version":NaN}',
                     b'{"value":"\\udc00"}', json.dumps({**sample(), "version": 9}).encode(),
                     json.dumps({**sample(), "story": [{}]}).encode(),
                     json.dumps({**sample(), "connections": [{"id": "intro"}]}).encode()]:
            self.path.write_bytes(data)
            with self.assertRaises(WorkspaceError):
                self.store.load(self.name)
        with patch("orbit_mcp.storage.MAX_BYTES", 8):
            with self.assertRaises(WorkspaceError):
                self.store.save("oversize", sample())
            with self.assertRaises(WorkspaceError):
                self.store.load(self.name)

    def test_replace_failure_preserves_original(self):
        before = set(self.directory.iterdir())
        with patch("orbit_mcp.storage.os.replace", side_effect=OSError("internal path should be hidden")):
            with self.assertRaises(WorkspaceError) as raised:
                self.store.save(self.name, {**sample(), "title": "Uncommitted"}, expected=self.start.revision)
        self.assertNotIn('internal path', str(raised.exception))
        self.assertEqual(set(self.directory.iterdir()), before)
        self.assertEqual(self.store.load(self.name), self.start)

    def test_exports_are_create_only(self):
        store = Workspace(self.directory, writable=True, render=True)
        self.assertEqual(store.export("sample", "png", b"png"), "sample.png")
        with self.assertRaises(WorkspaceError):
            store.export("sample", "png", b"new")
        with self.assertRaises(WorkspaceError):
            store.export("sample", "orbit.json", b"x")
        self.assertEqual((self.directory / 'sample.png').read_bytes(), b'png')

    def test_workspace_replacement(self):
        self.directory.rename(self.directory.with_name('Old'))
        self.directory.mkdir()
        with self.assertRaises(WorkspaceError):
            self.store.names()
        with self.assertRaises(WorkspaceError):
            self.store.save("new", sample())

    def test_projections(self):
        try:
            from orbit_mcp import views
            from orbit_mcp.operations import apply_operations
        except ModuleNotFoundError as e:
            if e.name == 'pydantic':
                self.skipTest('Optional MCP dependencies not installed')
            raise
        deck = copy.deepcopy(self.start.deck)
        deck["story"].insert(0, {"type": "stop", "id": "gone", "target": {"type":"frame","frameId":"missing"}})
        deck["frames"][0]["items"].append({"id": "photo", "type": "image", "x": 0, "y": 0, "w": 100, "h": 80,
                                           "runs": 1, "color": "a" * 10000, "src": "https://example.invalid/private"})
        deck = apply_operations(deck, [{"op":"update_item", "id":"photo","text":"City at dawn"}])
        snap = self.store.save("test", deck)
        result = views.inspect_story(snap)
        self.assertEqual([s["playable_index"] for s in result["story"]["entries"]], [None, 1])
        frame = views.inspect_frame(snap, "intro")
        self.assertEqual(frame["objects"]["entries"][1]["text"], "City at dawn")
        self.assertNotIn('private', json.dumps([result, frame]))
        self.assertLess(len(json.dumps(frame)), 2000)


if __name__ == "__main__":
    unittest.main()
