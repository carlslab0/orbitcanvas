"""Keyboard focus stays in the camera view in Present, the audience and offline HTML."""
import base64
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory

from playwright.sync_api import expect, sync_playwright
from media import audio


def fixture():
    # All three objects belong to one frame. Only the leftmost shape should
    # be in view during the first close-up.
    return {
        'version': 8, 'title': 'Focus test',
        'frames': [{
            'id': 'map', 'title': 'Map', 'x': 0, 'y': 0, 'w': 520, 'h': 340,
            'items': [
                {'id': 'point', 'type': 'shape', 'x': 15, 'y': 160, 'w': 60, 'h': 45},
                {'id': 'branch', 'type': 'text', 'x': 440, 'y': 170, 'w': 60, 'h': 45,
                 'text': 'Go', 'jumpId': 'detail'},
                {'id': 'clip', 'type': 'audio', 'x': 300, 'y': 235, 'w': 210, 'h': 88,
                 'src': 'data:audio/wav;base64,' + base64.b64encode(audio()).decode()},
            ],
        }],
        'story': [
            {'type': 'stop', 'id': 'detail', 'target': {'type': 'object', 'frameId': 'map', 'itemId': 'point'}},
            {'type': 'stop', 'id': 'full', 'target': {'type': 'frame', 'frameId': 'map'}},
        ],
    }


def check_view(page, close):
    world = page.locator('.presentation .world')
    branch = world.locator('[data-item-id=branch]')
    expect(branch).to_have_attribute('tabindex', '-1' if close else '0')
    expect(world.locator('audio')).to_have_js_property('inert', close)
    if close:
        expect(branch).not_to_be_focused()
        expect(world.locator('[data-item-id=point]')).to_be_in_viewport(ratio=.95)
    else:
        expect(branch).to_be_in_viewport(ratio=.95)
    assert world.evaluate('el => !el.parentElement.scrollLeft && !el.parentElement.scrollTop')


def exercise(page, audience=None):
    views = [page, audience] if audience else [page]
    for view in views:
        check_view(view, True)
    page.keyboard.press('Tab')
    check_view(page, True)
    page.keyboard.press('ArrowRight')
    for view in views:
        check_view(view, False)
    branch = page.locator('.presentation [data-item-id=branch]')
    if audience:
        page.focus('#presentation-viewport')
        page.keyboard.press('Tab')
        expect(branch).to_be_focused()
    else:
        branch.focus()
    # Moving the camera must release the old focus, even within one frame.
    page.keyboard.press('ArrowLeft')
    check_view(page, True)
    page.keyboard.press('ArrowRight')
    check_view(page, False)
    branch.press('Enter')
    expect(page.locator('#presentation-progress')).to_have_text('1 / 2')
    for view in views:
        check_view(view, True)
    # Free zoom can uncover controls without changing the current stop.
    for _ in range(5):
        page.keyboard.press('-')
    check_view(page, False)
    branch.focus()
    page.keyboard.press('Escape')
    check_view(page, True)


if __name__ == '__main__':
    url = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:3000/'
    with sync_playwright() as pw, TemporaryDirectory() as temp:
        browser = pw.chromium.launch()
        context = browser.new_context(viewport={'width': 1450, 'height': 900}, reduced_motion='reduce')
        context.set_default_timeout(6000)
        errors = []
        context.on('weberror', lambda event: errors.append(str(event.error)[:200]))
        page = context.new_page()
        page.goto(url)
        page.set_input_files('#import-file', {
            'name': 'focus.orbit.json', 'mimeType': 'application/json',
            'buffer': json.dumps(fixture()).encode(),
        })
        expect(page.locator('#deck-name')).to_have_value('Focus test')
        page.click('#present')
        page.click('#presenter-toggle')
        with page.expect_popup() as popup:
            page.click('#audience-open')
        page.click('#presenter-toggle')
        page.focus('#presentation-viewport')
        exercise(page, popup.value)
        page.click('#exit-presentation')
        page.click('#present')
        check_view(page, True)
        page.click('#exit-presentation')
        print('PASS Close-up focus, keyboard navigation, audience sync and reopening Present')
        page.click('#file-toggle')
        with page.expect_download() as downloaded:
            page.click('#export-html')
        path = Path(temp, 'player.html')
        downloaded.value.save_as(path)
        context.set_offline(True)
        reader = context.new_page()
        reader.goto(path.as_uri())
        exercise(reader)
        print('PASS Offline playback skips offscreen links and native controls and restores them on return')
        assert not errors, errors
        browser.close()
