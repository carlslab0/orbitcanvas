"""Frame relationships stay legible in a zoom-out shot and exported HTML."""
import argparse
import json
from pathlib import Path
import tempfile
from playwright.sync_api import sync_playwright,expect
from frame_sets import download,FRAMES


def fixture():
    return dict(version=8,title='Two ideas',frames=[
        dict(id='a',theme='aqua', x=0,y=0,w=270,h=210,title='Source',items=[]),
        dict(id='b',theme='amber',x=760,y=0,w=270,h=210,title='Impact',items=[])],
        story=[dict(type='stop',id='pair',target=dict(type='wide',frameIds=['a','b'])),
               dict(type='stop',id='one',target=dict(type='frame',frameId='a'))],
        connections=[dict(id='link',**{'from':'a','to':'b'},label='Informs')])


def check_show(page):
    stage=page.locator('body > .presentation > .viewport')
    edge=stage.locator('.connection:not(.outside-step)')
    expect(edge.locator('.connection-tip')).to_have_count(2)
    expect(edge.locator('.connection-line')).to_have_css('stroke','rgb(245, 142, 71)')
    expect(edge.locator('text')).to_have_text('Informs')
    assert edge.locator('text').bounding_box()['height'] >= 11
    expect(stage.locator('.connection-grip')).to_have_count(0)
    assert edge.evaluate("""e=>{
        const rect=e.getBoundingClientRect();
        return rect.top >= -1 && rect.bottom <= innerHeight+1 && rect.left>=-1 && rect.right<=innerWidth+1;
    }""")
    page.keyboard.press('ArrowRight')
    expect(stage.locator('.connection.outside-step')).to_have_count(1)
    page.keyboard.press('ArrowLeft')
    expect(edge.locator('text')).to_be_visible()


def run(browser, url, work, mobile, screenshots):
    width,height=(390,790) if mobile else (1360,820)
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
        expect(page.locator('#world .frame-title').first).to_have_text('Beyond the Horizon')
        data=fixture()
        def load():
            page.set_input_files('#import-file',dict(name='test.orbit.json',mimeType='application/json',
                                                      buffer=json.dumps(data).encode()))
            expect(page.locator('#toast')).to_have_text('Presentation imported')
        load()
        edge=page.locator('#world .connection')
        line=edge.locator('.connection-line')
        expect(edge.locator('.connection-tip')).to_have_count(1)
        label = edge.locator('text')
        expect(label).to_be_visible()
        if screenshots:
            page.screenshot(path=screenshots/('before-phone.png' if mobile else 'before-desktop.png'))
        # WebKit's protocol box for SVG text can omit the parent translation.
        # Project the glyphs to the actual desktop and verify the hit target.
        box=label.evaluate('''e=>{
          const b=e.getBBox(),p=new DOMPoint(b.x+b.width/2,b.y+b.height/2).matrixTransform(e.getScreenCTM());
          return {x:p.x,y:p.y};
        }''')
        x,y=box['x'],box['y']
        hit=page.evaluate('([x,y])=>document.elementFromPoint(x,y)?.tagName',[x,y])
        assert hit=='text',(box,hit,edge.bounding_box())
        if mobile:
            page.touchscreen.tap(x,y)
        else:
            page.mouse.click(x,y)
        expect(page.locator('#connection-label')).to_be_visible()
        page.select_option('#connection-heads','none')
        expect(edge.locator('.connection-tip')).to_have_count(0)
        page.select_option('#connection-heads','both')
        page.select_option('#connection-dash','dotted')
        expect(line).to_have_attribute('stroke-linecap','round')
        page.select_option('#connection-dash','dashed')
        page.fill('#connection-weight','7')
        page.press('#connection-weight','Tab')
        page.locator('#connection-color').evaluate("""e=>{
          e.value='#f58e47'; e.dispatchEvent(new Event('change'));
        }""")
        expect(line).to_have_css('stroke','rgb(245, 142, 71)')
        expect(line).to_have_css('stroke-width','7px')
        expect(edge.locator('.connection-tip')).to_have_count(2)
        grip=edge.locator('.connection-grip')
        if not mobile:
            box=grip.bounding_box()
            x,y=box['x']+box['width']/2,box['y']+box['height']/2
            page.mouse.move(x,y)
            page.mouse.down()
            page.mouse.move(x,y+100,steps=6)
            page.mouse.up()
            assert 5 < int(page.input_value('#connection-bend')) < 40
            page.click('#undo')
            assert 'bend' not in download(page)['connections'][0]
            page.click('#redo')
            assert download(page)['connections'][0]['bend']>5
        page.fill('#connection-bend','-60')
        page.press('#connection-bend','Tab')
        before=line.get_attribute('d')
        page.click('#reverse-connection')
        expect(page.locator('#connection-bend')).to_have_value('60')
        expect(page.locator('#connection-auto')).to_have_attribute('aria-pressed','false')
        page.click('#fit')
        saved=download(page)['connections'][0]
        assert saved==dict(id='link',label='Informs',**{'from':'b','to':'a'},heads='both',weight=7,
                           bend=60,color='#f58e47',dash='dashed'),saved
        assert line.get_attribute('d')!=before
        if screenshots:
            page.screenshot(path=screenshots/('phone.png' if mobile else 'desktop.png'))
        page.reload()
        expect(edge.locator('.connection-tip')).to_have_count(2)
        page.click('#present')
        check_show(page)
        if screenshots:
            page.screenshot(path=screenshots/('show-phone.png' if mobile else 'show.png'))
        page.keyboard.press('Escape')
        page.click('#file-toggle')
        with page.expect_download() as downloaded:
            page.click('#export-html')
        path=work/'show.html'
        downloaded.value.save_as(path)
        player=context.new_page()
        player.goto(path.as_uri())
        check_show(player)
        player.close()
        if not mobile:
            frames=page.locator(FRAMES)
            frames.first.click()
            frames.last.click(modifiers=['Shift'])
            page.keyboard.press('Control+d')
            copied=download(page)['connections']
            assert len(copied)==2
            for key in ['weight','bend','dash','heads','color','label']:
                assert copied[0][key]==copied[1][key],key
            data['connections'][0].update(color='url(bad)',weight=30,dash='broken',heads='bad',bend=801)
            load()
            assert download(page)['connections']==fixture()['connections']
        assert not errors,errors[:2]
        print('PASS Styled connection and wide camera, reversal, reload and offline presentation at',width)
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
