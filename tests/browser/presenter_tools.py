"""Live audience highlights, touch controls and exported offline presentation."""
from pathlib import Path
import re
import sys
from tempfile import TemporaryDirectory

from playwright.sync_api import expect, sync_playwright


URL = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:3000/'
MODE_ATTRIBUTE = 'data-presenter-tool'
TOGGLE = '.presenter-highlights-toggle'
LAYER = '.presenter-tool-layer'
BLANK = '.presenter-unblank'


def position(page):
    return page.locator(LAYER).evaluate("""element => [
        parseFloat(element.style.getPropertyValue('--presenter-x')),
        parseFloat(element.style.getPropertyValue('--presenter-y'))
    ]""")


def point(page, x, y):
    box = page.locator('.presentation > .viewport').bounding_box()
    return box['x'] + box['width'] * x, box['y'] + box['height'] * y


def feature(page):
    title = page.locator('.presentation .frame.is-current .frame-title').bounding_box()
    return title['x'] + title['width'] * .72, title['y'] + title['height'] * .21


def expect_marker_on_feature(page):
    page.wait_for_function("""() => {
        const title = document.querySelector('.presentation .frame.is-current .frame-title');
        const layer = document.querySelector('.presenter-tool-layer');
        const rect = title.getBoundingClientRect();
        const canvas = layer.getBoundingClientRect();
        const x = parseFloat(layer.style.getPropertyValue('--presenter-x')) * canvas.width / 100 + canvas.x;
        const y = parseFloat(layer.style.getPropertyValue('--presenter-y')) * canvas.height / 100 + canvas.y;
        return Math.abs(x - (rect.x + rect.width * .72)) < 2 &&
            Math.abs(y - (rect.y + rect.height * .21)) < 2;
    }""")


def mode(page, value):
    expect(page.locator('.presentation')).to_have_attribute(MODE_ATTRIBUTE, value)


def live(page):
    secret = 'speaker-note-not-for-audience'
    page.click('#stop-tab')
    page.fill('#stop-notes', secret)
    page.press('#stop-notes', 'Tab')
    page.click('#present')
    page.click('#presenter-toggle')
    expect(page.locator('#private-notes')).to_have_text(secret)
    with page.expect_popup() as popup:
        page.click('#audience-open')
    audience = popup.value
    expect(audience.locator('.frame.is-current')).to_have_count(1)
    expect(audience.locator(TOGGLE)).to_have_count(0)
    assert secret not in audience.content()
    page.click('#presenter-toggle')
    page.click(TOGGLE)
    expect(page.get_by_role('button', name='Laser pointer')).to_be_focused()
    page.get_by_role('button', name='Laser pointer').click()
    mode(page, 'laser')
    page.mouse.move(*point(page, .36, .44))
    expect(page.locator(LAYER)).to_have_class(re.compile('presenter-point-visible'))
    expect(audience.locator(LAYER)).to_have_class(re.compile('presenter-point-visible'))
    assert all(abs(actual - wanted) < 1 for actual, wanted in zip(position(audience), [36, 44]))
    page.mouse.click(*point(page, .36, .44))
    expect(page.locator('#presentation-progress')).to_have_text('1 / 4')
    page.keyboard.press('s')
    mode(audience, 'spotlight')
    page.keyboard.press('ArrowRight')
    page.wait_for_function(
        """parseFloat(document.querySelector('.presenter-tool-layer').style.getPropertyValue('--presenter-x')) > 50""")
    expect(page.locator('#presentation-progress')).to_have_text('1 / 4')
    page.mouse.move(*feature(page))
    expect_marker_on_feature(page)
    expect_marker_on_feature(audience)
    # The projector can resize without a new pointer message from the presenter.
    audience.set_viewport_size({'width': 767, 'height': 1013})
    expect_marker_on_feature(audience)
    assert sum(abs(a - b) for a, b in zip(position(page), position(audience))) > 5
    # Keep the pointer stationary while both views change through exploration and resize.
    page.keyboard.press('+')
    expect(page.locator('.explore-dock')).to_be_visible()
    expect_marker_on_feature(page)
    expect_marker_on_feature(audience)
    page.set_viewport_size({'width': 1210, 'height': 810})
    expect_marker_on_feature(page)
    expect_marker_on_feature(audience)
    page.keyboard.press('Escape')
    expect(page.locator(LAYER)).to_be_hidden()
    expect(audience.locator(LAYER)).to_be_hidden()

    page.click('.auto-toggle')
    expect(page.locator('.auto-toggle')).to_have_attribute('aria-pressed', 'true')
    page.keyboard.press('b')
    mode(page, 'blank')
    mode(audience, 'blank')
    expect(page.locator('.auto-toggle')).to_have_attribute('aria-pressed', 'false')
    expect(page.locator(BLANK)).to_be_focused()
    assert audience.locator(LAYER).evaluate('el => getComputedStyle(el).backgroundColor') == 'rgb(7, 7, 11)'
    view = page.locator('#presentation-world')
    transform = view.evaluate('el => el.style.transform')
    for key in ['ArrowRight', 'PageDown', '+', 'e', 'o', 'Space']:
        if key == 'Space':
            page.locator('#presentation-viewport').focus()
        page.keyboard.press(key)
    page.mouse.move(*point(page, .30, .48))
    page.mouse.wheel(0, -180)
    page.mouse.click(*point(page, .30, .48))
    page.click('#next-frame')
    expect(page.locator('#presentation-progress')).to_have_text('1 / 4')
    assert view.evaluate('el => el.style.transform') == transform
    page.click(BLANK)
    expect(page.locator(LAYER)).to_be_hidden()
    expect(audience.locator(LAYER)).to_be_hidden()
    page.keyboard.press('ArrowRight')
    expect(page.locator('#presentation-progress')).to_have_text('2 / 4')
    page.click('#exit-presentation')
    page.click('#present')
    expect(page.locator(LAYER)).to_be_hidden()
    page.click('#exit-presentation')
    print('PASS Live audience markers follow deck features through aspect ratios, zoom and resize')
    print('PASS Private notes, presenter focus and blanking guards')


def mobile(page):
    page.tap('#present')
    page.tap(TOGGLE)
    bounds = page.locator('#presenter-highlights-panel').bounding_box()
    assert bounds and bounds['x'] >= 0 and bounds['x'] + bounds['width'] <= page.viewport_size['width'] + 1
    page.get_by_role('button', name='Spotlight').tap()
    mode(page, 'spotlight')
    session = page.context.new_cdp_session(page)
    for event_type, xy in [('touchStart', (.25, .48)), ('touchMove', (.69, .56)), ('touchEnd', None)]:
        points = [] if xy is None else [dict(zip(('x', 'y'), point(page, *xy)))]
        session.send('Input.dispatchTouchEvent', {'type': event_type, 'touchPoints': points})
    page.wait_for_function(
        """parseFloat(document.querySelector('.presenter-tool-layer').style.getPropertyValue('--presenter-x')) > 60""")
    expect(page.locator('#presentation-progress')).to_have_text('1 / 4')
    page.tap(TOGGLE)
    page.get_by_role('button', name='Blank screen').tap()
    mode(page, 'blank')
    page.locator(BLANK).tap()
    expect(page.locator(LAYER)).to_be_hidden()
    print('PASS Touch drags point without navigation and blanking can be undone by tap')


def offline_reader(browser, page, folder):
    page.click('#file-toggle')
    with page.expect_download() as downloaded:
        page.click('#export-html')
    path = folder / 'presentation.html'
    downloaded.value.save_as(path)
    with browser.new_context(offline=True) as context:
        reader = context.new_page()
        reader.goto(path.as_uri())
        expect(reader.locator('#presentation-progress')).to_have_text('1 / 4')
        reader.keyboard.press('l')
        reader.mouse.move(*point(reader, .48, .57))
        expect(reader.locator(LAYER)).to_have_class(re.compile('presenter-point-visible'))
        reader.keyboard.press('b')
        mode(reader, 'blank')
        reader.keyboard.press('ArrowRight')
        expect(reader.locator('#presentation-progress')).to_have_text('1 / 4')
        reader.keyboard.press('b')
        expect(reader.locator(LAYER)).to_be_hidden()
        reader.keyboard.press('ArrowRight')
        expect(reader.locator('#presentation-progress')).to_have_text('2 / 4')
    print('PASS Exported HTML highlights and navigation work fully offline')


with sync_playwright() as pw, TemporaryDirectory() as temp:
    browser = pw.chromium.launch()
    errors = []

    def open_editor(viewport, mobile=False):
        context = browser.new_context(viewport=viewport, has_touch=mobile, is_mobile=mobile,
                                      offline=URL.startswith('file:'), reduced_motion='reduce')
        page = context.new_page()
        page.set_default_timeout(6500)
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(URL)
        return page

    desktop = open_editor({'width': 1440, 'height': 900})
    live(desktop)
    offline_reader(browser, desktop, Path(temp))
    mobile(open_editor({'width': 320, 'height': 720}, mobile=True))
    browser.close()
    assert not errors, errors
