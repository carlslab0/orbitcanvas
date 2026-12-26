"""Plan chapters locally and verify exact undo via exported project JSON."""
import json
from pathlib import Path
import sys
import tempfile
from zipfile import ZipFile

from playwright.sync_api import expect, sync_playwright
from publish import fixture


def save(page):
    page.click('#file-toggle')
    with page.expect_download() as event:
        page.click('#export-deck')
    return json.loads(event.value.path().read_bytes())


def powerpoint(path):
    with ZipFile(path, 'w') as archive:
        ids = ''.join(f'<p:sldId r:id="r{i}"/>' for i in range(1, 11))
        relationships = ''.join(f'<Relationship Id="r{i}" Target="slides/slide{i}.xml"/>' for i in range(1, 11))
        archive.writestr('ppt/presentation.xml', f'''<p:presentation xmlns:p="p" xmlns:r="r">
          <p:sldIdLst>{ids}</p:sldIdLst><p:sldSz cx="12192000" cy="6858000"/></p:presentation>''')
        archive.writestr('ppt/_rels/presentation.xml.rels', f'<Relationships>{relationships}</Relationships>')
        for i in range(1, 11):
            archive.writestr(f'ppt/slides/slide{i}.xml', f'''<p:sld xmlns:p="p" xmlns:a="a">
              <p:cSld><p:spTree><p:sp><p:spPr>
              <a:xfrm><a:off x="0" y="0"/><a:ext cx="5080000" cy="1270000"/></a:xfrm></p:spPr>
              <p:txBody><a:p><a:r><a:t>Idea {i}</a:t></a:r></a:p></p:txBody>
              </p:sp></p:spTree></p:cSld></p:sld>''')


def exercise(page, url, work):
    page.goto(url)
    expect(page.locator('#offline-state')).to_contain_text(
        'Offline editor' if url.startswith('file:') else 'Ready offline', timeout=20000)
    page.context.set_offline(True)
    page.click('#welcome-outline')
    page.click('#chapters-apply')
    expect(page.locator('#chapters-error')).to_contain_text('at least one')
    page.fill('#chapters-text', '# Opening\nAlpha\n  This is detail.\nBeta\n# Findings\nGamma\nDelta')
    page.click('#chapters-apply')
    expect(page.locator('.chapter-name input')).to_have_count(2)
    page.get_by_label('Split before slide 2').click()
    page.get_by_label('Chapter 2 name').fill('Test <b> & review')
    page.get_by_label('Merge with previous at slide 3').click()
    expect(page.locator('.chapter-name input')).to_have_count(2)
    previews = []
    for mode in ('row', 'timeline', 'map'):
        page.click(f'#chapters label:has(input[value={mode}])')
        previews.append(page.locator('#chapters-sketch').inner_html())
    assert len(set(previews)) == 3
    page.click('#chapters-apply')
    expect(page.locator('#deck-name')).to_have_value('Opening')
    expect(page.locator('#world .frame')).to_have_count(5)
    page.click('#undo')
    expect(page.locator('#world .frame')).to_have_count(0)
    page.click('#redo')
    deck = save(page)
    assert [s['title'] for s in deck['story']] == ['Chapters', 'Opening', 'Test <b> & review']
    assert [f['title'] for f in deck['frames'][1:]] == ['Alpha', 'Beta', 'Gamma', 'Delta']
    assert deck['frames'][1]['items'][0]['text'] == 'This is detail.'
    page.click('#present')
    page.locator('#presentation .is-current .item-text', has_text='Test <b>').click()
    expect(page.locator('#presentation-progress')).to_have_text('3 / 5')
    page.click('#exit-presentation')
    print('PASS Welcome, local outline, split, merge, rename, three layouts, undo and playback link')

    authored = fixture()
    authored['frames'][0]['items'][0]['locked'] = True
    authored['story'].append(dict(type='stop', id='again', target=dict(type='frame', frameId='frame-0'), notes='Second visit'))
    authored['frames'][1]['items'][0]['jumpId'] = 'again'
    authored['frames'].append(dict(id='canvas', free=True, items=[dict(id='pin', type='shape', x=-70, y=12, locked=True)]))
    page.set_input_files('#import-file', dict(name='source.orbit.json', mimeType='application/json',
                                              buffer=json.dumps(authored).encode()))
    expect(page.locator('#deck-name')).to_have_value('Export options')
    source = save(page)
    page.click('#file-toggle')
    page.click('#organize-chapters')
    expect(page.get_by_label('Pin slide 1')).to_be_disabled()
    page.get_by_label('Pin slide 2').check()
    page.click('#chapters-apply')
    edited = save(page)
    assert edited['frames'][:2] == source['frames'][:2]
    assert edited['frames'][3] == source['frames'][3]
    assert edited['frames'][2]['x'] != source['frames'][2]['x']
    assert edited['story'][1]['children'] == source['story']
    page.click('#undo')
    assert save(page) == source
    print('PASS Pinned slides, locked objects, free layer, repeated visit, links, notes, reveals and exact undo')

    page.set_viewport_size(dict(width=390, height=800))
    page.click('#file-toggle')
    page.click('#paste-outline')
    page.click('#chapters-example')
    page.click('#chapters-apply')
    assert page.locator('#chapters').evaluate('d => d.scrollWidth <= d.clientWidth + 1')
    page.keyboard.press('Escape')
    assert save(page) == source
    page.set_viewport_size(dict(width=1280, height=720))
    path = work / 'Example.pptx'
    powerpoint(path)
    page.set_input_files('#ppt-file', path)
    expect(page.locator('#ppt-add')).to_be_enabled()
    page.fill('#ppt-range', '3, 1-2, 4-10')
    page.check('#ppt-chapters')
    page.click('#ppt-add')
    expect(page.locator('.chapter-name input')).to_have_count(3)
    page.get_by_label('Chapter 1 name').fill('Part one')
    page.click('#chapters-apply')
    combined = save(page)
    assert combined['story'][:len(source['story'])] == source['story']
    chapters = combined['story'][-3:]
    assert chapters[0]['title'] == 'Part one'
    assert [s['title'] for c in chapters for s in c['children']] == [
        f'Idea {i}' for i in [3, 1, 2, 4, 5, 6, 7, 8, 9, 10]]
    page.click('#undo')
    assert save(page) == source
    print('PASS Mobile cancel, 10 PowerPoint slides in requested order, three chapters and exact undo')

    page.click('#file-toggle')
    page.click('#paste-outline')
    page.fill('#chapters-text', '\n'.join(f'# Topic {i}\nSlide {i}' for i in range(7)))
    page.click('#chapters-apply')
    page.click('#chapters label:has(input[value=timeline])')
    expect(page.locator('#chapters-summary')).to_contain_text('2 linked overviews')
    page.click('#chapters-apply')
    appended = save(page)
    added = appended['story'][len(source['story']):]
    assert [i for i, unit in enumerate(added) if unit['type'] == 'stop'] == [0, 7]
    jumps = {obj['jumpId'] for frame in appended['frames'][len(source['frames']):]
             for obj in frame['items'] if 'jumpId' in obj}
    assert jumps == {c['children'][0]['id'] for c in added if c['type'] == 'section'}
    page.click('#undo')
    assert save(page) == source
    print('PASS Multiple linked overview pages and exact undo after outline insertion')


if __name__ == '__main__':
    with sync_playwright() as pw, tempfile.TemporaryDirectory() as work:
        browser = getattr(pw, sys.argv[2] if len(sys.argv) > 2 else 'chromium').launch()
        page = browser.new_page(reduced_motion='reduce', viewport=dict(width=1280, height=720))
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)[:250]))
        page.set_default_timeout(7000)
        exercise(page, sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:3000/', Path(work))
        browser.close()
        assert not errors, errors[:2]
