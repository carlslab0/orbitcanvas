"""Exercise the actual AI editor with a simulated native Prompt API and no external network."""
import json
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright
from frame_sets import download


MODEL = """
const aiTest = globalThis.aiTest = {
  prompts: [], languages: [], destroyed: 0, answer: '', pending: null, aborted: 0
};
Object.defineProperty(globalThis, 'LanguageModel', { configurable: true, value: {
  async availability() { return 'available'; },
  async create({expectedOutputs, monitor}) {
    aiTest.languages.push(expectedOutputs[0].languages[0]);
    monitor(new EventTarget());
    return {
      async prompt(prompt, {signal}) {
        aiTest.prompts.push(prompt);
        if (aiTest.answer === 'wait') {
          signal.addEventListener('abort', () => aiTest.aborted++, {once:true});
          // Simulate a provider completing after Stop.
          return new Promise(resolve => aiTest.pending = resolve);
        }
        if (aiTest.answer === 'reject') throw new DOMException('PRIVATE_MESSAGE', 'NotReadableError');
        return aiTest.answer;
      },
      destroy() { aiTest.destroyed++; }
    };
  }
}});
"""
DRAFT = """# First steps
Find sun | Check which part of the roof gets morning light.
Choose plants | Look for shallow roots.
# Routine
Share the work | Agree on a watering schedule."""


def reply(page, text):
    page.evaluate('value => aiTest.answer = value', text)
    page.click('#ai-next')


def open_ai(page, task):
    if page.locator('#open-ai').is_visible():
        page.click('#open-ai')
    else:
        page.click('#file-toggle')
        page.click('#menu-ai')
    if not page.locator('input[name=ai-mode][value=device]').is_checked():
        page.click('#ai-providers > summary')
        page.click('label:has(input[name=ai-mode][value=device])')
    choice = page.locator(f'input[name=ai-task][value={task}]')
    if not choice.is_checked():
        page.locator(f'label:has(input[name=ai-task][value={task}])').click()
    expect(choice).to_be_checked()
    expect(page.locator('#ai-engine')).to_have_value('native')


def load(page, data):
    # A programmatic file upload bypasses inert while the library starts.
    # Wait until startup has finished opening the current deck.
    expect(page.locator('#deck-name')).to_be_enabled()
    page.set_input_files('#import-file', dict(name='source.orbit.json', mimeType='application/json',
                                              buffer=json.dumps(data).encode()))
    expect(page.locator('#deck-name')).to_have_value(data['title'])


def exercise(page, url):
    page.add_init_script(MODEL)
    page.goto(url)
    expect(page.locator('#world .frame-title').first).to_have_text('Beyond the Horizon')
    if page.locator('#welcome-dismiss').is_visible():
        page.click('#welcome-dismiss')
    data = download(page)
    data['title'] = 'PRIVATE_PROJECT'
    data['story'][0]['notes'] = 'PRIVATE_NOTES'
    data['frames'][0]['items'].append(dict(id='private', type='text', x=45, y=425,
                                           w=310, h=60, fontSize=20, text='PRIVATE_BODY'))
    load(page, data)
    original = download(page)
    page.context.set_offline(True)

    open_ai(page, 'draft')
    expect(page.locator('#ai-next')).to_be_disabled()
    page.click('#ai-example')
    page.select_option('#ai-count', '3')
    assert page.evaluate('aiTest.prompts.length') == 0
    reply(page, 'wait')
    page.wait_for_function('!!aiTest.pending')
    expect(page.locator('#ai-back')).to_have_text('Stop')
    page.click('#ai-back')
    expect(page.locator('#ai-status')).to_contain_text('Stopped')
    assert page.evaluate('aiTest.aborted') == 1
    page.evaluate('answer => aiTest.pending(answer)', DRAFT)
    page.wait_for_function('aiTest.destroyed === 1')
    expect(page.locator('#ai-review')).to_be_hidden()
    reply(page, 'reject')
    expect(page.locator('#ai-error')).to_contain_text('filtered')
    assert 'PRIVATE_MESSAGE' not in page.inner_text('#orbit-ai')
    reply(page, '<img src=x onerror=alert(1)>')
    expect(page.locator('#ai-error')).to_contain_text('plain text')
    reply(page, DRAFT)
    expect(page.locator('#ai-result-title')).to_contain_text('3 slides')
    prompt = page.evaluate('aiTest.prompts.at(-1)')
    assert 'exactly 3 slides' in prompt and 'PRIVATE' not in prompt and 'Beyond the Horizon' not in prompt
    page.click('#ai-close')
    assert download(page) == original
    print('PASS Stop, late response, native refusal, markup rejection and cancel')

    open_ai(page, 'draft')
    page.fill('#ai-text', 'Plan a school garden')
    page.select_option('#ai-count', '3')
    reply(page, DRAFT)
    field = page.locator('#ai-result')
    expect(field).to_be_visible()
    field.fill(field.input_value().replace('Find sun', 'Find daylight'))
    page.select_option('#ai-destination', 'current')
    page.click('#ai-next')
    expect(page.locator('#chapters-summary')).to_contain_text('2 chapters · 3 slides')
    expect(page.locator('#world .frame')).to_have_count(len(original['frames']))
    page.click('#chapters-apply')
    expect(page.locator('#world .frame')).to_have_count(len(original['frames']) + 4)
    edited = download(page)
    assert edited['frames'][-3]['title'] == 'Find daylight'
    assert edited['frames'][-1]['items'][0]['text'] == 'Agree on a watering schedule.'
    page.click('#undo')
    assert download(page) == original
    print('PASS Editable outline, chapter preview, approval and exact undo')

    page.locator('#world .frame-title').first.click()
    open_ai(page, 'rewrite')
    expect(page.locator('#ai-text')).to_have_value(original['frames'][0]['title'])
    page.select_option('#ai-style', 'Shorten')
    page.select_option('#ai-language', 'es')
    reply(page, '**Horizonte**')
    expect(page.locator('#ai-result')).to_have_value('Horizonte')
    assert page.evaluate('aiTest.languages.at(-1)') == 'es'
    prompt = page.evaluate('aiTest.prompts.at(-1)')
    assert 'Shorten' in prompt and 'Spanish' in prompt and 'PRIVATE' not in prompt
    page.fill('#ai-result', 'El horizonte')
    page.click('#ai-next')
    expect(page.locator('#world .frame-title').first).to_have_text('El horizonte')
    page.click('#undo')
    assert download(page) == original
    page.locator('#world [data-item-id=private]').click()
    open_ai(page, 'rewrite')
    expect(page.locator('#ai-text')).to_have_value('PRIVATE_BODY')
    reply(page, 'Next meeting')
    expect(page.locator('#ai-next')).to_have_text('Replace text')
    assert 'PRIVATE_NOTES' not in page.evaluate('aiTest.prompts.at(-1)')
    page.click('#ai-next')
    assert download(page)['frames'][0]['items'][-1]['text'] == 'Next meeting'
    page.click('#undo')
    assert download(page) == original
    print('PASS Selected heading, selected text, rewrite scope, language and undo')

    open_ai(page, 'route')
    page.click('#ai-frames summary')
    page.locator('#ai-frames input').first.uncheck()
    page.fill('#ai-text', 'Team briefing')
    page.select_option('#ai-time', '3')
    reply(page, '4 | Unapproved frame.')
    expect(page.locator('#ai-error')).to_contain_text('invalid stop')
    reply(page, '3 | Ask for a decision.\n1 | Show the overview.')
    expect(page.locator('#ai-result-title')).to_contain_text('2 stops')
    prompt = page.evaluate('aiTest.prompts.at(-1)')
    assert 'PRIVATE' not in prompt and 'Beyond the Horizon' not in prompt and 'Make it real' in prompt
    assert all(frame['id'] not in prompt for frame in original['frames'])
    page.locator('#ai-route textarea').first.fill('Make a decision.')
    page.fill('#ai-name', 'Briefing')
    page.click('#ai-next')
    expect(page.locator('#ai-error')).to_contain_text('different name')
    page.fill('#ai-name', 'Short talk')
    page.click('#ai-next')
    expect(page.locator('#active-route option:checked')).to_have_text('Short talk')
    routed = download(page)
    assert routed['routes'][0]['story'] == original['story']
    assert [stop['notes'] for stop in routed['story']] == ['[90s] Make a decision.', '[90s] Show the overview.']
    assert routed['story'][0]['target']['frameId'] == original['frames'][3]['id']
    page.click('#undo')
    assert download(page) == original
    print('PASS Approved titles only, invalid references, route review, timing, preserved notes and undo')

    open_ai(page, 'draft')
    page.click('#ai-example')
    reply(page, DRAFT)
    expect(page.locator('#ai-review')).to_be_visible()
    # Simulate another project loading asynchronously while the result is under review.
    load(page, {**original, 'title': 'New project'})
    page.click('#ai-next')
    expect(page.locator('#ai-error')).to_contain_text('project changed')
    page.click('#ai-close')
    assert download(page) == {**original, 'title': 'New project'}
    assert page.evaluate('aiTest.destroyed === aiTest.prompts.length')
    print('PASS Stale response blocked and model sessions released')


def run(browser, url):
    context = browser.new_context(viewport=dict(width=1440, height=920), reduced_motion='reduce',
                                  service_workers='block')
    context.set_default_timeout(7500)
    errors, external = [], []
    context.on('weberror', lambda event: errors.append(str(event.error)))

    def route(request):
        target = urlsplit(request.request.url)
        if target.scheme in ('http', 'https') and target.netloc != urlsplit(url).netloc:
            external.append(target.netloc)
            return request.abort()
        request.continue_()

    context.route('**/*', route)
    exercise(context.new_page(), url)
    context.close()
    assert not errors, errors[:2]
    assert not external, external


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = getattr(pw, sys.argv[2] if len(sys.argv) > 2 else 'chromium').launch()
        run(browser, sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:3000/')
        browser.close()
