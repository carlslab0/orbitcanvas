"""Opt-in browser acceptance of the public CPU models. Uses disposable storage.

Downloads about 550 MB total. Only a fixed sample prompt is used, offline.
"""
import argparse
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import TimeoutError as PlaywrightTimeout, expect, sync_playwright

from studio_suite import serve


def check_model(context, url, model):
    page = context.new_page()
    page.set_default_timeout(12000)
    page.goto(url)
    page.click('#welcome-dismiss')
    page.click('#open-ai')
    page.select_option('#ai-task-list', 'rewrite')
    page.select_option('#ai-engine', model)
    question = 'The moon travels around Earth.'
    page.fill('#ai-text', question)
    expect(page.locator('#ai-next')).to_have_text('Download model')
    seen = []
    errors = []

    def request(req):
        dest = urlsplit(req.url)
        if dest.scheme in ('http', 'https'):
            seen.append(dest.hostname)
            assert req.method == 'GET' and req.post_data is None

    def response(res):
        if res.status >= 400:
            errors.append((urlsplit(res.url).hostname, res.status))

    def confirm(dialog):
        assert dialog.type == 'confirm' and question not in dialog.message
        dialog.accept()

    page.on('dialog', confirm)
    context.on('request', request)
    context.on('response', response)
    page.click('#ai-next')
    page.wait_for_function("""() => document.querySelector('#ai-error').textContent ||
        document.querySelector('#ai-support').textContent.includes('Ready offline')""", timeout=180000)
    error = page.locator('#ai-error')
    assert not error.inner_text(), (model, error.inner_text(), errors, set(seen))
    assert 'huggingface.co' in seen and 'cdn.jsdelivr.net' in seen
    expect(page.locator('#ai-text')).to_have_value(question)
    print('PASS Verified download', model, page.locator('#ai-support').inner_text())
    seen.clear()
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
    parser.add_argument('--browser', choices=('chromium', 'firefox'), default='firefox')
    parser.add_argument('--chromium')
    args = parser.parse_args()
    with sync_playwright() as pw, serve(Path(__file__).resolve().parents[2] / 'web') as origin:
        with getattr(pw, args.browser).launch(executable_path=args.chromium) as browser:
            for name in ('smollm', 'qwen-cpu'):
                with browser.new_context(locale='en-US', service_workers='block') as profile:
                    check_model(profile, origin, name)
