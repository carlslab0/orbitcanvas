"""Offline regression for tables, reusable data and lists."""
import json
from pathlib import Path
import sys
import tempfile
from zipfile import ZipFile

from playwright.sync_api import sync_playwright, expect


def download(page, fmt, root):
    page.click('#file-toggle')
    with page.expect_download(timeout=18000) as event:
        page.click('#export-' + fmt)
    out = root / event.value.suggested_filename
    event.value.save_as(out)
    return out


def paste(field, text):
    field.evaluate("""(field, text) => {
        const clipboardData = new DataTransfer();
        clipboardData.setData('text/plain', text);
        field.dispatchEvent(new ClipboardEvent('paste', {clipboardData, bubbles: true, cancelable: true}));
    }""", text)


def run(page, root):
    page.goto(sys.argv[1])
    expect(page.locator('#offline-state')).to_contain_text(
        'Offline editor' if sys.argv[1].startswith('file:') else 'Ready offline', timeout=20000)
    page.context.set_offline(True)
    if page.locator('#welcome-dismiss').is_visible():
        page.click('#welcome-dismiss')
    page.click('#file-toggle')
    page.click('#new-deck')
    page.click('#start-canvas')
    page.click('#chart-tool')
    page.click('[data-chart-type=table]')
    paste(page.get_by_label('Label 1', exact=True), 'Quarter\tSales\nQ1\t12\nQ2\t24\nQ3\t36\nQ4\t48')
    page.fill('#chart-title', 'Sales')
    expect(page.locator('#chart-value-head')).to_have_value('Sales')
    preview = page.locator('#chart-preview [data-item-id^="plot-heading0-"]')
    expect(preview).to_have_text('Quarter')
    page.uncheck('#chart-header')
    expect(preview).to_have_count(0)
    page.check('#chart-header')
    paste(page.get_by_label('Value 3', exact=True), '37\n49')
    expect(page.get_by_label('Value 4', exact=True)).to_have_value('49')
    page.click('#chart-submit')
    page.click('#reuse-chart')
    page.fill('#chart-title', 'Growth')
    page.click('#chart-submit')
    values = page.locator('#viewport [data-item-id^="plot-value1-"]')
    expect(values).to_have_text(['24', '24'])
    bar = page.locator('#viewport [data-item-id^="plot-mark1-"]')
    old = bar.evaluate('node => [node.dataset.itemId, node.offsetHeight]')
    page.reload()
    page.locator('#viewport [data-item-id^="plot-title-"]').first.click()
    page.click('#edit-chart')
    page.fill('[aria-label="Value 2"]', 'TBD')
    page.click('#chart-submit')
    expect(page.locator('#chart-message')).to_contain_text('Linked view needs attention')
    expect(values).to_have_text(['24', '24'])
    page.fill('[aria-label="Value 2"]', '42')
    page.click('#chart-submit')
    expect(values).to_have_text(['42', '42'])
    assert bar.get_attribute('data-item-id') == old[0] and bar.evaluate('node => node.offsetHeight') > old[1]
    page.click('#undo')
    expect(values).to_have_text(['24', '24'])
    page.click('#redo')
    expect(values).to_have_text(['42', '42'])
    print('PASS Quarterly TSV, partial paste, headers, linked redraw, IDs, offline reload and undo')
    page.click('#present')
    expect(page.locator('#presentation [data-item-id^="plot-value1-"]')).to_have_text(['42', '42'])
    page.click('#exit-presentation')
    saved = json.loads(download(page, 'deck', root).read_text())
    assert all(f['items'][0]['chartData']['cells'][1] == ['Q2', '42'] for f in saved['frames'])
    viewer = page.context.new_page()
    html = download(page, 'html', root)
    assert 'chartData' not in html.read_text()
    viewer.goto(html.as_uri())
    expect(viewer.locator('[data-item-id^="plot-value1-"]')).to_have_text(['42', '42'])
    viewer.close()
    with ZipFile(download(page, 'pptx-editable', root)) as archive:
        for i in [1, 2]:
            assert b'>42<' in archive.read(f'ppt/slides/slide{i}.xml')
    print('PASS Playback, project data, offline HTML and editable PowerPoint')

    saved['frames'][0]['items'][next(i for i, o in enumerate(saved['frames'][0]['items'])
                                     if o['id'].startswith('plot-value1-'))]['text'] = 'Artwork'
    page.set_input_files('#import-file', dict(name='artwork.orbit.json', mimeType='application/json',
                                              buffer=json.dumps(saved).encode()))
    expect(values).to_have_text(['Artwork', '42'])
    page.locator('#viewport [data-item-id^="plot-title-"]').first.click()
    page.click('#edit-chart')
    expect(page.get_by_label('Value 2', exact=True)).to_have_value('42')
    page.uncheck('#chart-link')
    page.fill('[aria-label="Value 2"]', '35')
    page.click('#chart-submit')
    expect(values).to_have_text(['35', '42'])
    print('PASS Source cells survive artwork changes and unlinked copies stay independent')

    page.click('#file-toggle')
    page.click('#new-deck')
    page.click('#start-canvas')
    page.click('#add-text')
    page.fill('#inline-text', 'One\nTwo\nThree')
    page.press('#inline-text', 'Enter')
    field = page.locator('#item-text')
    field.evaluate('f => { f.focus(); f.setSelectionRange(4,7) }')
    page.click('#rich-bold')
    field.select_text()
    page.click('#rich-numbers')
    expect(field).to_have_value('1. One\n2. Two\n3. Three')
    field.evaluate('f => f.setSelectionRange(10,13)')
    page.click('#rich-indent')
    expect(field).to_have_value('1. One\n    1. Two\n2. Three')
    expect(page.locator('#world .item-text span')).to_have_text('Two')
    page.click('#rich-outdent')
    field.select_text()
    page.click('#rich-bullets')
    expect(field).to_have_value('• One\n• Two\n• Three')
    page.click('#undo')
    assert page.locator('#world .item-text').text_content() == '1. One\n2. Two\n3. Three'
    print('PASS Bullets, nested numbering, preserved emphasis, outdent and undo')

    page.set_viewport_size(dict(width=375, height=800))
    page.click('#chart-tool')
    page.click('[data-chart-type=table]')
    page.click('#chart-paste')
    page.fill('#chart-table', 'Quarter\tQ1\tQ2\tQ3\tQ4\nSales\t1\t2\t3\t4\nPlan\t4\t5\t6\t7')
    page.check('#chart-transpose')
    page.click('#chart-apply')
    expect(page.get_by_label('Series 2, row 4')).to_have_value('7')
    assert page.locator('.chart-workshop').evaluate('n => n.scrollWidth <= n.clientWidth')
    page.click('#chart-submit')
    expect(page.locator('#viewport [data-item-id^="plot-heading2-"]')).to_have_text('Plan')
    print('PASS Narrow screen, transposed quarters, two data series and named columns')


with sync_playwright() as pw, tempfile.TemporaryDirectory() as work:
    browser = pw.chromium.launch()
    errors = []
    context = browser.new_context(viewport={'width': 1440, 'height': 900}, reduced_motion='reduce')
    context.on('weberror', lambda event: errors.append(str(event.error)))
    page = context.new_page()
    page.set_default_timeout(5000)
    run(page, Path(work))
    assert not errors, errors
    browser.close()
