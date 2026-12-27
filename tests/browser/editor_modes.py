"""Exercise both starts, a mixed camera path and per-project editor preferences."""
import argparse
import json
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

from frame_sets import download


def mode(page, view):
    expect(page.locator('body')).to_have_attribute('data-editor-view', view)
    for name in ('map', 'slides'):
        expect(page.locator('#view-' + name)).to_have_attribute('aria-pressed', str(name == view).lower())
    active = page.locator('#view-' + view)
    expect(active).to_have_css('background-color', 'rgb(0, 116, 107)' if view == 'map' else 'rgb(84, 60, 218)')
    expect(page.locator('#slide-tools')).to_be_visible(visible=view == 'slides')
    expect(page.locator('#draw-view')).to_be_visible(visible=view == 'map')


def reload_in(page, view):
    page.reload()
    expect(page.locator('#deck-name')).to_be_enabled()
    expect(page.locator('#start-canvas')).to_be_hidden()
    mode(page, view)


def slide(frame, stop):
    assert not frame.get('free') and (frame['w'], frame['h']) == (960, 540)
    assert stop['target'] == {'type': 'frame', 'frameId': frame['id']}
    assert stop['transition']['travel'] == 'cut'


def run(browser, url):
    with browser.new_context(locale='en-US', viewport=dict(width=1440, height=900),
                             reduced_motion='reduce') as context:
        page = context.new_page()
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.set_default_timeout(7000)
        page.goto(urlsplit(url)._replace(query='new=1', fragment='').geturl())
        page.click('#start-canvas')
        mode(page, 'map')
        expect(page.locator('#blank-guide')).to_be_visible()
        page.click('#view-slides')
        expect(page.locator('#slide-preview')).to_be_visible()
        expect(page.locator('#slide-first')).to_be_visible()
        page.click('#view-map')
        blank = download(page)
        assert blank['frames'] == blank['story'] == []

        page.click('#add-shape')
        for _ in range(2):
            page.click('#zoom-in')
            page.click('#draw-view')
            page.click('#use-current-region')
            page.click('#save-region')
        free = download(page)
        assert len(free['frames']) == 1 and free['frames'][0]['free']
        assert [s['target']['type'] for s in free['story']] == ['canvas', 'region', 'region']
        assert free['story'][1]['target']['rect'] != free['story'][2]['target']['rect']
        print('PASS Empty canvas and two camera regions without creating a slide')

        # Insert between visits in a section, not at the end of the project.
        free['title'] = 'Mixed path'
        free['story'] = [dict(type='section', id='trip', title='Trip', children=free['story'])]
        page.set_input_files('#import-file', dict(name='trip.orbit', mimeType='application/json',
                                                  buffer=json.dumps(free).encode()))
        expect(page.locator('#deck-name')).to_have_value('Mixed path')
        mode(page, 'map')
        page.locator('#story-list .story-row:not(.story-section) .story-select').nth(1).click()
        before = download(page)
        page.click('#view-slides')
        mode(page, 'slides')
        expect(page.locator('#slide-preview')).to_be_visible()
        expect(page.locator('#slide-position')).to_have_text('2 / 3')
        assert download(page) == before
        page.click('#slide-first')
        expect(page.locator('#slide-preview')).to_be_hidden()
        expect(page.locator('#slide-position')).to_have_text('3 / 4')
        mixed = download(page)
        assert len(mixed['story']) == 1 and len(mixed['frames']) == 2
        visits = mixed['story'][0]['children']
        slide(next(f for f in mixed['frames'] if not f.get('free')), visits[2])
        assert visits[:2] + visits[3:] == before['story'][0]['children']
        for _ in range(5):
            page.click('#view-map')
            page.click('#view-slides')
        assert download(page) == mixed
        page.click('#undo')
        assert download(page) == before
        page.click('#redo')
        assert download(page) == mixed
        # A mixed deck defaults to Canvas, so this must restore an explicit choice.
        reload_in(page, 'slides')
        assert download(page) == mixed
        print('PASS Mixed section insertion, ten switches, undo, redo and reload')

        page.click('#file-toggle')
        page.click('#new-deck')
        page.click('#start-slides')
        expect(page.locator('#deck-name')).not_to_have_value('Mixed path')
        mode(page, 'slides')
        expect(page.locator('#story-list .story-text strong')).to_have_text('Slide 1')
        first = download(page)
        assert len(first['frames']) == len(first['story']) == 1
        assert first['frames'][0]['items'] == []
        slide(first['frames'][0], first['story'][0])
        page.click('#new-frame')
        pair = download(page)
        assert len(pair['frames']) == len(pair['story']) == 2
        assert pair['story'][0] == first['story'][0]
        slide(pair['frames'][1], pair['story'][1])
        page.click('#view-map')
        mode(page, 'map')
        expect(page.locator('#viewport .frame:visible')).to_have_count(2)
        reload_in(page, 'map')
        assert download(page) == pair
        assert not errors, errors
        print('PASS File → New, blank 16:9 slides, cuts and saved Canvas preference')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url', nargs='?', default='http://127.0.0.1:3000/')
    parser.add_argument('--engine', choices=('chromium', 'firefox', 'webkit'), default='chromium')
    parser.add_argument('--chromium', help='Path to an installed Chrome or Chromium executable')
    args = parser.parse_args()
    with sync_playwright() as pw:
        executable = args.chromium if args.engine == 'chromium' else None
        with getattr(pw, args.engine).launch(executable_path=executable) as browser:
            run(browser, args.url)
