"""Offline grouped bars, comparison lines, tabular imports and portable exports."""
import json
from pathlib import Path
import tempfile

from playwright.sync_api import expect, sync_playwright

from charts import errors, open_blank


def download(page, folder, kind):
    page.click('#file-toggle')
    with page.expect_download(timeout=12000) as event:
        page.click('#export-' + kind)
    path = Path(folder) / event.value.suggested_filename
    event.value.save_as(path)
    return path


def author(page):
    page.click('#chart-tool')
    page.fill('#chart-title', 'Fieldwork')
    page.click('#chart-series-add')
    expect(page.locator('[aria-label="Series 1, row 1"]')).to_have_value('135')
    page.fill('[aria-label="Series 1 name"]', 'East')
    page.fill('[aria-label="Series 2 name"]', 'east')
    expect(page.locator('#chart-submit')).to_be_disabled()
    page.fill('[aria-label="Series 2 name"]', 'West')
    page.fill('[aria-label="Series 2, row 1"]', '-17.75')
    expect(page.locator('#chart-preview [data-item-id^="plot-value10-"]')).to_have_text('-17.75')
    page.click('#chart-series-add')
    expect(page.locator('#chart-series-add')).to_be_disabled()
    page.click('[aria-label="Remove series 1"]')
    expect(page.locator('[aria-label="Series 1 name"]')).to_have_value('West')
    page.click('[aria-label="Remove series 2"]')
    expect(page.locator('[aria-label="Value 1"]')).to_have_value('-17.75')
    page.click('#chart-paste')
    for bad in ['Month,Jan,Feb\nA,1,2\nB,3', 'A,1,2,3,4\nB,5,6,7,8', 'A,1,2\nB,3,=1+2']:
        page.fill('#chart-table', bad)
        page.click('#chart-apply')
        expect(page.locator('#chart-submit')).to_be_disabled()
        expect(page.locator('#chart-message')).to_be_visible()
    with page.expect_file_chooser() as picker:
        page.click('#chart-import')
    picker.value.set_files({'name': 'visits.tsv', 'mimeType': 'text/tab-separated-values',
                            'buffer': b'Month\tEast\tWest\tCentral\r\nJan\t17\t2\t8\nFeb\t-8\t5\t3\nMar\t7\t2\t15'})
    preview = page.locator('#chart-preview')
    expect(preview.locator('[data-item-id^="plot-mark"]')).to_have_count(9)
    expect(preview.locator('[data-item-id^="plot-series"]')).to_have_text(['East', 'West', 'Central'])
    page.click('[data-chart-type=donut]')
    expect(page.locator('#chart-submit')).to_be_disabled()
    expect(page.locator('#chart-message')).to_contain_text('one series')
    page.click('[data-chart-type=bar]')
    page.click('#chart-submit')
    print('PASS Add, edit and remove series, reject invalid tables, load TSV and group bars')


def edit(page, folder):
    title = page.locator('#viewport [data-item-id^="plot-title-"]')
    mark = page.locator('#viewport [data-item-id^="plot-mark10-"]')
    group = mark.get_attribute('data-group-id')
    old_id = mark.get_attribute('data-item-id')
    page.click('#edit-chart')
    page.click('[data-chart-type=line]')
    page.fill('[aria-label="Series 2 name"]', 'North')
    page.fill('[aria-label="Series 3, row 3"]', '7,125')
    page.click('#chart-submit')
    expect(mark).to_have_attribute('data-item-id', old_id)
    expect(mark).to_have_attribute('data-group-id', group)
    expect(page.locator('#save-status')).to_contain_text('Saved locally')
    page.reload()
    expect(page.locator('#viewport .item-drawing')).to_have_count(6)
    title.click()
    page.keyboard.press('Control+d')
    expect(title).to_have_count(2)
    page.click('#edit-chart')
    expect(page.locator('[aria-label="Series 3, row 3"]')).to_have_value('7.125')
    page.click('#chart-cancel')
    page.click('#undo')
    expect(title).to_have_count(1)
    deck = download(page, folder, 'deck')
    data = json.loads(deck.read_text())
    assert len(data['frames']) == len(data['story']) == 1
    assert {item['groupId'] for item in data['frames'][0]['items']} == {group}
    page.click('#file-toggle')
    page.click('#new-deck')
    page.click('#start-canvas')
    expect(page.locator('#blank-guide')).to_be_visible()
    page.set_input_files('#import-file', deck)
    title.click()
    page.click('#edit-chart')
    expect(page.locator('[aria-label="Series 2 name"]')).to_have_value('North')
    expect(page.locator('[aria-label="Series 3, row 3"]')).to_have_value('7.125')
    page.click('#chart-cancel')
    reader = page.context.new_page()
    reader.goto(download(page, folder, 'html').as_uri())
    expect(reader.locator('.item-drawing')).to_have_count(6)
    expect(reader.locator('.item-text', has_text='North')).to_be_visible()
    expect(reader.locator('.item-text', has_text='7.125')).to_be_visible()
    reader.close()
    assert download(page, folder, 'pdf').read_bytes().startswith(b'%PDF')
    assert download(page, folder, 'pptx').read_bytes().startswith(b'PK')
    print('PASS Line conversion retains IDs, duplicate, reload, JSON reimport, HTML, PDF and PowerPoint')


def phone(page):
    page.tap('#chart-tool')
    page.tap('#chart-paste')
    page.fill('#chart-table', 'Label;"North, west";City;Coast\nJan;1,5;2;3\nFeb;8;5;4')
    page.tap('#chart-apply')
    expect(page.locator('[aria-label="Series 1 name"]')).to_have_value('North, west')
    expect(page.locator('[aria-label="Series 1, row 1"]')).to_have_value('1.5')
    for width in [320, 390]:
        page.set_viewport_size({'width': width, 'height': 820})
        for selector in ('.chart-workshop', '#chart-grid', '#chart-columns'):
            assert page.locator(selector).evaluate('el => el.scrollWidth <= el.clientWidth')
    page.tap('#chart-submit')
    expect(page.locator('#viewport [data-item-id^="plot-series0-"]')).to_have_text('North, west')
    print('PASS Mobile comparison editing, quoted CSV and decimal commas')


if __name__ == '__main__':
    with sync_playwright() as pw, tempfile.TemporaryDirectory() as temp:
        browser = pw.chromium.launch()
        desktop = open_blank(browser)
        author(desktop)
        edit(desktop, temp)
        phone(open_blank(browser, mobile=True))
        browser.close()
        assert not errors, errors
