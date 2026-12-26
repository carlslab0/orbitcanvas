"""Exercise a single disconnected editor through repeated work and upgrades.

Use an exported Orbit.html in a private test directory. Optionally replace that
file atomically with a new build during this test. Only disposable browser
profiles and test decks are used. A round trip checks both local storage and
the user-visible JSON and HTML export paths.
"""
import argparse
import hashlib
import json
from pathlib import Path
import tempfile
import time

from playwright.sync_api import expect, sync_playwright


def change(page, selector, text):
    field = page.locator(selector)
    field.fill(text)
    field.press("Tab")
    expect(field).to_have_value(text)
    expect(page.locator("#save-status")).to_contain_text("Saved locally")


def export(page, kind, output):
    page.click("#file-toggle")
    with page.expect_download() as downloaded:
        page.click("#export-" + kind)
    downloaded.value.save_as(output)
    downloaded.value.delete()
    return output.read_bytes()


def exercise(browser, editor, duration, interval):
    with tempfile.TemporaryDirectory() as work:
        options = dict(offline=True, viewport={"width": 1440, "height": 900}, reduced_motion="reduce")
        ctx = browser.new_context(**options)
        errors = []
        ctx.on("page", lambda pg: pg.on("pageerror", lambda error: errors.append(str(error)[:200])))
        start = time.monotonic()
        checks = notes = saved = 0
        page = ctx.new_page()
        page.set_default_timeout(12000)
        page.goto(editor.as_uri())
        # Wait for the library to finish opening the first deck.
        expect(page.locator("#deck-name")).to_be_enabled()
        title = page.input_value("#deck-name")
        original = page.input_value("#frame-title")
        last_sha = None
        while True:
            target = start + checks * interval
            if time.monotonic() < target:
                page.wait_for_timeout(1000 * (target - time.monotonic()))
            if checks and time.monotonic() - start > duration + interval:
                break
            checks += 1
            if checks % 6 == 0:
                page.close()
                page = ctx.new_page()
                page.set_default_timeout(12000)
                page.goto(editor.as_uri())
            else:
                page.reload()
            expect(page.locator("#deck-name")).to_have_value(title)
            expect(page.locator("#frame-title")).to_have_value(original)
            if notes:
                page.click("#stop-tab")
                expect(page.locator("#stop-notes")).to_have_value(secret)
                page.click("#frame-tab")
            sha = hashlib.sha256(editor.read_bytes()).hexdigest()[:12]
            if sha != last_sha:
                print("Verified build", page.locator(".build-version").text_content(), sha, flush=True)
                last_sha = sha
            title = f"Expedition {checks} • Δ {checks % 19}"
            change(page, "#deck-name", title)
            new = f"A field guide {checks} · 雲"
            change(page, "#frame-title", new)
            page.click("#undo")
            expect(page.locator("#frame-title")).to_have_value(original)
            page.click("#redo")
            expect(page.locator("#frame-title")).to_have_value(new)
            original = new
            page.click("#stop-tab")
            secret = f"private-note-{checks:08d}-do-not-export"
            change(page, "#stop-notes", secret)
            notes += 1
            data = json.loads(export(page, "deck", Path(work, "test.json")))
            assert data["title"] == title and data["frames"][0]["title"] == original
            assert data["story"][0]["notes"] == secret
            saved += 1
            player = Path(work, "player.html")
            content = export(page, "html", player)
            assert secret.encode() not in content
            audience = ctx.new_page()
            audience.set_default_timeout(12000)
            size = [(390, 844), (1024, 768), (1600, 900), (768, 1024)][checks % 4]
            audience.set_viewport_size(dict(zip(("width", "height"), size)))
            audience.goto(player.as_uri())
            expect(audience.locator(".frame.is-current .frame-title")).to_have_text(original)
            for key, label in [("ArrowRight", "2 / 4"), ("ArrowLeft", "1 / 4"), ("o", "Overview")]:
                audience.keyboard.press(key)
                expect(audience.locator("#presentation-progress")).to_have_text(label)
            audience.close()
            assert not errors, errors[:2]
            elapsed = time.monotonic() - start
            print(f"{elapsed:.1f}s · {checks} cycles · {saved} file pairs · {notes} private notes", flush=True)
            if elapsed >= duration:
                break
        page.reload()
        expect(page.locator("#deck-name")).to_have_value(title)
        page.click("#stop-tab")
        expect(page.locator("#stop-notes")).to_have_value(secret)
        ctx.close()
        print(f"PASS {checks} offline edit, history, save, reopen, export and presentation cycles")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("editor", type=Path)
    parser.add_argument("--seconds", type=float, default=5)
    parser.add_argument("--interval", type=float, default=2)
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        exercise(browser, args.editor.resolve(strict=True), max(0, args.seconds), max(0, args.interval))
        browser.close()
