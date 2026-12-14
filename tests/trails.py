"""Draw custom object motion and sample it in the editor, projector and portable player."""
import argparse
import json
from pathlib import Path
import tempfile
from playwright.sync_api import sync_playwright,expect
from frame_sets import download


def positioned(page, selector, offset, expected):
    target=page.locator(selector)
    expect(target).to_have_count(1)
    result=target.evaluate("""async(e,fraction)=>{
        const a=e.orbitEffect;
        if(!a) return [null];
        a.pause();
        await a.ready;
        a.currentTime=a.effect.getTiming().duration*fraction;
        const css=getComputedStyle(e);
        const point=css.translate.split(' ').map(parseFloat);
        return [point[0]||0,point[1]||0,+css.opacity,a.effect.getKeyframes().length];
    }""",offset)
    assert len(result)==4 and result[3]>=3 and abs(result[0]-expected[0])<1.6 and abs(result[1]-expected[1])<1.6,result
    assert abs(result[2]-expected[2])<.025,result


def run(browser, url, work, mobile, screenshots):
    width,height=(320,680) if mobile else (1360,820)
    with browser.new_context(viewport=dict(width=width,height=height),has_touch=mobile) as context:
        errors=[]
        context.on('weberror',lambda e: errors.append(str(e.error)[:140]))
        if url.startswith('file:'):
            for pattern in ['http://**/*','https://**/*']:
                context.route(pattern,lambda r:r.abort())
        page=context.new_page()
        page.set_default_timeout(10000)
        page.goto(url)
        expect(page.locator('#world .frame-title').first).to_have_text('Beyond the Horizon')
        page.click('#add-shape')
        if not page.locator('#animation-tab').is_visible():
            page.click('#toggle-inspector')
        page.click('#animation-tab')
        page.select_option('#animation-kind','fade-in')
        page.click('#add-effect')
        row=page.locator('.effect-list li').first
        dialog=page.locator('#trail-dialog')
        row.locator('[data-edit-path]').click()
        expect(dialog).to_be_visible()
        expect(page.locator('#trail-title')).to_have_text('Entrance path')
        page.click('[data-trail=right]')
        surface=page.locator('#trail-surface')
        page.fill('#trail-x','100')
        page.click('#trail-mode')
        surface.press('Insert')
        expect(page.locator('#trail-index')).to_have_text('1 / 2')
        expect(page.locator('#trail-x')).to_have_value('50')
        surface.press('Shift+ArrowUp')
        expect(page.locator('#trail-y')).to_have_value('-20')
        surface.press('PageDown')
        expect(page.locator('#trail-x')).to_have_value('100')
        surface.press('PageUp')
        surface.press('Insert')
        expect(page.locator('#trail-index')).to_have_text('1 / 3')
        expect(page.locator('#trail-x')).to_have_value('25')
        surface.press('Delete')
        expect(page.locator('#trail-index')).to_have_text('1 / 2')
        if screenshots:
            dialog.screenshot(path=screenshots/('edit-phone.png' if mobile else 'edit-desktop.png'))
        page.click('#trail-save')
        assert download(page)['story'][0]['effects'][0]['path']==[[50,-20],[100,0]]
        row.locator('[data-edit-path]').click()
        page.click('#trail-mode')
        surface.press('PageUp')
        mark=page.locator('#trail-points .current')
        mark.scroll_into_view_if_needed()
        box=mark.bounding_box()
        x,y=box['x']+box['width']/2,box['y']+box['height']/2
        page.mouse.move(x,y)
        page.mouse.down()
        page.mouse.move(x+18,y+12,steps=6)
        page.mouse.up()
        assert int(page.input_value('#trail-x'))>50
        page.click('#trail-next')
        expect(page.locator('#trail-x')).to_have_value('100')
        page.click('#trail-cancel')
        page.click('#undo')
        row.locator('[data-edit-path]').click()
        page.click('[data-trail=loop]')
        surface=page.locator('#trail-surface')
        screen=page.locator('#trail-stage')
        expect(screen.locator('.trail-highlight')).to_have_count(1)
        page.wait_for_function("""()=>{
          const a=document.querySelector('#trail-anchor').getBoundingClientRect();
          const b=document.querySelector('.trail-highlight').getBoundingClientRect();
          return Math.abs(a.x+a.width/2-b.x-b.width/2)<1 && Math.abs(a.y+a.height/2-b.y-b.height/2)<1;
        }""")
        if screenshots:
            dialog.screenshot(path=screenshots/('phone.png' if mobile else 'desktop.png'))
        assert dialog.evaluate('e=>e.scrollWidth<=e.clientWidth+1&&e.querySelector(".trail-body").scrollWidth<=e.clientWidth+1')
        surface.scroll_into_view_if_needed()
        box=surface.bounding_box()
        x,y=box['x']+box['width']*.45,box['y']+box['height']*.43
        if mobile and browser.browser_type.name=='chromium':
            touch=context.new_cdp_session(page)
            for i in range(14):
                touch.send('Input.dispatchTouchEvent',dict(type='touchMove' if i else 'touchStart',
                    touchPoints=[dict(x=x+i*3,y=y+i*1.5)]))
            touch.send('Input.dispatchTouchEvent',dict(type='touchEnd',touchPoints=[]))
        else:
            page.mouse.move(x,y)
            page.mouse.down()
            page.mouse.move(x+50,y+30,steps=14)
            page.mouse.up()
        size=page.locator('#trail-line').evaluate("e=>e.getAttribute('d').split('L').length-1")
        assert 3<=size<=16,size
        page.click('#trail-play')
        expect(screen).to_have_class('is-playing')
        page.click('#trail-save')
        first=download(page)
        cue=first['story'][0]['effects'][0]
        assert cue['motion']=='path' and len(cue['path'])==size
        page.click('#undo')
        assert 'path' not in download(page)['story'][0]['effects'][0]
        page.click('#redo')
        assert download(page)['story'][0]['effects'][0]==cue
        print('PASS Draw a custom entrance, preview and undo at',width)
        if mobile:
            assert not errors,errors[:2]
            return
        row.locator('[data-edit-path]').click()
        page.click('[data-trail=right]')
        page.fill('#trail-x','100')
        page.fill('#trail-y','0')
        page.fill('#trail-duration','3000')
        page.click('#trail-save')
        page.select_option('#animation-kind','fade-out')
        page.click('#add-effect')
        leave=page.locator('.effect-list li').last
        leave.locator('summary').click()
        leave.locator('[data-timing=motion]').select_option('path')
        expect(page.locator('#trail-title')).to_have_text('Exit path')
        page.click('[data-trail=below]')
        page.fill('#trail-y','-70')
        page.fill('#trail-duration','3000')
        page.click('#trail-save')
        doc=download(page)
        cues=doc['story'][0]['effects']
        assert [c['path'] for c in cues]==[[[100,0]],[[0,-70]]],cues
        page.click('#preview-animations')
        page.click('#presenter-toggle')
        with page.expect_popup() as popup:
            page.click('#audience-open')
        display=popup.value
        item='.presentation .frame.is-current .item-shape'
        expect(display.locator(item)).to_have_css('opacity','0')
        for x,y,visible in [(50,0,True),(0,-35,False)]:
            page.click('#next-frame')
            for target in [page,display]:
                expect(target.locator(item)).to_have_js_property('inert',not visible)
                positioned(target,item,.5,(x,y,1))
        page.keyboard.press('ArrowLeft')
        expect(page.locator(item)).to_have_css('opacity','1')
        page.keyboard.press('ArrowLeft')
        page.emulate_media(reduced_motion='reduce')
        page.keyboard.press('ArrowRight')
        assert not page.locator(item).evaluate('e=>e.getAnimations().length')
        page.click('#exit-presentation')
        page.click('#file-toggle')
        with page.expect_download() as downloaded:
            page.click('#export-html')
        path=work/'show.html'
        downloaded.value.save_as(path)
        player=context.new_page()
        player.goto(path.as_uri())
        expect(player.locator(item)).to_have_css('opacity','0')
        player.keyboard.press('ArrowRight')
        positioned(player,item,.5,(50,0,1))
        player.keyboard.press('ArrowRight')
        positioned(player,item,.5,(0,-35,1))
        player.close()
        cues[0]['path']=[[99999999,0]]
        cues[1]['path']=[[0,'url(bad)']]
        page.set_input_files('#import-file',dict(name='test.orbit.json',mimeType='application/json',
                                                      buffer=json.dumps(doc).encode()))
        expect(page.locator('#toast')).to_have_text('Presentation imported')
        assert all('path' not in c and c.get('motion')!='path' for c in download(page)['story'][0]['effects'])
        assert not errors,errors[:2]
        print('PASS Matching midpoints, projector, reduced motion, offline playback and untrusted input')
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
