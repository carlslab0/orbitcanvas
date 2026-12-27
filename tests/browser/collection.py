"""Reusing private frame layouts and object selections across offline projects."""
import json
from pathlib import Path
import sys
import tempfile
from playwright.sync_api import sync_playwright, expect


URL = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:3000/'


def open_editor(browser, errors, mobile=False):
    context = browser.new_context(viewport={'width': 360, 'height': 740} if mobile else
                                  {'width': 1440, 'height': 900}, has_touch=mobile, is_mobile=mobile)
    if mobile:
        context.add_init_script("Object.defineProperty(window, 'indexedDB', {value: undefined})")
    page = context.new_page()
    page.set_default_timeout(5000)
    page.on('pageerror', lambda e: errors.append(str(e)[:250]))
    if URL.startswith('file:'):
        context.set_offline(True)
    page.goto(URL)
    expect(page.locator('#offline-state')).to_contain_text(
        'Offline editor' if URL.startswith('file:') else 'Ready offline', timeout=15000)
    context.set_offline(True)
    page.reload()
    return page


def choose(page, action):
    page.click('#file-toggle')
    page.click('#' + action)


def save(page, name):
    page.fill('#collection-name', name)
    page.click('#collection-confirm')
    expect(page.locator('#collection-message')).to_contain_text('Saved to My collection')
    expect(page.locator('#collection-heading')).to_have_text(name)


def layout(page, temp):
    page.click('#stop-tab')
    page.fill('#stop-notes', 'private-collection-marker')
    page.press('#stop-notes', 'Tab')
    page.click('#add-text')
    page.fill('#item-text', 'Moon landing')
    page.press('#item-text', 'Tab')
    page.locator('#item-text').evaluate('e => {e.focus(); e.setSelectionRange(0,4)}')
    page.click('#rich-bold')
    page.select_option('#item-jump', index=3)
    source = page.locator('#viewport .item-text')
    expect(source).to_have_attribute('data-jump-id', page.locator('#item-jump').input_value())
    original = source.get_attribute('data-item-id')
    page.click('#frame-tab')
    page.click('#save-to-collection')
    expect(page.locator('#collection-preview .item-text span')).to_have_text('Moon')
    expect(page.locator('#collection-preview .frame-art')).to_have_count(1)
    save(page, '<b>My layout</b>')
    expect(page.locator('#collection-list b')).to_have_count(0)
    stored = page.evaluate("""async () => {
      const request = op => new Promise(resolve => op.onsuccess = () => resolve(op.result));
      const db = await request(indexedDB.open('orbit.collection'));
      const docs = await request(db.transaction('designs').objectStore('designs').getAll());
      db.close();
      return docs[0];
    }""")
    assert 'private-collection-marker' not in stored and 'jumpId' not in stored
    page.click('#collection-close')
    choose(page, 'new-deck')
    page.click('#start-canvas')
    expect(page.locator('#blank-guide')).to_be_visible()
    page.reload()
    choose(page, 'collection')
    expect(page.locator('#collection-heading')).to_have_text('<b>My layout</b>')
    page.click('#collection-use')
    expect(page.locator('#viewport .frame')).to_have_count(1)
    expect(source.locator('span')).to_have_text('Moon')
    assert source.get_attribute('data-item-id') != original
    assert not source.get_attribute('data-jump-id')
    page.click('#undo')
    expect(page.locator('#viewport .frame')).to_have_count(0)
    page.click('#redo')
    page.click('#file-toggle')
    with page.expect_download() as save_event:
        page.click('#export-deck')
    path = Path(temp) / save_event.value.suggested_filename
    save_event.value.save_as(path)
    doc = json.loads(path.read_text())
    assert len(doc['story']) == 1 and not doc['story'][0]['notes']
    assert doc['frames'][0]['items'][0]['runs'][0]['bold']
    print('PASS Reuse a layout after reload, keep styled text and art, omit notes and stop links, undo and export')


def chart(page):
    page.click('#chart-tool')
    page.fill('#chart-title', 'Fieldwork')
    page.click('#chart-submit')
    title = page.locator('#viewport [data-item-id^="plot-title-"]')
    expect(title).to_have_count(1)
    page.click('#save-to-collection')
    save(page, 'Reusable chart')
    page.click('#collection-use')
    expect(title).to_have_count(2)
    assert len(set(title.evaluate_all('els => els.map(e=>e.dataset.groupId)'))) == 2
    assert len(set(title.evaluate_all('els => els.map(e=>e.dataset.itemId)'))) == 2
    page.click('#edit-chart')
    expect(page.locator('#chart-title')).to_have_value('Fieldwork')
    page.fill('#chart-title', 'Independent copy')
    page.click('#chart-submit')
    expect(title).to_have_text(['Fieldwork', 'Independent copy'])
    choose(page, 'collection')
    search = page.locator('#collection-search')
    search.fill('nowhere')
    expect(page.locator('#collection-empty-title')).to_have_text('Try another name')
    expect(page.locator('#collection-use')).not_to_be_visible()
    search.fill('<b>')
    search.press_sequentially('My')
    expect(page.locator('#collection-heading')).to_have_text('<b>My layout</b>')
    search.fill('reusable')
    expect(page.locator('#collection-list button')).to_have_count(1)
    expect(page.locator('#collection-heading')).to_have_text('Reusable chart')
    expect(page.locator('#collection-use')).to_be_enabled()
    page.click('#collection-rename')
    page.fill('#collection-name', 'Annual report')
    page.click('#collection-confirm')
    expect(page.locator('#collection-heading')).to_have_text('Annual report')
    page.click('#collection-delete')
    page.click('#collection-cancel')
    expect(page.locator('#collection-list button')).to_have_count(2)
    other = page.context.new_page()
    other.goto(URL)
    choose(other, 'collection')
    expect(other.locator('#collection-heading')).to_have_text('Annual report')
    other.click('#collection-rename')
    other.fill('#collection-name', 'Annual report revised')
    other.click('#collection-confirm')
    expect(other.locator('#collection-heading')).to_have_text('Annual report revised')
    other.close()
    page.click('#collection-delete')
    page.click('#collection-confirm')
    expect(page.locator('#collection-message')).to_contain_text('changed in another tab')
    page.click('#collection-cancel')
    expect(page.locator('#collection-heading')).to_have_text('Annual report revised')
    page.click('#collection-delete')
    page.click('#collection-confirm')
    expect(page.locator('#collection-list button')).to_have_count(1)
    page.click('#collection-close')
    expect(title).to_have_text(['Fieldwork', 'Independent copy'])
    print('PASS Edit chart copies independently, search, rename and prevent stale deletes across tabs')


def grouped_selection(page):
    choose(page, 'new-deck')
    page.click('#start-canvas')
    canvas = page.locator('#viewport')
    canvas.dblclick(position={'x': 170, 'y': 240})
    page.fill('#inline-text', 'Plan a trip')
    page.press('#inline-text', 'Enter')
    canvas.click(position={'x': 570, 'y': 375})
    page.click('#add-shape')
    page.keyboard.press('Control+a')
    page.keyboard.press('Control+g')
    group = canvas.locator('.free-layer [data-group-id]')
    expect(group).to_have_count(2)
    old = group.first.get_attribute('data-group-id')
    page.click('#save-to-collection')
    expect(page.locator('#collection-preview [data-group-id]')).to_have_count(2)
    save(page, 'Trip marker')
    page.click('#collection-close')
    choose(page, 'new-deck')
    page.click('#start-canvas')
    expect(group).to_have_count(0)
    choose(page, 'collection')
    page.click('#collection-use')
    expect(group).to_have_count(2)
    ids = set(group.evaluate_all('els => els.map(el => el.dataset.groupId)'))
    assert len(ids) == 1 and old not in ids
    expect(canvas.locator('.item-text')).to_have_text('Plan a trip')
    page.click('#undo')
    expect(group).to_have_count(0)
    print('PASS Reuse a grouped selection between two blank canvases, preserve grouping and undo')


def linked_image(page):
    url = 'https://orbit.invalid/picture.png'
    requests = []
    page.on('request', lambda request: requests.append(request.url))
    data = {'frames': [{'title': 'Remote frame', 'items': [{'type': 'image', 'src': url}]}]}
    page.set_input_files('#import-file', {
        'name': 'picture.orbit.json', 'mimeType': 'application/json',
        'buffer': json.dumps(data).encode(),
    })
    expect(page.locator('#viewport .blocked-picture')).to_have_count(1)
    assert url not in requests
    page.click('#save-to-collection')
    expect(page.locator('#collection-message')).to_contain_text('linked picture')
    expect(page.locator('#collection-confirm')).not_to_be_visible()
    expect(page.locator('#collection-preview img')).to_have_count(0)
    assert url not in requests
    page.click('#collection-close')
    print('PASS Refuse linked pictures without previewing or fetching them in the collection')


def fallback(page):
    choose(page, 'collection')
    expect(page.locator('#collection-storage')).to_contain_text('temporary collection')
    page.click('#collection-save')
    save(page, 'Phone frame')
    assert page.locator('#collection-dialog').evaluate('node=>node.scrollWidth<=node.clientWidth')
    page.click('#collection-close')
    choose(page, 'collection')
    expect(page.locator('#collection-heading')).to_have_text('Phone frame')
    page.click('#collection-use')
    expect(page.locator('#viewport .frame')).to_have_count(5)
    print('PASS Save, reopen and reuse a temporary layout on a phone when IndexedDB is disabled')


if __name__ == '__main__':
    with sync_playwright() as pw, tempfile.TemporaryDirectory() as temp:
        browser = pw.chromium.launch()
        errors = []
        editor = open_editor(browser, errors)
        layout(editor, temp)
        chart(editor)
        grouped_selection(editor)
        linked_image(editor)
        fallback(open_editor(browser, errors, mobile=True))
        assert not errors, errors
        browser.close()
