"""Linked stops preserve identity and motion across the editor, projector and offline file."""
import argparse
import json
from pathlib import Path
import tempfile

from playwright.sync_api import sync_playwright, expect
from frame_sets import fixture, download


def author(page, url):
    page.goto(url)
    deck = fixture()
    frame = deck['frames'][0]
    frame.update(w=560, h=320, title='Motion')
    frame['items'].extend([
        dict(id='orb', type='circle', x=40, y=145, w=64, h=64, opacity=80, rotation=10),
        dict(id='cue', type='shape', x=340, y=128, w=120, h=80)])
    deck['story'][0].update(stage='clean', transition=dict(duration=3000, easing='linear'))
    deck['story'][0]['effects'].append(
        dict(id='next', itemId='cue', kind='fade-in', start='after', delay=100, duration=900))
    page.set_input_files('#import-file', dict(name='linked.orbit.json', mimeType='application/json',
                                              buffer=json.dumps(deck).encode()))
    expect(page.locator('#deck-name')).to_have_value('Four frames')
    page.click('#stop-tab')
    page.click('#duplicate-stop')
    expect(page.locator('.visit-timing')).to_contain_text('Click 1 · 1300 ms')
    expect(page.locator('.visit-timing')).to_contain_text('3000 ms')
    page.select_option('#animation-object', 'orb')
    page.click('#edit-visit')
    screen = page.locator('#visit-stage')
    box = screen.bounding_box()
    x, y = box['x'] + box['width'] * .13, box['y'] + box['height'] / 2
    page.mouse.move(x, y)
    page.mouse.down()
    page.mouse.move(x + box['width'] / 4, y)
    page.mouse.up()
    assert abs(int(page.input_value('#visit-dx')) - 142) < 6
    for field, value in dict(dx=160, dy=25, opacity=20, rotation=45, scale=130).items():
        page.fill('#visit-' + field, str(value))
    page.click('#visit-save')
    page.select_option('#animation-object', 'heading-title-a')
    page.click('#edit-visit')
    page.fill('#visit-dx', '28')
    page.click('#visit-save')
    page.click('#undo')
    assert len(download(page)['story'][1]['poses']) == 1
    page.click('#redo')
    page.reload()
    data = download(page)
    first, repeat = data['story'][:2]
    assert first['target'] == repeat['target'] and 'poses' not in first
    assert repeat['poses'] == [
        dict(itemId='orb', dx=160, dy=25, opacity=20, rotation=45, scale=130),
        dict(itemId='heading-title-a', dx=28)]
    assert data['frames'][0]['items'][1]['x'] == 40
    print('PASS Shared identities, grouped timing, drag, numeric changes, heading, undo and JSON')


def motion(page, audience=None):
    world = 'body > .presentation > .viewport .world'
    orb = world + ' [data-item-id=orb]'
    targets = [page] + ([audience] if audience else [])
    page.keyboard.press('ArrowRight')
    page.click('.pause-motion')
    for target in targets:
        target.wait_for_function("s=>document.querySelector(s)?.orbitEffect?.playState==='paused'",
                                 arg=world + ' [data-item-id=cue]', timeout=2500)
    page.keyboard.press('ArrowLeft')
    for target in targets:
        expect(target.locator(world + ' .is-current .effect-hidden')).to_have_count(2)
    page.keyboard.press('ArrowRight')
    page.keyboard.press('ArrowRight')
    page.wait_for_timeout(450)
    page.click('.pause-motion')
    def state(target):
        return target.locator(orb).evaluate("""n => {
          const css = getComputedStyle(n), matrix = new DOMMatrixReadOnly(css.transform);
          return [matrix.e, Number(css.opacity), n.orbitMove?.playState, n.orbitMove?.currentTime];
        }""")
    for target in targets:
        target.wait_for_function("s=>document.querySelector(s)?.orbitMove?.playState==='paused'", arg=orb, timeout=2500)
        x, opacity, _, time = state(target)
        assert 0 < x < 160 and .2 < opacity < .8, (x, opacity, time)
        target.wait_for_timeout(80)
        assert abs(state(target)[0] - x) < .01
        assert target.locator(world).evaluate("w=>w.orbitFlight.playState") == 'paused'
    if audience:
        assert abs(state(page)[0] - state(audience)[0]) < 3
    page.click('.pause-motion')
    for target in targets:
        expect(target.locator(orb)).to_have_css('opacity','0.2')
        assert abs(state(target)[0] - 160) < .01
        assert target.locator(world + ' [data-heading-id=heading-title-a]').evaluate(
            'n=>new DOMMatrixReadOnly(getComputedStyle(n).transform).e') == 28
    page.keyboard.press('ArrowLeft')
    page.wait_for_timeout(300)
    assert 0 < state(page)[0] < 160
    page.click('.reduce-motion')
    for target in targets:
        expect(target.locator(orb)).to_have_css('opacity','0.8')
        assert abs(state(target)[0]) < .01
    page.keyboard.press('ArrowRight')
    for target in targets:
        expect(target.locator(orb)).to_have_css('opacity','0.2')
        assert target.locator(orb).evaluate('n=>n.getAnimations().length') == 0
    page.keyboard.press('ArrowRight')
    page.keyboard.press('o')
    page.click('#return-story')
    for target in targets:
        expect(target.locator(world + ' .is-current .effect-hidden')).to_have_count(0)
        expect(target.locator(orb)).to_have_css('opacity','0.2')
    print('PASS Pause, interpolation, reverse, reduced motion and Return', 'with projector' if audience else 'offline')


def independent(page):
    page.locator('#story-list .story-select').nth(1).click()
    page.click('#independent-visit')
    data = download(page)
    repeat, copy = data['story'][1:3]
    assert repeat['target'] != copy['target']
    frame = data['frames'][1]
    assert copy['poses'][0]['itemId'] == frame['items'][1]['id'] != 'orb'
    assert copy['poses'][1]['itemId'] == 'heading-title-' + frame['id']
    print('PASS Independent frame remaps item and heading motion')


parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('url')
parser.add_argument('--engine', choices=['chromium','firefox','webkit'], default='chromium')
args = parser.parse_args()
with sync_playwright() as pw, tempfile.TemporaryDirectory() as temp:
    browser = getattr(pw, args.engine).launch()
    context = browser.new_context(viewport=dict(width=1360,height=820), reduced_motion='no-preference')
    errors = []
    context.on('weberror', lambda e: errors.append(str(e.error)))
    page = context.new_page()
    page.set_default_timeout(7000)
    author(page, args.url)
    page.click('#present')
    for width in [320, 390, 1360]:
        page.set_viewport_size(dict(width=width,height=820))
        assert page.locator('.presentation-header > *').evaluate_all(
            'nodes=>nodes.every(n=>n.getBoundingClientRect().right<=innerWidth)')
    page.click('#presenter-toggle')
    with page.expect_popup() as popup:
        page.click('#audience-open')
    audience = popup.value
    expect(audience.locator('.is-current [data-item-id=orb]')).to_be_visible()
    page.click('#presenter-toggle')
    motion(page, audience)
    page.click('#exit-presentation')
    page.click('#file-toggle')
    with page.expect_download() as save:
        page.click('#export-html')
    html = Path(temp, 'visit.html')
    save.value.save_as(html)
    assert b'Private cue' not in html.read_bytes()
    independent(page)
    context.set_offline(True)
    reader = context.new_page()
    reader.goto(html.as_uri())
    motion(reader)
    assert not errors, errors
    browser.close()
