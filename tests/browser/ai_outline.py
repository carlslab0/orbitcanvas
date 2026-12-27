"""Design an outline offline in Chromium and verify what reaches the deck and history."""
import argparse

from playwright.sync_api import expect, sync_playwright

from ai_draft_exit import discard
from ai_cloud import mock_openrouter
from ai_editor import load
from ai_editor_cloud import OUTLINE, TOPIC, choose_manual, select
from ai_history import enable_history, history
from chapters import save
from publish import fixture


AUTHORED = """# First light
Launch
Sunrise
  Take a reading.
# Return
Turn around
Land"""


def sample(page, german):
    if german:
        choose_manual(page)
    else:
        select(page, 'mode', 'cloud')
        expect(page.locator('#ai-next')).to_have_text('Connect OpenRouter')
        expect(page.locator('#ai-account')).to_have_text('Disconnected')
    page.fill('#ai-text', TOPIC)
    page.click('#ai-from-outline')
    source = page.locator('#ai-source')
    expect(source).to_be_focused()
    expect(source).to_have_value('')
    expect(page.locator('#ai-next')).to_be_disabled()
    expect(page.locator('#ai-next')).to_have_text('Offline-Vorschau' if german else 'Preview offline')
    expect(page.locator('#ai-load-sample')).to_have_text('Beispiel laden' if german else 'Load sample')
    page.click('#ai-load-sample')
    text = source.input_value()
    assert text.startswith('# Stadtlichter\nDie letzte Tram\n' if german else '# City lights\nThe last tram\n')
    expect(page.locator('#ai-load-sample')).to_be_hidden()
    count = '5 Folien' if german else '5 slides'
    expect(page.locator('#ai-source-count')).to_have_text(count)
    page.select_option('#ai-offline-direction', 'gallery')
    page.select_option('#ai-offline-theme', 'Midnight')
    page.click('#ai-next')
    expect(page.locator('#ai-review')).to_be_visible()
    expect(page.locator('#ai-result-title')).to_contain_text(count)
    expect(page.locator('#ai-result')).to_have_value(text)
    expect(page.locator('#ai-look')).to_have_value('gallery')
    expect(page.locator('#ai-theme')).to_have_value('Midnight')
    for selector in ('#ai-account-bar', '#ai-picture-plan', '#ai-illustrate', '#ai-handoff'):
        expect(page.locator(selector)).to_be_hidden()
    edited = text + '\nPrivate epilogue'
    page.fill('#ai-result', edited)
    page.click('#ai-back')
    expect(source).to_be_focused()
    expect(source).to_have_value(edited)
    expect(page.locator('#ai-handoff')).to_be_hidden()
    assert not history(page)


def manual_handoff(page):
    page.click('#ai-back')
    expect(page.locator('#ai-from-outline')).to_be_focused()
    expect(page.locator('#ai-text')).to_have_value(TOPIC)
    expect(page.locator('#ai-manual')).to_be_checked()
    assert not history(page)
    # Only an explicit manual submission should record the original brief.
    page.click('#ai-next')
    expect(page.locator('#ai-handoff')).to_be_visible()
    prompt = page.input_value('#ai-clipboard')
    assert TOPIC in prompt and 'Stadtlichter' not in prompt and 'Private epilogue' not in prompt
    record, = history(page)
    assert record['provider'] == 'manual' and record['text'] == TOPIC
    page.fill('#ai-paste', OUTLINE)
    page.click('#ai-next')
    expect(page.locator('#ai-review')).to_be_visible()
    page.click('#ai-back')
    expect(page.locator('#ai-handoff')).to_be_visible()
    expect(page.locator('#ai-paste')).to_have_value(OUTLINE)
    page.click('#ai-back')
    expect(page.locator('#ai-text')).to_have_value(TOPIC)
    discard(page)


def apply_outline(page, original):
    for text, message in (('\n'.join(f'Title {n}' for n in range(13)), '12 slides'),
                          ('First\nSecond\n  ' + 'x' * 601, 'Split the details of slide 2')):
        page.fill('#ai-source', text)
        page.click('#ai-next')
        expect(page.locator('#ai-error')).to_contain_text(message)
        expect(page.locator('#ai-outline')).to_be_visible()
        expect(page.locator('#ai-source')).to_have_value(text)
        expect(page.locator('#ai-review')).to_be_hidden()

    page.fill('#ai-source', AUTHORED)
    page.click('#ai-next')
    expect(page.locator('#ai-result')).to_have_value(AUTHORED)
    expect(page.locator('#ai-result-title')).to_contain_text('4 slides')
    expect(page.locator('#ai-count-warning')).to_be_hidden()
    page.select_option('#ai-delivery', 'zoom')
    page.select_option('#ai-destination', 'current')
    page.click('#ai-next')
    expect(page.locator('#chapters-summary')).to_contain_text('2 chapters · 4 slides')
    expect(page.locator('#world .frame')).to_have_count(len(original['frames']))
    page.click('#chapters-back')
    expect(page.locator('#ai-result')).to_have_value(AUTHORED)
    page.click('#ai-next')
    page.click('#chapters-apply')
    approved = save(page)
    frames = approved['frames'][-4:]
    assert [frame['title'] for frame in frames] == ['Launch', 'Sunrise', 'Turn around', 'Land']
    assert any(item.get('text') == 'Take a reading.' for item in frames[1]['items'])
    _, first, second = approved['story'][len(original['story']):]
    assert [first['title'], second['title']] == ['First light', 'Return']
    for chapter, pair in ((first, frames[:2]), (second, frames[2:])):
        assert [stop['target']['frameId'] for stop in chapter['children']] == [f['id'] for f in pair]
    assert not history(page)
    page.click('#undo')


def dated_titles(page):
    titles = ['14. Mai – Elternabend', '21. Mai – Elternabend', '28. Mai – Ausflug']
    page.click('#file-toggle')
    page.click('#menu-design')
    page.fill('#ai-source', '# Terminplan\n14. Mai – Elternabend\n  Aula\n21. Mai – Elternabend\n  Bibliothek\n28. Mai – Ausflug')
    page.click('#ai-next')
    page.select_option('#ai-delivery', 'slides')
    page.select_option('#ai-destination', 'current')
    for i, title in enumerate(titles):
        if i:
            page.click('#ai-forward')
        expect(page.locator('#ai-preview .frame-title')).to_have_text(title)
    expect(page.locator('#ai-hint-list button')).to_have_count(0)
    page.click('#ai-next')
    expect(page.locator('.chapter-slide > span')).to_have_text(titles)
    page.click('#chapters-apply')
    assert [frame['title'] for frame in save(page)['frames'][-3:]] == titles
    page.click('#undo')


def exercise(browser, url):
    for locale in ('en-US', 'de-DE'):
        with browser.new_context(locale=locale, service_workers='block', reduced_motion='reduce',
                                 viewport=dict(width=1366, height=820)) as context:
            context.set_default_timeout(6500)
            mock = mock_openrouter(context, url)
            page = context.new_page()
            page.goto(url)
            load(page, fixture())
            original = save(page)
            context.set_offline(True)
            page.click('#open-ai')
            enable_history(page)
            sample(page, locale == 'de-DE')
            if locale == 'de-DE':
                manual_handoff(page)
                dated_titles(page)
            else:
                apply_outline(page, original)
            assert save(page) == original
            assert not mock.requests and not mock.auth and not mock.exchanges
            assert not mock.errors, mock.errors
            print('PASS', locale, 'offline outline, preview, Back, history and original deck')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url', nargs='?', default='http://127.0.0.1:3000/')
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        exercise(browser, args.url)
        browser.close()
