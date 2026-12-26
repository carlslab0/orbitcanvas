"""Record unscripted camera views into the path. Pass HTTP or portable editor file URL."""
from pathlib import Path
import tempfile
import json
import sys
from playwright.sync_api import sync_playwright, expect


def camera(page):
    return page.locator('.presentation .world').evaluate('''w => {
      const t = new DOMMatrixReadOnly(w.style.transform);
      const zoom = Number(w.style.scale || 1);
      const [x,y] = (w.style.translate || '0px 0px').split(' ').map(parseFloat);
      return [zoom*t.a, t.e*zoom+(x||0), t.f*zoom+(y||0)];
    }''')


def matches(actual, expected):
    assert all(abs(x-y) < .02 for x, y in zip(actual, expected)), (actual, expected)


def save(page, expected_count):
    page.click('#capture-view')
    expect(page.locator('.capture-feedback')).to_contain_text(f'View {expected_count} saved')


url = sys.argv[1] if len(sys.argv)>1 else 'http://localhost:3000/'
with sync_playwright() as pw, tempfile.TemporaryDirectory() as temp:
    browser = pw.chromium.launch()
    ctx = browser.new_context(reduced_motion='reduce')
    page = ctx.new_page()
    page.set_default_timeout(6000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(url)
    rows = page.locator('#story-list .story-row')
    expect(rows).to_have_count(4)
    page.click('#present')
    page.keyboard.press('e')
    page.mouse.click(442,270)
    first = camera(page)
    save(page,1)
    page.click('#capture-view')
    expect(page.locator('.capture-feedback')).to_contain_text('Already saved')
    for _ in range(5):
        page.keyboard.press('+')
    second = camera(page)
    assert second[0] > 6, second
    save(page,2)
    expect(page.locator('#presentation-progress')).to_have_text('1 / 4')
    page.keyboard.press('Escape')
    page.keyboard.press('ArrowRight')
    expect(page.locator('#presentation-progress')).to_have_text('2 / 4')
    page.click('#exit-presentation')
    expect(rows).to_have_count(6)
    expect(rows.nth(1)).to_contain_text('Saved view 1')
    expect(rows.nth(2)).to_contain_text('Saved view 2')
    page.click('#undo')
    expect(rows).to_have_count(4)
    page.click('#redo')
    expect(rows).to_have_count(6)
    expect(page.locator('#save-status')).to_contain_text('Saved locally')
    page.reload()
    expect(rows).to_have_count(6)
    print('PASS Capture multiple views in order, ignore duplicates, keep the current talk intact and undo as a batch')
    page.click('#present')
    page.keyboard.press('ArrowRight')
    matches(camera(page), first)
    page.keyboard.press('ArrowRight')
    matches(camera(page), second)
    page.click('#exit-presentation')
    for fmt in ['deck','html']:
        page.click('#file-toggle')
        with page.expect_download() as downloaded:
            page.click('#export-'+fmt)
        out = Path(temp, 'capture.'+fmt)
        downloaded.value.save_as(out)
        if fmt == 'deck':
            story = json.loads(out.read_bytes())['story']
            assert story[1]['target']['type'] == 'region' and story[2]['target']['fit'] is True
        else:
            reader = ctx.new_page()
            reader.goto(out.as_uri())
            expect(reader.locator('#capture-view')).to_have_count(0)
            reader.keyboard.press('ArrowRight')
            matches(camera(reader), first)
            reader.keyboard.press('ArrowRight')
            matches(camera(reader), second)
    print('PASS Deep zoom survives reload, project export and offline HTML playback')
    page.set_viewport_size(dict(width=320,height=660))
    page.click('#present')
    page.click('#presentation-overview')
    page.keyboard.press('e')
    box = page.locator('.explore-dock').bounding_box()
    assert box['x']>=0 and box['x']+box['width'] <= 320, box
    save(page,1)
    page.click('#exit-presentation')
    expect(rows).to_have_count(7)
    expect(rows.first).to_contain_text('Saved view 1')
    assert not errors, errors
    print('PASS 320px controls fit and an overview capture becomes the first stop')
    browser.close()
