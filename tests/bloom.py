"""Rehearse the Bloom template, its direct link and its portable player offline."""
import argparse
from pathlib import Path
import tempfile

from playwright.sync_api import sync_playwright,expect
from endurance import export
from frame_sets import download


def play(page, url, screens=None):
    page.goto(url)
    progress=page.locator('#presentation-progress')
    expect(progress).to_have_text('1 / 6')
    # A native WebKit select can supply a light backdrop under white timing text.
    interval=page.locator('.playback-tools select:visible')
    expect(interval).to_have_css('appearance','none')
    expect(interval).to_have_css('color','rgb(255, 255, 255)')
    expect(interval).to_have_css('background-color','rgb(65, 59, 97)')
    interval.select_option('10')
    expect(interval).to_have_value('10')

    count=0
    for target in [1,2,2,3,3,4,5,6]:
        if count:
            page.keyboard.press('ArrowRight')
        expect(progress).to_have_text(f'{target} / 6')
        active=page.locator('.presentation .frame.is-current')
        if target==5:
            expect(active).to_have_count(4)
            expect(page.locator('.presentation .connection-layer [data-from]')).to_have_count(3)
            expect(page.locator('.presentation .connection-layer text').first).to_have_css('stroke','rgb(255, 255, 255)')
        if count==1:
            expect(active.locator('.effect-hidden')).to_have_count(9)
        if count==2:
            expect(active.locator('.effect-hidden')).to_have_count(0)
        if screens:
            page.wait_for_timeout(120)
            page.screenshot(path=screens/f'{count}.png')
        count+=1
    page.locator('[data-jump-id="whole"]').click()
    expect(progress).to_have_text('5 / 6')


def run(browser, url, screens):
    errors=[]
    with browser.new_context(viewport=dict(width=1280,height=720),reduced_motion='reduce') as context:
        context.on('weberror',lambda e: errors.append(str(e.error)[:150]))
        editor=context.new_page()
        editor.goto(url)
        expect(editor.locator('#offline-state')).to_contain_text(
            'Offline editor' if url.startswith('file:') else 'Ready offline',timeout=20000)
        editor.fill('#deck-name','Keep this project')
        editor.press('#deck-name','Tab')
        expect(editor.locator('#save-status')).to_contain_text('Saved locally')
        if url.startswith('file:'):
            for pattern in ['http://**/*','https://**/*']:
                context.route(pattern,lambda route:route.abort())
        else:
            context.set_offline(True)
        player=context.new_page()
        play(player,url+'?demo=bloom',screens)
        player.close()
        editor.reload()
        expect(editor.locator('#deck-name')).to_have_value('Keep this project')
        editor.click('#templates')
        editor.get_by_role('button',name='Use Bloom · A tiny orchard').click()
        expect(editor.locator('#deck-name')).to_have_value('Bloom · A tiny orchard')
        editor.click('#file-toggle')
        editor.click('#open-checks')
        expect(editor.locator('.checks-summary')).to_contain_text('6 of 6 stops playable')
        results=editor.locator('.checks-row').all_inner_texts()
        assert not results, results[:3]
        editor.keyboard.press('Escape')
        deck=download(editor)
        assert len(deck['story'][1]['children'][0]['effects'])==9
        with tempfile.TemporaryDirectory() as work:
            player=Path(work)/'bloom.html'
            assert b'Ask the audience to imagine' not in export(editor,'html',player)
            play(editor,player.as_uri())
        assert not errors,errors[:2]
        print('PASS Bloom, nine simultaneous motion tracks, linked map, preflight, preserved project and offline playback')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url',nargs='?',default='http://127.0.0.1:3000/')
    parser.add_argument('--engine',choices=['chromium','firefox','webkit'],default='chromium')
    parser.add_argument('--screens',type=Path)
    args=parser.parse_args()
    with sync_playwright() as pw:
        browser=getattr(pw,args.engine).launch()
        if args.screens:
            args.screens.mkdir(exist_ok=True,parents=True)
        run(browser,args.url,args.screens)
        browser.close()
