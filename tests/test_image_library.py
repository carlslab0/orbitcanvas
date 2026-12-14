"""Filesystem, image normalization and privacy checks for opt-in MCP photography."""
from base64 import b64decode
from hashlib import sha256
from io import BytesIO
import os
from pathlib import Path
from random import Random
import sys
import tempfile
import unittest
from unittest.mock import patch

from orbit_mcp.images import ImageLibrary
from orbit_mcp.storage import WorkspaceError

try:
    from PIL import Image, PngImagePlugin, features
except ImportError:
    Image = None


def revision(path):
    return sha256(path.read_bytes()).hexdigest()


class OptionalImages(unittest.TestCase):
    def test_dependency_only_required_for_library(self):
        with tempfile.TemporaryDirectory() as folder, patch.dict(sys.modules, {"PIL": None}):
            with self.assertRaisesRegex(WorkspaceError, "Pillow"):
                ImageLibrary(folder)


@unittest.skipIf(Image is None, "Install the optional images extra")
class Library(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name) / "Private folder"
        self.root.mkdir()
        self.library = ImageLibrary(self.root)
        self.path = self.root / "main_01-Pic.PNG"
        Image.new("RGB", (37, 29), "#de4700").save(self.path)

    def decode(self, path, mime="image/jpeg"):
        before = revision(path)
        result = self.library.load(path.name, before)
        self.assertEqual(set(result), {"src", "width", "height"})
        prefix, encoded = result["src"].split(",", 1)
        self.assertEqual(prefix, f"data:{mime};base64")
        data = b64decode(encoded, validate=True)
        self.assertLessEqual(len(data), 2 * 1024**2)
        self.assertNotIn(b"SECRET", data)
        image = Image.open(BytesIO(data))
        image.load()
        self.assertEqual(image.size, (result["width"], result["height"]))
        self.assertEqual(image.format, "PNG" if mime == "image/png" else "JPEG")
        self.assertFalse(image.getexif())
        self.assertEqual(revision(path), before)
        return image

    def test_catalog_pagination_names_and_opaque_photo(self):
        self.assertEqual(self.library.root, self.root.resolve())
        first = self.root / ("A" * 64 + ".JpEg")
        Image.new("RGB", (1, 1)).save(first)
        for name in (".hidden.png", "a.txt", "a.b.png", "_leading.jpg", "a b.jpg", "a" * 65 + ".jpg"):
            (self.root / name).write_bytes(self.path.read_bytes())
        sub = self.root / "nested.jpg"
        sub.mkdir()
        (sub / "private.jpg").write_bytes(self.path.read_bytes())
        for offset, path in enumerate([first, self.path]):
            entry = {"image_id": path.name, "revision": revision(path), "bytes": path.stat().st_size}
            self.assertEqual(self.library.catalog(offset, 1),
                             {"entries": [entry], "offset": offset, "total": 2,
                              "next_offset": None if offset else 1})
        self.assertEqual(self.library.catalog(2, 1)["entries"], [])
        self.assertEqual(self.decode(self.path).size, (37, 29))

    def test_boundaries_and_path_free_errors(self):
        (self.root / "empty.jpg").touch()
        with (self.root / "large.png").open("wb") as stream:
            stream.truncate(10 * 1024**2 + 1)
        if hasattr(os, "mkfifo"):
            os.mkfifo(self.root / "pipe.jpg")
        self.assertEqual(self.library.catalog(0, 20)["total"], 1)
        for name in (None, {}, "", ".hidden.png", "../outside.jpg", "a/b.png", "a\\b.jpg",
                     str(self.path), "lpt9.png", "nul.jpg", "a.png\x00", "large.png", "empty.jpg",
                     "pipe.jpg", "a.jpg\n", "a.jpg%00", "bad.svg", "unknown.jpg", "A" * 65 + ".jpg"):
            with self.subTest(name=name), self.assertRaises(WorkspaceError) as error:
                self.library.load(name, revision(self.path))
            self.assertNotIn(str(self.root), str(error.exception))
        for args in ((-1, 20), (0, 0), (False, 1), (2, 1.5)):
            with self.assertRaises(WorkspaceError):
                self.library.catalog(*args)
        for path in (self.path, self.root / "missing", self.root.anchor, ""):
            with self.assertRaises(WorkspaceError) as error:
                ImageLibrary(path)
            self.assertNotIn("Private folder", str(error.exception))

    def test_links_are_neither_listed_nor_loaded(self):
        outside = self.root.parent / "outside.png"
        outside.write_bytes(self.path.read_bytes())
        alias = self.root.parent / "alias"
        try:
            alias.symlink_to(self.root, target_is_directory=True)
            (self.root / "link.png").symlink_to(outside)
            os.link(outside, self.root / "hardlink.png")
        except OSError:
            self.skipTest("Links unavailable on this filesystem")
        with self.assertRaises(WorkspaceError):
            ImageLibrary(alias)
        self.assertEqual(self.library.catalog(0, 20)["total"], 1)
        for name in ("link.png", "hardlink.png"):
            with self.assertRaises(WorkspaceError):
                self.library.load(name, revision(outside))

    def test_stale_revision_and_same_content_replacement(self):
        original = self.library.catalog(0, 1)["entries"][0]["revision"]
        for value in (None, "", original.upper(), "a" * 64, "xyz"):
            with self.assertRaisesRegex(WorkspaceError, "conflict"):
                self.library.load(self.path.name, value)
        replacement = self.root / "replacement.png"
        replacement.write_bytes(self.path.read_bytes())
        replacement.replace(self.path)
        with self.assertRaisesRegex(WorkspaceError, "conflict"):
            self.library.load(self.path.name, original)
        self.library.catalog(0, 1)
        self.decode(self.path)
        Image.new("RGB", (20, 20)).save(self.path)
        with self.assertRaisesRegex(WorkspaceError, "conflict"):
            self.library.load(self.path.name, original)

    def test_swaps_while_reading_and_replaced_root(self):
        def replace_file(data, expected):
            replacement = self.root / "replacement.png"
            replacement.write_bytes(data)
            replacement.replace(self.path)
            return {}

        def replace_root(data, expected):
            self.root.rename(self.root.parent / "old")
            self.root.mkdir()
            self.path.write_bytes(data)
            return {}

        for swap in (replace_file, replace_root):
            with patch.object(self.library, "_normalize", side_effect=swap), self.assertRaises(WorkspaceError):
                self.library.load(self.path.name, revision(self.path))
        with self.assertRaises(WorkspaceError):
            self.library.catalog(0, 20)
        with self.assertRaises(WorkspaceError):
            self.library.load(self.path.name, revision(self.path))

    def test_orientation_long_edge_and_metadata_removal(self):
        path = self.root / "rotate.jpg"
        exif = Image.Exif()
        exif[274], exif[270] = 6, "SECRET"
        Image.new("RGB", (3000, 750), "red").save(path, exif=exif, icc_profile=b"SECRET")
        self.assertEqual(self.decode(path).size, (512, 2048))

    def test_transparency_and_text_removal(self):
        info = PngImagePlugin.PngInfo()
        info.add_text("Description", "SECRET")
        Image.new("RGBA", (30, 30), (8, 24, 115, 93)).save(self.path, pnginfo=info)
        self.assertEqual(self.decode(self.path, "image/png").getpixel((0, 0)), (8, 24, 115, 93))

    def test_webp(self):
        if not features.check("webp"):
            self.skipTest("WebP decoder unavailable")
        path = self.root / "test.WeBp"
        Image.new("RGB", (70, 50), "red").save(path)
        self.assertEqual(self.decode(path).size, (70, 50))

    def test_large_incompressible_alpha_image_is_downscaled(self):
        raw = Random(23).randbytes(900 * 900 * 4)
        Image.frombytes("RGBA", (900, 900), raw).save(self.path, compress_level=0)
        self.assertGreater(self.path.stat().st_size, 2 * 1024**2)
        self.assertLess(self.decode(self.path, "image/png").width, 900)

    def test_unsupported_content_animation_and_pixel_limit(self):
        (self.root / "wrong.jpg").write_bytes(self.path.read_bytes())
        (self.root / "bad.png").write_bytes(b"SECRET")
        Image.new("1", (5000, 4001)).save(self.root / "huge.png")
        Image.new("RGB", (20, 20), "red").save(
            self.root / "moving.png", save_all=True, append_images=[Image.new("RGB", (20, 20))])
        for name in ("wrong.jpg", "bad.png", "huge.png", "moving.png"):
            with self.subTest(name=name), self.assertRaises(WorkspaceError) as error:
                self.library.load(name, revision(self.root / name))
            self.assertNotIn("SECRET", str(error.exception))
            self.assertNotIn(str(self.root), str(error.exception))
