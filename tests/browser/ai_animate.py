"""Verify animation suggestions, native playback and Undo with every provider call intercepted."""
import argparse
from copy import deepcopy
import json

from playwright.sync_api import expect, sync_playwright

from ai_cloud import KEY, mock_openrouter
from ai_editor import load
from ai_editor_cloud import connect, select
from ai_history import enable_history
from chapters import save
from publish import SECRET, fixture


DIRECTION = 'Introduce each caption gently.'
PRIVATE = (KEY, SECRET, 'Export options', 'Idea ', 'Reveal ', 'Private detail', 'frame-', 'box-', 'stop-')
PLAN = dict(stop3=dict(animation='focus', camera='cut'),
            stop2=dict(animation='pop', camera='direct', duration=980, bend=-125, easing='linear', revealMs=710),
            stop1=dict(animation='cascade', camera='smooth', bend=-65, pullback=32, duration=850, staggerMs=140))
DESKTOP = dict(width=1440, height=920)


def deck():
    data = fixture()
    items = data['frames'][0]['items']
    items.append(dict(items[0], id='extra', y=160, text='Private detail'))
    items.append(dict(items[0], id='fixed', x=460, w=160, locked=True, text='Logo'))
    first, middle, last = data['story']
    first.update(poses=[dict(itemId='box-0', dx=8)], visibility=[dict(itemId='box-0', visible=True)])
    detail = dict(type='stop', id='zoom', target=dict(type='object', frameId='frame-0', itemId='extra'))
    data['story'] = [first, detail, dict(type='section', id='part', title='Evidence', children=[middle, last])]
    return data


def generate(page, mock):
    page.click('#fit')
    page.locator('#world .frame').first.click(position=dict(x=16, y=16))
    page.click('#open-ai')
    enable_history(page)
    select(page, 'mode', 'cloud')
    select(page, 'task', 'animate')
    stops = page.locator('#ai-animate-stops input')
    expect(stops).to_have_count(4)
    expect(stops.first).to_be_checked()
    expect(page.locator('#ai-animate-stops input:checked')).to_have_count(1)
    page.fill('#ai-text', DIRECTION)
    connect(page)
    page.click('#ai-animate-clear')
    expect(page.locator('#ai-next')).to_be_disabled()
    page.click('#ai-animate-all')
    expect(page.locator('#ai-animate-stops input:checked')).to_have_count(4)
    stops.nth(2).uncheck()
    assert not mock.prompts
    mock.answer = json.dumps(PLAN)
    page.click('#ai-next')
    rows = page.locator('#ai-animate-list > div')
    expect(rows).to_have_count(3)
    prompt, = mock.prompts
    assert DIRECTION in prompt and 'Discover' in prompt and 'Choose' in prompt
    checked = [json.loads(line.split(': ', 1)[1]) for line in prompt.splitlines() if line.startswith('stop')]
    assert [row.pop('incoming') for row in checked] == ['from overview', 'near left zoom in', 'near right similar scale']
    assert checked == [dict(position=1, type='frame', title='Discover', objects=3),
                       dict(position=2, type='object', title='Close-up', objects=1),
                       dict(position=4, type='frame', title='Choose', objects=1)]
    assert not any(word in prompt for word in (*PRIVATE, 'Prove', 'Evidence', 'Logo'))
    stored = page.evaluate("localStorage.getItem('orbit.ai.history')")
    assert DIRECTION in stored and not any(word in stored for word in (*PRIVATE, 'Discover', 'Choose', 'stop1'))
    expect(rows.first).to_contain_text('Discover')
    expect(rows.last).to_contain_text('Choose')
    expect(rows.first.locator('select').first).to_have_value('cascade')
    expect(rows.last.locator('select').first).to_have_value('focus')
    expect(rows.last.locator('select').last).to_have_value('cut')
    print('PASS Checked route positions include close-ups and relative moves. No object text, coordinates or notes.')


def review(page):
    rows = page.locator('#ai-animate-list > div')
    preview = page.locator('#ai-animate-preview')
    title = preview.locator('.frame.is-current .frame-title')
    expect(title).to_have_text('Discover')
    expect(page.locator('#ai-animate-bend')).to_have_value('-65')
    expect(page.locator('#ai-animate-pullback')).to_have_value('32')
    page.click('#ai-animate-play')
    expect(page.locator('#ai-animate-title')).to_contain_text('Close-up')
    expect(page.locator('#ai-animate-title')).to_contain_text('Choose')
    expect(page.locator('#ai-animate-play')).to_have_text('Play selected')
    rows.last.locator('button').click()
    expect(title).to_have_text('Choose')
    expect(page.locator('#ai-animate-caption')).to_contain_text('Reduced motion')
    assert not preview.locator('.frame-item').evaluate_all('items => items.some(item => item.orbitEffect)')
    page.emulate_media(reduced_motion='no-preference')
    rows.nth(1).locator('button').click()
    expect(page.locator('#ai-animate-easing')).to_have_value('linear')
    expect(page.locator('#ai-animate-duration')).to_have_value('980')
    assert preview.locator('.world').evaluate('n=>n.orbitFlight.effect.getKeyframes().length === 49')
    rows.first.locator('select').first.select_option('trace')
    page.select_option('#ai-animate-sequence', 'click')
    expect(page.locator('#ai-animate-caption')).to_contain_text('2 clicks')
    page.select_option('#ai-animate-sequence', 'stagger')
    page.click('#ai-animate-fields summary')
    group = page.locator('#ai-animate-fields details input').first
    group.uncheck()
    expect(page.locator('#ai-animate-caption')).to_contain_text('1 effect')
    group.check()
    page.select_option('#ai-animate-direction', 'left')
    for key, value in [('distance', '60'), ('revealMs', '690'), ('duration', '780'), ('bend', '125')]:
        page.fill('#ai-animate-' + key, value)
        page.locator('#ai-animate-' + key).blur()
    rows.first.locator('select').last.select_option('wide')
    expect(title).to_have_text('Discover')
    expect(page.locator('#ai-animate-caption')).to_contain_text('2 effects')
    expect(page.locator('#ai-animate-caption')).to_contain_text('wide')
    page.wait_for_function('document.querySelector("#ai-animate-preview [data-item-id=extra]").orbitEffect')
    assert preview.locator('[data-item-id=extra]').evaluate('n => n.orbitEffect.effect.getKeyframes().length > 2')
    assert preview.locator('[data-item-id=fixed]').evaluate('n => !n.orbitEffect')
    page.set_viewport_size(dict(width=375, height=740))
    for selector in ('#orbit-ai', '#ai-scroll', '#ai-animate-list'):
        assert page.locator(selector).evaluate('n => n.scrollWidth <= n.clientWidth + 1'), selector
    page.set_viewport_size(DESKTOP)
    rows.last.locator('input').uncheck()
    rows.nth(1).locator('input').uncheck()
    rows.first.locator('input').uncheck()
    expect(page.locator('#ai-next')).to_be_disabled()
    rows.first.locator('input').check()
    rows.nth(1).locator('input').check()
    page.click('#ai-next')
    expect(page.locator('#orbit-ai')).to_have_count(0)
    print('PASS Preview switches frames, honors reduced motion and renders trace paths. Approval requires a selection.')


def verify(page, original):
    approved = save(page)
    first = approved['story'][0]
    assert first['transition']['travel'] == 'wide' and not first['visibility']
    assert first['transition']['duration'] == 780 and first['transition']['bend'] == 125
    effects = first['effects']
    assert [effect['itemId'] for effect in effects] == ['extra', 'box-0']
    assert all(effect['motion'] == 'path' and len(effect['path']) > 1 for effect in effects)
    assert effects[1]['start'] == 'with' and effects[1]['delay'] == 140
    assert effects[0]['path'][-1] == [-45, 0] and effects[0]['duration'] == 690
    close = approved['story'][1]
    assert close['transition'] == dict(duration=980, bend=-125, easing='linear')
    assert len(close['effects']) == 1 and close['effects'][0]['motion'] == 'pop'
    assert close['effects'][0]['itemId'] == 'extra' and close['effects'][0]['duration'] == 710
    # Entire deck, including the unapproved nested stop and visit poses, must
    # match the original apart from the three approved properties.
    expected = deepcopy(original)
    for key in ('effects', 'visibility', 'transition'):
        for i in [0, 1]:
            expected['story'][i][key] = approved['story'][i][key]
    assert approved == expected

    page.click('#present')
    current = page.locator('#presentation-world .frame.is-current')
    expect(current.locator('.frame-title')).to_have_text('Discover')
    expect(current.locator('.effect-hidden')).to_have_count(2)
    page.keyboard.press('ArrowRight')
    expect(current.locator('.effect-hidden')).to_have_count(0)
    assert current.locator('[data-item-id=extra]').evaluate('n => n.orbitEffect.effect.getKeyframes().length > 2')
    page.keyboard.press('ArrowRight')
    expect(page.locator('#presentation-progress')).to_have_text('2 / 4')
    assert page.locator('#presentation-world').evaluate('n=>n.orbitFlight.effect.getTiming().duration === 980')
    expect(current.locator('.effect-hidden')).to_have_count(1)
    page.keyboard.press('ArrowRight')
    expect(current.locator('.effect-hidden')).to_have_count(0)
    page.click('#exit-presentation')
    page.click('#undo')
    assert save(page) == original
    print('PASS Approved animations play in one cue. Locked objects and unchecked stops stay intact. One Undo restores all.')


def manual(page, original):
    page.click('#open-ai')
    if not page.locator('#ai-manual').is_visible():
        page.click('#ai-providers > summary')
    page.check('#ai-manual')
    select(page, 'task', 'animate')
    stops = page.locator('#ai-animate-stops input')
    for box in stops.all():
        box.uncheck()
    stops.last.check()
    page.fill('#ai-text', 'Keep the final frame still.')
    page.click('#ai-next')
    expect(page.locator('#ai-handoff')).to_be_visible()
    prompt = page.input_value('#ai-clipboard')
    assert 'Choose' in prompt and not any(word in prompt for word in (*PRIVATE, 'Prove', 'Discover'))
    page.fill('#ai-paste', json.dumps(dict(stop1=dict(animation='rise', camera='wide', itemId='box-0'))))
    page.click('#ai-next')
    expect(page.locator('#ai-error')).to_contain_text('animation plan')
    expect(page.locator('#ai-animate-review')).to_be_hidden()
    page.fill('#ai-paste', json.dumps(dict(stop1=dict(animation='none', camera='cut'))))
    page.click('#ai-next')
    expect(page.locator('#ai-animate-caption')).to_contain_text('0 effects')
    page.click('#ai-close')
    assert save(page) == original
    print('PASS Manual prompt respects exclusions. Invalid response rejected, retry works and closing discards changes.')


def limits(page):
    data = fixture()
    data['title'] = 'Repeated visits'
    data['story'] = [dict(type='stop', id=f'visit-{i}', target=dict(type='frame', frameId='frame-0'))
                     for i in range(13)]
    load(page, data)
    page.click('#open-ai')
    select(page, 'task', 'animate')
    page.fill('#ai-text', DIRECTION)
    toggle = page.locator('#ai-animate-all')
    selected = page.locator('#ai-animate-stops input:checked')
    if selected.count():
        page.click('#ai-animate-clear')
    expect(page.locator('#ai-next')).to_be_disabled()
    toggle.click()
    expect(selected).to_have_count(12)
    expect(page.locator('#ai-next')).to_be_enabled()
    last = page.locator('#ai-animate-stops input').last
    if last.is_enabled():
        last.check()
        expect(page.locator('#ai-next')).to_be_disabled()
    page.click('#ai-close')
    print('PASS Repeated visits stay separate and at most 12 stops can be submitted.')


def visual_motion(page, mock):
    load(page, dict(title='Flowchart playback', version=8, frames=[], story=[]))
    page.click('#open-ai')
    # Leaving a manual review must not silently switch back to paid requests.
    expect(page.locator('#ai-provider-name')).to_contain_text('ChatGPT')
    page.click('#ai-providers > summary')
    page.uncheck('#ai-manual')
    expect(page.locator('#ai-provider-name')).to_have_text('OpenRouter')
    select(page, 'task', 'visual')
    page.fill('#ai-text', 'Show how to plant seeds.')
    mock.answer = json.dumps(dict(type='process', title='New growth', labels=['Prepare soil', 'Sow', 'Water']))
    page.click('#ai-next')
    page.select_option('#ai-visual-destination', 'current')
    page.click('#ai-next')
    expect(page.locator('#world .free-layer .item-arrow')).to_have_count(2)
    original = save(page)
    page.click('#open-ai')
    select(page, 'task', 'animate')
    expect(page.locator('#ai-animate-stops input:checked')).to_have_count(1)
    page.fill('#ai-text', 'Reveal one step per click.')
    mock.answer = json.dumps(dict(stop1=dict(animation='cascade', camera='cut', sequence='click')))
    page.click('#ai-next')
    expect(page.locator('#ai-animate-caption')).to_contain_text('3 clicks')
    assert not any(word in mock.prompts[-1] for word in ('New growth', 'Prepare soil', 'Water', 'visual-step'))
    page.click('#ai-animate-fields summary')
    expect(page.locator('#ai-animate-fields details')).to_contain_text('Prepare soil')
    page.click('#ai-next')
    expect(page.locator('#orbit-ai')).to_have_count(0)
    saved = save(page)
    assert saved['frames'] == original['frames']
    page.click('#present')
    current = page.locator('#presentation-world .frame.is-current')
    expect(current.locator('.item-arrow.effect-hidden')).to_have_count(2)
    for label, hidden in [('Prepare soil', 2), ('Sow', 1), ('Water', 0)]:
        page.keyboard.press('ArrowRight')
        expect(current.locator('.item-text:not(.effect-hidden)').filter(has_text=label)).to_have_count(1)
        expect(current.locator('.item-arrow.effect-hidden')).to_have_count(hidden)
    page.click('#exit-presentation')
    page.click('#undo')
    assert save(page) == original
    print('PASS Visual flowchart on canvas animates by step, with each arrow attached to its destination.')


def mixed_route(page):
    data = fixture()
    data['title'] = 'Alternate route'
    data['activeRouteId'] = 'main'
    data['routes'] = [dict(id='main', name='Workshop'),
                      dict(id='alt', name='Another audience', story=data['story'])]
    data['story'] = [dict(type='stop', id='canvas', target=dict(type='canvas')),
                     dict(type='stop', id='wide', target=dict(type='wide', frameIds=['frame-0', 'frame-1'])),
                     dict(type='stop', id='region', target=dict(type='region', rect=dict(x=40, y=250, w=310, h=150)))]
    load(page, data)
    original = save(page)
    page.locator('#story-list .story-select').nth(1).click()
    page.click('#open-ai')
    if not page.locator('#ai-manual').is_visible():
        page.click('#ai-providers > summary')
    page.check('#ai-manual')
    select(page, 'task', 'animate')
    expect(page.locator('#ai-animate-route')).to_contain_text('Workshop')
    expect(page.locator('#ai-animate-stops input:checked')).to_have_count(1)
    expect(page.locator('#ai-animate-stops input').nth(1)).to_be_checked()
    page.click('#ai-animate-all')
    page.fill('#ai-text', 'Keep the camera but add a separate click for each group.')
    page.click('#ai-next')
    prompt = page.input_value('#ai-clipboard')
    assert not any(word in prompt for word in (*PRIVATE, 'Workshop', 'Another audience', 'Discover', 'Choose'))
    page.fill('#ai-paste', json.dumps(dict(stop1=dict(animation='keep', camera='keep'),
                                              stop2=dict(animation='keep', camera='keep'),
                                              stop3=dict(animation='keep', camera='keep'))))
    page.click('#ai-next')
    expect(page.locator('#ai-next')).to_be_disabled()
    rows = page.locator('#ai-animate-list > div')
    for i, count in enumerate([3, 2, 1]):
        rows.nth(i).locator('select').first.select_option('wipe')
        expect(page.locator('#ai-animate-caption')).to_contain_text(f'{count} effect')
        if count > 1:
            page.select_option('#ai-animate-sequence', 'click')
            expect(page.locator('#ai-animate-caption')).to_contain_text(f'{count} clicks')
    page.click('#ai-next')
    expect(page.locator('#orbit-ai')).to_have_count(0)
    saved = save(page)
    assert saved['routes'] == original['routes'] and saved['frames'] == original['frames']
    assert [len(s['effects']) for s in saved['story']] == [3, 2, 1]
    assert all(s['transition'] == o['transition'] for s, o in zip(saved['story'], original['story']))
    page.click('#undo')
    assert save(page) == original
    print('PASS Active route, selected stop, canvas, wide and region playback, Keep and multi-stop Undo.')


def empty_path(page):
    data = fixture()
    data['title'] = 'Empty path'
    data['story'] = []
    load(page, data)
    page.click('#open-ai')
    select(page, 'task', 'animate')
    page.fill('#ai-text', DIRECTION)
    expect(page.locator('#ai-next')).to_be_disabled()
    page.click('#ai-animate-add')
    expect(page.locator('#stop-dialog')).to_be_visible()
    print('PASS Empty paths can be repaired from Animate without a provider request.')


def exercise(browser, url):
    with browser.new_context(service_workers='block', viewport=DESKTOP, reduced_motion='reduce') as context:
        context.set_default_timeout(7000)
        mock = mock_openrouter(context, url)
        page = context.new_page()
        missing = []
        page.on('response', lambda response: missing.append(response.url)
                if response.status >= 400 and response.request.resource_type in ('script', 'stylesheet') else None)
        page.goto(url)
        assert not missing and not mock.errors, (missing, mock.errors)
        load(page, deck())
        original = save(page)
        generate(page, mock)
        sent = mock.requests.copy()
        review(page)
        verify(page, original)
        manual(page, original)
        assert mock.requests == sent
        visual_motion(page, mock)
        sent = mock.requests.copy()
        limits(page)
        mixed_route(page)
        empty_path(page)
        assert mock.requests == sent and len(mock.auth) == 1 and not mock.errors, mock.errors


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url', nargs='?', default='http://127.0.0.1:3000/')
    parser.add_argument('--engine', choices=['chromium', 'firefox', 'webkit'], default='chromium')
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = getattr(pw, args.engine).launch()
        exercise(browser, args.url)
        browser.close()
