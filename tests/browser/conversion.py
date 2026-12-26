"""Review, cancel and apply local per-slide fidelity choices, offline."""
from base64 import b64decode
from io import BytesIO
import json
from pathlib import Path
import sys
import tempfile
from time import monotonic
from xml.etree import ElementTree as ET
from zipfile import ZipFile, ZIP_DEFLATED

from playwright.sync_api import sync_playwright, expect
from exchange import report, download
from publish import fixture, download as publish


def sample(path, count=2, copies=1):
    with ZipFile(path, 'w', compression=ZIP_DEFLATED) as z:
        ids = ''.join(f'<p:sldId r:id="r{i}"/>' for i in range(1, count+1))
        rels = ''.join(f'<Relationship Id="r{i}" Target="slides/slide{i}.xml"/>' for i in range(1, count+1))
        z.writestr('ppt/presentation.xml', f'''<p:presentation xmlns:p="p" xmlns:r="r">
          <p:sldIdLst>{ids}</p:sldIdLst>
          <p:sldSz cx="12192000" cy="6858000"/></p:presentation>''')
        z.writestr('ppt/_rels/presentation.xml.rels', f'<Relationships>{rels}</Relationships>')
        for i in range(1, count+1):
            shape = f'''<p:sp><p:nvSpPr><p:cNvPr name="Heading &lt;{i}&gt;"/></p:nvSpPr>
              <p:spPr><a:xfrm><a:off x="600000" y="720000"/><a:ext cx="5080000" cy="1270000"/></a:xfrm></p:spPr>
              <p:txBody><a:p><a:r><a:rPr sz="2700"><a:latin typeface="Missing Family"/></a:rPr>
              <a:t>Idea {i}</a:t></a:r></a:p></p:txBody></p:sp>'''
            z.writestr(f'ppt/slides/slide{i}.xml', f'''<p:sld xmlns:p="p" xmlns:a="a">
              <p:cSld><p:spTree>{shape * copies}
              <p:graphicFrame><a:graphic><a:graphicData><a:chart/></a:graphicData></a:graphic></p:graphicFrame>
              </p:spTree></p:cSld></p:sld>''')


def exercise(page, folder):
    large = folder / 'large.pptx'
    sample(large, count=25, copies=499)
    page.set_input_files('#ppt-file',large)
    expect(page.locator('#ppt-import')).to_be_visible()
    expect(page.locator('#ppt-add')).to_be_enabled()
    page.fill('#ppt-range', '1-25')
    page.click('#ppt-review-button')
    expect(page.locator('#ppt-import [role=status]')).to_contain_text('up to 24')
    page.fill('#ppt-range', '1-24')
    start = monotonic()
    page.click('#ppt-review-button')
    expect(page.locator('#ppt-review details')).to_have_count(24)
    expect(page.locator('#ppt-review > strong')).to_contain_text('11976 font substitutions')
    print(f'PASS Reviewed 24 slides × 499 text objects + chart in {monotonic()-start:.2f}s')
    page.click('#ppt-cancel')
    page.set_input_files('#ppt-file',large)
    expect(page.locator('#ppt-import')).to_be_visible()
    expect(page.locator('#ppt-add')).to_be_enabled()
    page.evaluate("""() => {
      document.querySelector('#ppt-add').click();
      document.querySelector('#ppt-cancel').click();
    }""")
    expect(page.locator('#viewport .frame')).to_have_count(4)
    path = folder / 'outline.pptx'
    sample(path)
    page.set_viewport_size(dict(width=390,height=760))
    page.set_input_files('#welcome-file',path)
    page.click('#ppt-review-button')
    summary = page.locator('#ppt-review details').first
    summary.locator('summary').click()
    expect(summary).to_contain_text('Heading <1>')
    expect(summary).to_contain_text('Missing Family → Orbit default')
    expect(summary).to_contain_text('Chart')
    assert page.locator('#ppt-import').evaluate('el=>el.scrollWidth<=el.clientWidth+1')
    chooser = summary.locator('input')
    chooser.set_input_files(dict(name='fake.png',buffer=b'<svg/>',mimeType='image/png'))
    expect(page.locator('#ppt-import [role=status]')).to_contain_text('PNG or JPEG')
    png = page.evaluate("""() => {
      const c = document.createElement('canvas');
      c.width=160; c.height=90;
      const ctx=c.getContext('2d'); ctx.fillStyle='#ff2266'; ctx.fillRect(0,0,160,90);
      return c.toDataURL().split(',')[1];
    }""")
    file = dict(name='slide.png',buffer=b64decode(png),mimeType='image/png')
    chooser.set_input_files(file)
    expect(summary.locator('img')).to_be_visible()
    summary.locator('button').click()
    expect(summary).to_contain_text('Missing Family → Orbit default')
    chooser.set_input_files(file)
    expect(summary.locator('img')).to_be_visible()
    page.click('#ppt-add')
    expect(page.locator('#deck-name')).to_have_value('outline')
    expect(page.locator('#viewport .item-image')).to_have_count(1)
    expect(page.locator('#viewport .item-text')).to_have_text('Idea 2')
    page.set_viewport_size(dict(width=1440,height=900))
    data = json.loads(download(page,'deck',folder/'imported.json').read_text())
    assert len(data['frames'])==2 and 'Missing Family' not in json.dumps(data)
    assert 'Heading <1>' not in json.dumps(data)
    print('PASS Cancel without partial insertion, replacement validation, revert, mobile preview and report privacy')
    page.set_input_files('#import-file',dict(name='test.json',mimeType='application/json',buffer=json.dumps(fixture()).encode()))
    expect(page.locator('#deck-name')).to_have_value('Export options')
    expect(page.locator('#ppt-report')).to_be_hidden()
    page.click('#open-export')
    page.select_option('#export-format','pptx-editable')
    page.select_option('#export-inclusion','custom')
    page.fill('#export-range','3,1')
    page.check('#export-fixed')
    page.click('#export-next')
    expect(page.locator('#export-fixed')).not_to_be_checked()
    page.click('#export-prev')
    expect(page.locator('#export-fixed')).to_be_checked()
    with ZipFile(BytesIO(publish(page))) as z:
        for i in (1,2):
            xml = ET.fromstring(z.read(f'ppt/slides/slide{i}.xml'))
            assert bool(xml.findall('.//{*}t'))==(i==2)
            assert xml.find('.//{*}bg//{*}blip') is not None
    page.click('#file-toggle')
    page.click('#ppt-report')
    details = page.locator('#ppt-results details')
    expect(details).to_have_count(2)
    expect(details.first.locator('summary')).to_contain_text('fixed image')
    expect(details.last.locator('summary')).to_contain_text('font substitution')
    page.keyboard.press('Escape')
    print('PASS Selected slide exported as a fixed picture, others still native and font changes reported')


with tempfile.TemporaryDirectory() as folder, sync_playwright() as pw:
    browser = pw.chromium.launch()
    page = browser.new_page(viewport=dict(width=1440,height=900), reduced_motion='reduce')
    errors = []
    page.on('pageerror',lambda e: errors.append(str(e)[:250]))
    page.set_default_timeout(10000)
    page.goto(sys.argv[1])
    expect(page.locator('#offline-state')).to_contain_text('Ready offline',timeout=20000)
    page.context.set_offline(True)
    exercise(page,Path(folder))
    assert not errors, errors
    browser.close()
