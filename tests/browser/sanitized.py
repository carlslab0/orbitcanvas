"""Inspect a sanitized HTML download, including all decoded image and media bytes."""
import base64
from io import BytesIO
import json
from pathlib import Path
import re
import sys
import tempfile
import wave

from PIL import Image
from playwright.sync_api import sync_playwright, expect
from media import VIDEO
from publish import fixture, SECRET

PRIVATE = 'UNLISTED_PRODUCTION_NOTES'


def url(kind, body):
    return 'data:' + kind + ';base64,' + base64.b64encode(body).decode()


def source_image():
    image = Image.new('RGB', (300, 100), '#ff0000')
    image.paste('#00ff00', (0, 0, 110, 100))
    buf = BytesIO()
    image.save(buf, format='PNG')
    return buf.getvalue()


def source_audio():
    buf = BytesIO()
    with wave.open(buf, 'wb') as audio:
        audio.setparams((1, 2, 48000, 0, 'NONE', 'not compressed'))
        audio.writeframes(b'\x11\x77' * 48000 + b'\x10\x22' * 48000 + b'\x22\x66' * 48000)
    return buf.getvalue()


def project():
    deck = fixture()
    frame = deck['frames'][0]
    frame['items'].extend([
        dict(id='photo', type='image', x=500, y=55, w=100, h=100, cropX=0, cropY=0, zoom=100,
             src=url('image/png', source_image()), text=PRIVATE),
        dict(id='recording', type='audio', text=PRIVATE, x=10, y=200, w=200, h=80,
             src=url('audio/wav', source_audio()), clipStart=1, clipEnd=2),
        dict(id='movie', type='video', text=PRIVATE, x=250, y=200, w=200, h=80,
             src=url('video/webm', VIDEO), poster=url('image/png',source_image()), clipStart=.5, clipEnd=1.5),
        dict(id='chart', groupId='chart-private', type='shape', x=650, y=30, w=20, h=20,
             chartData=dict(head=['Q', PRIVATE], cells=[['Q1',1]]), layoutBase={'fontFamily':PRIVATE}),
    ])
    deck['frames'][1].update(title=PRIVATE, x=710, items=[
        dict(id='other', type='shape', x=0, y=0, w=700, h=440, color='#ff0000'),
        dict(id='excluded', type='audio', text='hidden', x=0, y=0, w=200, h=90, src='data:audio/wav;base64,AAAA'),
    ])
    deck['title'] = PRIVATE
    return deck


def exercise(browser, editor):
    with browser.new_context(reduced_motion='reduce') as context, tempfile.TemporaryDirectory() as folder:
        page = context.new_page()
        downloads, errors = [], []
        page.on('download', downloads.append)
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.set_default_timeout(10000)
        page.goto(editor)
        if editor.startswith('file:'):
            context.route('http://**/*', lambda route: route.abort())
            context.route('https://**/*', lambda route: route.abort())
        else:
            expect(page.locator('#offline-state')).to_contain_text('Ready offline', timeout=20000)
            context.set_offline(True)
            page.reload()

        def open_export(deck, selection='1,3'):
            page.set_input_files('#import-file', dict(name='demo.orbit.json', mimeType='application/json',
                                                      buffer=json.dumps(deck).encode()))
            expect(page.locator('#deck-name')).to_have_value(deck['title'])
            page.click('#open-export')
            page.select_option('#export-format', 'sanitized')
            page.select_option('#export-inclusion', 'custom')
            page.fill('#export-range', selection)
            expect(page.locator('#export-save')).to_be_enabled()

        def download():
            with page.expect_download(timeout=25000) as event:
                page.click('#export-save')
            assert event.value.suggested_filename == 'Orbit-audience.html'
            name = Path(folder, event.value.suggested_filename)
            event.value.save_as(name)
            content = name.read_text()
            for forbidden in [SECRET, PRIVATE, 'chartData', 'layoutBase', 'frame-1', 'stop-1',
                              url('image/png', source_image()), url('video/webm', VIDEO), url('audio/wav',source_audio())]:
                assert forbidden not in content, forbidden[:40]
            return name, json.loads(re.search('id="artwork">(.+?)</script>', content).group(1))

        # A red private frame before and after the allowed one-second green clip.
        source = page.evaluate("""async () => {
            const {createWebM} = await import(location.protocol === 'file:' ? 'orbit/export/webm' : './export/webm.js');
            const clip = await createWebM({width:96,height:64,fps:1});
            const c = document.createElement('canvas'), ctx = c.getContext('2d');
            c.width = 96; c.height = 64;
            for(let i=0;i<3;i++){
              ctx.fillStyle = i === 1 ? '#00ff00' : '#ff0000';
              ctx.fillRect(0,0,96,64);
              await clip.add(c, i*1000, 1000, true);
            }
            const file = await clip.finish(), reader = new FileReader();
            return await new Promise(resolve => {
              reader.onload = () => resolve(reader.result);
              reader.readAsDataURL(file);
            });
        }""")
        deck = project()
        deck['frames'][0]['items'][3].update(src=source,clipStart=1,clipEnd=2)
        open_export(deck)
        boxes = page.locator('#export-clips input')
        expect(boxes).to_have_count(2)
        for box in boxes.all():
            expect(box).not_to_be_checked()
            box.check()
        expect(page.locator('#export-preview .frame')).to_have_count(1)
        expect(page.locator('#export-preview video,#export-preview .item-video')).to_have_count(0)
        name, data = download()
        assert list(data) == ['pages', 'clips']
        assert [p['stop'] for p in data['pages']] == [1, 1, 2, 2]
        assert [p['media'] for p in data['pages']] == [[0, 1], [0, 1], [], []]
        for i, p in enumerate(data['pages']):
            assert set(p) == {'stop','image','media'}
            image = Image.open(BytesIO(base64.b64decode(p['image'].split(',')[1]))).convert('RGB')
            assert image.size == (1280,720)
            colors = dict((rgb,n) for n,rgb in image.getcolors(1280*720))
            assert colors.get((255,0,0),0) == 0
            assert (colors.get((0,255,0),0) > 10000) == (i < 2)
        assert data['pages'][0]['image'] != data['pages'][1]['image']
        assert len(data['clips']) == 2
        with wave.open(BytesIO(base64.b64decode(data['clips'][0].split(',')[1]))) as audio:
            assert audio.getnframes() == audio.getframerate() == 48000
            assert audio.readframes(48000) == b'\x0f\x22' * 48000
        assert data['clips'][1].startswith('data:video/webm;base64,')
        assert source not in name.read_text()
        reader = context.new_page()
        reader.on('pageerror', lambda e: errors.append(str(e)))
        reader.goto(name.as_uri())
        expect(reader.locator('output')).to_have_text('1 / 4')
        reader.wait_for_function('document.querySelector("video")?.duration === 1', timeout=4000)
        assert reader.locator('video').evaluate("""async v => {
          const c = document.createElement('canvas'), ctx = c.getContext('2d',{willReadFrequently:true});
          for(let n=0;n<20;n++){
            v.currentTime = (n+.5)/20;
            await new Promise(resolve => v.onseeked = resolve);
            ctx.drawImage(v,0,0);
            const [r,g] = ctx.getImageData(20,20,1,1).data;
            if (r > 20 || g < 230) return false;
          }
          return true;
        }""")
        reader.keyboard.press('ArrowRight')
        expect(reader.locator('output')).to_have_text('2 / 4')
        reader.keyboard.press('PageDown')
        expect(reader.locator('video,audio')).to_have_count(0)
        reader.keyboard.press('Home')
        expect(reader.locator('output')).to_have_text('1 / 4')
        reader.close()
        print('PASS Decoded PNG crops, trimmed WAV samples and WebM, private fields, selected stops, keyboard reveals')

        deck = fixture()
        deck['frames'][0]['items'].extend([
            dict(id='broken',type='image',x=500,y=55,w=100,h=100,cropX=0,cropY=0,zoom=100,src='data:image/png;base64,AAAA'),
            dict(id='bad',type='audio',x=20,y=60,w=110,h=80,src='data:audio/wav;base64,AAAA')])
        open_export(deck,'1')
        boxes.first.check()
        page.click('#export-save')
        expect(page.locator('#export-failure')).to_contain_text('image')
        expect(page.locator('#export-save')).to_be_disabled()
        page.set_input_files('#export-replace',dict(name='new.png',mimeType='image/png',buffer=source_image()))
        expect(page.locator('#export-save')).to_be_enabled()
        page.click('#export-save')
        expect(page.locator('#export-failure')).to_contain_text('audio')
        expect(page.locator('#export-save')).to_be_disabled()
        assert len(downloads) == 1
        page.click('#export-omit')
        _, data = download()
        assert not data['clips'] and len(data['pages']) == 2
        assert not errors, errors
        print('PASS Failed assets block download until local replacement or explicit omission')

        deck = project()
        deck['title'] = 'Region review'
        deck['story'][0]['target'] = dict(type='region', rect=dict(x=500, y=55, w=95, h=95))
        deck['frames'][0]['items'].append(dict(id='outside', type='shape', x=615, y=70, w=60, h=60, color='#ff0000'))
        open_export(deck,'1')
        expect(boxes).to_have_count(0)
        _, data = download()
        for p in data['pages']:
            image = Image.open(BytesIO(base64.b64decode(p['image'].split(',')[1]))).convert('RGB')
            colors = dict((rgb,n) for n,rgb in image.getcolors(1280*720))
            assert colors.get((255,0,0),0) == 0
            assert colors.get((0,255,0),0) > 10000
        page.evaluate('() => {window.VideoEncoder = undefined}')
        open_export(project(),'1')
        boxes.last.check()
        page.click('#export-save')
        expect(page.locator('#export-failure')).to_contain_text('video')
        expect(page.locator('#export-save')).to_be_disabled()
        page.click('#export-dismiss')
        assert len(downloads) == 3 and not errors, errors
        print('PASS Region excludes out-of-bounds media and artwork, missing video encoder blocks download')


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        exercise(browser, sys.argv[1])
        browser.close()
