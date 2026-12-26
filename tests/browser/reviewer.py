"""Reviewer privacy, comment retries and explicit conflict choices across profiles."""
from contextlib import ExitStack
import json
import sys
from playwright.sync_api import expect, sync_playwright
from sharing_e2e import edit, invite


def run(browser, url):
    errors = []
    with ExitStack() as stack:
        contexts = [stack.enter_context(browser.new_context(viewport=dict(width=1440, height=900)))
                    for _ in range(3)]
        for context in contexts:
            context.on('weberror', lambda event: errors.append(str(event.error)))
            context.set_default_timeout(10000)
        owner, reviewer, editor = [context.new_page() for context in contexts]
        deck = {
            'version': 8, 'title': 'Shared deck', 'story': [
                {'id': 'visit1', 'type': 'stop', 'target': {'type': 'frame', 'frameId': 'one'}, 'notes': 'PRIVATE'},
                {'id': 'visit2', 'type': 'stop', 'target': {'type': 'frame', 'frameId': 'two'}}],
            'frames': [{'id': 'one', 'title': 'First frame', 'items': [
                {'id': 'obj', 'type': 'text', 'text': 'Original', 'layerName': 'PRIVATE'}]},
                {'id': 'two', 'title': 'Second frame', 'items': []}],
        }
        created = owner.request.post(url + 'api/decks', data={'deck': deck}).json()
        owner.goto(url + '#share=' + created['token'])
        expect(owner.locator('#save-status')).to_contain_text('Owner')
        owner.click('#share-now')
        key, review_url = invite(owner, 'reviewer')
        _, edit_url = invite(owner, 'editor')
        reviewer.set_viewport_size(dict(width=390, height=844))
        with reviewer.expect_response(lambda r: r.url.endswith('/api/session')) as response:
            reviewer.goto(review_url)
        assert 'PRIVATE' not in response.value.text()
        expect(reviewer.locator('#file-toggle,#share-now')).to_have_count(0)
        reviewer.click('[aria-label="Next"]')
        reviewer.click('#review-comments')
        expect(reviewer.locator('#share-target')).to_have_value('stop:visit2')
        expect(reviewer.locator('#share-sync')).to_contain_text('Reviewer')
        expect(reviewer.locator('#share-editor,#share-links')).to_have_count(0)
        expect(owner.locator('#share-presence')).to_contain_text('1 reviewer')
        reviewer.select_option('#share-target', 'object:heading-title-one')
        reviewer.fill('#share-author', 'Reviewer A')
        reviewer.fill('#share-text', 'Shorten this heading?')
        assert reviewer.locator('#sharing-dialog').evaluate('el => el.scrollWidth <= el.clientWidth + 1')
        # Deliver the POST, lose the response, then explicitly retry the same draft.
        def lose_response(route):
            assert route.fetch().ok
            route.abort()
        reviewer.route('**/api/comments', lose_response, times=1)
        reviewer.click('#share-post')
        expect(reviewer.locator('#share-message')).not_to_be_empty()
        reviewer.keyboard.press('Escape')
        reviewer.click('#review-comments')
        expect(reviewer.locator('#share-text')).to_have_value('Shorten this heading?')
        reviewer.click('#share-post')
        expect(reviewer.locator('[data-anchor="object:heading-title-one"]')).to_have_count(1)
        reviewer.select_option('#share-target', 'object:obj')
        reviewer.fill('#share-text', 'Keep the copy')
        reviewer.click('#share-post')
        expect(owner.locator('#share-comments article')).to_have_count(2)
        owner.keyboard.press('Escape')
        edit(owner, 'frame-title', 'New title')
        expect(reviewer.locator('[data-anchor="object:heading-title-one"]')).to_contain_text('New title', timeout=10000)
        reviewer.locator('[data-resolve]').first.click()
        expect(reviewer.locator('[data-resolve]').first).to_have_text('Reopen')
        print('PASS Reviewer isolation, presence, stable heading and object comments, lost response and retry')
        editor.goto(edit_url)
        expect(editor.locator('#save-status')).to_contain_text('Editor')
        contexts[2].set_offline(True)
        edit(editor, 'deck-name', 'My deck')
        edit(editor, 'frame-title', 'My frame')
        expect(editor.locator('#save-status')).to_contain_text('Unsynced')
        edit(owner, 'deck-name', 'Their deck')
        edit(owner, 'frame-title', 'Their frame')
        expect(owner.locator('#save-status')).to_contain_text('Synced')
        contexts[2].set_offline(False)
        expect(editor.locator('#save-status')).to_contain_text('Conflict', timeout=10000)
        editor.click('#share-now')
        expect(editor.locator('#share-apply')).to_be_disabled()
        for value, which in [('My deck', 'local'), ('Their frame', 'remote')]:
            card = editor.locator('#share-conflicts fieldset').filter(has_text=value)
            card.locator(f'[value="{which}"]').check()
        editor.click('#share-apply')
        expect(editor.locator('#share-sync')).to_contain_text('Synced')
        expect(owner.locator('#deck-name')).to_have_value('My deck', timeout=10000)
        expect(editor.locator('#frame-title')).to_have_value('Their frame')
        for label, expected in [('Download conflicting edits', 'My deck'), ('Download shared copy', 'Their deck')]:
            with editor.expect_download() as save:
                editor.get_by_role('button', name=label).click()
            assert json.loads(save.value.path().read_text())['title'] == expected
        print('PASS Choose local and shared values independently and retrieve both originals after sync')
        owner.click('#share-now')
        owner.click(f'[data-revoke="{key}"]')
        expect(reviewer.locator('#share-info')).to_contain_text('no longer available', timeout=10000)
        expect(reviewer.locator('.presentation, #review-comments, #share-comments')).to_have_count(0)
        reviewer.reload()
        expect(reviewer.locator('#share-info')).to_contain_text('no longer available')
        assert not errors, errors
        print('PASS Reviewer revocation during review and on reload')


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        run(browser, sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:3000/')
        browser.close()
