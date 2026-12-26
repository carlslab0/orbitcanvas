"""Original source disclosure, cancellation and audience HTML on desktop and phones."""
import argparse
import base64
import json
from playwright.sync_api import sync_playwright, expect
from media_trim import silence
from publish import fixture, SECRET
from sharing_e2e import share


def exercise(browser, url):
    context = browser.new_context(viewport=dict(width=1280, height=720))
    errors, downloads, uploads = [], [], []
    page = context.new_page()
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('download', downloads.append)
    page.on('request', lambda request: request.method == 'POST' and uploads.append(request.url))
    page.set_default_timeout(7000)
    page.goto(url)
    expect(page.locator('#deck-name')).to_be_enabled()
    page.click('#file-toggle')
    expect(page.locator('#export-html')).to_contain_text('no notes or comments')
    with page.expect_download():
        page.click('#export-html')
    expect(page.locator('#export-dialog')).to_have_count(0)
    assert len(downloads) == 1

    deck = fixture()
    image = page.evaluate("document.createElement('canvas').toDataURL()")
    clip = 'data:audio/wav;base64,' + base64.b64encode(silence()).decode()
    deck['frames'][0]['items'].extend([
        dict(id='pic', type='image', x=40, y=50, w=120, h=90, zoom=150, src=image),
        dict(id='sound', type='audio', x=200, y=50, w=180, h=60, clipEnd=1, src=clip),
    ])
    deck['frames'][2]['backdrop'] = dict(kind='photo', src=image)
    deck['story'].pop()  # A frame outside the route still travels with the presentation.
    page.set_input_files('#import-file', dict(name='private.orbit.json', mimeType='application/json',
                                              buffer=json.dumps(deck).encode()))
    expect(page.locator('#deck-name')).to_have_value(deck['title'])

    def verify(warning):
        expect(warning).to_be_visible()
        for part in ('1 cropped or masked image', '1 background photo', '1 trimmed clip', 'Replace sensitive files'):
            expect(warning).to_contain_text(part)

    for width, height in [(320, 640), (640, 320), (1280, 720)]:
        page.set_viewport_size(dict(width=width, height=height))
        if not url.startswith('file:'):
            share(page)
            verify(page.locator('#share-start .share-media'))
            page.click('#share-cancel')
            expect(page.locator('#sharing-dialog')).to_be_hidden()
            assert not uploads
        page.click('#file-toggle')
        page.click('#export-html')
        expect(page.locator('#export-format')).to_have_value('html')
        expect(page.locator('#export-notes')).to_contain_text('Local deck')
        expect(page.locator('#export-notes')).to_contain_text('Speaker notes and comments stay private')
        verify(page.locator('#export-originals'))
        for control in ('#export-save', '#export-dismiss', '#export-originals'):
            expect(page.locator(control)).to_be_in_viewport()
        assert page.locator('#export-dialog').evaluate('el => el.scrollWidth <= el.clientWidth + 1')
        page.click('#export-dismiss')
        expect(page.locator('#export-dialog')).to_have_count(0)
        assert len(downloads) == 1
    page.click('#open-export')
    expect(page.locator('#export-originals')).to_be_hidden()
    page.select_option('#export-format', 'html')
    verify(page.locator('#export-originals'))
    page.select_option('#export-format', 'pdf')
    expect(page.locator('#export-originals')).to_be_hidden()
    page.select_option('#export-format', 'html')
    with page.expect_download() as downloaded:
        page.click('#export-save')
    html = downloaded.value.path().read_text()
    assert SECRET not in html and image in html and clip in html
    assert len(downloads) == 2 and not uploads and not errors, (uploads, errors)
    print('PASS Quick and full HTML export, source counts, cancellation, private notes and retained bytes')
    context.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url', nargs='?', default='http://127.0.0.1:3000/')
    parser.add_argument('--engine', choices=['chromium', 'firefox', 'webkit'], default='chromium')
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = getattr(pw, args.engine).launch()
        exercise(browser, args.url)
        browser.close()
