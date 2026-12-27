"""Offline keyboard and accessibility tree checks plus tagged handout inspection.

Requires Playwright and PyMuPDF. Optionally add --axe path/to/axe.min.js.
"""
import argparse
import base64
import sys
import json
from pathlib import Path
import re
import tempfile
import pymupdf
from playwright.sync_api import expect, sync_playwright


TITLE = 'Résumé 東京'
BODY = 'Grüße 世界 🌍'
ALT = 'Mountain at sunrise'
EXTERNAL = 'https://example.org/report?first=1&last=2'
PRIVATE = ['SECRET_NOTES', 'SECRET_LAYER', 'SECRET_CELL', 'SECRET_NEIGHBOR', 'SECRET_HIDDEN', 'SECRET_OVERFLOW']


def fixture(page):
    items = page.evaluate("""async () => {
      const {chartItems} = await import(location.protocol === 'file:' ? 'orbit/canvas/charts' : './canvas/charts.js');
      return chartItems({type:'table',title:'Quarterly fruit',color:'#423284',labelHeader:'Quarter',
        series:['Apples','Pears'],rows:[{label:'Q1',value:['7','12']},{label:'Q2',value:['8','10']}]});
    }""")
    items[0]['chartData']['cells'][0][1] = 'SECRET_CELL'
    picture = page.evaluate("""() => {
        const c = document.createElement('canvas');
        c.getContext('2d').fillRect(0,0,300,150);
        return c.toDataURL();
    }""")
    def label(name, text, y, **attrs):
        return dict(id=name, type='text', x=45, y=y, w=480, h=44, text=text, fontSize=22, **attrs)
    intro = [
        label('site', 'Full report', 340, href=EXTERNAL),
        label('jump', 'Open results', 280, jumpId='data'),
        label('intro', BODY, 212, layerName='SECRET_LAYER', runs=[dict(start=0, end=3, bold=True)]),
        label('hidden', 'SECRET_HIDDEN', 20, opacity=0),
        label('overflow', 'Visible\n\nSECRET_OVERFLOW', 62),
        dict(id='pic',type='image',src=picture,text=ALT,x=565,y=235,w=150,h=95),
    ]
    frames = [dict(id='first',title=TITLE,x=0,y=0,w=800,h=450,theme='white',items=intro),
              dict(id='table',title='',x=850,y=0,w=800,h=450,theme='white',items=items),
              dict(id='extra',title='SECRET_NEIGHBOR',x=-810,y=0,w=800,h=450,items=[])]
    story = [
        dict(type='stop',id='intro-stop',target=dict(type='frame',frameId='first'),stage='clean',notes='SECRET_NOTES',
             effects=[dict(id='cue',itemId='intro',kind='fade-in')]),
        dict(type='stop',id='data',title='Results & <more>',target=dict(type='frame',frameId='table'),stage='clean'),
    ]
    return dict(title='Reading <test>',version=8,frames=frames,story=story)


def destination_page(link):
    # PyMuPDF can report /Fit destinations as one-based strings or zero-based integers.
    target = link.get('page')
    return int(target) - 1 if isinstance(target, str) else target


def inspect_pdf(path):
    raw = path.read_bytes()
    with pymupdf.open(path) as doc:
        assert not doc.is_repaired
        assert doc.metadata['title'] == 'Reading <test>'
        assert doc.get_toc() == [[1, TITLE, 1],[1,'Results & <more>',2]], doc.get_toc()
        first, second = doc[0], doc[1]
        text = first.get_text()
        assert TITLE in text and BODY in text, repr(text)
        assert text.index(TITLE) < text.index(BODY) < text.index('Open results') < text.index('Full report')
        # Select the actual word region and extract text from the selection.
        hits = first.search_for(BODY)
        assert hits and BODY in first.get_textbox(hits[0]), (hits, text)
        assert all(cell in second.get_text() for cell in ['Quarterly fruit', 'Apples','Pears','Q2','10','7']), second.get_text()
        links = first.get_links()
        assert any(destination_page(link) == 1 for link in links), links
        assert any(link.get('uri') == EXTERNAL for link in links), links
        for secret in PRIVATE:
            assert secret not in text + second.get_text() and secret.encode() not in raw
            assert secret.encode('utf-16be').hex().encode() not in raw
        assert ALT.encode('utf-16be').hex().encode() in raw
        for tag in ['H1','P','Link','Figure','Table','TR','TH','TD']:
            assert re.search(rb'/S /' + tag.encode() + rb'\b',raw), tag
        assert b'/Type /OBJR' in raw and b'/Type /StructTreeRoot' in raw
        parents = re.search(rb'/Nums \[(.*?)\] >>', raw).group(1)
        for i, page in enumerate(doc):
            assert doc.xref_get_key(page.xref, 'StructParents') == ('int', str(i))
            ids = [int(n) for n in re.findall(rb'/MCID (\d+)', page.read_contents())]
            refs = re.findall(rb'(\d+) 0 R', re.search(str(i).encode()+rb' \[(.*?)\]',parents).group(1))
            assert ids == list(range(len(refs))) and ids
            for key, ref in enumerate(refs):
                assert doc.xref_get_key(int(ref), 'Pg') == ('xref', f'{page.xref} 0 R')
                assert re.search(r'\[\s*' + str(key) + r'\b',doc.xref_get_key(int(ref), 'K')[1])
    print('PASS Unicode PDF selection, reading order, bookmarks, link destinations, structure and parent tree')


def run(browser, options, folder):
    context = browser.new_context(viewport=dict(width=1360,height=850))
    page = context.new_page()
    errors = []
    context.on('weberror',lambda e: errors.append(str(e.error)))
    context.set_default_timeout(12000)
    page.goto(options.url)
    if not options.url.startswith('file:'):
        expect(page.locator('#offline-state')).to_contain_text('Ready offline',timeout=30000)
        context.set_offline(True)
        page.reload()
    page.set_input_files('#import-file', dict(name='read.orbit.json',mimeType='application/json',
        buffer=json.dumps(fixture(page)).encode()))
    expect(page.locator('#deck-name')).to_have_value('Reading <test>')

    def export(kind, custom=False):
        page.click('#open-export')
        page.select_option('#export-format',kind)
        if custom:
            page.select_option('#export-inclusion','custom')
            page.fill('#export-range','1')
            page.check('#export-build')
        with page.expect_download() as save:
            page.click('#export-save')
        path = folder / save.value.suggested_filename
        save.value.save_as(path)
        return path

    doc = export('reading')
    raw = doc.read_text()
    for secret in PRIVATE + ['data:image', '<script', 'chartData', 'dataId']:
        assert secret not in raw, secret
    reader = context.new_page()
    reader.set_viewport_size(dict(width=320,height=660))
    reader.goto(doc.as_uri())
    expect(reader.get_by_role('heading',name=TITLE)).to_have_count(1)
    expect(reader.locator('figure')).to_contain_text(ALT)
    expect(reader.get_by_role('table',name='Quarterly fruit')).to_have_count(1)
    expect(reader.get_by_role('columnheader')).to_have_text(['Quarter','Apples','Pears'])
    expect(reader.get_by_role('rowheader')).to_have_text(['Q1','Q2'])
    expect(reader.get_by_role('cell')).to_have_text(['7','12','8','10'])
    expect(reader.get_by_role('link',name='Full report')).to_have_attribute('href',EXTERNAL)
    assert reader.evaluate('document.documentElement.scrollWidth <= innerWidth && !document.getAnimations().length')
    tree = reader.locator('body').aria_snapshot()
    assert tree.index('heading "' + TITLE) < tree.index(BODY) < tree.index('link "Open results"'), tree
    # macOS WebKit's default Tab key visits form fields only. Option+Tab also visits links.
    next_link = 'Alt+Tab' if options.engine == 'webkit' and sys.platform == 'darwin' else 'Tab'
    reader.keyboard.press(next_link)
    expect(reader.locator('header a')).to_be_focused()
    reader.keyboard.press(next_link)
    expect(reader.locator('nav a').first).to_be_focused()
    reader.keyboard.press('Enter')
    expect(reader.locator('#stop-1')).to_be_focused()
    reader.keyboard.press(next_link)
    expect(reader.get_by_role('link',name='Open results')).to_be_focused()
    reader.keyboard.press('Enter')
    expect(reader.locator('#stop-2')).to_be_focused()
    reader.keyboard.press(next_link)
    reader.keyboard.press(next_link)
    reader.keyboard.press('Enter')
    expect(reader.locator('#outline')).to_be_focused()
    print('PASS Scriptless offline outline, accessible names, keyboard navigation, descriptions, tables and 320px reflow')
    if options.axe:
        reader.add_script_tag(path=options.axe)
        issues = reader.evaluate("async () => (await axe.run()).violations.map(v=>[v.id,v.nodes.map(n=>n.target)])")
        assert not issues, issues
        print('PASS axe-core automated checks')
    pdf_path = export('pdf')
    inspect_pdf(pdf_path)
    if not options.url.startswith('file:'):
        # Exercise the structure and text streams with a second, independent reader.
        text, structure = page.evaluate('''async base64 => {
          const engine = await import('./assets/media-pdf.js');
          engine.GlobalWorkerOptions.workerSrc = new URL('./assets/media-pdf-worker.js', location.href).href;
          const doc = await engine.getDocument({data:Uint8Array.from(atob(base64),c=>c.charCodeAt(0))}).promise;
          const page = await doc.getPage(1);
          const parts = await page.getTextContent({includeMarkedContent:true});
          const tree = await page.getStructTree();
          await doc.destroy();
          return [parts.items.map(item => item.str || '').join(''),tree];
        }''',base64.b64encode(pdf_path.read_bytes()).decode())
        assert BODY in text and TITLE in text, text
        tree = json.dumps(structure)
        assert all(value in tree for value in [ALT, 'H1', 'Figure', 'Link', 'content']), tree
        print('PASS PDF.js text extraction and accessibility structure')
    custom = export('reading',True)
    reader.goto(custom.as_uri())
    expect(reader.locator('main section')).to_have_count(2)
    expect(reader.locator('main section').first).not_to_contain_text(BODY)
    expect(reader.locator('main section').last).to_contain_text(BODY)
    expect(reader.get_by_role('link',name='Open results')).to_have_count(0)
    with pymupdf.open(export('pdf',True)) as pdf:
        assert len(pdf) == 2 and BODY not in pdf[0].get_text() and BODY in pdf[1].get_text()
        assert all('page' not in link for link in pdf[1].get_links())
    print('PASS Selected stops, reveal filtering, omitted destinations and private fields')
    charts = page.evaluate("""async () => {
      const {chartItems} = await import(location.protocol === 'file:' ? 'orbit/canvas/charts' : './canvas/charts.js');
      return ['bar', 'line', 'donut'].map((type, i) => {
        const series = i === 1 ? ['East','West'] : undefined;
        const rows = ['April','May'].map((label, j) => ({label,value:series ? [20+j,30+j] : 20+j}));
        return chartItems({type,title:'Monthly '+type,color:'#423284',series,rows});
      });
    }""")
    chart_deck = dict(title='Charts',version=8,frames=[],story=[])
    for i, items in enumerate(charts):
        frame = 'chart-' + str(i)
        chart_deck['frames'].append(dict(id=frame,title='',x=850*i,y=0,w=800,h=450,theme='white',items=items))
        chart_deck['story'].append(dict(type='stop',id='go-'+frame,title='Plot '+str(i),
                                        target=dict(type='frame',frameId=frame),stage='clean'))
    page.set_input_files('#import-file', dict(name='charts.orbit.json',mimeType='application/json',
        buffer=json.dumps(chart_deck).encode()))
    expect(page.locator('#deck-name')).to_have_value('Charts')
    reader.goto(export('reading').as_uri())
    for name in ['bar','line','donut']:
        table = reader.get_by_role('table',name='Monthly ' + name)
        expect(table.get_by_role('rowheader')).to_have_text(['April','May'])
        expect(table.get_by_role('cell')).to_have_text(['20','30','21','31'] if name == 'line' else ['20','21'])
    expect(reader.get_by_role('table',name='Monthly line').get_by_role('columnheader')).to_have_text(['Category','East','West'])
    print('PASS Bar, multi-series line and donut chart data tables')
    lists = dict(version=8, title='List test',frames=[dict(id='list',title='Agenda', x=0,y=0,w=800,h=450,
        items=[dict(id='rows',type='text',x=55,y=150,w=650,h=270,fontSize=22,
                    text='1. First\n    • Detail <one>\n    • Detail & two\n2. Last')])],
        story=[dict(type='stop',id='start',target=dict(type='frame',frameId='list'))])
    page.set_input_files('#import-file', dict(name='lists.orbit.json',mimeType='application/json',
        buffer=json.dumps(lists).encode()))
    expect(page.locator('#deck-name')).to_have_value('List test')
    reader.goto(export('reading').as_uri())
    expect(reader.locator('section ol > li')).to_have_count(2)
    expect(reader.locator('section ol > li').last).to_have_attribute('value','2')
    expect(reader.locator('section ol ul li')).to_have_text(['Detail <one>', 'Detail & two'])
    print('PASS Nested reading lists, numbering and safe labels')
    assert not errors, errors
    context.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url')
    parser.add_argument('--engine',choices=['chromium','firefox','webkit'],default='chromium')
    parser.add_argument('--axe',type=Path)
    args = parser.parse_args()
    with sync_playwright() as pw, tempfile.TemporaryDirectory() as work:
        browser = getattr(pw,args.engine).launch()
        run(browser,args,Path(work))
        browser.close()
