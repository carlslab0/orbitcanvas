"""Use an in-memory Office fixture to check editable slide import without a network."""
import json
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


def layered_fixture(path):
    """Include a native geometry group, inherited styles and inaccessible attachments."""
    def transform(x, y, w, h, group=None, rotation=0):
        bounds = f'<a:off x="{x*12700}" y="{y*12700}"/><a:ext cx="{w*12700}" cy="{h*12700}"/>'
        if group:
            ox, oy, cw, ch = group
            bounds += f'<a:chOff x="{ox*12700}" y="{oy*12700}"/><a:chExt cx="{cw*12700}" cy="{ch*12700}"/>'
        return f'<a:xfrm rot="{rotation * 60000}">{bounds}</a:xfrm>'

    def shape(geom, color, bounds):
        return f'''<p:sp><p:spPr>{bounds}<a:prstGeom prst="{geom}"/>
            <a:solidFill><a:schemeClr val="{color}"/></a:solidFill></p:spPr></p:sp>'''

    ns = 'xmlns:p="p" xmlns:a="a" xmlns:r="r"'
    with zipfile.ZipFile(path, 'w', compression=zipfile.ZIP_DEFLATED) as z:
        z.writestr('ppt/presentation.xml', f'''<p:presentation {ns}>
          <p:sldIdLst><p:sldId r:id="main"/><p:sldId r:id="large"/><p:sldId r:id="nested"/></p:sldIdLst>
          <p:sldSz cx="12192000" cy="6858000"/></p:presentation>''')
        z.writestr('ppt/_rels/presentation.xml.rels', '''<Relationships>
          <Relationship Id="main" Target="slides/slide1.xml"/>
          <Relationship Id="large" Target="slides/slide2.xml"/>
          <Relationship Id="nested" Target="slides/slide3.xml"/></Relationships>''')
        z.writestr('ppt/slides/_rels/slide1.xml.rels', '''<Relationships>
          <Relationship Id="layout" Target="../slideLayouts/slideLayout1.xml"/>
          <Relationship Id="missing" Target="../media/missing.png"/>
          <Relationship Id="disguised" Target="../media/disguised.png"/>
          <Relationship Id="external" TargetMode="External" Target="https://example.org/blocked.png"/>
          <Relationship Id="notes" Target="../notesSlides/notesSlide1.xml"/></Relationships>''')
        z.writestr('ppt/notesSlides/notesSlide1.xml', '<!DOCTYPE notes><notes>private</notes>')
        z.writestr('ppt/media/disguised.png', '<svg><script>window.injected=true</script></svg>')
        z.writestr('ppt/slideLayouts/_rels/slideLayout1.xml.rels', '''<Relationships>
          <Relationship Id="master" Target="../slideMasters/slideMaster1.xml"/></Relationships>''')
        z.writestr('ppt/slideMasters/_rels/slideMaster1.xml.rels', '''<Relationships>
          <Relationship Id="theme" Target="../theme/theme1.xml"/></Relationships>''')
        z.writestr('ppt/theme/theme1.xml', f'''<a:theme {ns}><a:themeElements><a:clrScheme>
          <a:dk1><a:sysClr val="windowText" lastClr="17363a"/></a:dk1>
          <a:lt1><a:srgbClr val="ffffff"/></a:lt1>
          <a:accent1><a:srgbClr val="1a9f76"/></a:accent1>
          <a:accent2><a:srgbClr val="5742cc"/></a:accent2>
          <a:accent3><a:srgbClr val="ffe6b5"/></a:accent3>
          </a:clrScheme></a:themeElements></a:theme>''')
        z.writestr('ppt/slideMasters/slideMaster1.xml', f'''<p:sldMaster {ns}><p:cSld>
          <p:bg><p:bgRef><a:schemeClr val="bg1"/></p:bgRef></p:bg><p:spTree>
          {shape('ellipse', 'accent3', transform(830,40,55,55))}
          <p:sp><p:nvSpPr><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr>
            <p:spPr>{transform(50,54,860,90)}</p:spPr>
            <p:txBody><a:p><a:r><a:t>Master prompt</a:t></a:r></a:p></p:txBody></p:sp>
          </p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1"/>
          <p:txStyles><p:titleStyle><a:lvl1pPr><a:defRPr sz="4200" b="0">
            <a:solidFill><a:schemeClr val="tx1"/></a:solidFill>
          </a:defRPr></a:lvl1pPr></p:titleStyle></p:txStyles></p:sldMaster>''')
        z.writestr('ppt/slideLayouts/slideLayout1.xml', f'''<p:sldLayout {ns}><p:cSld><p:spTree>
          <p:sp><p:nvSpPr><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr></p:sp>
          <p:sp><p:nvSpPr><p:nvPr><p:ph type="body" idx="5"/></p:nvPr></p:nvSpPr>
            <p:spPr>{transform(52,115,856,92)}</p:spPr>
            <p:txBody><a:bodyPr anchor="ctr"/><a:lstStyle><a:lvl1pPr><a:defRPr sz="2200"/>
              </a:lvl1pPr></a:lstStyle></p:txBody></p:sp>
          </p:spTree></p:cSld></p:sldLayout>''')
        z.writestr('ppt/slides/slide1.xml', f'''<p:sld {ns}><p:cSld><p:spTree>
          <p:sp><p:nvSpPr><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr>
            <p:txBody><a:p><a:r><a:t>A journey </a:t></a:r><a:r><a:rPr b="1" i="1" u="s">
              <a:solidFill><a:schemeClr val="accent2"/></a:solidFill></a:rPr>
              <a:t>in layers</a:t></a:r></a:p></p:txBody></p:sp>
          <p:sp><p:nvSpPr><p:nvPr><p:ph idx="5"/></p:nvPr></p:nvSpPr>
            <p:txBody><a:p><a:r><a:t>Three connected steps</a:t></a:r><a:br/>
              <a:r><a:t>Select a card to move the group.</a:t></a:r></a:p></p:txBody></p:sp>
          <p:cxnSp><p:spPr>{transform(50,225,860,0)}<a:prstGeom prst="line"/>
            <a:ln w="25400"><a:solidFill><a:schemeClr val="accent1"/></a:solidFill></a:ln></p:spPr></p:cxnSp>
          <p:grpSp><p:grpSpPr>{transform(50,260,860,220,(10,20,430,110))}</p:grpSpPr>
            {shape('rect', 'accent1', transform(10,20,130,110))}
            <p:grpSp><p:grpSpPr>{transform(160,20,130,110,(0,0,130,110))}</p:grpSpPr>
              {shape('ellipse', 'accent2', transform(10,0,110,110))}</p:grpSp>
            {shape('rightArrow', 'accent3', transform(310,38,126,74,rotation=10))}
          </p:grpSp>
          <p:pic><p:blipFill><a:blip r:embed="external"/></p:blipFill></p:pic>
          <p:pic><p:blipFill><a:blip r:embed="disguised"/></p:blipFill></p:pic>
          <p:pic><p:blipFill><a:blip r:embed="missing"/></p:blipFill></p:pic>
          </p:spTree></p:cSld></p:sld>''')
        z.writestr('ppt/slides/slide2.xml', '<p:sld xmlns:p="p">' + ' ' * (3 * 1024 ** 2) + '</p:sld>')
        z.writestr('ppt/slides/slide3.xml', f'<p:sld {ns}><p:cSld><p:spTree>' +
                   '<p:grpSp>' * 13 + '</p:grpSp>' * 13 + '</p:spTree></p:cSld></p:sld>')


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
    page.click('#start-canvas')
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
    expect(page.locator('#view-map')).to_have_attribute('aria-pressed', 'true')
    assert page.locator('#viewport .item-image img').evaluate('e => e.naturalWidth > 200')
    print('PASS Read back an exported PowerPoint slide as a static embedded image offline')
    page.click('#file-toggle')
    page.click('#new-deck')
    page.click('#start-canvas')
    layered_fixture(path)
    requests = []
    page.on('request', lambda request: requests.append(request.url) if request.url.startswith('http') else None)
    load(path)
    for selection, message in [('1-2', 'too large'), ('3', 'nested groups')]:
        page.fill('#ppt-range', selection)
        page.click('#ppt-add')
        expect(page.locator('#ppt-import [role=status]')).to_contain_text(message)
        expect(page.locator('#viewport .frame')).to_have_count(0)
    print('PASS Bound XML expansion and group depth, keep failed batches out of the editor')
    page.fill('#ppt-range', '1')
    page.click('#ppt-add')
    expect(page.locator('#toast')).to_contain_text('Skipped 3 unsupported objects')
    expect(text).to_have_count(2)
    expect(text.first.locator('span')).to_have_text('in layers')
    page.click('#file-toggle')
    with page.expect_download() as e:
        page.click('#export-deck')
    target = Path(working) / 'layered.orbit.json'
    e.value.save_as(target)
    snapshot = target.read_text()
    assert 'Master prompt' not in snapshot and 'private' not in snapshot and not requests
    bg, mark, title, body, line, left, center, arrow = json.loads(snapshot)['frames'][0]['items']
    assert bg['locked'] and mark['locked'] and bg['color'] == '#ffffff'
    assert (title['x'], title['y'], title['fontSize'], title['color']) == (50, 54, 42, '#17363a')
    assert title['runs'] == [dict(start=10, end=19, bold=True, italic=True, underline=True, color='#5742cc')]
    assert (body['y'], body['fontSize'], body['valign']) == (115, 22, 'middle') and '\n' in body['text']
    assert (line['type'], line['w'], line['h']) == ('line', 860, 2)
    assert (left['x'], left['y'], left['w'], left['color']) == (50, 260, 260, '#1a9f76')
    assert (center['x'], center['y'], center['w'], center['color']) == (370, 260, 220, '#5742cc')
    assert (arrow['direction'], arrow['rotation']) == ('right', 10)
    assert left['groupId'] == center['groupId'] == arrow['groupId']
    page.locator('#viewport .item-arrow').click()
    expect(page.locator('#viewport .frame-item.selected')).to_have_count(3)
    assert not errors, errors
    print('PASS Master and layout styling, mixed emphasis, nested editable groups and skipped external assets')
    browser.close()
