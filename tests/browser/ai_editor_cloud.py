"""Real Orbit editor + offline OpenRouter and clipboard fixtures. No credentials."""
import argparse
import json

from playwright.sync_api import expect, sync_playwright

from ai_cloud import KEY, mock_openrouter
from chapters import save
from publish import SECRET, fixture


TOPIC = 'Grow a classroom herb garden'
OUTLINE = """# Plant
Find sunlight | Choose a sunny classroom window.
Prepare soil | Fill the pot with soil.
# Maintain
Check moisture | Water when the surface dries."""


def select(page, field, option):
    if field == 'format' and page.locator('#ai-customize:not([open])').count():
        page.click('#ai-customize > summary')
    if field in ('task', 'format'):
        return page.select_option('#ai-task-list' if field == 'task' else '#ai-formats', option)
    if field == 'mode':
        if page.locator(f'input[name=ai-mode][value={option}]').is_checked():
            return
        if page.locator('#ai-providers:not([open])').count():
            page.click('#ai-providers > summary')
    page.click(f'#orbit-ai label:has(input[name=ai-{field}][value={option}])')


def choose_manual(page):
    # Copy/paste is an explicit choice under OpenRouter, even without an account.
    select(page, 'mode', 'cloud')
    if not page.is_checked('#ai-manual'):
        if page.locator('#ai-providers:not([open])').count():
            page.click('#ai-providers > summary')
        page.check('#ai-manual')


def connect(page, cancel=False):
    with page.expect_popup() as popup:
        page.click('#ai-next')
    popup.value.wait_for_url('https://openrouter.ai/auth?**')
    expect(page.locator('#ai-back')).to_have_text('Stop')
    if cancel:
        page.click('#ai-back')
        expect(page.locator('#ai-next')).to_have_text('Connect OpenRouter')
        return
    popup.value.click('button')
    expect(page.locator('#ai-connect')).to_have_text('Disconnect')
    expect(page.locator('#ai-account')).to_contain_text('Connected')


def exercise(browser, url):
    context = browser.new_context(service_workers='block', viewport=dict(width=1440, height=920),
                                  reduced_motion='reduce')
    context.set_default_timeout(6000)
    mock = mock_openrouter(context, url)
    page = context.new_page()
    page.goto(url)
    page.set_input_files('#import-file', dict(name='private.orbit.json', mimeType='application/json',
                                              buffer=json.dumps(fixture()).encode()))
    expect(page.locator('#toast')).to_have_text('Presentation imported')
    original = save(page)
    page.click('#open-ai')
    expect(page.locator('#ai-provider-name')).to_have_text('On this device')
    expect(page.locator('#ai-cloud')).to_be_hidden()
    expect(page.locator('#ai-providers .ai-options')).to_be_hidden()
    select(page, 'mode', 'cloud')
    expect(page.locator('#ai-cloud')).to_be_visible()
    expect(page.locator('#ai-provider-name')).to_have_text('OpenRouter')
    select(page, 'task', 'draft')
    expect(page.locator('#ai-billing')).to_contain_text('$1')
    expect(page.locator('#ai-scope')).to_contain_text('OpenRouter')
    page.fill('#ai-text', TOPIC)
    page.select_option('#ai-count', '3')
    assert not mock.requests and not mock.auth
    connect(page, cancel=True)
    assert not mock.requests
    connect(page)
    assert mock.requests == ['/api/v1/auth/keys', '/api/v1/key']
    assert TOPIC not in str(mock.auth) + str(mock.exchanges)

    # Simulate a delayed provider so Stop must actually abort its request.
    page.evaluate("""() => {
        const original = window.fetch;
        window.fetch = (url, opts) => {
          if (!String(url).endsWith('chat/completions')) return original(url, opts);
          window.fetch = original;
          window.awaitingReply = true;
          return new Promise((resolve, reject) => opts.signal.addEventListener('abort', () => {
            window.stopped = true;
            reject(opts.signal.reason);
          }));
        };
    }""")
    page.click('#ai-next')
    page.wait_for_function('window.awaitingReply')
    page.click('#ai-back')
    page.wait_for_function('window.stopped')
    expect(page.locator('#ai-status')).to_contain_text('credits')
    expect(page.locator('#ai-review')).to_be_hidden()
    expect(page.locator('#ai-text')).to_have_value(TOPIC)

    mock.answer = OUTLINE
    page.click('#ai-next')
    expect(page.locator('#ai-result-title')).to_contain_text('3 slides')
    expect(page.locator('#world .frame')).to_have_count(3)
    assert len(mock.prompts) == 1 and TOPIC in mock.prompts[0]
    assert all(value not in mock.prompts[0] for value in (SECRET, 'Discover', 'Reveal 0', 'frame-0', 'Export options'))
    result = page.input_value('#ai-result')
    page.fill('#ai-result', result.replace('Prepare soil', 'Fill a small pot'))
    page.select_option('#ai-destination', 'current')
    page.click('#ai-next')
    expect(page.locator('#chapters')).to_be_visible()
    expect(page.locator('#world .frame')).to_have_count(3)
    page.click('#chapters-apply')
    approved = save(page)
    assert [f['title'] for f in approved['frames'][-3:]] == ['Find sunlight', 'Fill a small pot', 'Check moisture']
    assert KEY not in json.dumps(approved)
    page.click('#undo')
    assert save(page) == original
    print('PASS Separate connect, cancel, generate, edit, preview, approve, export and undo')

    page.click('#open-ai')
    expect(page.locator('#ai-connect')).to_have_text('Disconnect')
    select(page, 'task', 'route')
    page.click('#ai-frames summary')
    page.locator('#ai-frames input').nth(1).uncheck()
    mock.answer = '2 | Identify the decision.\n1 | Return to the evidence.'
    page.click('#ai-next')
    expect(page.locator('#ai-route textarea')).to_have_count(2)
    assert len(mock.prompts) == 2 and 'Discover' in mock.prompts[-1] and 'Choose' in mock.prompts[-1]
    assert not any(value in mock.prompts[-1] for value in ['Prove', SECRET, 'Reveal', 'frame-0', TOPIC])
    page.click('#ai-close')
    assert save(page) == original
    page.click('#open-ai')
    page.click('#ai-connect')
    expect(page.locator('#ai-next')).to_have_text('Connect OpenRouter')
    expect(page.locator('#ai-status')).to_contain_text('Disconnected')
    page.click('#ai-close')
    stored = page.evaluate('JSON.stringify([localStorage,sessionStorage])')
    assert KEY not in stored and mock.exchanges[-1]['code_verifier'] not in stored
    print('PASS Only checked titles sent, closing discards result, disconnect forgets credentials')

    before = len(mock.requests), len(mock.auth)
    page.evaluate("""() => Object.defineProperty(navigator, 'clipboard', {
        value: {writeText: async text => { window.copied = text; }}
    })""")
    page.click('#fit')
    page.click('#world .item-text[data-item-id="box-0"]')
    page.click('#file-toggle')
    page.click('#menu-ai')
    expect(page.locator('#ai-text')).to_have_value('Reveal 0')
    choose_manual(page)
    expect(page.locator('#ai-next')).to_have_text('Prepare prompt')
    page.click('#ai-next')
    expect(page.locator('#ai-handoff a')).to_have_attribute('href', 'https://chatgpt.com/')
    page.click('#ai-copy')
    copied = page.evaluate('window.copied')
    assert copied == page.input_value('#ai-clipboard')
    assert 'Reveal 0' in copied and 'Reveal 1' not in copied and SECRET not in copied
    page.fill('#ai-paste', '<img src=x onerror=alert(1)>')
    page.click('#ai-next')
    expect(page.locator('#ai-error')).to_be_visible()
    page.fill('#ai-paste', 'A clearer opening')
    page.click('#ai-next')
    expect(page.locator('#world .item-text[data-item-id="box-0"]')).to_have_text('Reveal 0')
    page.fill('#ai-result', 'My reviewed opening')
    page.click('#ai-next')
    assert save(page)['frames'][0]['items'][0]['text'] == 'My reviewed opening'
    page.click('#undo')
    assert save(page) == original
    assert (len(mock.requests), len(mock.auth)) == before and not mock.errors, mock.errors
    print('PASS Manual ChatGPT handoff, invalid response, user approval, exact undo and no cloud calls')
    context.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url', nargs='?', default='http://127.0.0.1:3000/')
    parser.add_argument('--engine', choices=['chromium', 'firefox', 'webkit'], default='chromium')
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = getattr(pw, args.engine).launch()
        exercise(browser, args.url)
        browser.close()
