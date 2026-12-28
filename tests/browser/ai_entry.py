"""Entry to styled offline drafts, separate from the plain chapter planner."""
import argparse
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

from ai_editor_cloud import select


def create_slides(page, locale):
    german = locale.startswith('de')
    local = page.locator('#ai-from-outline')
    customize = page.locator('#ai-customize > summary')
    for width, height in ((1280, 720), (390, 844)):
        page.set_viewport_size(dict(width=width, height=height))
        page.click('#open-ai')
        expect(page.locator('#ai-provider-name')).to_have_text('Auf diesem Gerät' if german else 'On this device')
        expect(page.locator('input[name=ai-mode]').first).to_have_value('device')
        expect(page.locator('input[name=ai-mode]').first).to_be_checked()
        expect(page.locator('#ai-cloud')).to_be_hidden()
        expect(page.locator('#ai-generation-notice')).to_be_hidden()
        expect(page.locator('#ai-device')).to_be_visible()
        expect(page.locator('#ai-count')).to_have_value('5')
        expect(page.locator('#ai-language')).to_have_value('de' if german else 'en')
        expect(local).to_contain_text('ohne Konto' if german else 'without an account')
        expect(customize).to_have_text('Gestaltung anpassen' if german else 'Customize design')
        expect(page.locator('#ai-looks')).to_be_hidden()
        for field in ('text', 'count', 'language', 'from-outline'):
            expect(page.locator('#ai-' + field)).to_be_in_viewport(ratio=0.99)
        # Online generation and its cost disclosure appear only after opting in.
        select(page, 'mode', 'cloud')
        expect(page.locator('#ai-provider-name')).to_have_text('OpenRouter')
        expect(page.locator('#ai-switch-account')).to_be_hidden()
        if width == 390:
            notice = page.locator('#ai-generation-notice')
            expect(notice).to_be_in_viewport(ratio=0.99)
            expect(notice).to_contain_text('Guthaben' if german else 'credits')
            expect(notice).to_contain_text('OpenRouter')
        else:
            expect(page.locator('#ai-billing')).to_be_in_viewport(ratio=0.99)
            expect(page.locator('#ai-scope')).to_be_in_viewport(ratio=0.99)
        select(page, 'mode', 'device')
        page.focus('#ai-text')
        for selector in ('#ai-count', '#ai-language', '#ai-source-only', '#ai-data > summary',
                         '#ai-from-outline', '#ai-customize > summary'):
            page.keyboard.press('Tab')
            expect(page.locator(selector)).to_be_focused()
        customize.press('Enter')
        for selector in ('#ai-looks', '#ai-create-narrative', '#ai-create-creativity'):
            expect(page.locator(selector)).to_be_visible()
        customize.press('Enter')
        if width == 390:
            local.press('Enter')
            source = 'April\nMai\nJuni\nJuli\nAugust'
            page.fill('#ai-source', source)
            page.click('#ai-next')
            expect(page.locator('#ai-preview .frame')).to_be_visible()
            expect(page.locator('#ai-result')).to_have_value(source)
            expect(page.locator('#ai-account-bar')).to_be_hidden()
        else:
            page.keyboard.press('Escape')
    print('PASS', locale, 'first draft, mobile tab order and offline five-slide preview')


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
            expect(page.locator('#ai-provider-name')).to_have_text('Auf diesem Gerät' if locale == 'de-DE' else 'On this device')
            expect(page.locator('#ai-cloud')).to_be_hidden()
            select(page, 'mode', 'cloud')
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
            select(page, 'mode', 'device')
            page.keyboard.press('Escape')
            expect(page.locator('#file-toggle')).to_be_focused()
            page.locator('#file-toggle').blur()
            page.keyboard.press('/')
            page.fill('#editor-search-query', button)
            page.keyboard.press('Enter')
            expect(page.locator('#ai-source')).to_be_focused()
            page.keyboard.press('Escape')
            expect(page.locator('#find-tools')).to_be_focused()
            create_slides(page, locale)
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
