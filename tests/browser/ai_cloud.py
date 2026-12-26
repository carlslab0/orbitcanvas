"""Offline Playwright tests for OpenRouter OAuth, with all traffic intercepted."""
import argparse
import base64
import hashlib
from datetime import datetime, timedelta, timezone
from pathlib import Path
from types import SimpleNamespace
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import sync_playwright


ROOT = Path(__file__).resolve().parents[2]
APP = 'https://orbit.test/subpath/'
EDITOR = APP + 'index.html?private=link#secret'
KEY = 'sk-or-v1-' + '0' * 64  # synthetic, never transmitted
HARNESS = """<!doctype html>
<meta name=referrer content=unsafe-url>
<button>Connect</button><script type=module>
import * as cloud from './ai/ai-cloud.js';
window.cloud = cloud;
window.track = promise => {
  window.result = null;
  promise.then(text => window.result = text ?? 'OK', e => window.result = e.name + ' ' + e.message);
};
document.querySelector('button').onclick = () => {
  window.controller = new AbortController();
  track(cloud.cloudConnect({signal: controller.signal}));
};
</script>"""


def mock_openrouter(context, local_url=None):
    if local_url:
        assert urlsplit(local_url).hostname in ('localhost', '127.0.0.1', '::1')
    mock = SimpleNamespace(errors=[], requests=[], auth=[], exchanges=[], prompts=[], models=[],
                           mode='normal', answer=' Draft ')

    def intercept(route):
        req = route.request
        url = urlsplit(req.url)
        path = url.path
        if local_url and url.netloc == urlsplit(local_url).netloc and url.scheme == urlsplit(local_url).scheme:
            return route.continue_()
        if url.netloc == 'orbit.test':
            if path == '/subpath/index.html':
                return route.fulfill(content_type='text/html', body=HARNESS)
            if path in ('/subpath/ai/ai-cloud.js', '/subpath/ai-cloud.html'):
                return route.fulfill(path=ROOT / 'web' / path.removeprefix('/subpath/'))
        if url.netloc != 'openrouter.ai' or 'referer' in req.headers or 'cookie' in req.headers:
            mock.errors.append('Unexpected host or metadata ' + path)
            return route.abort()
        if path == '/auth':
            query = {k: v[0] for k, v in parse_qs(url.query).items()}
            mock.auth.append(query)
            return route.fulfill(content_type='text/html', body="""<button>Approve</button>
              <script>
                const q = new URLSearchParams(location.search);
                document.querySelector('button').onclick = () => {
                  if (!window.opener && !document.referrer) {
                    const state = q.get('state');
                    location.replace(q.get('callback_url') + '?state=' + state + '&code=authorization');
                  }
                };
              </script>""")
        headers = {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type, Authorization'}
        if req.method == 'OPTIONS':
            return route.fulfill(status=204, headers=headers)
        mock.requests.append(path)
        if path == '/api/v1/models' and req.method == 'GET' and 'authorization' not in req.headers:
            if mock.mode == 'catalog_fail':
                return route.fulfill(status=401, headers=headers)
            chat = dict(architecture=dict(input_modalities=['text', 'image'], output_modalities=['text']),
                        pricing=dict(prompt='0.0000004', completion='0.0000016'))
            return route.fulfill(headers=headers, json={'data': [
                dict(chat, id='test/other', name='Zed'),
                dict(chat, id='openai/gpt-4.1-mini', name='Alpha'),
                dict(chat, id='test/other', name='Duplicate'),
                dict(chat, id='test/drawing', architecture=dict(input_modalities=['text'], output_modalities=['image'])),
                dict(chat, id='test/ears', architecture=dict(input_modalities=['audio'], output_modalities=['text'])),
                dict(chat, id='test/other:batch'), dict(chat, id='test/other:online'), dict(chat, id='openrouter/auto'),
                dict(chat, id='test/nontalking', endpoints=['/api/v1/responses']), None,
            ]})
        if path == '/api/v1/auth/keys' and 'authorization' not in req.headers:
            mock.exchanges.append(req.post_data_json)
            return route.fulfill(json={'key': KEY}, headers=headers)
        if req.headers.get('authorization') != 'Bearer ' + KEY:
            mock.errors.append('Unexpected authorization header')
            return route.abort()
        if path == '/api/v1/key':
            if mock.mode == 'revoked':
                return route.fulfill(status=401, headers=headers)
            expires = datetime.now(timezone.utc) + timedelta(hours=2 if mock.mode == 'too_long' else 1)
            data = dict(expires_at=expires.isoformat(), limit=2 if mock.mode == 'over' else 1,
                        limit_remaining=1, limit_reset='daily' if mock.mode == 'reset' else None)
            if mock.mode == 'missing':
                del data['limit_reset']
            return route.fulfill(json={'data': data}, headers=headers)
        if path == '/api/v1/chat/completions':
            body = req.post_data_json
            mock.prompts.append(body['messages'][0]['content'])
            mock.models.append(body['model'])
            if len(body['messages']) != 1 or body['messages'][0]['role'] != 'user':
                mock.errors.append('Unexpected prompt')
            if ('tools' in body or 'models' in body or body['provider']['data_collection'] != 'deny'
                    or body['provider']['allow_fallbacks'] or body['plugins'] != [{'id': 'web', 'enabled': False}]):
                mock.errors.append('Unexpected routing or tool setting')
            if mock.mode == 'empty':
                return route.fulfill(json={}, headers=headers)
            if mock.mode == 'denied':
                return route.fulfill(status=402, body='private data', headers=headers)
            return route.fulfill(json={'choices': [{'finish_reason': 'stop', 'message': {'content': mock.answer}}]}, headers=headers)
        mock.errors.append('Unexpected request ' + path)
        return route.abort()

    context.route('**/*', intercept)
    context.on('page', lambda p: p.on('pageerror', lambda e: mock.errors.append(str(e))))
    return mock


def exercise(browser):
    context = browser.new_context(service_workers='block', viewport={'width': 320, 'height': 610})
    mock = mock_openrouter(context)
    page = context.new_page()
    page.set_default_timeout(5000)
    page.goto(EDITOR)

    def result():
        page.wait_for_function('window.result != null')
        return page.evaluate('result')

    def generate():
        page.evaluate("track(cloud.cloudGenerate('Selected text'))")
        return result()

    def connect():
        with page.expect_popup() as popup:
            page.click('button')
        other = popup.value
        other.wait_for_url('https://openrouter.ai/auth?**', timeout=5000)
        return other

    assert not page.evaluate('cloud.cloudConnected()')
    assert 'Connect OpenRouter' in generate()
    assert not mock.auth and not mock.requests
    catalog = page.evaluate('cloud.cloudModels()')
    assert [item['id'] for item in catalog] == ['openai/gpt-4.1-mini', 'test/other']
    assert catalog[0]['price'] == '$0.4 in / $1.6 out per 1M tokens'
    assert mock.requests == ['/api/v1/models'] and not mock.auth
    mock.requests.clear()
    popup = connect()
    query = mock.auth[-1]
    assert query['callback_url'] == APP + 'ai-cloud.html'
    assert query['limit'] == '1' and query['expiration'] == '1-hour'
    assert query['code_challenge_method'] == 'S256'
    assert not popup.evaluate('!!window.opener || !!document.referrer')
    assert 'code_verifier' not in query
    assert 'private' not in str(query) and 'secret' not in str(query)
    page.evaluate("new BroadcastChannel('orbit-openrouter-wrong').postMessage('bad')")
    popup.click('button')
    assert result() == 'OK'
    assert page.evaluate('cloud.cloudConnected()')
    assert len(mock.exchanges) == 1 and mock.exchanges[0]['code'] == 'authorization'
    digest = hashlib.sha256(mock.exchanges[0]['code_verifier'].encode()).digest()
    assert base64.urlsafe_b64encode(digest).decode().rstrip('=') == query['code_challenge']
    assert mock.requests == ['/api/v1/auth/keys', '/api/v1/key']
    assert generate() == 'Draft'
    assert mock.prompts == ['Selected text']
    assert mock.models == ['openai/gpt-4.1-mini']
    mock.mode = 'catalog_fail'
    assert 'catalog' in page.evaluate("cloud.cloudModels().catch(e => e.message)")
    assert page.evaluate('cloud.cloudConnected()')
    mock.mode = 'normal'
    assert page.evaluate("cloud.cloudGenerate('Another text', {model:'test/other'})") == 'Draft'
    assert mock.models == ['openai/gpt-4.1-mini', 'test/other']
    before = len(mock.requests)
    for model in ('', 'openrouter/auto', 'openai/gpt-4.1-mini:online', 'test/other:batch', 'test/search'):
        assert 'text chat model' in page.evaluate(
            "model => cloud.cloudGenerate('No fallback', {model}).catch(e => e.message)", model)
    assert len(mock.requests) == before
    assert not page.evaluate('localStorage.length + sessionStorage.length')
    assert not context.cookies()
    # Cancel while checking the key and while awaiting the model. Hold the
    # latter response in a local mock to exercise the actual AbortSignal.
    before = len(mock.requests)
    page.evaluate("""() => {
        window.controller = new AbortController();
        track(cloud.cloudGenerate('Selected text', {
          signal: controller.signal, onStatus: () => controller.abort()
        }));
    }""")
    assert 'AbortError' in result() and len(mock.requests) == before
    page.evaluate("""() => {
        window.originalFetch = fetch;
        window.fetch = (url, opts) => {
          if (!url.endsWith('chat/completions')) return originalFetch(url, opts);
          window.promptCount = (window.promptCount || 0) + 1;
          return new Promise((resolve, reject) => {
            opts.signal.addEventListener('abort', () => reject(opts.signal.reason));
          });
        };
        track(cloud.cloudGenerate('Selected text'));
    }""")
    page.wait_for_function('window.promptCount === 1')
    assert 'Cancel' in page.evaluate("cloud.cloudGenerate('duplicate').catch(e => e.message)")
    page.evaluate('() => { cloud.cloudDisconnect(); window.fetch = originalFetch; }')
    assert 'AbortError' in result() and not page.evaluate('cloud.cloudConnected()')
    assert page.evaluate('promptCount') == 1
    connect().click('button')
    assert result() == 'OK'
    mock.mode = 'empty'
    assert 'no usable text' in generate()
    mock.mode = 'denied'
    message = generate()
    assert 'credits' in message and 'private' not in message
    mock.mode = 'over'
    assert 'one-hour key' in generate()
    assert mock.requests[-1] == '/api/v1/key' and not page.evaluate('cloud.cloudConnected()')
    for mode in ('too_long', 'reset', 'missing'):
        mock.mode = mode
        connect().click('button')
        assert 'one-hour key' in result() and not page.evaluate('cloud.cloudConnected()')

    mock.mode = 'normal'
    connect()
    page.evaluate('controller.abort()')
    assert 'AbortError' in result()
    assert not page.evaluate('cloud.cloudConnected()')
    assert len({q['state'] for q in mock.auth}) == len({q['code_challenge'] for q in mock.auth}) == len(mock.auth)

    # A popup blocker must not lead to an OAuth redirect in the editor.
    page.evaluate('() => { window.open = () => null; }')
    page.click('button')
    href = page.locator('dialog a').get_attribute('href')
    assert href.startswith('https://openrouter.ai/auth?') and 'callback_url' not in href
    page.fill('dialog input', 'authorization')
    page.click('dialog button[value=connect]')
    assert result() == 'OK'
    mock.mode = 'revoked'
    assert 'revoked' in generate()
    assert not page.evaluate('cloud.cloudConnected()')
    page.click('button')
    page.click('dialog button[type=button]')
    assert 'not completed' in result()
    page.click('button')
    page.fill('dialog input', 'authorization')
    mock.mode = 'normal'
    page.click('dialog button[value=connect]')
    assert result() == 'OK'
    page.evaluate('cloud.cloudDisconnect()')
    assert 'Connect OpenRouter' in generate()
    # A portable single HTML file on HTTPS has no sibling callback document.
    # It must use the one-time code flow even when popups are permitted.
    page.reload()
    page.evaluate("""async moduleURL => {
        window.embedded = await import(moduleURL);
        window.open = () => { window.didOpen = true; return null; };
        track(window.embedded.cloudConnect());
    }""", 'data:text/javascript;base64,' + base64.b64encode((ROOT / 'web/ai/ai-cloud.js').read_bytes()).decode())
    assert 'callback_url' not in page.locator('dialog a').get_attribute('href')
    assert not page.evaluate('window.didOpen')
    page.click('dialog button[type=button]')
    assert 'not completed' in result()
    assert not mock.errors, mock.errors
    assert page.url == EDITOR
    context.close()
    print('PASS OAuth PKCE, metadata isolation, key validation, disconnect, cancellation and popup fallback')


if __name__ == '__main__':
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument('--engine', choices=['chromium', 'firefox', 'webkit'], default='chromium')
    with sync_playwright() as pw:
        browser = getattr(pw, args.parse_args().engine).launch()
        exercise(browser)
        browser.close()
