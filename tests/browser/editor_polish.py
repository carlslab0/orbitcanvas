"""Check responsive editor controls, live text and editable backups.

Run with a server URL or a portable editor file URL, e.g.
python3 tests/browser/editor_polish.py http://localhost:3000/ --engine webkit
"""
import argparse
import json
from pathlib import Path
from playwright.sync_api import expect, sync_playwright


def settle(page):
    page.evaluate("() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())) )")


def resize(page, w, h):
    page.set_viewport_size(dict(width=w, height=h))
    settle(page)


def download(page, chord):
    with page.expect_download() as downloaded:
        page.keyboard.press(chord)
    copy = downloaded.value
    assert copy.suggested_filename.endswith('.orbit'), copy.suggested_filename
    content = json.loads(Path(copy.path()).read_text())
    copy.delete()
    return content


def center(page):
    return page.locator('#viewport').evaluate("""view => {
        const transform = new DOMMatrix(getComputedStyle(document.getElementById('world')).transform);
        return [(view.clientWidth/2 - transform.e)/transform.a, (view.clientHeight/2 - transform.f)/transform.d];
    }""")


def keyboard(page):
    page.click('#add-shape')
    shape = page.locator('#world .item-shape.selected')
    expect(shape).to_be_visible()
    box = shape.bounding_box()
    page.focus('#file-toggle')
    page.keyboard.press('ArrowDown')
    expect(page.locator('#menu-search')).to_be_focused()
    page.keyboard.press('ArrowRight')
    expect(page.locator('#export-deck')).to_be_focused()
    page.keyboard.press('End')
    expect(page.locator('#export-pptx-editable')).to_be_focused()
    page.keyboard.press('Home')
    page.keyboard.press('Delete')
    page.keyboard.press('Escape')
    expect(page.locator('#file-toggle')).to_be_focused()
    expect(page.locator('#file-menu')).to_be_hidden()
    assert box == shape.bounding_box()
    page.keyboard.press('Control+z')
    expect(shape).to_have_count(0)
    page.keyboard.press('Control+y')
    expect(page.locator('#world .item-shape')).to_have_count(1)
    page.click('#file-toggle')
    page.click('#menu-search')
    expect(page.locator('#editor-search-query')).to_be_focused()
    page.keyboard.press('Escape')
    expect(page.locator('#finder')).to_be_hidden()
    print('PASS Project menu navigation, focus, shortcuts and selection safety')


def drafts(page):
    page.locator('#world .frame').first.click(position={'x': 20, 'y': 35})
    page.click('#frame-tab')
    field = page.locator('#frame-title')
    original = field.input_value()
    title = '<Test> & café · 雲'
    field.fill(title)
    field.press('End')
    page.keyboard.type('!')
    expect(page.locator('#world .frame.selected .frame-title')).to_have_text(title+'!')
    expect(field).to_be_focused()
    deck = download(page, 'Control+s')
    assert deck['frames'][0]['title'] == title+'!'
    page.click('#undo')
    expect(field).to_have_value(original)
    page.click('#redo')
    page.fill('#frame-subtitle','')
    page.press('#frame-subtitle','Tab')
    expect(page.locator('#world .frame.selected .frame-subtitle')).to_have_count(0)
    page.fill('#frame-subtitle', 'First line\nSecond line')
    expect(page.locator('#world .frame.selected .frame-subtitle')).to_have_text('First line Second line')
    page.click('#free-canvas')
    page.click('#add-text')
    page.fill('#inline-text', 'Independent text')
    data = download(page, 'Meta+s')
    assert any(item.get('text') == 'Independent text' for frame in data['frames'] for item in frame['items'])
    expect(page.locator('#world .free-layer .item-text')).to_have_text('Independent text')
    print('PASS Live heading preview, one-step undo, previously blank subtitle and mid-edit backup')


def touch(page):
    resize(page, 390, 844)
    page.tap('#toggle-story')
    expect(page.locator('#story-panel')).to_be_visible()
    page.tap('#add-text')
    field = page.locator('#item-text')
    expect(field).to_be_focused()
    expect(page.locator('#story-panel')).to_be_hidden()
    expect(page.locator('#inspector-panel')).to_be_visible()
    assert field.evaluate('''el => {
        const r = el.getBoundingClientRect();
        return r.bottom <= innerHeight && [r.top+3, r.bottom-3].every(y =>
            document.elementFromPoint(r.left+r.width/2,y) === el);
    }'''), 'A focused text field must be readable and reachable'
    field.fill('Touch to type')
    expect(page.locator('#world .item-text.selected')).to_have_text('Touch to type')
    expect(field).to_be_focused()
    data = download(page, 'Control+s')
    assert data['frames'][0]['items'][-1]['text'] == 'Touch to type'
    page.tap('#toggle-story')
    expect(page.locator('#story-panel')).to_be_visible()
    expect(page.locator('#inspector-panel')).to_be_hidden()
    page.tap('#layers-tab')
    expect(page.locator('#layers-search')).to_be_visible()
    page.tap('#story-tab')
    page.tap('#toggle-story')
    page.tap('#zoom-in')
    settle(page)
    x, y = center(page)
    for w,h in [(844,390), (768,1024), (390,844), (640,360), (320,640)]:
        resize(page,w,h)
        for action in ('toggle-inspector','toggle-story'):
            page.tap('#'+action)
            settle(page)
            nx,ny = center(page)
            assert abs(nx-x) < 0.1 and abs(ny-y) < 0.1, (action,w,h,(x,y),(nx,ny))
            for name in ('inspector', 'story'):
                panel = page.locator('#'+name+'-panel')
                state = page.locator('#toggle-'+name).get_attribute('aria-expanded')
                assert panel.is_visible() == (state == 'true'), (name,w,h)
    print('PASS Touch text entry, tray switching, layer access and canvas center through rotation')


def text_fit(page):
    page.click('#add-text')
    text = page.locator('#item-text')
    node = page.locator('#world .item-text.selected')
    hint = page.locator('#text-overflow')
    expect(hint).to_be_hidden()
    content = 'Long enough to wrap across several lines. ' * 3
    text.fill(content)
    expect(hint).to_be_visible()
    expect(text).to_be_focused()
    expect(node).to_have_text(content.strip())
    text.press('Tab')
    original = node.evaluate('n => [n.style.width,n.style.height,n.style.fontSize]')
    page.click('#fit-text')
    expect(hint).to_be_hidden()
    width, height, size = node.evaluate('n => [n.style.width,n.style.height,n.style.fontSize]')
    assert original[:2] == [width, height] and int(size[:-2]) < int(original[2][:-2]), (original,size)
    assert node.evaluate('n => n.scrollHeight <= n.clientHeight + 4')
    page.click('#undo')
    expect(hint).to_be_visible()
    expect(node).to_have_text(content.strip())
    page.click('#redo')
    expect(hint).to_be_hidden()
    data = download(page, 'Control+s')
    label = data['frames'][0]['items'][-1]
    assert label['text'] == content and label['fontSize'] == int(size[:-2])
    page.reload()
    expect(page.locator('#world .item-text').first).to_have_css('font-size',size)
    print('PASS Fit text preserves its box and contents through undo, redo, backup and reload')


def interrupted(page):
    # Do not Tab or click elsewhere before reload. The editor must finish
    # the draft while the document is still able to journal a pending save.
    cases = [
        ('#deck-name', 'My trip'),
        ('#frame-title', 'First steps'),
        ('#frame-subtitle', 'Prepare\nMeet the team'),
        ('#stop-notes', 'Presenter only 8341'),
        ('#item-text', 'Frame label'),
        ('#inline-text', 'Free canvas label'),
    ]
    for selector, value in cases:
        if selector == '#stop-notes':
            page.click('#stop-tab')
        if selector == '#inline-text':
            page.click('#free-canvas')
        if selector in ('#item-text','#inline-text'):
            page.click('#add-text')
            expect(page.locator('#save-status')).to_have_text('Saved locally')
        page.fill(selector, value)
        expect(page.locator('#save-status')).to_have_text('Editing…')
        page.reload()
        expect(page.locator('#file-toggle')).to_be_enabled()
        if selector == '#stop-notes':
            page.click('#stop-tab')
        if selector in ('#item-text','#inline-text'):
            expect(page.locator('#world .item-text').filter(has_text=value)).to_have_count(1)
        else:
            expect(page.locator(selector)).to_have_value(value)
    page.click('#stop-tab')
    expect(page.locator('#stop-notes')).to_have_value('Presenter only 8341')
    page.click('#file-toggle')
    with page.expect_download() as downloaded:
        page.click('#export-html')
    assert b'Presenter only 8341' not in Path(downloaded.value.path()).read_bytes()
    print('PASS Six interrupted drafts survive reload and saved notes stay out of the player')


def sizes(page):
    sizes = [(320,640),(360,700),(390,844),(530,810),(568,320),(620,375),(652,390),
             (700,400),(760,480),(761,480),(768,1024),(820,1180),(844,390),
             (940,810),(1024,768),(1180,820),(1299,890),(1300,890),(1440,900)]
    for w,h in sizes:
        resize(page,w,h)
        issues = page.evaluate("""() => {
            const issues = [];
            if (document.documentElement.scrollWidth > innerWidth + 1 ||
                document.documentElement.scrollHeight > innerHeight + 1) issues.push('page overflow');
            for (const el of document.querySelectorAll('.app-toolbar button,.app-header button,.app-header a,.canvas-authoring button,.canvas-tools button,#layers-tab')) {
                const r = el.getBoundingClientRect();
                if (!r.width || !r.height) continue;
                if (r.left < -1 || r.right > innerWidth+1 || r.bottom > innerHeight+1) issues.push(el.id+' clipped');
                if (!el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))) issues.push(el.id+' covered');
            }
            return issues;
        }""")
        assert not issues,(w,h,issues)
        page.click('#file-toggle')
        menu = page.locator('#file-menu')
        expect(menu).to_be_visible()
        assert menu.evaluate("""e => {
            const r=e.getBoundingClientRect();
            return r.x>=0 && r.right<=innerWidth+1 && r.bottom<=innerHeight+1 && e.scrollWidth<=e.clientWidth+1;
        }"""), (w,h,menu.bounding_box())
        page.keyboard.press('Escape')
        expect(menu).to_be_hidden()
    print('PASS Visible editor controls and reachable project commands at',len(sizes),'window sizes')


def run(browser, url, scenarios):
    for scenario in scenarios:
        layout = scenario is touch or scenario is sizes
        with browser.new_context(viewport=dict(width=1440,height=900), has_touch=layout,
                                 is_mobile=layout and browser.browser_type.name != 'firefox',
                                 reduced_motion='reduce') as context:
            errors = []
            page = context.new_page()
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.set_default_timeout(6000)
            page.goto(url)
            expect(page.locator('#file-toggle')).to_be_enabled()
            settle(page)
            scenario(page)
            assert not errors, errors[:2]


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url')
    parser.add_argument('--engine', choices=['chromium','webkit','firefox'], default='chromium')
    checks = {fn.__name__:fn for fn in (keyboard, drafts, touch, sizes, interrupted, text_fit)}
    parser.add_argument('--only', choices=checks)
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = getattr(pw, args.engine).launch()
        run(browser, args.url, [checks[args.only]] if args.only else checks.values())
        browser.close()
