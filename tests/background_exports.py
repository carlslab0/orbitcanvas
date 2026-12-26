"""Measure painted canvas, photo crops and gradients in actual downloaded files.

Requires Python Playwright, Pillow and PyMuPDF. Optionally select Firefox or WebKit.
"""
import argparse
from io import BytesIO
import json
from pathlib import Path
import tempfile
from zipfile import ZipFile

import fitz
from PIL import Image
from playwright.sync_api import sync_playwright, expect


def fixture(page, seed=0):
    halves = page.evaluate("""seed => {
      const c = document.createElement('canvas');
      const width = seed ? 2048 - (seed % 8) * 112 : 1200;
      c.width = width; c.height = width/4;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#d83241'; ctx.fillRect(0,0,width/2,c.height);
      ctx.fillStyle = '#1f4bd6'; ctx.fillRect(width/2,0,width/2,c.height);
      if (seed) {
        // Fresh image bytes on every cold start. Keep a clean band through
        // the middle so we can sample the two expected colors reliably.
        const h = Math.round(c.height*(.14 + (seed%6)*.04));
        const texture = ctx.getImageData(0,0,width,h);
        let state = seed;
        for (let i=0; i<texture.data.length; i+=4) {
          state = (Math.imul(state,1664525) + 1013904223) >>> 0;
          texture.data[i] = state & 255;
          texture.data[i+1] = state >>> 12 & 255;
          texture.data[i+2] = state >>> 24;
        }
        ctx.putImageData(texture,0,0);
        ctx.putImageData(texture,0,c.height-h);
      }
      return c.toDataURL(['image/png','image/jpeg','image/webp'][seed%3],.93);
    }""",seed)
    frames, story = [], []
    for i, bg in enumerate([dict(kind='photo',src=halves,x=0,y=50,shade=0),
                            dict(kind='photo',src=halves,x=100,y=50,shade=25),
                            dict(kind='gradient',color='#00482e',color2='#008484',angle=90)]):
        frames.append(dict(id=f'f{i}',title='',backdrop=bg,x=2200*i,y=0,w=960,h=540,items=[]))
        story.append(dict(type='stop',id=f's{i}',notes='PRIVATE',target=dict(type='frame',frameId=f'f{i}')))
    return dict(title='Color',version=8,frames=frames,story=story,backdrop=dict(kind='solid',color='#fec55f'))


def verify(image, number, label):
    def point(u,v):
        return image.getpixel((round(image.width*u),round(image.height*v)))[:3]

    def near(actual, expected):
        assert max(abs(value-exp) for value,exp in zip(actual,expected)) < 12,(label,number,actual,expected)

    near(point(.026,.34),(254,197,95))
    if number < 2:
        expected = [(216,50,65),(23,56,161)][number]
        near(point(.35,.5),expected)
        near(point(.65,.5),expected)
    else:
        near(point(.5,.5),(0,102,89))
        assert point(.65,.5)[2] > point(.35,.5)[2]+14, label


def extract(page, kind, work):
    page.click('#file-toggle')
    with page.expect_download(timeout=40000) as event:
        page.click('#export-'+kind)
        if kind == 'html':
            expect(page.locator('#export-originals')).to_contain_text('2 background photos')
            page.click('#export-save')
    path = work / event.value.suggested_filename
    event.value.save_as(path)
    event.value.delete()
    assert b'PRIVATE' not in path.read_bytes()
    return path


def test(browser, url, work, seed=0):
    context = browser.new_context(viewport={'width':1280,'height':720},reduced_motion='reduce')
    if url.startswith('file:'):
        context.route('http://**/*',lambda route:route.abort())
        context.route('https://**/*',lambda route:route.abort())
    page = context.new_page()
    errors = []
    context.on('weberror',lambda e: errors.append(str(e.error)[:180]))
    page.set_default_timeout(12000)
    page.goto(url)
    expect(page.locator('#deck-name')).to_be_enabled()
    raw = json.dumps(fixture(page,seed)).encode()
    print(f'Deck {seed} · {len(raw)} bytes',flush=True)
    page.set_input_files('#import-file', dict(name='color.orbit.json',mimeType='application/json',buffer=raw))
    expect(page.locator('#deck-name')).to_have_value('Color')
    page.click('#open-export')
    page.select_option('#export-format','png')
    page.select_option('#export-scale',['1','1.5','3'][seed%3])
    with page.expect_download(timeout=25000) as event:
        page.click('#export-save')
    verify(Image.open(event.value.path()),0,'PNG')
    print('PASS PNG canvas color and left photo crop')
    pdf = extract(page,'pdf',work)
    with fitz.open(pdf) as doc:
        assert len(doc)==3
        for i,page_view in enumerate(doc):
            pix = page_view.get_pixmap()
            verify(Image.frombytes('RGB',(pix.width,pix.height),pix.samples), i,'PDF')
    print('PASS PDF canvas color, both photo crops, shading and gradient')
    for kind in ['pptx','pptx-editable']:
        with ZipFile(extract(page,kind,work)) as archive:
            media = [entry for entry in archive.namelist() if entry.startswith('ppt/media/') and not entry.endswith('/')]
            assert len(media) == 3, media
            for i,path in enumerate(media):
                verify(Image.open(BytesIO(archive.read(path))),i,kind)
        print('PASS',kind,'slide backgrounds')
    html = extract(page,'html',work)
    audience = context.new_page()
    audience.goto(html.as_uri())
    for i in range(3):
        expect(audience.locator('.frame.is-current')).to_have_attribute('data-frame-id',f'f{i}')
        audience.wait_for_timeout(300)
        verify(Image.open(BytesIO(audience.screenshot())),i,'HTML')
        audience.keyboard.press('ArrowRight')
    print('PASS standalone HTML with embedded photos and canvas fill')
    assert not errors,errors[:2]
    context.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url',nargs='?',default='http://127.0.0.1:3000/')
    parser.add_argument('--engine',choices=['chromium','firefox','webkit'],default='chromium')
    parser.add_argument('--first',type=int,default=0)
    parser.add_argument('--rounds',type=int,default=1)
    args = parser.parse_args()
    with sync_playwright() as pw, tempfile.TemporaryDirectory() as work:
        browser = getattr(pw,args.engine).launch()
        for seed in range(args.first,args.first+args.rounds):
            test(browser,args.url,Path(work),seed)
        browser.close()
