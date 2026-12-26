"""Export options in a disconnected browser and with real, on-disk files."""
from io import BytesIO
import json
from pathlib import Path
import re
import struct
import sys
import tempfile
from xml.etree import ElementTree as ET
from zipfile import ZipFile

from playwright.sync_api import expect, sync_playwright


SECRET = "DO_NOT_PUBLISH_SPEAKER_NOTES"


def fixture():
    frames, story = [], []
    for i, label in enumerate(["Discover", "Prove", "Choose"]):
        name = "frame-" + str(i)
        item = "box-" + str(i)
        frames.append(dict(id=name, title=label, x=i * 950, y=0, w=700, h=440, theme="white",
                           items=[dict(id=item, type="text", x=75, y=272, w=350, h=96, text="Reveal " + str(i), fontSize=40)]))
        story.append(dict(type="stop", id="stop-" + str(i), title="Idea " + str(i + 1),
                          target={"type": "frame", "frameId": name}, notes=SECRET,
                          effects=[dict(id="show-" + str(i), itemId=item, kind="fade-in")]))
    return dict(title="Export options", version=8, frames=frames, story=story)


def download(page):
    with page.expect_download(timeout=25000) as event:
        page.click("#export-save")
    raw = event.value.path().read_bytes()
    expect(page.locator("#export-dialog")).to_have_count(0)
    return raw


def check(page, url, mobile, folder):
    page.goto(url)
    expect(page.locator("#offline-state")).to_contain_text(
        "Offline editor" if url.startswith("file:") else "Ready offline", timeout=20000)
    if url.startswith("file:"):
        # In WebKit, set_offline also prevents loading local file URLs.
        page.context.route("http://**/*", lambda route: route.abort())
        page.context.route("https://**/*", lambda route: route.abort())
    else:
        page.context.set_offline(True)
    page.reload()
    page.set_input_files("#import-file", dict(name="test.orbit.json", mimeType="application/json",
                                               buffer=json.dumps(fixture()).encode()))
    expect(page.locator("#deck-name")).to_have_value("Export options")

    def options(kind):
        if mobile:
            page.tap("#file-toggle")
            page.tap("#export-options")
        else:
            page.click("#open-export")
        page.select_option("#export-format", kind)
        expect(page.locator("#export-preview .presentation")).to_have_count(1)
        assert page.locator("#export-dialog").evaluate(
            "d => d.scrollWidth <= d.clientWidth && d.querySelector('.out-body').scrollWidth <= d.clientWidth + 1")

    if mobile:
        options("png")
        page.tap("#export-next")
        expect(page.locator("#export-caption")).to_have_text("Idea 2")
        page.select_option("#export-moment", "0")
        expect(page.locator("#export-preview .is-current .frame-item")).to_have_count(0)
        raw = download(page)
        assert struct.unpack(">2I", raw[16:24]) == (1920, 1080)
        print("PASS Mobile preview navigation, specific reveal and Full HD PNG")
        return

    options("pdf")
    page.select_option("#export-inclusion", "custom")
    page.fill("#export-range", "2-4")
    expect(page.locator("#export-save")).to_be_disabled()
    page.select_option("#export-format", "png")
    expect(page.locator("#export-moment option")).to_have_count(3)
    page.select_option("#export-format", "pdf")
    page.fill("#export-range", "3, 1-2, 1")
    page.check("#export-build")
    expect(page.locator("#export-message")).to_have_text("6 pages")
    expect(page.locator("#export-position")).to_contain_text("Stop 3 of 3")
    expect(page.locator("#export-preview .is-current .frame-item")).to_have_count(0)
    page.click("#export-next")
    expect(page.locator("#export-preview .is-current .frame-item")).to_have_text("Reveal 2")
    page.uncheck("#export-path")
    expect(page.locator("#export-preview .presentation")).to_have_class(re.compile("hide-story-path"))
    pdf = download(page)
    assert len(re.findall(rb"/Type\s*/Page\b", pdf)) == 6 and SECRET.encode() not in pdf
    print("PASS Choose stops in a custom order, deduplicate, preview and export one PDF page per reveal")

    options("pptx-editable")
    page.select_option("#export-inclusion", "custom")
    page.fill("#export-range", "3-2")
    page.check("#export-build")
    expect(page.locator("#export-message")).to_have_text("4 slides")
    archive = ZipFile(BytesIO(download(page)))
    assert not archive.testzip()
    assert all(SECRET.encode() not in archive.read(path) for path in archive.namelist())
    slides = [" ".join(ET.fromstring(archive.read("ppt/slides/slide%d.xml" % i)).itertext()) for i in range(1, 5)]
    assert "Reveal 2" not in slides[0] and "Reveal 2" in slides[1], slides
    assert "Reveal 1" not in slides[2] and "Reveal 1" in slides[3], slides
    assert "ppt/slides/slide5.xml" not in archive.namelist()
    print("PASS Reversed stop range in editable PowerPoint preserves text and removes hidden reveals and notes")

    page.locator("#story-list .story-select").nth(1).click()
    options("png")
    expect(page.locator("#export-caption")).to_have_text("Idea 2")
    page.select_option("#export-scale", "3")
    raw = download(page)
    assert raw.startswith(b"\x89PNG") and struct.unpack(">2I", raw[16:24]) == (3840, 2160)
    print("PASS Start from the chosen story stop and export a 4K PNG")

    options("html")
    html = download(page)
    assert SECRET.encode() not in html
    path = Path(folder, "reach.html")
    path.write_bytes(html)
    reader = page.context.new_page()
    reader.goto(path.as_uri())
    expect(reader.locator("#presentation-progress")).to_have_text("1 / 3")
    reader.close()
    options("deck")
    expect(page.locator("#export-notes")).to_contain_text("Includes private")
    deck = json.loads(download(page))
    assert deck["story"][1]["notes"] == SECRET and len(deck["story"]) == 3
    print("PASS Audience HTML plays offline and only editable JSON retains speaker notes")


if __name__ == "__main__":
    with sync_playwright() as pw, tempfile.TemporaryDirectory() as temp:
        engine = sys.argv[2] if len(sys.argv) > 2 else "chromium"
        browser = getattr(pw, engine).launch()
        errors = []
        for mobile in [False, True]:
            context = browser.new_context(viewport={"width": 390 if mobile else 1440, "height": 844 if mobile else 960},
                                          has_touch=mobile, is_mobile=mobile and engine != "firefox", reduced_motion="reduce")
            page = context.new_page()
            page.on("pageerror", lambda error: errors.append(str(error)[:160]))
            page.set_default_timeout(10000)
            check(page, sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:3000/", mobile, temp)
            context.close()
        browser.close()
        assert not errors, errors
