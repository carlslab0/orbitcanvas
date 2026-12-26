"""Build and smoke-test the facilitator kit with two comparable, synthetic decks."""
import argparse
import base64
import json
from pathlib import Path
import shutil
from zipfile import ZipFile, ZIP_DEFLATED
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[2]
DECKS = {
    'Garden': ('225C4D', ['Community garden', 'A site near the school', 'Space for twenty beds',
                         'What neighbours asked for', 'Shared tools', 'A quieter play area',
                         'Step-free paths', 'Volunteer teams', 'Opening day', 'This week’s decision']),
    'Coast': ('364E99', ['Harbour trail', 'A route along the shore', 'Space for twenty benches',
                        'What walkers asked for', 'Clear directions', 'A quieter picnic area',
                        'Step-free access', 'Volunteer teams', 'Launch day', 'This week’s decision']),
}


def build(page, folder, url):
    page.goto(url)
    page.evaluate("""async () => {
        const {loadVendor}=await import('./export/exports.js');
        for(const f of ['jszip','pptxgen']) await loadVendor(f+'.min.js');
    }""")
    for name, spec in DECKS.items():
        blob = page.evaluate("""async ([accent, titles]) => {
          const ppt = new PptxGenJS();
          ppt.layout = 'LAYOUT_WIDE';
          ppt.author = 'Orbit research';
          for (const [i,title] of titles.entries()){
            const slide=ppt.addSlide();
            const text=(s,y,size,color,bold=false)=>slide.addText(s,{
              x:.9,y,w:11.5,h:1.2,margin:0,fontFace:'Arial',fontSize:size,bold,color
            });
            text(title,2.4,44,'171933',true);
            text(String(i+1).padStart(2,'0')+'    /    10',.65,14,accent,true);
            slide.addShape('rect',{x:.9,y:4.15,w:1.1*(i+1),h:.18,fill:{color:accent},line:{type:'none'}});
            text(['The place','Community needs','The launch'][i<3?0:i<7?1:2],5.5,20,accent);
          }
          return await ppt.write({outputType:'base64'});
        }""", spec)
        path = folder / (name+'.pptx')
        path.write_bytes(base64.b64decode(blob))
        with ZipFile(path) as archive:
            for i, label in enumerate(spec[1],1):
                assert label in archive.read('ppt/slides/slide%d.xml'%i).decode()


def verify(browser, folder, axe):
    page = browser.new_page(viewport=dict(width=390, height=844))
    page.set_default_timeout(9000)
    page.goto((folder / 'Start.html').as_uri())
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    if axe:
        page.add_script_tag(path=str(axe))
        issues = page.evaluate("""async () => (await axe.run(document,{
            runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}})).violations.map(v=>[v.id,v.nodes.map(n=>n.target)])""")
        assert not issues, issues
    expect(page.locator('#start')).to_be_disabled()
    for i in range(10):
        page.select_option('#person', str(i))
        choices = page.locator('#step option').evaluate_all('(os)=>os.map(o=>o.value)')
        assert choices[0] == str(i%2)+'-0' and len(set(choices)) == 4
    page.check('#consent')
    page.click('#start')
    page.click('#stop')
    page.select_option('#result','unaided')
    page.click('#save')
    page.select_option('#follow','yes')
    page.click('#record')
    page.reload()
    with page.expect_download() as download:
        page.click('#export')
    totals = json.loads(download.value.path().read_bytes())
    assert totals['rows'][2]['withinTarget']==1 and totals['follow'][1]['secondTalk']==1
    assert '9-1' not in str(totals)
    page.once('dialog', lambda d:d.accept())
    page.click('#clear')
    expect(page.locator('#totals')).not_to_contain_text('1/10')
    for build_name, material in zip(['Original','Studio'],DECKS):
        with browser.new_context() as ctx:
            p=ctx.new_page()
            p.set_default_timeout(12000)
            p.goto((folder / (build_name+'.html')).as_uri())
            expect(p.locator('#file-toggle')).to_be_enabled()
            ctx.set_offline(True)
            p.set_input_files('#ppt-file',folder / (material+'.pptx'))
            expect(p.locator('#ppt-add')).to_be_enabled()
            p.click('#ppt-add')
            expect(p.locator('#world .frame')).to_have_count(14)
    print('PASS Trial timer, opt-in, counterbalancing, aggregates, deletion and both ten-slide imports offline')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url')
    parser.add_argument('original',type=Path)
    parser.add_argument('studio',type=Path)
    parser.add_argument('folder',type=Path)
    parser.add_argument('--axe',type=Path)
    args=parser.parse_args()
    folder=args.folder.resolve()
    folder.mkdir(exist_ok=True)
    for file,name in [(args.original,'Original.html'),(args.studio,'Studio.html'),
                      (ROOT/'tests/browser/pilot.html','Start.html'),(ROOT/'LICENSE','LICENSE'),
                      (ROOT/'web/assets/EXPORT-LICENSES.txt','EXPORT-LICENSES.txt'),
                      (ROOT/'web/assets/media-LICENSE.txt','media-LICENSE.txt')]:
        if file.resolve()!=folder/name:
            shutil.copyfile(file,folder/name)
    with sync_playwright() as pw:
        browser=pw.chromium.launch()
        build(browser.new_page(),folder,args.url)
        verify(browser,folder,args.axe)
        browser.close()
    with ZipFile(folder.with_suffix('.zip'),'w',ZIP_DEFLATED) as out:
        for file in sorted(folder.iterdir()):
            if file.name in ('Original.html','Studio.html','Start.html','LICENSE','EXPORT-LICENSES.txt',
                             'media-LICENSE.txt','Garden.pptx','Coast.pptx'):
                out.write(file, file.name)
