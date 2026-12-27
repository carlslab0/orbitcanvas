"""Exercise Orbit prompt history in the editor with intercepted OpenRouter traffic."""
import argparse
import json

from playwright.sync_api import expect, sync_playwright

from ai_cloud import KEY, mock_openrouter
from ai_editor import load
from ai_editor_cloud import OUTLINE, TOPIC, connect, select
from chapters import save
from publish import SECRET, fixture


def history(page):
    return page.evaluate("JSON.parse(localStorage.getItem('orbit.ai.history'))") or []


def enable_history(page):
    page.click('#ai-history')
    page.click('#ai-history-pause')
    page.click('#ai-back')


def reuse(page, title):
    page.click('#ai-history')
    expect(page.locator('#ai-next')).to_be_hidden()
    row = page.locator('#ai-history-list li').filter(has_text=title)
    row.locator('[data-history-action=restore]').click()
    expect(page.locator('#ai-text')).to_be_focused()
    expect(page.locator('#ai-status')).to_contain_text('Prompt restored')
    expect(page.locator('#ai-confirm')).to_be_hidden()
    expect(page.locator('#ai-handoff')).to_be_hidden()


def prepare_manually(page, text):
    page.fill('#ai-text', text)
    page.click('#ai-next')
    expect(page.locator('#ai-handoff')).to_be_visible()
    assert text in page.input_value('#ai-clipboard')
    page.click('#ai-back')


def revisions(page):
    select(page, 'task', 'revise')
    page.select_option('#ai-revision-scope', 'custom')
    page.locator('#ai-revision-frames input').first.check()
    page.check('#ai-include-notes')
    page.uncheck('#ai-include-structure')
    cases = [('translate', 'Swiss German', '', 'Translate to Swiss German'),
             ('shorten', '', '', 'Shorten'),
             ('improve', '', '', 'Improve wording'),
             ('custom', '', 'Use active verbs', 'Use active verbs')]
    for action, target, text, title in cases:
        page.select_option('#ai-action', action)
        if target:
            page.select_option('#ai-target-language', 'custom')
            page.fill('#ai-custom-language', target)
        page.fill('#ai-text', text)
        before = history(page)
        page.click('#ai-next')
        expect(page.locator('#ai-sources')).to_contain_text(SECRET)
        expect(page.locator('#ai-sources')).not_to_contain_text('Prove')
        assert history(page) == before  # Inspecting the scope is not submission.
        page.click('#ai-next')
        expect(page.locator('#ai-handoff')).to_be_visible()
        assert SECRET in page.input_value('#ai-clipboard')
        assert len(history(page)) == len(before) + 1
        page.click('#ai-back')
        page.click('#ai-back')

    # Reuse a manual prompt while connected. Prior consent for notes and the
    # old frame choice must not carry over, even in the same dialog.
    if page.locator('#ai-providers:not([open])').count():
        page.click('#ai-providers > summary')
    page.uncheck('#ai-manual')
    for action, target, text, title in cases:
        reuse(page, title)
        expect(page.locator('#ai-action')).to_have_value(action)
        expect(page.locator('#ai-text')).to_have_value(text)
        expect(page.locator('#ai-manual')).not_to_be_checked()
        expect(page.locator('#ai-revision-scope')).to_have_value('all')
        expect(page.locator('#ai-include-notes')).not_to_be_checked()
        expect(page.locator('#ai-include-structure')).to_be_checked()
        expect(page.locator('#ai-revision-frames input:checked')).to_have_count(0)
        if target:
            expect(page.locator('#ai-target-language')).to_have_value('custom')
            expect(page.locator('#ai-custom-language')).to_have_value(target)
            page.click('#ai-next')
            expect(page.locator('#ai-sources')).to_contain_text('Prove')
            expect(page.locator('#ai-sources')).not_to_contain_text(SECRET)
            page.click('#ai-back')


def exercise(browser, url):
    context = browser.new_context(locale='en-US', service_workers='block', reduced_motion='reduce',
                                  viewport=dict(width=1440, height=920))
    context.set_default_timeout(6000)
    mock = mock_openrouter(context, url)
    page = context.new_page()
    page.goto(url)
    load(page, fixture())
    original = save(page)
    page.click('#open-ai')
    expect(page.locator('#ai-history-hint')).to_contain_text('off')
    page.click('#ai-providers > summary')
    page.check('#ai-manual')
    prepare_manually(page, 'Do not store this first prompt')
    assert page.evaluate("localStorage.getItem('orbit.ai.history')") is None
    if page.locator('#ai-providers:not([open])').count():
        page.click('#ai-providers > summary')
    page.uncheck('#ai-manual')
    # A previous release may have saved prompts without an opt-in.
    page.evaluate("rows => localStorage.setItem('orbit.ai.history', JSON.stringify(rows))",
                  [dict(task='ask', text='Earlier prompt', id='1-0', at=1, pinned=True)])
    page.click('#ai-history')
    expect(page.locator('#ai-history-list')).to_contain_text('Earlier prompt')
    page.click('#ai-history-clear')
    page.click('#ai-history-confirm')
    assert page.evaluate("localStorage.getItem('orbit.ai.history')") is None
    expect(page.locator('#ai-history-pause')).to_have_text('Enable saving')
    page.click('#ai-history-pause')
    expect(page.locator('#ai-history-pause')).to_have_text('Pause saving')
    page.click('#ai-back')
    select(page, 'mode', 'cloud')
    select(page, 'task', 'draft')
    page.fill('#ai-text', TOPIC)
    page.select_option('#ai-count', '3')
    page.click('#ai-customize > summary')
    page.select_option('#ai-tone', 'Persuasive')
    page.select_option('#ai-language', 'fr')
    page.click('#ai-data summary')
    page.fill('#ai-table', 'SecretCrop,14\nOtherCrop,26')
    connect(page)
    assert not history(page) and not mock.prompts
    mock.answer = OUTLINE
    page.click('#ai-next')
    expect(page.locator('#ai-review')).to_be_visible()
    assert len(mock.prompts) == 1 and 'SecretCrop' in mock.prompts[0]
    sent = mock.requests.copy()
    page.click('#ai-back')
    page.click('#ai-model-options > summary')
    page.fill('#ai-router-model', 'test/other')
    page.fill('#ai-text', 'Unsaved brief')
    page.select_option('#ai-count', '8')
    reuse(page, TOPIC)
    expect(page.locator('#ai-router-model')).to_have_value('test/other')
    expect(page.locator('#ai-text')).to_have_value(TOPIC)
    expect(page.locator('#ai-table')).to_have_value('')
    expect(page.locator('#ai-count')).to_have_value('3')
    page.click('#ai-close')
    assert save(page) == original

    page.click('#fit')
    page.click('#world .item-text[data-item-id="box-0"]')
    page.click('#open-ai')
    expect(page.locator('#ai-text')).to_have_value('Reveal 0')
    expect(page.locator('#ai-history-hint')).to_contain_text('Selected text')
    if page.locator('#ai-providers:not([open])').count():
        page.click('#ai-providers > summary')
    page.check('#ai-manual')
    page.click('#ai-next')
    expect(page.locator('#ai-handoff')).to_be_visible()
    assert len(history(page)) == 1
    page.click('#ai-back')
    select(page, 'task', 'route')
    page.fill('#ai-text', 'Emphasize the decision')
    page.select_option('#ai-time', '10')
    page.click('#ai-next')
    assert 'Discover' in page.input_value('#ai-clipboard')
    page.click('#ai-back')
    page.select_option('#ai-time', '3')
    reuse(page, 'Emphasize the decision')
    expect(page.locator('#ai-time')).to_have_value('10')
    revisions(page)
    stored = history(page)
    assert len(stored) == 6 and all(value not in json.dumps(stored) for value in (
        KEY, SECRET, 'Discover', 'Reveal 0', 'frame-0', 'Export options', 'SecretCrop',
        'Find sunlight', 'Unsaved brief', 'frameIds', 'notes', 'structure'))
    assert mock.requests == sent
    print('PASS Only author prompts saved. Revision presets restore without notes, frame selections or requests.')

    page.click('#ai-history')
    rows = page.locator('#ai-history-list li')
    page.fill('#ai-history-search', mock.models[0])
    expect(rows).to_have_count(1)
    expect(rows.first).to_contain_text(TOPIC)
    rows.first.locator('[data-history-action=pin]').click()
    page.click('#ai-history-pinned')
    page.select_option('#ai-history-task', 'revise')
    expect(rows).to_have_count(0)
    page.click('#ai-history-reset')
    expect(rows).to_have_count(6)
    expect(rows.first).to_contain_text(TOPIC)
    page.click('#ai-history-pause')
    page.click('#ai-close')
    assert save(page) == original
    page.reload()
    page.click('#open-ai')
    expect(page.locator('#ai-history-hint')).to_contain_text('off')
    page.click('#ai-history')
    page.click('#ai-history-pinned')
    expect(rows).to_have_count(1)
    expect(rows.first.locator('[data-history-action=pin]')).to_have_attribute('aria-pressed', 'true')
    page.click('#ai-history-reset')
    page.click('#ai-back')
    reuse(page, TOPIC)
    expect(page.locator('#ai-language')).to_have_value('fr')
    expect(page.locator('#ai-tone')).to_have_value('Persuasive')
    expect(page.locator('#ai-next')).to_have_text('Connect OpenRouter')
    before = history(page)
    if page.locator('#ai-providers:not([open])').count():
        page.click('#ai-providers > summary')
    page.check('#ai-manual')
    prepare_manually(page, 'Do not store this topic')
    assert history(page) == before
    page.click('#ai-history')
    page.click('#ai-history-pause')
    page.click('#ai-back')
    prepare_manually(page, 'https://example.invalid/private')
    assert history(page) == before
    select(page, 'task', 'rewrite')
    page.select_option('#ai-style', 'Expand')
    prepare_manually(page, 'Describe our next step')
    page.select_option('#ai-style', 'Shorten')
    select(page, 'task', 'ask')
    question = 'Can I add <b>bold</b> text?'
    prepare_manually(page, question)
    select(page, 'mode', 'device')
    reuse(page, 'Describe our next step')
    expect(page.locator('#ai-style')).to_have_value('Expand')
    reuse(page, question)
    expect(page.locator('#ai-text')).to_have_value(question)
    expect(page.locator('input[name=ai-mode][value=device]')).to_be_checked()
    assert len(history(page)) == 8
    assert 'Orbit reference:' not in json.dumps(history(page))
    print('PASS Search, task filter, pinned order, pause and restore across reload, enable saving again.')

    page.click('#ai-history')
    expect(rows.locator('.ai-history-text b')).to_have_count(0)
    remove = rows.filter(has_text=question).locator('[data-history-action=delete]')
    remove.click()
    page.keyboard.press('Escape')
    expect(remove).to_be_focused()
    assert len(history(page)) == 8
    remove.click()
    page.click('#ai-history-confirm')
    expect(rows).to_have_count(7)
    assert question not in json.dumps(history(page))
    page.select_option('#ai-history-task', 'revise')
    expect(rows).to_have_count(4)
    page.click('#ai-history-clear')
    expect(page.locator('#ai-history-question')).to_contain_text('pinned')
    page.click('#ai-history-cancel')
    assert len(history(page)) == 7
    other = context.new_page()
    other.goto(url)
    other.click('#open-ai')
    other.click('#ai-history')
    expect(other.locator('#ai-history-list li')).to_have_count(7)
    other.click('#ai-history-pause')
    expect(page.locator('#ai-history-pause')).to_have_text('Enable saving')
    other.click('#ai-history-pause')
    expect(page.locator('#ai-history-pause')).to_have_text('Pause saving')
    page.bring_to_front()
    page.click('#ai-history-clear')
    page.click('#ai-history-confirm')
    expect(other.locator('#ai-history-list li')).to_have_count(0)
    other.close()
    assert page.evaluate("localStorage.getItem('orbit.ai.history')") is None
    page.reload()
    page.click('#open-ai')
    page.click('#ai-history')
    expect(page.locator('#ai-history-empty')).to_contain_text('No prompts yet')
    assert mock.requests == sent and len(mock.auth) == 1 and not mock.errors, mock.errors
    context.close()
    print('PASS Delete, cancel and clear all from filtered results including pins. No automatic submissions.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url', nargs='?', default='http://127.0.0.1:3000/')
    parser.add_argument('--engine', choices=['chromium', 'firefox', 'webkit'], default='chromium')
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = getattr(pw, args.engine).launch()
        exercise(browser, args.url)
        browser.close()
