"""Measure interactive editing and playback of a deterministic native Orbit project."""
import argparse
import base64
import hashlib
import json
import math
from pathlib import Path
import platform
import struct
import zlib

from playwright.sync_api import sync_playwright, expect


def image(seed):
    """Produce 30 distinct, local 256x144 synthetic PNG illustrations."""
    def chunk(tag, payload):
        return struct.pack('>I', len(payload)) + tag + payload + struct.pack('>I', zlib.crc32(tag + payload))
    width, height = 256, 144
    rows = bytearray()
    for y in range(height):
        rows.append(0)
        for x in range(width):
            hue = (x // 4 + seed * 5 + y // 6) % 128
            rows.extend((hue, 210 - hue, 180 + hue // 2))
    png = (b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', width, height, 8, 2, 0, 0, 0))
           + chunk(b'IDAT', zlib.compress(bytes(rows))) + chunk(b'IEND', b''))
    return 'data:image/png;base64,' + base64.b64encode(png).decode('ascii')


def fixture():
    frames, steps = [], []
    for i in range(100):
        items = []
        for j in range(10):
            obj = dict(id=f'box-{i}-{j}', type=['shape', 'text', 'circle'][j % 3],
                       x=36 + j % 5 * 142, y=140 + j // 5 * 100, w=108, h=62, color='#463ec8')
            if j == 9 and i < 30:
                obj.update(type='image', src=image(i))
            elif obj['type'] == 'text':
                obj.update(text=f'Delta {i+j}', fontSize=18)
            items.append(obj)
        frames.append(dict(id=f'f-{i}', title=f'Quarter {i + 1}', w=760, h=420, theme='white',
                           x=i % 10 * 900, y=i // 10 * 520, items=items))
        cue = dict(id=f'cue-{i}', kind='fade-in', duration=180, itemId=f'box-{i}-8')
        steps.append(dict(type='stop', id=f's-{i}', stage='clean', transition=dict(duration=360),
                          target=dict(type='frame', frameId=f'f-{i}'), effects=[cue] if i < 20 else []))
    return dict(title='Scale fixture', version=8, frames=frames, story=steps)


# Optional local-only profile. Wrapping declarations preserves synchronous calls and return values.
PROFILE = """
window.costs = {};
function timed(name, fn) {
  return (...args) => {
    const start = performance.now();
    try { return fn(...args); }
    finally { (window.costs[name] ??= []).push(performance.now()-start); }
  };
}
""" + '\n'.join(f"{name} = timed('{name}', {name});" for name in
               ['renderWorld', 'renderStory', 'renderInspector', 'renderMinimap', 'render',
                'persist', 'mutate', 'movePresentation', 'syncPresentationEffects'])


def percentile(ordered, q):
    return ordered[math.ceil(q*len(ordered)/100)-1]


def stats(samples):
    ordered = sorted(samples)
    return dict(n=len(samples), **{f'p{q}': round(percentile(ordered, q), 2)
                                    for q in (50, 95, 99, 100)})


def run(browser, options, payload):
    ctx = browser.new_context(viewport=dict(width=1280, height=720), reduced_motion='no-preference',
                              service_workers='block')
    page = ctx.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    if options.profile:
        def instrument(route):
            response = route.fetch()
            route.fulfill(response=response, body=response.text() + '\n' + PROFILE)
        page.route('**/app.js', instrument)
    page.goto(options.url)
    expect(page.locator('#deck-name')).to_be_enabled()
    page.set_input_files('#import-file', dict(name='scale.orbit.json', mimeType='application/json', buffer=payload))
    expect(page.locator('#deck-name')).to_have_value('Scale fixture')
    # Measure editing with all 100 frames on the canvas, as in the baseline.
    page.click('#view-map')
    expect(page.locator('#world .frame')).to_have_count(100)
    expect(page.locator('#world .frame:visible')).to_have_count(100)
    expect(page.locator('#world .frame-item')).to_have_count(1000)
    expect(page.locator('#world .item-image img')).to_have_count(30)
    page.evaluate("()=>Promise.all([...document.querySelectorAll('#world .item-image img')].map(i=>i.decode()))")
    page.click('#story-list [data-id=s-0] .story-select')
    page.click('#world .frame-item[data-item-id=box-0-0]')
    expect(page.locator('#world .frame-item.selected')).to_have_count(1)
    page.evaluate("""() => {
      window.costs = {};
      window.latencies = [];
      window.addEventListener('keydown', function measure(event) {
        if (document.querySelector('#presentation')?.open || !/^Arrow(Left|Right)$/.test(event.key)) return;
        const start = performance.now();
        requestAnimationFrame(() => requestAnimationFrame(() => {
          const left = parseFloat(document.querySelector('#world .frame-item.selected')?.style.left);
          latencies.push({ms:performance.now()-start,left});
        }));
      }, true);
    }""")
    for i in range(options.edits):
        page.keyboard.press('ArrowRight' if i % 2 == 0 else 'ArrowLeft')
        page.wait_for_function('n=>latencies.length===n', arg=i+1, timeout=3000)
    edits = page.evaluate('latencies')
    assert all(entry['left'] == 37-i%2 for i, entry in enumerate(edits)), edits
    edit_times = [entry['ms'] for entry in edits]
    result = dict(platform=platform.platform(), browser=browser.browser_type.name, version=browser.version,
                  build=page.locator('.build-version').first.text_content(),
                  fixture_sha256=hashlib.sha256(payload).hexdigest(), bytes=len(payload),
                  edit_ms=stats(edit_times), edits_ok=percentile(sorted(edit_times), 95) < 100)
    print(result, flush=True)
    if options.profile:
        result['edit_profile_ms'] = {k:stats(v) for k,v in page.evaluate('costs').items()}
        assert 'mutate' in result['edit_profile_ms']
        print(result['edit_profile_ms'], flush=True)
    page.click('#undo')
    expect(page.locator('#world .frame-item[data-item-id=box-0-0]')).to_have_css('left', f'{37-options.edits%2}px')
    page.click('#redo')
    expect(page.locator('#world .frame-item[data-item-id=box-0-0]')).to_have_css('left', f'{36+options.edits%2}px')
    page.click('#present')
    expect(page.locator('#presentation-progress')).to_have_text('1 / 100')
    page.wait_for_timeout(600)
    # Include dispatch and the landing frame. Avoid charging idle time between actions.
    frames = page.evaluate("""async () => {
      const world = document.querySelector('#presentation .world');
      const frame = () => new Promise(resolve=>requestAnimationFrame(resolve));
      const samples = {reveal:[], travel:[]};
      window.costs = {};
      for (let i=0; i<20; i++) {
        for (const kind of ['reveal','travel']) {
          const obj=world.querySelector('[data-item-id="box-'+i+'-8"]');
          if (obj.classList.contains('effect-hidden') !== (kind==='reveal')) throw Error('Cue '+i);
          let previous=await frame();
          document.body.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true,cancelable:true}));
          const animation = kind==='reveal' ? obj.orbitEffect : world.orbitFlight;
          if (!animation || animation.playState!=='running') throw Error('Missing '+kind+' '+i);
          do {
            const now=await frame();
            samples[kind].push(now-previous);
            previous=now;
            if (samples[kind].length>8000) throw Error('Animation timeout');
          } while (animation.playState==='running');
          if (animation.playState!=='finished') throw Error('Interrupted '+kind);
        }
      }
      return samples;
    }""")
    expect(page.locator('#presentation-progress')).to_have_text('21 / 100')
    if options.check_flight:
        # Flight from left to right across the canvas, then immediately back.
        # All ten frames on the second row must survive the long transition.
        page.evaluate("""() => {
          const world = document.querySelector('#presentation-world');
          const press = key => document.body.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true}));
          press('ArrowLeft');
          const outbound = world.orbitFlight;
          if (!outbound || world.querySelectorAll('.outside-flight').length < 70) throw Error('No culling');
          for (let i=10; i<=20; i++) {
            if (world.querySelector('[data-frame-id=f-'+i+']').classList.contains('outside-flight'))
              throw Error('Culled frame in sweep '+i);
          }
          outbound.currentTime = 180;
          press('ArrowRight');
          if (world.orbitFlight === outbound) throw Error('No reverse flight');
          world.orbitFlight.finish();
        }""")
        expect(page.locator('#presentation-world .outside-flight')).to_have_count(0)
        expect(page.locator('#presentation-world .is-current')).to_have_attribute('data-frame-id', 'f-20')
    all_frames = frames['reveal'] + frames['travel']
    for kind, samples in {**frames, 'all':all_frames}.items():
        result[kind + '_ms'] = dict(**stats(samples), under33_pct=round(100*sum(x<33 for x in samples)/len(samples), 2))
    result['animation_ok'] = sum(x<33 for x in all_frames) >= 0.95 * len(all_frames)
    if options.profile:
        result['animation_profile_ms'] = {k:stats(v) for k,v in page.evaluate('costs').items()}
    assert not errors, errors[:2]
    ctx.close()
    return dict(summary=result, edit_ms=edit_times, reveal_ms=frames['reveal'], travel_ms=frames['travel'])


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url')
    parser.add_argument('--browser', '--engine', choices=['chromium','firefox','webkit'], default='chromium')
    parser.add_argument('--edits', type=int, default=60)
    parser.add_argument('--profile', action='store_true', help='Instrument served app.js, for diagnosis only')
    parser.add_argument('--check-flight', action='store_true', help='Verify offscreen culling and interruption after timing')
    parser.add_argument('--enforce', action='store_true', help='Fail if either proposed performance budget is missed')
    parser.add_argument('--output', type=Path, help='Write JSON including raw samples')
    parser.add_argument('--fixture', type=Path, help='Save the generated Orbit file')
    options = parser.parse_args()
    if options.edits < 1:
        parser.error('Choose at least one edit.')
    payload = json.dumps(fixture()).encode()
    if options.fixture:
        options.fixture.write_bytes(payload)
    with sync_playwright() as pw:
        browser = getattr(pw, options.browser).launch()
        data = run(browser, options, payload)
        browser.close()
    print(json.dumps(data['summary'], indent=2))
    if options.output:
        options.output.write_text(json.dumps(data, indent=2)+'\n')
    if options.enforce:
        assert data['summary']['edits_ok'] and data['summary']['animation_ok'], 'Performance budget exceeded'
