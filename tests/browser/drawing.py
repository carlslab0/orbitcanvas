"""Draw in Chromium, round-trip the editable deck and replay the offline artwork."""
import json
from pathlib import Path
import sys
import tempfile

from playwright.sync_api import expect, sync_playwright


URL = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:3000/'


def open_blank(context, errors):
    page = context.new_page()
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.set_default_timeout(5500)
    page.goto(URL)
    page.click('#file-toggle')
    page.click('#new-deck')
    page.click('#start-canvas')
    expect(page.locator('#blank-guide')).to_be_visible()
    context.set_offline(True)
    return page


def change(page, selector, value, event='input'):
    control = page.locator(selector)
    control.evaluate('(el, value) => { el.value = value; }', value)
    control.dispatch_event(event)


def stroke(page, points, cancel=False):
    box = page.locator('#viewport').bounding_box()
    mouse = page.mouse
    mouse.move(box['x'] + points[0][0], box['y'] + points[0][1])
    mouse.down()
    for x, y in points[1:]:
        mouse.move(box['x'] + x, box['y'] + y, steps=6)
    expect(page.locator('.drawing-preview svg')).to_be_visible()
    if cancel:
        page.keyboard.press('Escape')
    mouse.up()
    expect(page.locator('.drawing-preview')).to_be_hidden()


def desktop(context, errors, temp):
    page = open_blank(context, errors)
    art = page.locator('#viewport .free-layer .item-drawing')
    paths = art.locator('svg path')
    page.click('#shapes-tool')
    expect(page.locator('#shape-grid [data-draw-shape]')).to_have_count(24)
    page.click('[data-draw-shape=bubble]')
    change(page, '#draw-color', '#ac32d3')
    change(page, '#draw-weight', '3')
    stroke(page, [(350, 360), (190, 240)])
    expect(art).to_have_count(1)
    expect(paths).to_have_attribute('fill', '#ac32d3')
    box = art.bounding_box()
    assert abs(box['width'] - 160) < 1 and abs(box['height'] - 120) < 1, box
    expect(page.locator('#drawing-variant')).to_have_value('bubble')
    page.select_option('#drawing-variant', 'hexagon')
    change(page, '#drawing-outline', '#1d2245', 'change')
    change(page, '#drawing-weight', '7', 'change')
    expect(paths).to_have_attribute('stroke', '#1d2245')
    expect(paths).to_have_attribute('stroke-width', '7')
    page.click('#undo')
    assert paths.get_attribute('stroke-width') != '7'
    page.click('#redo')
    expect(paths).to_have_attribute('stroke-width', '7')
    print('PASS Shape placement, outline, swap, undo and redo')

    page.click('#draw-tool')
    change(page, '#draw-color', '#229944')
    stroke(page, [(150, 240), (175, 350), (260, 250), (315, 340)])
    expect(art).to_have_count(2)
    expect(paths.last).to_have_attribute('stroke', '#229944')
    assert 'Q' in paths.last.get_attribute('d')
    expect(page.locator('#viewport .transform-controls')).to_be_hidden()
    page.click('#draw-marker')
    page.keyboard.down('Shift')
    stroke(page, [(405, 380), (470, 450), (540, 380)])
    page.keyboard.up('Shift')
    expect(paths.last).to_have_attribute('opacity', '.46')
    assert 'Q' not in paths.last.get_attribute('d')
    stroke(page, [(255, 290), (400, 355)], cancel=True)
    expect(art).to_have_count(3)
    expect(page.locator('#drawing-controls')).to_be_hidden()
    page.keyboard.press('Control+z')
    expect(art).to_have_count(2)
    page.keyboard.press('Control+Shift+z')
    expect(art).to_have_count(3)
    page.keyboard.press('s')
    page.click('[data-draw-shape=star]')
    page.keyboard.press('Enter')
    expect(art).to_have_count(4)
    print('PASS Freehand, Shift line, cancel, keyboard insertion and undo per stroke')

    originals = paths.evaluate_all('(paths) => paths.map(p => p.getAttribute("d"))')
    for fmt in ['deck', 'html']:
        page.click('#file-toggle')
        with page.expect_download(timeout=12000) as event:
            page.click('#export-' + fmt)
        path = Path(temp) / event.value.suggested_filename
        event.value.save_as(path)
        if fmt == 'deck':
            doc = json.loads(path.read_text())
            items = next(f['items'] for f in doc['frames'] if f.get('free'))
            assert [i['variant'] for i in items] == ['hexagon', 'pen', 'marker', 'star']
            assert len(items[1]['ink'].split()) > 3 and len(items[2]['ink'].split()) == 2
        else:
            reader = context.new_page()
            reader.goto(path.as_uri())
            artwork = reader.locator('.free-layer .item-drawing svg path')
            expect(artwork).to_have_count(4)
            assert artwork.evaluate_all('(paths) => paths.map(p => p.getAttribute("d"))') == originals
            reader.close()
    context.set_offline(False)
    page.reload()
    expect(art).to_have_count(4)
    assert paths.evaluate_all('(paths) => paths.map(p => p.getAttribute("d"))') == originals
    print('PASS Editable JSON and matching paths on reload and in offline presentation')


def mobile(context, errors):
    page = open_blank(context, errors)
    page.tap('#draw-tool')
    session = context.new_cdp_session(page)
    box = page.locator('#viewport').bounding_box()
    for i, kind in enumerate(['touchStart', 'touchMove', 'touchMove', 'touchEnd']):
        point = {'x': box['x'] + 100 + 50 * i, 'y': box['y'] + 160 + (i % 2) * 55}
        session.send('Input.dispatchTouchEvent', {
            'type': kind, 'touchPoints': [] if kind == 'touchEnd' else [point]})
    page.tap('#drawing-done')
    page.tap('#shapes-tool')
    page.tap('[data-draw-shape=heart]')
    page.tap('#viewport', position={'x': 200, 'y': 255})
    expect(page.locator('#viewport .item-drawing')).to_have_count(2)
    print('PASS Touch drawing and tap-to-place on mobile')


with sync_playwright() as pw, tempfile.TemporaryDirectory() as temp:
    browser = pw.chromium.launch()
    errors = []
    desktop(browser.new_context(viewport={'width': 1440, 'height': 900}, service_workers='block'), errors, temp)
    mobile(browser.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, service_workers='block'), errors)
    assert not errors, errors
    browser.close()
