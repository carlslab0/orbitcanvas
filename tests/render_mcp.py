"""Run python3 tests/render_mcp.py after installing Playwright and its Chromium build."""
import asyncio
from base64 import b64decode, b64encode
from io import BytesIO
import json
from pathlib import Path
import re
import shutil
import struct
import subprocess
import sys
import unittest
from unittest.mock import patch
from zipfile import ZipFile

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from orbit_mcp.render import render, RenderError

SECRET = "private-note-not-for-audience"
TEXT = "</script><script>window.injected=true</script>"
PICTURE = ("data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR"
           "42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=")


def fixture():
    # The first target has been deleted, so the two playable steps differ
    # from both their raw story positions and the order of the frame array.
    return {
        "version": 7, "title": TEXT,
        "frames": [
            {"id": "green", "title": "", "x": 800, "items": [
                {"id": "square", "type": "shape", "x": 155, "y": 60, "w": 250,
                 "h": 200, "color": "#00a154"}]},
            {"id": "intro", "title": "Welcome", "items": [
                {"id": "picture", "type": "image", "src": PICTURE, "x": 0, "y": 0, "w": 10, "h": 10},
                {"id": "caption", "type": "text", "text": TEXT, "jumpId": "s2", "w": 450}]},
        ],
        "story": [
            {"type": "stop", "id": "lost", "notes": SECRET, "target": {"type": "frame", "frameId": "missing"}},
            {"type": "section", "id": "chapter", "title": "A chapter", "children": [
                {"type": "stop", "id": "s1", "target": {"type": "frame", "frameId": "intro"}},
                {"type": "stop", "id": "s2", "notes": SECRET, "target": {"type": "frame", "frameId": "green"},
                 "effects": [{"id": "effect", "kind": "fade-in", "itemId": "square"}]},
            ]},
        ],
        "connections": [],
    }


class RendererGuardTests(unittest.IsolatedAsyncioTestCase):
    async def test_invalid_inputs_never_launch_the_browser(self):
        with patch("orbit_mcp.render._run") as worker:
            for stop in (0, -2, 1.5, True):
                with self.assertRaisesRegex(RenderError, "start at 1"):
                    await render(fixture(), "png", stop=stop)
            with self.assertRaises(RenderError):
                await render(fixture(), "exe")
            with self.assertRaises(RenderError):
                await render({"frames": [{}] * 161}, "html")
            for src in ("file:///private.txt", "https://example.org/cat.png", "data:image/svg+xml;base64,QQ=="):
                deck = fixture()
                deck["frames"][1]["items"][0]["src"] = src
                with self.assertRaisesRegex(RenderError, "embedded"):
                    await render(deck, "html")
            worker.assert_not_awaited()

    async def test_notes_and_internal_errors_stay_private(self):
        deck = fixture()
        with patch("orbit_mcp.render._run", side_effect=RuntimeError("/private/path")) as worker:
            with self.assertRaises(RenderError) as raised:
                await render(deck, "png")
            self.assertNotIn("/private/path", str(raised.exception))
            self.assertNotIn(SECRET.encode(), worker.await_args.args[0])
            self.assertEqual(deck["story"][1]["children"][1]["notes"], SECRET)
        with patch("orbit_mcp.render._run", side_effect=asyncio.TimeoutError):
            with self.assertRaisesRegex(RenderError, "timed out"):
                await render(deck, "png")


class ChromiumRendererTests(unittest.IsolatedAsyncioTestCase):
    async def test_offline_preview_and_player(self):
        from playwright.async_api import async_playwright, expect
        deck = fixture()
        png = await render(deck, "png", stop=2)
        self.assertEqual(png[:8], b"\x89PNG\r\n\x1a\n")
        self.assertEqual(struct.unpack_from(">II", png, 16), (1280, 720))
        html = await render(deck, "html")
        self.assertNotIn(SECRET.encode(), html)
        self.assertNotIn(TEXT.encode(), html)
        self.assertNotIn(str(Path.cwd()).encode(), html)
        self.assertIn(PICTURE.encode(), html)
        async with async_playwright() as pw:
            browser = await pw.chromium.launch()
            try:
                page = await browser.new_page(offline=True, reduced_motion="reduce")
                page.set_default_timeout(5000)
                requests = []
                page.on("request", lambda request: requests.append(request.url))
                await page.set_content(html.decode())
                await expect(page.locator("#presentation-progress")).to_have_text("1 / 2")
                await expect(page.locator(".item-text")).to_have_text(TEXT)
                self.assertFalse(await page.evaluate("Boolean(window.injected)"))
                await page.click(".item-text")
                await expect(page.locator("#presentation-progress")).to_have_text("2 / 2")
                self.assertFalse(requests)
                # The second step has a green object hidden until a reveal. As in the
                # PDF export, the MCP still preview needs to show all elements.
                pixels = await page.evaluate("""async src => {
                    const image = new Image();
                    image.src = 'data:image/png;base64,' + src;
                    await image.decode();
                    const canvas = document.createElement('canvas');
                    canvas.width = 1280;
                    canvas.height = 720;
                    const ctx = canvas.getContext('2d');
                    ctx.drawImage(image, 0, 0);
                    const sample = (x,y) => Array.from(ctx.getImageData(x,y,1,1).data);
                    return [sample(640,360), sample(0,0), sample(1279,719), sample(1279,0), sample(0,719)];
                }""", b64encode(png).decode())
                self.assertEqual(pixels[0], [0, 161, 84, 255])
                # All four corners belong to the dark stage, never the light
                # editor sidebars, header, footer or floating controls.
                for corner in pixels[1:]:
                    self.assertLess(max(corner[:3]), 100)
            finally:
                await browser.close()

    async def test_static_slide_exports(self):
        pdf = await render(fixture(), "pdf")
        self.assertTrue(pdf.startswith(b"%PDF-"))
        self.assertEqual(len(re.findall(rb"/Type\s*/Page\b", pdf)), 2)
        self.assertNotIn(SECRET.encode(), pdf)
        deck = fixture()
        group = "private-editor-group"
        deck["frames"][1].update(x=0, y=0, w=700, h=440)
        # Two adjacent, fully visible items. A clipped object goes in the background.
        deck["frames"][1]["items"].extend([
            dict(id="left", type="shape", x=75, y=240, w=100, h=70, color="#e56841", groupId=group),
            dict(id="right", type="circle", x=225, y=240, w=80, h=80, color="#00a154", groupId=group)
        ])
        editable = await render(deck, "pptx-editable")
        with ZipFile(BytesIO(editable)) as archive:
            slides = [path for path in archive.namelist() if re.fullmatch(r"ppt/slides/slide\d+\.xml", path)]
            self.assertEqual(len(slides), 2)
            self.assertIn(b"<p:grpSp>", archive.read("ppt/slides/slide1.xml"))
            for path in archive.namelist():
                data = archive.read(path)
                self.assertNotIn(SECRET.encode(), data)
                self.assertNotIn(group.encode(), data)
        pptx = await render(fixture(), "pptx")
        with ZipFile(BytesIO(pptx)) as archive:
            slides = [path for path in archive.namelist() if re.fullmatch(r"ppt/slides/slide\d+\.xml", path)]
            self.assertEqual(len(slides), 2)
            for path in archive.namelist():
                self.assertNotIn(SECRET.encode(), archive.read(path))

    @unittest.skipUnless(shutil.which("node"), "Requires Node.js to construct a native chart.")
    async def test_native_chart_and_untrusted_svg(self):
        source = """
          import {chartItems} from './charts.js';
          const rows = [{label:'Blue', value:23}, {label:'Teal', value:47}];
          console.log(JSON.stringify(chartItems({type:'donut', title:'Palette', color:'#1051bd', rows})));
        """
        items = json.loads(await asyncio.to_thread(subprocess.check_output,
            ["node", "--input-type=module", "-e", source], cwd=Path(__file__).resolve().parents[1], timeout=10))
        chart = next(item for item in items if item["type"] == "image")
        deck = fixture()
        deck["frames"][1].update(items=items, w=800, h=450, title="")
        html = await render(deck, "html")
        self.assertIn(chart["src"].encode(), html)
        self.assertIn(b"Palette", html)
        prefix, data = chart["src"].split(",")
        unsafe = b64decode(data).replace(b"</svg>", b"<script>window.injected=true</script></svg>")
        chart["src"] = prefix + "," + b64encode(unsafe).decode()
        with self.assertRaisesRegex(RenderError, "embedded"):
            await render(deck, "html")

    async def test_unplayable_deck_and_out_of_range_stop(self):
        with self.assertRaisesRegex(RenderError, "playable story"):
            await render(fixture(), "png", stop=3)
        with self.assertRaisesRegex(RenderError, "playable story"):
            await render({**fixture(), "story": []}, "html")
        with self.assertRaisesRegex(RenderError, "could not open"):
            await render({**fixture(), "version": 999}, "html")


if __name__ == "__main__":
    unittest.main(verbosity=2)
