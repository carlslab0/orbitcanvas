"""Story targets survive keyboard and touch edits, history, and temporary frame visits."""
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory

from playwright.sync_api import expect, sync_playwright


def fixture():
    return {
        'version': 8, 'title': 'Story test',
        'frames': [
            {'id': 'a', 'title': 'One', 'x': 0, 'y': 0, 'w': 520, 'h': 340, 'items': [
                {'id': 'pin', 'type': 'shape', 'x': 459, 'y': 160, 'w': 60, 'h': 45},
                {'id': 'dot', 'type': 'circle', 'x': 350, 'y': 170, 'w': 50, 'h': 50},
            ]},
            {'id': 'b', 'title': 'Two', 'x': 650, 'y': 0, 'w': 520, 'h': 340, 'items': []},
        ],
        'story': [
            {'id': 'first', 'type': 'stop', 'automatic': True, 'target': {'type': 'frame', 'frameId': 'a'}},
            {'id': 'chapter', 'type': 'section', 'title': 'Chapter', 'children': [
                {'id': 'second', 'type': 'stop', 'target': {'type': 'frame', 'frameId': 'b'}},
                {'id': 'repeat', 'type': 'stop', 'target': {'type': 'frame', 'frameId': 'a'}},
                {'id': 'detail', 'type': 'stop', 'title': 'Pin',
                 'target': {'type': 'object', 'frameId': 'a', 'itemId': 'pin'}},
            ]},
        ],
    }


def open_deck(page, deck, title):
    deck['title'] = title
    page.set_input_files('#import-file', {
        'name': 'story.orbit.json', 'mimeType': 'application/json',
        'buffer': json.dumps(deck).encode(),
    })
    expect(page.locator('#deck-name')).to_have_value(title)
    expect(page.locator('#world .frame:not(.free-layer)')).to_have_count(2)


def story_history(page):
    open_deck(page, fixture(), 'History')
    frames = page.locator('#world .frame:not(.free-layer)')
    for stop in ['first', 'repeat']:
        row = page.locator(f'#story-list [data-id={stop}] .story-select')
        row.click()
        expect(row).to_be_focused()
        page.keyboard.press('Delete')
        expect(row).to_have_count(0)
        expect(frames).to_have_count(2)
        expect(page.locator('#story-list')).not_to_contain_text('Repair target')
        page.keyboard.press('Control+z')
        expect(row).to_have_count(1)

    # Moving a repeat between sections must preserve the frame and the old order on undo.
    page.click('#story-list [data-id=repeat] .story-select')
    page.select_option('#story-parent', '')
    rows = page.locator('#story-list .story-row')
    def order():
        return rows.evaluate_all('rows => rows.map(row => row.dataset.id)')

    assert order() == ['first', 'chapter', 'second', 'detail', 'repeat']
    page.keyboard.press('Control+z')
    assert order() == ['first', 'chapter', 'second', 'repeat', 'detail']
    page.click('#story-list [data-id=detail] .story-select')
    page.fill('#stop-title', 'New title')
    page.press('#stop-title', 'Tab')
    page.click('#retarget-stop')
    page.select_option('#stop-type', 'region')
    page.click('#confirm-stop')
    page.click('#use-current-region')
    expect(page.locator('#save-region')).to_be_enabled()
    page.keyboard.press('Control+z')
    expect(page.locator('#save-region')).to_be_hidden()
    expect(page.locator('#stop-title')).to_have_value('Pin')
    print('PASS Delete visits independently, undo nested reordering and cancel stale region edits')


def movement(page):
    open_deck(page, fixture(), 'Movement')
    pin = page.locator('#world .frame-item[data-item-id=pin]')
    pin.click()
    for _ in range(7):
        page.keyboard.press('Shift+ArrowRight')
    expect(page.locator('#world .free-layer [data-item-id=pin].frame-item')).to_have_count(1)
    expect(page.locator('#story-list [data-id=detail]')).not_to_contain_text('Repair target')
    for _ in range(7):
        page.keyboard.press('Control+z')
    expect(pin).to_have_css('left', '459px')
    expect(page.locator('#world .free-layer')).to_have_count(0)

    # Drag both objects between frames by touch and inspect the saved target.
    pin.click()
    page.keyboard.press('Control+a')
    page.keyboard.press('Control+g')
    group = page.locator('#world .frame[data-frame-id=b] [data-group-id]')
    start = pin.bounding_box()
    x, y = start['x'] + start['width'] / 2, start['y'] + start['height'] / 2
    dx = 320 * start['width'] / 60
    touch = page.context.new_cdp_session(page)
    for phase, offset in [('touchStart', 0), ('touchMove', dx / 2), ('touchMove', dx), ('touchEnd', None)]:
        points = [{'x': x + offset, 'y': y}] if offset is not None else []
        touch.send('Input.dispatchTouchEvent', {'type': phase, 'touchPoints': points})
    touch.detach()
    expect(group).to_have_count(2)
    page.keyboard.press('Control+z')
    expect(group).to_have_count(0)
    page.keyboard.press('Control+Shift+z')
    expect(group).to_have_count(2)
    page.click('#file-toggle')
    with page.expect_download() as save:
        page.click('#export-deck')
    saved = json.loads(save.value.path().read_bytes())
    assert saved['story'][1]['children'][2]['target'] == {'type': 'object', 'frameId': 'b', 'itemId': 'pin'}
    print('PASS Nudge past the frame edge and move a group by touch without losing its close-up')


def visit(page):
    progress = page.locator('#presentation-progress')
    world = page.locator('.presentation .world')
    expect(progress).to_have_text('1 / 2')
    page.keyboard.press('ArrowRight')
    expect(world.locator('.effect-hidden')).to_have_count(1)
    wide = world.evaluate('el => el.style.transform')
    world.locator('.frame[data-frame-id=a]').click()
    expect(world.locator('.frame.is-current')).to_have_count(1)
    assert world.evaluate('el => el.style.transform') != wide
    page.keyboard.press('ArrowRight')
    expect(progress).to_have_text('1 / 2')
    expect(world.locator('.frame.is-current')).to_have_count(2)
    assert world.evaluate('el => el.style.transform') == wide
    expect(world.locator('.effect-hidden')).to_have_count(1)
    expect(world.locator('.effect-hidden')).to_have_attribute('data-item-id', 'dot')
    page.keyboard.press('ArrowRight')
    expect(world.locator('.effect-hidden')).to_have_count(0)
    page.keyboard.press('ArrowRight')
    expect(progress).to_have_text('2 / 2')


def temporary_view(page, temp):
    deck = fixture()
    deck['story'] = [
        {'id': 'overview', 'type': 'stop', 'target': {'type': 'wide', 'frameIds': ['a', 'b']},
         'effects': [{'id': 'show-pin', 'itemId': 'pin', 'kind': 'appear'},
                     {'id': 'show-dot', 'itemId': 'dot', 'kind': 'appear'}]},
        deck['story'][1]['children'][0],
    ]
    open_deck(page, deck, 'Wide view')
    expect(page.locator('#story-list .story-row')).to_have_count(2)
    page.click('#present')
    visit(page)
    page.click('#exit-presentation')
    page.click('#file-toggle')
    with page.expect_download() as save:
        page.click('#export-html')
    path = Path(temp, 'player.html')
    save.value.save_as(path)
    reader = page.context.new_page()
    reader.goto(path.as_uri())
    visit(reader)
    print('PASS Return from a temporary frame to the same partial reveal in Present and offline HTML')


if __name__ == '__main__':
    url = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:3000/'
    with sync_playwright() as pw, TemporaryDirectory() as temp:
        browser = pw.chromium.launch()
        context = browser.new_context(viewport={'width': 1450, 'height': 900}, has_touch=True, reduced_motion='reduce')
        context.set_default_timeout(6000)
        errors = []
        context.on('weberror', lambda event: errors.append(str(event.error)[:200]))
        page = context.new_page()
        page.goto(url)
        expect(page.locator('#offline-state')).to_contain_text('Offline editor' if url.startswith('file:') else 'Ready offline', timeout=15000)
        context.set_offline(True)
        story_history(page)
        movement(page)
        temporary_view(page, temp)
        assert not errors, errors
        browser.close()
