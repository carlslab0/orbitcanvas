"""Switch OpenRouter accounts after a 402 in a standalone Orbit.html, entirely offline."""
import argparse
import re
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect, sync_playwright

from ai_editor_cloud import select


# Record the account on every request, including the preflight before each rewrite.
ROUTER = """
window.calls = [];
window.fetch = async (url, opts) => {
    const keys = ['1', '2'].map(n => 'sk-or-v1-' + n.repeat(64));
    const path = String(url).replace('https://openrouter.ai/api/v1/', '');
    const account = keys.findIndex(key => opts.headers.Authorization === 'Bearer ' + key) + 1;
    calls.push([opts.method, path, account]);
    if (path === 'auth/keys') {
        const body = JSON.parse(opts.body);
        const index = ['first-code', 'second-code'].indexOf(body.code);
        if (index < 0 || !body.code_verifier || opts.headers.Authorization ||
            opts.body.includes('PRIVATE TOPIC') || keys.some(key => opts.body.includes(key)))
            throw Error('Unexpected code exchange');
        return Response.json({key:keys[index]});
    }
    if (account && path === 'key' && !opts.body)
        return Response.json({data:{limit:1, limit_remaining:account === 1 ? 0.25 : 0.75,
            limit_reset:null, expires_at:new Date(Date.now() + 3600000).toISOString()}});
    if (account && path === 'chat/completions') {
        const body = JSON.parse(opts.body);
        if (body.model !== 'openai/gpt-4.1-mini' || !body.messages[0].content.includes('PRIVATE TOPIC'))
            throw Error('Unexpected rewrite');
        if (account === 1) return Response.json({error:{code:402, message:'PRIVATE RESPONSE',
            metadata:{limit_source:'openrouter_credits'}}}, {status:402});
        return Response.json({choices:[{finish_reason:'stop', message:{content:'Updated copy'}}]});
    }
    throw Error('Unexpected request');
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
        page.goto(path.resolve(strict=True).as_uri())
        expect(page.locator('#file-toggle')).to_be_enabled()
        if page.is_visible('#welcome'):
            page.click('#welcome-dismiss')
        page.click('#open-ai')
        select(page, 'mode', 'cloud')
        expect(page.locator('#ai-provider-name')).to_have_text('OpenRouter')
        page.select_option('#ai-task-list', 'rewrite')
        page.fill('#ai-text', 'PRIVATE TOPIC')
        primary = page.locator('#ai-next')
        switch = page.locator('#orbit-ai footer button#ai-switch-account')
        disconnect = page.locator('#ai-connect')
        budget = page.locator('#ai-key-budget')
        panel = page.locator('#ai-switch-panel')

        def check_inputs():
            expect(page.locator('#ai-text')).to_have_value('PRIVATE TOPIC')
            expect(page.locator('#ai-router-model')).to_have_value('openai/gpt-4.1-mini')

        def check_footer():
            # A normal Playwright click would automatically scroll a misplaced button into view.
            assert page.locator('#ai-scroll').evaluate('el => { el.scrollTop = el.scrollHeight; return el.scrollTop > 0 }')
            for button in (switch, disconnect, primary):
                expect(button).to_be_enabled()
                expect(button).to_be_in_viewport(ratio=0.99)

        def approve(button, code, account):
            button.click()
            dialog = page.locator('dialog[aria-labelledby=orbit-auth-title]')
            url = urlsplit(dialog.locator('a').get_attribute('href'))
            assert (url.scheme, url.netloc, url.path) == ('https', 'openrouter.ai', '/auth')
            query = parse_qs(url.query)
            assert 'callback_url' not in query and query['expiration'] == ['1-hour']
            assert query['code_challenge_method'] == ['S256']
            dialog.locator('input').fill(code)
            dialog.locator('button[value=connect]').click()
            expect(disconnect).to_be_visible()
            expect(disconnect).to_have_text('Disconnect')
            expect(primary).to_have_text('Rewrite text')
            assert page.evaluate('calls.splice(0)') == [['POST', 'auth/keys', 0], ['GET', 'key', account]]
            check_inputs()
            return query['code_challenge'][0]

        expect(switch).to_be_hidden()
        expect(primary).to_have_text('Connect OpenRouter')
        first = approve(primary, 'first-code', 1)
        expect(budget).to_contain_text('$0.25')
        page.set_viewport_size(dict(width=390, height=700))
        check_footer()
        primary.click()
        expect(page.locator('#ai-error')).to_contain_text('OpenRouter')
        assert 'PRIVATE RESPONSE' not in page.inner_text('#orbit-ai')
        assert page.evaluate('calls.splice(0)') == [['GET', 'key', 1], ['POST', 'chat/completions', 1]]
        check_footer()

        switch.click()
        expect(disconnect).to_be_hidden()
        expect(budget).not_to_contain_text('$0.25')
        expect(panel).to_be_visible()
        expect(panel.locator('a[href="https://openrouter.ai/"], a[href^="https://openrouter.ai/settings"]').first).to_be_visible()
        expect(switch).to_be_hidden()
        check_inputs()
        assert not page.evaluate('calls')
        second = approve(panel.locator('#ai-reconnect'), 'second-code', 2)
        assert first != second
        expect(budget).to_contain_text('$0.75')
        expect(panel).to_be_hidden()
        check_footer()
        primary.click()
        expect(page.locator('#ai-result')).to_have_value('Updated copy')
        assert page.evaluate('calls.splice(0)') == [['GET', 'key', 2], ['POST', 'chat/completions', 2]]
        page.fill('#ai-result', 'My reviewed copy')
        switch.click()
        expect(panel).to_be_visible()
        page.keyboard.press('Escape')
        expect(page.locator('#ai-result')).to_have_value('My reviewed copy')
        expect(disconnect).to_be_hidden()
        assert not page.evaluate('calls')
        page.click('#ai-back')
        expect(primary).to_have_text('Connect OpenRouter')
        approve(primary, 'second-code', 2)
        check_footer()
        disconnect.click()
        expect(primary).to_have_text('Connect OpenRouter')
        expect(disconnect).to_be_hidden()
        expect(switch).to_be_hidden()
        expect(primary).to_be_focused()
        assert not page.evaluate('calls')
        assert not errors, errors
        print('PASS Portable account switch after 402, fresh sign-in, explicit rewrite and narrow-screen disconnect')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('path', type=Path, help='Portable HTML file produced by portable.py')
    parser.add_argument('--engine', choices=['chromium', 'firefox', 'webkit'], default='chromium')
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = getattr(pw, args.engine).launch()
        exercise(browser, args.path)
        browser.close()
