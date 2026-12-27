"""Exercise a canvas-first deck after taking Chromium fully offline."""
from pathlib import Path
import json
import sys
import tempfile
from playwright.sync_api import sync_playwright, expect
from smoke import drag_center

url = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:3000/'
with sync_playwright() as pw, tempfile.TemporaryDirectory() as temp:
    browser = pw.chromium.launch()
    context = browser.new_context(viewport={'width': 1440, 'height': 900})
    page = context.new_page()
    page.set_default_timeout(5500)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    if url.startswith('file:'):
        context.set_offline(True)
    page.goto(url)
    expect(page.locator('#offline-state')).to_contain_text('Offline editor' if url.startswith('file:') else 'Ready offline', timeout=15000)
    context.set_offline(True)
    page.reload()
    page.click('#file-toggle')
    page.click('#new-deck')
    page.click('#start-canvas')
    expect(page.locator('#view-map')).to_have_attribute('aria-pressed', 'true')
    expect(page.locator('#story-list .story-row')).to_have_count(0)
    expect(page.locator('#blank-guide')).to_be_visible()
    canvas = page.locator('#viewport')
    canvas.dblclick(position={'x': 170, 'y': 240})
    page.fill('#inline-text', 'Plan a trip')
    page.press('#inline-text', 'Enter')
    text = canvas.locator('.free-layer .item-text')
    expect(text).to_have_text('Plan a trip')
    expect(canvas.locator('.frame:not(.free-layer)')).to_have_count(0)
    canvas.click(position={'x': 570, 'y': 375})
    page.click('#add-shape')
    shape = canvas.locator('.free-layer .item-shape')
    expect(shape).to_have_count(1)
    drag_center(page, shape, -36, 20)
    page.keyboard.press('Control+d')
    expect(shape).to_have_count(2)
    page.click('#undo')
    expect(shape).to_have_count(1)
    print('PASS Start blank offline, type in place, position a shape, duplicate and undo')
    text.click()
    page.click('[data-arrange=zoom]')
    text.click()
    page.click('[data-arrange=wrap]')
    expect(canvas.locator('.frame:not(.free-layer) .item-text')).to_have_text('Plan a trip')
    drag_center(page, canvas.locator('.item-text'), 155, 70)
    expect(text).to_have_text('Plan a trip')
    expect(page.locator('#story-list .story-row')).to_have_count(3)
    page.click('#draw-view')
    box = canvas.bounding_box()
    page.mouse.move(box['x'] + 100, box['y'] + 150)
    page.mouse.down()
    page.mouse.move(box['x'] + 680, box['y'] + 530, steps=6)
    page.mouse.up()
    page.click('#save-region')
    expect(page.locator('#story-list .story-row')).to_have_count(4)
    page.reload()
    expect(text).to_have_text('Plan a trip')
    expect(page.locator('#view-map')).to_have_attribute('aria-pressed', 'true')
    page.click('#present')
    page.click('#next-frame')
    expect(page.locator('#presentation-progress')).to_have_text('2 / 4')
    expect(page.locator('#presentation-world .free-layer.is-current .item-text')).to_have_text('Plan a trip')
    page.click('#exit-presentation')
    print('PASS Wrap and detach a selection, keep its object stop, draw a view and replay after offline reload')
    for fmt in ['deck', 'html', 'pdf', 'pptx']:
        page.click('#file-toggle')
        with page.expect_download(timeout=12000) as event:
            page.click('#export-' + fmt)
        path = Path(temp) / event.value.suggested_filename
        event.value.save_as(path)
        assert path.stat().st_size > 500
        if fmt == 'deck':
            doc = json.loads(path.read_text())
            layer = next(f for f in doc['frames'] if f.get('free'))
            assert next(stop['target']['frameId'] for stop in doc['story'] if stop['target']['type'] == 'object') == layer['id']
        if fmt == 'html':
            reader = context.new_page()
            reader.goto(path.as_uri())
            expect(reader.locator('.free-layer .item-text')).to_have_text('Plan a trip')
            reader.close()
    print('PASS Download editable JSON, offline HTML, PDF and PowerPoint with network disabled')
    assert not errors, errors
    browser.close()
