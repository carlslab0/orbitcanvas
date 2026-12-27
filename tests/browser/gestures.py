"""Canvas commands, right-drag panning, touch and randomized precision moves.

Use python tests/browser/gestures.py file:///.../Orbit.html --engine webkit --rounds 50
to check individual movements, cancellation, copying and history across reloads.
"""
import argparse
import json
import random
import time

from playwright.sync_api import sync_playwright, expect


def fixture():
    items = [
        dict(id='label', type='text', x=40, y=70, w=210, h=60, text='Drag this text', fontSize=24),
        dict(id='rect', type='shape', x=435, y=110, w=88, h=66, color='#843fff'),
        dict(id='disk', type='circle', x=172, y=306, w=84, h=84, color='#006a79', groupId='pair'),
        dict(id='linked', type='arrow', x=280, y=327, w=100, h=46, color='#006a79', groupId='pair'),
    ]
    return dict(title='Navigation', version=8,
                frames=[dict(id='paper', title='', w=780, h=465, x=0, y=0, items=items)],
                story=[dict(type='stop', id='entry', target=dict(type='frame', frameId='paper'))])


def center(locator):
    box = locator.bounding_box()
    return box['x'] + box['width']/2, box['y'] + box['height']/2


def get_rects(page):
    return page.locator('#world .frame-item').evaluate_all("""items => Object.fromEntries(items.map(i =>
        [i.dataset.itemId, [parseFloat(i.style.left), parseFloat(i.style.top)]]))""")


def move(page, name, dx, dy, copy=False, cancel=False, button='left', steps=12):
    item = page.locator(f'#world .frame-item[data-item-id="{name}"]')
    x, y = center(item)
    scale = page.locator('#world').evaluate('el => new DOMMatrix(getComputedStyle(el).transform).a')
    if copy:
        page.keyboard.down('Control')
    page.mouse.move(x, y)
    page.mouse.down(button=button)
    page.mouse.move(x+dx*scale, y+dy*scale, steps=steps)
    if cancel:
        page.keyboard.press('Escape')
    page.mouse.up(button=button)
    if copy:
        page.keyboard.up('Control')


def load(page):
    page.set_input_files('#import-file', dict(name='example.orbit.json', mimeType='application/json',
                                              buffer=json.dumps(fixture()).encode()))
    expect(page.locator('#deck-name')).to_have_value('Navigation')
    page.click('#view-map')
    expect(page.locator('#world .frame-item')).to_have_count(4)


def check_menus(page):
    page.click('#add-text')
    text = page.locator('#world .item-text.selected')
    title = page.locator('#world .frame.selected .frame-title').first
    a, b = text.bounding_box(), title.bounding_box()
    assert a['x'] >= b['x']+b['width'] or a['y'] >= b['y']+b['height']-1 or a['y']+a['height'] <= b['y']+1, (a,b)
    load(page)
    item = page.locator('#world .frame-item[data-item-id="rect"]')
    item.click(button='right')
    menu = page.locator('#canvas-commands')
    expect(menu).to_be_visible()
    page.click('[data-command=lock]')
    item.click(button='right')
    expect(page.locator('[data-command=lock]')).to_have_text('Unlock')
    expect(page.locator('[data-command=remove]')).to_have_count(0)
    page.click('[data-command=lock]')
    page.keyboard.press('Shift+F10')
    expect(menu).to_be_visible()
    page.keyboard.press('End')
    expect(page.locator('[data-command=layers]')).to_be_focused()
    page.keyboard.press('Escape')
    expect(menu).to_have_count(0)
    before = center(item)
    move(page,'rect',-57,24,button='right')
    expect(menu).to_have_count(0)
    assert center(item)[0] < before[0]-15
    page.click('#fit')
    page.locator('#world .frame-item[data-item-id="label"]').click(button='right')
    page.click('[data-command=edit]')
    expect(page.locator('#inline-text')).to_have_value('Drag this text')
    page.fill('#inline-text', 'New title')
    page.press('#inline-text', 'Enter')
    expect(page.locator('#world .item-text')).to_have_text('New title')
    page.locator('#world .frame-item[data-item-id="disk"]').click(button='right')
    page.click('[data-command=zoom]')
    expect(page.locator('#story-list .story-row')).to_have_count(2)
    page.click('#undo')
    expect(page.locator('#story-list .story-row')).to_have_count(1)
    page.locator('#world .frame').click(button='right', position={'x': 60, 'y': 195})
    page.click('[data-command=arrow]')
    expect(page.locator('#world .item-arrow')).to_have_count(2)
    page.click('#undo')
    expect(page.locator('#world .item-arrow')).to_have_count(1)
    print('PASS Avoid the sample title, lock, pan, keyboard actions, inline editing, group zoom and local insertion')


def touch(page):
    load(page)
    target = page.locator('#world .frame-item[data-item-id="disk"]')
    x, y = center(target)
    client = page.context.new_cdp_session(page)
    pt = [{'x':x, 'y':y, 'id':1}]
    client.send('Input.dispatchTouchEvent', dict(type='touchStart',touchPoints=pt))
    page.wait_for_timeout(640)
    client.send('Input.dispatchTouchEvent', dict(type='touchEnd',touchPoints=[]))
    expect(page.locator('#canvas-commands')).to_be_visible()
    rect = page.locator('#canvas-commands').bounding_box()
    assert all(rect[k] >= 0 for k in ['x', 'y'])
    assert rect['width']+rect['x'] <= 391 and rect['height']+rect['y'] <= 845
    page.tap('[data-command=duplicate]')
    expect(page.locator('#world .frame-item')).to_have_count(6)
    page.tap('#undo')
    expect(page.locator('#world .frame-item')).to_have_count(4)
    print('PASS Long press, group duplication and touch undo at 390 × 844')


def random_moves(page, rounds, seed):
    rand = random.Random(seed)
    start = time.monotonic()
    expected = get_rects(page)
    ranges = {'label':(25,160,40,175), 'rect':(455,648,55,195), 'disk':(42,435,270,340)}
    for n in range(rounds):
        if n and n%12 == 0:
            page.reload()
            expect(page.locator('#deck-name')).to_have_value('Navigation')
            assert get_rects(page) == expected
        if page.get_attribute('#snap-tool','aria-pressed') == 'true':
            page.click('#snap-tool')
        name = list(ranges)[n%3]
        a,b,c,d = ranges[name]
        dx = rand.randint(a,b) - expected[name][0]
        dy = rand.randint(c,d) - expected[name][1]
        if abs(dx)+abs(dy) < 14:
            dx += 18
        copy = n%4 == 2 or n%11 == 0
        cancel = n%7 == 0
        members = [name, 'linked'] if name == 'disk' else [name]
        steps = rand.randrange(8,25)
        move(page,name,dx,dy,copy=copy,cancel=cancel,steps=steps)
        after = get_rects(page)
        if cancel:
            assert after == expected, (seed,n,after,expected)
        else:
            if copy:
                new = {k:v for k,v in after.items() if k not in expected}
                assert len(new) == len(members), (seed,n,after)
                assert all(after[k] == v for k,v in expected.items())
                actual = list(new.values())
            else:
                actual = [after[k] for k in members]
                assert all(after[k] == expected[k] for k in expected if k not in members)
            for key, pos in zip(members, actual, strict=True):
                x,y = expected[key]
                assert abs(x+dx-pos[0]) <= 1 and abs(y+dy-pos[1]) <= 1, (seed,n,key,dx,dy,expected,after)
            page.click('#undo')
            assert get_rects(page) == expected, (seed,n,expected,get_rects(page))
            if not copy:
                page.click('#redo')
                assert get_rects(page) == after
                expected = after
            else:
                page.locator('#world .frame-item[data-item-id="'+name+'"]').click()
        if (n+1)%12 == 0:
            print(f'{time.monotonic()-start:.1f}s · {n+1} motions · seed {seed}',flush=True)
    print(f'PASS {rounds} precision drags, copies and cancellations with history and reloads')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url',nargs='?',default='http://127.0.0.1:3000/')
    parser.add_argument('--engine',choices=['chromium','firefox','webkit'],default='chromium')
    parser.add_argument('--rounds',type=int,default=16)
    parser.add_argument('--seed',type=int,default=1887)
    args = parser.parse_args()
    errors = []
    with sync_playwright() as pw:
        browser = getattr(pw,args.engine).launch()
        for mobile in ([False,True] if args.engine=='chromium' else [False]):
            ctx = browser.new_context(viewport=dict(width=390 if mobile else 1440,height=844 if mobile else 940),
                                      has_touch=mobile,is_mobile=mobile,reduced_motion='reduce')
            page = ctx.new_page()
            page.set_default_timeout(6200)
            page.on('pageerror',lambda error: errors.append(str(error)[:150]))
            if args.url.startswith('file:'):
                ctx.route('http://**/*',lambda route:route.abort())
                ctx.route('https://**/*',lambda route:route.abort())
            page.goto(args.url)
            expect(page.locator('#deck-name')).to_be_enabled()
            if mobile:
                touch(page)
            else:
                check_menus(page)
                random_moves(page,args.rounds,args.seed)
            ctx.close()
        browser.close()
        assert not errors,errors[:3]
