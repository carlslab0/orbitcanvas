"""Non-destructive editing, replacement, mirroring, export, and crop gestures."""
import argparse
import base64
import json
from pathlib import Path
import tempfile
import zipfile

from playwright.sync_api import sync_playwright,expect
from frame_sets import download
from editable_slides import fixture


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
        expect(page.locator('#world .frame-title').first).to_have_text('Beyond the Horizon')
        data=fixture(page)
        data['frames']=data['frames'][:1]
        data['story']=data['story'][:1]
        data['story'][0]['effects']=[]
        frame=data['frames'][0]
        photo=next(i for i in frame['items'] if i['id']=='photo')
        for k in ('zoom','cropX'):
            photo.pop(k)
        photo.update(x=320,y=212,w=320,h=240)
        frame['items']=[photo]
        def load():
            page.set_input_files('#import-file',dict(name='test.orbit.json',mimeType='application/json',
                                                      buffer=json.dumps(data).encode()))
            expect(page.locator('#toast')).to_have_text('Presentation imported')
        load()
        item=page.locator('#world .item-image')
        expect(item).to_be_visible()
        if mobile:
            b=item.bounding_box()
            point=b['x']+b['width']/2,b['y']+b['height']/2
            page.touchscreen.tap(*point)
            page.touchscreen.tap(*point)
        else:
            item.dblclick()
        dialog=page.locator('#photo-dialog')
        expect(dialog).to_be_visible()
        expect(page.locator('#ph-fit')).to_have_attribute('aria-pressed','true')
        page.click('#ph-stretch')
        expect(page.locator('#ph-preview img')).to_have_css('object-fit','fill')
        expect(page.locator('#ph-fit')).to_have_attribute('aria-pressed','false')
        page.click('#ph-fit')
        expect(page.locator('#ph-preview img')).to_have_css('object-fit','contain')
        page.click('#ph-stretch')
        page.click('[data-mask="arch"]')
        expect(page.locator('#ph-stretch')).to_have_attribute('aria-pressed','false')
        expect(page.locator('#ph-preview img')).to_have_css('object-fit','cover')
        page.click('[data-filter="mono"]')
        page.click('#ph-flipX')
        page.fill('#ph-zoom','180')
        page.fill('#ph-brightness','115')
        page.fill('#ph-contrast','95')
        preview=page.locator('#ph-preview')
        expect(page.locator('#ph-fill')).to_have_attribute('aria-pressed','true')
        expect(preview.locator('img')).to_have_css('filter','grayscale(1) brightness(1.15) contrast(0.95)')
        preview.evaluate("e=>e.scrollIntoView({block:'center'})")
        box=preview.bounding_box()
        x,y=box['x']+box['width']/2,box['y']+box['height']/2
        if mobile and browser.browser_type.name=='chromium':
            touch=context.new_cdp_session(page)
            for i in range(10):
                touch.send('Input.dispatchTouchEvent',dict(type='touchMove' if i else 'touchStart',
                    touchPoints=[dict(x=x+i*2,y=y+i*1.5)]))
            touch.send('Input.dispatchTouchEvent',dict(type='touchEnd',touchPoints=[]))
        else:
            page.mouse.move(x,y)
            page.mouse.down()
            page.mouse.move(x+18,y+13,steps=6)
            page.mouse.up()
        preview.press('ArrowRight')
        assert dialog.evaluate('e=>e.scrollWidth<=e.clientWidth+1&&e.querySelector(".ph-body").scrollWidth<=e.clientWidth+1')
        if screenshots:
            dialog.screenshot(path=screenshots/('phone.png' if mobile else 'desktop.png'))
        page.click('#ph-apply')
        expect(dialog).to_have_count(0)
        expect(item.locator('[data-photo-mask="arch"]')).to_have_count(1)
        page.click('#undo')
        expect(item.locator('img')).to_have_css('filter','none')
        page.click('#redo')
        doc=download(page)
        stored=doc['frames'][0]['items'][0]
        for k,v in dict(mask='arch',filter='mono',brightness=115,contrast=95,zoom=180,
                        flipX=True,src=photo['src'],id='photo').items():
            assert stored[k]==v,k
        assert stored['cropX']>50 and stored['cropY']<50
        page.reload()
        expect(item.locator('[data-photo-mask="arch"]')).to_have_count(1)
        item.dblclick()
        page.click('#ph-reset')
        page.click('#ph-cancel')
        expect(item.locator('[data-photo-mask="arch"]')).to_have_count(1)
        print('PASS Drag mirrored crop, masks and filters, undo, redo, cancel and storage at',width)
        if not mobile:
            page.click('#edit-photo')
            page.set_input_files('#ph-file',dict(name='bad.png',mimeType='image/png',buffer=b'No image'))
            expect(page.locator('#ph-error')).not_to_be_empty()
            page.set_input_files('#ph-file',dict(name='other.png',mimeType='image/png',buffer=base64.b64decode(
                'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==')))
            expect(page.locator('#ph-error')).to_be_empty()
            page.click('#ph-apply')
            other=download(page)['frames'][0]['items'][0]
            assert other['src']!=stored['src']
            assert dict(other,src=stored['src'])==stored
            page.click('#undo')
            assert download(page)['frames'][0]['items'][0]==stored
            page.click('#file-toggle')
            with page.expect_download() as downloaded:
                page.click('#export-html')
                expect(page.locator('#export-originals')).to_contain_text('1 cropped or masked image')
                page.click('#export-save')
            path=work/'show.html'
            downloaded.value.save_as(path)
            player=context.new_page()
            player.goto(path.as_uri())
            shown=player.locator('.frame.is-current .item-image img')
            expect(shown).to_have_css('filter','grayscale(1) brightness(1.15) contrast(0.95)')
            assert 'PRIVATE NOTES' not in path.read_text()
            player.close()
            samples=page.evaluate("""async isFile=>{
              const load=name=>import(isFile?'orbit/'+name:'./'+name+'.js');
              const {audienceSnapshot}=await load('app');
              const {staticSlides}=await load('present/playback');
              const {slidePng}=await load('export/exports');
              const [slide]=staticSlides(audienceSnapshot());
              const blob=await slidePng(slide,1);
              const img=new Image();
              img.src=URL.createObjectURL(blob);
              await img.decode();
              const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
              canvas.width=img.width;canvas.height=img.height;ctx.drawImage(img,0,0);
              URL.revokeObjectURL(img.src);
              return [[500,515],[780,515],[500,310]].map(([x,y])=>Array.from(ctx.getImageData(x,y,1,1).data));
            }""",url.startswith('file:'))
            assert all(max(c[:3])-min(c[:3])<3 for c in samples[:2]),samples
            assert samples[0][0]>samples[1][0]+60 and samples[2][1]>160,samples
            if browser.browser_type.name=='chromium':
                page.click('#file-toggle')
                with page.expect_download() as saved:
                    page.click('#export-pptx-editable')
                with zipfile.ZipFile(saved.value.path()) as archive:
                    names=[n for n in archive.namelist() if n.startswith('ppt/media/image-') and n.endswith('.png')]
                    assert len(names)==1,names
                    image=base64.b64encode(archive.read(names[0])).decode()
                    pixels=page.evaluate("""async data=>{
                      const img=new Image(); img.src='data:image/png;base64,'+data;await img.decode();
                      const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
                      canvas.width=img.width;canvas.height=img.height;ctx.drawImage(img,0,0);
                      return [[0,0],[.5,.1],[.02,.92],[.98,.92]].map(([x,y])=>
                        Array.from(ctx.getImageData(img.width*x,img.height*y,1,1).data));
                    }""",image)
                    assert pixels[0][3]==0 and all(p[0]==p[1]==p[2] and p[3]==255 for p in pixels[1:]),pixels
                    assert pixels[2][0]>pixels[3][0]+60,pixels
            photo.update(mask='__proto__',filter='constructor',brightness=9999,contrast='-50')
            load()
            expect(item.locator('img')).to_have_css('filter','brightness(2)')
            clean=download(page)['frames'][0]['items'][0]
            assert 'mask' not in clean and 'contrast' not in clean and 'filter' not in clean
            print('PASS Image replacement, public export and untrusted input')
        assert not errors,errors[:2]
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
