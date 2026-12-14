"""Check live presenter ink and standalone playback with the network disabled for file URLs."""
import argparse
import json
from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import expect, sync_playwright


PAINT = ".presenter-ink > g > g"
PATH = PAINT + " > path:last-child"
HIGHLIGHTS = ".presenter-highlights-toggle"
STAGE = ".presentation"
SURFACE = ".presenter-tool-layer"
SECRET = "notes-private-presenter-ink-771"


def save(page, directory, kind):
    page.click("#file-toggle")
    with page.expect_download() as downloaded:
        page.click("#export-" + kind)
    path = directory / downloaded.value.suggested_filename
    downloaded.value.save_as(path)
    return path


def feature(page, u, v):
    box = page.locator(".presentation .frame.is-current .frame-title").bounding_box()
    return box["x"] + box["width"] * u, box["y"] + box["height"] * v


def draw(page, begin, end):
    page.mouse.move(*begin)
    page.mouse.down()
    page.mouse.move(*end, steps=6)
    page.mouse.up()


def expect_position(page, u=.27, v=.23):
    page.wait_for_function(
        """([pathSelector, u, v]) => {
          const path = document.querySelector(pathSelector);
          const title = document.querySelector('.presentation .frame.is-current .frame-title');
          if (!path || !title) return false;
          const origin = path.getPointAtLength(0);
          const rendered = new DOMPoint(origin.x, origin.y).matrixTransform(path.getScreenCTM());
          const box = title.getBoundingClientRect();
          return Math.abs(rendered.x - (box.x + box.width * u)) <= 3 &&
              Math.abs(rendered.y - (box.y + box.height * v)) <= 3;
        }""", arg=[PATH, u, v], timeout=7000)


def expect_pen(page):
    expect(page.locator(STAGE)).to_have_attribute("data-presenter-tool", "pen")


def controls(page):
    page.click(HIGHLIGHTS)
    expect(page.get_by_role("button", name="Pen", exact=True)).to_have_attribute("aria-pressed", "true")


def live(page, directory, errors):
    page.click("#stop-tab")
    page.fill("#stop-notes", SECRET)
    page.press("#stop-notes", "Tab")
    original = json.loads(save(page, directory, "deck").read_text())
    page.click("#present")
    page.click("#presenter-toggle")
    expect(page.locator("#private-notes")).to_have_text(SECRET)
    with page.expect_popup() as popup:
        page.click("#audience-open")
    audience = popup.value
    audience.on("pageerror", lambda error: errors.append(str(error)))
    expect(audience.locator(".frame.is-current")).to_have_count(1)
    expect(audience.locator(HIGHLIGHTS)).to_have_count(0)
    assert SECRET not in audience.content()
    page.click("#presenter-toggle")
    audience.set_viewport_size({"width": 767, "height": 1013})

    page.keyboard.press("p")
    expect_pen(page)
    draw(page, feature(page, .27, .23), feature(page, .64, .48))
    expect(page.locator(PAINT)).to_have_count(1)
    expect(audience.locator(PAINT)).to_have_count(1)
    expect(page.locator(PATH)).to_have_attribute("stroke", "#ffd36e")
    expect_position(page)
    expect_position(audience)
    page.set_viewport_size({"width": 1260, "height": 812})
    audience.set_viewport_size({"width": 1067, "height": 760})
    expect_position(page)
    expect_position(audience)
    page.keyboard.press("+")
    expect(page.locator(".explore-dock")).to_be_visible()
    expect_position(page)
    expect_position(audience)
    page.get_by_role("button", name="Back to story").click()
    expect_position(page)
    expect_position(audience)

    controls(page)
    page.get_by_role("button", name="Mint ink").click()
    expect(page.get_by_role("button", name="Mint ink")).to_have_attribute("aria-pressed", "true")
    draw(page, feature(page, .41, .32), feature(page, .55, .66))
    expect(audience.locator(PAINT)).to_have_count(2)
    expect(audience.locator(PATH).last).to_have_attribute("stroke", "#72efd7")
    page.keyboard.press("Control+z")
    expect(audience.locator(PAINT)).to_have_count(1)
    controls(page)
    page.get_by_role("button", name="Undo stroke").click()
    expect(audience.locator(PAINT)).to_have_count(0)
    expect(page.get_by_role("button", name="Clear ink")).to_be_disabled()

    draw(page, feature(page, .27, .23), feature(page, .64, .48))
    controls(page)
    page.get_by_role("button", name="Clear ink").click()
    expect(audience.locator(PAINT)).to_have_count(0)
    draw(page, feature(page, .27, .23), feature(page, .64, .48))
    page.keyboard.press("ArrowRight")
    expect(page.locator("#presentation-progress")).to_have_text("2 / 4")
    expect(audience.locator(PAINT)).to_have_count(0)
    expect_pen(page)
    draw(page, feature(page, .27, .23), feature(page, .64, .48))
    page.keyboard.press("p")
    expect(page.locator(SURFACE)).to_be_hidden()
    expect(audience.locator(PAINT)).to_have_count(0)

    page.keyboard.press("p")
    draw(page, feature(page, .27, .23), feature(page, .64, .48))
    ink_path = page.locator(PATH).get_attribute("d")
    page.click("#exit-presentation")
    assert json.loads(save(page, directory, "deck").read_text()) == original
    html = save(page, directory, "html")
    raw = html.read_text()
    assert ink_path not in raw and SECRET not in raw
    print("PASS Live ink, projected alignment through resize and zoom, navigation, undo, clear and privacy")
    return html


def reader(page, html):
    page.goto(html.as_uri())
    expect(page.locator("#presentation-progress")).to_have_text("1 / 4")
    expect(page.locator(PAINT)).to_have_count(0)
    page.click(HIGHLIGHTS)
    page.get_by_role("button", name="Pen", exact=True).click()
    page.get_by_role("button", name="Coral ink").click()
    draw(page, feature(page, .27, .23), feature(page, .64, .48))
    expect(page.locator(PATH)).to_have_attribute("stroke", "#ff7899")
    page.keyboard.press("PageDown")
    expect(page.locator("#presentation-progress")).to_have_text("2 / 4")
    expect(page.locator(PAINT)).to_have_count(0)
    expect_pen(page)
    page.keyboard.press("l")
    expect(page.locator(STAGE)).to_have_attribute("data-presenter-tool", "laser")
    page.keyboard.press("s")
    expect(page.locator(STAGE)).to_have_attribute("data-presenter-tool", "spotlight")
    page.keyboard.press("b")
    expect(page.locator(STAGE)).to_have_attribute("data-presenter-tool", "blank")
    page.keyboard.press("b")
    expect(page.locator(SURFACE)).to_be_hidden()
    print("PASS Exported HTML supports new pen strokes alongside existing highlights")


def bounded(page, html):
    page.goto(html.as_uri())
    page.keyboard.press("p")
    layer = page.locator(SURFACE)
    layer.evaluate("""element => element.addEventListener('pointerdown', event => {
        element.testPenPointer = event.pointerId;
    }, { once: true })""")
    box = layer.bounding_box()
    x, y = box["width"] * .3, box["height"] * .35
    page.mouse.move(x, y)
    page.mouse.down()
    layer.evaluate("""(element, [x, y]) => {
        for (let i = 0; i < 300; i++) element.dispatchEvent(new PointerEvent('pointermove', {
            pointerId: element.testPenPointer, pointerType: 'mouse',
            clientX: x + (i % 20) * 3, clientY: y + Math.floor(i / 20) * 3
        }));
    }""", [x, y])
    page.mouse.up()
    expect(page.locator(PAINT)).to_have_count(1)
    assert 20 < sum(page.locator(PATH).get_attribute("d").count(c) for c in "ML") <= 128
    for i in range(27):
        page.mouse.click(x + i * 2, y + 100)
    expect(page.locator(PAINT)).to_have_count(24)
    print("PASS Long strokes and accumulated marks remain bounded")


def touch(page, html, engine):
    page.goto(html.as_uri())
    page.tap(HIGHLIGHTS)
    page.get_by_role("button", name="Pen", exact=True).tap()
    page.get_by_role("button", name="White ink").tap()
    expect_pen(page)
    if engine == "chromium":
        session = page.context.new_cdp_session(page)
        rect = page.locator(SURFACE).bounding_box()
        for kind, point in [("touchStart", (.3, .66)), ("touchMove", (.56, .73)), ("touchEnd", None)]:
            gesture = [] if point is None else [{
                "x": rect["x"] + rect["width"] * point[0], "y": rect["y"] + rect["height"] * point[1],
            }]
            session.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": gesture})
        wait = "Touch drag"
    else:
        page.touchscreen.tap(110, 475)
        wait = "Touch tap"
    expect(page.locator(PAINT)).to_have_count(1)
    expect(page.locator(PATH)).to_have_attribute("stroke", "#ffffff")
    expect(page.locator("#presentation-progress")).to_have_text("1 / 4")
    panel = page.locator("#presenter-highlights-panel")
    expect(panel).to_be_hidden()
    page.tap(HIGHLIGHTS)
    rect = panel.bounding_box()
    assert rect and rect["x"] >= 0 and rect["x"] + rect["width"] <= 321
    page.get_by_role("button", name="Clear ink").tap()
    expect(page.locator(PAINT)).to_have_count(0)
    print(f"PASS {wait}, palette and clear fit a 320px touch viewport")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("url", help="Orbit editor, hosted or file URL")
    parser.add_argument("--engine", choices=["chromium", "firefox", "webkit"], default="chromium")
    args = parser.parse_args()
    local = args.url.startswith("file:")
    errors = []

    with sync_playwright() as pw, TemporaryDirectory() as work:
        browser = getattr(pw, args.engine).launch()

        def page_for(context):
            page = context.new_page()
            page.set_default_timeout(7000)
            page.on("pageerror", lambda error: errors.append(str(error)))
            return page

        def offline(context):
            for pattern in ("http://**/*", "https://**/*"):
                context.route(pattern, lambda route: route.abort())

        with browser.new_context(viewport={"width": 1440, "height": 900}, reduced_motion="reduce") as desktop:
            if local:
                offline(desktop)
            page = page_for(desktop)
            page.goto(args.url)
            html = live(page, Path(work), errors)
            page.close()
            if not local:
                offline(desktop)
            page = page_for(desktop)
            reader(page, html)
            page.close()
            bounded(page_for(desktop), html)
        with browser.new_context(viewport={"width": 320, "height": 725}, has_touch=True,
                                 is_mobile=args.engine != "firefox", reduced_motion="reduce") as mobile:
            offline(mobile)
            touch(page_for(mobile), html, args.engine)
        browser.close()
    assert not errors, errors


if __name__ == "__main__":
    main()
