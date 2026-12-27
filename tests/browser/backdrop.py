"""Check the offline background editor, draft isolation and editable export."""
import base64
import json
import sys

from playwright.sync_api import expect, sync_playwright
from frame_sets import download, fixture, FRAMES


def set_input(page, name, value):
    element = page.locator('#backdrop-' + name)
    element.evaluate('(el, value) => { el.value = value; }', value)
    element.dispatch_event('input')


def check_editor(page):
    original = fixture()
    original['frames'][0]['illustration'] = 'orbit'
    page.set_input_files('#import-file', dict(name='frames.orbit.json', mimeType='application/json',
                                              buffer=json.dumps(original).encode()))
    expect(page.locator('#toast')).to_have_text('Presentation imported')
    page.click('#view-map')
    frames = page.locator(FRAMES)
    frames.first.click()
    frames.nth(1).click(modifiers=['Shift'])
    expect(page.locator(FRAMES + '.selected')).to_have_count(2)
    page.click('#frame-background')
    expect(page.locator('#backdrop-scope')).to_have_value('frames')
    page.click('[data-backdrop-preset="2"]')
    page.fill('#backdrop-color-hex', '385dcd')
    set_input(page, 'color2', '#243544')
    set_input(page, 'angle', 211)
    page.select_option('#backdrop-ink', 'light')
    page.check('#backdrop-adapt')
    page.select_option('#backdrop-scope', 'canvas')
    page.click('[data-backdrop-kind=solid]')
    page.select_option('#backdrop-scope', 'frames')
    expect(page.locator('#backdrop-angle')).to_have_value('211')
    expect(page.locator('#backdrop-color')).to_have_value('#385dcd')
    assert '211deg' in page.locator('#backdrop-preview').get_attribute('style')
    assert '211deg' not in frames.first.get_attribute('style')
    page.click('#backdrop-apply')
    expect(frames.first.locator('.frame-art')).to_have_count(0)
    assert '211deg' in page.locator('#story-list .story-thumb').first.evaluate('el => getComputedStyle(el).backgroundImage')
    doc = download(page)
    expected = dict(kind='gradient', color='#385dcd', color2='#243544', angle=211, ink='light')
    assert 'backdrop' not in doc
    assert [f.get('backdrop') for f in doc['frames']] == [expected, expected, None, None]
    assert doc['frames'][0]['items'][0]['color'] == '#ffffff'
    page.click('#undo')
    expect(frames.first.locator('.frame-art')).to_have_count(1)
    assert '211deg' not in frames.first.get_attribute('style')
    page.click('#redo')
    assert '211deg' in frames.first.get_attribute('style')
    print('PASS Multi-frame gradient, recolor, isolated drafts, undo, redo and JSON')

    page.click('#file-toggle')
    page.click('#canvas-background')
    page.click('[data-backdrop-kind=solid]')
    set_input(page, 'color', '#34ccba')
    page.click('#backdrop-apply')
    surface = page.locator('#viewport > .canvas-surface')
    expect(surface).to_have_css('background-color', 'rgb(52, 204, 186)')
    page.click('#file-toggle')
    page.click('#canvas-background')
    page.click('#backdrop-reset')
    page.keyboard.press('Escape')
    expect(surface).to_have_css('background-color', 'rgb(52, 204, 186)')
    page.click('#file-toggle')
    page.click('#canvas-background')
    page.click('#backdrop-reset')
    page.click('#backdrop-apply')
    expect(surface).to_have_count(0)
    print('PASS Canvas color, cancel and reset')

    page.set_viewport_size(dict(width=320, height=670))
    page.click('#file-toggle')
    page.click('#canvas-background')
    page.click('[data-backdrop-kind=photo]')
    assert page.locator('#backdrop-dialog').evaluate('(el) => el.scrollWidth <= el.clientWidth')
    photo = page.locator('#backdrop-file')
    photo.set_input_files(dict(name='fake.jpg', mimeType='image/jpeg',
                               buffer=b'<svg xmlns="http://www.w3.org/2000/svg"></svg>'))
    expect(page.locator('#backdrop-status')).to_contain_text('JPEG')
    expect(page.locator('#backdrop-apply')).to_be_disabled()
    png = page.evaluate("""() => {
        const c = document.createElement('canvas');
        c.width = 2560; c.height = 640;
        c.getContext('2d').fillRect(0, 0, c.width, c.height);
        return c.toDataURL().split(',')[1];
    }""")
    photo.set_input_files(dict(name='wide.png', mimeType='image/png', buffer=base64.b64decode(png)))
    expect(page.locator('#backdrop-apply')).to_be_enabled()
    set_input(page, 'x', 17)
    set_input(page, 'y', 64)
    set_input(page, 'shade', 52)
    picture = page.locator('#backdrop-preview .backdrop-picture')
    expect(picture).to_have_css('background-position', '0% 0%, 17% 64%')
    assert picture.evaluate("el => getComputedStyle(el).backgroundImage.includes('data:image/jpeg')")
    assert picture.evaluate("el => getComputedStyle(el, '::after').backgroundColor.includes('0.52')")
    page.click('#backdrop-apply')
    doc = download(page)
    bg = doc['backdrop']
    assert (bg['kind'], bg['x'], bg['y'], bg['shade']) == ('photo', 17, 64, 52)
    assert bg['src'].startswith('data:image/jpeg;base64,') and len(bg['src']) < 4200000
    size = page.evaluate("""async src => {
        const image = new Image(); image.src = src; await image.decode();
        return [image.width, image.height];
    }""", bg['src'])
    assert size == [2048, 512]
    assert '17% 64%' in surface.get_attribute('style')
    print('PASS Phone layout, disguised SVG rejection, local photo resize and focus')


if __name__ == '__main__':
    url = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:3000/'
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        context = browser.new_context(viewport=dict(width=1440, height=900), reduced_motion='reduce',
                                      service_workers='block')
        errors = []
        page = context.new_page()
        page.on('pageerror', lambda e: errors.append(str(e)[:250]))
        page.set_default_timeout(5000)
        context.set_offline(url.startswith('file:'))
        page.goto(url)
        context.set_offline(True)
        check_editor(page)
        assert not errors, errors
        browser.close()
