"""Measure the moving camera and check both stops actually fit at the midpoint."""
import argparse
import json
from pathlib import Path
import tempfile

from playwright.sync_api import sync_playwright, expect
from frame_sets import fixture, download


def measure(stage, fit=False, reverse=False):
    stage.page.wait_for_function(
        "world=>world.getAnimations().some(a=>a.playState!=='finished')", arg=stage.element_handle())
    result = stage.evaluate("""async (world, fit) => {
        const a = world.getAnimations().at(-1);
        a.pause();
        await a.ready;
        const {duration,easing} = a.effect.getTiming();
        a.currentTime = duration/2;
        const area = world.parentElement.getBoundingClientRect();
        const inside = ['a','b'].every(id => {
            const box = world.querySelector('[data-frame-id="'+id+'"]').getBoundingClientRect();
            return box.left >= area.left && box.top >= area.top &&
                box.bottom <= area.bottom && box.right <= area.right;
        });
        const scale = new DOMMatrixReadOnly(getComputedStyle(world).transform).a;
        const keys = a.effect.getKeyframes();
        const zoom = k => new DOMMatrixReadOnly(k.transform).a;
        const ratio = scale / Math.sqrt(zoom(keys[0]) * zoom(keys.at(-1)));
        a.finish();
        return {duration,easing,inside,ratio,scale};
    }""",fit)
    assert result['duration'] == 3200, result
    if fit:
        assert result['inside'] and result['easing'] == 'linear', result
    else:
        assert result['easing'] == 'ease-in-out' and abs(result['ratio']-.28)<.002, result
    print('PASS', 'reverse' if reverse else 'forward', 'wide' if fit else 'manual 72%', result['scale'])
    return result['scale']


def run(browser, url, work):
    context = browser.new_context(viewport=dict(width=1130,height=735), reduced_motion='no-preference')
    if url.startswith('file:'):
        context.route('http://**/*',lambda route:route.abort())
        context.route('https://**/*',lambda route:route.abort())
    errors = []
    context.on('weberror',lambda e: errors.append(str(e.error)[:200]))
    page = context.new_page()
    page.set_default_timeout(10000)
    page.goto(url)
    deck = fixture()
    deck['story'][0].pop('effects')
    deck['frames'][1]['x'] = 3200
    deck['story'][0]['transition'] = {'travel':'cut'}
    page.set_input_files('#import-file', dict(name='moves.orbit.json',mimeType='application/json',
                                              buffer=json.dumps(deck).encode()))
    expect(page.locator('#deck-name')).to_have_value('Four frames')
    expect(page.locator('#view-slides')).to_have_attribute('aria-pressed', 'true')
    page.click('#view-map')
    rows = page.locator('#story-list .story-select')
    rows.nth(1).click()
    page.select_option('#motion-travel','wide')
    page.select_option('#motion-easing','linear')
    page.fill('#motion-duration','3200')
    page.fill('#motion-bend','900')
    page.press('#motion-bend','Tab')
    rows.nth(2).click()
    page.select_option('#motion-travel','custom')
    page.select_option('#motion-easing','smooth')
    page.fill('#motion-duration','3200')
    page.press('#motion-duration','Tab')
    page.locator('#motion-pullback').evaluate("""s=>{
      s.value = 72;
      for (const evt of ['input','change']) s.dispatchEvent(new Event(evt,{bubbles:true}));
    }""")
    expect(page.locator('#motion-amount')).to_have_text('72%')
    rows.last.click()
    page.select_option('#motion-travel','cut')
    expect(page.locator('#motion-options')).to_be_hidden()
    page.click('#undo')
    expect(page.locator('#motion-options')).to_be_visible()
    page.click('#redo')
    doc = download(page)
    assert doc['story'][1]['transition']['travel']=='wide'
    assert doc['story'][2]['transition']['pullback']==72
    assert doc['story'][3]['transition']['travel']=='cut'
    page.reload()
    expect(page.locator('#deck-name')).to_have_value('Four frames')
    expect(page.locator('#view-map')).to_have_attribute('aria-pressed', 'true')
    rows.nth(1).click()
    expect(page.locator('#motion-travel')).to_have_value('wide')
    page.click('#view-slides')
    expect(page.locator('#slide-position')).to_have_text('2 / 4')
    assert download(page) == doc
    page.click('#present')
    stage = page.locator('#presentation-world')
    expect(stage.locator('[data-frame-id=a].is-current')).to_be_visible()
    page.click('#next-frame')
    s = measure(stage,True)
    page.click('#previous-frame')
    assert abs(measure(stage,True,True) - s) < .001
    page.click('#next-frame')
    stage.evaluate("w=>w.getAnimations().forEach(a=>a.finish())")
    page.click('#next-frame')
    measure(stage)
    page.click('#next-frame')
    expect(stage.locator('[data-frame-id=d].is-current')).to_be_visible()
    assert stage.evaluate('w=>w.getAnimations().length') == 0
    page.click('#exit-presentation')
    page.click('#file-toggle')
    with page.expect_download() as downloaded:
        page.click('#export-html')
    html = work/'moves.html'
    downloaded.value.save_as(html)
    assert b'Private cue' not in html.read_bytes()
    reader = context.new_page()
    reader.set_viewport_size(dict(width=375,height=700))
    reader.goto(html.as_uri())
    audience = reader.locator('.world')
    expect(audience.locator('[data-frame-id=a].is-current')).to_have_count(1)
    reader.keyboard.press('ArrowRight')
    measure(audience,True)
    reader.keyboard.press('ArrowRight')
    measure(audience)
    reader.keyboard.press('ArrowRight')
    expect(audience.locator('[data-frame-id=d].is-current')).to_have_count(1)
    assert not audience.evaluate('w=>w.getAnimations().length')
    reader.emulate_media(reduced_motion='reduce')
    reader.keyboard.press('ArrowLeft')
    reader.keyboard.press('ArrowLeft')
    expect(audience.locator('[data-frame-id=b].is-current')).to_have_count(1)
    assert not audience.evaluate('w=>w.getAnimations().length')
    print('PASS Timing, undo, JSON, editor, reverse, phone player, instant cuts and reduced motion')
    context.close()
    assert not errors,errors[:3]


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url',nargs='?',default='http://127.0.0.1:3000/')
    parser.add_argument('--engine',choices=['chromium','firefox','webkit'],default='chromium')
    args = parser.parse_args()
    with sync_playwright() as pw, tempfile.TemporaryDirectory() as work:
        browser = getattr(pw,args.engine).launch()
        run(browser,args.url,Path(work))
        browser.close()
