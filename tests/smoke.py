"""Exercise Orbit in Chromium against a running static server.

Run with: python3 tests/smoke.py http://localhost:3000/
Requires Python Playwright and its Chromium build. Use --chromium for another executable.
"""

import argparse
import base64
import json
from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import expect, sync_playwright


def browser_session(playwright, executable):
    options = {"args": ["--disable-crashpad-for-testing"]}
    if executable:
        options["executable_path"] = executable
    return playwright.chromium.launch(**options)


def open_file_menu(page):
    if not page.locator("#export-deck").is_visible():
        page.locator('[aria-controls="file-menu"]').click()


def drag_center(page, locator, dx, dy, touch=None):
    box = locator.bounding_box()
    x, y = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2
    if touch:
        for phase, points in (
            ("touchStart", [{"x": x, "y": y}]),
            ("touchMove", [{"x": x + dx, "y": y + dy}]),
            ("touchEnd", []),
        ):
            touch.send("Input.dispatchTouchEvent", {"type": phase, "touchPoints": points})
    else:
        page.mouse.move(x, y)
        page.mouse.down()
        page.mouse.move(x + dx, y + dy, steps=6)
        page.mouse.up()


def exercise_insert_drag(page, touch=None):
    for kind in ("text", "shape"):
        page.locator("#pan-tool").click()
        page.locator(f"#add-{kind}").click()
        expect(page.locator("#select-tool")).to_have_attribute("aria-pressed", "true")
        item = page.locator(f"#viewport .item-{kind}.selected")
        if kind == "text":
            box = item.bounding_box()
            x, y = box["x"] + 8, box["y"] + 8
            if touch:
                page.touchscreen.tap(x, y)
                page.touchscreen.tap(x, y)
            else:
                page.mouse.dblclick(x, y)
            text = page.locator("#item-text")
            expect(text).to_be_focused()
            text.fill("Move this text")
        before = item.evaluate("(e) => e.style.left")
        drag_center(page, item, 22, -9, touch)
        assert item.evaluate("(e) => e.style.left") != before, f"{kind} did not move"
        if kind == "text":
            expect(item).to_have_text("Move this text")
    print(f"PASS Drag inserted text and shapes after Hand mode ({'touch' if touch else 'mouse'})")


def exercise_custom_path(page, url):
    page.goto(url)
    page.locator("#path-tool").click()
    page.locator('#viewport .frame[aria-label="The big picture"]').click()
    page.locator('#viewport .frame[aria-label="Follow the signal"]').click()
    story = page.locator("#story-list .story-row")
    expect(story.nth(0)).to_contain_text("The big picture")
    expect(story.nth(1)).to_contain_text("Follow the signal")
    handle = page.locator("[data-bend]")
    drag_center(page, handle, 35, 18)
    bend = int(page.locator("#motion-bend").input_value())
    assert bend != 0, "Drag did not change the path bend"
    page.locator("#motion-duration").fill("1400")
    page.locator("#motion-duration").press("Tab")
    page.locator("#finish-path").click()
    page.reload()
    expect(story.nth(1)).to_contain_text("Follow the signal")
    story.nth(1).click()
    expect(page.locator("#motion-bend")).to_have_value(str(bend))
    expect(page.locator("#motion-duration")).to_have_value("1400")
    page.locator("#preview-move").click()
    expect(page.locator("#presentation-progress")).to_have_text("2 / 4")
    assert page.locator("#presentation-world").evaluate(
        "(world) => world.getAnimations().some(a => a.effect.getTiming().duration === 1400)"
    ), "Playback did not use the customized camera move"
    print("PASS Build a path on the canvas, bend a move, save timing, and preview it")


def exercise_zoom_step(page, url):
    page.goto(url)
    canvas = page.locator("#viewport")
    picture = canvas.locator('.frame[aria-label="The big picture"]')
    signal = canvas.locator('.frame[aria-label="Follow the signal"]')

    page.locator("#connect-tool").click()
    picture.click()
    signal.click()
    expect(canvas.locator(".connection-line")).to_have_count(1)
    page.locator("#connection-label").fill("Informs")
    page.locator("#connection-label").press("Tab")
    page.locator("#add-arrow").click()
    page.locator("#arrow-direction").select_option("up")
    expect(canvas.locator(".item-arrow")).to_have_attribute("data-direction", "up")

    page.locator("#group-tool").click()
    picture.click()
    expect(page.locator("#finish-builder")).to_be_disabled()
    signal.click()
    page.locator("#finish-builder").click()
    page.locator("#overview-title").fill("Ideas in context")
    page.locator("#overview-title").press("Tab")
    story = page.locator("#story-list .story-row")
    expect(story.nth(1)).to_contain_text("Ideas in context")
    expect(story).to_have_count(5)
    expect(canvas.locator(".frame")).to_have_count(4)

    page.reload()
    expect(story.nth(1)).to_contain_text("Ideas in context")
    expect(canvas.locator(".item-arrow")).to_have_attribute("data-direction", "up")
    expect(canvas.locator(".connection text")).to_have_text("Informs")
    page.locator("#present").click()
    page.locator("#next-frame").click()
    presentation = page.locator("#presentation")
    expect(presentation.locator(".frame.is-current")).to_have_count(2)
    expect(presentation.locator(".connection:not(.outside-step) text")).to_have_text("Informs")
    expect(page.locator("#presentation-progress")).to_have_text("2 / 5")
    expect(page.locator("#presentation-name")).to_have_text("Ideas in context")
    page.locator("#presentation-path").click()
    expect(page.locator("#presentation-path")).to_have_attribute("aria-pressed", "false")
    expect(presentation.locator(".connection:not(.outside-step)")).to_have_count(1)
    page.locator("#next-frame").click()
    expect(presentation.locator(".frame.is-current")).to_have_count(1)
    expect(page.locator("#presentation-progress")).to_have_text("3 / 5")
    page.locator("#exit-presentation").click()

    picture.click()
    page.locator("#delete-frame").click()
    expect(canvas.locator(".connection")).to_have_count(0)
    expect(story).to_have_count(3)
    page.locator("#undo").click()
    expect(story).to_have_count(5)
    expect(canvas.locator(".connection")).to_have_count(1)
    print("PASS Save and present a multi-frame zoom step with a labeled link and arrow shape")


def exercise_camera(page):
    viewport = page.locator("#viewport")
    frame = viewport.locator(".frame[data-frame-id]").first
    page.locator("#fit").click()
    initial_width = frame.bounding_box()["width"]
    page.locator("#zoom-in").click()
    frame_handle = frame.element_handle()
    page.wait_for_function(
        "({frame, width}) => frame.getBoundingClientRect().width > width * 1.05",
        arg={"frame": frame_handle, "width": initial_width},
    )
    zoomed_width = frame.bounding_box()["width"]
    page.locator("#zoom-out").click()
    page.wait_for_function(
        "({frame, width}) => frame.getBoundingClientRect().width < width",
        arg={"frame": frame_handle, "width": zoomed_width},
    )
    page.locator("#fit").click()

    frame_position = frame.bounding_box()
    viewport_position = viewport.bounding_box()
    center_x = viewport_position["x"] + viewport_position["width"] / 2
    center_y = viewport_position["y"] + viewport_position["height"] / 2
    page.locator("#pan-tool").click()
    page.mouse.move(center_x, center_y)
    page.mouse.down()
    page.mouse.move(center_x + 90, center_y + 60, steps=6)
    page.mouse.up()
    page.wait_for_function(
        "({frame, x}) => frame.getBoundingClientRect().x > x + 30",
        arg={"frame": frame_handle, "x": frame_position["x"]},
    )
    page.locator("#select-tool").click()
    page.locator("#fit").click()


def exercise_editor(page, url, directory):
    page_errors = []
    responses = {}
    page.on("pageerror", lambda error: page_errors.append(str(error)))
    page.on("response", lambda response: responses.update({response.url: response.status}))
    page.set_default_timeout(7_000)
    navigation = page.goto(url)
    assert navigation.ok, f"Editor responded with HTTP {navigation.status}"
    deck_name = page.locator("#deck-name")
    story = page.locator("#story-list .story-row")
    canvas_frames = page.locator("#viewport .frame[data-frame-id]")
    frame_title = page.locator("#frame-title")
    frame_subtitle = page.locator("#frame-subtitle")
    expect(story).to_have_count(4)
    expect(canvas_frames).to_have_count(4)
    expect(story.first).to_contain_text("Beyond the Horizon")
    for asset in ("app.js", "model.js", "styles.css"):
        assert any(
            path.endswith(f"/{asset}") and status == 200
            for path, status in responses.items()
        ), f"Missing successful response for {asset}"
    print("PASS Load the editor and its static assets over HTTP")

    deck_name.fill("Smoke Test Deck")
    deck_name.press("Tab")
    page.locator("#add-frame").click()
    expect(story).to_have_count(5)
    expect(canvas_frames).to_have_count(5)
    frame_title.fill("")
    frame_title.press_sequentially("Release notes")
    expect(frame_title).to_have_value("Release notes")
    frame_title.press("Tab")
    expect(frame_subtitle).to_be_focused()
    page.keyboard.insert_text("Frame restored from a portable file")
    frame_subtitle.press("Tab")
    expect(page.locator("#field-x")).to_be_focused()
    expect(story.last).to_contain_text("Release notes")

    items = canvas_frames.last.locator(".frame-item")
    item_count = items.count()
    page.locator("#add-text").click()
    expect(items).to_have_count(item_count + 1)
    page.locator("#add-shape").click()
    expect(items).to_have_count(item_count + 2)
    page.locator("#undo").click()
    expect(items).to_have_count(item_count + 1)
    page.locator("#redo").click()
    expect(items).to_have_count(item_count + 2)

    image = directory / "pixel.png"
    image.write_bytes(base64.b64decode(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg=="
    ))
    with page.expect_file_chooser() as picking_image:
        page.locator("#add-image").click()
    picking_image.value.set_files(image)
    expect(items).to_have_count(item_count + 3)
    expect(items.last.locator("img")).to_be_attached()
    page.wait_for_function(
        "image => image.complete && image.naturalWidth > 0",
        arg=items.last.locator("img").element_handle(),
    )
    print("PASS Create and edit a frame, add text, shape and image, undo and redo")

    page.reload()
    expect(deck_name).to_have_value("Smoke Test Deck")
    expect(story).to_have_count(5)
    expect(story.last).to_contain_text("Release notes")
    expect(items).to_have_count(item_count + 3)
    print("PASS Restore edits on reload")

    exercise_camera(page)
    print("PASS Pan and zoom the editing canvas")

    dialog = page.locator("#presentation")
    progress = page.locator("#presentation-progress")
    expect(dialog).to_be_hidden()
    page.locator("#present").click()
    expect(dialog).to_be_visible()
    expect(progress).to_have_text("1 / 5")
    page.locator("#next-frame").click()
    expect(progress).to_have_text("2 / 5")
    page.locator("#previous-frame").click()
    expect(progress).to_have_text("1 / 5")
    page.locator("#presentation-overview").click()
    expect(progress).to_have_text("Overview")
    page.locator("#exit-presentation").click()
    expect(dialog).to_be_hidden()
    print("PASS Open, navigate, and exit presentation mode")

    story.last.click()
    page.locator("#move-frame-up").click()
    expect(story.nth(3)).to_contain_text("Release notes")
    expect(story.last).to_contain_text("Make it real")
    page.locator("#present").click()
    page.keyboard.press("o")
    expect(progress).to_have_text("Overview")
    dialog.get_by_role("button", name="Go to frame 4: Release notes").click()
    expect(progress).to_have_text("4 / 5")
    page.keyboard.press("ArrowRight")
    expect(progress).to_have_text("5 / 5")
    page.keyboard.press("Escape")
    expect(dialog).to_be_hidden()
    print("PASS Reorder the story and jump to a reordered frame from presentation overview")

    open_file_menu(page)
    with page.expect_download() as downloading:
        page.locator("#export-deck").click()
    exported = directory / "deck.json"
    downloading.value.save_as(exported)
    data = json.loads(exported.read_text(encoding="utf-8"))
    assert data["version"] == 1
    assert data["title"] == "Smoke Test Deck"
    assert len(data["frames"]) == 5
    assert data["frames"][3]["title"] == "Release notes"
    assert data["frames"][3]["subtitle"] == "Frame restored from a portable file"
    assert len(data["frames"][3]["items"]) == item_count + 3
    print("PASS Export a complete deck as JSON")

    with page.context.browser.new_context() as import_context:
        imported_page = import_context.new_page()
        imported_page.on("pageerror", lambda error: page_errors.append(str(error)))
        imported_page.goto(url)
        expect(imported_page.locator("#story-list .story-row")).to_have_count(4)
        imported_page.once("dialog", lambda confirmation: confirmation.accept())
        imported_page.locator("#import-file").set_input_files(exported)
        expect(imported_page.locator("#deck-name")).to_have_value("Smoke Test Deck")
        expect(imported_page.locator("#story-list .story-row")).to_have_count(5)
        expect(imported_page.locator("#story-list .story-row").nth(3)).to_contain_text(
            "Release notes"
        )
    assert not page_errors, "Unhandled browser errors: " + ", ".join(page_errors)
    print("PASS Import the exported deck in a fresh browser session")


def check_small_viewport(browser, url, screenshot_dir):
    with browser.new_context(
        viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True
    ) as context:
        page = context.new_page()
        page.goto(url)
        expect(page.locator("#viewport")).to_be_visible()
        expect(page.locator("#present")).to_be_visible()
        width = page.evaluate("document.documentElement.scrollWidth")
        assert width <= 391, f"Mobile page has horizontal overflow ({width}px at 390px)"
        if screenshot_dir:
            page.screenshot(path=screenshot_dir / "mobile.png")
        exercise_insert_drag(page, context.new_cdp_session(page))
    print("PASS Open the editor in a narrow mobile viewport")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("url", nargs="?", default="http://localhost:3000/")
    parser.add_argument("--chromium", help="Use a specific Chromium executable")
    parser.add_argument("--screenshot-dir", type=Path)
    args = parser.parse_args()
    if args.screenshot_dir:
        args.screenshot_dir.mkdir(parents=True, exist_ok=True)

    with sync_playwright() as playwright, TemporaryDirectory() as working_directory:
        browser = browser_session(playwright, args.chromium)
        with browser.new_context(viewport={"width": 1440, "height": 900}) as context:
            if args.screenshot_dir:
                screenshot_page = context.new_page()
                screenshot_page.goto(args.url)
                expect(screenshot_page.locator("#story-list .story-row")).to_have_count(4)
                screenshot_page.screenshot(path=args.screenshot_dir / "desktop.png")
                screenshot_page.close()
            exercise_editor(context.new_page(), args.url, Path(working_directory))
        with browser.new_context(viewport={"width": 1440, "height": 900}) as context:
            page = context.new_page()
            exercise_custom_path(page, args.url)
            page.locator("#exit-presentation").click()
            exercise_insert_drag(page)
        with browser.new_context(viewport={"width": 1440, "height": 900}) as context:
            exercise_zoom_step(context.new_page(), args.url)
        check_small_viewport(browser, args.url, args.screenshot_dir)
        browser.close()


if __name__ == "__main__":
    main()
