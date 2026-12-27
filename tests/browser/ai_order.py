"""Exercise draft slide identity and reordering in the local editor."""
import argparse

from ai_draft_exit import discard
from ai_draft_photo import add_photo
from chapters import save
from playwright.sync_api import expect, sync_playwright


def identity(page):
    page.click('#open-ai')
    page.click('#ai-from-outline')
    page.fill('#ai-source', '# Berlin\nFazit\n# Hamburg\nFazit')
    page.click('#ai-next')
    page.click('#ai-notes-panel > summary')
    page.fill('#ai-notes', 'Berliner Zahlen')
    page.click('#ai-forward')
    page.fill('#ai-notes', 'Hamburger Zahlen')
    page.fill('#ai-result', '# Hamburg\nFazit\n# Berlin\nFazit')
    page.locator('#ai-result').blur()
    expect(page.locator('#ai-notes')).to_have_value('Berliner Zahlen')
    page.click('#ai-prev')
    expect(page.locator('#ai-notes')).to_have_value('Hamburger Zahlen')
    discard(page)
    print('PASS Repeated slide titles keep speaker notes when chapters trade places')


def reorder(page):
    original = save(page)
    page.click('#open-ai')
    page.click('#ai-from-outline')
    outline = '# Berlin\nEinstieg\n  Bilder zeigen\nFazit\n# Hamburg\nFazit'
    moved = '# Berlin\nFazit\nEinstieg\n  Bilder zeigen\n# Hamburg\nFazit'
    page.fill('#ai-source', outline)
    page.click('#ai-next')
    page.select_option('#ai-layout', 'hero')
    photo = add_photo(page)
    page.click('#ai-notes-panel > summary')
    page.fill('#ai-notes', 'Frage an das Publikum')
    page.set_viewport_size(dict(width=375, height=800))
    up = page.get_by_role('button', name='Folie nach oben')
    down = page.get_by_role('button', name='Folie nach unten')
    expect(up).to_be_disabled()
    expect(down).to_be_enabled()
    assert page.locator('#ai-slide-order').evaluate('el => el.scrollWidth <= el.clientWidth + 1')
    down.press('Enter')
    expect(page.locator('#ai-result')).to_have_value(moved)
    expect(down).to_be_disabled()
    expect(up).to_be_focused()
    expect(page.locator('#ai-notes')).to_have_value('Frage an das Publikum')
    expect(page.locator('#ai-preview .item-image img')).to_have_attribute('src', photo)
    up.press('Space')
    expect(page.locator('#ai-result')).to_have_value(outline)
    expect(down).to_be_focused()
    down.click()
    page.click('#ai-forward')
    expect(up).to_be_disabled()
    expect(down).to_be_disabled()
    expect(page.locator('#ai-notes')).to_have_value('')
    expect(page.locator('#ai-order-label')).to_contain_text('Hamburg')
    page.set_viewport_size(dict(width=1366, height=820))
    page.click('#ai-back')
    expect(page.locator('#ai-source')).to_have_value(moved)
    page.click('#ai-next')
    page.select_option('#ai-delivery', 'slides')
    page.select_option('#ai-destination', 'current')
    page.click('#ai-next')
    page.click('#chapters-apply')
    approved = save(page)
    slides = approved['frames'][-3:]
    assert [s['title'] for s in slides] == ['Fazit', 'Einstieg', 'Fazit']
    assert any(item.get('src') == photo for item in slides[1]['items'])
    assert approved['story'][-2]['children'][1]['notes'] == 'Frage an das Publikum'
    page.click('#undo')
    assert save(page) == original
    print('PASS Keyboard reorder, local photo, chapter boundaries, notes, approval and undo')


def exercise(browser, url):
    with browser.new_context(locale='de-DE', service_workers='block', reduced_motion='reduce') as context:
        context.set_default_timeout(6500)
        page = context.new_page()
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(url)
        page.wait_for_selector('#story-list .story-row')
        context.set_offline(True)
        identity(page)
        reorder(page)
        assert not errors, errors


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url', nargs='?', default='http://127.0.0.1:3000/')
    parser.add_argument('--chromium')
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=args.chromium)
        exercise(browser, args.url)
        browser.close()
