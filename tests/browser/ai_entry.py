"""Entry to styled offline drafts, separate from the plain chapter planner."""
import argparse
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


def exercise(browser, url):
    for locale, width, button, preview in (
        ('de-DE', 320, 'Offline gestalten', 'Offline-Vorschau'),
        ('en-US', 1280, 'Design offline', 'Preview offline'),
    ):
        with browser.new_context(viewport=dict(width=width, height=740), locale=locale) as context:
            page = context.new_page()
            page.set_default_timeout(6000)
            page.goto(url)
            welcome = page.locator('#welcome')
            expect(welcome).to_be_visible()
            assert welcome.evaluate('e => e.scrollWidth <= e.clientWidth')
            entry = welcome.get_by_role('button', name=button)
            title = page.input_value('#deck-name')
            external = []
            origin = urlsplit(url).netloc

            def check_origin(request):
                dest = urlsplit(request.url)
                if dest.scheme in ('http', 'https') and dest.netloc != origin:
                    external.append(dest.netloc)

            context.on('request', check_origin)
            context.set_offline(True)
            entry.press('Enter')
            expect(page.locator('#ai-source')).to_be_focused()
            expect(page.locator('#ai-next')).to_have_text(preview)
            expect(page.locator('#ai-account-bar')).to_be_hidden()
            page.click('#ai-load-sample')
            page.click('#ai-next')
            expect(page.locator('#ai-preview .frame')).to_be_visible()
            expect(page.locator('#ai-draft-checks summary')).to_be_in_viewport()
            expect(page.locator('#ai-account-bar')).to_be_hidden()
            page.keyboard.press('Escape')
            expect(entry).to_be_focused()
            expect(page.locator('#deck-name')).to_have_value(title)
            page.click('#welcome-outline')
            expect(page.locator('#chapters-text')).to_be_visible()
            page.keyboard.press('Escape')
            page.click('#welcome-dismiss')
            page.click('#file-toggle')
            page.locator('#file-menu').get_by_role('button', name=button).click()
            expect(page.locator('#ai-source')).to_be_focused()
            expect(page.locator('#ai-source')).to_have_value('')
            expect(page.locator('#ai-back')).to_have_text('Orbit KI' if locale == 'de-DE' else 'Orbit AI')
            page.click('#ai-back')
            expect(page.locator('#ai-from-outline')).to_be_focused()
            expect(page.locator('#ai-billing')).to_be_visible()
            expect(page.locator('#ai-router-model')).to_be_hidden()
            options = page.locator('#ai-model-options summary')
            expect(options).to_contain_text('Textmodell' if locale == 'de-DE' else 'Text model')
            options.press('Enter')
            expect(page.locator('#ai-router-model')).to_be_visible()
            page.fill('#ai-router-model', 'example/' + 'a' * 100)
            options.press('Enter')
            expect(page.locator('#ai-model-name')).to_contain_text('example/')
            assert page.locator('#ai-scroll').evaluate('e => e.scrollWidth <= e.clientWidth + 1')
            page.keyboard.press('Escape')
            expect(page.locator('#file-toggle')).to_be_focused()
            page.locator('#file-toggle').blur()
            page.keyboard.press('/')
            page.fill('#editor-search-query', button)
            page.keyboard.press('Enter')
            expect(page.locator('#ai-source')).to_be_focused()
            page.keyboard.press('Escape')
            expect(page.locator('#find-tools')).to_be_focused()
            assert not external, external
            print('PASS Offline draft, plain outline, keyboard return and File menu', locale, width)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url', nargs='?', default='http://127.0.0.1:3000/')
    parser.add_argument('--chromium')
    args = parser.parse_args()
    with sync_playwright() as pw:
        with pw.chromium.launch(executable_path=args.chromium) as browser:
            exercise(browser, args.url)
