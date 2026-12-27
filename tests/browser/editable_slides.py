"""Verify public, editable OOXML slides, PNG sizes, legacy exports and offline reimport.

Run python3 tests/browser/editable_slides.py for the portable build. Supply a running
editor URL as the first argument to also repeat the checks on its offline cache.
"""
import base64
import json
from pathlib import Path
import struct
import sys
import tempfile
import xml.etree.ElementTree as ET
import zipfile

from playwright.sync_api import expect, sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from tools.portable import build


def fixture(page):
    image = page.evaluate("""() => {
      const source = document.createElement('canvas');
      source.width = 120; source.height = 80;
      const ctx = source.getContext('2d');
      ctx.fillStyle = '#0101ff'; ctx.fillRect(0, 0, 60, 80);
      ctx.fillStyle = '#ed5b37'; ctx.fillRect(60, 0, 60, 80);
      return source.toDataURL();
    }""")

    def item(name, kind, x, y, w, h, **attrs):
        return dict(id=name, type=kind, x=x, y=y, w=w, h=h, **attrs)

    frame = dict(id='opening', title='Orbit & Co', eyebrow='A fresh start', theme='aqua',
                 x=0, y=0, w=960, h=540, items=[
                     item('words', 'text', 48, 273, 435, 76, text='Shapes <and> words\nSecond line',
                          fontFamily='Georgia', color='#442266', weight=400, fontSize=26,
                          runs=[dict(start=0, end=6, bold=True, color='#b90051'),
                                dict(start=7, end=12, italic=True, underline=True)]),
                     item('block', 'shape', 48, 398, 120, 52, color='#ee3377', opacity=72, groupId='pair'),
                     item('dot', 'circle', 200, 392, 64, 64, color='#00ff00', groupId='pair'),
                     item('route', 'arrow', 300, 395, 120, 55, color='#3322ff', direction='left', rotation=-15),
                     item('rule', 'line', 448, 416, 106, 6, color='#aabbcc'),
                     item('mark', 'drawing', 582, 390, 58, 60, variant='triangle', color='#55ddcc'),
                     item('photo', 'image', 670, 300, 155, 110, text='Warm & cool', src=image, zoom=140, cropX=20),
                     item('under', 'text', 830, 420, 105, 50, text='Under stroke', fontSize=12),
                     item('pen', 'drawing', 830, 420, 105, 50, color='#1122aa', variant='pen',
                          ink='0,10 50,70 60,75 100,20', strokeWidth=6),
                     item('clipped', 'shape', -45, 50, 80, 36, color='#ee00ee'),
                     item('partial', 'text', 900, 270, 245, 50, text='partially clipped', fontSize=22),
                     item('invisible', 'text', 200, 80, 300, 42, text='GHOST', opacity=0),
                 ])
    other = dict(id='next', theme='violet', title='Closing', x=1280, y=150, w=560, h=320, items=[])
    distant = dict(id='far', title='OFF_STAGE', x=9000, y=0, w=560, h=320, items=[])
    canvas = dict(id='loose', free=True, title='Free canvas', x=0, y=0, w=560, h=320, items=[
        item('outside', 'text', 5300, -3200, 420, 160, text='Free canvas label', fontSize=30,
             align='center', valign='middle')])
    return dict(version=8, title='Editable day', frames=[frame, other, distant, canvas], connections=[], story=[
        dict(id='first', type='stop', target=dict(type='frame', frameId='opening'), notes='PRIVATE NOTES',
             effects=[dict(id='show', itemId='words', kind='fade-in')]),
        dict(id='both', type='stop', target=dict(type='wide', frameIds=['opening', 'next'])),
        dict(id='last', type='stop', target=dict(type='frame', frameId='next')),
        dict(id='zoom', type='stop', target=dict(type='object', frameId='opening', itemId='dot')),
        dict(id='loose-stop', type='stop', target=dict(type='object', frameId='loose', itemId='outside')),
    ])


def read_slide(archive, number):
    return ET.fromstring(archive.read(f'ppt/slides/slide{number}.xml'))


def text(root):
    return ''.join(node.text or '' for node in root.findall('.//{*}t'))


def check_package(path):
    with zipfile.ZipFile(path) as archive:
        for name in archive.namelist():
            if not name.endswith(('.xml', '.rels')):
                continue
            data = archive.read(name)
            for value in (b'PRIVATE NOTES', b'OFF_STAGE', b'GHOST', b'partially clipped', b'Under stroke'):
                assert value not in data, (name, value)
            assert b'TargetMode="External"' not in data
            ET.fromstring(data)
        slides = [read_slide(archive, i) for i in (1, 2, 3)]
        first = slides[0]
        assert 'Closing' not in text(first)
        assert 'Orbit & Co' in text(slides[1]) and 'Closing' in text(slides[1])
        assert 'Orbit & Co' not in text(slides[2]) and 'Closing' in text(slides[2])
        zoom = read_slide(archive, 4)
        assert [node.get('prst') for node in zoom.findall('.//{*}prstGeom')] == ['ellipse']
        assert zoom.find('.//{*}grpSp') is None
        canvas = read_slide(archive, 5)
        assert text(canvas) == 'Free canvas label'
        assert canvas.find('.//{*}pPr').get('algn') == 'ctr'
        assert canvas.find('.//{*}bodyPr').get('anchor') == 'ctr'
        assert 'A FRESH START' in text(first) and text(first).count('Shapes <and> words') == 1
        assert first.find('.//{*}bg/{*}bgPr/{*}blipFill/{*}blip') is not None
        pics = first.findall('.//{*}pic')
        assert len(pics) == 1 and pics[0].find('.//{*}cNvPr').get('descr') == 'Warm & cool'
        shapes = first.findall('.//{*}sp')
        group = first.find('.//{*}grpSp')
        assert [node.get('prst') for node in group.findall('.//{*}prstGeom')] == ['roundRect', 'ellipse']
        ids = [node.get('id') for node in first.findall('.//{*}cNvPr')]
        assert len(set(ids)) == len(ids)
        assert all(len(p.findall('{*}pPr')) <= 1 for p in first.findall('.//{*}p'))
        title = next(shape for shape in shapes if 'Orbit & Co' in text(shape))
        assert int(title.find('.//{*}rPr').get('spc')) < 0
        assert title.find('.//{*}lnSpc/{*}spcPts') is not None
        kinds = {s.find('.//{*}prstGeom').get('prst'): s for s in shapes}
        assert {'roundRect', 'ellipse', 'leftArrow', 'triangle', 'line'} <= kinds.keys(), kinds.keys()
        assert kinds['roundRect'].find('.//{*}alpha').get('val') == '72000'
        assert int(kinds['leftArrow'].find('.//{*}xfrm').get('rot')) % 21600000 == 345 * 60000
        point = kinds['ellipse'].find('.//{*}off')
        # 570px of visible frame height plus the one-pixel frame border.
        assert abs(int(point.get('x')) / 9525 - (400 / 3 + 201 * 570 / 540)) < .1
        assert abs(int(point.get('y')) / 9525 - (75 + 393 * 570 / 540)) < .1
        rich = next(shape for shape in shapes if 'Shapes' in text(shape))
        runs = {run.find('{*}t').text: run.find('{*}rPr') for run in rich.findall('.//{*}r')}
        assert runs['Shapes'].get('b') == '1'
        assert runs['Shapes'].find('.//{*}srgbClr').get('val').lower() == 'b90051'
        assert runs['<and>'].get('u') == 'sng' and runs['<and>'].get('i') == '1'
        assert runs['<and>'].find('{*}latin').get('typeface') == 'Georgia'
        files = [key for key in archive.namelist() if key.startswith('ppt/media/') and not key.endswith('/')]
        return [base64.b64encode(archive.read(key)).decode() for key in files]


def download(page, work, kind):
    page.click('#file-toggle')
    with page.expect_download(timeout=18000) as event:
        page.click('#export-' + kind)
    path = work / event.value.suggested_filename
    event.value.save_as(path)
    return path


def run(browser, url, work):
    local = url.startswith('file:')
    context = browser.new_context(offline=local, viewport={'width': 1440, 'height': 900})
    page = context.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)[:120]))
    page.set_default_timeout(10000)
    page.goto(url)
    expect(page.locator('#offline-state')).to_contain_text('Offline editor' if local else 'Ready offline', timeout=20000)
    context.set_offline(True)
    page.set_input_files('#import-file', dict(name='editable.orbit.json', mimeType='application/json',
                                              buffer=json.dumps(fixture(page)).encode()))
    expect(page.locator('#viewport .item-arrow')).to_have_count(1)
    editable = download(page, work, 'pptx-editable')
    assert editable.name.endswith('-editable.pptx')
    images = check_package(editable)
    colors = page.evaluate("""async images => Promise.all(images.map(async value => {
      const bytes = Uint8Array.from(atob(value), c => c.charCodeAt(0));
      const img = await createImageBitmap(new Blob([bytes]));
      if (img.width !== 1280) return null;
      const canvas = document.createElement('canvas');
      canvas.width = 1280; canvas.height = 720;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      return [[380,524], [150,145]].map(([x,y])=>[...ctx.getImageData(x,y,1,1).data]);
    }))""", images)
    # The green native ellipse must not leave a second copy in the background;
    # the clipped magenta rectangle must stay exactly where it was painted.
    assert any(px and px[0][0] > 80 and px[1][0] > 195 and px[1][1] < 40 and px[1][2] > 195 for px in colors), colors
    print('PASS Valid editable slide package, text runs, pictures, shapes, camera geometry and background layering')

    module = 'orbit/' if local else './'
    suffix = '' if local else '.js'
    awaitable = """async ([prefix, suffix]) => {
      const load = name => import(prefix + name + suffix);
      const {slidePng, exportSlides} = await load('export/exports');
      const {staticSlides} = await load('present/playback');
      const {audienceSnapshot} = await load('app');
      const snapshot = audienceSnapshot();
      const [slide] = staticSlides(snapshot);
      const png = [];
      for (const scale of [1, 1.5, 3]) {
        const bitmap = await createImageBitmap(await slidePng(slide, scale));
        const canvas = document.createElement('canvas');
        canvas.width = 1; canvas.height = 1;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(bitmap, 380*scale,524*scale,1,1, 0,0,1,1);
        png.push([bitmap.width,bitmap.height,...ctx.getImageData(0,0,1,1).data]);
        bitmap.close();
      }
      const steps = staticSlides(snapshot, [{index:0,cursor:0},{index:0,cursor:1}]);
      await exportSlides('pptx-editable', steps, 'Cues');
      return png;
    }"""
    with page.expect_download(timeout=18000) as event:
        sizes = page.evaluate(awaitable, [module, suffix])
    assert sizes == [[w, h, 0, 255, 0, 255] for w, h in [(1280, 720), (1920, 1080), (3840, 2160)]], sizes
    with zipfile.ZipFile(event.value.path()) as cues:
        assert 'Shapes' not in text(read_slide(cues, 1)) and 'Shapes' in text(read_slide(cues, 2))
    with page.expect_download() as event:
        page.evaluate("""async ([p,s]) => {
          const {exportSlides} = await import(p+'export/exports'+s);
          const {staticSlides} = await import(p+'present/playback'+s);
          const {audienceSnapshot} = await import(p+'app'+s);
          await exportSlides('png', staticSlides(audienceSnapshot()), 'Slide', {scale:1.5});
        }""", [module, suffix])
    assert struct.unpack('>II', event.value.path().read_bytes()[16:24]) == (1920, 1080)
    print('PASS Hidden cue exclusion, native-size HD, Full HD and 4K screenshots')

    with zipfile.ZipFile(download(page, work, 'pptx')) as traditional:
        static = read_slide(traditional, 1)
        assert not static.findall('.//{*}sp') and len(static.findall('.//{*}pic')) == 1
    assert download(page, work, 'pdf').read_bytes().startswith(b'%PDF')
    print('PASS Original static PPTX and PDF remain available')
    page.click('#file-toggle')
    page.click('#new-deck')
    page.click('#start-canvas')
    expect(page.locator('#viewport .frame')).to_have_count(0)
    page.set_input_files('#ppt-file', str(editable))
    page.fill('#ppt-range', '1')
    page.click('#ppt-add')
    expect(page.locator('#viewport .item-arrow')).to_have_count(1)
    expect(page.locator('#viewport .item-image')).to_have_count(2)
    page.locator('#viewport .item-circle').click()
    expect(page.locator('#viewport .frame-item.selected')).to_have_count(2)
    label = page.locator('#viewport .item-text').filter(has_text='Shapes')
    expect(label).to_have_count(1)
    label.click()
    page.fill('#item-text', 'Still editable')
    page.press('#item-text', 'Tab')
    expect(page.locator('#viewport .item-text').filter(has_text='Still editable')).to_have_count(1)
    assert not errors, errors
    context.close()
    print('PASS Import editable PowerPoint offline and change a native text box')


if __name__ == '__main__':
    with sync_playwright() as pw, tempfile.TemporaryDirectory() as working:
        root = Path(working)
        editor = root / 'Orbit.html'
        editor.write_text(build(), encoding='utf-8')
        browser = pw.chromium.launch()
        for target in [editor.as_uri(), *sys.argv[1:]]:
            run(browser, target, root)
        browser.close()
