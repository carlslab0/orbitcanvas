"""Review the same local draft in German and English, without provider access."""
import argparse
from chapters import save
from playwright.sync_api import expect, sync_playwright


SOURCE = '# Berlin\nStart\nFazit\nFazit\n# Hamburg\nFazit'
NOTES = 'Private 8372'


def correct(page, german):
    page.click('#welcome-design')
    page.fill('#ai-source', SOURCE)
    page.click('#ai-next')
    count = page.locator('#ai-hint-count')
    expect(count).to_have_text('1 Hinweis' if german else '1 suggestion')
    page.click('#ai-forward')
    page.click('#ai-forward')
    page.click('#ai-notes-panel > summary')
    page.fill('#ai-notes', NOTES)
    page.click('#ai-prev')
    page.locator('#ai-draft-checks summary').press('Enter')
    page.locator('#ai-hint-list button').press('Enter')
    outline = page.locator('#ai-result')
    expect(outline).to_be_focused()
    expect(page.locator('#ai-slide-index')).to_contain_text('3 ')
    assert outline.evaluate('e => e.value.slice(e.selectionStart,e.selectionEnd)') == 'Fazit'
    if german:
        page.keyboard.press('Delete')
        # Cross the normal outline reparse delay while composing a replacement.
        page.wait_for_timeout(400)
    page.keyboard.insert_text('Ausblick')
    expect(count).to_have_text('Keine Texthinweise' if german else 'No text suggestions')
    expect(outline).to_have_value(SOURCE.replace('Fazit\n#', 'Ausblick\n#'))
    expect(page.locator('#ai-notes')).to_have_value(NOTES)
    page.click('#ai-prev')
    expect(page.locator('#ai-notes')).to_have_value('')
    page.click('#ai-forward')
    expect(page.locator('#ai-notes')).to_have_value(NOTES)
    print('PASS Keyboard correction of a repeated title preserves its notes')


def budget(page, german):
    field = page.locator('#ai-budget')
    balance = page.locator('#ai-balance')
    field.fill('1')
    page.fill('#ai-notes', 'Zeit ' * 90)
    expect(balance).to_have_text('Genau im Zeitbudget' if german else 'On budget')
    page.fill('#ai-notes', 'Zeit ' * 110)
    expect(balance).to_contain_text('0:10')
    expect(balance).to_contain_text('über' if german else 'over')
    page.click('#ai-draft-checks summary')
    expect(page.locator('#ai-speech-time')).to_contain_text('0:10')
    expect(page.locator('#ai-notes-time')).to_contain_text('0:10')
    page.locator('#ai-notes-time').press('Enter')
    expect(field).to_be_focused()
    field.fill('0')
    expect(field).to_have_attribute('aria-invalid', 'true')
    field.fill('2')
    expect(balance).to_contain_text('0:50')
    page.fill('#ai-notes', NOTES)
    expect(balance).to_contain_text('1:40')
    print('PASS Live time estimate, exact, over, invalid and spare budget')


def handoff(page):
    expected = page.input_value('#ai-result') + '\n  Prüfstand 🚋'
    page.fill('#ai-result', expected)
    with page.expect_download() as downloaded:
        page.locator('#ai-save-outline').press('Enter')
    file = downloaded.value
    assert file.suggested_filename.endswith('.txt')
    assert file.path().read_text(encoding='utf-8') == expected
    assert NOTES not in expected
    expect(page.locator('#ai-notes')).to_have_value(NOTES)
    # A click just after typing must still work when the last chapter
    # is unfinished and the preview reports an error on blur.
    incomplete = expected + '\n# Kapitel'
    page.fill('#ai-result', incomplete)
    with page.expect_download() as downloaded:
        page.click('#ai-save-outline')
    assert downloaded.value.path().read_text(encoding='utf-8') == incomplete
    page.fill('#ai-result', expected)
    page.locator('#ai-result').blur()
    print('PASS Local UTF-8 downloads of edited and unfinished outlines')


def approve(page, original):
    page.select_option('#ai-delivery', 'slides')
    page.select_option('#ai-destination', 'current')
    page.click('#ai-next')
    page.click('#chapters-apply')
    approved = save(page)
    frames = approved['frames'][-4:]
    assert [frame['title'] for frame in frames] == ['Start', 'Fazit', 'Ausblick', 'Fazit']
    assert approved['story'][-2]['children'][2]['notes'] == NOTES
    assert any(item.get('text') == 'Prüfstand 🚋' for item in frames[-1]['items'])
    page.click('#undo')
    assert save(page) == original
    print('PASS Applied editable content and restored original project in one undo')


def exercise(browser, url):
    for locale, width in [('de-DE', 375), ('en-US', 1366)]:
        with browser.new_context(locale=locale, service_workers='block', reduced_motion='reduce',
                                 viewport=dict(width=width, height=800)) as context:
            context.set_default_timeout(6000)
            page = context.new_page()
            errors = []
            page.on('pageerror', lambda error: errors.append(str(error)))
            page.goto(url)
            page.wait_for_selector('#welcome-design')
            context.set_offline(True)
            original = save(page)
            correct(page, locale == 'de-DE')
            budget(page, locale == 'de-DE')
            handoff(page)
            assert page.locator('#ai-scroll').evaluate('e => e.scrollWidth <= e.clientWidth')
            approve(page, original)
            assert not errors, errors
            print('PASS', locale, width)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url', nargs='?', default='http://127.0.0.1:3000/')
    parser.add_argument('--chromium')
    args = parser.parse_args()
    with sync_playwright() as pw:
        with pw.chromium.launch(executable_path=args.chromium) as browser:
            exercise(browser, args.url)
