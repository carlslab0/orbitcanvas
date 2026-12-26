"""Exercise Orbit project downloads and imports through the browser's file picker."""
import argparse
import json
from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import expect, sync_playwright

from library_e2e import card, menu, open_library


def pick(page, path):
    with page.expect_file_chooser() as picker:
        menu(page, 'import-deck')
    picker.value.set_files(path)


def check(page, url, folder):
    page.goto(url)
    name = page.locator('#deck-name')
    expect(name).to_be_enabled()
    accepted = page.locator('#import-file').get_attribute('accept')
    assert {'.orbit', '.json'} <= {s.strip() for s in accepted.split(',')}, accepted
    expect(page.locator('#import-deck')).to_have_text('Import .orbit')
    expect(page.locator('#export-deck')).to_have_text('Save a copy (.orbit)')

    legacy = dict(version=5, title='Field notes',
                  frames=[dict(id='first', title='Café au lait ☕')],
                  story=[dict(type='stop', id='start', target=dict(type='frame', frameId='first'),
                              notes='Private opening line')])
    old = folder / 'legacy.orbit.json'
    old.write_text(json.dumps(legacy), encoding='utf-8')
    pick(page, old)
    expect(name).to_have_value(legacy['title'])
    with page.expect_download() as save:
        menu(page, 'export-deck')
    assert save.value.suggested_filename == 'Field-notes.orbit', save.value.suggested_filename
    project = folder / save.value.suggested_filename
    save.value.save_as(project)
    saved = json.loads(project.read_bytes())
    assert saved['version'] == 8
    assert saved['frames'][0]['title'] == legacy['frames'][0]['title']
    assert saved['story'][0]['notes'] == legacy['story'][0]['notes']
    assert json.loads(old.read_bytes()) == legacy
    print('PASS Legacy .orbit.json migrates to a v8 .orbit file with text and notes intact')

    name.fill('Later changes')
    name.press('Enter')
    pick(page, project)
    expect(name).to_have_value(saved['title'])
    page.click('#open-export')
    page.select_option('#export-format', 'deck')
    expect(page.locator('#export-save')).to_have_text('Download .orbit')
    with page.expect_download() as export:
        page.click('#export-save')
    assert export.value.suggested_filename == project.name, export.value.suggested_filename
    assert json.loads(export.value.path().read_bytes()) == saved
    open_library(page)
    expect(card(page, 'Later changes')).to_be_visible()
    expect(card(page, saved['title'])).to_be_visible()
    page.keyboard.press('Escape')
    print('PASS Reopening the downloaded project creates a separate deck and exports the same content')

    plain = folder / 'older.json'
    plain.write_text(json.dumps(dict(legacy, title='Older project')), encoding='utf-8')
    pick(page, plain)
    expect(name).to_have_value('Older project')
    invalid = folder / 'broken.orbit'
    invalid.write_text('{}', encoding='utf-8')
    pick(page, invalid)
    expect(page.locator('#toast')).to_contain_text('does not contain an Orbit presentation')
    page.reload()
    expect(name).to_have_value('Older project')
    print('PASS Plain .json opens and an invalid .orbit cannot replace it')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url')
    parser.add_argument('--engine', choices=['chromium', 'firefox', 'webkit'], default='chromium')
    args = parser.parse_args()
    with sync_playwright() as pw, TemporaryDirectory() as folder:
        browser = getattr(pw, args.engine).launch()
        page = browser.new_page(viewport=dict(width=1440, height=900), reduced_motion='reduce')
        page.set_default_timeout(10000)
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        check(page, args.url, Path(folder))
        assert not errors, errors[:2]
        browser.close()
