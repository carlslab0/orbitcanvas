"""Exercise OpenRouter sign-in in a standalone Orbit.html, entirely offline."""
import argparse
import re
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

from ai_editor_cloud import select


# Keep CORS and live accounts out of the fixture. The real file, dialog, fetch
# arguments, response reader, abort signal and expiry timer are still exercised.
ROUTER = """
window.calls = [];
window.fetch = async (url, opts) => {
    const key = 'sk-or-v1-' + '0'.repeat(64);
    const path = String(url).replace('https://openrouter.ai/api/v1/', '');
    calls.push((opts?.method || 'GET') + ' ' + path);
    if (path === 'chat/completions' && window.mode === 'direct') {
        const body = JSON.parse(opts.body);
        if (body.model !== 'test/other' || !opts.body.includes('PRIVATE TOPIC') ||
            opts.headers.Authorization !== 'Bearer synthetic-personal' ||
            body.provider.data_collection !== 'deny' || body.provider.allow_fallbacks !== false)
            throw Error('Unexpected generation');
        return Response.json({choices:[{finish_reason:'stop', message:{content:'Updated copy'}}]});
    }
    if (path === 'auth/keys') {
        const body = JSON.parse(opts.body);
        if (body.code !== 'authorization' || !body.code_verifier || opts.headers.Authorization ||
            opts.body.includes('PRIVATE TOPIC')) throw Error('Invalid exchange');
    } else if (path !== 'key' || opts.headers.Authorization !== 'Bearer ' + key) {
        throw Error('Unexpected request');
    }
    if (window.mode === path)
        return Response.json({error: {message: 'PRIVATE RESPONSE'}}, {status: 402});
    if (window.mode === 'embedded' && path === 'key')
        return Response.json({error: {code: 402, message:'PRIVATE RESPONSE',
            metadata:{limit_source:'openrouter_workspace_budget',remedy_hint:'PRIVATE HINT'}}});
    if (window.mode === 'hold-' + path) return new Promise((resolve, reject) => {
        opts.signal.addEventListener('abort', () => {
            window.aborted = true;
            reject(opts.signal.reason);
        });
    });
    if (path === 'auth/keys') return Response.json({key});
    return Response.json({data: {limit: 1, limit_remaining: 0.75, limit_reset: null,
        expires_at: new Date(Date.now() + 3600000).toISOString()}});
};
"""


def exercise(browser, path):
    with browser.new_context(offline=True, service_workers='block', reduced_motion='reduce',
                             viewport=dict(width=1440, height=920)) as context:
        errors = []
        context.on('weberror', lambda event: errors.append(str(event.error)))
        context.route(re.compile('^https?://'), lambda route: route.abort())
        context.add_init_script(ROUTER)
        page = context.new_page()
        page.set_default_timeout(7000)
        page.clock.install()
        page.goto(path.resolve(strict=True).as_uri())
        expect(page.locator('#file-toggle')).to_be_enabled()
        if page.is_visible('#welcome'):
            page.click('#welcome-dismiss')
        page.click('#open-ai')
        select(page, 'mode', 'cloud')
        expect(page.locator('#ai-provider-name')).to_have_text('OpenRouter')
        page.fill('#ai-text', 'PRIVATE TOPIC')
        primary = page.locator('#ai-next')
        budget = page.locator('#ai-key-budget')
        error = page.locator('#ai-error')
        exchange = ['POST auth/keys']
        verify = exchange + ['GET key']

        def connect(mode, code='authorization'):
            page.evaluate('mode => window.mode = mode', mode)
            expect(primary).to_have_text('Connect OpenRouter')
            primary.click()
            dialog = page.locator('dialog[aria-labelledby=orbit-auth-title]')
            assert 'callback_url' not in dialog.locator('a').get_attribute('href')
            dialog.locator('input').fill(code)
            dialog.locator('button[value=connect]').click()

        messages = {}
        for mode, stage, requests in [('auth/keys', 'code exchange', exchange), ('key', 'key verification', verify)]:
            connect(mode)
            expect(error).to_be_visible()
            messages[stage] = error.inner_text()
            assert page.evaluate('calls.splice(0)') == requests
        for stage, message in messages.items():
            assert stage in message.lower() and '(402)' in message and 'PRIVATE RESPONSE' not in message, messages

        connect('embedded')
        expect(error).to_contain_text('workspace budget')
        assert 'PRIVATE' not in error.inner_text() and page.evaluate('calls.splice(0)') == verify

        connect('no-call', 'sk-or-v1-' + '0' * 64)
        expect(error).to_contain_text('API key')
        assert not page.evaluate('calls')

        for path, stage, requests in [('auth/keys', 'code exchange', exchange), ('key', 'key verification', verify)]:
            connect('hold-' + path)
            page.wait_for_function(f'calls.length === {len(requests)}')
            expect(page.locator('#ai-status')).to_contain_text('Exchanging' if path == 'auth/keys' else 'Verifying')
            page.clock.fast_forward(16000)
            expect(error).to_contain_text('Timed out')
            assert stage in error.inner_text() and page.evaluate('calls.splice(0)') == requests
        page.evaluate('window.aborted = false')
        connect('hold-key')
        page.wait_for_function('calls.length === 2')
        page.click('#ai-back')
        page.wait_for_function('window.aborted')
        expect(page.locator('#ai-status')).not_to_contain_text(re.compile(r'may .*?(credit|charg)', re.I))
        assert page.evaluate('calls.splice(0)') == verify

        connect('success')
        expect(page.locator('#ai-connect')).to_be_visible()
        expect(budget).to_be_visible()
        expect(budget).to_contain_text('$0.75')
        expect(budget).to_contain_text('$1')
        page.clock.fast_forward(3601000)
        expect(primary).to_have_text('Connect OpenRouter')
        expect(page.locator('#ai-connect')).to_be_hidden()
        expect(page.locator('#ai-key-budget:visible').filter(has_text='$0.75')).to_have_count(0)
        expect(page.locator('#ai-text')).to_have_value('PRIVATE TOPIC')

        page.click('#ai-model-options > summary')
        page.fill('#ai-router-model', 'test/other')
        page.click('#ai-use-key')
        expect(page.locator('#ai-provider-name')).to_have_text('OpenRouter · API key')
        expect(page.locator('#ai-service')).to_have_value('openrouter')
        expect(page.locator('#ai-url')).to_have_value('https://openrouter.ai/api/v1')
        expect(page.locator('#ai-url')).to_have_js_property('readOnly', True)
        expect(page.locator('#ai-custom-model')).to_have_value('test/other')
        expect(page.locator('#ai-key')).to_have_attribute('type', 'password')
        expect(page.locator('#ai-key')).to_have_value('')
        assert page.evaluate('calls') == verify
        print('PASS Portable sign-in errors, timeouts, cancellation, key budget, expiry and API key shortcut without generation')

        page.click('#ai-providers > summary')
        page.click('#orbit-ai label:has(input[name=ai-mode][value=cloud])')
        page.select_option('#ai-task-list', 'rewrite')
        page.fill('#ai-text', 'PRIVATE TOPIC')
        connect('key')
        expect(error).to_contain_text('key verification')
        page.click('#ai-recover')
        expect(page.locator('#ai-key')).to_be_focused()
        expect(page.locator('#ai-custom-model')).to_have_value('test/other')
        page.fill('#ai-key', 'synthetic-personal')
        primary.click()
        expect(page.locator('#ai-key')).to_have_value('')
        expect(page.locator('#ai-text')).to_have_value('PRIVATE TOPIC')
        assert page.evaluate('calls.splice(0)') == verify * 2
        page.evaluate('window.mode = "direct"')
        primary.click()
        expect(page.locator('#ai-result')).to_have_value('Updated copy')
        assert page.evaluate('calls') == ['POST chat/completions']
        assert not errors, errors
        print('PASS Failed key verification to direct OpenRouter generation with a separate, explicitly confirmed key')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('path', type=Path, help='Portable HTML file produced by portable.py')
    parser.add_argument('--engine', choices=['chromium', 'firefox', 'webkit'], default='chromium')
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = getattr(pw, args.engine).launch()
        exercise(browser, args.path)
        browser.close()
