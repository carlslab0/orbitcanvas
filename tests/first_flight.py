"""Public sample plays in isolation. Its gallery copy can still be edited offline."""
from pathlib import Path
import sys
import tempfile
from playwright.sync_api import sync_playwright, expect


def exercise(page, url):
    page.goto(url)
    expect(page.locator('#offline-state')).to_contain_text(
        'Offline editor' if url.startswith('file:') else 'Ready offline', timeout=20000)
    page.fill('#deck-name', 'Keep my own project')
    page.press('#deck-name', 'Tab')
    expect(page.locator('#save-status')).to_contain_text('Saved locally')
    page.context.set_offline(True)
    player = page.context.new_page()
    player.on('pageerror', lambda error: errors.append(str(error)))
    player.goto(url + '?demo=first-flight')
    timeline = player.locator('#presentation-progress')
    expect(timeline).to_have_text('1 / 6')
    for index in (2, 3, 3, 4, 4, 5, 6):
        player.keyboard.press('ArrowRight')
        expect(timeline).to_have_text(f'{index} / 6')
        if index == 5:
            expect(player.locator('.frame.is-current')).to_have_count(2)
    player.locator('[data-jump-id="observations"]').click()
    expect(timeline).to_have_text('4 / 6')
    expect(player.locator('.is-current .effect-hidden')).to_have_count(8)
    player.keyboard.press('ArrowRight')
    expect(player.locator('.is-current .effect-hidden')).to_have_count(0)
    player.close()
    page.reload()
    expect(page.locator('#deck-name')).to_have_value('Keep my own project')
    print('PASS Direct player, two timed reveals, frame pair, linked chart and untouched local project')
    page.click('#templates')
    page.locator('.tpl-card', has_text='First flight').locator('.tpl-use').click()
    expect(page.locator('#deck-name')).to_have_value('First flight · A night on Gull Rock')
    expect(page.locator('#world .frame-item')).to_have_count(153)
    page.click('#file-toggle')
    with page.expect_download() as save:
        page.click('#export-html')
    with tempfile.TemporaryDirectory() as work:
        path = Path(work, 'first-flight.html')
        save.value.save_as(path)
        assert 'Imagine taking your first flight' not in path.read_text()
        page.goto(path.as_uri())
        expect(page.locator('#presentation-progress')).to_have_text('1 / 6')
    print('PASS Editable gallery project exports a working HTML player without presenter notes')


if __name__ == '__main__':
    errors = []
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        page = browser.new_context(reduced_motion='reduce').new_page()
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.set_default_timeout(10000)
        exercise(page, sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:3000/')
        browser.close()
        assert not errors, errors
