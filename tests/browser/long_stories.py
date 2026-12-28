"""Exercise the actual editing controls on a fresh served or single-file editor."""
import argparse
import json
from playwright.sync_api import expect, sync_playwright


def save(page):
    page.click('#file-toggle')
    with page.expect_download() as download:
        page.click('#export-deck')
    return json.loads(download.value.path().read_bytes())


def regions(page):
    page.click('#file-toggle')
    page.click('#new-deck')
    expect(page.locator('#blank-guide')).to_be_visible()
    titles = page.locator('#story-list .story-text strong')
    names = ['Übersicht']
    for i in range(1, 11):
        name = f'Weg {i:02d}'
        page.click('#free-canvas')
        page.click('#add-text')
        page.fill('#inline-text', name)
        page.press('#inline-text', 'Enter')
        page.click('#draw-view')
        if i > 1:
            expect(page.locator('#region-position')).to_have_text(f'Nach Station {i}')
        page.click('#use-current-region')
        page.click('#save-region')
        page.fill('#stop-title', name)
        page.press('#stop-title', 'Tab')
        names.append(name)
        expect(titles).to_have_text(names)
    titles.first.click()
    page.click('#delete-overview')
    page.reload()
    page.click('#free-canvas')
    page.click('#add-shape')
    expect(titles).to_have_text(names[1:])
    print('PASS ten views, selection, overview deletion and reload')


def sections(page):
    original = save(page)
    page.click('#manage-sections')
    page.click('#section-all')
    page.select_option('#section-target', '+')
    page.fill('#section-name', 'Anfahrt')
    page.click('#section-move')
    grouped = save(page)
    assert grouped['story'][0]['children'] == original['story']
    page.click('#undo')
    assert save(page) == original
    page.click('#redo')
    page.locator('.story-section .story-select').first.click()
    page.click('#new-frame')
    assert len(save(page)['story'][0]['children']) == 11
    print('PASS batch assignment, undo, redo and inheritance')


def outlines(page):
    page.click('#file-toggle')
    page.click('#new-deck')
    for section in ['Nord', 'Süd']:
        page.click('#file-toggle')
        page.click('#paste-outline')
        titles = [f'{section} · Messung {i} mit 12 000' for i in range(1, 11)]
        page.fill('#chapters-text', '\n'.join(['# ' + section, *titles]))
        page.click('#chapters-apply')
        expect(page.locator('#chapters-editor')).to_be_visible()
        page.click('#chapters-apply')
        expect(page.locator('#chapters')).to_have_count(0)
    original = save(page)
    assert original['frames'][-1]['eyebrow'] == 'FOLIE / 20'
    page.locator('.story-section .story-select').last.click()
    page.select_option('#section-headings .chapter-heading-mode', 'none')
    page.click('#section-headings button')
    assert all(not frame.get('eyebrow') for frame in save(page)['frames'][-10:])
    page.click('#undo')
    assert save(page) == original
    print('PASS content numbering across chapters and atomic chapter update')


def replace(page):
    original = save(page)
    page.click('#file-toggle')
    page.click('#menu-replace')
    page.fill('#replace-query', '12000')
    page.fill('#replace-value', '12 400')
    page.click('#replace-dialog [data-kind=title]')
    boxes = page.locator('.replace-match input')
    expect(boxes).to_have_count(20)
    boxes.first.check()
    boxes.last.check()
    page.click('#replace-submit')
    changed = save(page)
    titles = [f['title'] for f in changed['frames']]
    assert sum('12 400' in t for t in titles) == 2
    assert sum('12 000' in t for t in titles) == 18
    page.click('#undo')
    assert save(page) == original
    print('PASS thousands separators, selective replace and atomic undo')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url', nargs='?', default='http://127.0.0.1:3000/')
    parser.add_argument('--chromium')
    args = parser.parse_args()
    with sync_playwright() as pw, pw.chromium.launch(executable_path=args.chromium) as browser:
        page = browser.new_page(locale='de-DE', viewport={'width': 1440, 'height': 920}, reduced_motion='reduce')
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.set_default_timeout(8000)
        page.goto(args.url)
        regions(page)
        sections(page)
        outlines(page)
        replace(page)
        assert not errors, errors[:2]
