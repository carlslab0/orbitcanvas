"""Decode the actual exported WebM and measure a moving object's location and opacity."""
import json
import sys
from playwright.sync_api import expect, sync_playwright


def verify(page, url):
    page.goto(url)
    expect(page.locator('#deck-name')).to_be_enabled()
    frame = dict(id='frame', title='', theme='white', x=0, y=0, w=960, h=540, items=[
        dict(type='shape', id='marker', x=110, y=230, w=80, h=80, color='#ff0000')])
    steps = [dict(id=name, type='stop', target=dict(type='frame', frameId='frame'), stage='clean',
                  transition=dict(easing='linear', duration=1000)) for name in ('start', 'shift', 'reset')]
    steps[1]['poses'] = [dict(itemId='marker', dx=600, opacity=50, scale=140, rotation=45)]
    deck = dict(version=8, title='Motion test', frames=[frame], story=steps)
    page.set_input_files('#import-file', dict(name='motion.orbit.json', mimeType='application/json',
                                              buffer=json.dumps(deck).encode()))
    expect(page.locator('#deck-name')).to_have_value('Motion test')
    page.click('#open-export')
    page.select_option('#export-format', 'webm')
    page.select_option('#export-seconds', '1')
    with page.expect_download(timeout=60000) as event:
        page.click('#export-save')
    result = event.value
    assert result.suggested_filename.endswith('.webm')
    page.set_content('<video muted preload="auto"></video><input type="file">')
    page.set_input_files('input', str(result.path()))
    measurements = page.evaluate("""async () => {
      const v = document.querySelector('video');
      v.src = URL.createObjectURL(document.querySelector('input').files[0]);
      await new Promise((ok, fail) => { v.onloadeddata = ok; v.onerror = fail; });
      const c = document.createElement('canvas');
      c.width = 640; c.height = 360;
      const ctx = c.getContext('2d', {willReadFrequently:true});
      const data = [];
      for (const t of [.5, 1.5, 2.5, 3.5, 4.5]) {
        await new Promise((ok, fail) => { v.onseeked = ok; v.onerror = fail; v.currentTime = t; });
        await new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok)));
        ctx.drawImage(v, 0, 0, c.width, c.height);
        let x = 0, count = 0, red = 0;
        const pixels = ctx.getImageData(0,0,c.width,c.height).data;
        for (let i=0; i<pixels.length; i+=4) {
          const value = pixels[i] - Math.max(pixels[i+1],pixels[i+2]);
          if (value > 70) { x += (i/4) % c.width; count++; red += value; }
        }
        data.push([Math.round(x/count), Math.round(red/count), count]);
      }
      URL.revokeObjectURL(v.src);
      return data;
    }""")
    print(measurements)
    start, middle, end, reverse, reset = measurements
    assert end[0] - start[0] > 300 and abs(reset[0] - start[0]) < 4
    for sample in [middle, reverse]:
        assert abs(sample[0] - (start[0] + end[0]) / 2) < 25
        assert end[1] + 30 < sample[1] < start[1] - 30
        assert start[2] * 1.18 < sample[2] < end[2] * .92
    print('PASS Decoded linked WebM movement, scale, opacity and reset')


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        verify(browser.new_page(), sys.argv[1])
        browser.close()
