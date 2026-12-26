"""Verify that cached editor assets do not imply that every embedded file plays."""
import argparse
import json
from playwright.sync_api import sync_playwright, expect
from publish import fixture


def run(browser, url):
    with browser.new_context() as context:
        page = context.new_page()
        page.set_default_timeout(10000)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(url)
        page.click('#check-now')
        status = page.locator('.checks-resources')
        expect(status).to_contain_text('Local fonts and media checked')
        page.keyboard.press('Escape')
        project = fixture()
        items = project['frames'][0]['items']
        for i, (kind, mime) in enumerate([('image', 'image/png'), ('video', 'video/mp4'), ('audio', 'audio/wav')]):
            items.append(dict(id='broken'+str(i), type=kind, text='Damaged asset', x=40, y=40, w=160, h=90,
                              src='data:'+mime+';base64,AAAA'))
        items[0]['fontFamily'] = 'Georgia'
        page.evaluate("""() => {
          window.FontFace = class { load() { throw Error('local font unavailable'); } };
          HTMLMediaElement.prototype.play = () => { throw Error('unexpected playback'); };
        }""")
        page.locator('#import-file').set_input_files(dict(name='fixture.orbit.json', mimeType='application/json',
                                                           buffer=json.dumps(project).encode()))
        expect(page.locator('#deck-name')).to_have_value(project['title'])
        context.set_offline(True)
        page.click('#check-now')
        expect(status).to_contain_text('needs review · 4 issues', timeout=15000)
        page.locator('.checks-filter button').nth(2).click()
        for phrase in ['Check embedded audio', 'Check embedded image', 'Check embedded video', 'Check font · Georgia']:
            expect(page.locator('.checks-row').filter(has_text=phrase)).to_have_count(1)
        page.locator('.checks-row').filter(has_text='Check embedded video').click()
        expect(page.locator('#deck-checks')).to_have_count(0)
        assert not errors, errors
        print('PASS Offline resource checks for invalid image, audio, video and unavailable local font')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url')
    parser.add_argument('--engine', default='chromium')
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = getattr(pw, args.engine).launch()
        run(browser, args.url)
        browser.close()
