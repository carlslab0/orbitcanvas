"""First visit, library safety and audience review in a real browser."""
import argparse
import json
from pathlib import Path
import tempfile
from zipfile import ZipFile

from playwright.sync_api import expect, sync_playwright
from publish import SECRET, fixture


def run(browser, url, work, width, screens):
    mobile = width == 320
    with browser.new_context(viewport=dict(width=width, height=680 if mobile else 820),
                             has_touch=mobile, reduced_motion='reduce') as context:
        errors = []
        context.on('weberror', lambda e: errors.append(str(e.error)[:150]))
        if url.startswith('file:'):
            for pattern in ['http://**/*', 'https://**/*']:
                context.route(pattern, lambda route: route.abort())
        page = context.new_page()
        page.set_default_timeout(7000)
        page.goto(url)
        welcome = page.locator('#welcome')
        expect(welcome).to_be_visible()
        expect(page.locator('dialog[open]')).to_have_count(0)
        sample = page.locator('#deck-name').input_value()

        def screenshot(name):
            if screens:
                page.screenshot(path=screens / f'{name}-{width}.png')

        screenshot('editor')
        for widget in [welcome, page.locator('.app-header')]:
            assert widget.evaluate('e => e.scrollWidth <= e.clientWidth + 1'), 'overflow at ' + str(width)
        page.click('#welcome-tour')
        position = page.locator('#template-position')
        expect(position).to_contain_text('Around the neighborhood')
        screenshot('map')
        park = page.get_by_role('button', name='Zoom to Park')
        park.click()
        expect(position).to_contain_text('Park')
        screenshot('zoom')
        page.click('#template-map')
        expect(position).to_contain_text('Around the neighborhood')
        expect(park).to_be_focused()
        page.keyboard.press('Enter')
        expect(page.locator('#template-map')).to_be_focused()
        page.keyboard.press('Enter')
        expect(position).to_contain_text('Around the neighborhood')
        page.click('#template-close')
        expect(page.locator('#deck-name')).to_have_value(sample)
        if mobile:
            path = work / 'Travel.pptx'
            with ZipFile(path, 'w') as archive:
                archive.writestr('ppt/presentation.xml', '''<p:presentation xmlns:p="p" xmlns:r="r">
                    <p:sldIdLst><p:sldId r:id="main"/></p:sldIdLst>
                    <p:sldSz cx="12192000" cy="6858000"/></p:presentation>''')
                archive.writestr('ppt/_rels/presentation.xml.rels', '''<Relationships>
                    <Relationship Id="main" Target="slides/slide1.xml"/></Relationships>''')
                archive.writestr('ppt/slides/slide1.xml', '''<p:sld xmlns:p="p" xmlns:a="a">
                    <p:cSld><p:spTree><p:sp><p:spPr>
                    <a:xfrm><a:off x="0" y="0"/><a:ext cx="5080000" cy="1270000"/></a:xfrm></p:spPr>
                    <p:txBody><a:p><a:r><a:t>Travel</a:t></a:r></a:p></p:txBody>
                    </p:sp></p:spTree></p:cSld></p:sld>''')
            with page.expect_file_chooser() as picker:
                page.click('#welcome-import')
            picker.value.set_files(path)
            page.click('#ppt-add')
            expect(page.locator('#deck-name')).to_have_value('Travel')
        else:
            page.click('#welcome-blank')
            expect(page.locator('#world .frame-item')).to_have_count(0)
        expect(welcome).to_be_hidden()
        expect(page.locator('#world .frame')).to_have_count(1)
        page.reload()
        expect(page.locator('#world .frame')).to_have_count(1)
        expect(welcome).to_be_hidden()
        page.click('#file-toggle')
        page.click('#open-library')
        expect(page.locator('.library-card')).to_have_count(2)
        page.locator('.library-card').filter(has_text=sample).locator('[data-action=open]').click()
        expect(page.locator('#world .frame-title').first).to_have_text('Beyond the Horizon')
        expect(welcome).to_be_hidden()
        print('PASS Trial, save a new deck, reload and reopen original at', width)

        deck = fixture()
        deck['frames'][1]['x'] = 730
        deck['frames'][2]['x'] = 1460
        deck['story'][1]['stage'] = 'context'
        deck['story'][2]['stage'] = 'clean'
        page.set_input_files('#import-file', dict(name='legacy.orbit.json', mimeType='application/json',
                                                  buffer=json.dumps(deck).encode()))
        expect(page.locator('#toast')).to_have_text('Presentation imported')
        page.click('#check-now')
        warning = page.locator('.checks-row').filter(has_text='Neighboring frame visible')
        expect(warning).to_have_count(1)
        page.click('#preview-audience')
        preview = page.locator('#checks-preview')
        status = preview.locator('[role=status]')
        expect(status).to_contain_text('Reveal 0 / 1')
        assert SECRET not in preview.inner_html()
        page.keyboard.press('ArrowRight')
        expect(status).to_contain_text('Reveal 1 / 1')
        screenshot('audience')
        preview.get_by_role('button', name='Next moment').click()
        expect(status).to_contain_text('2 / 3')
        page.keyboard.press('Escape')
        warning.click()
        expect(page.locator('#stop-stage')).to_be_focused()
        page.select_option('#stop-stage', 'clean' if mobile else 'context')
        page.click('#check-now')
        expect(page.locator('#deck-checks')).to_be_visible()
        expect(warning).to_have_count(0)
        assert not errors, errors[:2]
        print('PASS Warning only for unchosen context, preview and repair at', width)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url', nargs='?', default='http://127.0.0.1:3000/')
    parser.add_argument('--engine', choices=['chromium', 'firefox', 'webkit'], default='chromium')
    parser.add_argument('--screens', type=Path)
    args = parser.parse_args()
    with sync_playwright() as pw, tempfile.TemporaryDirectory() as work:
        browser = getattr(pw, args.engine).launch()
        if args.screens:
            args.screens.mkdir(exist_ok=True, parents=True)
        for width in (1360, 320):
            run(browser, args.url, Path(work), width, args.screens)
        browser.close()
