"""Verify automatic Zoom map moves and a manual cut through chapter edits in Chromium."""
import argparse

from playwright.sync_api import expect, sync_playwright

from ai_cloud import mock_openrouter
from ai_editor import load
from chapters import save
from publish import fixture


OUTLINE = '\n'.join(f'Stop {n}\n  Detail for stop {n}.' for n in range(1, 13))


def exercise(browser, url):
    with browser.new_context(locale='en-US', service_workers='block', reduced_motion='no-preference',
                             viewport=dict(width=1366, height=820)) as context:
        context.set_default_timeout(6500)
        mock = mock_openrouter(context, url)
        page = context.new_page()
        page.on('pageerror', lambda error: mock.errors.append(str(error)))
        page.goto(url)
        load(page, fixture())
        original = save(page)
        context.set_offline(True)

        page.click('#open-ai')
        page.click('#ai-from-outline')
        page.fill('#ai-source', OUTLINE)
        page.click('#ai-next')
        page.select_option('#ai-delivery', 'zoom')
        page.select_option('#ai-motion', 'Cinematic')
        page.click('#ai-notes-panel summary')
        move = page.locator('#ai-move')
        for n in range(1, 13):
            if n > 1:
                page.click('#ai-forward')
            expect(page.locator('#ai-slide-index')).to_have_text(f'Slide {n} of 12')
            expect(move).to_have_value('wide' if n in (5, 9) else 'smooth')
            if n == 7:
                move.select_option('cut')

        page.select_option('#ai-destination', 'current')
        page.click('#ai-next')
        chapters = page.locator('#chapters')
        chapters.get_by_label('Merge with previous at slide 5').click()
        chapters.get_by_label('Split before slide 4').click()
        chapters.get_by_label('Split before slide 7').click()
        page.click('#chapters-apply')

        saved = save(page)
        overview, *sections = saved['story'][len(original['story']):]
        assert overview['type'] == 'stop'
        # Smooth moves export as custom travel. Slide 7 keeps its explicit cut.
        assert [[stop['transition']['travel'] for stop in section['children']] for section in sections] == [
            ['custom', 'custom', 'custom'],
            ['wide', 'custom', 'custom'],
            ['cut', 'custom'],
            ['wide', 'custom', 'custom', 'custom'],
        ]
        page.click('#undo')
        assert save(page) == original
        assert not mock.requests and not mock.auth and not mock.exchanges
        assert not mock.errors, mock.errors
        print('PASS Zoom map preview, chapter edits, manual cut, save and exact undo')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url', nargs='?', default='http://127.0.0.1:3000/')
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        exercise(browser, args.url)
        browser.close()
