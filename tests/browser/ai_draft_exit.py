"""Protect unreleased slide drafts across playback and accidental dismissal."""
import argparse

from playwright.sync_api import expect, sync_playwright
from chapters import save


OUTLINE = """Schulweg im April
  18 von 30 zu Fuß
Schulweg im Mai
  24 von 30 zu Fuß
Offene Frage
  Sollen wir weiterzählen?"""


def discard(page, *, escape=False, accept=True):
    prompts = []

    def respond(dialog):
        prompts.append((dialog.type, dialog.message))
        if accept:
            dialog.accept()
        else:
            dialog.dismiss()

    page.once('dialog', respond)
    if escape:
        page.keyboard.press('Escape')
    else:
        page.click('#ai-close')
    german = page.locator('html').get_attribute('lang') == 'de'
    assert prompts == [('confirm', 'Geänderten Folienentwurf verwerfen?' if german
                        else 'Discard the edited slide draft?')], prompts
    expect(page.locator('#orbit-ai')).to_have_count(0 if accept else 1)


def exercise(browser, url):
    for locale in ('de-DE', 'en-US'):
        with browser.new_context(locale=locale, service_workers='block') as context:
            page = context.new_page()
            page.goto(url)
            expect(page.locator('#deck-name')).to_be_enabled()
            original = save(page)
            context.set_offline(True)
            page.click('#open-ai')
            page.click('#ai-from-outline')
            page.fill('#ai-source', OUTLINE)
            discard(page, accept=False)
            expect(page.locator('#ai-source')).to_have_value(OUTLINE)
            page.click('#ai-next')
            play = page.locator('#ai-play-draft')
            play.press('Enter')
            expect(page.locator('#ai-draft-player')).to_be_visible()
            # Focus can be away from the stop control when Escape is pressed.
            page.locator('#ai-back').focus()
            page.keyboard.press('Escape')
            expect(page.locator('#ai-draft-player')).to_be_hidden()
            expect(play).to_be_focused()
            expect(page.locator('#ai-result')).to_have_value(OUTLINE)
            play.click()
            expect(page.locator('#ai-draft-player')).to_be_visible()
            play.click()
            expect(page.locator('#ai-draft-player')).to_be_hidden()
            edited = OUTLINE.replace('Offene Frage', 'Frage ans Publikum')
            page.fill('#ai-result', edited)
            discard(page, escape=True, accept=False)
            expect(page.locator('#ai-result')).to_have_value(edited)
            page.click('#ai-back')
            expect(page.locator('#ai-source')).to_have_value(edited)
            discard(page)
            assert save(page) == original

            page.click('#open-ai')
            page.click('#ai-from-outline')
            expect(page.locator('#ai-source')).to_have_value('')
            page.click('#ai-load-sample')
            page.click('#ai-next')
            page.click('#ai-notes-panel > summary')
            page.fill('#ai-notes', 'Unpublished speaker notes')
            discard(page, accept=False)
            expect(page.locator('#ai-notes')).to_have_value('Unpublished speaker notes')
            discard(page, escape=True)
            assert save(page) == original
            print('PASS Escape stops playback, edited slides require confirmation and the original survives', locale)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url', nargs='?', default='http://127.0.0.1:3000/')
    parser.add_argument('--chromium')
    args = parser.parse_args()
    with sync_playwright() as pw, pw.chromium.launch(executable_path=args.chromium) as browser:
        exercise(browser, args.url)
