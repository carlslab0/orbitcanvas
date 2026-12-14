"""Optional, isolated rendering through the same editor and exporters as Orbit.html."""
import asyncio
import base64
import binascii
import json
import re
import secrets

from collab import APIError, audience_deck, identifier
from .views import walk

_MIB = 1024 * 1024
_FORMATS = frozenset({"png", "html", "pdf", "pptx", "pptx-editable", "webm"})
_RENDER_LOCK = asyncio.Lock()
_EDITOR = "https://orbit.invalid/"
_IMAGE = r"image/(?:jpeg|png|gif|webp)"
_MEDIA = r"(?:audio/(?:mpeg|mp4|wav|webm|ogg|aac|flac)|video/(?:mp4|webm|ogg))"


class RenderError(ValueError):
    """Safe, actionable error suitable for an MCP client."""


# Only the fixed, inert geometry emitted by charts.js is accepted as SVG.
# No user-supplied markup, style, text, URL or XML entity is allowed here.
_DONUT = re.compile(
    rb'<svg xmlns="http://www\.w3\.org/2000/svg" width="300" height="300" viewBox="0 0 300 300">'
    rb'(?:<circle cx="150" cy="150" r="148" fill="#[0-9a-fA-F]{6}"/>'
    rb'|<path d="[0-9 .MLAZ,]{1,250}" fill="#[0-9a-fA-F]{6}" stroke="white" stroke-width="2"/>){1,10}'
    rb'<circle cx="150" cy="150" r="96" fill="white"/></svg>'
)


def _donut(value):
    prefix = "data:image/svg+xml;base64,"
    if len(value) > 4096 or not value.startswith(prefix):
        return False
    try:
        svg = base64.b64decode(value[len(prefix):], validate=True)
    except (ValueError, binascii.Error):
        return False
    return bool(_DONUT.fullmatch(svg))


def _payload(deck: dict, *, groups=False) -> bytes:
    frames = deck["frames"]
    if len(frames) > 160 or sum(len(frame.get("items", [])) for frame in frames) > 2000:
        raise RenderError("Render up to 160 frames and 2,000 objects at a time.")
    if len(deck.get("connections", [])) > 500:
        raise RenderError("Render up to 500 frame connections at a time.")

    try:
        public = audience_deck(deck)
    except APIError:
        raise RenderError("Orbit could not open this deck. Re-export it from the editor and try again.") from None
    if sum(1 for _ in walk(public["story"])) > 500:
        raise RenderError("Render up to 500 story entries at a time.")

    if groups:
        # Keep grouping in the editable file without publishing editor IDs.
        for source, target in zip(frames, public["frames"], strict=True):
            aliases = {}
            for raw, item in zip(source.get("items", []), target["items"], strict=True):
                key = raw.get("groupId")
                if identifier(key):
                    item["groupId"] = aliases.setdefault(key, f"group-{len(aliases) + 1}")

    for frame in public["frames"]:
        for item in frame.get("items", []):
            for field in ("src", "poster"):
                value = item.get(field)
                if not value:
                    continue
                mime = _MEDIA if field == "src" and item["type"] in ("audio", "video") else _IMAGE
                if isinstance(value, str) and (
                        re.match(rf"data:{mime};base64,", value, re.I) or
                        (field == "src" and item["type"] == "image" and _donut(value))):
                    continue
                raise RenderError("Use embedded raster images, Orbit charts or clips. Rendering cannot fetch files or URLs.")

    data = json.dumps(public, ensure_ascii=False, allow_nan=False, separators=(",", ":")).encode()
    if len(data) > 25 * _MIB:
        raise RenderError("Choose a deck under 25 MB.")
    return data


# Keep the editor alive in the background. Use the same projection, playback geometry,
# media posters and reveal-all policy as static slide exports, without player controls.
_PREVIEW = """async stop => {
    const {audienceSnapshot} = await import('orbit/app');
    const {staticSlides} = await import('orbit/playback');
    const snapshot = audienceSnapshot();
    if (stop > snapshot.steps.length) return false;
    snapshot.steps = [snapshot.steps[stop - 1]];
    const [slide] = staticSlides(snapshot);
    const stage = document.createElement('main');
    stage.id = 'orbit-preview';
    stage.className = slide.className;
    // A Playwright screenshot includes overlapping fixed UI. Put the opaque
    // slide above even the transient import notification and floating tools.
    stage.style.zIndex = '2147483647';
    const viewport = document.createElement('div');
    viewport.className = 'viewport';
    viewport.innerHTML = slide.html;
    stage.append(viewport);
    document.body.append(stage);
    await document.fonts.ready;
    await Promise.all([...stage.querySelectorAll('img')].map(img => img.decode()));
    return true;
}"""


async def _export(browser, editor, data, format, stop):
    # A virtual HTTPS origin allows IndexedDB without file access or a listening socket.
    # No workspace path or deck content is interpolated into the page or executable JS.
    nonce = secrets.token_hex(16)
    editor = editor.replace("<script ", f'<script nonce="{nonce}" ')
    policy = (f"default-src 'none'; script-src 'nonce-{nonce}' data:; style-src 'unsafe-inline'; "
              "img-src data: blob:; media-src data: blob:; base-uri 'none'; form-action 'none'")

    async def route_request(route):
        if route.request.url == _EDITOR and route.request.resource_type == "document":
            await route.fulfill(body=editor, content_type="text/html; charset=utf-8",
                                headers={"Content-Security-Policy": policy})
        else:
            await route.abort()

    context = await browser.new_context(offline=True, service_workers="block", accept_downloads=True,
                                        viewport={"width": 1280, "height": 720}, reduced_motion="reduce")
    try:
        await context.route("**/*", route_request)
        page = await context.new_page()
        page.set_default_timeout(10000)
        await page.goto(_EDITOR)
        await page.locator("#offline-state").filter(has_text="Offline editor").wait_for(state="attached")
        await page.set_input_files("#import-file", {"name": "deck.orbit.json", "mimeType": "application/json",
                                                    "buffer": data})
        # Never export the default sample if importing the supplied deck failed.
        await page.locator("#toast:not([hidden])").wait_for(state="attached")
        if await page.text_content("#toast") != "Presentation imported":
            raise RenderError("Orbit could not open this deck. Re-export it from the editor and try again.")
        if await page.is_disabled("#present"):
            raise RenderError("Add at least one playable story stop before rendering.")

        if format == "png":
            if not await page.evaluate(_PREVIEW, stop):
                raise RenderError("Choose a stop within the playable story, starting at 1.")
            return await page.locator("#orbit-preview").screenshot(type="png", animations="disabled")

        if format in ("pdf", "pptx", "pptx-editable", "webm"):
            # Limit total rendering work for multi-page and animated exports.
            count, size = await page.evaluate("""async () => {
                const {audienceSnapshot} = await import('orbit/app');
                const {steps, html} = audienceSnapshot();
                return [steps.length, html.length];
            }""")
            if count > 100 or count * size > 96 * _MIB:
                raise RenderError("Split this deck into smaller parts before exporting.")

        if format == "webm":
            await page.click("#open-export")
            await page.select_option("#export-format", "webm")
            await page.wait_for_function("""() => !document.querySelector('#export-save').disabled ||
                document.querySelector('#export-message').classList.contains('out-error')""")
            if await page.is_disabled('#export-save'):
                raise RenderError("This Chromium build does not support WebM video export.")
        async with page.expect_download(timeout=150000 if format == "webm" else 30000) as event:
            if format == "webm":
                await page.click("#export-save")
            else:
                await page.click("#file-toggle")
                await page.click("#export-" + format)
        download = await event.value
        path = await download.path()
        if path.stat().st_size > 32 * _MIB:
            raise RenderError("The export exceeds 32 MB. Try a smaller deck.")
        return path.read_bytes()
    finally:
        # Closing the isolated context also deletes all Playwright downloads.
        await context.close()


async def _run(data, format, stop):
    try:
        from playwright.async_api import async_playwright
    except ImportError:
        raise RenderError("Install Python Playwright and its Chromium browser to render decks.") from None
    from portable import build

    editor = build()
    async with async_playwright() as pw:
        try:
            browser = await pw.chromium.launch(timeout=15000)
        except Exception:
            raise RenderError("Chromium could not start. Install it with python -m playwright install chromium.") from None
        try:
            return await _export(browser, editor, data, format, stop)
        finally:
            await browser.close()


async def render(deck: dict, format: str, *, stop: int = 1) -> bytes:
    """Render a playable stop to PNG or all stops to HTML, PDF, PowerPoint or WebM, offline."""
    if not isinstance(format, str) or format not in _FORMATS:
        raise RenderError("Choose png, html, pdf, pptx, pptx-editable or webm.")
    if type(stop) is not int or stop < 1:
        raise RenderError("Stop numbers start at 1.")
    if _RENDER_LOCK.locked():
        raise RenderError("Another render is running. Try again when it finishes.")
    async with _RENDER_LOCK:
        try:
            data = _payload(deck, groups=format == "pptx-editable")
            return await asyncio.wait_for(_run(data, format, stop), timeout=175 if format == "webm" else 45)
        except RenderError:
            raise
        except asyncio.TimeoutError:
            raise RenderError("Rendering timed out. Try a smaller deck.") from None
        except Exception:
            # Browser exceptions can contain data URLs, server paths and file content.
            raise RenderError("Could not render the deck. Check it in Orbit and try again.") from None
