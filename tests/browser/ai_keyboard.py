"""Review long Ask Orbit answers using only the keyboard, without a provider."""
import argparse

from playwright.sync_api import expect, sync_playwright
from ai_editor import MODEL, open_ai, reply


QUESTION = 'How do I export a presentation as PDF?'
ANSWER = '\n'.join(f'Schritt {n}. Bearbeite die Präsentation.' for n in range(1, 91))


def check_answer(page):
    heading = page.locator('#ai-result-title')
    expect(heading).to_be_focused()
    expect(heading).to_be_in_viewport()
    assert page.inner_text('#ai-answer') == ANSWER
    assert page.eval_on_selector('#ai-scroll', 'el => el.scrollTop') == 0
    page.keyboard.press('PageDown')
    page.wait_for_function("document.querySelector('#ai-scroll').scrollTop > 200")
    for _ in range(6):
        page.keyboard.press('PageDown')
    page.wait_for_function("""() => {
        const area = document.querySelector('#ai-scroll');
        return area.scrollTop + area.clientHeight >= area.scrollHeight - 1;
    }""")
    for _ in range(6):
        page.keyboard.press('PageUp')
    page.wait_for_function("document.querySelector('#ai-scroll').scrollTop === 0")
    page.keyboard.press('Tab')
    expect(page.locator('#ai-help-matches summary').first).to_be_focused()
    for _ in range(10):
        page.keyboard.press('Tab')
        if page.locator('#ai-back:focus').count():
            break
    expect(page.locator('#ai-back')).to_be_focused()
    page.keyboard.press('Tab')
    expect(page.locator('#ai-next')).to_be_focused()
    page.keyboard.press('Enter')
    expect(page.locator('#orbit-ai')).to_have_count(0)


def exercise(browser, url):
    for locale in ('de-DE', 'en-US'):
        with browser.new_context(locale=locale, service_workers='block', viewport=dict(width=1280, height=720)) as context:
            page = context.new_page()
            page.set_default_timeout(9000)
            page.add_init_script(MODEL)
            page.goto(url)
            expect(page.locator('#deck-name')).to_be_enabled()
            context.set_offline(True)
            page.click('#open-ai')
            page.select_option('#ai-task-list', 'ask')
            page.click('#ai-providers > summary')
            page.check('#ai-manual')
            page.fill('#ai-text', QUESTION)
            page.click('#ai-next')
            page.fill('#ai-paste', ANSWER)
            page.keyboard.press('Tab')
            page.keyboard.press('Tab')
            expect(page.locator('#ai-next')).to_be_focused()
            page.keyboard.press('Enter')
            check_answer(page)
            assert page.evaluate('aiTest.prompts.length') == 0

            open_ai(page, 'ask')
            page.fill('#ai-text', QUESTION)
            reply(page, ANSWER)
            check_answer(page)
            assert page.evaluate('aiTest.prompts.length') == 1
            print('PASS Keyboard navigation across 90 lines of pasted and simulated local answers', locale)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url', nargs='?', default='http://127.0.0.1:3000/')
    parser.add_argument('--chromium')
    args = parser.parse_args()
    with sync_playwright() as pw, pw.chromium.launch(executable_path=args.chromium) as browser:
        exercise(browser, args.url)
