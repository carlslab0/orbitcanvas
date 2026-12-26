"""Optional randomized rehearsal of the complete offline motion workflow.

For each seed edit a path, repeat the stop, undo/redo, export both formats,
reopen the editor and verify every vertex of the animation in the HTML player.
Example: python tests/browser/path_workflow.py dist/Orbit.html --rounds 12
"""
import argparse
import json
from pathlib import Path
import random
import tempfile
import time

from playwright.sync_api import sync_playwright, expect
from endurance import export
from gestures import fixture


def exercise(browser, url, work, seed):
    rand = random.Random(seed)
    n = [1, 2, 6, 14, 32, 63, 64][seed % 7]
    path = [[rand.randint(-242, 122), rand.randint(-70, 212)] for _ in range(n)]
    # Include coincident points to test zero-length segments.
    if n > 3 and seed % 2:
        path[2] = path[1].copy()
    deck = fixture()
    secret = f'Speaker-only cue {seed}'
    deck['story'][0].update(notes=secret, effects=[dict(
        itemId='rect', id='arrive', kind='fade-in', motion='path', path=path, duration=3500)])
    with browser.new_context(viewport=dict(width=rand.randint(1220, 1660), height=rand.randint(740, 1040))) as ctx:
        errors = []
        ctx.on('weberror', lambda e: errors.append(str(e.error)[:100]))
        for pattern in ['http://**/*', 'https://**/*']:
            ctx.route(pattern, lambda route: route.abort())
        page = ctx.new_page()
        page.set_default_timeout(12000)
        page.goto(url)
        expect(page.locator('#deck-name')).to_be_enabled()
        page.set_input_files('#import-file', dict(name='path.orbit.json', mimeType='application/json',
                                                  buffer=json.dumps(deck).encode()))
        expect(page.locator('#deck-name')).to_have_value('Navigation')
        page.click('#animation-tab')
        page.locator('.effect-list li').first.locator('summary').click()
        page.click('[data-edit-path]')
        page.click('#trail-mode')
        surface = page.locator('#trail-surface')
        for _ in range(min(n-1, rand.randint(0, 4))):
            surface.press('PageUp')
        index = int(page.inner_text('#trail-index').split('/')[0])-1
        assert int(page.input_value('#trail-y')) == path[index][1]
        if n == 64:
            surface.press('Insert')
            expect(page.locator('#trail-add')).to_be_disabled()
        surface.press('Shift+ArrowUp')
        path[index][1] -= 20
        page.click('#trail-save')
        page.click('#view-storyboard')
        page.click('#board-repeat')
        page.click('#board-apply')
        expect(page.locator('#story-count')).to_have_text('2')
        page.click('#undo')
        expect(page.locator('#story-count')).to_have_text('1')
        page.click('#redo')
        expect(page.locator('#story-count')).to_have_text('2')
        page.click('#file-toggle')
        page.click('#open-checks')
        expect(page.locator('.checks-summary')).to_contain_text('2 of 2 stops playable')
        assert secret not in page.inner_text('#deck-checks')
        page.keyboard.press('Escape')
        path_json = work/'story.orbit.json'
        saved = json.loads(export(page, 'deck', path_json))
        a, b = [stop['effects'][0] for stop in saved['story']]
        assert a['path'] == b['path'] == path
        assert a['id'] != b['id']
        assert all(stop['notes'] == secret for stop in saved['story'])
        page.reload()
        expect(page.locator('#story-count')).to_have_text('2')
        assert json.loads(export(page, 'deck', path_json)) == saved
        player = work/'show.html'
        assert secret.encode() not in export(page, 'html', player)
        page.close()
        show = ctx.new_page()
        show.goto(player.as_uri())
        obj = show.locator('.presentation .frame.is-current [data-item-id=rect]')
        expect(obj).to_have_css('opacity','0')
        expected = [[0, 0]]
        for coords in path:
            if coords != expected[-1]:
                expected.append(coords)
        for visit in range(2):
            show.keyboard.press('ArrowRight')
            tracks = obj.evaluate("""async e=>{
              const a=e.orbitEffect;
              a.pause();
              await a.ready;
              return a.effect.getKeyframes().map(f=>[f.computedOffset,
                ...f.translate.split(' ').map(parseFloat)]);
            }""")
            assert all(a[0] <= b[0] for a,b in zip(tracks, tracks[1:]))
            for stop in tracks:
                if len(stop) == 2:
                    stop.append(0)
            cursor = 0
            for point in reversed(expected):
                while cursor < len(tracks) and tracks[cursor][1:] != point:
                    cursor += 1
                assert cursor < len(tracks), (seed, point, tracks[:3])
                cursor += 1
            if not visit:
                show.keyboard.press('ArrowRight')
                expect(obj).to_have_css('opacity','0')
        assert not errors, errors[:2]
        return len(expected)*2


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('file', type=Path)
    parser.add_argument('--engine', choices=['chromium','firefox','webkit'], default='chromium')
    parser.add_argument('--rounds', type=int, default=1)
    parser.add_argument('--first', type=int, default=0)
    args = parser.parse_args()
    start = time.monotonic()
    with sync_playwright() as pw, tempfile.TemporaryDirectory() as work:
        browser = getattr(pw,args.engine).launch()
        vertices = 0
        for seed in range(args.first, args.first + args.rounds):
            vertices += exercise(browser, args.file.resolve(strict=True).as_uri(), Path(work), seed)
            print(f'{time.monotonic()-start:.1f}s {args.engine} · seed {seed} · {vertices} verified vertices', flush=True)
        browser.close()
        print(f'PASS {args.rounds} decks · {vertices} verified vertices')
