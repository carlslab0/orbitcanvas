"""A local workflow may fetch the editor's static files and nothing else."""
import argparse
import json
from pathlib import Path
import sys
from urllib.parse import urljoin, urlsplit
from zipfile import ZipFile

from playwright.sync_api import expect, sync_playwright

from ai_editor_cloud import select
from chapters import save
from publish import SECRET, fixture
from versions import rename

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from tools.browser_assets import browser_assets


def exercise(browser, url):
    allowed = {url}
    if urlsplit(url).path.endswith(('/', '/index.html')):
        allowed.update(urljoin(url, path) for path in browser_assets())
    unexpected, errors = [], []

    def intercept(route):
        request = route.request
        if request.method == 'GET' and request.url in allowed:
            return route.continue_()
        unexpected.append((request.method, request.resource_type, request.url))
        route.abort()

    def block_socket(socket):
        unexpected.append(('WebSocket', socket.url))
        socket.close()

    # Keep the browser online. Observe even the first load, lazy imports and
    # the exported reader without letting a service worker mask requests.
    with browser.new_context(locale='en-US', reduced_motion='reduce', service_workers='block') as context:
        context.set_default_timeout(10000)
        context.route('**/*', intercept)
        context.route_web_socket('**/*', block_socket)
        context.on('weberror', lambda event: errors.append(str(event.error)))
        page = context.new_page()
        page.goto(url)
        deck = fixture()
        source = 'https://pictures.invalid/private.png?author=local'
        deck['frames'][0]['items'].append(dict(type='image', id='linked', src=source, w=160, h=90))
        deck['frames'][1]['items'][0]['href'] = 'https://links.invalid/read'
        page.set_input_files('#import-file', dict(name='local.orbit', mimeType='application/json',
                                                  buffer=json.dumps(deck).encode()))
        expect(page.locator('#deck-name')).to_have_value(deck['title'])
        rename(page, 'Local rehearsal')
        page.reload()
        expect(page.locator('#deck-name')).to_have_value('Local rehearsal')
        expect(page.locator('#viewport .blocked-picture')).to_have_count(1)
        page.click('#check-now')
        expect(page.locator('.checks-resources')).to_contain_text('Offline playback needs review · 1 issue')
        page.keyboard.press('Escape')

        # Confirming a provider is separate from sending a prompt. Offline
        # design must still stay local with a configured connection.
        prompt = 'Unsent private rewrite'
        token = 'synthetic-only-local-key'
        page.click('#open-ai')
        select(page, 'task', 'rewrite')
        page.fill('#ai-text', prompt)
        select(page, 'mode', 'custom')
        page.select_option('#ai-service', 'other')
        page.fill('#ai-url', 'https://models.invalid/v1')
        page.fill('#ai-custom-model', 'test/local')
        page.fill('#ai-key', token)
        expect(page.locator('#ai-next')).to_have_text('Use for this tab')
        page.click('#ai-next')
        expect(page.locator('#ai-host')).to_be_visible()
        page.keyboard.press('Escape')
        page.click('#file-toggle')
        page.click('#menu-design')
        page.click('#ai-load-sample')
        page.click('#ai-next')
        expect(page.locator('#ai-preview .frame')).to_be_visible()
        page.keyboard.press('Escape')

        editable = save(page)
        assert editable['story'][0]['notes'] == SECRET
        assert source in json.dumps(editable)

        def export(kind):
            page.click('#file-toggle')
            page.once('dialog', lambda dialog: dialog.accept())
            with page.expect_download(timeout=25000) as downloaded:
                page.click('#export-' + kind)
            return downloaded.value.path()

        # Exercise lazy export modules, including the bundled Office libraries.
        assert export('pdf').read_bytes().startswith(b'%PDF')
        with ZipFile(export('pptx-editable')) as slides:
            assert 'ppt/slides/slide3.xml' in slides.namelist()
            for name in slides.namelist():
                data = slides.read(name)
                assert b'pictures.invalid' not in data and SECRET.encode() not in data
        audience = export('html').read_text(encoding='utf-8')
        assert SECRET not in audience and 'pictures.invalid' not in audience
        stored = json.dumps(context.storage_state(indexed_db=True)) + page.evaluate('JSON.stringify(sessionStorage)')
        for value in (token, prompt):
            assert value not in stored and value not in json.dumps(editable) and value not in audience

        # A self-contained show should not even fetch the editor's assets.
        allowed.clear()
        page.goto('about:blank')
        reader = context.new_page()
        reader.set_content(audience)
        expect(reader.locator('#presentation-progress')).to_have_text('1 / 3')
        expect(reader.locator('.blocked-picture')).to_be_visible()
        reader.close()
        assert not unexpected, unexpected
        assert not errors, errors
        print('PASS Only static files requested during import, editing, reload, AI setup, offline design and export')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url', nargs='?', default='http://127.0.0.1:3000/')
    parser.add_argument('--chromium')
    args = parser.parse_args()
    with sync_playwright() as pw, pw.chromium.launch(executable_path=args.chromium) as browser:
        exercise(browser, args.url)
