"""Opening a deck or following a link must not silently disclose private data."""
import argparse
import base64
from html import escape
import json

from playwright.sync_api import expect, sync_playwright


def exercise(browser, url):
    with browser.new_context(locale='en-US', service_workers='block', reduced_motion='reduce') as context:
        context.set_default_timeout(7000)
        page = context.new_page()
        hits, errors = [], []
        context.on('weberror', lambda event: errors.append(str(event.error)))
        source = 'https://pictures.invalid/private.png?reader=one'

        redirect = 'https://pictures.invalid/redirect'
        unexpected = 'https://unlisted.invalid/hidden'
        page.goto(url)
        png = base64.b64decode(page.evaluate("document.createElement('canvas').toDataURL().split(',')[1]"))

        def picture(route):
            hits.append(route.request)
            headers = {'Access-Control-Allow-Origin': '*'}
            if route.request.url == redirect:
                return route.fulfill(status=302, headers={**headers, 'Location': unexpected})
            route.fulfill(content_type='image/png', headers=headers, body=png)

        context.route('https://pictures.invalid/**', picture)
        context.route(unexpected, picture)
        title = 'Private project'
        description = 'Sunrise over "Lake <Blue>" & islands'
        placeholder = description + ' · Linked picture blocked'
        data = dict(title=title, frames=[dict(title='Cover', items=[
            dict(id='online', type='image', text=description, src=source, x=80, y=180, w=220, h=120),
        ])])
        file = dict(name='private.orbit', mimeType='application/json', buffer=json.dumps(data).encode())
        blocked = page.locator('#viewport .blocked-picture')

        def load():
            page.set_input_files('#import-file', file)
            expect(page.locator('#deck-name')).to_have_value(title)
            expect(blocked).to_have_count(1)

        def permission(accept):
            page.click('#file-toggle')
            messages = []

            def answer(dialog):
                messages.append(dialog.message)
                dialog.accept() if accept else dialog.dismiss()

            page.once('dialog', answer)
            page.click('#linked-pictures')
            assert len(messages) == 1 and 'https://pictures.invalid' in messages[0]
            assert 'private.png' not in messages[0] and 'reader=one' not in messages[0]

        load()
        expect(blocked).to_have_accessible_name(placeholder)
        page.locator('#viewport [data-item-id="online"]').dblclick()
        expect(page.locator('#ph-tip')).to_contain_text('Load linked pictures')
        page.click('#ph-cancel')
        page.click('#present')
        expect(page.locator('#presentation .blocked-picture')).to_have_count(1)
        page.click('#exit-presentation')
        page.click('#open-export')
        page.select_option('#export-format', 'reading')
        with page.expect_download() as downloaded:
            page.click('#export-save')
        handout = downloaded.value.path().read_text()
        assert escape(placeholder) in handout and 'pictures.invalid' not in handout

        permission(False)
        warnings, downloads = [], []
        page.on('download', lambda download: downloads.append(download))

        def confirm_export(dialog):
            warnings.append(dialog.message)
            dialog.dismiss() if len(warnings) == 1 else dialog.accept()

        warning = 'One linked picture is blocked. Export with a placeholder?'
        page.once('dialog', confirm_export)
        page.click('#export-html')
        assert warnings == [warning] and not downloads and not hits
        page.click('#file-toggle')
        page.once('dialog', confirm_export)
        with page.expect_download() as downloaded:
            page.click('#export-html')
        html = downloaded.value.path().read_text()
        assert warnings == [warning, warning] and len(downloads) == 1
        assert 'pictures.invalid' not in html and 'Linked picture blocked' in html and 'Sunrise over' in html
        page.click('#file-toggle')
        with page.expect_download() as downloaded:
            page.click('#export-deck')
        assert source in downloaded.value.path().read_text()
        assert not hits

        def allow():
            permission(True)
            expect(page.locator('#viewport img[src^="data:image/png"]')).to_have_count(1)

        allow()
        assert len(hits) == 1 and 'referer' not in hits[0].headers and 'cookie' not in hits[0].all_headers()
        page.click('#file-toggle')
        with page.expect_download() as downloaded:
            page.click('#export-html')
        html = downloaded.value.path().read_text()
        assert 'pictures.invalid' not in html and 'data:image/png' in html and len(hits) == 1
        page.click('#file-toggle')
        page.click('#linked-pictures')
        expect(blocked).to_have_count(1)
        allow()
        load()
        allow()
        page.reload()
        expect(blocked).to_have_count(1)

        file['buffer'] = file['buffer'].replace(source.encode(), redirect.encode())
        load()
        permission(True)
        expect(page.locator('#toast')).to_contain_text('could not be loaded')
        assert [hit.url for hit in hits] == [source, source, source, redirect]
        expect(blocked).to_have_count(1)

        other = context.new_page()
        other.goto(url + '?demo=water-cycle#intro')
        expect(other.locator('#presentation-progress')).to_have_text('1 / 9')
        other.evaluate("location.hash = 'invalid=hidden'")
        other.wait_for_function("!location.hash")
        expect(other.locator('#link-notice')).to_have_count(0)
        expect(other.locator('#presentation-progress')).to_have_text('1 / 9')
        other.goto(url + '#unknown=opaque')
        expect(other.locator('#link-notice')).to_be_visible()
        assert 'opaque' not in other.url
        expect(other.locator('#deck-name')).to_have_value('')
        other.get_by_role('button', name='Open local editor').click()
        expect(other.locator('#deck-name')).to_have_value(title)
        expect(other.locator('#viewport .blocked-picture')).to_have_count(1)
        other.fill('#deck-name', 'Keep this edit')
        other.evaluate("location.hash = 'unknown=second'")
        notice = other.locator('dialog:has(#link-notice)')
        expect(notice).to_be_visible()
        assert 'second' not in other.url
        assert notice.evaluate("d => getComputedStyle(d, '::backdrop').backgroundColor") == 'rgb(245, 244, 251)'
        other.keyboard.press('Escape')
        expect(notice).to_be_visible()
        other.get_by_role('button', name='Open local editor').click()
        expect(other.locator('#deck-name')).to_have_value('Keep this edit')
        expect(other.locator('#undo')).to_be_enabled()
        assert not errors, errors
        print('PASS Block linked pictures until consent and isolate unsupported links from local projects')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url', nargs='?', default='http://127.0.0.1:3000/')
    parser.add_argument('--chromium')
    args = parser.parse_args()
    with sync_playwright() as pw, pw.chromium.launch(executable_path=args.chromium) as browser:
        exercise(browser, args.url)
