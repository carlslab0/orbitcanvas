"""Verify legacy line breaks, selection, heading cues and offline links."""
import argparse
import json
from pathlib import Path
import tempfile

from playwright.sync_api import sync_playwright, expect
from frame_sets import download


def metrics(frame):
    return frame.evaluate("""f => [...f.querySelectorAll('[data-heading]')].map(node => {
      const range = document.createRange();
      range.selectNodeContents(node);
      const rect = node.getBoundingClientRect();
      return [node.tagName, node.offsetLeft, node.offsetTop, node.offsetWidth, node.offsetHeight,
        ...[...range.getClientRects()].map(r => [r.x - rect.x, r.y - rect.y, r.width].map(Math.round))];
    })""")


def run(browser, url, work):
    page = browser.new_page(locale='en-US', viewport=dict(width=1360, height=820), reduced_motion='reduce')
    page.set_default_timeout(6500)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(url)
    expect(page.locator('#world .frame-title').first).to_have_text('Beyond the Horizon')
    if page.locator('#welcome-dismiss').is_visible():
        page.click('#welcome-dismiss')
    old = download(page)
    old['version'] = 7
    for stop in old['story']:
        stop.pop('stage', None)
    source = old['frames'][0]
    source['items'] = [
        dict(id='link', type='shape', x=570, y=54, w=75, h=42, jumpId=old['story'][2]['id']),
        dict(id='site', type='shape', x=570, y=145, w=75, h=42, href='https://example.org/'),
    ]
    page.set_input_files('#import-file', dict(name='legacy.orbit.json', mimeType='application/json',
                                              buffer=json.dumps(old).encode()))
    expect(page.locator('#world [data-item-id=link]')).to_have_count(1)
    page.click('#view-map')
    frame = page.locator('#world .frame').first
    title = frame.locator('.frame-title')
    roles = frame.locator('[data-heading]').evaluate_all(
        'nodes => nodes.map(n => [n.dataset.headingRole,n.dataset.headingId])')
    assert [r[0] for r in roles] == ['kicker', 'title', 'subtitle']
    ids = dict(roles)
    assert len(set(ids.values())) == 3
    # Compare against a copy of the pre-selection markup in the same CSS container.
    before = metrics(frame)
    frame.evaluate("""f => {
      const copy = f.cloneNode(true);
      copy.id = 'legacy-frame';
      for (const n of copy.querySelectorAll('[data-heading]')) {
        delete n.dataset.headingId;
        delete n.dataset.headingRole;
      }
      f.after(copy);
    }""")
    assert before == metrics(page.locator('#legacy-frame'))
    page.locator('#legacy-frame').evaluate('f => f.remove()')
    title.click()
    expect(page.locator('#heading-text')).to_have_value(source['title'])
    assert before == metrics(frame)
    page.keyboard.press('Enter')
    inline = page.locator('#inline-heading')
    expect(inline).to_be_focused()
    inline.fill('Pending heading')
    expect(page.locator('#save-status')).to_have_text('Draft saved locally')
    inline.press('Escape')
    expect(title).to_have_text(source['title'])
    page.reload()
    expect(title).to_have_text(source['title'])
    assert before == metrics(frame)
    for role, value in [('title','New <title>'), ('subtitle','New subtitle'), ('kicker','New kicker')]:
        target = frame.locator(f'[data-heading-role="{role}"]')
        target.dblclick()
        inline.fill(value)
        inline.press('Enter')
        expect(target).to_have_text(value)
        expect(target).to_have_attribute('data-heading-id', ids[role])
        expect(page.locator('#heading-text')).to_have_value(value)
    page.click('#undo')
    expect(frame.locator('.frame-kicker')).to_have_text(source['eyebrow'])
    page.click('#redo')
    page.click('#view-slides')
    expect(frame.locator('.frame-kicker.selected')).to_have_text('New kicker')
    frame.locator('.frame-subtitle').dblclick()
    inline.fill('Draft in Slides')
    page.click('#view-map')
    expect(inline).to_be_focused()
    inline.press('Escape')
    page.keyboard.press('Delete')
    expect(frame.locator('.frame-subtitle')).to_have_count(0)
    expect(page.locator('#world .frame')).to_have_count(4)
    page.click('#elements-tab')
    page.locator('[data-element-id="' + ids['subtitle'] + '"]').click()
    expect(page.locator('#heading-text')).to_be_focused()
    page.fill('#heading-text', 'New subtitle')
    page.press('#heading-text', 'Tab')
    expect(frame.locator('.frame-subtitle')).to_have_attribute('data-heading-id', ids['subtitle'])
    title.click()
    page.click('#heading-italic')
    page.select_option('#heading-align', 'center')
    expect(title).to_have_css('font-style', 'italic')
    expect(title).to_have_css('text-align', 'center')
    page.click('#animation-tab')
    expect(page.locator('#animation-object')).to_have_value(ids['title'])
    page.click('#add-effect')
    page.click('[data-edit-path]')
    expect(page.locator('#trail-dialog .frame-title.trail-highlight')).to_be_visible()
    page.click('#trail-cancel')
    page.click('#preview-animations')
    shown = page.locator('#presentation-world .frame.is-current .frame-title')
    expect(shown).to_have_css('opacity', '0')
    page.keyboard.press('ArrowRight')
    expect(shown).to_have_css('opacity', '1')
    page.keyboard.press('ArrowLeft')
    expect(shown).to_have_css('opacity', '0')
    page.click('#exit-presentation')
    page.reload()
    doc = download(page)
    assert doc['story'][0]['effects'][0]['itemId'] == ids['title']
    assert [f['id'] for f in doc['frames']] == [f['id'] for f in old['frames']]
    assert [s['target'] for s in doc['story']] == [s['target'] for s in old['story']]
    assert doc['frames'][0]['items'][0]['jumpId'] == source['items'][0]['jumpId']
    assert doc['frames'][0]['items'][1]['href'] == source['items'][1]['href']
    page.click('#duplicate-frame')
    copy = download(page)
    duplicate = frame.locator('[data-heading-role=title]').get_attribute('data-heading-id')
    assert duplicate == ids['title']
    copied = page.locator('#world .frame').nth(1).locator('.frame-title').get_attribute('data-heading-id')
    assert copied != duplicate and copied == copy['story'][1]['effects'][0]['itemId']
    page.click('#undo')
    page.click('#file-toggle')
    with page.expect_download() as save:
        page.click('#export-html')
    path = work / 'headings.html'
    save.value.save_as(path)
    reader = browser.new_context(offline=True, reduced_motion='reduce').new_page()
    reader.on('pageerror', lambda e: errors.append(str(e)))
    reader.goto(path.as_uri())
    shown = reader.locator('.frame.is-current .frame-title')
    expect(shown).to_have_css('opacity', '0')
    reader.keyboard.press('ArrowRight')
    expect(shown).to_have_css('opacity', '1')
    expect(shown).to_have_text('New <title>')
    expect(shown).to_have_css('text-align', 'center')
    reader.locator('.frame.is-current [data-jump-id]').click()
    expect(shown).to_have_text(old['frames'][2]['title'])
    assert not errors, errors
    print('PASS Legacy heading layout, inline editing, checkpoint recovery, cues, duplicate and offline links')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url')
    parser.add_argument('--engine', choices=['chromium', 'firefox', 'webkit'], default='chromium')
    args = parser.parse_args()
    with sync_playwright() as pw, tempfile.TemporaryDirectory() as work:
        browser = getattr(pw, args.engine).launch()
        run(browser, args.url, Path(work))
        browser.close()
