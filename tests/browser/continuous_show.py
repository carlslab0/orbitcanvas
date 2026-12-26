"""Rehearse a real-time looping offline show with a second display.

Example: python tests/browser/continuous_show.py file:///.../Orbit.html --interval 10 --loops 12
Each pass has 14 stops and 14 reveals. No mocked timers are used.
"""
import argparse
import csv
from io import StringIO
import time
from playwright.sync_api import sync_playwright, expect
from navigator import SECRET, HIDDEN, fixture, prepare, stage_at


def seconds(text):
    minutes, seconds = text.split(':')
    return int(minutes)*60 + int(seconds)


def projector(page, number=1, visible=False):
    with page.expect_popup() as event:
        page.click('#audience-open')
    display = event.value
    stage_at(display,number,visible)
    text = display.content()
    assert SECRET not in text and HIDDEN not in text
    assert display.locator('#pace-panel,.stop-finder,#presenter-panel,#private-notes').count() == 0
    return display


def report(page):
    if not page.locator('#pace-report').evaluate('el => el.open'):
        page.locator('#pace-report summary').click()
    with page.expect_download() as save:
        page.click('#pace-export')
    text = save.value.path().read_text(encoding='utf-8-sig')
    assert SECRET not in text and HIDDEN not in text
    save.value.delete()
    return list(csv.reader(StringIO(text)))[1:]


def moving_deck():
    deck = fixture()
    def moves(steps):
        for stop in steps:
            if stop["type"] == "section":
                moves(stop["children"])
                continue
            index = int(stop["id"].split("-")[1])
            stop["transition"] = {
                "travel": ["direct", "custom", "cut", "wide"][index % 4],
                "duration": 800 + index * 33, "bend": (-1)**index * 40 * index,
                "pullback": 20 + 4 * index, "easing": ["smooth", "linear", "classic"][index % 3],
            }
    moves(deck["story"])
    return deck


def check_landing(stage):
    # The reveal occurs one complete timer interval after the move.
    # Verify a centered landing in screen coordinates after zoom and resize.
    x,y = stage.evaluate("""world => {
        const area = world.parentElement.getBoundingClientRect();
        const frame = world.querySelector('.frame.is-current').getBoundingClientRect();
        return [frame.left + frame.width/2 - area.left - area.width/2,
                frame.top + frame.height/2 - area.top - area.height/2];
    }""")
    assert max(abs(x),abs(y)) < 1, (x,y)


def show(browser,url,loops,interval,ink=False):
    errors = []
    ctx = browser.new_context(viewport=dict(width=1480,height=900))
    ctx.on('weberror',lambda e: errors.append(str(e.error)[:150]))
    page = ctx.new_page()
    page.set_default_timeout(12000)
    if url.startswith('file:'):
        ctx.route('http://**/*',lambda route:route.abort())
        ctx.route('https://**/*',lambda route:route.abort())
    prepare(page,url,moving_deck())
    page.click('#present')
    page.click('#presenter-toggle')
    page.fill('#pace-minutes','1')
    page.press('#pace-minutes','Tab')
    display = projector(page)
    page.select_option('.playback-tools select',str(interval))
    page.click('.repeat-toggle')
    if ink:
        from presenter_ink import PAINT, feature, draw, expect_position, expect_pen
        page.keyboard.press('p')
        expect_pen(page)
        expect_pen(display)
    page.click('#pace-restart')
    start = time.monotonic()
    page.click('.auto-toggle')
    measurements = []
    visits = 0
    for step in range(loops*28):
        at = step % 28
        stop = at//2 + 1
        visible = bool(at%2)
        # Match both the stop and its reveal, so even a skipped fade is a failure.
        page.wait_for_function("""([id, visible]) => {
            const frame = document.querySelector('#presentation-world .frame.is-current');
            if (!frame || frame.dataset.frameId !== id) return false;
            return !frame.querySelector('.frame-item.effect-hidden') === visible;
        }""",arg=[f'scene-{stop}',visible],timeout=interval*1000+6500,polling=100)
        stage_at(display,stop,visible)
        now = time.monotonic()
        if measurements:
            gap = now-measurements[-1]
            assert .55*interval < gap < interval+4, (step,gap)
        measurements.append(now)
        if visible:
            check_landing(page.locator('#presentation-world'))
            check_landing(display.locator('body > .presentation > .viewport > .world'))
        else:
            visits += 1
            expect(page.locator('#presentation-progress')).to_have_text(f'{stop} / 14')
            expect(page.locator('#private-notes')).to_have_text(SECRET)
        if at in (0,10,20):
            width,height = [(1280,720),(1024,768),(720,960),(1600,900)][visits%4]
            display.set_viewport_size(dict(width=width,height=height))
            stage_at(display,stop,visible)
        if ink:
            if visible:
                draw(page,feature(page,.27,.23),feature(page,.7,.84))
                expect(page.locator(PAINT)).to_have_count(1)
                expect(display.locator(PAINT)).to_have_count(1)
                expect_position(page)
                expect_position(display)
            else:
                expect(page.locator(PAINT)).to_have_count(0)
                expect(display.locator(PAINT)).to_have_count(0)
        if step and at == 13 and step//28%2 == 1 and interval >= 5:
            display.close()
            display = projector(page,stop,visible)
            if ink:
                expect_position(display)
        if step and step%7 == 6:
            elapsed = seconds(page.inner_text('#elapsed'))
            assert abs(elapsed - (now-start)) <= 2.5, (elapsed,now-start)
            assert not errors,errors[:2]
            expect(page.locator('.auto-toggle')).to_have_attribute('aria-pressed','true')
            print(f'{now-start:.1f}s · {step+1} projector states · {visits} visits · clock {elapsed}s',flush=True)
    page.click('.auto-toggle')
    page.click('#pace-pause')
    elapsed = time.monotonic() - start
    rows = report(page)
    total = float(rows[0][3])
    assert abs(total-elapsed) <= 2.5, (rows[0],elapsed)
    assert int(rows[0][2]) == loops*14 and len(rows)==15, rows
    assert all(int(row[2]) == loops for row in rows[1:]), rows
    assert abs(sum(float(row[3]) for row in rows[1:]) - total) <= .8, rows
    assert not errors,errors[:2]
    page.click('#exit-presentation')
    gaps = [b-a for a,b in zip(measurements,measurements[1:])]
    print(f'PASS {len(measurements)} synchronized states, {visits} visits, {elapsed:.1f}s, '
          f'intervals {min(gaps):.2f}–{max(gaps):.2f}s, recorded {total:.1f}s')
    ctx.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url',nargs='?',default='http://127.0.0.1:3000/')
    parser.add_argument('--engine',choices=['chromium','firefox','webkit'],default='chromium')
    parser.add_argument('--loops',type=int,default=1)
    parser.add_argument('--ink',action='store_true',help='Draw on every reveal and check projector alignment and clearing.')
    parser.add_argument('--interval',type=int,choices=[2,5,10,15,30,60],default=2)
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = getattr(pw,args.engine).launch()
        show(browser,args.url,max(1,args.loops),args.interval,args.ink)
        browser.close()
