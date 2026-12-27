"""Find tools, insert objects, and focus individual results without changing the deck."""
import argparse
import json
from pathlib import Path
import tempfile
from playwright.sync_api import sync_playwright,expect
from frame_sets import download
from navigator import fixture,SECRET,HIDDEN


def localized_commands(browser, url):
    for locale, menu, name in [('de-DE', 'Kopie speichern', 'Bearbeitbare Datei speichern'),
                               ('en-US', 'Save a copy', 'Save editable file')]:
        with browser.new_context(locale=locale, reduced_motion='reduce') as context:
            page = context.new_page()
            page.goto(url)
            expect(page.locator('#file-toggle')).to_be_enabled()
            original = download(page)
            query = page.locator('#editor-search-query')
            results = page.locator('#editor-search-list strong')
            for term in (menu, name):
                page.click('#find-tools')
                query.fill(term)
                expect(results).to_have_text([name])
                with page.expect_download() as save:
                    if term == menu:
                        query.press('Enter')
                    else:
                        results.click()
                assert json.loads(save.value.path().read_bytes()) == original
            page.click('#find-tools')
            query.fill('Folie' if locale == 'de-DE' else 'Slide')
            frame = 'Rahmen' if locale == 'de-DE' else 'Frame'
            expect(page.locator('#editor-search-list').get_by_text(frame, exact=True)).to_have_count(1)
            query.press('Escape')
            for flag in ('hidden', 'disabled'):
                button = page.locator('#export-deck')
                button.evaluate('(button, flag) => button[flag] = true', flag)
                page.click('#find-tools')
                query.fill(menu)
                expect(results).to_have_count(0)
                query.press('Escape')
                button.evaluate('(button, flag) => button[flag] = false', flag)
            print('PASS Localized menu labels, synonyms and available commands', locale)


def run(browser, url, work, mobile, screenshots):
    width,height=(320,680) if mobile else (1360,820)
    with browser.new_context(locale='en-US',viewport=dict(width=width,height=height),has_touch=mobile,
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
        query=page.locator('#editor-search-query')
        panel=page.locator('#finder')
        def check_bounds():
            assert panel.evaluate("""e=>e.scrollWidth<=e.clientWidth+1&&e.scrollHeight<=e.clientHeight+1&&
              e.querySelector('#editor-search-list').scrollWidth<=e.querySelector('#editor-search-list').clientWidth+1""")
        if mobile:
            page.tap('#find-tools')
        else:
            page.keyboard.press('/')
        expect(query).to_be_focused()
        check_bounds()
        if screenshots:
            panel.screenshot(path=screenshots/('phone.png' if mobile else 'desktop.png'))
        await_results=panel.locator('[role=option][aria-selected=true]')
        query.fill('zoom out')
        expect(await_results).to_contain_text('Zoom out to several frames')
        query.fill('Circle')
        query.press('Enter')
        expect(panel).to_have_count(0)
        expect(page.locator('#world .item-circle.selected')).to_have_count(1)
        page.click('#find-tools')
        query.fill('storyboard')
        query.press('Enter')
        expect(page.locator('#storyboard')).to_be_visible()
        page.click('#board-close')
        deck=fixture(54)
        page.set_input_files('#import-file',dict(name='test.orbit.json',mimeType='application/json',
                                                      buffer=json.dumps(deck).encode()))
        expect(page.locator('#toast')).to_have_text('Presentation imported')
        before=download(page)
        page.keyboard.press('Control+k')
        query.fill('cafe')
        expect(await_results).to_contain_text('Café')
        expect(panel.locator('img')).to_have_count(0)
        query.fill(SECRET)
        expect(panel).to_contain_text('No results')
        query.press('Enter')
        expect(panel).to_be_visible()
        query.fill('Reveal 54')
        panel.locator('.editor-search-filters button').nth(2).click()
        expect(await_results).to_contain_text('Reveal 54')
        query.press('Enter')
        expect(page.locator('#item-text')).to_have_value('Reveal 54')
        expect(page.locator('#item-text')).to_be_focused()
        page.keyboard.type('/')
        expect(panel).to_have_count(0)
        # Use the platform's native undo shortcut in a focused textarea.
        page.keyboard.press('ControlOrMeta+z')
        expect(page.locator('#item-text')).to_have_value('Reveal 54')
        page.keyboard.press('Tab')
        page.click('#find-tools')
        for _ in range(10):
            query.press('PageDown')
        assert panel.locator('[role=option]').count()>40
        query.fill('stop 53')
        expect(await_results).to_contain_text('Stop 53')
        check_bounds()
        if screenshots:
            panel.screenshot(path=screenshots/('jump-phone.png' if mobile else 'jump.png'))
        query.press('Enter')
        expect(page.locator('.story-row.selected')).to_have_attribute('data-id','visit-53')
        assert download(page)==before
        assert not errors,errors[:2]
        print('PASS Find commands, insert, search the deck, keyboard navigation and notes privacy at',width)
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
        localized_commands(browser,args.url)
        for mobile in (False,True):
            run(browser,args.url,Path(work),mobile,args.screens)
        browser.close()
