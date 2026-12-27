"""Review a local visit list offline, omit a title and clear it on exit."""
import argparse
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright
from detours import talk
from navigator import prepare


def exercise(browser, url):
    with browser.new_context(reduced_motion='reduce', service_workers='block') as context:
        context.set_default_timeout(7000)
        page = context.new_page()
        errors, traffic = [], []
        page.on('pageerror', lambda error: errors.append(str(error)))
        origin = urlsplit(url).netloc

        def check(request):
            target = urlsplit(request.url)
            if target.scheme in ('http', 'https') and (target.netloc != origin or request.method != 'GET'):
                traffic.append((request.method, request.url))

        context.on('request', check)
        deck = talk()
        prepare(page, url, deck)
        page.click('#present')
        context.set_offline(True)
        page.keyboard.press('ArrowRight')
        page.keyboard.press('ArrowRight')
        page.keyboard.press('ArrowRight')
        expect(page.locator('#presentation-progress')).to_have_text('2 / 4')
        page.click('#presenter-toggle')
        summary = page.locator('#recap-tools summary')
        summary.press('Space')
        expect(page.locator('#recap-visits')).to_be_visible()
        expect(page.locator('#presentation-progress')).to_have_text('2 / 4')
        summary.press('Space')
        expect(page.locator('#recap-visits')).to_be_hidden()
        autoplay = page.locator('.auto-toggle')
        autoplay.click()
        expect(autoplay).to_have_attribute('aria-pressed', 'true')
        summary.click()
        expect(autoplay).to_have_attribute('aria-pressed', 'false')
        rows = page.locator('#recap-visits label')
        expect(rows).to_have_text(['Idea 1', deck['story'][1]['title']])
        expect(page.locator('#recap-visits img')).to_have_count(0)
        choices = page.locator('#recap-visits input')
        choices.last.uncheck()
        choices.first.uncheck()
        expect(page.locator('#recap-download')).to_be_disabled()
        choices.first.check()
        page.click('#presenter-toggle')
        page.keyboard.press('ArrowLeft')
        page.click('#presenter-toggle')
        expect(rows).to_have_text(['Idea 1', deck['story'][1]['title'], 'Idea 1'])
        expect(choices.nth(1)).not_to_be_checked()
        with page.expect_download() as downloaded:
            page.click('#recap-download')
        assert downloaded.value.path().read_text() == '1. Idea 1\n2. Idea 1\n'
        page.click('#exit-presentation')
        expect(rows).to_have_count(0)
        assert not traffic and not errors, (traffic, errors)
        print('PASS Offline recap includes only selected public titles and clears on exit')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url', nargs='?', default='http://127.0.0.1:3000/')
    parser.add_argument('--chromium')
    args = parser.parse_args()
    with sync_playwright() as pw, pw.chromium.launch(executable_path=args.chromium) as browser:
        exercise(browser, args.url)
