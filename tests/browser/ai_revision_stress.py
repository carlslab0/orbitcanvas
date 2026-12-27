"""Exercise batched revisions and draft comparison with intercepted OpenRouter traffic."""
import argparse
from copy import deepcopy
import json

from playwright.sync_api import expect, sync_playwright

from ai_cloud import mock_openrouter
from ai_editor import load
from ai_editor_cloud import connect, select
from chapters import save
from publish import SECRET, fixture


EXCLUDED = ('Detail 01', 'Topic 16', 'Evidence 27', 'Topic 40')
MODEL_B = 'test/other'
EDIT = 'Hand-edited opening'
SKIP = 'Evidence 40'


def large_deck():
    deck = fixture()
    frames = []
    for i in range(40):
        frame = deepcopy(deck['frames'][0])
        frame.update(id=f'frame-{i}', x=i % 8 * 950, y=i // 8 * 600,
                     title=f'Topic {i + 1:02}', subtitle=f'Detail {i + 1:02}')
        frame['items'][0].update(id=f'box-{i}', text=f'Evidence {i + 1:02}')
        frames.append(frame)
    deck['frames'] = frames
    return deck


def approved_batches(original):
    # Each group of 12 frames has 36 fields minus one unchecked field.
    values = [value for frame in original['frames']
              for value in (frame['title'], frame['subtitle'], frame['items'][0]['text'])]
    batches = []
    for start in range(0, len(values), 36):
        pairs = enumerate(values[start:start + 36], start + 1)
        batches.append([[str(i), value] for i, value in pairs if value not in EXCLUDED])
    return batches


def mock_replies(page, mock):
    def reply(route):
        if route.request.method == 'POST':
            body = route.request.post_data_json
            pairs = json.loads(body['messages'][0]['content'].splitlines()[-1])
            attempt = len(mock.prompts) + 1
            mock.mode = 'denied' if attempt == 2 else 'normal'
            prefix = 'B' if body['model'] == MODEL_B else 'A'
            if attempt == 4:
                prefix = 'Stopped'
            mock.answer = json.dumps([[key, prefix + ' ' + value] for key, value in reversed(pairs)])
        # Retain the shared mock's checks for headers, provider settings and routing.
        route.fallback()

    page.route('https://openrouter.ai/api/v1/chat/completions', reply)


def approve(page):
    page.click('#ai-next')
    sources = page.locator('#ai-sources')
    expect(sources.locator('input')).to_have_count(120)
    for value in EXCLUDED:
        sources.locator('label').filter(has_text=value).locator('input').uncheck()
    expect(page.locator('#ai-request-count')).to_have_text('116 of 120 fields · 4 requests')


def check_requests(mock, batches, model, start=0):
    assert not mock.errors, mock.errors
    assert mock.models[start:] == [model] * len(batches)
    prompts = mock.prompts[start:]
    assert [json.loads(p.splitlines()[-1]) for p in prompts] == batches
    for prompt in prompts:
        assert not any(value in prompt for value in (*EXCLUDED, SECRET, 'Export options', 'Idea ', 'frame-', 'box-', EDIT))


def interrupt(page, mock, batches, model):
    one, two, three, four = batches
    expected = [one, two, two, three, three, four]
    next_button = page.locator('#ai-next')
    next_button.click()
    expect(page.locator('#ai-error')).to_contain_text('OpenRouter credits')
    expect(page.locator('#ai-review')).to_be_hidden()
    expect(next_button).to_have_text('Resume')
    check_requests(mock, expected[:2], model)

    # Switching or disconnecting must not re-approve unchecked fields, retry
    # generation or discard completed batches. Exercise the hosted popup too.
    page.click('#ai-switch-account')
    expect(page.locator('#ai-switch-panel')).to_be_visible()
    page.click('#ai-back')
    expect(next_button).to_have_text('Connect OpenRouter')
    expect(page.locator('#ai-switch-account')).to_be_hidden()
    expect(next_button).to_be_focused()
    with page.expect_popup() as popup:
        next_button.click()
    popup.value.wait_for_url('https://openrouter.ai/auth?**')
    popup.value.click('button')
    expect(next_button).to_have_text('Resume')
    expect(page.locator('#ai-request-count')).to_have_text('116 of 120 fields · 4 requests')
    assert len(mock.auth) == 2 and mock.auth[0]['code_challenge'] != mock.auth[1]['code_challenge']
    check_requests(mock, expected[:2], model)
    print('PASS Switching accounts after a 402 preserves approvals and waits for Resume.')

    # Let the retry of batch two finish. Make batch three's reply arrive
    # just as Stop aborts it. Only the resumed result should reach review.
    page.evaluate("""() => {
        const original = window.fetch;
        let count = 0;
        window.fetch = async (url, options) => {
            const response = await original(url, options);
            if (String(url).endsWith('chat/completions') && ++count === 2) {
                window.fetch = original;
                window.awaitingReply = true;
                await new Promise(resolve => options.signal.addEventListener('abort', () => {
                    window.stopped = true;
                    resolve();
                }, {once: true}));
            }
            return response;
        };
    }""")
    next_button.click()
    page.wait_for_function('window.awaitingReply')
    expect(page.locator('#ai-status')).to_contain_text('Request 3 of 4')
    expect(page.locator('#ai-back')).to_have_text('Stop')
    page.click('#ai-back')
    page.wait_for_function('window.stopped')
    expect(page.locator('#ai-status')).to_contain_text('Stopped')
    expect(next_button).to_have_text('Resume')
    expect(page.locator('#ai-review')).to_be_hidden()
    check_requests(mock, expected[:4], model)
    next_button.click()
    expect(page.locator('#ai-revision-count')).to_have_text('116 of 116 selected')
    check_requests(mock, expected, model)
    assert mock.prompts[1] == mock.prompts[2] and mock.prompts[3] == mock.prompts[4]
    print('PASS Only approved fields sent. Failed and stopped batches retried without repeating completed requests.')


def compare(page, mock, batches, model):
    start = len(mock.prompts)
    rows = page.locator('#ai-revision-list .revision-row')
    first = rows.first.locator('textarea')
    last = rows.last.locator('input')
    dest = page.locator('#ai-revision-destination')
    expect(first).to_have_value('A Topic 01')
    expect(rows.last.locator('.revision-before')).to_have_text(SKIP)
    first.fill(EDIT)
    last.uncheck()
    dest.select_option('current')
    page.click('#ai-another')
    page.fill('#ai-router-model', MODEL_B)
    approve(page)
    expect(page.locator('#ai-where')).to_contain_text(MODEL_B)
    assert len(mock.prompts) == start
    page.click('#ai-next')
    expect(page.locator('#ai-attempt option')).to_have_count(2)
    expect(first).to_have_value('B Topic 01')
    expect(last).to_be_checked()
    expect(dest).to_have_value('new')
    first.fill('Alternate opening')
    rows.nth(1).locator('input').uncheck()
    for attempt in ['1', '0', '1']:
        page.select_option('#ai-attempt', attempt)
        old = attempt == '1'
        expect(page.locator('#ai-revision-source')).to_contain_text(model if old else MODEL_B)
        expect(first).to_have_value(EDIT if old else 'Alternate opening')
        expect(dest).to_have_value('current' if old else 'new')
        expect(last).to_be_checked(checked=not old)
        expect(rows.nth(1).locator('input')).to_be_checked(checked=old)
    check_requests(mock, batches, MODEL_B, start)
    expect(page.locator('#ai-next')).to_have_text('Apply 115 changes')
    expect(page.locator('#world .frame-title').first).to_have_text('Topic 01')
    print('PASS Compare two models, preserving independent edits, unchecked rows and destinations.')


def verify_apply(page, original):
    expected = deepcopy(original)
    for frame in expected['frames']:
        for owner, key in [(frame, 'title'), (frame, 'subtitle'), (frame['items'][0], 'text')]:
            value = owner[key]
            if value not in (*EXCLUDED, SKIP):
                owner[key] = 'A ' + value
    expected['frames'][0]['title'] = EDIT
    page.click('#ai-next')
    expect(page.locator('#orbit-ai')).to_have_count(0)
    assert save(page) == expected
    page.click('#undo')
    assert save(page) == original
    print('PASS Apply exactly the 115 selected changes across four batches and undo in one step.')


def exercise(browser, url):
    with browser.new_context(service_workers='block', reduced_motion='reduce',
                             viewport=dict(width=1440, height=920)) as context:
        context.set_default_timeout(8000)
        mock = mock_openrouter(context, url)
        page = context.new_page()
        mock_replies(page, mock)
        page.goto(url)
        load(page, large_deck())
        original = save(page)
        batches = approved_batches(original)
        page.click('#open-ai')
        select(page, 'mode', 'cloud')
        select(page, 'task', 'revise')
        page.uncheck('#ai-include-structure')
        model = page.input_value('#ai-router-model')
        connect(page)
        approve(page)
        assert not mock.prompts
        interrupt(page, mock, batches, model)
        compare(page, mock, batches, model)
        verify_apply(page, original)
        assert len(mock.prompts) == 10 and not mock.errors, mock.errors


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url', nargs='?', default='http://127.0.0.1:3000/')
    parser.add_argument('--engine', choices=['chromium', 'firefox', 'webkit'], default='chromium')
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = getattr(pw, args.engine).launch()
        exercise(browser, args.url)
        browser.close()
