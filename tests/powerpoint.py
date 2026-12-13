"""Use an in-memory Office fixture to check editable slide import without a network."""
from pathlib import Path
import tempfile
import sys
import zipfile
from playwright.sync_api import sync_playwright, expect


def fixture(path):
    with zipfile.ZipFile(path, 'w', compression=zipfile.ZIP_DEFLATED) as z:
        z.writestr('ppt/presentation.xml', '''<p:presentation xmlns:p="p" xmlns:r="r">
          <p:sldIdLst><p:sldId r:id="second"/><p:sldId r:id="first"/></p:sldIdLst>
          <p:sldSz cx="12192000" cy="6858000"/></p:presentation>''')
        z.writestr('ppt/_rels/presentation.xml.rels', '''<Relationships>
          <Relationship Id="first" Target="slides/slide1.xml"/>
          <Relationship Id="second" Target="slides/slide2.xml"/></Relationships>''')
        for i in [1, 2]:
            z.writestr(f'ppt/slides/slide{i}.xml', f'''<p:sld xmlns:p="p" xmlns:a="a">
              <p:cSld><p:spTree><p:sp><p:spPr>
              <a:xfrm><a:off x="1270000" y="1270000"/><a:ext cx="5080000" cy="1270000"/></a:xfrm>
              <a:solidFill><a:srgbClr val="aabbff"/></a:solidFill></p:spPr>
              <p:txBody><a:p><a:r><a:rPr b="1" sz="3000"/><a:t>Idea {i} &amp; Orbit</a:t>
              </a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>''')


def load(path):
    page.click('#file-toggle')
    with page.expect_file_chooser() as picker:
        page.click('#import-pptx')
    picker.value.set_files(path)
    expect(page.locator('#ppt-add')).to_be_enabled()


with sync_playwright() as pw, tempfile.TemporaryDirectory() as working:
    browser = pw.chromium.launch()
    url = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:3000/'
    context = browser.new_context(viewport={'width': 1440, 'height': 900})
    page = context.new_page()
    page.set_default_timeout(6000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)[:250]))
    if url.startswith('file:'):
        context.set_offline(True)
    page.goto(url)
    expect(page.locator('#offline-state')).to_contain_text('Offline editor' if url.startswith('file:') else 'Ready offline', timeout=15000)
    context.set_offline(True)
    page.click('#file-toggle')
    page.click('#new-deck')
    path = Path(working) / 'fixture.pptx'
    fixture(path)
    load(path)
    page.fill('#ppt-range', '3')
    page.click('#ppt-add')
    expect(page.locator('#ppt-import [role=status]')).to_contain_text('valid pages')
    page.fill('#ppt-range', '1,2')
    page.click('#ppt-add')
    text = page.locator('#viewport .item-text')
    expect(text).to_have_text(['Idea 2 & Orbit', 'Idea 1 & Orbit'])
    expect(text.first).to_have_css('font-size', '30px')
    expect(page.locator('#viewport .item-shape')).to_have_count(2)
    page.click('#undo')
    expect(text).to_have_count(0)
    page.click('#redo')
    text.first.click()
    page.fill('#item-text', 'Changed')
    page.press('#item-text', 'Tab')
    expect(text.first).to_have_text('Changed')
    print('PASS Import in slide order, reject out-of-range slides, undo in one step and edit text')
    page.click('#file-toggle')
    with page.expect_download(timeout=12000) as event:
        page.click('#export-pptx')
    event.value.save_as(path)
    load(path)
    page.fill('#ppt-range', '2')
    page.click('#ppt-add')
    expect(page.locator('#viewport .item-image img')).to_have_count(1)
    assert page.locator('#viewport .item-image img').evaluate('e => e.naturalWidth > 200')
    assert not errors, errors
    print('PASS Read back an exported PowerPoint slide as a static embedded image offline')
    browser.close()
