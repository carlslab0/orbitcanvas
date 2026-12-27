"""Creative Studio acceptance checks, including a completely disconnected editor."""
import json
from pathlib import Path
import sys
import tempfile
from playwright.sync_api import sync_playwright, expect
from smoke import drag_center

URL = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:3000/'


def open_editor(browser, mobile=False):
    context = browser.new_context(viewport={'width': 390, 'height': 844} if mobile else
                                  {'width': 1440, 'height': 900}, has_touch=mobile,
                                  is_mobile=mobile, reduced_motion='reduce')
    page = context.new_page()
    page.set_default_timeout(5500)
    page.on('pageerror', lambda error: errors.append(str(error)[:250]))
    if URL.startswith('file:'):
        context.set_offline(True)
    page.goto(URL)
    expect(page.locator('#offline-state')).to_contain_text(
        'Offline editor' if URL.startswith('file:') else 'Ready offline', timeout=15000)
    context.set_offline(True)
    page.reload()
    return page


def download(page, fmt):
    page.click('#file-toggle')
    with page.expect_download() as save:
        page.click('#export-' + fmt)
    out = Path(temp) / save.value.suggested_filename
    save.value.save_as(out)
    return out


def templates(page):
    # Leave the drawing template open for the pen checks below.
    for i in [*range(8), 9, 8]:
        page.click('#templates')
        expect(page.locator('[data-preview-template]')).to_have_count(10)
        page.click(f'[data-preview-template="{i}"]')
        page.click('#template-next')
        expect(page.locator('#template-position')).to_contain_text('2 / ')
        name = page.inner_text('#template-title')
        page.click('#template-use')
        expect(page.locator('#deck-name')).to_have_value(name)
        expect(page.locator('#present')).to_be_enabled()
    expect(page.locator('#draw-pen')).to_be_visible()
    expect(page.locator('#world .item-drawing path[fill-rule=nonzero]')).to_have_count(8)
    page.reload()
    expect(page.locator('#deck-name')).to_have_value(name)
    print('PASS Preview and create all ten templates offline and reopen the saved project')


def topics(page):
    page.click('#file-toggle')
    page.click('#new-deck')
    page.click('#start-canvas')
    page.click('#topics-tool')
    page.fill('#topics-title', 'Fieldwork')
    page.locator('#topics-list input').nth(1).fill('Observations')
    page.check('#topics-between')
    page.click('#topics-create')
    page.click('#present')
    expect(page.locator('#presentation-progress')).to_have_text('1 / 7')
    page.locator('#presentation .item-text', has_text='Observations').click()
    expect(page.locator('#presentation-progress')).to_have_text('4 / 7')
    page.locator('#presentation .item-text', has_text='←').nth(1).click()
    expect(page.locator('#presentation-progress')).to_have_text('1 / 7')
    page.click('#exit-presentation')
    page.click('#topics-tool')
    page.select_option('#topics-parent', label='Observations')
    page.fill('#topics-title', 'Details')
    page.click('#topics-create')
    page.reload()
    expect(page.locator('#viewport .frame')).to_have_count(2)
    page.click('#present')
    page.locator('#presentation .item-text', has_text='Observations').first.click()
    page.locator('#presentation .item-text', has_text='Explore').click()
    expect(page.locator('#presentation-name')).to_have_text('Details')
    page.click('#exit-presentation')
    reader = page.context.new_page()
    reader.set_default_timeout(4500)
    reader.goto(download(page, 'html').as_uri())
    reader.locator('.item-text', has_text='Observations').first.click()
    reader.locator('.item-text', has_text='Explore').click()
    expect(reader.locator('#presentation-progress')).to_contain_text('5 / ')
    print('PASS Jump between a map, cards and a nested branch after reload and in offline HTML')


def tools(page):
    page.click('#add-text')
    page.fill('#item-text', 'Find the signal')
    page.select_option('#fontFamily', 'Georgia')
    page.select_option('#valign', 'middle')
    page.fill('#lineHeight', '1.45')
    page.click('#italic')
    page.click('#underline')
    page.select_option('#item-jump', index=4)
    page.click('#present')
    page.locator('#presentation .item-text', has_text='Find the signal').click()
    expect(page.locator('#presentation-progress')).to_have_text('3 / 4')
    page.click('#exit-presentation')
    page.click('#add-shape')
    page.keyboard.press('Control+a')
    page.keyboard.press('Control+g')
    expect(page.locator('#viewport .frame-item[data-group-id]')).to_have_count(2)
    page.keyboard.press('ControlOrMeta+c')
    page.keyboard.press('ControlOrMeta+v')
    expect(page.locator('#viewport .frame-item[data-group-id]')).to_have_count(4)
    drag_center(page, page.locator('#viewport .rotate-handle'), 50, 20)
    doc = json.loads(download(page, 'deck').read_text())
    text, shape, a, b = doc['frames'][0]['items']
    assert text['italic'] and text['underline'] and text['valign'] == 'middle'
    assert text['lineHeight'] == 1.45 and text['fontFamily'] == 'Georgia'
    assert text['groupId'] == shape['groupId'] != a['groupId'] == b['groupId']
    assert a['rotation'] == b['rotation'] != 0
    page.keyboard.press('Control+Shift+g')
    expect(page.locator('#viewport .frame-item[data-group-id]')).to_have_count(2)
    page.keyboard.press('Control+z')
    expect(page.locator('#viewport .frame-item[data-group-id]')).to_have_count(4)
    print('PASS Style and link text, group, copy, paste, rotate, ungroup and undo')


def playback(page):
    path = download(page, 'html')
    page.click('#present')
    for target in [page, page.context.new_page()]:
        if target != page:
            target.goto(path.as_uri())
        target.select_option('.playback-tools select', '2')
        target.click('.auto-toggle')
        progress = target.locator('#presentation-progress')
        expect(progress).to_have_text('2 / 4', timeout=4000)
        target.keyboard.press('ArrowRight')
        expect(progress).to_have_text('3 / 4')
        expect(target.locator('.auto-toggle')).to_have_attribute('aria-pressed', 'false')
        target.keyboard.press('ArrowRight')
        expect(progress).to_have_text('4 / 4')
        target.click('.auto-toggle')
        expect(progress).to_have_text('1 / 4')
        target.click('.auto-toggle')
    print('PASS Autoplay advances, pauses on manual navigation and restarts in Present and offline HTML')


def pinch(page):
    session = page.context.new_cdp_session(page)
    scale = lambda: int(page.inner_text('#zoom-level').strip('%'))
    first = scale()
    for phase, distance in [('touchStart', 46), ('touchMove', 80), ('touchMove', 100), ('touchEnd', 0)]:
        points = [{'id': i, 'x': 195 + sign * distance, 'y': 482} for i, sign in enumerate([-1, 1])] if distance else []
        session.send('Input.dispatchTouchEvent', {'type': phase, 'touchPoints': points})
    assert scale() > 1.8 * first
    expect(page.locator('#undo')).to_be_disabled()
    page.click('#present')
    for phase, x in [('touchStart', 285), ('touchMove', 130), ('touchEnd', 0)]:
        session.send('Input.dispatchTouchEvent', {'type': phase, 'touchPoints': [{'x': x, 'y': 482}] if x else []})
    expect(page.locator('#presentation-progress')).to_have_text('2 / 4')
    print('PASS Swipe to advance on mobile')
    print('PASS Two-finger zoom on mobile leaves artwork and undo history intact')


with sync_playwright() as pw, tempfile.TemporaryDirectory() as temp:
    browser = pw.chromium.launch()
    errors = []
    for case in (tools, templates, topics, pinch, playback):
        page = open_editor(browser, case == pinch)
        case(page)
        page.context.close()
        assert not errors, errors
    browser.close()
