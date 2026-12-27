"""Reorder, revisit and inspect real camera previews across nested sections."""
import argparse
import json
from pathlib import Path
import tempfile
from playwright.sync_api import sync_playwright,expect
from frame_sets import download
from navigator import fixture,SECRET,HIDDEN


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
        board=page.locator('#storyboard')
        def check_bounds():
            assert board.evaluate("""e=>e.scrollWidth<=e.clientWidth+1&&e.scrollHeight<=e.clientHeight+1&&
              e.querySelector('.board-grid').scrollWidth<=e.querySelector('.board-grid').clientWidth+1""")
        (page.tap if mobile else page.click)('#view-storyboard')
        expect(board).to_be_visible()
        expect(board.locator('.presentation .frame.is-current')).to_have_count(4)
        check_bounds()
        if screenshots:
            board.screenshot(path=screenshots/('phone.png' if mobile else 'desktop.png'))
        page.click('#board-later')
        page.click('#board-repeat')
        expect(board.locator('.board-card')).to_have_count(5)
        page.click('#board-close')
        expect(page.locator('#view-map')).to_have_attribute('aria-pressed', 'true')
        assert len(download(page)['story'])==4
        deck=fixture(54)
        page.set_input_files('#import-file',dict(name='test.orbit.json',mimeType='application/json',
                                                      buffer=json.dumps(deck).encode()))
        expect(page.locator('#toast')).to_have_text('Presentation imported')
        expect(page.locator('#view-slides')).to_have_attribute('aria-pressed', 'true')
        before=download(page)
        page.keyboard.press('b')
        cards=board.locator('.board-card')
        selected=board.locator('.board-card[aria-pressed=true]')
        def order():
            return cards.evaluate_all('cards=>cards.map(n=>n.dataset.stop)')
        expect(cards).to_have_count(54)
        expect(board).not_to_contain_text(SECRET)
        expect(board).not_to_contain_text(HIDDEN)
        expect(board.locator('img[src=x]')).to_have_count(0)
        expect(cards.first.locator('.item-text')).to_have_css('opacity','0')
        check_bounds()
        assert 1<board.locator('.board-card .presentation').count()<32
        page.click('#board-end')
        expect(cards.first.locator('.item-text')).to_have_css('opacity','1')
        if screenshots:
            board.screenshot(path=screenshots/('results-phone.png' if mobile else 'results.png'))
        page.click('#board-start')
        expect(cards.first.locator('.item-text')).to_have_css('opacity','0')
        if not mobile:
            # The next section starts on a new visual row even after a short one.
            cards.nth(4).click()
            horizontal=cards.nth(4).evaluate('n=>n.offsetLeft')
            adjacent=cards.evaluate_all('''(cards,x)=>{
              const options=cards.filter(n=>n.offsetTop===cards[5].offsetTop);
              return options.sort((a,b)=>Math.abs(a.offsetLeft-x)-Math.abs(b.offsetLeft-x))[0].dataset.stop;
            }''',horizontal)
            cards.nth(4).press('ArrowDown')
            expect(selected).to_have_attribute('data-stop',adjacent)
            selected.press('ArrowUp')
            expect(selected).to_have_attribute('data-stop','visit-5')
            cards.first.click()
            dest=cards.nth(1)
            dest_width=dest.bounding_box()['width']
            cards.first.drag_to(dest,target_position=dict(x=dest_width-10,y=30))
            assert order()[:2]==['visit-2','visit-1']
            page.click('#board-reset')
            assert order()[:2]==['visit-1','visit-2']
            cards.first.press('End')
            expect(selected).to_have_attribute('data-stop','visit-54')
            expect(selected.locator('.item-text')).to_have_text('Reveal 54')
            cards.last.press('Home')
            cards.first.press('Alt+ArrowRight')
        else:
            cards.first.tap()
            page.tap('#board-later')
        assert order()[:2]==['visit-2','visit-1']
        page.select_option('#board-section','part-2')
        assert order()[0]=='visit-2' and order()[-1]=='visit-1'
        expect(selected.locator('.item-text')).to_have_text('Reveal 1')
        page.click('#board-repeat')
        assert len(order())==55 and order()[-1].startswith('stop-')
        copy_id=order()[-1]
        expect(selected.locator('.item-text')).to_have_text('Reveal 1')
        page.click('#board-apply')
        after=download(page)
        first,second=after['story']
        assert len(first['children'])==4 and second['children'][-2]['id']=='visit-1'
        repeated=second['children'][-1]
        base=second['children'][-2]
        assert repeated['id']==copy_id and repeated['notes']==SECRET and repeated['target']==base['target']
        assert repeated['effects'][0]['id']!=base['effects'][0]['id']
        assert after['frames']==before['frames']
        page.click('#undo')
        assert download(page)==before
        page.click('#redo')
        assert download(page)==after
        page.reload()
        expect(page.locator('#story-count')).to_have_text('55')
        page.keyboard.press('b')
        cards.last.click()
        page.click('#board-open')
        expect(board).to_have_count(0)
        expect(page.locator('.story-row.selected')).to_have_attribute('data-id',copy_id)
        expect(page.locator('#view-slides')).to_have_attribute('aria-pressed', 'true')
        expect(page.locator('#world .frame:visible')).to_have_attribute('data-frame-id','scene-1')
        assert not errors,errors[:2]
        print('PASS Live previews, lazy rendering, cross-section move, repeat, undo and open stop at',width)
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
