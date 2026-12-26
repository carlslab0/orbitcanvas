"""Presentation highlights in the editor and an offline HTML export.

Run with an editor URL and optionally --engine webkit or --engine firefox.
"""
import argparse
from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import expect, sync_playwright


TOGGLE = '.presenter-highlights-toggle'
PANEL = '.presenter-highlights-panel'
SURFACE = '.presenter-tool-layer'
MARKS = '.presenter-ink > g > g'
PEN = '[data-highlight-mode=pen]'


def shortcuts(page):
    # Arrow keys in the palette must not change slides behind the controls.
    page.click(TOGGLE)
    expect(page.locator('[data-highlight-mode=laser]')).to_be_focused()
    page.keyboard.press('ArrowDown')
    page.keyboard.press('ArrowRight')
    expect(page.locator(PEN)).to_be_focused()
    page.keyboard.press('Enter')
    expect(page.locator(PEN)).to_have_attribute('aria-pressed', 'true')
    page.keyboard.press('End')
    expect(page.locator('.presenter-pencil')).to_be_focused()
    page.keyboard.press('Home')
    expect(page.locator('[data-highlight-mode=laser]')).to_be_focused()
    expect(page.locator('#presentation-progress')).to_have_text('1 / 4')
    page.keyboard.press('Escape')
    expect(page.locator(TOGGLE)).to_be_focused()
    expect(page.locator(PANEL)).to_be_hidden()
    expect(page.locator(SURFACE)).to_be_visible()


def long_mark(page):
    # A real mouse captures the pointer. Replay extra high-resolution samples
    # without waiting for thousands of browser animation frames.
    surface = page.locator(SURFACE)
    surface.evaluate("""el => el.addEventListener('pointerdown', event => {
        el.capturedId = event.pointerId;
    }, { once: true })""")
    page.mouse.move(160, 400)
    page.mouse.down()
    surface.evaluate("""el => {
        for (let i = 0; i < 1800; ++i) {
            el.dispatchEvent(new PointerEvent('pointermove', {
                pointerId: el.capturedId, pointerType: 'mouse',
                clientX: 160 + i / 1800 * 960,
                clientY: 400 + Math.sin(i / 1800 * 20 * Math.PI) * 180
            }));
        }
    }""")
    page.mouse.move(1120, 400)
    page.mouse.up()
    expect(page.locator(MARKS)).to_have_count(1)
    count, waves = page.locator(MARKS + ' > path:last-child').evaluate("""path => {
        const transform = path.getScreenCTM();
        const points = path.getAttribute('d').slice(1).split('L').map(pair => {
            const [x, y] = pair.split(' ').map(Number);
            return new DOMPoint(x, y).matrixTransform(transform);
        });
        return [points.length, Array.from({length: 10}, (_, i) => {
            const ys = points.filter(p => Math.floor((p.x - 160) / 96) === i).map(p => p.y);
            return ys.length ? Math.max(...ys) - Math.min(...ys) : 0;
        })];
    }""")
    assert count <= 128 and min(waves) >= 330, (count, waves)
    page.click(TOGGLE)
    page.locator('.presenter-ink-undo').press('Enter')
    expect(page.locator(MARKS)).to_have_count(0)
    expect(page.locator('.presenter-pencil')).to_be_focused()
    page.locator('.explore-toggle').focus()
    expect(page.locator(PANEL)).to_be_hidden()


def touch_palette(page):
    page.tap(TOGGLE)
    # Rotate while the menu stays open. Include both sides of the phone
    # breakpoint, and verify ink controls aren't below the scroll area.
    for width, height in [(320, 568), (550, 336), (551, 480), (568, 320), (844, 390), (820, 1180)]:
        page.set_viewport_size(dict(width=width, height=height))
        result = page.locator(PANEL).evaluate("""panel => {
            const {left, top, right, bottom} = panel.getBoundingClientRect();
            const fits = panel.scrollHeight <= panel.clientHeight + 1 &&
              panel.scrollWidth <= panel.clientWidth + 1;
            return left >= 0 && top >= 0 && right <= innerWidth && bottom <= innerHeight && fits;
        }""")
        assert result, (width, height)
    page.tap('[data-ink-color=mint]')
    page.get_by_role('button', name='Close highlights').tap()
    expect(page.locator(PANEL)).to_be_hidden()
    expect(page.locator(SURFACE)).to_be_visible()
    expect(page.locator(MARKS)).to_have_count(0)
    page.touchscreen.tap(420, 580)
    expect(page.locator(MARKS + ' > path:last-child')).to_have_attribute('stroke', '#72efd7')
    expect(page.locator('#presentation-progress')).to_have_text('1 / 4')


def palm_contact(page):
    session = page.context.new_cdp_session(page)

    def pen(kind, x, y):
        pressed = kind != 'mouseReleased'
        session.send('Input.dispatchMouseEvent', dict(type=kind, x=x, y=y, pointerType='pen',
                     clickCount=1, button='left', buttons=int(pressed), force=.45 if pressed else 0))

    page.keyboard.press('p')
    page.tap(TOGGLE)
    box = page.locator(PEN).bounding_box()
    for kind in ['mousePressed', 'mouseReleased']:
        pen(kind, box['x'] + box['width'] / 2, box['y'] + box['height'] / 2)
    expect(page.locator('.presenter-pencil')).to_have_attribute('aria-pressed', 'true')
    page.touchscreen.tap(420, 580)
    expect(page.locator(MARKS)).to_have_count(0)

    next_button = page.locator('.presentation-controls [aria-label^="Next"]')
    pen('mousePressed', 250, 560)
    pen('mouseMoved', 325, 595)
    next_button.tap()
    pen('mouseReleased', 460, 572)
    expect(page.locator('#presentation-progress')).to_have_text('1 / 4')
    expect(page.locator(MARKS)).to_have_count(1)

    pen('mousePressed', 250, 636)
    expect(page.locator(MARKS)).to_have_count(2)
    page.evaluate("window.dispatchEvent(new Event('blur'))")
    pen('mouseReleased', 460, 665)
    expect(page.locator(MARKS)).to_have_count(1)
    next_button.tap()
    expect(page.locator('#presentation-progress')).to_have_text('2 / 4')
    expect(page.locator(MARKS)).to_have_count(0)
    session.detach()
    print('PASS simultaneous pen and touch, interrupted mark and restored navigation')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url')
    parser.add_argument('--engine', choices=['chromium', 'firefox', 'webkit'], default='chromium')
    args = parser.parse_args()
    with sync_playwright() as pw, TemporaryDirectory() as work:
        browser = getattr(pw, args.engine).launch()
        context = browser.new_context(viewport=dict(width=1280, height=800), reduced_motion='reduce',
                                      is_mobile=args.engine != 'firefox', has_touch=True, service_workers='block')
        context.set_default_timeout(10000)
        errors = []
        context.on('weberror', lambda event: errors.append(str(event.error)[:180]))
        editor = context.new_page()
        editor.goto(args.url)
        editor.click('#file-toggle')
        with editor.expect_download() as downloaded:
            editor.click('#export-html')
        path = Path(work, 'deck.html')
        downloaded.value.save_as(path)
        editor.click('#present')
        for pattern in ['http://**/*', 'https://**/*']:
            context.route(pattern, lambda route: route.abort())
        reader = context.new_page()
        reader.goto(path.as_uri())
        for page in [editor, reader]:
            shortcuts(page)
            long_mark(page)
            touch_palette(page)
            print('PASS', args.engine, 'Live' if page is editor else 'Offline',
                  'keyboard, undo focus, 10 waves at 1,800 samples and six touch layouts')
            if args.engine == 'chromium':
                palm_contact(page)
        assert not errors, errors[:2]
        browser.close()


if __name__ == '__main__':
    main()
