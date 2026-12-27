"""Add a local photo to an offline sample, remix it and check the saved native image."""
import argparse
import base64
import json

from playwright.sync_api import expect, sync_playwright

from ai_cloud import mock_openrouter
from ai_editor import load
from ai_history import enable_history, history
from ai_looks import sample
from chapters import save
from publish import fixture


PRIVATE = 'private-camera-roll-482'
ALT = 'A blue tram window against the night sky'


def add_photo(page):
    png = page.evaluate("""() => {
        const c = document.createElement('canvas');
        c.width = 64; c.height = 32;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#164987';
        ctx.fillRect(0, 0, 64, 32);
        ctx.fillStyle = '#87caff';
        ctx.fillRect(12, 8, 40, 16);
        return c.toDataURL().split(',')[1];
    }""")
    with page.expect_file_chooser() as picker:
        page.click('#ai-photo-add')
    assert picker.value.element.get_attribute('id') == 'ai-photo-file'
    picker.value.set_files(dict(name=PRIVATE + '.png', mimeType='image/png', buffer=base64.b64decode(png)))
    preview = page.locator('#ai-preview .item-image img')
    expect(preview).to_be_visible()
    src = preview.get_attribute('src')
    assert src.startswith('data:image/jpeg;base64,')
    jpeg = base64.b64decode(src.split(',')[1])
    assert jpeg.startswith(b'\xff\xd8\xff') and PRIVATE.encode() not in jpeg
    assert preview.evaluate('async img => { await img.decode(); return img.naturalWidth === 2 * img.naturalHeight; }')
    assert PRIVATE not in page.input_value('#ai-image-alt')
    return src


def cancel_import(page):
    # Hold the browser's image decode until after cancellation.
    page.evaluate("""() => {
        const original = Blob.prototype.arrayBuffer;
        Blob.prototype.arrayBuffer = async function() {
            Blob.prototype.arrayBuffer = original;
            await new Promise(resolve => { window.resumeRead = resolve });
            return original.call(this);
        };
    }""")
    page.set_input_files('#ai-photo-file', dict(name='example.png', mimeType='image/png', buffer=b'bad'))
    expect(page.locator('#ai-back')).to_have_text('Stop import')
    expect(page.locator('#ai-next')).to_be_hidden()
    page.click('#ai-back')
    page.evaluate('resumeRead()')
    expect(page.locator('#ai-status')).to_have_text('Photo import stopped.')
    expect(page.locator('#ai-error')).to_be_empty()
    expect(page.locator('#ai-next')).to_be_visible()


def edit_photo(page):
    preview = page.locator('#ai-preview .item-image img')
    original = add_photo(page)
    page.set_input_files('#ai-photo-file', dict(name='spoof.png', mimeType='image/png', buffer=b'<svg/>'))
    expect(page.locator('#ai-error')).to_contain_text('JPEG, PNG or WebP')
    expect(preview).to_have_attribute('src', original)
    page.click('#ai-image-remove')
    expect(preview).to_have_count(0)
    src = add_photo(page)
    page.fill('#ai-image-alt', ALT)
    page.select_option('#ai-photo-frame', 'fit')
    expect(preview).to_have_css('object-fit', 'contain')
    page.select_option('#ai-photo-frame', 'fill')
    expect(preview).to_have_css('object-fit', 'cover')
    page.select_option('#ai-photo-frame', 'arch')
    expect(page.locator('#ai-preview [data-photo-mask="arch"] img')).to_have_attribute('src', src)
    page.select_option('#ai-photo-frame', 'circle')
    page.click('#ai-compare-looks')
    cards = page.locator('#ai-alternative-list button')
    expect(cards).to_have_count(4)
    for card in cards.all():
        expect(card.locator('[data-photo-mask="oval"] img')).to_have_attribute('src', src)
    page.locator('#ai-alternative-list button[aria-pressed=false]').first.click()
    page.click('#ai-compare-mode input[value=slide] + span')
    for action in ('#ai-alternative-list button[aria-pressed=false]', '#ai-remix-deck'):
        page.click(action)
        expect(preview).to_have_attribute('src', src)
        expect(preview).to_have_attribute('alt', ALT)
        expect(page.locator('#ai-photo-frame')).to_have_value('circle')
    return src


def exercise(browser, url):
    with browser.new_context(locale='en-US', service_workers='block', reduced_motion='reduce',
                             viewport=dict(width=1366, height=820)) as context:
        context.set_default_timeout(6500)
        mock = mock_openrouter(context, url)
        page = context.new_page()
        page.on('pageerror', lambda error: mock.errors.append(str(error)))
        page.goto(url)
        load(page, fixture())
        original = save(page)
        context.set_offline(True)
        page.click('#open-ai')
        enable_history(page)
        sample(page)
        cancel_import(page)
        src = edit_photo(page)
        page.click('#ai-notes-panel summary')
        page.fill('#ai-notes', 'Wait until the door opens.')
        page.click('#ai-back')
        page.click('#ai-next')
        expect(page.locator('#ai-preview .item-image img')).to_have_attribute('src', src)
        expect(page.locator('#ai-undo-look')).to_be_enabled()
        page.click('#ai-undo-look')
        page.click('#ai-back')
        outline = page.input_value('#ai-source')
        page.fill('#ai-source', outline + '\n# Empty chapter')
        page.click('#ai-next')
        expect(page.locator('#ai-error')).to_contain_text('Add a slide')
        page.fill('#ai-source', outline.replace('The last tram', 'Our last tram'))
        page.select_option('#ai-offline-theme', 'Plum')
        page.select_option('#ai-offline-direction', 'editorial')
        page.click('#ai-next')
        expect(page.locator('#ai-theme')).to_have_value('Plum')
        expect(page.locator('#ai-look')).to_have_value('editorial')
        expect(page.locator('#ai-preview .item-image img')).to_have_attribute('src', src)
        expect(page.locator('#ai-image-alt')).to_have_value(ALT)
        expect(page.locator('#ai-photo-frame')).to_have_value('circle')
        expect(page.locator('#ai-notes')).to_have_value('Wait until the door opens.')
        assert not history(page)
        page.select_option('#ai-delivery', 'slides')
        page.select_option('#ai-destination', 'current')
        page.click('#ai-next')
        page.click('#chapters-apply')
        approved = save(page)
        slides = approved['frames'][-5:]
        image, = [item for slide in slides for item in slide['items'] if item['type'] == 'image']
        assert slides[0]['title'] == 'Our last tram'
        assert image in slides[0]['items'] and image['src'] == src and image['text'] == ALT
        assert image['mask'] == 'oval' and image['w'] == image['h'] > 0
        assert PRIVATE not in json.dumps(approved)
        page.click('#undo')
        assert save(page) == original
        assert not history(page)
        assert not mock.requests and not mock.auth and not mock.exchanges
        assert not mock.errors, mock.errors
        print('PASS Offline draft photo, remove, framing, compare, remix, apply and undo')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url', nargs='?', default='http://127.0.0.1:3000/')
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        exercise(browser, args.url)
        browser.close()
