"""Upgrade a local Orbit build and reopen a saved deck without network access.

Supply trusted local ZIP(s) produced with git archive --prefix=orbit/.
For example, python tests/offline_upgrade.py ../orbit-v0.12.0.zip
"""
import argparse
import http.server
import json
from pathlib import Path
import re
import tempfile
import threading
import zipfile

from playwright.sync_api import sync_playwright,expect


def version(path):
    html=(path/'index.html').read_text(encoding='utf-8')
    return re.search(r'class="build-version">([^<]+)<', html).group(1)


def upgrade(browser, old, destination):
    before, after = version(old),version(destination)
    assert before != after, 'Choose an earlier release as the starting point.'

    class Host(http.server.SimpleHTTPRequestHandler):
        root=old

        def __init__(self,*args,**kwargs):
            super().__init__(*args,directory=str(self.root),**kwargs)

        def log_message(self,*args):
            pass

        def end_headers(self):
            self.send_header('Cache-Control','no-store')
            super().end_headers()

        def do_GET(self):
            # Avoid conditional responses across builds with the same timestamp.
            for field in ('If-Modified-Since','If-None-Match'):
                if field in self.headers:
                    del self.headers[field]
            super().do_GET()

    with http.server.ThreadingHTTPServer(('127.0.0.1',0),Host) as server:
        threading.Thread(target=server.serve_forever,daemon=True).start()
        try:
            with browser.new_context() as ctx:
                page=ctx.new_page()
                page.set_default_timeout(12000)
                page.goto(f'http://127.0.0.1:{server.server_port}/')
                expect(page.locator('#offline-state')).to_contain_text('Ready offline',timeout=30000)
                expect(page.locator('.build-version')).to_have_text(before)
                title = 'Saved in Orbit ' + before
                note = 'Opening note from ' + before
                page.fill('#deck-name',title)
                page.press('#deck-name','Tab')
                page.click('#stop-tab')
                page.fill('#stop-notes',note)
                page.press('#stop-notes','Tab')
                expect(page.locator('#save-status')).to_contain_text('Saved locally')
                Host.root=destination
                page.evaluate("""async () => {
                    const sw=await navigator.serviceWorker.ready;
                    const change=new Promise(resolve=>navigator.serviceWorker.addEventListener(
                        'controllerchange',()=>resolve(true),{once:true}));
                    await sw.update();
                    return Promise.race([change,new Promise((_,reject)=>
                        setTimeout(()=>reject(Error("Timed out during upgrade")),30000))]);
                }""")
                page.wait_for_function("""async () => (await caches.keys()).filter(
                    n=>n.startsWith('orbit-static-')).length===1""")
                ctx.set_offline(True)
                page.reload()
                expect(page.locator('.build-version')).to_have_text(after)
                expect(page.locator('#deck-name')).to_have_value(title)
                page.click('#stop-tab')
                expect(page.locator('#stop-notes')).to_have_value(note)
                page.click('#file-toggle')
                page.click('#history-open')
                page.fill('#version-label','Old library')
                page.click('#version-save')
                row=page.locator('.version-row').filter(has_text='Old library')
                with page.expect_download() as downloaded:
                    row.locator('[data-version-action=download]').click()
                project=json.loads(downloaded.value.path().read_bytes())
                assert note in json.dumps(project) and project['title']==title
                page.click('#versions-close')
                page.click('#file-toggle')
                page.click('#mcp-workspace')
                page.click('#workspace-map')
                frame=page.frame_locator('#workspace-map-panel iframe')
                expect(frame.locator('#title')).to_have_text(title)
                assert note not in frame.locator('body').inner_text()
                print('PASS',before,'to',after,'offline, one cache, saved notes, local JSON and private map')
        finally:
            server.shutdown()


if __name__ == '__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('archives',nargs='+',type=Path)
    args=parser.parse_args()
    with sync_playwright() as pw:
        browser=pw.chromium.launch()
        for archive in args.archives:
            with tempfile.TemporaryDirectory() as work, zipfile.ZipFile(archive) as source:
                source.extractall(work)
                upgrade(browser,Path(work)/'orbit',Path(__file__).resolve().parents[1])
        browser.close()
