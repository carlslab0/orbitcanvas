"""Leave a talk, reload it offline, then resume a nested question and two reveals."""
import argparse
import json
from playwright.sync_api import expect, sync_playwright
from detours import talk
from navigator import prepare, SECRET, HIDDEN


def run(ctx, url):
    page = ctx.new_page()
    prepare(page, url, talk())
    portable = url.startswith('file:')
    if not portable:
        page.wait_for_function('!!navigator.serviceWorker.controller')
    position = page.locator('#resume-show')
    stage = page.locator('#presentation')
    progress = page.locator('#presentation-progress')
    effects = page.locator('#presentation-effect-progress')
    back = page.locator('#return-story')

    def leave():
        page.keyboard.press('Escape')
        expect(stage).to_be_hidden()
        page.wait_for_function("!document.getElementById('resume-show').hidden")

    def check_reveal():
        expect(progress).to_have_text('1 / 4')
        expect(effects).to_have_text('Effects 2 / 2')
        expect(stage.locator('audio')).to_have_js_property('paused', True)
        expect(stage.locator('.is-current .effect-hidden')).to_have_count(0)

    expect(position).to_be_hidden()
    page.click('#present')
    for key in ['ArrowRight', 'ArrowRight', 'o']:
        page.keyboard.press(key)
    stage.locator('.frame[data-frame-id="scene-3"]').click(position={'x': 12, 'y': 12})
    stage.locator('[data-jump-id="visit-4"]').click()
    expect(progress).to_have_text('4 / 4')
    leave()
    expect(position).to_have_text('Resume stop 4')
    store = page.evaluate("""() => Object.keys(sessionStorage).filter(k => k.startsWith('orbit-show:'))
        .map(k => sessionStorage.getItem(k)).join('')""")
    assert store and all(secret not in store for secret in [SECRET, HIDDEN, 'New horizons', 'data:audio', 'See more'])
    ctx.set_offline(True)
    page.reload()
    expect(page.locator('#deck-name')).to_have_value('New horizons')
    position.click()
    expect(progress).to_have_text('4 / 4')
    back.click()
    expect(progress).to_have_text('3 / 4')
    back.click()
    check_reveal()
    expect(stage.locator('.stop-finder')).to_be_focused()
    leave()
    expect(position).to_have_text('Resume stop 1 · effect 2')
    page.keyboard.press('Shift+p')
    check_reveal()
    page.set_viewport_size(dict(width=390, height=800))
    expect(stage.locator('audio')).to_have_js_property('paused', True)
    page.keyboard.press('ArrowLeft')
    leave()
    page.click('#file-toggle')
    expect(page.locator('#resume-menu')).to_contain_text('effect 1')
    page.click('#resume-menu')
    expect(effects).to_have_text('Effects 1 / 2')
    page.set_viewport_size(dict(width=1280, height=720))
    leave()
    page.click('#manage-routes')
    page.fill('#route-name', 'Workshop')
    page.click('#route-save')
    expect(position).to_be_hidden()
    page.select_option('#active-route', label='Briefing')
    expect(position).to_have_text('Resume stop 1 · effect 1')
    page.click('#present')
    expect(effects).to_have_text('Effects 0 / 2')
    leave()
    page.set_input_files('#import-file', dict(name='another.orbit.json', mimeType='application/json',
                                              buffer=json.dumps(talk()).encode()))
    expect(page.locator('#active-route option')).to_have_count(1)
    expect(position).to_be_hidden()


if __name__ == '__main__':
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument('url')
    args.add_argument('--engine', default='chromium')
    options = args.parse_args()
    with sync_playwright() as pw:
        browser = getattr(pw, options.engine).launch()
        context = browser.new_context(reduced_motion='reduce')
        context.set_default_timeout(10000)
        errors = []
        context.on('weberror', lambda event: errors.append(str(event.error)[:150]))
        run(context, options.url)
        assert not errors, errors
        browser.close()
        print('Resume, Return, offline reload, audio, mobile menu and route isolation passed')
