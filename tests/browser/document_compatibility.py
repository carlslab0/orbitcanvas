"""Exercise migrations, bad imports and repeated visits through the browser's actual file controls."""
import argparse
import json
from pathlib import Path
import tempfile

from playwright.sync_api import expect, sync_playwright
from frame_sets import download


def legacy():
    locked = [dict(id=f'locked-{i}', type='shape', x=i*100, y=195, w=60, h=60, groupId='pair', locked=True)
              for i in range(2)]
    other = dict(id='marker', type='shape', x=100, y=80, w=80, h=48)
    return dict(title='Legacy project', version=1, frames=[
        dict(id='one', x=0, y=0, title='First', items=[other, *locked]),
        dict(id='two', x=640, y=160, title='Second')],
        overviews=[dict(id='overview', frameIds=['one','two'], afterFrameId='one')])


def check(browser, url, root):
    page = browser.new_page(viewport=dict(width=1280, height=720), reduced_motion='reduce')
    page.set_default_timeout(6000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(url)
    expect(page.locator('#deck-name')).to_be_enabled()

    def load(data, error=None):
        path = root / 'input.orbit.json'
        payload = json.dumps(data).encode()
        path.write_bytes(payload)
        page.set_input_files('#import-file', path)
        expect(page.locator('#toast')).to_contain_text(error or 'Presentation imported')
        expect(page.locator('#deck-name')).to_have_value('Visit test' if error else data['title'])
        assert path.read_bytes() == payload

    load(legacy())
    migrated = download(page)
    assert migrated['version'] >= 8
    first, overview, second = migrated['story']
    assert [s['target']['type'] for s in migrated['story']] == ['frame', 'wide', 'frame']
    assert first['target']['frameId'] == 'one' and second['target']['frameId'] == 'two'
    assert overview['id'] == 'overview' and overview['target']['frameIds'] == ['one', 'two']
    items = migrated['frames'][0]['items']
    assert [o['id'] for o in items] == ['marker', 'locked-0', 'locked-1']
    assert all(o['locked'] and o['groupId'] == 'pair' for o in items[1:])
    page.reload()
    expect(page.locator('#deck-name')).to_have_value(migrated['title'])
    assert download(page) == migrated
    print('PASS v1 migration and reopening preserve the overview, original artwork and locked group')

    first.update(effects=[dict(id='fade', itemId='marker', kind='appear')])
    repeated = dict(type='stop', id='again', target=first['target'], notes='Second visit')
    missing = dict(type='stop', id='orphan', target=dict(type='object', frameId='two', itemId='gone'))
    other = dict(type='stop', id='long-first', target=first['target'])
    migrated.update(title='Visit test', story=[first, repeated, second, missing],
                    activeRouteId='brief', routes=[dict(id='brief', name='Briefing'),
                                                  dict(id='long', name='Workshop', story=[other])])
    load(migrated)
    saved = download(page)
    assert [s['id'] for s in saved['story']] == [first['id'], 'again', second['id'], 'orphan']
    assert saved['story'][-1]['target'] == missing['target']
    assert saved['routes'][1]['story'][0]['id'] == other['id'] and saved['activeRouteId'] == 'brief'
    expect(page.locator('#story-list [data-id=orphan]')).to_contain_text('Repair target')
    page.click('#zoom-in')
    page.click('#present')
    expect(page.locator('#presentation-effect-progress')).to_have_text('Effects 0 / 1')
    page.keyboard.press('ArrowRight')
    expect(page.locator('#presentation-effect-progress')).to_have_text('Effects 1 / 1')
    page.keyboard.press('ArrowRight')
    expect(page.locator('#presentation-progress')).to_have_text('2 / 3')
    page.keyboard.press('Escape')
    expect(page.locator('#presentation')).to_be_hidden()
    assert download(page) == saved
    page.reload()
    expect(page.locator('#deck-name')).to_have_value(saved['title'])
    assert download(page) == saved
    print('PASS Separate visits, missing object and inactive route round-trip without playback state')

    # A rejected migration must leave both the open project and its saved copy intact.
    for bad, error in [
        (dict(version=999), 'unsupported format version'),
        (dict(frames=[*saved['frames'], dict(items=[None])]), 'unsupported element'),
        (dict(activeRouteId=''), 'Invalid story routes'),
    ]:
        load({**saved, 'title':'Should not open', **bad}, error)
        assert download(page) == saved
    page.reload()
    expect(page.locator('#deck-name')).to_have_value(saved['title'])
    assert download(page) == saved
    print('PASS Invalid version, nested artwork and active route cannot replace the original')

    # Check every repeated thumbnail and the untouched sibling after an in-frame nudge.
    page.click('#story-list .story-select >> nth=0')
    page.click('#world .frame-item[data-item-id=marker]')
    untouched = page.locator('#world [data-frame-id=two]').element_handle()
    def positions():
        return page.locator('#story-list [data-thumb-frame=one]').evaluate_all(
            'nodes=>nodes.map(node=>parseFloat(node.querySelector(".thumb-object").style.left))')
    before = positions()
    assert len(before) == 2 and before[0] == before[1]
    page.keyboard.press('ArrowRight')
    after = positions()
    assert after[0] == after[1] > before[0]
    assert untouched.evaluate('node=>node.isConnected')
    expect(page.locator('#field-x')).to_have_value('101')
    page.click('#undo')
    assert positions() == before and download(page) == saved
    assert not errors, errors[:2]
    print('PASS Local nudge keeps unrelated DOM, updates both thumbnails and inspector, undo restores JSON')
    page.context.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url')
    parser.add_argument('--browser', choices=['chromium','firefox','webkit'], default='chromium')
    args = parser.parse_args()
    with sync_playwright() as pw, tempfile.TemporaryDirectory() as work:
        browser = getattr(pw, args.browser).launch()
        check(browser, args.url, Path(work))
        browser.close()
