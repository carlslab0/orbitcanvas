"""Shared chart, separate visit cues, offline route switching and public output."""
import json
import sys
import pymupdf
from playwright.sync_api import expect, sync_playwright
from frame_sets import download
from reading import fixture, TITLE


def import_project(page, data):
    page.set_input_files('#import-file', dict(name='talk.orbit.json', mimeType='application/json',
                                              buffer=json.dumps(data).encode()))
    expect(page.locator('#toast')).to_have_text('Presentation imported')


def pdf(page, name, titles):
    page.click('#manage-routes')
    page.click('#route-pdf')
    expect(page.locator('#export-hint')).to_contain_text(name)
    with page.expect_download() as save:
        page.click('#export-save')
    assert save.value.suggested_filename.endswith('-' + name + '.pdf')
    with pymupdf.open(save.value.path()) as doc:
        assert [row[1] for row in doc.get_toc()] == titles, doc.get_toc()
        pages = [p.get_text() for p in doc]
        assert ['674' in text for text in pages] == [title.startswith('Results') for title in titles], pages
        assert 'SECRET' not in ''.join(pages)
        intro = next(page for page in doc if TITLE in page.get_text())
        target = next(link['page'] for link in intro.get_links() if 'page' in link)
        assert target == titles.index('Results & <more>')


def run(browser, url):
    context = browser.new_context(viewport=dict(width=1420,height=860), reduced_motion='reduce')
    context.set_default_timeout(10000)
    errors = []
    context.on('weberror', lambda event: errors.append(str(event.error)))
    page = context.new_page()
    page.goto(url)
    if not url.startswith('file:'):
        expect(page.locator('#offline-state')).to_contain_text('Ready offline',timeout=20000)
        context.set_offline(True)
        page.reload()
    data = fixture(page)
    data['frames'][1]['items'][0]['chartData']['cells'][0][1] = '7'
    data['story'][0].update(transition=dict(duration=910), poses=[dict(itemId='intro',dx=25)])
    import_project(page,data)
    legacy = download(page)
    assert 'routes' not in legacy
    page.click('#view-storyboard')
    page.click('#board-routes')
    page.fill('#route-name', 'briefing')
    page.click('#route-save')
    expect(page.locator('#route-error')).to_contain_text('different name')
    page.fill('#route-name', 'Workshop')
    page.click('#route-save')
    copied = download(page)
    assert [r['name'] for r in copied['routes']] == ['Briefing','Workshop']
    assert copied['activeRouteId'] == copied['routes'][1]['id']
    assert copied['routes'][0]['story'] == legacy['story']
    assert copied['frames'][0]['items'][1]['jumpId'] == copied['story'][1]['id'] != 'data'
    assert copied['story'][0]['effects'][0]['id'] != 'cue'
    assert copied['story'][0]['poses'] == legacy['story'][0]['poses']
    page.click('#undo')
    assert download(page) == legacy
    page.click('#redo')
    assert download(page) == copied
    page.select_option('#active-route', label='Briefing')
    page.select_option('#active-route', label='Workshop')
    page.fill('#stop-title','Workshop discussion')
    page.fill('#stop-notes','SECRET_WORKSHOP')
    page.fill('#motion-duration','1510')
    page.locator('#motion-duration').blur()
    page.click('#animation-tab')
    page.select_option('#animation-object','intro')
    page.click('#edit-visit')
    page.fill('#visit-dx','50')
    page.click('#visit-save')
    page.click('[data-effect-command=remove]')
    page.click('#view-storyboard')
    page.click('#board-later')
    page.locator('.board-card').first.click()
    page.click('#board-repeat')
    page.click('#board-apply')
    custom = download(page)
    assert len(custom['story']) == 3
    assert custom['routes'][0]['story'] == legacy['story']
    intro = custom['story'][-1]
    assert intro['notes'] == 'SECRET_WORKSHOP' and intro['transition']['duration'] == 1510
    assert not intro['effects'] and intro['poses'][0]['dx'] == 50
    print('PASS Legacy import, independent visits, timing, poses, reveals, links, repeat, undo and redo')
    page.locator('#world [data-item-id^="plot-title-"]').click()
    page.click('#edit-chart')
    page.fill('[aria-label="Series 1, row 1"]','674')
    page.click('#chart-submit')
    expect(page.locator('#save-status')).to_contain_text('Saved locally')
    page.reload()
    expect(page.locator('#active-route option:checked')).to_have_text('Workshop')
    results = 'Results & <more>'
    pdf(page, 'Workshop', [results,results + ' copy','Workshop discussion'])
    page.select_option('#active-route', label='Briefing')
    pdf(page, 'Briefing', [TITLE,results])
    print('PASS One shared chart edited once and printed in two different page orders with correct PDF links')
    stored = download(page)
    assert len(stored['frames']) == 3
    assert stored['story'] == legacy['story']
    assert stored['routes'][1]['story'] == custom['story']
    import_project(page,stored)
    assert download(page) == stored
    broken = dict(stored, activeRouteId='missing')
    page.set_input_files('#import-file', dict(name='broken.orbit.json', mimeType='application/json',
                                              buffer=json.dumps(broken).encode()))
    expect(page.locator('#toast')).to_contain_text('Invalid story routes')
    assert download(page) == stored
    page.click('#file-toggle')
    with page.expect_download() as save:
        page.click('#export-html')
    html = save.value.path().read_text()
    for secret in ['SECRET_NOTES','SECRET_WORKSHOP','Workshop discussion',stored['routes'][1]['id'],intro['id']]:
        assert secret not in html, secret
    public = page.evaluate("""async deck => {
      const {publication} = await import(location.protocol === 'file:' ? 'orbit/files/sharing' : './files/sharing.js');
      return publication(deck);
    }""", stored)
    assert 'routes' not in public and 'activeRouteId' not in public
    assert 'Workshop' not in json.dumps(public) and 'SECRET_NOTES' not in json.dumps(public)
    page.click('#manage-routes')
    page.select_option('#route-action','rename')
    page.fill('#route-name','Review')
    page.click('#route-save')
    page.click('#manage-routes')
    page.select_option('#route-action','delete')
    page.click('#route-save')
    expect(page.locator('#active-route option:checked')).to_have_text('Workshop')
    page.click('#undo')
    expect(page.locator('#active-route option:checked')).to_have_text('Review')
    page.click('#manage-routes')
    page.select_option('#route-action','empty')
    page.fill('#route-name','New')
    page.click('#route-save')
    expect(page.locator('#story-count')).to_have_text('0')
    page.select_option('#active-route',label='Workshop')
    expect(page.locator('#story-count')).to_have_text('3')
    page.set_viewport_size(dict(width=320,height=660))
    page.click('#toggle-story')
    page.click('#manage-routes')
    page.select_option('#route-action','rename')
    page.fill('#route-name','現地ワークショップ' * 8)
    for selector in ['#route-dialog', '#route-bar']:
        assert page.locator(selector).evaluate('n=>n.scrollWidth<=n.clientWidth+1')
    page.click('#route-save')
    expect(page.locator('#active-route option:checked')).to_have_text('現地ワークショップ' * 8)
    assert page.locator('#route-bar').evaluate('n=>n.scrollWidth<=n.clientWidth+1')
    assert not errors,errors[:2]
    print('PASS Offline reload, JSON round-trip, malformed input, private projection, rename, delete, undo and 320px controls')


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        run(browser, sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:3000/')
        browser.close()
