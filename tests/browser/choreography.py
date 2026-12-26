"""One-click sequences, delayed animation, rewind and output parity."""
import json
from pathlib import Path
import tempfile
import sys
from playwright.sync_api import sync_playwright, expect

url = sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:3000/'


def export(page, kind, temp):
    page.click('#file-toggle')
    with page.expect_download() as save:
        page.click('#export-'+kind)
    path = Path(temp,save.value.suggested_filename)
    save.value.save_as(path)
    return path


def verify(page):
    items = page.locator('.presentation .frame.is-current .frame-item')
    expect(items).to_have_count(3)
    metadata = items.evaluate_all("""list=>list.map(i=>{
      const a=i.getAnimations()[0];
      if (!a) return null;
      const timing=a.effect.getTiming();
      return [timing.duration,timing.delay];
    })""")
    assert metadata == [[1800,0],[900,150],[600,1900]],metadata
    expect(items.nth(2)).to_have_js_property('inert',True)
    expect(items.nth(2)).to_have_css('opacity','0')


with sync_playwright() as pw, tempfile.TemporaryDirectory() as temp:
    browser = pw.chromium.launch()
    page = browser.new_page()
    page.set_default_timeout(6500)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(url)
    expect(page.locator('#offline-state')).to_contain_text('Offline editor' if url.startswith('file:') else 'Ready offline',timeout=15000)
    page.click('#add-text')
    page.fill('#item-text','One click')
    page.click('#add-arrow')
    page.click('#add-shape')
    page.keyboard.press('Control+a')
    page.click('#animation-tab')
    page.select_option('#animation-kind','fade-in')
    page.click('#add-selection-effects')
    rows=page.locator('.effect-list li')
    expect(rows).to_have_count(3)
    for i, (duration,delay,motion) in enumerate([(1800,0,'pop'),(900,150,'rise'),(600,100,'wipe')]):
        row=rows.nth(i)
        row.locator('summary').click()
        if i==2:
            row.locator('[data-timing=start]').select_option('after')
        for key,value in [('duration',duration),('delay',delay)]:
            control=row.locator('[data-timing='+key+']')
            control.fill(str(value))
            control.press('Tab')
        row.locator('[data-timing=motion]').select_option(motion)
    page.click('#preview-animations')
    expect(page.locator('#presentation-effect-progress')).to_have_text('Effects 0 / 1')
    page.click('#presenter-toggle')
    with page.expect_popup() as popup:
        page.click('#audience-open')
    audience = popup.value
    expect(audience.locator('.frame.is-current .effect-hidden')).to_have_count(3)
    page.click('#next-frame')
    expect(page.locator('#presentation-effect-progress')).to_have_text('Effects 1 / 1')
    verify(page)
    verify(audience)
    page.keyboard.press('ArrowLeft')
    for target in (page,audience):
        expect(target.locator('.presentation .effect-hidden')).to_have_count(3)
        assert not target.locator('.presentation .frame-item').evaluate_all('all=>all.some(i=>i.getAnimations().length)')
    print('PASS Group a selection, coordinate simultaneous and delayed motion, sync the audience and rewind mid-effect')
    page.emulate_media(reduced_motion='reduce')
    page.keyboard.press('ArrowRight')
    expect(page.locator('.presentation .effect-hidden')).to_have_count(0)
    assert not page.locator('.presentation .frame-item').evaluate_all('all=>all.some(i=>i.getAnimations().length || i.inert)')
    page.click('#exit-presentation')
    page.click('#stop-details-tab')
    page.click('#duplicate-stop')
    project=json.loads(export(page,'deck',temp).read_bytes())
    original,copy=project['story'][:2]
    assert len(original['effects'])==len(copy['effects'])==3
    for a,b in zip(original['effects'],copy['effects']):
        assert a.pop('id')!=b.pop('id') and a==b
    page.reload()
    expect(page.locator('#story-list .story-row')).to_have_count(5)
    print('PASS Reduced motion settles immediately and duplicate stops retain timing with distinct IDs')
    offline=browser.new_context(offline=True)
    reader=offline.new_page()
    reader.on('pageerror',lambda e: errors.append(str(e)))
    reader.goto(export(page,'html',temp).as_uri())
    expect(reader.locator('#presentation-progress')).to_have_text('1 / 5')
    reader.keyboard.press('ArrowRight')
    verify(reader)
    expect(reader.locator('.frame.is-current .frame-item').nth(2)).to_have_js_property('inert',False,timeout=4000)
    reader.keyboard.press('ArrowRight')
    expect(reader.locator('#presentation-progress')).to_have_text('2 / 5')
    expect(reader.locator('.frame.is-current .effect-hidden')).to_have_count(3)
    print('PASS Offline HTML preserves delays, visibility and exact clicks on repeated views')
    assert not errors,errors
    browser.close()
