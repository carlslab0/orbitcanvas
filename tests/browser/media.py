"""Offline video, audio, PDF, and playback checks. Requires Chromium and Playwright."""
import base64
import io
import json
import sys
import wave
from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import expect, sync_playwright


# A two-second VP8 fixture, generated from two solid color rectangles.
VIDEO = base64.b64decode("""
GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQJChYECGFOAZwEAAAAAAALlEU2bdLpNu4tTq4QVSalmU6yBoU27i1Or
hBZUrmtTrIHWTbuMU6uEElTDZ1OsggEjTbuMU6uEHFO7a1OsggLP7AEAAAAAAABZAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA
AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAVSalmsCrX
sYMPQkBNgIxMYXZmNjEuNy4xMDNXQYxMYXZmNjEuNy4xMDNEiYhAn0AAAAAAABZUrmvIrgEAAAAAAAA/14EBc8WIchn7YnsL
T7ScgQAitZyDdW5kiIEAhoVWX1ZQOIOBASPjg4QdzWUA4JCwgYC6gUiagQJVsIRVuYEBElTDZ/tzc59jwIBnyJlFo4dFTkNP
REVSRIeMTGF2ZjYxLjcuMTAzc3PWY8CLY8WIchn7YnsLT7RnyKFFo4dFTkNPREVSRIeUTGF2YzYxLjE5LjEwMSBsaWJ2cHhn
yKFFo4hEVVJBVElPTkSHkzAwOjAwOjAyLjAwMDAwMDAwMAAfQ7Z1QSbngQCjQNWBAACA0AkAnQEqgABIAABHCIWFiIWEiAIC
AnXVC/lf4zcpUxHmf4A/rBuAOEB/FW4Af4D7f+4A7wD/VeoBEDVzflxLP7F23I8asIPTx7sy/r4SxskeMjAuydkvAP735CKQ
sTX5EgKwKAf//UGChj2B1VsnaojSgb7yJ6UG4gZ9FqWz3Ws9HbQT//kqJv/zmQAEBcXR/8Mn0jzqdl53x6TDGr/9fVikVAAR
sN4w+IOO1Ob9sP0SP/lUPvNM9oAAAAAAAARaUAAAAAAAAEWlAAAAAAAAAACjl4EB9ADxAQAFEKwAGAAYWC/0AAiBpoAAo5eB
A+gA8QEABRCsABgAGFgv9AAIgaaAAKOXgQXcAPEBAAUQrAAYABhYL/QACIGmgAAcU7trkbuPs4EAt4r3gQHxggGj8IED
""")


def audio():
    data = io.BytesIO()
    with wave.open(data, "wb") as track:
        track.setparams((1, 1, 8000, 0, "NONE", "not compressed"))
        track.writeframes(b"\x80" * 16000)
    return data.getvalue()


def pdf():
    """Two solid color pages of different aspect ratios, with no external dependencies."""
    objects = [
        "<< /Type /Catalog /Pages 2 0 R >>",
        "<< /Type /Pages /Count 2 /Kids [3 0 R 4 0 R] >>",
        "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 160] /Resources << >> /Contents 5 0 R >>",
        "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 160 300] /Resources << >> /Contents 6 0 R >>",
    ]
    for color in ("1 0 0", "0 0 1"):
        stream = color + " rg 0 0 300 300 re f\n"
        objects.append(f"<< /Length {len(stream)} >>\nstream\n{stream}endstream")
    raw = "%PDF-1.4\n"
    xref = "xref\n0 7\n0000000000 65535 f \n"
    for index, obj in enumerate(objects, 1):
        xref += f"{len(raw):010d} 00000 n \n"
        raw += f"{index} 0 obj\n{obj}\nendobj\n"
    return (raw + xref + f"trailer\n<< /Size 7 /Root 1 0 R >>\nstartxref\n{len(raw)}\n%%EOF\n").encode()


def upload(page, name, mime, data):
    page.click("#media-tool")
    page.set_input_files("#media-file", {"name": name, "mimeType": mime, "buffer": data})


def insert(page):
    expect(page.locator("#media-insert")).to_be_enabled(timeout=13000)
    page.click("#media-insert")
    expect(page.locator("#media-dialog")).not_to_be_visible()


def run(browser, url, work):
    context = browser.new_context(viewport={"width": 1440, "height": 900}, offline=url.startswith("file:"))
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.set_default_timeout(7000)
    page.goto(url)
    if not url.startswith("file:"):
        expect(page.locator("#offline-state")).to_contain_text("Ready offline", timeout=18000)
        context.set_offline(True)
        page.reload()
    page.click("#file-toggle")
    page.click("#new-deck")
    page.click("#start-canvas")
    expect(page.locator("#viewport .frame")).to_have_count(0)
    page.set_viewport_size({"width": 390, "height": 844})
    upload(page, "bad.xyz", "application/octet-stream", b"test")
    expect(page.locator("#media-status")).to_contain_text("Choose an audio file")
    assert page.locator("#media-dialog").evaluate("el => el.scrollWidth <= el.clientWidth")
    page.keyboard.press("Escape")
    expect(page.locator("#media-dialog")).not_to_be_visible()
    page.set_viewport_size({"width": 1440, "height": 900})
    upload(page, "Waves.wav", "audio/wav", audio())
    insert(page)
    expect(page.locator("#viewport .item-audio")).to_contain_text("Waves.wav")
    upload(page, "Color.webm", "video/webm", VIDEO)
    expect(page.locator("#media-poster")).to_be_visible()
    page.click("#media-poster")
    expect(page.locator("#media-status")).to_contain_text("Poster updated")
    insert(page)
    expect(page.locator("#viewport .item-video img")).to_have_count(1)
    page.reload()
    expect(page.locator("#viewport .item-video img")).to_have_count(1)
    print("PASS Reject unknown media, preview audio and video, choose a poster and persist both clips offline")

    upload(page, "Swatches.pdf", "application/pdf", pdf())
    expect(page.locator("#media-pages")).to_be_visible(timeout=14000)
    assert page.locator("#media-preview canvas").evaluate(
        "canvas => canvas.getContext('2d').getImageData(5, 5, 1, 1).data[0] > 240")
    page.click("#media-next")
    expect(page.locator("#media-count")).to_have_text("Page 2 of 2")
    assert page.locator("#media-preview canvas").evaluate(
        "canvas => canvas.getContext('2d').getImageData(5, 5, 1, 1).data[2] > 240")
    page.click("#media-include")
    expect(page.locator("#media-pages")).to_have_value("1")
    page.click("#media-clear")
    expect(page.locator("#media-insert")).to_be_disabled()
    page.click("#media-include")
    expect(page.locator("#media-pages")).to_have_value("2")
    page.fill("#media-pages", "9")
    expect(page.locator("#media-insert")).to_be_disabled()
    page.fill("#media-pages", "2, 1-2")
    expect(page.locator("#media-insert")).to_have_text("Insert 2 pages")
    insert(page)
    expect(page.locator("#viewport .item-image")).to_have_count(2)
    expect(page.locator("#story-list .story-row")).to_have_count(3)
    page.click("#undo")
    expect(page.locator("#viewport .item-image")).to_have_count(0)
    page.click("#redo")
    expect(page.locator("#viewport .item-image")).to_have_count(2)
    print("PASS Decode a multipage PDF offline, validate ordered page selection and undo the import as one edit")

    page.click("#present")
    for kind in ("audio", "video"):
        player = page.locator("#presentation-world " + kind)
        expect(player).to_have_count(1)
        assert player.evaluate("async el => { await el.play(); return el.controls && !el.paused; }")
    page.click("#next-frame")
    assert page.locator("#presentation-world audio,#presentation-world video").evaluate_all(
        "nodes => nodes.every(el => el.paused)")
    page.click("#exit-presentation")
    print("PASS Play embedded clips and pause them on navigation")

    for fmt in ("deck", "html", "pdf"):
        page.click("#file-toggle")
        with page.expect_download(timeout=18000) as download:
            page.click("#export-" + fmt)
        path = work / download.value.suggested_filename
        download.value.save_as(path)
        if fmt == "deck":
            deck = json.loads(path.read_text())
            media = next(frame for frame in deck["frames"] if frame.get("free"))["items"]
            assert media[0]["src"].startswith("data:audio/wav;base64,")
            assert media[1]["src"].startswith("data:video/webm;base64,")
            assert media[1]["poster"].startswith("data:image/jpeg;base64,")
            first, second = [frame for frame in deck["frames"] if not frame.get("free")]
            assert first["h"] > first["w"] and second["w"] > second["h"]
        elif fmt == "html":
            reader = context.new_page()
            reader.goto(path.as_uri())
            assert reader.locator("video").evaluate("async el => { await el.play(); return !el.paused; }")
            reader.close()
        else:
            assert path.read_bytes().startswith(b"%PDF-")
    print("PASS Retain media in JSON and offline playback and render a static PDF")
    assert not errors, errors
    context.close()


if __name__ == "__main__":
    with sync_playwright() as pw, TemporaryDirectory() as work:
        browser = pw.chromium.launch()
        run(browser, sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3000/", Path(work))
        browser.close()
