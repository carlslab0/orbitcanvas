"""Exercise manual ChatGPT revisions with a fake clipboard and no provider requests."""
import argparse
from copy import deepcopy
import json
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

from ai_editor import load
from ai_editor_cloud import select
from ai_history import enable_history
from frame_sets import FRAMES, download, fixture
from library_e2e import card, open_library


def manual_revision(page):
    page.click('#open-ai')
    select(page, 'mode', 'cloud')
    if page.locator('#ai-providers:not([open])').count():
        page.click('#ai-providers > summary')
    page.check('#ai-manual')
    select(page, 'task', 'revise')
    expect(page.locator('#ai-include-notes')).not_to_be_checked()
    expect(page.locator('#ai-next')).to_have_text('Review included text')


def copy_prompt(page):
    page.click('#ai-copy')
    expect(page.locator('#ai-status')).to_have_text('Copied.')
    prompt = page.evaluate('window.copied')
    assert prompt == page.input_value('#ai-clipboard')
    return prompt, json.loads(prompt.splitlines()[-1])


def respond(page, fields, edits):
    # Responses can arrive in a different order. Only field IDs should determine placement.
    pairs = [[key, edits.get(value, value)] for key, value in reversed(fields)]
    page.fill('#ai-paste', json.dumps(pairs))
    page.click('#ai-next')
    expect(page.locator('#ai-revision-review')).to_be_visible()


def revise_selection(page, original):
    page.click('#view-map')
    frames = page.locator(FRAMES)
    frames.first.click()
    frames.nth(1).click(modifiers=['Shift'])
    expect(page.locator(FRAMES + '.selected')).to_have_count(2)
    manual_revision(page)
    enable_history(page)
    page.select_option('#ai-revision-scope', 'selected')
    page.select_option('#ai-action', 'translate')
    page.select_option('#ai-target-language', 'French')
    page.fill('#ai-text', 'Use short headings.')
    page.click('#ai-next')
    sources = page.locator('#ai-sources')
    expect(sources).not_to_contain_text('Private cue')
    expect(sources).not_to_contain_text('Storage')
    page.click('#ai-toggle-fields')
    expect(page.locator('#ai-next')).to_be_disabled()
    page.click('#ai-toggle-fields')
    sources.locator('label').filter(has_text='Draft subtitle').locator('input').uncheck()
    expect(page.locator('#ai-request-count')).to_have_text('3 of 4 fields · 1 prompt')
    page.click('#ai-next')
    prompt, fields = copy_prompt(page)
    assert 'French' in prompt and 'Use short headings.' in prompt
    assert not any(word in prompt for word in ('Private cue', 'Draft subtitle', 'Storage', 'visit-b', original['title']))
    assert [value for _, value in fields] == ['Garden plan', 'Next', '12 seedlings']

    page.fill('#ai-paste', '[]')
    page.click('#ai-next')
    expect(page.locator('#ai-error')).to_contain_text('one plain text revision for each field')
    expect(page.locator('#ai-clipboard')).to_have_value(prompt)
    respond(page, fields, {'Garden plan': 'Plan de jardin', 'Next': 'Suite', '12 seedlings': '14 plants'})
    print('PASS Selection, notes off by default, field exclusions, manual prompt and invalid response retry')

    rows = page.locator('#ai-revision-list .revision-row')
    expect(rows).to_have_count(3)
    plants = rows.filter(has_text='12 seedlings')
    expect(plants).to_contain_text('Check the numbers')
    page.click('#ai-revision-warnings')
    expect(page.locator('.revision-row:visible')).to_have_count(1)
    page.click('#ai-revision-warnings')
    plants.locator('textarea').fill('12 plants')
    expect(plants).not_to_contain_text('Check the numbers')
    title = rows.filter(has_text='Garden plan').locator('textarea')
    title.fill('')
    expect(page.locator('#ai-next')).to_be_disabled()
    title.fill('Plan du jardin')
    page.click('#ai-revision-preview summary')
    expect(page.locator('#ai-revision-original .frame-title')).to_have_text('Garden plan')
    expect(page.locator('#ai-revision-after .frame-title')).to_have_text('Plan du jardin')
    expect(page.locator('#ai-revision-after')).to_contain_text('Suite')
    page.fill('#ai-revision-filter', 'Suite')
    expect(page.locator('.revision-row:visible')).to_have_count(1)
    expect(page.locator('#ai-revision-none')).to_have_text('Clear visible')
    page.click('#ai-revision-none')
    page.fill('#ai-revision-filter', '')
    expect(page.locator('#ai-revision-count')).to_have_text('2 of 3 selected')
    expect(rows.filter(has_text='Next').locator('input')).not_to_be_checked()
    expect(page.locator('#ai-revision-after')).to_contain_text('Next')
    page.select_option('#ai-revision-destination', 'current')
    expect(page.locator('#ai-next')).to_have_text('Apply 2 changes')
    expect(page.locator('#world .frame-title').first).to_have_text('Garden plan')
    page.click('#ai-next')
    expect(page.locator('#orbit-ai')).to_have_count(0)
    approved = deepcopy(original)
    approved['frames'][0]['title'] = 'Plan du jardin'
    approved['frames'][1]['title'] = '12 plants'
    assert download(page) == approved
    page.click('#undo')
    assert download(page) == original
    print('PASS Warnings, editable replacements, filtered approval and one-step undo')


def revise_copy(page, original):
    manual_revision(page)
    page.select_option('#ai-revision-scope', 'custom')
    page.click('#ai-next')
    expect(page.locator('#ai-error')).to_contain_text('Choose at least one frame')
    page.locator('#ai-revision-frames input').first.check()
    page.check('#ai-include-notes')
    page.click('#ai-next')
    expect(page.locator('#ai-confirm-hint')).to_contain_text('Includes 1 private speaker note')
    page.click('#ai-next')
    prompt, fields = copy_prompt(page)
    assert 'Private cue' in prompt and 'Other speaker' not in prompt
    assert [value for _, value in fields] == ['Garden plan', 'Draft subtitle', 'Next', 'Private cue']
    respond(page, fields, {'Private cue': 'Ask for questions.', 'Next': 'Continue'})
    expect(page.locator('#ai-revision-count')).to_have_text('2 of 2 selected')
    expect(page.locator('#ai-revision-destination')).to_have_value('new')
    expect(page.locator('#ai-next')).to_have_text('Save new copy')
    page.click('#ai-next')
    expect(page.locator('#orbit-ai')).to_have_count(0)
    revised = deepcopy(original)
    revised['title'] += ' · Revised'
    revised['story'][0]['notes'] = 'Ask for questions.'
    revised['frames'][0]['items'][0]['text'] = 'Continue'
    expect(page.locator('#deck-name')).to_have_value(revised['title'])
    expect(page.locator('#undo')).to_be_disabled()
    assert download(page) == revised
    history = page.evaluate("localStorage.getItem('orbit.ai.history')")
    assert 'Use short headings.' in history
    assert not any(text in history for text in ('Private cue', 'Ask for questions.', 'Plan du jardin', 'Garden plan'))

    page.reload()
    expect(page.locator('#deck-name')).to_have_value(revised['title'])
    for deck in (original, revised):
        open_library(page)
        card(page, deck['title']).locator('[data-action=open]').click()
        expect(page.locator('#deck-name')).to_have_value(deck['title'])
        expect(page.locator('#undo')).to_be_disabled()
        assert download(page) == deck
    print('PASS Scoped notes opt-in, private prompt history and independent library copies after reload')


def exercise(browser, url):
    with browser.new_context(service_workers='block', viewport=dict(width=1440, height=920),
                             reduced_motion='reduce') as context:
        context.set_default_timeout(7500)
        errors = []
        context.on('weberror', lambda event: errors.append(str(event.error)))

        def local_only(route):
            target = urlsplit(route.request.url)
            if target.scheme in ('http', 'https') and (target.netloc != urlsplit(url).netloc or
                                                       target.path.startswith('/api/') or route.request.method != 'GET'):
                errors.append('Unexpected request to ' + target.netloc)
                return route.abort()
            route.continue_()

        context.route('**/*', local_only)
        page = context.new_page()
        page.add_init_script("""Object.defineProperty(navigator, 'clipboard', {
            value: {async writeText(value) { window.copied = value; }}
        });""")
        page.goto(url)
        data = fixture()
        data['frames'][0].update(title='Garden plan', subtitle='Draft subtitle')
        data['frames'][1]['title'] = '12 seedlings'
        data['frames'][2]['title'] = 'Storage'
        data['story'][1]['notes'] = 'Other speaker'
        load(page, data)
        original = download(page)
        revise_selection(page, original)
        revise_copy(page, original)
    assert not errors, errors[:2]


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url', nargs='?', default='http://127.0.0.1:3000/')
    parser.add_argument('--engine', choices=['chromium', 'firefox', 'webkit'], default='chromium')
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = getattr(pw, args.engine).launch()
        exercise(browser, args.url)
        browser.close()
