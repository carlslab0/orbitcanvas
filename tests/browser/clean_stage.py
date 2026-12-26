"""Measure frame isolation and letterboxing in the player and downloaded files.

Requires Playwright, Pillow and PyMuPDF. Pass a local editor URL and browser.
"""
import argparse
from io import BytesIO
import json
from pathlib import Path
import tempfile
from zipfile import ZipFile

import pymupdf
from PIL import Image
from playwright.sync_api import expect, sync_playwright


def fixture():
    # The second frame would normally be visible in the right letterbox bar.
    frames = [dict(id=name, title=title, x=x, y=-140, w=400, h=300,
                   backdrop=dict(kind='solid', color=color), items=[])
              for name, title, x, color in [('a', 'Central', -180, '#107052'),
                                             ('b', 'Neighbor', 230, '#ff1200')]]
    return dict(title='Clean stage', version=8, frames=frames,
                backdrop=dict(kind='solid', color='#17112b'),
                connections=[dict(id='link', **{'from': 'a', 'to': 'b', 'label': 'Then'})],
                story=[
                    dict(id='start', type='stop', target=dict(type='frame', frameId='a')),
                    dict(id='pair', type='stop', target=dict(type='wide', frameIds=['a', 'b'])),
                    dict(id='revisit', type='stop', target=dict(type='frame', frameId='a')),
                ])


def check_pixels(image, label):
    def sample(x, y, color):
        point = image.getpixel((round(x * image.width), round(y * image.height)))[:3]
        assert max(abs(p - c) for p, c in zip(point, color)) < 12, (label, x, y, point, color)
    for x in [.055, .947]:
        sample(x, .55, (23, 17, 43))
    # Sample outside the floating controls at top right and bottom center.
    for x, y in [(.14, .023), (.14, .975), (.86, .975), (.5, .023)]:
        sample(x, y, (16, 112, 82))


def check_stage(page, label):
    stage = page.locator('.presentation.clean-stage')
    expect(stage.locator('.frame.is-current')).to_have_attribute('data-frame-id', 'a')
    expect(stage.locator('[data-frame-id=b]')).to_be_hidden()
    expect(stage.locator('.connection-layer')).to_be_hidden()
    page.wait_for_function("""() => {
        const rect = document.querySelector('.presentation .frame.is-current')?.getBoundingClientRect();
        return rect && Math.abs(rect.x - innerWidth / 8) < .5 && Math.abs(rect.y) < .5
          && Math.abs(rect.width - innerWidth * .75) < .5 && Math.abs(rect.height - innerHeight) < .5;
    }""")
    check_pixels(Image.open(BytesIO(page.screenshot())), label)


def run(browser, url, work):
    context = browser.new_context(viewport=dict(width=1280, height=720), reduced_motion='reduce')
    errors = []
    context.on('weberror', lambda err: errors.append(str(err.error)[:250]))
    page = context.new_page()
    context.set_default_timeout(12000)
    page.goto(url)
    expect(page.locator('#stop-stage')).to_have_value('clean')
    page.set_input_files('#import-file', dict(name='stage.orbit.json', mimeType='application/json',
                                              buffer=json.dumps(fixture()).encode()))
    expect(page.locator('#deck-name')).to_have_value('Clean stage')
    expect(page.locator('#stop-stage')).to_have_value('context')
    page.select_option('#stop-stage', 'clean')
    page.click('#undo')
    expect(page.locator('#stop-stage')).to_have_value('context')
    page.click('#redo')
    expect(page.locator('#stop-stage')).to_have_value('clean')
    page.reload()
    expect(page.locator('#stop-stage')).to_have_value('clean')
    page.click('#present')
    check_stage(page, 'player HD')
    page.click('#presenter-toggle')
    with page.expect_popup() as event:
        page.click('#audience-open')
    audience = event.value
    page.click('#presenter-toggle')
    audience.set_viewport_size(dict(width=1920, height=1080))
    check_stage(audience, 'projector Full HD')
    page.keyboard.press('e')
    for view in (page, audience):
        expect(view.locator('.presentation [data-frame-id=b]')).to_be_visible()
    page.keyboard.press('Escape')
    check_stage(page, 'resume player')
    check_stage(audience, 'resume projector')
    page.keyboard.press('ArrowRight')
    for view in (page, audience):
        expect(view.locator('.presentation.is-group .frame.is-current')).to_have_count(2)
        expect(view.locator('.presentation .connection-layer')).to_be_visible()
    page.keyboard.press('ArrowRight')
    expect(page.locator('.presentation [data-frame-id=b]')).to_be_visible()
    page.emulate_media(reduced_motion='no-preference')
    page.keyboard.press('ArrowLeft')
    page.keyboard.press('ArrowLeft')
    check_stage(page, 'cancelled flight')
    page.click('#exit-presentation')

    def export(kind):
        page.click('#open-export')
        page.select_option('#export-format', kind)
        expect(page.locator('#export-preview .clean-stage .frame.is-current')).to_have_count(1)
        expect(page.locator('#export-preview [data-frame-id=b]')).to_be_hidden()
        with page.expect_download(timeout=40000) as event:
            page.click('#export-save')
        path = work / event.value.suggested_filename
        event.value.save_as(path)
        return path

    check_pixels(Image.open(export('png')), 'PNG')
    with pymupdf.open(export('pdf'), filetype='pdf') as pdf:
        pix = pdf[0].get_pixmap()
        check_pixels(Image.frombytes('RGB', (pix.width, pix.height), pix.samples), 'PDF')
    for kind in ['pptx', 'pptx-editable']:
        with ZipFile(export(kind)) as archive:
            media = [entry for entry in archive.namelist() if entry.startswith('ppt/media/') and not entry.endswith('/')]
            check_pixels(Image.open(BytesIO(archive.read(media[0]))), kind)
            if kind == 'pptx-editable':
                data = archive.read('ppt/slides/slide1.xml')
                assert b'Central' in data and b'Neighbor' not in data
    path = export('html')
    reader = context.new_page()
    reader.goto(path.as_uri())
    check_stage(reader, 'offline HD')
    reader.set_viewport_size(dict(width=1920, height=1080))
    check_stage(reader, 'offline Full HD')
    reader.keyboard.press('ArrowRight')
    expect(reader.locator('.presentation.is-group .frame.is-current')).to_have_count(2)
    assert not errors, errors[:2]
    context.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url', nargs='?', default='http://127.0.0.1:3000/')
    parser.add_argument('--engine', choices=['chromium', 'firefox', 'webkit'], default='chromium')
    args = parser.parse_args()
    with sync_playwright() as pw, tempfile.TemporaryDirectory() as work:
        browser = getattr(pw, args.engine).launch()
        run(browser, args.url, Path(work))
        browser.close()
        print('PASS Clean and Context in player, projector, previews, HTML, PNG, PDF and both PPTX formats')
