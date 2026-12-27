"""Run against the Orbit web server with python3 tests/browser/library_e2e.py [URL]."""

import json
import sys

from playwright.sync_api import expect, sync_playwright


def menu(page, action):
    if not page.locator("#file-menu").is_visible():
        page.locator("#file-toggle").click()
    page.locator("#" + action).click()


def open_library(page):
    menu(page, "open-library")
    expect(page.locator("#library-dialog")).to_be_visible()


def card(page, title):
    heading = page.get_by_role("heading", name=title, exact=True)
    return page.locator(".library-card").filter(has=heading)


def exercise(context, url):
    legacy = json.dumps({
        "version": 5, "title": "Original", "connections": [],
        "frames": [{"id": "frame", "title": "Welcome"}],
        "story": [{"id": "first", "type": "stop", "target": {"type": "frame", "frameId": "frame"},
                   "notes": "Remember the opening line."}],
    })
    page = context.new_page()
    page.add_init_script(f"if (!localStorage.getItem('orbit.deck.v5')) localStorage.setItem('orbit.deck.v5', {json.dumps(legacy)})")
    page.goto(url)
    name = page.locator("#deck-name")
    expect(name).to_have_value("Original")
    expect(page.locator("#view-slides")).to_have_attribute("aria-pressed", "true")
    other = context.new_page()
    other.goto(url)
    expect(other.locator("#deck-name")).to_have_value("Original")
    open_library(page)
    expect(page.locator(".library-card")).to_have_count(1)
    page.keyboard.press("Escape")
    page.click("#view-map")
    # Change event queues the save immediately before opening a fresh project.
    name.fill("First edit")
    menu(page, "new-deck")
    page.click("#start-canvas")
    expect(name).to_have_value("Untitled presentation")
    expect(page.locator("#undo")).to_be_disabled()
    name.fill("Second deck")
    name.press("Enter")
    open_library(page)
    expect(page.locator(".library-card")).to_have_count(2)
    card(page, "First edit").locator("[data-action=open]").click()
    expect(name).to_have_value("First edit")
    expect(page.locator("#view-map")).to_have_attribute("aria-pressed", "true")
    expect(page.locator("#undo")).to_be_disabled()
    expect(page.locator("#viewport .frame")).to_have_count(1)
    page.reload()
    expect(name).to_have_value("First edit")
    expect(page.locator("#view-map")).to_have_attribute("aria-pressed", "true")
    assert page.evaluate("localStorage.getItem('orbit.deck.v5')") == legacy
    print("PASS Migrate once, isolate pending saves and history, preserve the old deck and reopen the active one")

    other.locator("#deck-name").fill("Other tab")
    other.locator("#deck-name").press("Enter")
    open_library(other)
    other.locator("#library-recover").click()
    expect(other.locator("#deck-name")).to_have_value("Other tab copy")
    open_library(page)
    expect(card(page, "First edit")).to_be_visible()
    expect(card(page, "Other tab copy")).to_be_visible()
    print("PASS Reject stale writes and recover the other tab's edits as a separate project")

    card(page, "Second deck").locator("[data-action=rename]").click()
    page.locator(".library-card input").fill("Draft")
    page.locator(".library-card input").press("Enter")
    card(page, "Draft").locator("[data-action=duplicate]").click()
    expect(name).to_have_value("Draft copy")
    page.set_viewport_size({"width": 390, "height": 844})
    open_library(page)
    dialog = page.locator("#library-dialog")
    assert dialog.evaluate("el => el.scrollWidth <= el.clientWidth")
    card(page, "Draft").locator("[data-action=trash]").click()
    expect(card(page, "Draft")).to_have_count(0)
    page.locator("#library-trash").click()
    card(page, "Draft").locator("[data-action=restore]").click()
    expect(card(page, "Draft")).to_have_count(0)
    page.locator("#library-decks").click()
    expect(card(page, "Draft")).to_be_visible()
    expect(card(page, "Draft copy")).to_be_visible()
    print("PASS Rename, duplicate, move to Trash and restore in a mobile-sized library")


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        with browser.new_context() as context:
            exercise(context, sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3000/")
        with browser.new_context() as context:
            page = context.new_page()
            page.goto(sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3000/")
            expect(page.locator("#story-list .story-row")).to_have_count(4)
            # Simulate a reload while the last transaction cannot commit.
            page.evaluate("() => { IDBDatabase.prototype.transaction = () => { throw Error('Interrupted'); }; }")
            page.fill("#deck-name", "Recovered after reload")
            page.press("#deck-name", "Enter")
            expect(page.locator("#save-status")).to_contain_text("Autosave paused")
            page.reload()
            expect(page.locator("#deck-name")).to_have_value("Recovered after reload")
            assert page.evaluate("sessionStorage.getItem('orbit.library.pending')") is None
            print("PASS Recover a refresh during an interrupted save")
        browser.close()
