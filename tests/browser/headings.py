"""Reposition and restyle a frame's built-in headings without replacing its story identity."""
import argparse
import json
from pathlib import Path
import tempfile
from playwright.sync_api import sync_playwright,expect
from frame_sets import download


def run(browser, url, work, mobile, screenshots):
    width,height=(320,680) if mobile else (1360,820)
    with browser.new_context(viewport=dict(width=width,height=height),has_touch=mobile,
                             reduced_motion='reduce') as context:
        errors=[]
        context.on('weberror',lambda e: errors.append(str(e.error)[:140]))
        if url.startswith('file:'):
            for pattern in ['http://**/*','https://**/*']:
                context.route(pattern,lambda r:r.abort())
        page=context.new_page()
        page.set_default_timeout(10000)
        page.goto(url)
        title=page.locator('#world .frame-title').first
        expect(title).to_have_text('Beyond the Horizon')
        dialog=page.locator('#headings-dialog')
        if mobile:
            bounds = title.bounding_box()
            point = (bounds['x'] + bounds['width']/2, bounds['y'] + bounds['height']/2)
            page.touchscreen.tap(*point)
            page.touchscreen.tap(*point)
        else:
            title.dblclick()
        inline=page.locator('#inline-heading')
        expect(inline).to_be_focused()
        inline.fill('Cancel this')
        inline.press('Escape')
        expect(title).to_have_text('Beyond the Horizon')
        if mobile:
            page.click('#toggle-inspector')
        page.click('#edit-headings')
        expect(dialog).to_be_visible()
        expect(page.locator('#headings-text')).to_have_value('Beyond the Horizon')
        page.fill('#headings-text','Sky above')
        page.fill('#headings-size','58')
        page.fill('#headings-width','47')
        page.select_option('#headings-font','Georgia')
        page.click('#headings-italic')
        page.select_option('#headings-align','center')
        page.locator('#headings-color').evaluate("""e=>{
          e.value='#f9c48e'; e.dispatchEvent(new Event('input'));
        }""")
        expect(page.locator('#headings-warning')).to_have_text('')
        live_subtitle = page.locator('#world .frame-subtitle').first
        draft_subtitle = page.locator('#headings-preview .frame-subtitle')
        for prop in ['color','fontSize','textAlign']:
            assert live_subtitle.evaluate('(n,p)=>getComputedStyle(n)[p]',prop)==draft_subtitle.evaluate('(n,p)=>getComputedStyle(n)[p]',prop)
        if screenshots:
            dialog.screenshot(path=screenshots/('phone.png' if mobile else 'desktop.png'))
        assert dialog.evaluate('e=>e.scrollWidth<=e.clientWidth+1')
        preview=page.locator('#headings-preview .frame-title')
        title_box=preview.bounding_box()
        bounds=page.locator('#headings-preview .frame-content').bounding_box()
        x=title_box['x']+8
        y=title_box['y']+title_box['height']/2
        page.mouse.move(x,y)
        page.mouse.down()
        page.mouse.move(x+bounds['width']*.15,y+bounds['height']*.2,steps=6)
        page.mouse.up()
        expect(page.locator('#headings-x')).to_have_value('22')
        expect(page.locator('#headings-y')).to_have_value('46')
        page.click('[data-hd-field=eyebrow]')
        page.fill('#headings-text','Field report')
        page.fill('#headings-y','8')
        page.click('[data-hd-field=subtitle]')
        page.fill('#headings-text','East of the moon')
        page.fill('#headings-x','19')
        page.click('#headings-apply')
        if mobile:
            page.click('#toggle-inspector')
        expect(title).to_have_text('Sky above')
        expect(title).to_have_css('font-style','italic')
        expect(title).to_have_css('font-size','58px')
        expect(title).to_have_css('color','rgb(249, 196, 142)')
        expect(title).to_have_css('text-align','center')
        page.click('#undo')
        expect(title).to_have_text('Beyond the Horizon')
        page.click('#redo')
        expect(title).to_have_text('Sky above')
        doc=download(page)
        frame=doc['frames'][0]
        assert frame['eyebrow']=='Field report' and frame['subtitle']=='East of the moon'
        assert frame['headings']=={
            'title':dict(x=22,y=46,width=47,size=58,italic=True,fontFamily='Georgia',align='center',color='#f9c48e'),
            'subtitle':dict(x=19),'eyebrow':dict(y=8)},frame['headings']
        page.reload()
        expect(title).to_have_text('Sky above')
        if not mobile:
            page.click('#edit-headings')
            page.click('#headings-reset')
            page.click('#headings-cancel')
            expect(title).to_have_css('font-style','italic')
            page.click('#file-toggle')
            with page.expect_download() as downloaded:
                page.click('#export-html')
            path=work/'show.html'
            downloaded.value.save_as(path)
            player=context.new_page()
            player.goto(path.as_uri())
            shown=player.locator('.frame.is-current .frame-title')
            expect(shown).to_have_text('Sky above')
            expect(shown).to_have_css('font-size','58px')
            assert shown.evaluate("el=>el.style.left")=='22%'
            player.close()
            page.click('#edit-headings')
            page.click('#headings-reset')
            page.click('#headings-apply')
            assert 'title' not in download(page)['frames'][0]['headings']
            frame['headings']['title']={'size':999,'color':'url(bad)','x':-12,'fontFamily':'<bad>','css':'display:none'}
            page.set_input_files('#import-file',dict(name='test.orbit.json',mimeType='application/json',
                                                      buffer=json.dumps(doc).encode()))
            expect(page.locator('#toast')).to_have_text('Presentation imported')
            clean=download(page)
            assert clean['frames'][0]['headings']['title']=={'size':480,'x':0}
        assert not errors,errors[:2]
        print('PASS Heading editing, live preview drag, style and undo, JSON and reload at',width)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url',nargs='?',default='http://127.0.0.1:3000/')
    parser.add_argument('--engine',choices=['chromium','firefox','webkit'],default='chromium')
    parser.add_argument('--screens',type=Path)
    args=parser.parse_args()
    with sync_playwright() as pw,tempfile.TemporaryDirectory() as work:
        browser=getattr(pw,args.engine).launch()
        if args.screens:
            args.screens.mkdir(exist_ok=True,parents=True)
        for mobile in (False,True):
            run(browser,args.url,Path(work),mobile,args.screens)
        browser.close()
