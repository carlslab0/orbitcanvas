"""Fixed release, viewer isolation, revisions and private owner recovery."""
from contextlib import ExitStack
import json
import re
import sys

from playwright.sync_api import expect, sync_playwright
from sharing_e2e import edit, invite


def exercise(browser, url):
    errors, payloads = [], []
    with ExitStack() as stack:
        creator, audience, restored = [stack.enter_context(browser.new_context()) for _ in range(3)]
        for context in (creator, audience, restored):
            context.on('weberror', lambda err: errors.append(err.error))
            context.set_default_timeout(6000)
        local = creator.new_page()
        local.on('request', lambda req: payloads.append(req.post_data) if req.url.endswith('/api/decks') else None)
        local.goto(url)
        expect(local.locator('#share-now')).to_be_visible()
        deck = {
            'version': 8, 'title': 'Annual meeting',
            'activeRouteId': 'briefing',
            'routes': [{'id': 'briefing', 'name': 'Briefing'},
                       {'id': 'alternate', 'name': 'PRIVATE workshop', 'story': [
                           {'type': 'stop', 'id': 'other', 'title': 'PRIVATE stop', 'notes': 'PRIVATE alternate',
                            'target': {'type': 'frame', 'frameId': 'f'}}
                       ]}],
            'frames': [{'id': 'f', 'title': 'Version one', 'items': [
                {'id': 'label', 'type': 'text', 'text': 'Visible', 'layerName': 'PRIVATE label'},
            ]}],
            'story': [{'id': 'section', 'type': 'section', 'title': 'Public section', 'children': [
                {'type': 'stop', 'id': 'visit', 'notes': 'PRIVATE notes', 'target': {'type': 'frame', 'frameId': 'f'}}
            ]}],
        }
        local.set_input_files('#import-file', dict(name='private.orbit.json', mimeType='application/json',
                                                    buffer=json.dumps(deck).encode()))
        expect(local.locator('#deck-name')).to_have_value('Annual meeting')
        for width in (320, 390, 768, 1024, 1152, 1280, 1440):
            local.set_viewport_size(dict(width=width, height=800))
            rects = local.evaluate("""() => ['#deck-name', '#share-now', '#present'].map(selector => {
                const b = document.querySelector(selector).getBoundingClientRect();
                return [Math.round(b.x), Math.round(b.width), Math.round(b.right)];
            })""")
            assert rects[0][1] >= 54 and rects[2][2] <= width, (width, rects)
            if width <= 390:
                expect(local.locator('#file-toggle .file-label')).to_be_visible()
        local.set_viewport_size(dict(width=390, height=844))
        local.click('#share-now')
        expect(local.locator('#share-source')).to_contain_text('revision 1')
        local.check('#share-mode [value=fixed]')
        local.click('#share-cancel')
        assert not payloads
        creator.set_offline(True)
        local.click('#share-now')
        local.check('#share-mode [value=fixed]')
        local.click('#share-create')
        expect(local.locator('#share-message')).to_contain_text('offline copy')
        creator.set_offline(False)
        local.route('**/api/status', lambda route: route.fulfill(json={'enabled': True}))
        local.click('#share-create')
        expect(local.locator('#share-message')).to_contain_text('needs an update')
        local.unroute('**/api/status')
        assert not payloads
        local.click('#share-create')
        expect(local.locator('#share-result')).to_contain_text('fixed revision 1')
        assert len(payloads) == 1 and 'PRIVATE' not in payloads[0] and '"notes"' not in payloads[0]
        assert '"routes"' not in payloads[0] and '"activeRouteId"' not in payloads[0]
        assert local.locator('#sharing-dialog').evaluate('el => el.scrollWidth <= el.clientWidth')
        view_url = local.input_value('#share-link')
        owner_url = local.get_attribute('#share-owner', 'href')
        with local.expect_download() as downloaded:
            local.click('#share-backup')
        file = downloaded.value.path().read_text()
        assert owner_url in file and view_url not in file and 'PRIVATE' not in file
        viewer = audience.new_page()
        with viewer.expect_response(lambda r: r.url.endswith('/api/session')) as response:
            viewer.goto(view_url)
        body = response.value.text()
        assert 'PRIVATE' not in body and owner_url.split('=')[-1] not in body
        expect(viewer).to_have_title(re.compile('Fixed · r1'))
        expect(viewer.locator('.frame-title').first).to_have_text('Version one')
        print('PASS Cancel without transfer, publish a note-free interactive version and issue a separate viewer URL')
        local.keyboard.press('Escape')
        local.set_viewport_size(dict(width=1440, height=900))
        edit(local, 'frame-title', 'Local revision two')
        expect(local.locator('#save-status')).to_contain_text('Saved locally')
        local.reload()
        expect(local.locator('#frame-title')).to_have_value('Local revision two')
        local.click('#file-toggle')
        local.click('#open-library')
        fork = local.locator('.library-card[aria-current] .share-fork')
        expect(fork).to_contain_text('Local r2 has separate changes')
        expect(fork).to_contain_text('Viewers see r1')
        expect(fork.locator('a')).to_have_attribute('href', owner_url)
        local.keyboard.press('Escape')
        viewer.reload()
        expect(viewer.locator('.frame-title').first).to_have_text('Version one')
        expect(viewer).to_have_title(re.compile('Fixed · r1'))
        assert len(payloads) == 1
        print('PASS Local original and fixed viewer reopen on their respective revisions')
        owner = restored.new_page()
        owner.goto(file.strip().splitlines()[-1])
        expect(owner.locator('#share-heading')).to_have_text('Manage fixed publication')
        expect(owner.locator('#share-editor, #share-form')).to_have_count(0)
        expect(owner.locator('#share-sync')).to_contain_text('Fixed · r1')
        owner.click('[data-revoke]')
        expect(viewer.locator('#share-info')).to_contain_text('no longer available', timeout=10000)
        invite(owner, 'viewer')
        owner.once('dialog', lambda d: d.accept())
        owner.click('#share-delete')
        expect(owner.locator('#share-now')).to_be_visible()
        assert not errors, errors
        print('PASS Recover ownership in a clean browser profile and revoke, replace and delete viewer access')


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        exercise(browser, sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:3000/')
        browser.close()
