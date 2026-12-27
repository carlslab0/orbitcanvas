"""Round-trip image-heavy and near-limit .orbit projects in new profiles."""
import argparse
import base64
import json
from pathlib import Path
import struct
from tempfile import TemporaryDirectory
import zlib

from playwright.sync_api import expect, sync_playwright

LIMIT = 25 * 1024 ** 2


def picture(seed, height=960):
    # Uncompressed rows give a predictable size independent of the deflater.
    def chunk(tag, data):
        return struct.pack('>I', len(data)) + tag + data + struct.pack('>I', zlib.crc32(tag + data))

    header = struct.pack('>IIBBBBB', 1000, height, 8, 2, 0, 0, 0)
    rows = (b'\0' + bytes([seed, 100, 210]) * 1000) * height
    png = (b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', header)
           + chunk(b'IDAT', zlib.compress(rows, 0)) + chunk(b'IEND', b''))
    return 'data:image/png;base64,' + base64.b64encode(png).decode()


def source(boundary):
    frames = [dict(id=f'f{i}', title=f'Picture {i}', x=600*i,
                   items=[dict(id=f'p{i}', type='image', src=picture(i))]) for i in range(6)]
    story = [dict(type='stop', id=f's{i}', target=dict(type='frame', frameId=f'f{i}'),
                  notes=f'Private {i}') for i in range(6)]
    routes = [dict(id='main', name='Main'), dict(id='short', name='Brief',
              story=[dict(story[0], id='intro', notes='Short version')])]
    project = dict(version=8, title='Photos', frames=frames, story=story, routes=routes, activeRouteId='main')
    if boundary:
        # Keep the input just under 25 MiB. Defaults alone push even compact JSON over.
        frames[-1]['items'].append(dict(type='image', src=picture(8, 790)))
        room = LIMIT - len(json.dumps(project).encode())
        assert 0 < room < 10000, room
        story[-1]['notes'] += 'x' * (room - 1)
    return project


def save(page, path):
    with page.expect_download() as download:
        page.keyboard.press('Control+s')
    download.value.save_as(path)
    assert path.stat().st_size > LIMIT
    return json.loads(path.read_bytes())


def exercise(browser, url, work, boundary):
    data = source(boundary)
    original = work / 'photos.orbit'
    original.write_text(json.dumps(data))
    assert original.stat().st_size <= LIMIT
    if boundary:
        assert original.stat().st_size == LIMIT - 1
    backup = work / 'backup.orbit'
    with browser.new_context(locale='en-US') as ctx:
        page = ctx.new_page()
        page.goto(url)
        expect(page.locator('#file-toggle')).to_be_enabled()
        page.set_input_files('#import-file', original)
        expect(page.locator('#deck-name')).to_have_value('Photos', timeout=20000)
        if boundary:
            expect(page.locator('#toast')).to_contain_text('Large project imported')
        else:
            for _ in range(2):
                page.click('#duplicate-frame')
            expect(page.locator('#toast')).to_contain_text('Large project')
        saved = save(page, backup)
        assert len(saved['frames']) == (6 if boundary else 8)
        assert saved['routes'][1]['story'][0]['notes'] == 'Short version'
        assert saved['story'][0]['notes'] == 'Private 0'
        images = [item['src'] for frame in data['frames'] for item in frame['items']]
        if not boundary:
            images[1:1] = [images[0]] * 2
        assert [item['src'] for frame in saved['frames'] for item in frame['items']] == images

    if not boundary:
        # Older releases indented their backups, including oversized ones.
        backup.write_text(json.dumps(saved, indent=2))
    with browser.new_context(locale='en-US') as fresh:
        page = fresh.new_page()
        page.goto(url)
        expect(page.locator('#file-toggle')).to_be_enabled()
        before = page.input_value('#deck-name')
        prompts = []

        def respond(dialog):
            prompts.append(dialog.message)
            if len(prompts) == 1:
                dialog.dismiss()
            else:
                dialog.accept()

        page.on('dialog', respond)
        page.set_input_files('#import-file', backup)
        expect(page.locator('#deck-name')).to_have_value(before)
        page.set_input_files('#import-file', backup)
        expect(page.locator('#deck-name')).to_have_value('Photos', timeout=20000)
        assert len(prompts) == 2 and all('MiB' in message for message in prompts)
        assert save(page, work / 'reopened.orbit') == saved
        print('PASS Fresh profile, cancel and reopen', 'normalized' if boundary else 'duplicated', backup.stat().st_size)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url')
    parser.add_argument('--chromium')
    args = parser.parse_args()
    with sync_playwright() as pw, TemporaryDirectory() as work:
        with pw.chromium.launch(executable_path=args.chromium) as browser:
            for boundary in (False, True):
                exercise(browser, args.url, Path(work), boundary)
