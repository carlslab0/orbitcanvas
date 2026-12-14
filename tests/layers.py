"""Layers in the installed web app and the disconnected standalone editor."""
import json
from pathlib import Path
import sys
import tempfile

from playwright.sync_api import expect, sync_playwright


URL = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:3000/'
PRIVATE = 'Private pass <b>primary</b>'
FRONT = '#layers-list .layer-unit'
WORLD = '#viewport .frame[data-frame-id="main"] .frame-item'
DECK = {
    'version': 8, 'title': 'Overlap test',
    'frames': [
        {'id': 'main', 'title': 'Launch day', 'items': [
            {'id': 'copy', 'type': 'text', 'x': 40, 'y': 80, 'w': 210, 'h': 55, 'text': 'Under the cover'},
            {'id': 'cover', 'type': 'shape', 'x': 30, 'y': 60, 'w': 245, 'h': 100, 'color': '#385cbd'},
            {'id': 'badge', 'type': 'circle', 'x': 300, 'y': 80, 'groupId': 'group-stamp'},
            {'id': 'tag', 'type': 'text', 'x': 306, 'y': 100, 'text': 'Go', 'groupId': 'group-stamp'},
        ]},
        {'id': 'extra', 'title': 'After party', 'x': 720, 'items': []},
    ],
    'story': [{'id': 'visit-' + id_, 'type': 'stop', 'target': {'type': 'frame', 'frameId': id_}}
              for id_ in ('main', 'extra')],
}


def editor(browser, errors, mobile=False):
    context = browser.new_context(viewport={'width': 360, 'height': 740} if mobile else
                                  {'width': 1440, 'height': 900}, has_touch=mobile, is_mobile=mobile)
    if URL.startswith('file:'):
        context.set_offline(True)
    page = context.new_page()
    page.set_default_timeout(6000)
    page.on('pageerror', lambda error: errors.append(str(error)[:200]))
    page.goto(URL)
    expect(page.locator('#offline-state')).to_contain_text(
        'Offline editor' if URL.startswith('file:') else 'Ready offline', timeout=15000)
    context.set_offline(True)
    page.reload()
    page.set_input_files('#import-file', {
        'name': 'launch.orbit.json', 'mimeType': 'application/json', 'buffer': json.dumps(DECK).encode(),
    })
    expect(page.locator(WORLD)).to_have_count(4)
    return page


def row(page, id_, child=False):
    return page.locator('#layers-list .layer-' + ('child' if child else 'unit') + f'[data-item-id="{id_}"]')


def order(page):
    return page.locator(WORLD).evaluate_all('parts => parts.map(p => p.dataset.itemId)')


def overlap(page):
    expect(page.locator('#story-list .story-row')).to_have_count(2)
    page.click('#layers-tab')
    expect(page.locator('#story-list')).not_to_be_visible()
    expect(page.locator(FRONT + ' .layer-pick')).to_have_text(['Group · 2', 'Rectangle', 'Under the cover'])
    text = row(page, 'copy')
    text.locator('.layer-pick').click()
    expect(page.locator(WORLD + '.selected')).to_have_attribute('data-item-id', 'copy')
    expect(page.locator('#item-text')).to_have_value('Under the cover')
    page.keyboard.press('ArrowUp')
    cover = row(page, 'cover').locator('.layer-pick')
    expect(cover).to_be_focused()
    page.keyboard.press('Delete')
    assert order(page) == ['copy', 'cover', 'badge', 'tag']
    page.keyboard.press('Enter')
    expect(page.locator(WORLD + '.selected')).to_have_attribute('data-item-id', 'cover')
    cover.press('Delete')
    assert order(page) == ['copy', 'badge', 'tag']
    page.keyboard.press('Control+z')
    assert order(page) == ['copy', 'cover', 'badge', 'tag']
    text.locator('.layer-pick').click()
    page.keyboard.press('Alt+ArrowUp')
    assert order(page) == ['cover', 'copy', 'badge', 'tag']
    page.click('#undo')
    assert order(page) == ['copy', 'cover', 'badge', 'tag']
    page.click('#redo')
    assert order(page) == ['cover', 'copy', 'badge', 'tag']
    row(page, 'cover').locator('.layer-pick').drag_to(
        row(page, 'tag').locator('.layer-pick'), target_position={'x': 22, 'y': 4})
    assert order(page) == ['copy', 'badge', 'tag', 'cover']
    page.click('#undo')
    assert order(page) == ['cover', 'copy', 'badge', 'tag']
    print('PASS Select covered text, change real paint order by keyboard and drag, undo and redo')


def groups(page):
    group = row(page, 'tag')
    group.locator('.layer-toggle').click()
    expect(page.locator('.layer-child .layer-pick')).to_have_text(['Go', 'Circle'])
    row(page, 'badge', True).locator('.layer-pick').click()
    expect(page.locator(WORLD + '.selected')).to_have_count(2)
    group.locator('.layer-down').click()
    assert order(page) == ['cover', 'badge', 'tag', 'copy']
    group.locator('.layer-lock').click()
    expect(group.locator('.layer-lock')).to_have_attribute('aria-pressed', 'true')
    expect(group.locator('.layer-up')).to_be_disabled()
    group.locator('.layer-pick').press('Alt+ArrowUp')
    assert order(page) == ['cover', 'badge', 'tag', 'copy']
    page.click('#undo')
    expect(group.locator('.layer-lock')).to_have_attribute('aria-pressed', 'false')
    group.locator('.layer-lock').click()
    group.locator('.layer-lock').click()
    expect(group.locator('.layer-down')).to_be_enabled()
    group.locator('.layer-down').click()
    assert order(page) == ['badge', 'tag', 'cover', 'copy']
    row(page, 'cover').locator('.layer-pick').click(modifiers=['Shift'])
    expect(page.locator(WORLD + '.selected')).to_have_count(3)
    print('PASS Move a group intact, lock and unlock, undo locking and add to a selection')


def names(page):
    member = row(page, 'badge', True)
    member.locator('.layer-rename').click()
    field = page.locator('#layer-name')
    field.fill(PRIVATE)
    field.press('Enter')
    expect(member.locator('.layer-pick')).to_have_text(PRIVATE)
    expect(page.locator('#layers-list b')).to_have_count(0)
    page.click('#undo')
    expect(member.locator('.layer-pick')).to_have_text('Circle')
    page.click('#redo')
    expect(member.locator('.layer-pick')).to_have_text(PRIVATE)
    member.locator('.layer-pick').press('F2')
    field.fill('Discard')
    field.press('Escape')
    expect(member.locator('.layer-pick')).to_have_text(PRIVATE)
    page.click('.layer-frame[data-frame-id=main] .layer-toggle')
    expect(page.locator(FRONT)).to_have_count(0)
    search = page.locator('#layers-search')
    search.fill('pRivate')
    expect(page.locator(FRONT)).to_have_count(1)
    expect(member).to_be_visible()
    search.fill('After party')
    expect(page.locator('.layer-frame')).to_have_count(1)
    expect(page.locator('.layer-frame .layer-pick')).to_have_text('After party')
    search.press('Enter')
    expect(page.locator('#viewport .frame.selected')).to_have_attribute('data-frame-id', 'extra')
    search.fill('Nothing here')
    expect(page.locator('.layer-empty')).to_contain_text('No matching')
    search.press('Escape')
    expect(page.locator(FRONT)).to_have_count(0)
    page.click('#story-tab')
    expect(page.locator('#story-list .story-row')).to_have_count(2)
    expect(page.locator('#new-frame')).to_be_visible()
    page.reload()
    expect(page.locator('#deck-name')).to_have_value('Overlap test')
    expect(page.locator('#deck-name')).to_be_enabled()
    page.keyboard.press('l')
    expect(page.locator('#layers-search')).to_be_focused()
    page.fill('#layers-search', 'private')
    expect(member.locator('.layer-pick')).to_have_text(PRIVATE)
    print('PASS Rename one child, undo, cancel, search collapsed groups, restore Story and reload offline')


def audience(page, temp):
    module = 'orbit/app' if URL.startswith('file:') else './app.js'
    assert not page.evaluate("""async module => {
        const { audienceSnapshot } = await import(module);
        return JSON.stringify(audienceSnapshot()).includes('Private pass');
    }""", module)
    for fmt in ('deck', 'html'):
        page.click('#file-toggle')
        with page.expect_download() as save:
            page.click('#export-' + fmt)
        path = Path(temp) / save.value.suggested_filename
        save.value.save_as(path)
        if fmt == 'deck':
            doc = json.loads(path.read_text())
            items = {item['id']: item for item in doc['frames'][0]['items']}
            assert items['badge']['layerName'] == PRIVATE
            assert 'layerName' not in items['tag'] and items['tag']['text'] == 'Go'
        else:
            assert 'Private pass' not in path.read_text()
    page.click('#present')
    expect(page.locator('#presentation-world')).not_to_contain_text('Private pass')
    page.click('#exit-presentation')
    member = row(page, 'badge', True)
    member.locator('.layer-rename').click()
    page.fill('#layer-name', '')
    page.press('#layer-name', 'Enter')
    expect(page.locator('.layer-empty')).to_contain_text('No matching')
    page.fill('#layers-search', 'circle')
    expect(member.locator('.layer-pick')).to_have_text('Circle')
    print('PASS Private labels stay in editable JSON, never enter presentation or exported HTML, and can reset')


def charts(page):
    page.fill('#layers-search', '')
    page.click('#chart-tool')
    page.fill('#chart-title', 'Landings')
    page.click('#chart-submit')
    plot = page.locator('.layer-unit[data-group-id^="chart-"]')
    expect(plot).to_have_count(1)
    expect(plot.locator('.layer-pick')).to_have_text('Landings')
    plot.locator('.layer-toggle').click()
    page.locator('.layer-child[data-item-id^="plot-title-"] .layer-pick').click()
    expect(page.locator('#edit-chart')).to_be_visible()
    assert page.locator('#viewport .frame-item.selected[data-group-id^="chart-"]').count() > 5
    print('PASS Chart components share a named group and stay editable after picking one child')


def touch(page):
    page.tap('#file-toggle')
    page.tap('#open-layers')
    expect(page.locator('#layers-view')).to_be_visible()
    row(page, 'copy').locator('.layer-pick').tap()
    row(page, 'copy').locator('.layer-up').tap()
    assert order(page) == ['cover', 'copy', 'badge', 'tag']
    for selector in ['#layers-list', '#layers-view']:
        assert page.locator(selector).evaluate('node=>node.scrollWidth<=node.clientWidth')
    page.tap('#story-tab')
    expect(page.locator('#story-list .story-row')).to_have_count(2)
    print('PASS Open Layers from phone menu, reorder by touch and return to Story')


if __name__ == '__main__':
    errors = []
    with sync_playwright() as pw, tempfile.TemporaryDirectory() as temp:
        browser = pw.chromium.launch()
        page = editor(browser, errors)
        overlap(page)
        groups(page)
        names(page)
        audience(page, temp)
        charts(page)
        touch(editor(browser, errors, True))
        browser.close()
        assert not errors, errors
