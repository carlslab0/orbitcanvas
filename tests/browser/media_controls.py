"""Play-on-entry and manual controls in the portable editor, audience window and exported HTML."""
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory

from playwright.sync_api import expect, sync_playwright
from media import VIDEO, audio, insert, upload

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from tools.portable import build


def export(page, kind, work):
    page.click('#file-toggle')
    with page.expect_download() as download:
        page.click('#export-' + kind)
    path = work / download.value.suggested_filename
    download.value.save_as(path)
    return path


def playing(player):
    expect(player).to_have_js_property('paused', False)
    expect(player).to_have_js_property('loop', True)
    expect(player).to_have_js_property('controls', True)


def playback(page, selector, advance):
    sound, movie = page.locator(selector + ' audio'), page.locator(selector + ' video')
    expect(sound).to_have_js_property('paused', True)
    expect(movie).to_have_js_property('paused', True)
    page.click(advance)
    expect(sound).to_have_js_property('paused', True, timeout=100)
    playing(sound)
    expect(movie).to_have_js_property('paused', True)
    sound.evaluate('el => el.pause()')
    page.set_viewport_size({'width': 1170, 'height': 820})
    page.wait_for_timeout(100)
    expect(sound).to_have_js_property('paused', True)
    sound.evaluate('el => el.play()')
    page.click(advance)
    expect(sound).to_have_js_property('paused', True)
    page.click(advance)
    playing(movie)
    expect(movie).to_have_js_property('muted', True)
    expect(sound).to_have_js_property('paused', True)
    page.click(advance)
    expect(movie).to_have_js_property('paused', True)
    expect(sound).to_have_js_property('paused', True)
    page.click(advance)
    playing(sound)
    expect(movie).to_have_js_property('paused', True)


def run(browser, work):
    editor = work / 'Orbit.html'
    editor.write_text(build(), encoding='utf-8')
    context = browser.new_context(offline=True, viewport={'width': 1440, 'height': 900})
    context.set_default_timeout(7000)
    errors = []
    context.on('weberror', lambda event: errors.append(str(event.error)[:200]))
    context.on('request', lambda request: errors.append(request.url[:100]) if request.url.startswith('http') else None)
    page = context.new_page()
    page.goto(editor.as_uri())
    page.click('#file-toggle')
    page.click('#new-deck')
    page.click('#start-slides')
    expect(page.locator('#view-slides')).to_have_attribute('aria-pressed', 'true')
    upload(page, 'Voice.wav', 'audio/wav', audio())
    expect(page.locator('#media-playback input:checked')).to_have_count(0)
    page.check('#media-playback [name="playOnEntry"]')
    insert(page)
    expect(page.locator('.clip-settings [name="playOnEntry"]')).to_be_checked()
    page.check('.clip-settings [name="loop"]')
    page.click('#undo')
    expect(page.locator('.clip-settings [name="loop"]')).not_to_be_checked()
    page.click('#redo')
    upload(page, 'Colors.webm', 'video/webm', VIDEO)
    page.set_viewport_size({'width': 390, 'height': 844})
    expect(page.locator('#media-playback')).to_be_visible()
    assert page.locator('#media-dialog').evaluate('el => el.scrollWidth <= el.clientWidth')
    expect(page.locator('#media-playback input:checked')).to_have_count(0)
    for key in ('playOnEntry', 'loop', 'muted'):
        page.check(f'#media-playback [name="{key}"]')
    insert(page)
    page.set_viewport_size({'width': 1440, 'height': 900})
    page.reload()
    deck = json.loads(export(page, 'deck', work).read_text())
    frame = deck['frames'][0]
    sound, movie = frame['items']
    assert sound['loop'] and sound['playOnEntry'] and 'muted' not in sound
    assert movie['loop'] and movie['playOnEntry'] and movie['muted']
    print('PASS Opt-in settings on insertion, inspector undo and saved JSON')

    # Create one delayed reveal, a fade-out, object stops and a manual-only overview.
    sound.update(x=16, y=85, w=220, h=90)
    movie.update(x=265, y=85, w=245, h=138)
    deck['story'][0]['effects'] = [
        {'id': 'voice-in', 'itemId': sound['id'], 'kind': 'fade-in', 'delay': 300, 'duration': 100},
        {'id': 'voice-out', 'itemId': sound['id'], 'kind': 'fade-out'},
        {'id': 'video-in', 'itemId': movie['id'], 'kind': 'appear'},
    ]
    deck['story'].extend([
        {'type': 'stop', 'id': 'all', 'target': {'type': 'canvas'}},
        {'type': 'stop', 'id': 'sound', 'target': {'type': 'object', 'frameId': frame['id'], 'itemId': sound['id']}},
    ])
    page.set_input_files('#import-file', {'name': 'Clips.orbit.json', 'mimeType': 'application/json',
                                          'buffer': json.dumps(deck).encode()})
    expect(page.locator('#story-list .story-row')).to_have_count(3)
    page.click('#present')
    # A quick double advance cancels the delayed cue. A stale completion
    # must never start audio once the item has gone out of view.
    page.keyboard.press('ArrowRight')
    page.keyboard.press('ArrowRight')
    page.wait_for_timeout(500)
    expect(page.locator('#presentation-world audio')).to_have_js_property('paused', True)
    page.click('#exit-presentation')
    page.click('#present')
    playback(page, '#presentation-world', '#next-frame')
    page.click('#presenter-toggle')
    with page.expect_popup() as popup:
        page.click('#audience-open')
    audience = popup.value.locator('.world audio')
    expect(audience).to_have_js_property('muted', True)
    expect(audience).to_have_js_property('paused', True)
    expect(audience).to_be_hidden()
    expect(page.locator('#presentation-world audio')).to_have_js_property('muted', False)
    page.click('#previous-frame')
    page.click('#previous-frame')
    audience_video = popup.value.locator('.world video')
    expect(audience_video).to_have_js_property('muted', True)
    playing(audience_video)
    popup.value.close()
    page.click('#exit-presentation')
    print('PASS Delayed reveal, manual pause, hide, object focus, overview and muted audience mirror')

    html = export(page, 'html', work)
    reader = context.new_page()
    reader.goto(html.as_uri())
    playback(reader, '.world', '.presentation-controls [aria-label="Next"]')
    print('PASS Offline HTML preserves settings and per-stop playback')

    # Simulate the browser rejecting an automatic start. The next explicit Play must work.
    reader.add_init_script("""const realPlay = HTMLMediaElement.prototype.play;
        HTMLMediaElement.prototype.play = function() {
          HTMLMediaElement.prototype.play = realPlay;
          return Promise.reject(new DOMException('Gesture required', 'NotAllowedError'));
        };""")
    reader.reload()
    reader.keyboard.press('ArrowRight')
    hint = reader.get_by_text('Press Play to start')
    expect(hint).to_be_visible()
    player = reader.locator('.world audio')
    expect(player).to_have_js_property('paused', True)
    player.focus()
    reader.keyboard.press('Space')
    playing(player)
    expect(hint).to_have_count(0)
    context.close()
    assert not errors, errors
    print('PASS Native manual playback after browser policy denial, no external requests')


if __name__ == '__main__':
    with sync_playwright() as pw, TemporaryDirectory() as work:
        browser = pw.chromium.launch()
        run(browser, Path(work))
        browser.close()
