"""Exercise frame selection by pointer and touch against the hosted or file URL."""
import json
import sys

from playwright.sync_api import expect, sync_playwright
from smoke import drag_center


FRAMES = '#viewport .frame:not(.free-layer)'


def fixture():
    frames = [dict(id=key, title=key.upper(), x=x, y=y, w=w, h=180, items=[])
              for key, x, y, w in [('a', 0, 0, 300), ('b', 430, 80, 240),
                                    ('c', 1200, 40, 300), ('d', 700, 450, 340)]]
    frames[0]['items'].append(dict(type='text', id='go', x=16, y=12, w=95, h=24,
                                   text='Next', jumpId='visit-b'))
    story = [dict(type='stop', id='visit-' + key, automatic=True,
                  target=dict(type='frame', frameId=key)) for key in 'abcd']
    story[0].update(notes='Private cue', effects=[dict(id='effect', itemId='go', kind='fade-in')])
    return dict(version=8, title='Four frames', frames=frames, story=story, connections=[
        {'id': 'link', 'from': 'a', 'to': 'b', 'label': 'Then'},
        {'id': 'outside', 'from': 'c', 'to': 'd', 'label': 'Later'},
    ])


def download(page):
    page.click('#file-toggle')
    with page.expect_download() as save:
        page.click('#export-deck')
    return json.loads(save.value.path().read_bytes())


def positions(page):
    return page.locator(FRAMES).evaluate_all(
        'frames => frames.map(f => [parseFloat(f.style.left), parseFloat(f.style.top)])')


def drag_touch(page, frame):
    # A single instantaneous touchMove produces a fling in Chromium. Give
    # the gesture a realistic velocity so a subsequent Undo tap is dispatched.
    box = frame.bounding_box()
    x, y = box['x'] + box['width'] / 2, box['y'] + box['height'] / 2
    touch = page.context.new_cdp_session(page)
    for i in range(9):
        touch.send('Input.dispatchTouchEvent', {
            'type': 'touchMove' if i else 'touchStart',
            'touchPoints': [{'x': x + 3 * i, 'y': y + 2 * i}],
        })
        page.wait_for_timeout(30)
    touch.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
    touch.detach()


def move_and_undo(page, touch=False):
    before = positions(page)
    frame = page.locator(FRAMES).nth(1)
    if touch:
        drag_touch(page, frame)
    else:
        drag_center(page, frame, 24, 16)
    shifts = [(x - ox, y - oy) for (x, y), (ox, oy) in zip(positions(page), before, strict=True)]
    assert shifts[0] == shifts[1] == shifts[2] and all(shifts[0]), shifts
    assert shifts[3] == (0, 0), shifts
    if touch:
        page.locator('#undo').tap()
    else:
        page.keyboard.press('Control+z')
    expect(page.locator('#redo')).to_be_enabled()
    assert positions(page) == before, (positions(page), before)
    expect(page.locator(FRAMES + '.selected')).to_have_count(3)


def desktop(page):
    frames = page.locator(FRAMES)
    selected = page.locator(FRAMES + '.selected')

    def pick_three():
        frames.first.click()
        for i in [1, 2]:
            frames.nth(i).click(modifiers=['Shift'])
        expect(selected).to_have_count(3)
        expect(page.locator('#inspector-content h3').first).to_have_text('3 frames selected')

    pick_three()
    move_and_undo(page)
    before = positions(page)
    page.click('[data-frame-arrange="top"]')
    top = positions(page)
    assert all(y == 0 for x, y in top[:3]) and top[3] == before[3], top
    page.click('[data-frame-arrange="across"]')
    assert positions(page) == [[0, 0], [630, 0], [1200, 0], before[3]]
    page.click('#undo')
    assert positions(page) == top
    page.click('#undo')
    assert positions(page) == before
    print('PASS Shift-click, drag, align, distribute and undo')

    page.click('#frame-wide')
    original = download(page)
    overview = next(s for s in original['story'] if s['target']['type'] == 'wide')
    assert overview['target']['frameIds'] == list('abc')
    pick_three()
    page.click('#frame-copy-set')
    expect(frames).to_have_count(7)
    expect(selected).to_have_count(3)
    duplicated = download(page)
    copies = duplicated['frames'][4:]
    ids = [frame['id'] for frame in copies]
    visits = duplicated['story'][5:]
    assert [s['target']['type'] for s in visits] == ['frame', 'frame', 'frame', 'wide']
    assert [s['target']['frameId'] for s in visits[:3]] == visits[-1]['target']['frameIds'] == ids
    assert visits[0]['notes'] == 'Private cue'
    assert visits[0]['effects'][0]['itemId'] == copies[0]['items'][0]['id']
    assert copies[0]['items'][0]['jumpId'] == visits[1]['id']
    assert len(duplicated['connections']) == 3
    connector = duplicated['connections'][-1]
    assert [connector['from'], connector['to']] == ids[:2]
    page.keyboard.press('Delete')
    expect(frames).to_have_count(4)
    assert download(page) == original
    page.keyboard.press('Control+z')
    assert download(page) == duplicated
    page.keyboard.press('Control+z')
    assert download(page) == original
    print('PASS Zoom-out, duplicate with story, Delete, undo and editable exports')

    page.keyboard.press('0')
    page.click('#multi-tool')
    a, b = frames.nth(0).bounding_box(), frames.nth(1).bounding_box()
    page.mouse.move(a['x'] - 9, a['y'] - 9)
    page.mouse.down()
    page.mouse.move(b['x'] + b['width'] + 9, b['y'] + b['height'] + 9, steps=8)
    page.mouse.up()
    expect(selected).to_have_count(2)
    assert selected.evaluate_all('els => els.map(el => el.dataset.frameId)') == ['a', 'b']
    print('PASS Draw a marquee around two frames')


def phone(page):
    frames = page.locator(FRAMES)
    selected = page.locator(FRAMES + '.selected')
    frames.first.tap()
    page.locator('#multi-tool').tap()
    for i, count in [(1, 2), (2, 3), (1, 2), (1, 3)]:
        frames.nth(i).tap()
        expect(selected).to_have_count(count)
    move_and_undo(page, touch=True)
    page.locator('#toggle-inspector').tap()
    page.locator('#frame-wide').tap()
    expect(page.locator('#story-count')).to_have_text('5')
    print('PASS Phone Multi, tap to add/remove, drag a set, undo and create a zoom-out')


def run(url):
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        for mobile in [False, True]:
            viewport = {'width': 390, 'height': 844} if mobile else {'width': 1440, 'height': 900}
            with browser.new_context(viewport=viewport, is_mobile=mobile, has_touch=mobile,
                                     reduced_motion='reduce') as context:
                errors = []
                page = context.new_page()
                page.on('pageerror', lambda error: errors.append(str(error)[:250]))
                page.set_default_timeout(5500)
                local = url.startswith('file:')
                context.set_offline(local)
                page.goto(url)
                expect(page.locator('#offline-state')).to_contain_text(
                    'Offline editor' if local else 'Ready offline', timeout=15000)
                context.set_offline(True)
                page.reload()
                page.set_input_files('#import-file', dict(name='frames.orbit.json', mimeType='application/json',
                                                          buffer=json.dumps(fixture()).encode()))
                expect(page.locator('#toast')).to_have_text('Presentation imported')
                expect(page.locator('#view-slides')).to_have_attribute('aria-pressed', 'true')
                (page.tap if mobile else page.click)('#view-map')
                (phone if mobile else desktop)(page)
                assert not errors, errors
        browser.close()


if __name__ == '__main__':
    run(sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:3000/')
