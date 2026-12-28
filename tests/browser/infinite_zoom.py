"""Infinite Zoom in the static site or a separately served portable editor."""
import argparse
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import expect, sync_playwright
import json


def editor(browser, url, errors):
    page = browser.new_page(locale='de-DE', viewport={'width':1366,'height':845}, reduced_motion='reduce')
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(url)
    expect(page.locator('#file-toggle')).to_be_enabled()
    return page


def download(page, selector, target):
    page.locator('#file-toggle').click()
    with page.expect_download() as save:
        page.locator(selector).click()
    save.value.save_as(target)


def pick(page, term, key):
    page.locator('#iz-search').fill(term)
    card = page.locator('.iz-motif').first
    expect(card).to_have_attribute('data-art-key', key)
    card.click()


def resize_motif(page):
    bee = page.locator('#world .item-image.selected')
    page.click('#zoom-level')
    bee.hover()
    page.mouse.wheel(0, 375)
    expect(page.locator('#zoom-level')).not_to_have_text('100%')
    start = bee.bounding_box()
    slide = page.locator('#world .frame.selected')
    fixed = slide.bounding_box()
    grip = page.locator('#world .item-resize').bounding_box()
    x, y = grip['x'] + grip['width']/2, grip['y'] + grip['height']/2
    page.mouse.move(x, y)
    page.mouse.down()
    # Reverse direction without releasing the handle, as in a real resize.
    for dx, dy in [(90, 30), (210, 100), (-45, -90), (-158, -125), (60, 42)]:
        page.mouse.move(x + dx, y + dy, steps=8)
        box = bee.bounding_box()
        assert slide.bounding_box() == fixed
        assert abs(box['x'] - start['x']) < 1 and abs(box['y'] - start['y']) < 1
        assert abs(box['width'] - start['width'] - dx) < 1
        assert abs(box['height'] - start['height'] - dy) < 1
    page.mouse.up()
    assert bee.bounding_box() == box
    page.click('#undo')
    assert bee.bounding_box() == start


def check_drop(page, target, dx, dy, *, handle=None, wheel=False):
    """The preview is the drop, even if mouse capture ends before pointerup."""
    viewport = page.locator('#viewport')
    world = page.locator('#world')
    camera = world.evaluate('n => n.style.transform')
    start = target.bounding_box()
    grip = (handle or target).bounding_box()
    x, y = round(grip['x'] + grip['width']/2), round(grip['y'] + grip['height']/2)
    for ending in ['release', 'capture', 'cancel', 'last move', 'escape']:
        viewport.evaluate("""v => v.addEventListener('gotpointercapture',
            e => v.dataset.pointer = e.pointerId, {once:true})""")
        page.mouse.move(x, y)
        page.mouse.down()
        page.mouse.move(x + dx, y + dy, steps=8)
        preview = target.bounding_box()
        delta = (0, 0, dx, dy) if handle else (dx, dy, 0, 0)
        for key, amount in zip(('x','y','width','height'), delta):
            assert abs(preview[key] - start[key] - amount) <= (5 if amount else 1), (start, preview)
        if ending == 'capture':
            # Generate a real lostpointercapture before the browser delivers pointerup.
            viewport.evaluate('v => v.releasePointerCapture(+v.dataset.pointer)')
        elif ending == 'cancel':
            viewport.evaluate("""v => v.dispatchEvent(new PointerEvent('pointercancel',
                {pointerId:+v.dataset.pointer, pointerType:'mouse', bubbles:true}))""")
        elif ending == 'last move':
            # The last move was stale, but the mouse is released at the preview.
            viewport.evaluate("""(v, [x,y]) => v.dispatchEvent(new PointerEvent('pointermove',
                {pointerId:+v.dataset.pointer, pointerType:'mouse', clientX:x, clientY:y, buttons:1}))""", [x,y])
        elif ending == 'escape':
            page.keyboard.press('Escape')
        elif wheel:
            page.mouse.wheel(0, 120)
            page.mouse.move(x + dx, y + dy)
        page.mouse.up()
        assert world.evaluate('n => n.style.transform') == camera
        expect(page.locator('#world .snap-guide')).to_have_count(0)
        if ending != 'escape':
            assert target.bounding_box() == preview, (ending, start, preview, target.bounding_box())
            page.click('#undo')
        assert target.bounding_box() == start


def drop_motif(page):
    page.click('#illustrations')
    pick(page, 'Biene', '05-a05-10')
    expect(page.locator('#snap-tool')).to_have_attribute('aria-pressed', 'true')
    bee = page.locator('#world .item-image')
    frame = page.locator('#world .frame').first
    expect(bee).to_have_count(1)
    for key, value in [('w',140), ('h',96), ('x',105), ('y',80)]:
        page.fill('#field-' + key, str(value))
        page.press('#field-' + key, 'Tab')

    def zoom(delta, expected):
        page.click('#zoom-level')
        box = frame.bounding_box()
        page.mouse.move(box['x'] + box['width']/2, box['y'] + box['height']/2)
        page.mouse.wheel(0, delta)
        expect(page.locator('#zoom-level')).to_have_text(expected)

    zoom(900, '26%')
    check_drop(page, frame, 78, -52, wheel=True)
    zoom(-330, '164%')
    bee.click()
    fixed = frame.bounding_box()
    check_drop(page, bee, -115, -80, handle=page.locator('#world .item-resize'))
    assert frame.bounding_box() == fixed
    zoom(365, '58%')
    fixed = frame.bounding_box()
    check_drop(page, bee, 0, 120)
    assert frame.bounding_box() == fixed
    page.click('#redo')
    position = bee.evaluate('n => [n.style.left, n.style.top]')
    page.reload()
    expect(bee).to_have_count(1)
    assert bee.evaluate('n => [n.style.left, n.style.top]') == position
    print('PASS frame move at 26%, image resize at 164%, move at 58%, capture loss, Esc, undo and reload')


def drag_motif(page):
    page.click('#file-toggle')
    page.click('#new-deck')
    expect(page.locator('#blank-guide')).to_be_visible()
    world = page.locator('#world')

    def drag(target, *, edge=False, wheel=False, neighbor=None):
        expect(page.locator('#zoom-level')).to_have_text('100%')
        camera = world.evaluate('el => el.style.transform')
        start = target.bounding_box()
        fixed = neighbor.bounding_box() if neighbor else None
        x = start['x'] + start['width']/2
        y = start['y'] + (-3 if edge else start['height']/2)
        page.mouse.move(x, y)
        page.mouse.down()
        page.mouse.move(x - 60, y + 30, steps=4)
        if wheel:
            page.mouse.wheel(0, 120)
        page.mouse.move(x - 100, y + 55, steps=4)
        assert world.evaluate('el => el.style.transform') == camera
        page.mouse.up()
        assert world.evaluate('el => el.style.transform') == camera
        if neighbor:
            assert neighbor.bounding_box() == fixed
        end = target.bounding_box()
        assert abs(end['x'] - start['x'] + 100) < 1 and abs(end['y'] - start['y'] - 55) < 1
        page.click('#undo')
        assert target.bounding_box() == start

    # The center lies in the gap between the four quadrants.
    page.click('#illustrations')
    page.click('[data-category=diagrams]')
    page.click('[data-art-key=diagram-priorities]')
    drag(world.locator('.transform-controls.collective'))
    page.click('#undo')
    expect(page.locator('#blank-guide')).to_be_visible()
    for term, key in [('Biene', '05-a05-10'), ('Erde', '01-a01-23')]:
        page.click('#illustrations')
        pick(page, term, key)
    images = page.locator('#world .item-image')
    expect(images).to_have_count(2)
    bee, earth = images.all()
    drag(earth, edge=True, neighbor=bee)
    drag(earth, wheel=True, neighbor=bee)
    earth.hover()
    page.mouse.wheel(0, 120)
    expect(page.locator('#zoom-level')).not_to_have_text('100%')


def exercise(browser, url, directory):
    errors = []
    drops = editor(browser, url, errors)
    drop_motif(drops)
    drops.context.close()
    page = editor(browser, url, errors)
    page.click('#templates')
    expect(page.locator('.tpl-use')).to_have_count(10)
    page.click('#template-infinitezoom')
    expect(page.locator('.tpl-use')).to_have_count(9)
    page.click('#template-close')
    page.click('#illustrations')
    expect(page.locator('#art-library [role=status]')).to_have_text('179 Motive')
    page.fill('#iz-search', 'Biene')
    page.locator('.iz-fav').first.click()
    page.click('[data-category=favorites]')
    expect(page.locator('.iz-motif')).to_have_count(1)
    page.click('[data-category=diagrams]')
    expect(page.locator('.iz-motif')).to_have_count(16)
    page.click('[data-art-key=diagram-process]')
    page.click('#edit-diagram')
    page.locator('#diagram-labels textarea').first.fill('Start')
    page.click('#diagram-apply')
    expect(page.locator('#world .item-text').filter(has_text='Start')).to_have_count(1)
    page.click('#undo')
    expect(page.locator('#world .item-text').filter(has_text='Start')).to_have_count(0)
    page.click('#illustrations')
    page.click('[data-category=favorites]')
    page.click('.iz-motif')
    expect(page.locator('#edit-illustration')).to_be_visible()
    resize_motif(page)
    page.click('#zoom-from-image')
    expect(page.locator('#zb-title')).to_have_value('Biene')
    page.click('#zb-close')

    drag_motif(page)
    page.click('#infinite-zoom')
    page.locator('.tpl-use').first.click()
    expect(page.locator('#story-count')).to_have_text('8')
    page.click('#story-scenes')
    page.locator('#zs-texts textarea').first.fill('Verwerfen')
    page.click('#zs-cancel')
    page.click('#edit-scenes')
    expect(page.locator('#zs-texts textarea').first).not_to_have_value('Verwerfen')
    page.locator('#zs-texts textarea').first.fill('Unsere Erde')
    page.fill('#zs-notes','private-note-17')
    page.click('#zs-next')
    page.click('#zs-extend')
    pick(page, 'Erde', '01-a01-23')
    expect(page.locator('#zs-index option')).to_have_count(9)
    page.click('#zs-change')
    pick(page, 'Biene', '05-a05-10')
    expect(page.locator('#zs-name')).to_have_text('Biene')
    image = page.locator('#zs-art [aria-pressed=true]')
    item_id = image.get_attribute('data-id')
    original = image.locator('img').get_attribute('src')
    page.click('#zs-edit')
    page.click('[data-art-style=lagoon]')
    page.click('#art-apply')
    expect(page.locator('#art-editor')).to_have_count(0)
    edited = image.locator('img').get_attribute('src')
    assert edited != original
    box = page.locator('#zoom-scenes .tpl-screen').bounding_box()
    x,y = box['x'] + .72 * box['width'], box['y'] + .4 * box['height']
    page.mouse.move(x, y)
    page.mouse.down()
    page.mouse.move(x - 15, y + 20, steps=3)
    page.mouse.up()
    dx = int(page.input_value('#zs-dx'))
    assert dx < 0
    page.fill('#zs-title','Die Biene')
    page.locator('#zs-texts textarea').first.fill('Die Biene')
    page.click('#zs-apply')
    expect(page.locator('#story-count')).to_have_text('9')
    page.click('#undo')
    expect(page.locator('#story-count')).to_have_text('8')
    page.click('#redo')
    expect(page.locator('#story-count')).to_have_text('9')
    path = directory / 'probe.orbit'
    download(page, '#export-deck', path)
    deck = json.loads(path.read_text(encoding='utf-8'))
    assert len(deck['story']) == 9
    assert next(i for i in deck['frames'][0]['items'] if i['id'] == item_id)['src'] == edited
    assert next(p for p in deck['story'][2]['poses'] if p['itemId'] == item_id)['dx'] == dx
    page.context.close()

    page = editor(browser, url, errors)
    page.set_input_files('#import-file', path)
    expect(page.locator('#story-count')).to_have_text('9')
    page.click('#story-scenes')
    expect(page.locator('#zs-texts textarea').first).to_have_value('Unsere Erde')
    expect(page.locator('#zs-notes')).to_have_value('private-note-17')
    page.select_option('#zs-index', '2')
    expect(page.locator('#zs-title')).to_have_value('Die Biene')
    expect(page.locator('#zs-dx')).to_have_value(str(dx))
    assert page.locator('#zs-art [aria-pressed=true] img').get_attribute('src') == edited
    page.click('#zs-cancel')
    page.click('#present')
    for n in range(1,10):
        if n > 1:
            page.keyboard.press('ArrowRight')
        expect(page.locator('#presentation-progress')).to_have_text(f'{n} / 9')
    page.keyboard.press('Escape')
    html = directory / 'talk.html'
    download(page, '#export-html', html)
    source = html.read_text(encoding='utf-8')
    assert 'private-note-17' not in source
    audience = browser.new_page(reduced_motion='reduce')
    audience.on('pageerror', lambda error: errors.append(str(error)))
    audience.set_content(source)
    for n in range(1,10):
        if n > 1:
            audience.keyboard.press('ArrowRight')
        expect(audience.locator('#presentation-progress')).to_have_text(f'{n} / 9')
    audience.close()

    page.click('#infinite-zoom')
    page.click('#template-start-zoom')
    page.click('#zb-own')
    pick(page,'Biene','05-a05-10')
    page.click('#zb-add')
    pick(page,'Erde','01-a01-23')
    page.fill('#zb-project','Bienen auf der Erde')
    page.select_option('#zb-duration','3000')
    page.click('#zb-create')
    expect(page.locator('#story-count')).to_have_text('2')
    page.reload()
    expect(page.locator('#deck-name')).to_have_value('Bienen auf der Erde')
    expect(page.locator('#story-count')).to_have_text('2')
    page.click('#story-scenes')
    page.click('#zs-next')
    expect(page.locator('#zs-duration')).to_have_value('3000')
    page.context.close()
    assert not errors, errors
    print('PASS templates, favorites, diagram, builder, motion, SVG, reimport, 9-stop playback and audience export')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url', nargs='?', default='http://127.0.0.1:3000/')
    parser.add_argument('--chromium')
    args = parser.parse_args()
    with TemporaryDirectory() as work, sync_playwright() as pw, pw.chromium.launch(executable_path=args.chromium) as browser:
        exercise(browser, args.url, Path(work))
