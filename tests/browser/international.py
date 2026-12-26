"""Reduced motion, mixed RTL text, Latin overflow, and simulated composition."""
import argparse
import json
from playwright.sync_api import sync_playwright, expect
from frame_sets import download
from publish import fixture


def compose(locator, text):
    locator.fill(text)
    locator.dispatch_event('compositionstart')
    locator.evaluate("""node => node.dispatchEvent(new KeyboardEvent('keydown', {
        key:'Enter', bubbles:true, cancelable:true, isComposing:true, keyCode:229
    }))""")
    expect(locator).to_be_focused()
    locator.dispatch_event('compositionend', {'data':text})
    locator.press('Enter')


def run(browser, url):
    with browser.new_context(reduced_motion='reduce', viewport=dict(width=1280,height=720)) as ctx:
        page = ctx.new_page()
        page.set_default_timeout(8500)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(url)
        deck = fixture()
        deck['frames'][0]['title'] = 'ميزانية المشروع 2026'
        deck['frames'][0]['items'][0]['text'] = 'סיכום 2026'
        deck['frames'][1]['title'] = 'Quartalsgeschäftsentwicklungsbericht ' * 4
        page.set_input_files('#import-file', dict(name='languages.orbit.json', mimeType='application/json',
                                                  buffer=json.dumps(deck, ensure_ascii=False).encode()))
        expect(page.locator('#deck-name')).to_have_value(deck['title'])
        compose(page.locator('#deck-name'), '会議資料')
        expect(page.locator('#world .frame-title').first).to_have_css('direction','rtl')
        expect(page.locator('#world .item-text').first).to_have_css('direction','rtl')
        page.click('#check-now')
        expect(page.locator('.checks-row').filter(has_text='Clipped title').first).to_be_visible()
        page.keyboard.press('Escape')
        page.locator('#world .frame-title').first.dblclick()
        compose(page.locator('#inline-heading'), 'أهداف الربع الأول')
        project = download(page)
        assert project['title'] == '会議資料' and project['frames'][0]['title'] == 'أهداف الربع الأول'
        page.click('#present')
        expect(page.locator('#presentation-world .frame-title').first).to_have_css('direction','rtl')
        page.keyboard.press('ArrowRight')
        expect(page.locator('#presentation-world .item-text').first).to_have_css('direction','rtl')
        page.keyboard.press('Escape')
        # 640 CSS pixels approximates the space available at 200% browser zoom.
        for width, height in [(640,360),(390,844),(768,1024),(1920,1080)]:
            page.set_viewport_size(dict(width=width,height=height))
            page.wait_for_timeout(120)
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1'), width
        assert not errors, errors
        print('PASS RTL heading and text, composition key guards, German clipping, reduced motion and four viewport sizes')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url')
    parser.add_argument('--engine', default='chromium')
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = getattr(pw, args.engine).launch()
        run(browser, args.url)
        browser.close()
