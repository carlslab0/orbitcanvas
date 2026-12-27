"""Offline chart authoring, layout, editing, export and touch checks."""
import json
from pathlib import Path
import sys
import tempfile

from playwright.sync_api import expect, sync_playwright


URL = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:3000/'


errors = []


def open_blank(browser, mobile=False):
    context = browser.new_context(viewport={'width': 390, 'height': 844} if mobile else
                                  {'width': 1440, 'height': 900}, has_touch=mobile,
                                  is_mobile=mobile, reduced_motion='reduce')
    page = context.new_page()
    page.set_default_timeout(6000)
    page.on('pageerror', lambda error: errors.append(str(error)[:250]))
    if URL.startswith('file:'):
        context.set_offline(True)
    page.goto(URL)
    expect(page.locator('#offline-state')).to_contain_text(
        'Offline editor' if URL.startswith('file:') else 'Ready offline', timeout=15000)
    context.set_offline(True)
    page.reload()
    page.click('#file-toggle')
    page.click('#new-deck')
    page.click('#start-canvas')
    expect(page.locator('#blank-guide')).to_be_visible()
    return page


def toolbar(page):
    for width in [320, 390, 761, 768, 940, 1024, 1200, 1280, 1300, 1366, 1440]:
        page.set_viewport_size({'width': width, 'height': 900})
        clipped = page.locator('.app-toolbar').evaluate("""toolbar => {
          const issues = toolbar.scrollWidth > toolbar.clientWidth ? ['overflow'] : [];
          for (const button of toolbar.querySelectorAll('button')) {
            const rect = button.getBoundingClientRect();
            const top = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
            if (!button.contains(top)) issues.push(button.id);
            for (const child of button.children) {
              const box = child.getBoundingClientRect();
              if (box.width && (box.left < rect.left || box.right > rect.right)) issues.push(button.id);
            }
          }
          return issues;
        }""")
        assert not clipped, (width, clipped)
    print('PASS Toolbar controls and labels fit desktop, tablet and phone widths')


def author(page):
    page.click('#chart-tool')
    expect(page.locator('#chart-preview .item-shape')).to_have_count(7)
    page.fill('#chart-title', 'Fieldwork')
    page.click('[data-chart-color="#008972"]')
    page.click('#chart-add')
    expect(page.locator('#chart-submit')).to_be_disabled()
    page.click('[aria-label="Remove row 7"]')
    with page.expect_file_chooser() as picker:
        page.click('#chart-import')
    picker.value.set_files({'name': 'visits.csv', 'mimeType': 'text/csv',
                            'buffer': b'\xef\xbb\xbfLabel,Value\r\n"Old ""site""",8\r\nNew,13'})
    expect(page.locator('[aria-label="Label 1"]')).to_have_value('Old "site"')
    expect(page.locator('[aria-label="Remove row 2"]')).to_be_disabled()
    page.locator('[aria-label="Value 2"]').evaluate("""field => {
        const clipboardData = new DataTransfer();
        clipboardData.setData('text/plain', 'A\\t18\\nB\\t42\\nC\\t10');
        field.dispatchEvent(new ClipboardEvent('paste', {clipboardData, bubbles: true, cancelable: true}));
    }""")
    expect(page.locator('[aria-label="Value 3"]')).to_have_value('10')
    page.click('#chart-paste')
    page.fill('#chart-table', 'Label,Value\nEast,=1+2\nWest,8')
    page.click('#chart-apply')
    expect(page.locator('#chart-message')).to_contain_text('number on row 1')
    expect(page.locator('#chart-submit')).to_be_disabled()
    page.fill('#chart-table', 'Label,Value\n"A, West",14\nEast,-3.5\nNorth,7')
    page.click('#chart-apply')
    expect(page.locator('[aria-label="Label 1"]')).to_have_value('A, West')
    expect(page.locator('#chart-preview .item-shape')).to_have_count(4)
    page.click('[data-chart-type=donut]')
    expect(page.locator('#chart-message')).to_contain_text('negative')
    expect(page.locator('#chart-submit')).to_be_disabled()
    page.click('[data-chart-type=line]')
    expect(page.locator('#chart-preview .item-drawing')).to_have_count(2)
    page.click('#chart-submit')
    expect(page.locator('#viewport .item-drawing')).to_have_count(2)
    page.click('#undo')
    expect(page.locator('#viewport .frame')).to_have_count(0)
    page.click('#redo')
    expect(page.locator('#viewport .item-drawing')).to_have_count(2)
    print('PASS Live previews, table import, validation, undo and redo')


def edit(page):
    title = page.locator('#viewport [data-item-id^="plot-title-"]')
    card = page.locator('#viewport [data-item-id^="plot-card-"]')
    title.click()
    expect(page.locator('#edit-chart')).to_be_visible()
    expect(card).to_have_css('outline-style', 'none')
    page.keyboard.press('Shift+ArrowRight')
    expect(card).to_have_css('left', '10px')
    old_id = card.get_attribute('data-item-id')
    page.click('#edit-chart')
    expect(page.locator('#chart-color')).to_have_value('#008972')
    expect(page.locator('[aria-label="Value 2"]')).to_have_value('-3.5')
    page.fill('[aria-label="Value 2"]', '3,5')
    page.click('[data-chart-type=donut]')
    expect(page.locator('#chart-preview .item-image img')).to_be_visible()
    page.click('#chart-submit')
    expect(card).to_have_attribute('data-item-id', old_id)
    expect(card).to_have_css('left', '10px')
    expect(page.locator('#save-status')).to_contain_text('Saved locally')
    page.reload()
    title.click()
    page.keyboard.press('Control+d')
    expect(title).to_have_count(2)
    page.click('#edit-chart')
    expect(page.locator('#chart-title')).to_have_value('Fieldwork')
    expect(page.locator('[aria-label="Value 2"]')).to_have_value('3.5')
    page.fill('#chart-title', 'Duplicate')
    page.click('#chart-submit')
    expect(title).to_have_text(['Fieldwork', 'Duplicate'])
    page.click('#undo')
    page.click('#undo')
    expect(title).to_have_text('Fieldwork')
    page.click('#present')
    expect(page.locator('#presentation .item-image img')).to_be_visible()
    page.click('#exit-presentation')
    print('PASS Edit moved chart in place, reload, duplicate independently and present')


def roundtrip(page, temp):
    for fmt in ['deck', 'html', 'pdf', 'pptx']:
        page.click('#file-toggle')
        with page.expect_download(timeout=12000) as event:
            page.click('#export-' + fmt)
        path = Path(temp) / event.value.suggested_filename
        event.value.save_as(path)
        if fmt == 'deck':
            deck = path
            items = json.loads(deck.read_text())['frames'][0]['items']
            assert len({i['groupId'] for i in items}) == 1
            assert items[0]['groupId'].startswith('chart-')
        elif fmt == 'html':
            reader = page.context.new_page()
            reader.goto(path.as_uri())
            image = reader.locator('.item-image img')
            expect(image).to_be_visible()
            assert image.evaluate('img => img.naturalWidth') == 300
            reader.close()
        elif fmt == 'pdf':
            assert path.read_bytes().startswith(b'%PDF')
        else:
            assert path.read_bytes().startswith(b'PK')
    page.click('#file-toggle')
    page.click('#new-deck')
    page.click('#start-canvas')
    expect(page.locator('#blank-guide')).to_be_visible()
    page.set_input_files('#import-file', deck)
    page.click('#viewport [data-item-id^="plot-title-"]')
    page.click('#edit-chart')
    expect(page.locator('#chart-title')).to_have_value('Fieldwork')
    expect(page.locator('[aria-label="Value 2"]')).to_have_value('3.5')
    page.click('#chart-cancel')
    print('PASS Re-edit exported JSON, view offline HTML and download PDF and PowerPoint')


def mobile(page):
    page.tap('#chart-tool')
    page.tap('#chart-paste')
    page.fill('#chart-table', 'Jan;5,2\nFeb;8,5')
    page.tap('#chart-apply')
    expect(page.locator('[aria-label="Value 2"]')).to_have_value('8.5')
    page.tap('#chart-submit')
    expect(page.locator('#viewport .item-shape')).to_have_count(3)
    if not page.locator('#edit-chart').is_visible():
        page.tap('#toggle-inspector')
    page.tap('#edit-chart')
    page.fill('#chart-title', 'New series')
    page.tap('#chart-submit')
    expect(page.locator('#viewport [data-item-id^="plot-title-"]')).to_have_text('New series')
    expect(page.locator('#story-list')).to_contain_text('New series')
    print('PASS Touch authoring, decimal commas and a renamed chart stop')


if __name__ == '__main__':
    with sync_playwright() as pw, tempfile.TemporaryDirectory() as temp:
        browser = pw.chromium.launch()
        desktop = open_blank(browser)
        toolbar(desktop)
        author(desktop)
        edit(desktop)
        roundtrip(desktop, temp)
        mobile(open_blank(browser, mobile=True))
        browser.close()
        assert not errors, errors
