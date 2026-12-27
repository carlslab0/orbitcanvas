"""Review localized suggestions and apply a named route with fixed offline replies."""
import argparse
import json

from playwright.sync_api import expect, sync_playwright
from ai_editor import load
from chapters import save
from publish import fixture


def manual(page, task):
    page.click('#open-ai')
    page.select_option('#ai-task-list', task)
    if not page.is_checked('#ai-manual'):
        page.click('#ai-providers > summary')
        page.check('#ai-manual')
    page.fill('#ai-text', 'Keep the main point.')


def review(page, answer):
    page.click('#ai-next')
    page.fill('#ai-paste', answer)
    page.click('#ai-next')
    expect(page.locator('#ai-review')).to_be_visible()


def exercise(browser, url):
    for locale in ('de-DE', 'en-US'):
        with browser.new_context(locale=locale, service_workers='block') as context:
            german = locale == 'de-DE'
            page = context.new_page()
            page.goto(url)
            load(page, fixture())
            original = save(page)
            context.set_offline(True)
            title = page.locator('#ai-result-title')
            manual(page, 'rewrite')
            review(page, 'Main point.')
            expect(title).to_have_text('Überarbeitung prüfen' if german else 'Review your rewrite')
            page.click('#ai-close')

            manual(page, 'revise')
            page.click('#ai-next')
            page.click('#ai-next')
            fields = json.loads(page.input_value('#ai-clipboard').splitlines()[-1])
            assert len(fields) >= 2
            page.fill('#ai-paste', json.dumps([[key, text + '!'] for key, text in fields]))
            page.click('#ai-next')
            expect(title).to_have_text('Änderungen prüfen' if german else 'Review revisions')
            page.click('#ai-close')

            manual(page, 'animate')
            review(page, '{"stop1":{"animation":"none","camera":"cut"}}')
            expect(title).to_have_text('Animation prüfen' if german else 'Review animation')
            page.click('#ai-close')
            assert save(page) == original

            manual(page, 'route')
            # Model output language must not override localized interface defaults.
            page.select_option('#ai-language', 'en' if german else 'de')
            name = page.locator('#ai-name')
            for minutes in (1, 3):
                page.select_option('#ai-time', str(minutes))
                review(page, '1 | Explain the main point.')
                expect(name).to_have_value(str(minutes) + ('-Minuten-Vortrag' if german else '-minute talk'))
                expect(page.locator('#ai-route li')).to_contain_text(f'{minutes * 60}s')
                if minutes == 1:
                    page.click('#ai-back')
                    page.click('#ai-back')
            custom = 'Workshop – April'
            name.fill(custom)
            page.click('#ai-back')
            page.click('#ai-next')
            expect(name).to_have_value(custom)
            page.click('#ai-next')
            expect(page.locator('#orbit-ai')).to_have_count(0)
            deck = save(page)
            assert next(row for row in deck['routes'] if row['id'] == deck['activeRouteId'])['name'] == custom
            assert deck['story'][0]['notes'] == '[180s] Explain the main point.'
            print('PASS Review labels, one- and three-minute defaults and edited route name', locale)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url', nargs='?', default='http://127.0.0.1:3000/')
    parser.add_argument('--chromium')
    args = parser.parse_args()
    with sync_playwright() as pw, pw.chromium.launch(executable_path=args.chromium) as browser:
        exercise(browser, args.url)
