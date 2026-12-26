"""Nonlinear live zoom, presenter sync, keyboard, touch and offline playback."""
from pathlib import Path
import math
import sys
import tempfile
from playwright.sync_api import sync_playwright, expect


def camera(page):
    return page.locator('.presentation .world').evaluate('''world => {
      const t = new DOMMatrixReadOnly(world.style.transform);
      const zoom = Number(world.style.scale || 1);
      const [x, y] = (world.style.translate || "0px 0px").split(" ").map(parseFloat);
      return [(innerWidth / 2 - (x || 0)) / (zoom * t.a) - t.e / t.a,
              (innerHeight / 2 - (y || 0)) / (zoom * t.a) - t.f / t.a, zoom];
    }''')


def equal_views(a, b):
    assert all(math.isclose(x, y, abs_tol=.005) for x, y in zip(a, b)), (a, b)


def pinch(page):
    session = page.context.new_cdp_session(page)
    for action, positions in [('touchStart', [115, 205]), ('touchMove', [74, 246]),
                              ('touchMove', [38, 282]), ('touchEnd', [])]:
        session.send('Input.dispatchTouchEvent', {
            'type': action, 'touchPoints': [{'id': i, 'x': x, 'y': 260} for i, x in enumerate(positions)]
        })
    session.detach()
    expect(page.locator('.explore-dock')).to_be_visible()
    assert camera(page)[2] > 2.5


url = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:3000/'
with sync_playwright() as pw, tempfile.TemporaryDirectory() as temp:
    browser = pw.chromium.launch()
    context = browser.new_context(has_touch=True, reduced_motion='reduce')
    page = context.new_page()
    page.set_default_timeout(5000)
    errors = []
    context.on('page', lambda p: p.on('pageerror', lambda error: errors.append(str(error))))
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(url)
    page.click('#add-arrow')
    page.click('#animation-tab')
    for kind in ['appear', 'fade-out']:
        page.select_option('#animation-kind', kind)
        page.click('#add-effect')
    page.click('#preview-animations')
    page.click('#next-frame')
    progress = page.locator('#presentation-effect-progress')
    expect(progress).to_have_text('Effects 1 / 2')
    page.click('#presenter-toggle')
    with page.expect_popup() as popup:
        page.click('#audience-open')
    audience = popup.value
    audience.set_viewport_size({'width':755, 'height':715})
    expect(audience.locator('.frame.is-current')).to_have_count(1)
    page.click('#presenter-toggle')
    original = camera(page)
    page.click('.auto-toggle')
    page.mouse.move(440, 320)
    page.mouse.wheel(0, -448)
    expect(page.locator('.explore-dock')).to_be_visible()
    expect(page.locator('.auto-toggle')).to_have_attribute('aria-pressed', 'false')
    page.mouse.down()
    page.mouse.move(702, 501, steps=6)
    page.mouse.up()
    page.wait_for_timeout(175)
    assert camera(page)[2] > 2
    equal_views(camera(audience), camera(page))
    page.set_viewport_size({'width':1016,'height':660})
    page.wait_for_timeout(150)
    equal_views(camera(audience), camera(page))
    page.keyboard.press('Escape')
    expect(page.locator('#presentation')).to_be_visible()
    expect(progress).to_have_text('Effects 1 / 2')
    equal_views(camera(page), original)
    page.wait_for_timeout(120)
    equal_views(camera(audience), original)
    print('PASS Wheel, pan, autoplay pause, projector sync, resize and Escape preserve a partial reveal')
    page.keyboard.press('e')
    page.mouse.click(411, 288)
    assert camera(page)[2] > 1.5
    page.keyboard.press('ArrowRight')
    expect(progress).to_have_text('Effects 1 / 2')
    page.keyboard.press('ArrowRight')
    expect(progress).to_have_text('Effects 2 / 2')
    page.set_viewport_size({'width':320,'height':620})
    assert page.locator('#exit-presentation').bounding_box()['x'] <= 288
    pinch(page)
    expect(progress).to_have_text('Effects 2 / 2')
    page.get_by_text('Back to story', exact=True).click()
    expect(page.locator('.explore-dock')).to_be_hidden()
    page.click('#exit-presentation')
    print('PASS Return before advancing, two-finger pinch and small screen controls')
    page.set_viewport_size({'width':1180,'height':720})
    page.click('#file-toggle')
    with page.expect_download() as downloaded:
        page.click('#export-html')
    filename = Path(temp, 'present.html')
    downloaded.value.save_as(filename)
    context.set_offline(True)
    reader = context.new_page()
    reader.goto(filename.as_uri())
    reader.click('.explore-toggle')
    reader.click('.explore-dock [aria-label="Zoom in"]')
    assert camera(reader)[2] == 1.4
    reader.keyboard.press('Escape')
    expect(reader.locator('.explore-dock')).to_be_hidden()
    reader.set_viewport_size({'width':320,'height':620})
    pinch(reader)
    reader.keyboard.press('0')
    assert camera(reader)[2] == 1
    expect(reader.locator('#presentation-progress')).to_have_text('1 / 4')
    assert not errors, errors
    print('PASS Standalone HTML zoom, pinch and return work offline without changing the route')
    browser.close()
