"""Real Orbit provider UI. All endpoints except the local editor are mocked."""
import argparse
import json

from playwright.sync_api import expect, sync_playwright

from ai_cloud import KEY, mock_openrouter
from ai_editor_cloud import connect, select
from chapters import save
from publish import SECRET, fixture


OPENAI = 'https://api.openai.com/v1'
OPENROUTER = 'https://openrouter.ai/api/v1'
OLLAMA = 'http://localhost:11434/v1'
LMSTUDIO = 'http://localhost:1234/v1'
CUSTOM = 'https://models.example.test/proxy/v1'
TOKEN = 'synthetic-only-provider-credential'
TOPIC = 'Prepare to repot the herbs.'
REPLY = 'Choose a larger pot for the herbs.'


def exercise(browser, url):
    context = browser.new_context(locale='en-US', service_workers='block', viewport=dict(width=1420, height=920),
                                  reduced_motion='reduce')
    context.set_default_timeout(6500)
    router = mock_openrouter(context, url)
    calls, console = [], []
    mode = 'normal'

    def provider(route):
        req = route.request
        if req.url.startswith('https://openrouter.ai/') and req.headers.get('authorization') != 'Bearer ' + TOKEN:
            return route.fallback()
        headers = {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type, Authorization',
                   'Access-Control-Allow-Methods': 'POST, OPTIONS'}
        if req.method == 'OPTIONS':
            return route.fulfill(status=204, headers=headers)
        calls.append((req.url, req.headers.get('authorization'), req.post_data_json))
        if 'referer' in req.headers or 'cookie' in req.headers:
            router.errors.append('Metadata leak')
        if mode == 'error':
            return route.fulfill(status=403, json={'error': TOKEN}, headers=headers)
        if mode == 'cors':
            return route.abort('failed')
        if mode == 'redirect':
            return route.fulfill(status=307, headers={**headers, 'Location': 'https://unrelated.invalid/rejected'})
        content = TOKEN if mode == 'echo' else REPLY
        return route.fulfill(json={'choices': [{'finish_reason': 'stop', 'message': {'content': content}}]},
                             headers=headers)

    context.route('**/chat/completions', provider)
    lookups = []
    admin = []

    def ollama_api(route):
        req = route.request
        headers = {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type',
                   'Access-Control-Allow-Methods': 'GET, DELETE, OPTIONS'}
        if req.method == 'OPTIONS':
            return route.fulfill(status=204, headers=headers)
        assert not {'authorization', 'cookie', 'referer'} & req.headers.keys()
        admin.append((req.method, req.url, req.post_data_json))
        if req.method == 'DELETE':
            return route.fulfill(status=200, body='', headers=headers)
        route.fulfill(json={'models': [{'name': 'gemma4:12b-mlx', 'size': 100, 'size_vram': 75}]},
                      headers=headers)

    context.route('http://localhost:11434/api/**', ollama_api)

    def local_models(route):
        req = route.request
        lookups.append(req.url)
        assert req.method == 'GET' and req.post_data is None
        assert not {'authorization', 'cookie', 'referer'} & req.headers.keys()
        models = ['gemma4:12b-mlx', 'test:3b'] if req.url.startswith(OLLAMA) else []
        route.fulfill(json={'data': [{'id': model} for model in models]},
                      headers={'Access-Control-Allow-Origin': '*'})

    for base in (OLLAMA, LMSTUDIO):
        context.route(base + '/models', local_models)
    page = context.new_page()
    page.on('console', lambda message: console.append(message.text))
    page.goto(url)
    page.set_input_files('#import-file', dict(name='private.orbit.json', mimeType='application/json',
                                              buffer=json.dumps(fixture()).encode()))
    expect(page.locator('#toast')).to_have_text('Presentation imported')
    original = save(page)
    page.click('#open-ai')
    select(page, 'mode', 'cloud')
    select(page, 'task', 'rewrite')
    page.fill('#ai-text', TOPIC)
    expect(page.locator('#ai-router-model')).to_have_value('openai/gpt-4.1-mini')
    assert not router.requests and not router.auth and not calls
    router.mode = 'catalog_fail'
    expect(page.locator('#ai-router-model')).to_be_hidden()
    expect(page.locator('#ai-billing')).to_be_visible()
    page.locator('#ai-model-options > summary').press('Enter')
    expect(page.locator('#ai-router-model')).to_be_visible()
    page.click('#ai-browse')
    expect(page.locator('#ai-model-status')).to_contain_text('unavailable')
    page.click('#ai-browse')
    router.mode = 'normal'
    page.click('#ai-browse')
    expect(page.locator('#ai-model-list button')).to_have_count(2)
    assert router.requests == ['/api/v1/models'] * 2 and not router.auth and not calls
    page.fill('#ai-search', 'OTHER')
    expect(page.locator('#ai-model-list button')).to_have_count(1)
    page.click('#ai-model-list button')
    expect(page.locator('#ai-router-model')).to_have_value('test/other')
    expect(page.locator('#ai-model-name')).to_have_text('test/other')
    expect(page.locator('#ai-price')).to_contain_text('$0.4')
    connect(page)
    router.answer = REPLY
    assert not router.models
    page.click('#ai-next')
    expect(page.locator('#ai-result')).to_have_value(REPLY)
    assert router.models == ['test/other'] and TOPIC in router.prompts[0]
    page.click('#ai-back')
    page.fill('#ai-router-model', 'openrouter/auto')
    page.click('#ai-next')
    expect(page.locator('#ai-error')).to_be_visible()
    assert router.models == ['test/other'] and not calls
    page.fill('#ai-router-model', 'test/other')
    router.mode = 'denied'
    page.click('#ai-next')
    expect(page.locator('#ai-error')).to_contain_text('credits')
    assert router.models == ['test/other'] * 2 and not calls
    prior_requests = router.requests.copy()
    print('PASS Explicit public model list, retry, search, price, selected model and no silent fallback')

    def confirm(base, model, key=''):
        before = len(calls)
        expect(page.locator('#ai-next')).to_have_text('Use for this tab')
        if key:
            page.fill('#ai-key', key)
        page.click('#ai-next')
        expect(page.locator('#ai-host')).to_contain_text(base)
        expect(page.locator('#ai-remote-model')).to_contain_text(model)
        expect(page.locator('#ai-key')).to_have_value('')
        assert len(calls) == before

    def generate(base, model, key=''):
        before = len(calls)
        page.click('#ai-next')
        expect(page.locator('#ai-review')).to_be_visible()
        expect(page.locator('#ai-result')).to_have_value(REPLY)
        assert len(calls) == before + 1
        target, bearer, body = calls[-1]
        assert target == base + '/chat/completions'
        assert bearer == ('Bearer ' + key if key else None)
        assert body['model'] == model and TOPIC in body['messages'][0]['content']
        assert all(value not in json.dumps(body) for value in (TOKEN, KEY, SECRET, 'Reveal 0'))
        assert 'tools' not in body and 'models' not in body
        page.click('#ai-back')

    select(page, 'mode', 'custom')
    expect(page.locator('#ai-key')).to_have_attribute('type', 'password')
    page.click('#ai-next')
    expect(page.locator('#ai-error')).to_be_visible()
    page.fill('#ai-key', TOKEN)
    page.select_option('#ai-service', 'other')
    expect(page.locator('#ai-key')).to_have_value('')
    page.fill('#ai-url', 'http://untrusted.example.test/v1')
    page.fill('#ai-custom-model', 'team/test')
    page.click('#ai-next')
    expect(page.locator('#ai-error')).to_contain_text('HTTPS')
    page.fill('#ai-key', TOKEN)
    page.fill('#ai-url', CUSTOM)
    expect(page.locator('#ai-key')).to_have_value('')
    assert not calls

    # A signed-in session must never supply a key for the manual preset.
    page.fill('#ai-key', TOKEN)
    page.select_option('#ai-service', 'openrouter')
    expect(page.locator('#ai-key')).to_have_value('')
    expect(page.locator('#ai-url')).to_have_value(OPENROUTER)
    expect(page.locator('#ai-url')).not_to_be_editable()
    expect(page.locator('#ai-custom-model')).to_have_value('openai/gpt-4.1-mini')
    expect(page.locator('#ai-key-hint')).to_contain_text('required')
    for notice in ('this tab only', '$1', 'one-hour', 'do not apply'):
        expect(page.locator('#ai-trust')).to_contain_text(notice)
    page.click('#ai-next')
    expect(page.locator('#ai-error')).to_contain_text('API key')
    expect(page.locator('#ai-custom-form')).to_be_visible()
    page.fill('#ai-key', TOKEN)
    select(page, 'mode', 'cloud')
    expect(page.locator('#ai-use-key')).to_be_hidden()
    page.click('#ai-connect')
    page.click('#ai-use-key')
    expect(page.locator('#ai-service')).to_have_value('openrouter')
    expect(page.locator('#ai-custom-model')).to_have_value('test/other')
    expect(page.locator('#ai-key')).to_have_value('')
    expect(page.locator('#ai-key')).to_be_focused()
    confirm(OPENROUTER, 'test/other', TOKEN)
    select(page, 'mode', 'cloud')
    expect(page.locator('#ai-use-key')).to_be_hidden()
    expect(page.locator('#ai-next')).to_have_text('Connect OpenRouter')
    select(page, 'mode', 'custom')
    expect(page.locator('#ai-host')).to_have_text(OPENROUTER)
    assert router.requests == prior_requests and len(router.auth) == 1 and not calls
    generate(OPENROUTER, 'test/other', TOKEN)
    body = calls[-1][2]
    assert body['provider'] == dict(data_collection='deny', allow_fallbacks=False)
    assert body['plugins'] == [dict(id='web', enabled=False)]
    page.click('#ai-forget')
    expect(page.locator('#ai-key')).to_have_value('')
    print('PASS OpenRouter preset, explicit key, independent sign-in, model transfer and private routing')

    page.select_option('#ai-service', 'openai')
    confirm(OPENAI, 'gpt-4.1-mini', TOKEN)
    generate(OPENAI, 'gpt-4.1-mini', TOKEN)
    page.click('#ai-forget')
    expect(page.locator('#ai-key')).to_have_value('')
    select(page, 'mode', 'device')
    page.click('#ai-model-manager > summary')
    page.click('[data-server=ollama]')
    expect(page.locator('#ai-find-models')).to_be_focused()
    expect(page.locator('#ai-custom-model')).to_have_value('')
    expect(page.locator('#ai-api-kind')).to_have_text('Ollama · Local API')
    remove = page.locator('#ai-delete-ollama')
    expect(remove).to_be_hidden()
    assert not lookups and not admin
    page.fill('#ai-key', TOKEN)
    page.click('#ai-find-models')
    models = page.locator('#ai-server-models')
    expect(models).to_be_focused()
    expect(models).to_have_value('')
    expect(models.locator('option')).to_have_count(3)
    assert lookups == [OLLAMA + '/models']
    expect(remove).to_be_hidden()
    models.select_option('test:3b')
    warnings = []

    def answer(dialog):
        warnings.append(dialog.message)
        assert dialog.type == 'confirm' and 'test:3b' in dialog.message and 'All apps' in dialog.message
        dialog.dismiss() if len(warnings) == 1 else dialog.accept()

    page.once('dialog', answer)
    remove.click()
    assert not admin
    page.once('dialog', answer)
    remove.click()
    expect(page.locator('#ai-server-status')).to_have_text('Deleted “test:3b” from Ollama.')
    assert admin == [('DELETE', 'http://localhost:11434/api/delete', {'model': 'test:3b'})]
    expect(remove).to_be_hidden()
    page.click('#ai-find-models')
    expect(models).to_be_visible()
    # A confirmed tab can remove its model only after a new list check.
    models.select_option('test:3b')
    confirm(OLLAMA, 'test:3b')
    page.once('dialog', answer)
    page.click('#ai-delete-current')
    expect(page.locator('#ai-configured')).to_be_hidden()
    expect(page.locator('#ai-server-status')).to_have_text('Deleted “test:3b” from Ollama.')
    assert admin == [('DELETE', 'http://localhost:11434/api/delete', {'model': 'test:3b'})] * 2
    assert lookups == [OLLAMA + '/models'] * 3
    page.fill('#ai-key', TOKEN)
    page.click('#ai-find-models')
    expect(models).to_be_visible()
    page.click('#ai-next')
    expect(page.locator('#ai-error')).to_be_visible()
    models.select_option('gemma4:12b-mlx')
    confirm(OLLAMA, 'gemma4:12b-mlx')
    expect(page.locator('#ai-provider-name')).to_have_text('Ollama')
    expect(remove).to_be_hidden()
    page.click('#ai-check-hardware')
    expect(page.locator('#ai-api-hardware')).to_contain_text('CPU and GPU memory')
    assert admin[2:] == [('GET', 'http://localhost:11434/api/ps', None)]
    generate(OLLAMA, 'gemma4:12b-mlx', TOKEN)
    page.click('#ai-forget')
    page.select_option('#ai-service', 'lmstudio')
    expect(page.locator('#ai-check-hardware')).to_be_hidden()
    expect(page.locator('#ai-api-kind')).to_have_text('LM Studio · Local API')
    expect(remove).to_be_hidden()
    expect(models).to_be_hidden()
    expect(models.locator('option')).to_have_count(0)
    page.click('#ai-find-models')
    expect(page.locator('#ai-server-status')).to_contain_text('No compatible models')
    assert lookups == [OLLAMA + '/models'] * 4 + [LMSTUDIO + '/models']
    page.fill('#ai-custom-model', 'lm-model')
    confirm(LMSTUDIO, 'lm-model')
    generate(LMSTUDIO, 'lm-model')
    page.click('#ai-forget')
    page.select_option('#ai-service', 'other')
    expect(page.locator('#ai-api-kind')).to_have_text('Custom API')
    expect(page.locator('#ai-find-models')).to_be_hidden()
    page.fill('#ai-url', CUSTOM + '/')
    page.fill('#ai-custom-model', 'team/test')
    confirm(CUSTOM, 'team/test', TOKEN)
    generate(CUSTOM, 'team/test', TOKEN)
    print('PASS Confirmation sends nothing, OpenAI, Ollama, LM Studio, HTTPS, host changes clear the key')

    # Playwright's WebKit port cannot fulfill 3xx. Verify the fetch policy
    # there directly, and exercise an intercepted 307 on the other engines.
    webkit = browser.browser_type.name == 'webkit'
    for mode in ('error', 'cors', 'echo') + (() if webkit else ('redirect',)):
        before = len(calls)
        page.click('#ai-next')
        expect(page.locator('#ai-error')).to_be_visible()
        expect(page.locator('#ai-review')).to_be_hidden()
        assert len(calls) == before + 1
        assert calls[-1][0] == CUSTOM + '/chat/completions'
        assert TOKEN not in page.inner_text('#orbit-ai')
    page.evaluate("""() => {
        const original = window.fetch;
        window.fetch = (url, opts) => {
          window.fetch = original;
          window.started = url;
          window.redirectPolicy = opts.redirect;
          return new Promise((resolve, reject) => opts.signal.addEventListener('abort', () => {
            window.stopped = true;
            reject(opts.signal.reason);
          }));
        };
    }""")
    page.click('#ai-next')
    page.wait_for_function('window.started')
    assert page.evaluate('window.started') == CUSTOM + '/chat/completions'
    assert page.evaluate('window.redirectPolicy') == 'error'
    page.click('#ai-back')
    page.wait_for_function('window.stopped')
    expect(page.locator('#ai-review')).to_be_hidden()
    assert router.requests == prior_requests
    page.click('#ai-close')
    assert save(page) == original
    stored = page.evaluate('JSON.stringify([localStorage,sessionStorage])')
    for sensitive in [KEY, TOKEN]:
        assert sensitive not in stored and sensitive not in str(console)
    page.reload()
    page.click('#open-ai')
    select(page, 'mode', 'custom')
    expect(page.locator('#ai-custom-form')).to_be_visible()
    expect(page.locator('#ai-key')).to_have_value('')
    assert not router.errors, router.errors
    print('PASS Server errors, blocked request, credential echo, redirect refusal, Stop, no fallback or key persistence')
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
