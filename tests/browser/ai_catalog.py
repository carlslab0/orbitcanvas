"""Opt-in browser acceptance of the public CPU models. Uses disposable storage.

Downloads about 630 MB total. Only a fixed sample prompt is used, offline.
"""
import argparse
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import TimeoutError as PlaywrightTimeout, expect, sync_playwright

from studio_suite import serve


def check_model(context, url, model):
    page = context.new_page()
    page.set_default_timeout(12000)
    seen = []
    errors = []

    def request(req):
        dest = urlsplit(req.url)
        if dest.scheme in ('http', 'https') and dest.netloc != urlsplit(url).netloc:
            seen.append(dest.hostname)
            assert req.method == 'GET' and req.post_data is None

    context.on('request', request)
    page.goto(url)
    page.click('#welcome-dismiss')
    page.click('#open-ai')
    page.select_option('#ai-task-list', 'rewrite')
    page.select_option('#ai-engine', model)
    question = 'The moon travels around Earth.'
    page.fill('#ai-text', question)
    expect(page.locator('#ai-next')).to_have_text('Download model')
    assert not seen, seen

    def response(res):
        if res.status >= 400:
            errors.append((urlsplit(res.url).hostname, res.status))

    def confirm(dialog):
        assert dialog.type == 'confirm' and question not in dialog.message
        dialog.accept()

    page.on('dialog', confirm)
    context.on('response', response)
    page.click('#ai-next')
    page.wait_for_function("""() => document.querySelector('#ai-error').textContent ||
        document.querySelector('#ai-support').textContent.includes('Ready offline')""", timeout=240000)
    error = page.locator('#ai-error')
    assert not error.inner_text(), (model, error.inner_text(), errors, set(seen))
    assert 'huggingface.co' in seen and 'cdn.jsdelivr.net' in seen
    expect(page.locator('#ai-text')).to_have_value(question)
    print('PASS Verified download', model, page.locator('#ai-support').inner_text())
    # Reload before disconnecting. The editor must find both the
    # installed weights and runtime without a provider or another download.
    seen.clear()
    page.reload()
    page.click('#open-ai')
    page.select_option('#ai-task-list', 'rewrite')
    expect(page.locator('#ai-engine')).to_have_value(model)
    expect(page.locator('#ai-support')).to_contain_text('Ready offline')
    page.fill('#ai-text', question)
    assert not seen, seen

    def deny(route):
        seen.append(route.request.url)
        route.abort()

    def reject_socket(socket):
        seen.append(socket.url)
        socket.close()

    # Offline emulation in WebKit also blocks local File reads.
    context.route('http://**/*', deny)
    context.route('https://**/*', deny)
    context.route_web_socket('**/*', reject_socket)
    if context.browser.browser_type.name != 'webkit':
        context.set_offline(True)
    page.click('#ai-next')
    try:
        page.wait_for_function("""() => document.querySelector('#ai-error').textContent ||
            document.querySelector('#ai-result').value.trim()""", timeout=150000)
    except PlaywrightTimeout as exc:
        raise AssertionError((model, page.locator('#ai-status').inner_text())) from exc
    assert not error.inner_text(), (model, error.inner_text())
    expect(page.locator('#ai-result')).to_be_visible()
    page.click('#ai-back')
    page.click('#ai-model-manager > summary')
    panel = page.locator('#ai-local-model-list')
    panel.get_by_role('button', name='Remove ' + ('Qwen2.5' if model == 'qwen-cpu' else 'SmolLM2')).click()
    panel.get_by_role('button', name='Clean up').click()
    expect(page.locator('#ai-model-space')).to_contain_text('Stored by Orbit AI · 0 B')
    assert not seen, seen
    print('PASS Offline answer, model removal and cleanup', model)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--download', action='store_true', required=True)
    parser.add_argument('--browser', choices=('chromium', 'firefox', 'webkit'), default='firefox')
    parser.add_argument('--chromium')
    args = parser.parse_args()
    with sync_playwright() as pw, serve(Path(__file__).resolve().parents[2] / 'web') as origin:
        executable = args.chromium if args.browser == 'chromium' else None
        with getattr(pw, args.browser).launch(executable_path=executable) as browser:
            for name in ('smollm', 'qwen-cpu'):
                with browser.new_context(locale='en-US', service_workers='block') as profile:
                    check_model(profile, origin, name)
