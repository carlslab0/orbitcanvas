"""Test the hosted and standalone Orbit setup UI and the exact files it downloads."""
import argparse
import base64
import re
from pathlib import Path
from zipfile import ZipFile
from playwright.sync_api import expect, sync_playwright


def exercise(browser, url, screens=None, engine='chromium'):
    script = (Path(__file__).resolve().parents[1] / 'assets/orbit-connect.py').read_bytes()
    bundle = base64.b64decode(re.search(rb'\nPAYLOAD = """(.*?)"""', script, re.S)[1])
    offline = url.startswith('file:')
    with browser.new_context(viewport=dict(width=1170, height=920), reduced_motion='reduce', service_workers='block') as context:
        errors = []
        context.on('weberror', lambda err: errors.append(str(err.error)))
        if offline:
            context.route('http://**/*', lambda route: route.abort())
            context.route('https://**/*', lambda route: route.abort())
        page = context.new_page()
        page.set_default_timeout(10000)
        page.goto(url + '?connect=codex')
        panel = page.locator('#workspace-setup-panel')
        expect(panel).to_be_visible()
        expect(page.locator('#workspace-edit-access')).not_to_be_checked()
        cmd = page.locator('#workspace-command')
        expect(cmd).to_contain_text('Orbit-Connect.py codex' if offline else '/assets/orbit-connect.py codex')
        if not offline:
            expect(cmd).to_contain_text('uv run --no-project')
            assert 'connect=' not in page.url
        if screens:
            screens.mkdir(exist_ok=True, parents=True)
            page.locator('#workspace-dialog').screenshot(path=screens/f'{engine}-start.png')
        page.check('#workspace-edit-access')
        expect(cmd).to_contain_text('codex --allow-write')
        page.click('[data-client="claude-code"]')
        expect(page.locator('#workspace-edit-access')).not_to_be_checked()
        page.select_option('#workspace-method', 'py')
        expect(cmd).to_have_text('py -I Orbit-Connect.py claude-code')
        page.evaluate("""() => Object.defineProperty(navigator,'clipboard',{value:{
             writeText: async text => {window.copied = text}}})""")
        page.click('#workspace-command-copy')
        assert page.evaluate('window.copied') == cmd.text_content()
        with page.expect_download() as save:
            page.click('#workspace-installer')
        assert save.value.suggested_filename == 'Orbit-Connect.py' and save.value.path().read_bytes() == script
        page.click('[data-client="claude-desktop"]')
        expect(page.locator('#workspace-mcpb')).to_be_visible()
        with page.expect_download() as save:
            page.click('#workspace-mcpb')
        assert save.value.suggested_filename == 'Orbit.mcpb' and save.value.path().read_bytes() == bundle
        page.click('[data-client="chatgpt"]')
        expect(page.locator('#workspace-tunnel')).to_be_visible()
        expect(page.locator('#workspace-edit-access')).to_be_hidden()
        with page.expect_download() as save:
            page.click('#workspace-bundle')
        assert save.value.suggested_filename == 'Orbit-MCP.zip'
        with ZipFile(save.value.path()) as archive:
            assert archive.testzip() is None
            assert archive.read('Orbit-Connect.py') == script
            assert archive.read('Orbit.mcpb') == bundle
            assert b'orbit.carlslab.de' in archive.read('START HERE.txt')
            assert b'Orbit-Connect.py menu' in archive.read('Start Windows.cmd')
            for name in ('Start Orbit.command', 'Start-Linux.sh'):
                assert (archive.getinfo(name).external_attr >> 16) & 0o111
                assert archive.read(name).startswith(b'#!/bin/sh')
        if not offline:
            # Exercise a host that only permits the static ZIP.
            page.route('**/assets/orbit-connect.py', lambda route: route.fulfill(status=403))
            with page.expect_download() as save:
                page.click('#workspace-bundle')
            with ZipFile(save.value.path()) as archive:
                assert archive.read('Orbit-Connect.py') == script
                assert archive.read('Orbit.mcpb') == bundle
            page.unroute('**/assets/orbit-connect.py')
        page.click('[data-client="claude-desktop"]')
        page.check('#workspace-edit-access')
        expect(page.locator('#workspace-mcpb')).to_be_hidden()
        expect(cmd).to_have_text('py -I Orbit-Connect.py claude-desktop --allow-write')
        page.uncheck('#workspace-edit-access')
        page.click('#workspace-other-method')
        expect(cmd).to_have_text('py -I Orbit-Connect.py claude-desktop')
        page.click('#workspace-other-method')
        for w,h in ((320,620),(390,844),(744,414),(820,1180),(1024,768)):
            page.set_viewport_size(dict(width=w,height=h))
            for client in ('claude-desktop', 'chatgpt', 'codex'):
                page.click(f'[data-client="{client}"]')
                assert page.locator('#workspace-dialog .ws-content').evaluate('el=>el.scrollWidth <= el.clientWidth+1'),(w,client)
                if screens and w == 390:
                    page.locator('.ws-content').evaluate('el=>el.scrollTop=0')
                    page.screenshot(path=screens/f'{engine}-{client}-mobile.png')
        page.click('#workspace-prompt-copy')
        assert 'story map' in page.evaluate('window.copied')
        page.click('#workspace-jump-files')
        expect(page.locator('#workspace-file-panel')).to_be_visible()
        page.click('#workspace-connect')
        page.click('#workspace-manual summary')
        expect(page.locator('#workspace-path')).to_be_visible()
        page.click('#workspace-close')
        page.goto(url+'?connect=claude')
        expect(page.locator('#workspace-mcpb')).to_be_visible()
        page.click('#workspace-close')
        page.goto(url+'?connect=chatgpt')
        expect(page.locator('#workspace-tunnel')).to_be_visible()
        assert not errors,errors[:2]
        print('PASS',engine,'offline' if offline else 'hosted','deep links, read-only defaults, client switch, downloads, clipboard, 5 sizes, advanced settings')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url')
    parser.add_argument('--engine',choices=['chromium','webkit','firefox'],default='chromium')
    parser.add_argument('--screens',type=Path)
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = getattr(pw,args.engine).launch()
        exercise(browser,args.url,args.screens,args.engine)
        browser.close()
