"""Rehearse the exported Bloom HTML file at full speed, including interruptions.

For example, python tests/browser/bloom_rehearsal.py Bloom.html --engine firefox --loops 3
"""
import argparse
from pathlib import Path
import time

from playwright.sync_api import expect, sync_playwright


def play(browser, player, loops):
    ctx = browser.new_context(viewport=dict(width=1280, height=720), reduced_motion='no-preference')
    for scheme in ('http://**/*','https://**/*'):
        ctx.route(scheme, lambda route: route.abort())
    errors = []
    ctx.on('weberror', lambda e: errors.append(str(e.error)[:150]))
    page = ctx.new_page()
    page.set_default_timeout(12000)
    page.goto(player.as_uri())
    progress = page.locator('#presentation-progress')
    expect(progress).to_have_text('1 / 6')
    swarm = None

    def land(step, count=1):
        expect(progress).to_have_text(f'{step} / 6')
        expect(page.locator('.frame.is-current')).to_have_count(count)
        page.evaluate("""async () => {
          const world=document.querySelector('.world');
          await Promise.all(world.getAnimations().map(a=>a.finished));
          await new Promise(requestAnimationFrame);
        }""")

    def advance(step, count=1):
        page.keyboard.press('ArrowRight')
        land(step,count)

    def arrival():
        page.keyboard.press('ArrowRight')
        result = swarm.evaluate_all("""async nodes => {
          const animations=nodes.map(n=>n.orbitEffect);
          if (animations.some(a=>!a)) return {missing:true};
          await Promise.all(animations.map(a=>a.ready));
          const start=performance.now();
          // Individual getComputedStyle(…).translate reads can span multiple
          // compositor ticks in WebKit. Compare layout centers to the actual
          // authored centers, including half-pixel origins and rotated wings.
          const scale=new DOMMatrixReadOnly(getComputedStyle(document.querySelector('.world')).transform).a;
          const base=nodes.map(({style:s})=>[parseFloat(s.left)+parseFloat(s.width)/2,
              parseFloat(s.top)+parseFloat(s.height)/2]);
          // Read the reference element twice. A sample is only comparable
          // when both measurements are from the same displayed position.
          const position=(n,i)=>{
            const box=n.getBoundingClientRect();
            return [box.x+box.width/2-scale*base[i][0],box.y+box.height/2-scale*base[i][1]];
          };
          let sampled=0, moving=0, spread=0, timeSpread=0, changed=0;
          const keys=animations.map(a=>JSON.stringify(a.effect.getKeyframes().map(f=>[f.translate,f.computedOffset])));
          if(new Set(keys).size!==1) return {differentPaths:true};
          while (animations.some(a=>a.playState==='running')) {
            const times=animations.map(a=>a.currentTime);
            timeSpread=Math.max(timeSpread,Math.max(...times)-Math.min(...times));
            const offsets=nodes.map(position);
            const [x,y]=offsets[0], [nextX,nextY]=position(nodes[0],0);
            if (Math.hypot(nextX-x,nextY-y)<.25) {
              for (const [a,b] of offsets) spread=Math.max(spread,Math.hypot(a-x,b-y));
              const translation=getComputedStyle(nodes[0]).translate.split(' ').map(parseFloat);
              if (Math.hypot(...translation)>10) moving++;
              sampled++;
            } else changed++;
            if (performance.now()-start>9000) return {timeout:true};
            await new Promise(requestAnimationFrame);
          }
          return {sampled,moving,spread,timeSpread,changed};
        }""")
        assert result.get('moving', 0) and result['spread'] < 1 and result['timeSpread'] < 2, result
        assert result['sampled'] >= 2 and result['sampled'] >= result['changed'], result
        assert swarm.evaluate_all("""nodes=>nodes.every(n=>{
            const s=getComputedStyle(n);
            return s.opacity==='1'&&s.translate==='none'&&!n.inert;
        })""")
        return result['sampled']

    start = time.monotonic()
    frames = 0
    for i in range(loops):
        width,height = [(1280,720),(1024,768),(390,844),(1440,800)][i%4]
        page.set_viewport_size(dict(width=width,height=height))
        # A delayed resize event intentionally snaps the camera to its
        # destination. Finish the resize before timing the next flight.
        page.wait_for_function('([w,h])=>innerWidth===w && innerHeight===h',arg=[width,height])
        page.evaluate('()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')
        if i % 2:
            page.locator('.is-current [data-jump-id="pollination"]').click()
            land(2)
        else:
            advance(2)
        expect(page.locator('.is-current .effect-hidden')).to_have_count(9)
        # The player strips layer names and group IDs. Use the actual
        # hidden items on arrival, then follow their IDs during the reveal.
        if swarm is None:
            ids = page.locator('.is-current .effect-hidden').evaluate_all(
                'nodes=>nodes.map(n=>n.dataset.itemId)')
            swarm = page.locator(','.join(f'[data-item-id="{key}"]' for key in ids))
            expect(swarm).to_have_count(9)
        if i % 3 == 0:
            page.keyboard.press('ArrowRight')
            page.wait_for_timeout(225)
            page.keyboard.press('ArrowLeft')
            expect(page.locator('.is-current .effect-hidden')).to_have_count(9)
            assert swarm.evaluate_all('items=>items.every(e=>!e.orbitEffect && !e.getAnimations().length)')
        frames += arrival()
        if i % 5 == 0:
            page.keyboard.press('ArrowRight')
            page.wait_for_timeout(230)
            page.set_viewport_size(dict(width=width+10,height=height+5))
            page.wait_for_function('''w=>{
                const world=document.querySelector('.world');
                const box=world.querySelector('.frame.is-current').getBoundingClientRect();
                return innerWidth===w && !world.getAnimations().length &&
                    Math.abs(box.x+box.width/2-innerWidth/2)<2 && Math.abs(box.y+box.height/2-innerHeight/2)<2;
            }''',arg=width+10)
            land(3)
        else:
            advance(3)
        page.keyboard.press('ArrowRight')
        page.evaluate("""async()=>{await Promise.all([...document.querySelectorAll('.is-current .frame-item')]
            .filter(n=>n.orbitEffect).map(n=>n.orbitEffect.finished))}""")
        advance(4)
        advance(5,4)
        assert page.locator('.frame.is-current').evaluate_all("""frames=>frames.every(n=>{
            const r=n.getBoundingClientRect();
            return r.left>=-1&&r.top>=-1&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1;
        })""")
        advance(6)
        page.locator('.is-current [data-jump-id="begin"]').click()
        land(1)
        assert not errors,errors[:2]
        print(f'{time.monotonic()-start:.1f}s · {i+1} loops · {frames} coordinated motion samples',flush=True)
    ctx.close()
    print(f'PASS {loops} loops · {frames} synchronized samples')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('file',type=Path)
    parser.add_argument('--engine',choices=['chromium','firefox','webkit'],default='chromium')
    parser.add_argument('--loops',type=int,default=1)
    args=parser.parse_args()
    with sync_playwright() as pw:
        browser=getattr(pw,args.engine).launch()
        play(browser,args.file.resolve(strict=True),args.loops)
        browser.close()
