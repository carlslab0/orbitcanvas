"""Review local motion styles on an existing story in disconnected Chromium."""
import argparse
from copy import deepcopy

from playwright.sync_api import expect, sync_playwright

from ai_animate import DESKTOP, DIRECTION, deck
from ai_cloud import mock_openrouter
from ai_editor import load
from ai_editor_cloud import select
from ai_history import enable_history, history
from chapters import save


def open_styles(page):
    page.click('#open-ai')
    select(page, 'task', 'animate')
    page.click('#ai-local-motion > summary')
    stops = page.locator('#ai-animate-stops input')
    expect(stops).to_have_count(4)
    if page.is_enabled('#ai-animate-clear'):
        page.click('#ai-animate-clear')
    expect(page.locator('#ai-motion-preview')).to_be_disabled()
    page.click('#ai-animate-all')
    stops.nth(2).uncheck()  # Omit Prove before the plan is built.


def preview(page):
    page.click('#ai-motion-preview')
    expect(page.locator('#ai-animate-review')).to_be_visible()
    expect(page.locator('#ai-handoff')).to_be_hidden()
    expect(page.locator('#ai-next')).to_have_text('Apply animation')
    rows = page.locator('#ai-animate-list > div')
    expect(rows).to_have_count(3)
    for row, title in zip(rows.all(), ('Discover', 'Close-up', 'Choose')):
        expect(row).to_contain_text(title)
    assert not history(page)
    return rows


def apply_and_undo(page, original, objects=False):
    page.click('#ai-next')
    expect(page.locator('#orbit-ai')).to_have_count(0)
    saved = save(page)
    expected = deepcopy(original)
    # Only the first frame and its close-up were approved. Compare everything
    # else, including both nested stops, poses, notes and locked objects.
    for i in (0, 1):
        before, after = expected['story'][i], saved['story'][i]
        assert before['transition'] != after['transition']
        before['transition'] = after['transition']
        if objects and i == 0:
            assert before['effects'] != after['effects']
            before.update(effects=after['effects'], visibility=[])
    assert saved == expected
    page.click('#undo')
    assert save(page) == original
    return saved


def camera_only(page, original):
    open_styles(page)
    enable_history(page)
    expect(page.locator('#ai-text')).to_have_value('')
    expect(page.locator('#ai-motion-scope')).to_have_value('camera')
    page.select_option('#ai-motion-style', 'tour')
    rows = preview(page)
    for row in rows.all():
        expect(row.locator('select').first).to_have_value('keep')
    page.click('#ai-close')
    assert save(page) == original

    open_styles(page)
    page.select_option('#ai-motion-style', 'tour')
    rows = preview(page)
    rows.last.locator('input').uncheck()  # Exclude Choose at review.
    apply_and_undo(page, original)
    print('PASS A blank brief needs no connection. Camera changes preserve existing builds and visibility.')


def manual_brief(page, original):
    open_styles(page)
    if not page.locator('#ai-manual').is_visible():
        page.click('#ai-providers > summary')
    page.check('#ai-manual')
    page.fill('#ai-text', DIRECTION)
    page.select_option('#ai-motion-style', 'explain')
    page.select_option('#ai-motion-scope', 'objects')
    rows = preview(page)
    for row in rows.all():
        expect(row.locator('select').last).to_have_value('keep')
    expect(rows.nth(1).locator('select').first).to_have_value('keep')
    page.click('#ai-back')
    expect(page.locator('#ai-text')).to_be_visible()
    expect(page.locator('#ai-text')).to_have_value(DIRECTION)
    expect(page.locator('#ai-manual')).to_be_checked()
    expect(page.locator('#ai-animate-stops input').nth(2)).not_to_be_checked()
    page.select_option('#ai-motion-style', 'kinetic')
    page.select_option('#ai-motion-scope', 'both')
    rows = preview(page)
    rows.last.locator('input').uncheck()
    saved = apply_and_undo(page, original, objects=True)
    first, close = saved['story'][:2]
    assert {effect['itemId'] for effect in first['effects']} == {'box-0', 'extra'}
    assert close['effects'] == original['story'][1]['effects']
    print('PASS Back restores the manual brief. Both tracks change only on approved stops. One Undo restores all.')


def exercise(browser, url):
    with browser.new_context(service_workers='block', viewport=DESKTOP, reduced_motion='no-preference') as context:
        context.set_default_timeout(7000)
        mock = mock_openrouter(context, url)
        page = context.new_page()
        page.on('pageerror', lambda error: mock.errors.append(str(error)))
        page.goto(url)
        load(page, deck())
        original = save(page)
        context.set_offline(True)
        camera_only(page, original)
        manual_brief(page, original)
        assert not history(page)
        assert not mock.requests and not mock.auth and not mock.exchanges
        assert not mock.errors, mock.errors


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url', nargs='?', default='http://127.0.0.1:3000/')
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        exercise(browser, args.url)
        browser.close()
