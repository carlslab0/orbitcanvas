"""Rehearse short audio and video loops in a downloaded presentation without a network.

Requires the same WAV and WebM support as tests/browser/media_trim.py. Pass --seconds
1800 to check for stalled playback over half an hour at varying playback rates.
"""
import argparse
import base64
import json
from pathlib import Path
import tempfile
import time

from playwright.sync_api import sync_playwright, expect
from media_trim import silence, VIDEO, save


def make_deck():
    def clip(kind, data, mime, x, start, end):
        return dict(id=kind, type=kind, src=f'data:{mime};base64,'+base64.b64encode(data).decode(),
                    text=kind, w=310, h=170, x=x, y=180, clipStart=start, clipEnd=end,
                    muted=True, playOnEntry=True, loop=True)
    return dict(title='Cycles',version=8,frames=[
        dict(id='music', x=0, y=0, w=830, h=465, title='Music',items=[
            clip('audio',silence(),'audio/wav',40,.5,2.25),
            clip('video',VIDEO,'video/webm',480,.35,1.66)]),
        dict(id='end', x=1260, y=0, w=830, h=465, title='End',items=[])
    ],story=[dict(type='stop',id='visit-'+k,notes='private note',target=dict(type='frame',frameId=k),
                  transition=dict(travel='cut')) for k in ('music','end')])


def run(browser, url, work, seconds):
    context = browser.new_context(viewport={'width':1450,'height':920},reduced_motion='reduce')
    if url.startswith('file:'):
        for pattern in ['http://**/*','https://**/*']:
            context.route(pattern, lambda route: route.abort())
    errors = []
    context.on('weberror',lambda e: errors.append(str(e.error)[:150]))
    page = context.new_page()
    page.goto(url)
    expect(page.locator('#deck-name')).to_be_enabled()
    page.set_input_files('#import-file', dict(name='cycles.orbit.json',mimeType='application/json',
                                              buffer=json.dumps(make_deck()).encode()))
    expect(page.locator('#deck-name')).to_have_value('Cycles')
    html = save(page,work,'html')
    assert b'private note' not in html.read_bytes()
    if not url.startswith('file:'):
        for pattern in ['http://**/*','https://**/*']:
            context.route(pattern, lambda route: route.abort())
    page.close()
    player = context.new_page()
    player.set_default_timeout(12000)
    player.goto(html.as_uri())
    player.wait_for_function("""() => ['audio','video'].every(tag =>
      document.querySelector(tag)?.readyState >= 2)""")
    player.evaluate("""async () => {
        window.players = [...document.querySelectorAll('audio,video')];
        for (const clip of players) {
            clip.wraps = 0;
            clip.addEventListener('seeking', () => {
                if (Math.abs(clip.currentTime-Number(clip.dataset.clipStart)) < .07) clip.wraps++;
            });
            if (clip.paused) await clip.play();
        }
    }""")
    start = time.monotonic()
    visits = 1
    turns = 0
    while time.monotonic()-start < seconds or turns < 2:
        rate = [1,1.25,1.5,.75][turns%4]
        before = player.evaluate("""rate => players.map(clip=>{
          clip.playbackRate=rate;
          return clip.wraps;
        })""",rate)
        # Observe natural loops before a navigation or resize can cause a seek.
        player.wait_for_function("""before => players.every((clip,i) =>
          !clip.paused && clip.wraps>=before[i]+3 && !clip.error)""",arg=before)
        counts = player.evaluate("() => players.map(p=>p.wraps)")
        turns += 1
        if turns % 5 == 0:
            player.keyboard.press('ArrowRight')
            player.wait_for_function('() => players.every(p=>p.paused)')
            pos = player.evaluate('() => players.map(p=>p.currentTime)')
            player.wait_for_timeout(500)
            assert pos == player.evaluate('() => players.map(p=>p.currentTime)')
            player.keyboard.press('ArrowLeft')
            player.wait_for_function('() => players.every(p=>!p.paused)')
            visits += 1
        if turns % 3 == 0:
            w,h = [(375,790),(1920,1080),(1280,720)][turns//3%3]
            player.set_viewport_size(dict(width=w,height=h))
        assert not errors,errors[:2]
        if turns % 6 == 0:
            print(f'{time.monotonic()-start:.1f}s · {visits} visits · {turns} rate changes · {counts} in-point seeks')
    print(f'PASS {time.monotonic()-start:.1f}s · {visits} visits · {turns} rate changes · {counts} in-point seeks')
    context.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url',nargs='?',default='http://127.0.0.1:3000/')
    parser.add_argument('--seconds',type=int,default=10)
    parser.add_argument('--engine',choices=['chromium','firefox','webkit'],default='chromium')
    args=parser.parse_args()
    with sync_playwright() as pw, tempfile.TemporaryDirectory() as work:
        browser = getattr(pw,args.engine).launch()
        run(browser,args.url,Path(work),args.seconds)
        browser.close()
