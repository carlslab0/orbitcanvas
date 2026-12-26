"""Verify animation suggestions, native playback and Undo with every provider call intercepted."""
import argparse
from copy import deepcopy
import json

from playwright.sync_api import expect, sync_playwright

from ai_cloud import KEY, mock_openrouter
from ai_editor import load
from ai_editor_cloud import connect, select
from chapters import save
from publish import SECRET, fixture


DIRECTION = 'Introduce each caption gently.'
PRIVATE = (KEY, SECRET, 'Export options', 'Idea ', 'Reveal ', 'Private detail', 'frame-', 'box-', 'stop-')
PLAN = dict(stop2=dict(animation='focus', camera='cut'), stop1=dict(animation='cascade', camera='smooth'))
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
    select(page, 'mode', 'cloud')
    select(page, 'task', 'animate')
    stops = page.locator('#ai-animate-stops input')
    expect(stops).to_have_count(3)  # Object close-ups are not full-frame stops.
    expect(stops.first).to_be_checked()
    expect(page.locator('#ai-animate-stops input:checked')).to_have_count(1)
    page.fill('#ai-text', DIRECTION)
    connect(page)
    page.click('#ai-animate-all')
    expect(page.locator('#ai-next')).to_be_disabled()
    page.click('#ai-animate-all')
    expect(page.locator('#ai-animate-stops input:checked')).to_have_count(3)
    stops.nth(1).uncheck()
    assert not mock.prompts
    mock.answer = json.dumps(PLAN)
    page.click('#ai-next')
    rows = page.locator('#ai-animate-list > div')
    expect(rows).to_have_count(2)
    prompt, = mock.prompts
    assert DIRECTION in prompt and 'Discover' in prompt and 'Choose' in prompt
    assert [json.loads(line.split(': ', 1)[1]) for line in prompt.splitlines() if line.startswith('stop')] == [
        dict(title='Discover', objects=3), dict(title='Choose', objects=1)]
    assert not any(word in prompt for word in (*PRIVATE, 'Prove', 'Evidence', 'Logo'))
    stored = page.evaluate("localStorage.getItem('orbit.ai.history')")
    assert DIRECTION in stored and not any(word in stored for word in (*PRIVATE, 'Discover', 'Choose', 'stop1'))
    expect(rows.first).to_contain_text('Discover')
    expect(rows.last).to_contain_text('Choose')
    expect(rows.first.locator('select').first).to_have_value('cascade')
    expect(rows.last.locator('select').first).to_have_value('focus')
    expect(rows.last.locator('select').last).to_have_value('cut')
    print('PASS Only checked titles, object counts and directions submitted. Replies mapped by stop key.')


def review(page):
    rows = page.locator('#ai-animate-list > div')
    preview = page.locator('#ai-animate-preview')
    title = preview.locator('.frame-title')
    expect(title).to_have_text('Discover')
    rows.last.locator('button').click()
    expect(title).to_have_text('Choose')
    expect(page.locator('#ai-animate-caption')).to_contain_text('Reduced motion')
    assert not preview.locator('.frame-item').evaluate_all('items => items.some(item => item.orbitEffect)')
    page.emulate_media(reduced_motion='no-preference')
    rows.first.locator('select').first.select_option('trace')
    rows.first.locator('select').last.select_option('wide')
    expect(title).to_have_text('Discover')
    expect(page.locator('#ai-animate-caption')).to_contain_text('2 effects')
    expect(page.locator('#ai-animate-caption')).to_contain_text('wide')
    assert preview.locator('[data-item-id=extra]').evaluate('n => n.orbitEffect.effect.getKeyframes().length > 2')
    assert preview.locator('[data-item-id=fixed]').evaluate('n => !n.orbitEffect')
    page.set_viewport_size(dict(width=375, height=740))
    for selector in ('#orbit-ai', '#ai-scroll', '#ai-animate-list'):
        assert page.locator(selector).evaluate('n => n.scrollWidth <= n.clientWidth + 1'), selector
    page.set_viewport_size(DESKTOP)
    rows.last.locator('input').uncheck()
    rows.first.locator('input').uncheck()
    expect(page.locator('#ai-next')).to_be_disabled()
    rows.first.locator('input').check()
    page.click('#ai-next')
    expect(page.locator('#orbit-ai')).to_have_count(0)
    print('PASS Preview switches frames, honors reduced motion and renders trace paths. Approval requires a selection.')


def verify(page, original):
    approved = save(page)
    first = approved['story'][0]
    assert first['transition']['travel'] == 'wide' and not first['visibility']
    effects = first['effects']
    assert [effect['itemId'] for effect in effects] == ['extra', 'box-0']
    assert all(effect['motion'] == 'path' and len(effect['path']) > 1 for effect in effects)
    assert effects[1]['start'] == 'with' and effects[1]['delay'] > effects[0]['delay']
    # Entire deck, including the unapproved nested stop and visit poses, must
    # match the original apart from the three approved properties.
    expected = deepcopy(original)
    for key in ('effects', 'visibility', 'transition'):
        expected['story'][0][key] = first[key]
    assert approved == expected

    page.click('#present')
    current = page.locator('#presentation-world .frame.is-current')
    expect(current.locator('.frame-title')).to_have_text('Discover')
    expect(current.locator('.effect-hidden')).to_have_count(2)
    page.keyboard.press('ArrowRight')
    expect(current.locator('.effect-hidden')).to_have_count(0)
    assert current.locator('[data-item-id=extra]').evaluate('n => n.orbitEffect.effect.getKeyframes().length > 2')
    page.click('#exit-presentation')
    page.click('#undo')
    assert save(page) == original
    print('PASS Approved animations play in one cue. Locked objects and unchecked stops stay intact. One Undo restores all.')


def manual(page, original):
    page.click('#open-ai')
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
        toggle.click()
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
        limits(page)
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
