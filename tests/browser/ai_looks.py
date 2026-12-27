"""Save and reuse a look on an offline outline without storing the author's content."""
import argparse

from playwright.sync_api import expect, sync_playwright

from ai_draft_exit import discard
from ai_cloud import mock_openrouter
from ai_creative import geometry
from ai_editor import load
from ai_history import enable_history, history
from chapters import save
from publish import fixture


SAVED = dict(look='gallery', theme='Midnight', delivery='zoom', motion='Subtle', pace='brisk')
OTHER = dict(look='kinetic', theme='Studio', delivery='slides', motion='Cinematic', pace='slow')


def sample(page):
    page.click('#ai-from-outline')
    page.click('#ai-load-sample')
    outline = page.input_value('#ai-source')
    page.click('#ai-next')
    expect(page.locator('#ai-result')).to_have_value(outline)
    return outline


def choose(page, settings):
    # Delivery suggests a motion, so choose the motion override afterwards.
    for field, value in settings.items():
        page.select_option('#ai-' + field, value)


def check_review(page, settings, preview, outline, notes):
    for field, value in settings.items():
        expect(page.locator('#ai-' + field)).to_have_value(value)
    assert geometry(page) == preview
    expect(page.locator('#ai-result')).to_have_value(outline)
    expect(page.locator('#ai-notes')).to_have_value(notes)


def save_and_apply(page):
    page.click('#open-ai')
    enable_history(page)
    page.fill('#ai-text', 'Private unused brief')
    outline = sample(page)
    choose(page, SAVED)
    page.click('#ai-notes-panel > summary')
    page.fill('#ai-notes', 'Private speaker notes')
    saved = geometry(page)
    assert saved
    page.click('#ai-save-look')
    expect(page.locator('#ai-look-status')).to_contain_text('Look saved in this browser.')
    # An exact record also catches private text smuggled into the identifier.
    row, = page.evaluate("JSON.parse(localStorage.getItem('orbit.ai.looks'))")
    variation = row['variation']
    assert type(variation) is int and 0 <= variation <= 65535
    assert row == dict(id=f'gallery-Midnight-brisk-zoom-Subtle-{variation}', variation=variation,
                       direction='gallery', theme='Midnight', pace='brisk', presentationStyle='zoom', motion='Subtle')
    assert not history(page)

    choose(page, OTHER)
    page.click('#ai-remix-deck')
    before = geometry(page)
    assert before and before != saved
    page.fill('#ai-notes', 'Notes edited after saving')
    page.click('#ai-saved-looks > summary')
    page.click('#ai-review-library [data-use-look]')
    check_review(page, SAVED, saved, outline, 'Notes edited after saving')
    page.fill('#ai-notes', 'Notes edited after applying')
    page.click('#ai-undo-look')
    check_review(page, OTHER, before, outline, 'Notes edited after applying')
    discard(page)
    print('PASS Saved only design choices. Apply and Undo restore the preview and keep later edits.')


def reuse_and_remove(page):
    page.click('#open-ai')
    brief = 'Draft a new story about the ocean.'
    page.fill('#ai-text', brief)
    page.click('#ai-customize > summary')
    page.select_option('#ai-create-narrative', 'workshop')
    page.click('#ai-use-saved > summary')
    page.click('#ai-create-library [data-use-look]')
    expect(page.locator('#ai-looks input[value=gallery]')).to_be_checked()
    expect(page.locator('#ai-formats')).to_have_value('zoom')
    expect(page.locator('#ai-create-theme')).to_have_value('Midnight')
    expect(page.locator('#ai-create-pace')).to_have_value('brisk')
    expect(page.locator('#ai-text')).to_have_value(brief)
    expect(page.locator('#ai-create-narrative')).to_have_value('workshop')
    assert not history(page)

    sample(page)
    page.click('#ai-saved-looks > summary')
    page.click('#ai-review-library [data-remove-look]')
    expect(page.locator('#ai-review-library [data-use-look]')).to_have_count(0)
    assert page.evaluate("localStorage.getItem('orbit.ai.looks')") is None
    page.click('#ai-close')
    page.click('#open-ai')
    expect(page.locator('#ai-use-saved')).to_be_hidden()
    print('PASS Reopening restores the look for a fresh brief. Removing it also clears Create slides.')


def blocked_save(page):
    sample(page)
    page.evaluate("""() => {
        const write = Storage.prototype.setItem;
        Storage.prototype.setItem = function(key, value) {
            if (key === 'orbit.ai.looks') throw new DOMException('Full', 'QuotaExceededError');
            return write.call(this, key, value);
        };
    }""")
    before = geometry(page)
    page.click('#ai-save-look')
    expect(page.locator('#ai-look-status')).to_contain_text('Saved looks are unavailable')
    assert page.evaluate("localStorage.getItem('orbit.ai.looks')") is None
    page.click('#ai-remix-deck')
    page.click('#ai-undo-look')
    assert geometry(page) == before
    discard(page)
    print('PASS A failed write is reported and the draft stays editable.')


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
        save_and_apply(page)
        reuse_and_remove(page)
        blocked_save(page)
        assert not history(page)
        assert not mock.requests and not mock.auth and not mock.exchanges
        assert not mock.errors, mock.errors
        assert save(page) == original


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url', nargs='?', default='http://127.0.0.1:3000/')
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        exercise(browser, args.url)
        browser.close()
