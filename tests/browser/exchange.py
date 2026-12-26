"""Generate and round-trip 20 different local PPTX packages. See EXCHANGE.md."""
import argparse
import base64
import io
import json
from pathlib import Path
import shutil
import subprocess
import tempfile
import wave
from xml.etree import ElementTree as ET
from zipfile import ZipFile

from playwright.sync_api import expect, sync_playwright


# Define the denominator before any conversion. One title per deck plus each
# listed text, native shape, image and group. Unsupported items are audited too.
CASES = {
    'briefing': ['text'] * 12,
    'typefaces': ['text'] * 6,
    'multilingual': ['text'] * 4,
    'mixed-emphasis': ['text'] * 3,
    'font-substitution': ['text'] * 2,
    'boxes': ['rect', 'roundRect', 'ellipse'],
    'directions': ['upArrow', 'downArrow', 'leftArrow', 'rightArrow'],
    'figures': ['triangle', 'diamond', 'star5', 'heart', 'hexagon', 'chevron'],
    'lines': ['line'] * 4,
    'rotation': ['triangle', 'ellipse', 'rightArrow'],
    'pictures': ['png', 'jpeg'],
    'photo-caption': ['png', 'text', 'jpeg', 'text'],
    'group-shapes': ['ellipse', 'triangle', 'group'],
    'group-caption': ['png', 'text', 'group'],
    'weekly-chart': ['chart', 'text'],
    'quarterly-table': ['table', 'ellipse'],
    'embedded-audio': ['audio', 'text'],
    'text-and-art': ['text', 'rect', 'text', 'diamond', 'text', 'star5'],
    'composite': ['png', 'text', 'line', 'triangle', 'chart', 'jpeg'],
    'catalog': ['text', 'ellipse', 'diamond', 'png', 'jpeg', 'rightArrow', 'text', 'rect'],
}
UNSUPPORTED = {'chart', 'table', 'audio'}
FONTS = ['Georgia', 'Arial', 'Verdana', 'Trebuchet MS', 'Times New Roman', 'Courier New']
GEOMETRY = {'rect': 'shape', 'roundRect': 'shape', 'ellipse': 'circle', 'line': 'line',
            'png': 'image', 'jpeg': 'image', 'text': 'text'}


def title(name):
    return name.replace('-', ' ').title()


def text(name, i):
    if name == 'multilingual':
        return ['Grüße', '日本語', 'Καλημέρα', 'مرحبا'][i]
    if name == 'briefing':
        return f'{i+1:02d}   What changed and why?'
    return 'Label ' + str(i+1)


def source(page, name, kinds, root):
    with io.BytesIO() as sound:
        with wave.open(sound, 'wb') as out:
            out.setparams((1, 2, 8000, 0, 'NONE', ''))
            out.writeframes(bytes(1600))
        audio = 'data:audio/wav;base64,' + base64.b64encode(sound.getvalue()).decode()
    spec = dict(title=title(name), name=name, kinds=kinds, texts=[text(name, i) for i in range(len(kinds))],
                fonts=FONTS, audio=audio)
    data = page.evaluate("""async ({name, title, kinds, texts, fonts, audio}) => {
      const ppt = new PptxGenJS();
      ppt.layout = 'LAYOUT_WIDE';
      const slide = ppt.addSlide();
      slide.addText(title, { x: .6, y: .45, w: 11, h: .8, fontFace: 'Arial', fontSize: 24,
        color: '302460', bold: true, margin: 0, objectName: 'Heading' });
      const canvas = document.createElement('canvas');
      canvas.width = 180; canvas.height = 100;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#2266aa'; ctx.fillRect(0,0,180,100);
      ctx.fillStyle = '#ff9999'; ctx.fillRect(0,44,180,56);
      for (let i=0; i<kinds.length; i++) {
        const kind = kinds[i];
        const obj = {x:.65 + (i % 3)*4.1, y:1.55 + Math.floor(i/3)*1.32,
          w:2.1,h:1,objectName:kind+'-'+i};
        if (kind === 'text') {
          const value = name === 'mixed-emphasis' ? [
            {text:'Label ', options:{bold:true}}, {text:String(i+1),options:{italic:true}}] : texts[i];
          slide.addText(value, {...obj,w:3.88,h:.7,fontSize:13,
            fontFace:name === 'font-substitution' ? 'Unlisted Sample' : fonts[i%6],
            margin:0,color:'254867'});
        } else if (['png','jpeg'].includes(kind)) {
          slide.addImage({...obj,data:canvas.toDataURL('image/'+kind),altText:kind+'-'+i});
        } else if (kind === 'chart') {
          slide.addChart('bar',[{name:'Hours',labels:['Tue','Fri'],values:[3,7]}],obj);
        } else if (kind === 'table') {
          slide.addTable([['Q1','Q2'],['1','2']],{...obj,fontSize:12});
        } else if (kind === 'audio') {
          slide.addMedia({...obj, type:'audio',extn:'wav',data:audio,cover:canvas.toDataURL()});
        } else if (kind !== 'group') {
          const color = (0x18449a + i*0x140507).toString(16);
          slide.addShape(kind, {...obj, rotate:name==='rotation'? 15+i*10 : 0,
            h:kind==='line'?0:1, line:kind==='line'?{width:3,color}:{type:'none'},fill:{color}});
        }
      }
      const zip = await JSZip.loadAsync(await ppt.write({outputType:'arraybuffer'}));
      if (kinds.includes('group')) {
        const path='ppt/slides/slide1.xml';
        const xml = new DOMParser().parseFromString(await zip.file(path).async('string'),'application/xml');
        const tree=xml.getElementsByTagNameNS('*','spTree')[0];
        const members=[...tree.children].slice(-2);
        const group = xml.createElementNS(tree.namespaceURI,'p:grpSp');
        tree.append(group);
        group.innerHTML='<p:nvGrpSpPr><p:cNvPr id="40" name="Pair"/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>'+
          '<p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="12192000" cy="6858000"/>'+
          '<a:chOff x="0" y="0"/><a:chExt cx="12192000" cy="6858000"/></a:xfrm></p:grpSpPr>';
        group.append(...members);
        zip.file(path,new XMLSerializer().serializeToString(xml));
      }
      return zip.generateAsync({type:'base64'});
    }""", spec)
    path = root / (name + '.pptx')
    path.write_bytes(base64.b64decode(data))
    return path


def load(page, path, review=False):
    page.set_input_files('#welcome-file', path)
    expect(page.locator('#ppt-add')).to_be_enabled()
    if review:
        page.click('#ppt-review-button')
        expect(page.locator('#ppt-review')).to_be_visible()
    page.click('#ppt-add')
    expect(page.locator('#ppt-import')).not_to_be_visible()
    expect(page.locator('#deck-name')).to_have_value(path.stem)


def report(page):
    page.click('#file-toggle')
    page.click('#ppt-report')
    rows = page.locator('#ppt-results li').evaluate_all("""rows=>rows.map(row=>({
      name:row.querySelector('bdi').textContent, status:row.querySelector('strong').textContent,
      detail:row.querySelector('small')?.textContent || ''}))""")
    page.keyboard.press('Escape')
    return rows


def download(page, kind, path):
    page.click('#file-toggle')
    with page.expect_download() as downloaded:
        page.click('#export-' + kind)
    downloaded.value.save_as(path)
    return path


def check(page, name, kinds, root):
    original = source(page, name, kinds, root)
    load(page, original, review=True)
    imported = report(page)
    if name == 'pictures':
        images = page.locator('#viewport .item-image img')
        expect(images).to_have_count(2)
        for img in images.all():
            expect(img).to_have_css('object-fit', 'fill')
    if name == 'font-substitution':
        assert sum('Unlisted Sample → Orbit default' in row['detail'] for row in imported) == 2, imported
    result = download(page, 'pptx-editable', root / ('returned-' + name + '.pptx'))
    exported = report(page)
    with ZipFile(result) as z:
        assert not z.testzip()
        xml = ET.fromstring(z.read('ppt/slides/slide1.xml'))
        native = xml.findall('.//{*}sp')
        images = xml.findall('.//{*}pic')
        texts = [''.join(t.text or '' for t in shape.findall('.//{*}t')) for shape in native]
        shapes = [g.get('prst') for shape in native if not shape.findall('.//{*}t')
                  for g in shape.findall('.//{*}prstGeom')]
        groups = xml.findall('.//{*}grpSp')
    load(page, result)
    heading = page.locator('#viewport .item-text').filter(has_text=title(name))
    heading.click()
    page.fill('#item-text', 'Changed ' + name)
    page.press('#item-text', 'Tab')
    document = json.loads(download(page, 'deck', root / 'edited.json').read_text())
    frame = document['frames'][0]
    objects = [o for o in frame['items'] if not o.get('locked')]
    assert 'Unlisted Sample' not in json.dumps(document)
    if name == 'pictures':
        # The source pixels are 1.8:1, stretched to 2.1:1 on the slide.
        # Check both edges of the actual exported PNG after reimport. A
        # padded image still counts as a picture but visibly changes layout.
        for item in [o for o in objects if o['type'] == 'image']:
            assert item.get('stretch') is True
            edges = page.evaluate('''async src => {
                const img = new Image();
                img.src = src;
                await img.decode();
                const ctx = document.createElement('canvas').getContext('2d');
                ctx.drawImage(img, 0, 0, 200, 100);
                return [3,196].map(x => ctx.getImageData(x, 15, 1, 1).data[3]);
            }''', item['src'])
            assert edges == [255, 255], edges
    if name == 'mixed-emphasis':
        assert all(any(run.get('bold') for run in o['runs']) and any(run.get('italic') for run in o['runs'])
                   for o in objects if o['text'].startswith('Label '))
    if name == 'typefaces':
        assert [o.get('fontFamily') for o in objects if o['text'].startswith('Label ')] == FONTS
    supported = passed = silent = 0
    for i, kind in enumerate(['text', *kinds], start=-1):
        key = 'Heading' if i < 0 else f'{kind}-{i}'
        rows = [r for r in imported if r['name'].endswith(' · ' + key)]
        if kind in UNSUPPORTED:
            warning = dict(chart='Chart', table='Table', audio='Media')[kind]
            seen = [r for r in rows if warning in r['name'] and r['status'] in ['Omitted', 'Fixed image']]
            if not seen:
                print('UNREPORTED', name, kind, imported)
                silent += 1
            continue
        supported += 1
        if kind == 'text':
            before = title(name) if i < 0 else text(name, i)
            after = 'Changed ' + name if i < 0 else before
            ok = before in texts and any(o['type']=='text' and o['text']==after for o in objects)
        elif kind == 'group':
            ids = [o.get('groupId') for o in objects if o.get('groupId')]
            ok = len(groups)==1 and len(ids)==2 and len(set(ids))==1
            rows = [r for r in imported if 'Group' in r['name']]
        elif kind in ['png','jpeg']:
            ok = any(node.get('descr')==key for pic in images for node in pic.findall('.//{*}cNvPr')) and any(
                o['type']=='image' and o['text']==key and o.get('src','').startswith('data:image/') for o in objects)
        else:
            geom = 'roundRect' if kind=='rect' else kind
            typ = GEOMETRY.get(kind, 'arrow' if kind.endswith('Arrow') else 'drawing')
            expected = '#' + format(0x18449a + i*0x140507,'06x')
            ok = geom in shapes and any(o['type']==typ and o['color']==expected and
                (typ!='arrow' or o['direction']+'Arrow'==kind) and
                (typ!='drawing' or o['variant']==('star' if kind=='star5' else kind)) and
                (name!='rotation' or o['rotation']==15+i*10) for o in objects)
        if ok:
            passed += 1
        else:
            print('LOSS', name, key, texts, shapes, [o['type'] for o in objects], exported)
            if not any(r['status'] in ['Omitted','Fixed image'] for r in rows):
                silent += 1
        assert rows, (name,key,imported)
    print(f'{name}: {passed}/{supported} editable, {silent} unreported losses', flush=True)
    return passed, supported, silent


def compare(root, names, binary):
    import pymupdf as fitz
    import numpy as np
    # Isolate the headless process from the user's office profile.
    files = sorted(root.glob('*.pptx'))
    subprocess.run([binary, '-env:UserInstallation='+(root/'profile').as_uri(), '--headless',
                    '--convert-to', 'pdf', '--outdir', root, *files], capture_output=True, check=True, timeout=160)

    def pixels(path):
        with fitz.open(path) as doc:
            pix = doc[0].get_pixmap(matrix=fitz.Matrix(.5,.5),annots=False)
            return np.frombuffer(pix.samples, dtype=np.uint8).reshape((pix.height,pix.width,3)).astype(float)
    values = {}
    for name in names:
        before = pixels(root / (name+'.pdf'))
        after = pixels(root / ('returned-'+name+'.pdf'))
        values[name] = round(float(np.abs(before-after).mean())/2.55,2)
    print('LibreOffice mean absolute RGB channel difference as % of full scale', values, flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url')
    parser.add_argument('--office', help='Path to a local soffice executable for optional PDF comparison.')
    parser.add_argument('--keep',type=Path,help='Save the generated decks and render comparisons here.')
    args = parser.parse_args()
    with tempfile.TemporaryDirectory() as work, sync_playwright() as pw:
        root = Path(work).resolve()
        browser = pw.chromium.launch()
        context = browser.new_context(viewport=dict(width=1440,height=900), reduced_motion='reduce')
        page = context.new_page()
        page.set_default_timeout(10000)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)[:250]))
        page.goto(args.url)
        expect(page.locator('#offline-state')).to_contain_text('Ready offline',timeout=20000)
        context.set_offline(True)
        page.evaluate("""async () => {
          const {loadVendor}=await import('./export/exports.js');
          for (const f of ['jszip','pptxgen']) await loadVendor(f+'.min.js');
        }""")
        results = [check(page, name, kinds, root) for name, kinds in CASES.items()]
        passed,total,silent = map(sum,zip(*results))
        print(f'{len(CASES)} packages · {passed}/{total} ({passed*100/total:.1f}%) · {silent} silent omissions')
        assert not errors, errors
        browser.close()
        if args.office:
            compare(root, CASES, args.office)
        if args.keep:
            args.keep.mkdir(parents=True,exist_ok=True)
            for path in root.glob('*.*'):
                if path.suffix in ['.pptx','.pdf']:
                    shutil.copy(path,args.keep)
        assert len(CASES)==20 and passed/total>=.95 and silent==0


if __name__ == '__main__':
    main()
