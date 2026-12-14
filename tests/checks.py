"""Offline presentation diagnostics and direct navigation through the inspector."""
import argparse
import json
from pathlib import Path
import tempfile
from playwright.sync_api import sync_playwright,expect
from frame_sets import download,fixture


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
        dialog=page.locator('#deck-checks')
        def check():
            page.click('#file-toggle')
            page.click('#open-checks')
            expect(dialog).to_be_visible()
            assert dialog.evaluate("""e=>e.scrollWidth<=e.clientWidth+1&&e.scrollHeight<=e.clientHeight+1&&
              e.querySelector('.checks-list').scrollWidth<=e.querySelector('.checks-list').clientWidth+1""")
            assert 'Private cue' not in dialog.inner_text()
        check()
        expect(dialog.locator('.checks-summary')).to_contain_text('4 of 4 stops playable')
        page.keyboard.press('Escape')
        deck=fixture()
        deck['frames'][0]['title']='Clipped content with a very long name '*4
        deck['frames'][0]['items'][0].update(text='A long clipped line '*20,jumpId='gone')
        deck['frames'][1]['items']=[dict(id='link',type='circle',x=0,y=0,w=60,h=60,href='https://example.org/')]
        deck['story'].append(dict(type='stop',id='missing',target=dict(type='frame',frameId='absent')))
        page.set_input_files('#import-file',dict(name='test.orbit.json',mimeType='application/json',
                                                      buffer=json.dumps(deck).encode()))
        expect(page.locator('#toast')).to_have_text('Presentation imported')
        before=download(page)
        check()
        expect(dialog.locator('.checks-summary')).to_contain_text('4 of 5 stops playable')
        rows=dialog.locator('.checks-row')
        expect(rows.filter(has_text='Clipped title')).to_have_count(1)
        expect(rows.filter(has_text='Website link')).to_have_count(1)
        if screenshots:
            dialog.screenshot(path=screenshots/('phone.png' if mobile else 'desktop.png'))
        dialog.locator('.checks-filter button').nth(1).click()
        expect(rows).to_have_count(2)
        rows.filter(has_text='Skipped stop').click()
        expect(page.locator('.story-row.selected')).to_have_attribute('data-id','missing')
        check()
        rows.filter(has_text='Broken jump').click()
        expect(page.locator('#item-jump')).to_be_focused()
        assert download(page)==before
        check()
        dialog.locator('.checks-filter button').nth(2).click()
        expect(rows.filter(has_text='Broken jump')).to_have_count(0)
        rows.filter(has_text='Clipped text').click()
        expect(page.locator('#item-text')).to_be_focused()
        page.fill('#item-text','One')
        page.keyboard.press('Tab')
        check()
        expect(rows.filter(has_text='Clipped text')).to_have_count(0)
        page.keyboard.press('Escape')
        assert not errors,errors[:2]
        print('PASS Check presentation, issue filters, jump to editor, repair and verify at',width)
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
