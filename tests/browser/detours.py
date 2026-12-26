"""Nonlinear navigation returns to the exact reveal in Present and the offline player."""
import argparse
import base64
from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import expect, sync_playwright
from navigator import fixture, prepare
from media import audio


def talk():
    deck = fixture(5)
    deck['story'] = deck['story'][0]['children'][:4]
    first = deck['frames'][0]['items']
    first.append(dict(id='extra', type='shape', x=60, y=50, w=50, h=50))
    deck['story'][0]['effects'].append(dict(id='second', kind='appear', itemId='extra'))
    first.append(dict(id='voice', type='audio', x=130, y=50, w=220, h=90, loop=True,
                      playOnEntry=True, src='data:audio/wav;base64,' + base64.b64encode(audio()).decode()))
    deck['frames'][2]['items'].append(dict(id='link', type='text', x=80, y=40, w=300, h=60,
                                           text='See more', jumpId='visit-4'))
    return deck


def exercise(page, projector=None):
    resume = page.locator('#return-story')
    progress = page.locator('#presentation-progress')
    world = page.locator('body > .presentation > .viewport .world')

    def at(value):
        expect(progress).to_have_text(value)

    def visit(number):
        page.keyboard.press('o')
        at('Overview')
        world.locator(f'[data-frame-id="scene-{number}"].frame').click(position={'x': 12, 'y': 12})

    at('1 / 4')
    expect(resume).to_be_hidden()
    page.keyboard.press('ArrowRight')
    page.keyboard.press('ArrowRight')
    expect(world.locator('.is-current .effect-hidden')).to_have_count(0)
    visit(3)
    at('3 / 4')
    expect(resume).to_have_text('Return to stop 1')
    page.keyboard.press('ArrowLeft')
    at('2 / 4')
    resume.click()
    at('1 / 4')
    expect(world.locator('.is-current .effect-hidden')).to_have_count(0)
    expect(resume).to_be_hidden()
    page.set_viewport_size(dict(width=1120, height=740))
    expect(world.locator('audio')).to_have_js_property('paused', True)

    visit(3)
    world.locator('[data-jump-id="visit-4"]').click()
    at('4 / 4')
    expect(resume).to_have_text('Return to stop 3')
    page.keyboard.press('g')
    page.fill('#finder-query', '2')
    page.keyboard.press('Escape')
    at('4 / 4')
    resume.click()
    at('3 / 4')
    expect(resume).to_have_text('Return to stop 1')
    resume.click()
    at('1 / 4')
    expect(world.locator('.is-current .effect-hidden')).to_have_count(0)
    if projector:
        expect(projector.locator('.frame.is-current')).to_have_attribute('data-frame-id', 'scene-1')
        expect(projector.locator('.is-current .effect-hidden')).to_have_count(0)
        expect(projector.locator('#return-story, #stop-finder')).to_have_count(0)

    visit(5)
    at('Frame detail')
    page.keyboard.press('2')
    page.keyboard.press('Enter')
    at('2 / 4')
    expect(resume).to_have_text('Return to frame detail')
    resume.click()
    at('Frame detail')
    resume.click()
    at('1 / 4')
    expect(world.locator('.is-current .effect-hidden')).to_have_count(0)
    expect(resume).to_be_hidden()

    page.keyboard.press('e')
    page.click('.explore-dock [aria-label="Zoom in"]')
    before = world.evaluate('el => [el.style.scale, el.style.translate]')
    assert before[0] == '1.4'
    page.keyboard.press('3')
    page.keyboard.press('Enter')
    at('3 / 4')
    resume.click()
    at('1 / 4')
    assert before == world.evaluate('el => [el.style.scale, el.style.translate]')
    page.keyboard.press('Escape')
    expect(resume).to_be_hidden()
    expect(world.locator('.is-current .effect-hidden')).to_have_count(0)
    visit(1)
    at('1 / 4')
    expect(world.locator('.is-current .effect-hidden')).to_have_count(2)
    expect(resume).to_have_text('Return to stop 1')
    resume.click()
    expect(resume).to_be_hidden()
    expect(world.locator('.is-current .effect-hidden')).to_have_count(0)
    visit(3)
    page.keyboard.press('e')
    page.keyboard.press('g')
    expect(page.locator('#finder-back')).to_have_text('Back to story')
    page.click('#finder-back')
    expect(page.locator('.explore-dock')).to_be_hidden()
    expect(resume).to_have_text('Return to stop 1')
    resume.click()
    page.keyboard.press('ArrowRight')
    at('2 / 4')
    print('PASS Previous, nested return, cancel, internal links, orphan detail, reveal, media and zoom')


def changed_snapshot(browser, url):
    # Simulate the hosted viewer's server locally. Delete the origin between
    # the detour and the return. The next surviving stop should be offered.
    ctx = browser.new_context(service_workers='block', reduced_motion='reduce')
    viewer = ctx.new_page()
    viewer.set_default_timeout(6000)
    state = dict(role='viewer', revision=1, token='local', deck=talk(), comments=[], links=[])
    viewer.route('**/api/**', lambda route: route.fulfill(json=state))
    viewer.goto(url + '#share=detour-test')
    expect(viewer.locator('main.presentation')).to_be_visible()
    viewer.keyboard.press('3')
    viewer.keyboard.press('Enter')
    resume = viewer.locator('#return-story')
    expect(resume).to_have_text('Return to stop 1')
    state['deck']['story'].pop(0)
    state['revision'] += 1
    expect(resume).to_have_text('View removed · Return to stop 1', timeout=7000)
    resume.click()
    expect(viewer.locator('.frame.is-current')).to_have_attribute('data-frame-id', 'scene-2')
    expect(resume).to_be_hidden()
    ctx.close()
    print('PASS Hosted snapshot changes offer the closest surviving visit after removal')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url', nargs='?', default='http://127.0.0.1:3000/')
    parser.add_argument('--engine', choices=['chromium', 'firefox', 'webkit', 'chrome'], default='chromium')
    args = parser.parse_args()
    with sync_playwright() as pw, TemporaryDirectory() as work:
        browser = pw.chromium.launch(channel='chrome') if args.engine == 'chrome' else getattr(pw, args.engine).launch()
        ctx = browser.new_context(reduced_motion='reduce')
        ctx.set_default_timeout(6000)
        errors = []
        ctx.on('weberror', lambda event: errors.append(str(event.error)[:150]))
        editor = ctx.new_page()
        prepare(editor, args.url, talk())
        editor.click('#present')
        editor.click('#presenter-toggle')
        with editor.expect_popup() as event:
            editor.click('#audience-open')
        editor.click('#presenter-toggle')
        exercise(editor, event.value)
        editor.click('#exit-presentation')
        editor.click('#file-toggle')
        with editor.expect_download() as download:
            editor.click('#export-html')
        path = Path(work, 'talk.html')
        download.value.save_as(path)
        ctx.set_offline(True)
        reader = ctx.new_page()
        reader.goto(path.as_uri())
        exercise(reader)
        assert not errors, errors
        if not args.url.startswith('file:'):
            changed_snapshot(browser, args.url)
        browser.close()
