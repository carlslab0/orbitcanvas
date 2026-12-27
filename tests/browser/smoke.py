"""Exercise Orbit in Chromium against a running static server.

Run with: python3 tests/browser/smoke.py http://localhost:3000/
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
    # A click in the center may land on the selectable built-in title.
    page.locator("#frame-tab").click()
    page.locator("#delete-frame").click()
    expect(canvas.locator(".connection")).to_have_count(0)
    expect(story).to_have_count(3)
    page.locator("#undo").click()
    expect(story).to_have_count(5)
    expect(canvas.locator(".connection")).to_have_count(1)
    print("PASS Save and present a multi-frame zoom step with a labeled link and arrow shape")


def add_story_entry(page, kind, target_label=None):
    page.get_by_role("button", name="Add story stop", exact=True).click()
    page.locator("#stop-type").select_option(kind)
    if target_label:
        page.locator("#stop-target").select_option(label=target_label)
    page.locator("#confirm-stop").click()


def rename_stop(page, title):
    field = page.locator("#stop-title")
    field.fill(title)
    field.press("Tab")


def exercise_independent_story(page, url, directory):
    page.goto(url)
    story = page.locator("#story-list .story-row")
    opening = story.first
    opening.click()
    page.locator("#add-arrow").click()
    add_story_entry(page, "object")
    rename_stop(page, "Arrow detail")
    arrow_stop = story.filter(has_text="Arrow detail")
    expect(arrow_stop).to_have_count(1)

    def object_camera():
        arrow_stop.click()
        page.locator("#preview-overview").click()
        expect(page.locator("#presentation-name")).to_have_text("Arrow detail")
        transform = page.locator("#presentation-world").evaluate("(e) => e.style.transform")
        page.locator("#exit-presentation").click()
        return transform

    before = object_camera()
    opening.click()
    page.locator("#fit").click()
    arrow = page.locator("#viewport .item-arrow")
    arrow.click()
    page.locator("#field-x").fill("250")
    page.locator("#field-x").press("Tab")
    assert object_camera() != before, "The camera did not follow the moved object"

    arrow_stop.click()
    add_story_entry(page, "region")
    canvas = page.locator("#viewport").bounding_box()
    page.mouse.move(canvas["x"] + canvas["width"] * .3, canvas["y"] + canvas["height"] * .3)
    page.mouse.down()
    page.mouse.move(canvas["x"] + canvas["width"] * .7, canvas["y"] + canvas["height"] * .68, steps=6)
    page.mouse.up()
    page.locator("#save-region").click()
    rename_stop(page, "Selected region")
    region = story.filter(has_text="Selected region")
    region.click()
    page.locator("#motion-duration").fill("950")
    page.locator("#motion-duration").press("Tab")
    page.locator("#preview-move").click()
    expect(page.locator("#presentation-name")).to_have_text("Selected region")
    assert page.locator("#presentation-world").evaluate(
        "(world) => world.getAnimations().some(a => a.effect.getTiming().duration === 950)"
    ), "The region arrival did not use its custom duration"
    page.locator("#previous-frame").click()
    expect(page.locator("#presentation-name")).to_have_text("Arrow detail")
    page.locator("#exit-presentation").click()

    story.last.click()
    add_story_entry(page, "section")
    rename_stop(page, "Recap")
    add_story_entry(page, "section")
    rename_stop(page, "Return")
    add_story_entry(page, "frame", "Beyond the Horizon")
    rename_stop(page, "Back to the beginning")
    repeat = story.filter(has_text="Back to the beginning")
    expect(repeat).to_have_attribute("style", "--story-depth:2")
    page.get_by_role("button", name="Toggle Recap").click()
    expect(repeat).to_have_count(0)
    page.get_by_role("button", name="Toggle Recap").click()
    expect(repeat).to_have_count(1)
    repeat.click()
    page.locator("#preview-overview").click()
    expect(page.locator("#presentation-name")).to_have_text("Back to the beginning")
    page.locator("#exit-presentation").click()

    open_file_menu(page)
    with page.expect_download() as downloading:
        page.locator("#export-deck").click()
    path = directory / "story-v2.orbit.json"
    downloading.value.save_as(path)
    data = json.loads(path.read_text())
    assert len(data["frames"]) == 4
    assert data["story"][-1]["children"][0]["children"][0]["target"] == data["story"][0]["target"]
    assert any(step.get("target", {}).get("type") == "region" for step in data["story"])
    page.locator("#import-file").set_input_files(path)
    expect(repeat).to_have_count(1)
    print("PASS Independent region and object stops, custom move, nested sections, repeated frame and JSON round-trip")

    opening.click()
    page.locator("#fit").click()
    arrow.click()
    page.locator("#delete-element").click()
    expect(arrow_stop).to_contain_text("Repair target")
    arrow_stop.click()
    expect(page.locator("#preview-overview")).to_be_disabled()
    page.locator("#retarget-stop").click()
    page.locator("#stop-type").select_option("canvas")
    page.locator("#confirm-stop").click()
    expect(page.locator("#preview-overview")).to_be_enabled()
    print("PASS Repair a missing object target without deleting its story stop")


def saved_project(page):
    return page.evaluate("""async () => {
      const read = req => new Promise(resolve => { req.onsuccess = () => resolve(req.result); });
      const db = await read(indexedDB.open('orbit.library'));
      const tx = db.transaction(['settings', 'decks']);
      const id = await read(tx.objectStore('settings').get('active'));
      const data = await read(tx.objectStore('decks').get(id));
      db.close();
      return JSON.parse(data);
    }""")


def exercise_storage_migration(browser, url):
    png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg=="
    legacy = json.dumps({
        "version": 1, "title": "Version one deck",
        "frames": [
            {"id": "intro", "title": "Introduction", "x": 0, "y": 0, "items": [
                {"id": "arrow", "type": "arrow", "direction": "up"},
                {"id": "image", "type": "image", "src": "data:image/png;base64," + png},
            ]},
            {"id": "detail", "title": "Details", "x": 600, "y": 0, "transition": {"bend": 42, "duration": 1200}},
            {"id": "end", "title": "End", "x": 300, "y": 400, "transition": {"bend": 22, "duration": 950}},
        ],
        "overviews": [
            {"id": "before", "title": "Overview first", "frameIds": ["intro", "detail"], "afterFrameId": None},
            {"id": "wide", "title": "Related frames", "frameIds": ["intro", "detail"], "afterFrameId": "intro"},
            {"id": "wide-next", "title": "Second related view", "frameIds": ["intro", "end"], "afterFrameId": "intro"},
        ],
    })
    with browser.new_context() as context:
        page = context.new_page()
        page.add_init_script(f"localStorage.setItem('orbit.deck.v1', {json.dumps(legacy)})")
        page.goto(url)
        story = page.locator("#story-list .story-text strong")
        expect(story).to_have_text(["Overview first", "Introduction", "Related frames", "Second related view", "Details", "End"])
        state = saved_project(page)
        assert page.evaluate("localStorage.getItem('orbit.deck.v1')") == legacy
        assert state["story"][0]["id"] == "before"
        assert state["story"][4]["transition"]["duration"] == 620
        assert state["story"][5]["transition"]["duration"] == 950
        expect(page.locator("#viewport .item-arrow")).to_have_attribute("data-direction", "up")
        expect(page.locator("#viewport .item-image img")).to_have_count(1)
        second = context.new_page()
        second.goto(url)
        expect(second.locator("#deck-name")).to_have_value("Version one deck")
        page.locator("#deck-name").fill("Saved in first tab")
        page.locator("#deck-name").press("Tab")
        second.locator("#deck-name").fill("Change from stale tab")
        second.locator("#deck-name").press("Tab")
        expect(second.locator("#save-status")).to_contain_text("Autosave paused")
        assert saved_project(page)["title"] == "Saved in first tab"
    v2 = json.dumps({
        "version": 2, "title": "Version two deck",
        "frames": [{"id": "intro", "title": "Introduction"}],
        "story": [{"id": "section", "type": "section", "title": "Opening", "children": [
            {"id": "opening", "type": "stop", "title": "First stop", "target": {"type": "frame", "frameId": "intro"}},
        ]}],
    })
    with browser.new_context() as context:
        page = context.new_page()
        page.add_init_script(f"localStorage.setItem('orbit.deck.v2', {json.dumps(v2)})")
        page.goto(url)
        expect(page.locator("#deck-name")).to_have_value("Version two deck")
        expect(page.locator("#story-list .story-text strong")).to_have_text(["First stop"])
        assert page.evaluate("localStorage.getItem('orbit.deck.v2')") == v2
        migrated = saved_project(page)
        assert migrated["story"][0]["children"][0]["effects"] == []
    with browser.new_context() as context:
        page = context.new_page()
        page.add_init_script("""localStorage.setItem('orbit.deck.v5', '{"version":99,"frames":[]}')""")
        page.goto(url)
        expect(page.locator("#save-status")).to_contain_text("Autosave paused")
        page.locator("#add-frame").click()
        assert page.evaluate("JSON.parse(localStorage.getItem('orbit.deck.v5')).version") == 99
    with browser.new_context() as context:
        page = context.new_page()
        page.add_init_script("""Object.defineProperty(window, 'indexedDB', {value:null}); Storage.prototype.setItem = () => { throw new DOMException('Full', 'QuotaExceededError'); };""")
        page.goto(url)
        expect(page.locator("#save-status")).to_contain_text("Local save unavailable")
        page.locator("#add-frame").click()
        expect(page.locator("#story-list .story-row")).to_have_count(5)
        assert page.evaluate("localStorage.getItem('orbit.deck.v5')") is None
    print("PASS Migrate version one and two decks without overwriting them, and protect newer, full or competing storage")


def exercise_animations(page, url, directory):
    page.goto(url)
    page.locator("#add-arrow").click()
    arrow_id = page.locator("#viewport .item-arrow").get_attribute("data-item-id")
    page.locator("#add-text").click()
    page.locator("#item-text").fill("Detail label")
    page.locator("#item-text").press("Tab")
    text_id = page.locator("#viewport .item-text").get_attribute("data-item-id")
    page.locator("#animation-tab").click()

    def add_effect(item_id, kind):
        page.locator("#animation-object").select_option(item_id)
        page.locator("#animation-kind").select_option(kind)
        page.locator("#add-effect").click()

    add_effect(arrow_id, "appear")
    add_effect(text_id, "fade-in")
    add_effect(text_id, "fade-out")
    rows = page.locator(".effect-list li")
    expect(rows).to_have_count(3)
    reorder = page.get_by_role("button", name="Move effect 1 later")
    reorder.click()
    expect(rows.nth(1).locator("[data-effect-kind]")).to_have_value("appear")
    page.get_by_role("button", name="Move effect 2 earlier").click()
    extra_visible = page.locator(f'[data-start-visible="{arrow_id}"]')
    extra_visible.check()
    extra_visible.uncheck()

    page.locator("#preview-animations").click()
    stage = page.locator("#presentation-world")
    arrow = stage.locator(f'[data-item-id="{arrow_id}"]')
    text = stage.locator(f'[data-item-id="{text_id}"]')
    progress = page.locator("#presentation-effect-progress")
    step = page.locator("#presentation-progress")
    expect(progress).to_have_text("Effects 0 / 3")
    expect(arrow).to_have_attribute("aria-hidden", "true")
    expect(text).to_have_attribute("aria-hidden", "true")

    page.keyboard.press("Space")
    expect(progress).to_have_text("Effects 1 / 3")
    expect(arrow).not_to_have_attribute("aria-hidden", "true")
    expect(step).to_have_text("1 / 4")
    page.locator("#next-frame").click()
    expect(progress).to_have_text("Effects 2 / 3")
    assert text.evaluate("(e) => e.getAnimations().some(a => a.effect.getTiming().duration === 300)")
    page.set_viewport_size({"width": 1210, "height": 780})
    expect(progress).to_have_text("Effects 2 / 3")
    expect(text).not_to_have_attribute("aria-hidden", "true")
    page.keyboard.press("ArrowRight")
    page.keyboard.press("ArrowRight")
    expect(step).to_have_text("2 / 4")
    page.keyboard.press("ArrowLeft")
    expect(progress).to_have_text("Effects 3 / 3")
    expect(text).to_have_attribute("aria-hidden", "true")
    page.keyboard.press("ArrowLeft")
    expect(progress).to_have_text("Effects 2 / 3")
    expect(text).not_to_have_attribute("aria-hidden", "true")

    page.keyboard.press("o")
    expect(progress).to_be_hidden()
    page.get_by_role("button", name="Go to frame 1: Beyond the Horizon").click()
    expect(progress).to_have_text("Effects 0 / 3")
    page.emulate_media(reduced_motion="reduce")
    page.keyboard.press("ArrowRight")
    page.keyboard.press("ArrowRight")
    expect(progress).to_have_text("Effects 2 / 3")
    assert text.evaluate("(e) => e.getAnimations().length") == 0
    page.locator("#skip-effects").click()
    expect(step).to_have_text("2 / 4")
    page.locator("#exit-presentation").click()
    print("PASS Animate objects one at a time, rewind, jump, resize, skip, and respect reduced motion")

    page.locator("#stop-details-tab").click()
    page.locator("#duplicate-stop").click()
    page.locator("#animation-tab").click()
    page.get_by_role("button", name="Remove effect 3").click()
    expect(rows).to_have_count(2)
    open_file_menu(page)
    with page.expect_download() as downloading:
        page.locator("#export-deck").click()
    exported = directory / "animated.orbit.json"
    downloading.value.save_as(exported)
    data = json.loads(exported.read_text())
    first, repeat = data["story"][:2]
    assert first["target"] == repeat["target"]
    assert len(first["effects"]) == 3 and len(repeat["effects"]) == 2
    assert {e["id"] for e in first["effects"]}.isdisjoint(e["id"] for e in repeat["effects"])
    page.locator("#import-file").set_input_files(exported)
    page.locator("#story-list .story-row").nth(1).locator(".story-select").click()
    page.locator("#animation-tab").click()
    expect(rows).to_have_count(2)
    page.locator("#preview-animations").click()
    expect(progress).to_have_text("Effects 0 / 2")
    page.locator("#exit-presentation").click()

    page.locator("#story-list .story-row").first.locator(".story-select").click()
    page.locator("#elements-tab").click()
    page.locator(f'[data-element-id="{arrow_id}"]').click()
    page.locator("#delete-element").click()
    page.locator("#animation-tab").click()
    expect(rows.first).to_contain_text("Object unavailable at this stop")
    page.locator("#preview-animations").click()
    expect(progress).to_have_text("Effects 0 / 2")
    page.locator("#exit-presentation").click()
    print("PASS Preserve independent effects on repeated stops, round-trip them, and skip missing objects")


def exercise_creative(page, url, touch=None):
    page.set_default_timeout(4000)
    page.goto(url)
    page.locator("#process").click()
    frame = page.locator("#viewport .frame.selected")
    names = frame.locator(".item-text")
    expect(names).to_have_count(6)
    if touch:
        page.locator("#multi-tool").tap()
        for i in [1, 3, 5]:
            names.nth(i).tap()
    else:
        names.nth(1).click()
        for i in [3, 5]:
            names.nth(i).click(modifiers=["Shift"])
    selected = frame.locator(".frame-item.selected")
    expect(selected).to_have_count(3)
    coords = lambda: selected.evaluate_all("els => els.map(el => el.offsetTop)")
    before = coords()
    drag_center(page, names.nth(3), 0, -18, touch)
    assert coords()[0] < before[0] and len(set(coords())) == 1
    page.locator("#undo").click()
    assert coords() == before
    if touch:
        print("PASS Select and move three objects together by touch, then undo")
        return
    action = lambda key: page.locator(f'[data-arrange="{key}"]').click()
    box = names.nth(3).bounding_box()
    page.mouse.move(box["x"] + 20, box["y"] + 10)
    page.mouse.down()
    page.mouse.move(box["x"] + 20, box["y"] - 10)
    assert coords() != before
    page.keyboard.press("Escape")
    page.mouse.up()
    assert coords() == before
    expect(page.locator("#redo")).to_be_enabled()
    action("left")
    assert len(set(selected.evaluate_all("els => els.map(el => el.offsetLeft)"))) == 1
    page.locator("#undo").click()
    action("across")
    action("front")
    expect(frame.locator(".frame-item").nth(6)).to_have_class("frame-item item-text selected")
    action("duplicate")
    expect(names).to_have_count(9)
    page.locator("#undo").click()
    expect(names).to_have_count(6)
    names.last.click()
    action("lock")
    page.keyboard.press("Delete")
    expect(names).to_have_count(6)
    action("lock")
    page.locator("#fontSize").fill("28")
    page.locator("#fontSize").press("Tab")
    page.locator("#copy-style").click()
    names.nth(4).click()
    page.locator("#paste-style").click()
    expect(names.nth(4)).to_have_css("font-size", "28px")
    page.reload()
    expect(page.locator("#viewport .item-text").nth(-2)).to_have_css("font-size", "28px")
    print("PASS Arrange, stack, duplicate, lock, and reuse styles in a process layout")


def exercise_help(page, url):
    page.goto(url)
    page.locator("#deck-name").fill("Help test deck")
    page.locator("#deck-name").press("Tab")
    page.get_by_role("link", name="Help", exact=True).click()
    expect(page.get_by_role("heading", name="Orbit Help")).to_be_visible()
    page.get_by_role("navigation", name="On this page").get_by_role("link", name="Animate objects").click()
    assert page.url.endswith("help.html#animate")
    expect(page.locator("#animate")).to_contain_text("Preview animations")
    sections = page.locator(".help-topics section")
    anchors = page.locator(".help-index a").evaluate_all("links => links.map(link => link.hash.slice(1))")
    assert sections.evaluate_all("topics => topics.map(topic => topic.id)") == anchors
    expect(page.locator("#ai")).to_contain_text("Ask Orbit")
    expect(page.locator("#files")).to_contain_text("Save a copy (.orbit)")
    expect(page.locator("#topics")).to_contain_text("Zoom out between subtopics")
    expect(page.locator("#create")).to_contain_text("Insert PowerPoint slides")
    page.set_viewport_size({"width": 390, "height": 844})
    assert page.evaluate("document.documentElement.scrollWidth") <= 391
    page.get_by_role("link", name="Back to editor").click()
    expect(page.locator("#deck-name")).to_have_value("Help test deck")
    print("PASS Open responsive in-app Help, find animation instructions, and return to the saved deck")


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
    for asset in ("app.js", "model.js", "story.js", "animation.js", "styles.css"):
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
    expect(page.locator("#edit-headings")).to_be_focused()
    page.keyboard.press("Tab")
    expect(page.locator("#change-layout")).to_be_focused()
    page.keyboard.press("Tab")
    expect(page.locator("#frame-background")).to_be_focused()
    expect(page.locator("#field-x")).to_be_editable()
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
    page.locator("#zoom").fill("175")
    page.locator("#zoom").press("Tab")
    expect(items.last.locator("img")).to_have_css("transform", "matrix(1.75, 0, 0, 1.75, 0, 0)")
    page.locator("#reset-crop").click()
    expect(items.last.locator("img")).to_have_css("transform", "none")
    print("PASS Crop and restore the original uploaded image")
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
    assert data["version"] == 8
    assert data["title"] == "Smoke Test Deck"
    assert len(data["frames"]) == 5
    assert data["frames"][-1]["title"] == "Release notes"
    assert data["story"][3]["target"]["frameId"] == data["frames"][-1]["id"]
    assert data["frames"][-1]["subtitle"] == "Frame restored from a portable file"
    assert len(data["frames"][-1]["items"]) == item_count + 3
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
        viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, locale="en-US"
    ) as context:
        page = context.new_page()
        page.goto(url)
        expect(page.locator("#viewport")).to_be_visible()
        expect(page.locator("#present")).to_be_visible()
        width = page.evaluate("document.documentElement.scrollWidth")
        assert width <= 391, f"Mobile page has horizontal overflow ({width}px at 390px)"
        if screenshot_dir:
            page.screenshot(path=screenshot_dir / "mobile.png")
        touch = context.new_cdp_session(page)
        exercise_insert_drag(page, touch)
        add_story_entry(page, "region")
        box = page.locator("#viewport").bounding_box()
        start = {"x": box["x"] + box["width"] * .3, "y": box["y"] + box["height"] * .38}
        end = {"x": box["x"] + box["width"] * .7, "y": box["y"] + box["height"] * .65}
        for phase, points in (("touchStart", [start]), ("touchMove", [end]), ("touchEnd", [])):
            touch.send("Input.dispatchTouchEvent", {"type": phase, "touchPoints": points})
        page.locator("#save-region").tap()
        expect(page.locator("#stop-title")).to_be_visible()
        page.emulate_media(reduced_motion="reduce")
        page.locator("#preview-move").tap()
        expect(page.locator("#presentation-name")).to_have_text("Canvas region")
        assert page.locator("#presentation-world").evaluate("(e) => e.getAnimations().length") == 0
        page.locator("#exit-presentation").tap()
        print("PASS Draw a region by touch and preview its camera move with reduced motion")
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
        with browser.new_context(viewport={"width": 1440, "height": 900}) as context:
            exercise_independent_story(context.new_page(), args.url, Path(working_directory))
        for touch in (False, True):
            with browser.new_context(viewport={"width": 1440, "height": 900}, has_touch=touch) as context:
                page = context.new_page()
                exercise_creative(page, args.url, context.new_cdp_session(page) if touch else None)
        exercise_storage_migration(browser, args.url)
        with browser.new_context(viewport={"width": 1440, "height": 900}) as context:
            exercise_animations(context.new_page(), args.url, Path(working_directory))
        with browser.new_context(viewport={"width": 1440, "height": 900}) as context:
            exercise_help(context.new_page(), args.url)
        check_small_viewport(browser, args.url, args.screenshot_dir)
        browser.close()


if __name__ == "__main__":
    main()
