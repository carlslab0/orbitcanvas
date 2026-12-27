"""Tablet ink regression tests. No physical Pencil required.

Use python3 tests/browser/pencil.py file:///.../Orbit.html --engine webkit
Chromium uses browser-dispatched pen and multi-touch events. WebKit and
Firefox use DOM pen samples and real Playwright touch taps.
"""
import argparse
import json
from pathlib import Path
import tempfile

from playwright.sync_api import expect, sync_playwright
from endurance import export


INK = '#world .item-drawing'
PEN = '#draw-pencil'
TOOLS = '#drawing-controls'


def palm_contacts(page, session, art):
    """Interleave real browser touch events with pen contact on the canvas."""
    def finger(selector=None):
        points = []
        if selector:
            box = page.locator(selector).bounding_box()
            points.append(dict(id=7, x=box['x'] + box['width']/2, y=box['y'] + box['height']/2))
        session.send('Input.dispatchTouchEvent', dict(type='touchStart' if points else 'touchEnd',
                                                      touchPoints=points))

    def pen(event, x):
        down = event != 'mouseReleased'
        session.send('Input.dispatchMouseEvent', dict(type=event, x=x, y=520, button='left',
            buttons=int(down), pointerType='pen', force=.7 if down else 0))

    # A resting hand can precede the stylus or lift after it.
    finger('#undo')
    pen('mousePressed', 180)
    pen('mouseMoved', 260)
    finger()
    for selector in ('#draw-eraser', '#draw-weight', '#undo'):
        finger(selector)
        finger()
    finger('#drawing-done')
    pen('mouseReleased', 420)
    finger()
    expect(art).to_have_count(2)
    expect(page.locator('#draw-pen')).to_have_attribute('aria-pressed', 'true')
    expect(page.locator('#draw-weight')).to_have_value('26')
    page.tap('#undo')
    expect(art).to_have_count(1)
    print('PASS overlapping palm touches cannot switch tools, change weight, undo or end drawing')


def precision(page, mark, size, art):
    page.tap('#file-toggle')
    page.tap('#new-deck')
    page.tap('#start-canvas')
    page.tap('#draw-tool')
    page.tap('#draw-pen')
    if page.locator('#draw-line').get_attribute('aria-pressed') == 'true':
        page.tap('#draw-line')
    size(48)
    mark([(110,350,.04),(680,350,.99)])
    expect(art).to_have_count(1)
    page.tap('#draw-eraser')
    size(32)
    page.mouse.move(300,350)
    tip = page.locator('.drawing-preview.eraser-tip')
    expect(tip).to_be_visible()
    box = tip.bounding_box()
    assert box['width'] == 32 and abs(box['x'] + 16 - 300) < 1 and abs(box['y'] + 16 - 350) < 1
    expect(art).to_be_visible()
    page.mouse.move(300,40)
    expect(tip).to_be_hidden()
    size(2)
    # Inside the stroke bounds, well clear of both the fine and broad tips.
    page.mouse.click(130,368)
    page.mouse.click(650,368)
    expect(art).to_have_count(1)
    page.mouse.click(650,363)
    expect(art).to_have_count(0)
    page.tap('#draw-pen')
    size(10)
    # A rapid three-sample arc used to fold its edges over one another.
    # The middle of this quadratic is at (260,500).
    mark([(110,350,.6),(260,550,.6),(410,350,.6)])
    expect(art).to_have_count(1)
    page.tap('#draw-eraser')
    page.mouse.click(260,500)
    expect(art).to_have_count(0)
    print('PASS fine eraser follows a tapered outline and a sparse pressure curve')
    page.tap('#undo')
    page.tap('#draw-pen')
    page.locator('#viewport').focus()
    start = art.bounding_box()
    page.keyboard.down('Space')
    page.mouse.move(160,700)
    page.mouse.down()
    page.mouse.move(230,730,steps=4)
    page.mouse.up()
    page.keyboard.up('Space')
    expect(art).to_have_count(1)
    end = art.bounding_box()
    assert abs(end['x'] - start['x'] - 70) < 1 and abs(end['y'] - start['y'] - 30) < 1
    expect(page.locator('#draw-tool')).to_have_attribute('aria-pressed','true')
    expect(page.locator('#select-tool')).to_have_attribute('aria-pressed','false')
    mark([(110,660,.6),(180,690,.4)])
    expect(art).to_have_count(2)
    print('PASS Space+drag pans between strokes and immediately returns to Draw')

    # A single sparse sweep enters through an empty part of the frame,
    # crossing two clipped lines before it reaches the edge.
    page.tap('#drawing-done')
    pen = dict(type='drawing', variant='pen', strokeWidth=5)
    frame = dict(id='trim', x=0, y=0, w=420, h=900, title='', theme='white', items=[
        dict(pen, id='outside', x=-120, y=120, w=5, h=250, ink='50,0 50,100'),
        dict(pen, id='partial', x=-100, y=160, w=260, h=220, ink='0,0 100,100')])
    deck = dict(version=8, title='Clipped ink', frames=[frame], story=[])
    page.set_input_files('#import-file', dict(name='trim.orbit.json', mimeType='application/json',
                                              buffer=json.dumps(deck).encode()))
    expect(page.locator('#deck-name')).to_have_value('Clipped ink')
    page.tap('#draw-tool')
    page.tap('#draw-eraser')
    page.tap('#fit')
    box = page.locator('#world [data-frame-id="trim"]').bounding_box()
    x, y, scale = box['x'], box['y'], box['width']/420
    mark([(x-150*scale,y+180*scale,.5),(x+60*scale,y+180*scale,.5)])
    expect(art).to_have_count(2)
    page.mouse.click(x+110*scale,y+337*scale)
    expect(art).to_have_count(1)
    expect(art).to_have_attribute('data-item-id','outside')
    print('PASS fast sweeps ignore clipped portions of strokes')


def tablet(page, engine, work):
    ctx = page.context
    session = ctx.new_cdp_session(page) if engine == 'chromium' else None
    def mark(points, cancel=False, surface='#viewport'):
        if session and not cancel:
            for i,(x,y,p) in enumerate(points):
                session.send('Input.dispatchMouseEvent', dict(type='mousePressed' if i==0 else 'mouseMoved',
                    x=x, y=y, button='left', buttons=1, pointerType='pen', force=p))
            session.send('Input.dispatchMouseEvent', dict(type='mouseReleased', x=x, y=y, button='left',
                                                         buttons=0, pointerType='pen'))
        else:
            # Synthetic events have no live device to capture. Only shim that
            # browser operation for this one gesture, leaving real taps intact.
            page.locator(surface).evaluate("""(el,[pts,cancel])=>{
                const send=(type,[x,y,pressure])=>el.dispatchEvent(new PointerEvent(type,{
                    bubbles:true,cancelable:true,isPrimary:true,pointerType:'pen',pointerId:101,
                    button:0,buttons:1,clientX:x,clientY:y,pressure}));
                el.setPointerCapture=()=>{};
                try {
                    send('pointerdown',pts[0]);
                    for (const pt of pts.slice(1)) send('pointermove',pt);
                    send(cancel?'pointercancel':'pointerup',pts.at(-1));
                } finally {delete el.setPointerCapture;}
            }""",[points,cancel])
    def size(n):
        page.locator('#draw-weight').evaluate("""(input,n)=>{
            input.value = n; input.dispatchEvent(new Event('input',{bubbles:true}));
        }""",n)
    page.tap('#file-toggle')
    page.tap('#new-deck')
    page.tap('#start-canvas')
    page.tap('#draw-tool')
    expect(page.locator(TOOLS)).to_be_visible()
    expect(page.locator(PEN)).to_have_attribute('aria-pressed','false')
    page.tap('[data-tone="#6250e6"]')
    size(26)
    page.tap('#draw-fold')
    expect(page.locator('#draw-options')).to_be_hidden()
    page.tap('#draw-fold')
    expect(page.locator('#draw-options')).to_be_visible()
    page.wait_for_timeout(120)
    art=page.locator(INK)
    mark([(110,360,.1),(160,365,.2),(230,420,.55),(300,445,.9),(370,360,.95),
          (450,320,.96),(540,410,.57),(610,465,.15),(690,390,.04)])
    expect(art).to_have_count(1)
    expect(page.locator(PEN)).to_have_attribute('aria-pressed','true')
    path=art.locator('path').first
    expect(path).to_have_attribute('fill','#6250e6')
    original=path.get_attribute('d')
    assert original.endswith('Z') and 'Q' in original and 'NaN' not in original
    page.touchscreen.tap(140,675)
    expect(art).to_have_count(1)
    mark([(150,480,.3),(340,500,.7)],cancel=True)
    expect(art).to_have_count(1)
    page.screenshot(path=work/f'{engine}-pressure.png')
    print('PASS pressure outline, Pencil priority, ignored touch and cancellation')
    if session:
        palm_contacts(page, session, art)
    page.tap('#draw-pressure')
    mark([(150,540,.2),(440,550,.9),(510,572,.05)])
    expect(art).to_have_count(2)
    expect(art.last.locator('path')).to_have_attribute('stroke','#6250e6')
    page.tap('#draw-marker')
    page.tap('#draw-line')
    mark([(130,600,.7),(650,750,.3),(560,600,.4)])
    expect(art).to_have_count(3)
    straight=art.last.locator('path')
    expect(straight).to_have_attribute('opacity','.46')
    assert 'Q' not in straight.get_attribute('d')
    page.tap('#draw-eraser')
    # One sweep crosses both the fixed-width line and highlighter.
    mark([(300,506,.1),(300,680,.9)],cancel=True)
    expect(art).to_have_count(3)
    expect(page.locator('.erasing-ink')).to_have_count(0)
    mark([(300,506,.1),(300,680,.9)])
    expect(art).to_have_count(1)
    expect(path).to_have_attribute('d',original)
    page.tap('#undo')
    expect(art).to_have_count(3)
    page.tap('#redo')
    expect(art).to_have_count(1)
    print('PASS fixed-width pen, straight highlighter, eraser sweep and single undo')
    if session:
        def touch(event,pts):
            session.send('Input.dispatchTouchEvent',dict(type='touch'+event,
                touchPoints=[dict(x=x,y=y,id=i+5) for i,(x,y) in enumerate(pts)]))
        before=page.inner_text('#zoom-level')
        touch('Start',[(210,600),(410,600)])
        touch('Move',[(200,580),(480,580)])
        touch('Move',[(180,560),(520,560)])
        touch('End',[])
        expect(page.locator('#zoom-level')).not_to_have_text(before)
        expect(art).to_have_count(1)
        page.tap('#draw-pencil')
        expect(page.locator(PEN)).to_have_attribute('aria-pressed','false')
        page.tap('#draw-pen')
        touch('Start',[(200,750)])
        touch('Move',[(250,785)])
        touch('Start',[(250,785),(420,735)])
        touch('Move',[(190,795),(570,735)])
        touch('End',[])
        expect(art).to_have_count(1)
        page.tap('#draw-pencil')
        expect(page.locator(PEN)).to_have_attribute('aria-pressed','true')
        print('PASS pinch navigation with Pencil only and cancellation of tentative finger ink')
    page.tap('#drawing-done')
    raw=export(page,'deck',work/'pencil.orbit.json')
    doc=json.loads(raw)
    item=doc['frames'][0]['items'][0]
    assert len(item['pressure'])==len(item['ink'].split())*2 and item['pressure'][:2]!=item['pressure'][8:10]
    html=work/'show.html'
    export(page,'html',html)
    page.reload()
    expect(path).to_have_attribute('d',original)
    page.tap('#draw-tool')
    expect(page.locator(PEN)).to_have_attribute('aria-pressed','true')
    expect(page.locator('#draw-weight')).to_have_value('26')
    expect(page.locator('#draw-pressure')).to_have_attribute('aria-pressed','false')
    page.tap('#drawing-done')
    page.set_input_files('#import-file',work/'pencil.orbit.json')
    expect(page.locator('#toast')).to_have_text('Presentation imported')
    expect(path).to_have_attribute('d',original)
    print('PASS editable export, preferences, offline reload and reimport')
    # Import a new paper. Existing artwork must stay intact if the eraser
    # crosses locked ink, a shape and a pen stroke in the same gesture.
    paper=dict(id='sheet',x=250,y=500,w=750,h=650,title='',theme='white',items=[
        dict(id='locked',type='drawing',variant='pen',x=120,y=420,w=360,h=6,strokeWidth=6,
             ink='0,50 100,50',locked=True),
        dict(id='shape',type='drawing',variant='heart',x=245,y=200,w=75,h=78,color='#654321')])
    sample=dict(version=8,title='Paper',frames=[paper],
                story=[dict(id='paper-stop',type='stop',target=dict(type='frame',frameId='sheet'))])
    page.set_input_files('#import-file',dict(name='paper.orbit.json',mimeType='application/json',
        buffer=json.dumps(sample).encode()))
    expect(page.locator('#deck-name')).to_have_value('Paper')
    page.tap('#draw-tool')
    page.tap('#draw-pressure')
    size(10)
    page.wait_for_timeout(120)
    box=page.locator('#world [data-frame-id="sheet"]').bounding_box()
    def trace(*pts):
        mark([(box['x']+u*box['width'],box['y']+v*box['height'],.3+i*.12) for i,(u,v) in enumerate(pts)])
    trace((.25,.25),(.35,.25),(.55,.28))
    trace((.23,.49),(.35,.52),(.53,.48))
    expect(page.locator('#world .frame:not(.free-layer) .item-drawing')).to_have_count(4)
    expect(page.locator('#world .free-layer')).to_have_count(0)
    page.tap('#draw-lasso')
    trace((.15,.18),(.75,.18),(.75,.77),(.15,.77),(.15,.18))
    expect(page.locator(TOOLS)).to_be_hidden()
    expect(page.locator(INK+'.selected')).to_have_count(2)
    expect(page.locator('#world [data-item-id=locked].selected,#world [data-item-id=shape].selected')).to_have_count(0)
    page.tap('[data-arrange=group]')
    groups=page.locator(INK+'.selected').evaluate_all('els=>els.map(e=>e.dataset.groupId)')
    assert groups[0] and groups[0]==groups[1],groups
    page.tap('#draw-tool')
    page.tap('#draw-eraser')
    page.wait_for_timeout(130)
    trace((.39,.11),(.39,.8))
    expect(art).to_have_count(2)
    expect(page.locator('#world [data-item-id=locked]')).to_have_count(1)
    expect(page.locator('#world [data-item-id=shape]')).to_have_count(1)
    page.tap('#undo')
    expect(art).to_have_count(4)
    page.tap('#drawing-done')
    page.tap('#present')
    expect(page.locator('#presentation-world .is-current .item-drawing')).to_have_count(4)
    page.tap('#exit-presentation')
    print('PASS frame-relative drawing, lasso grouping, protected artwork and playback')
    precision(page, mark, size, art)

    page.goto(html.as_uri())
    expect(page.locator('.presentation .item-drawing path')).to_have_attribute('d',original)
    page.tap('.presenter-highlights-toggle')
    page.tap('[data-highlight-mode=pen]')
    mark([(180,630,.35),(430,610,.5)],surface='.presenter-tool-layer')
    paint=page.locator('.presenter-ink > g > g')
    expect(paint).to_have_count(1)
    page.touchscreen.tap(290,660)
    expect(paint).to_have_count(1)
    page.tap('.presenter-highlights-toggle')
    expect(page.locator('.presenter-pencil')).to_have_attribute('aria-pressed','true')
    page.tap('.presenter-pencil')
    page.touchscreen.tap(470,745)
    expect(paint).to_have_count(2)
    print('PASS exported player keeps permanent ink and Pencil-only presenter mode')


def run(browser, url, engine, work):
    with browser.new_context(viewport=dict(width=820,height=1180),is_mobile=engine!='firefox',has_touch=True,
                             reduced_motion='reduce',service_workers='block') as ctx:
        if url.startswith('file:'):
            for pattern in ['http://**/*','https://**/*']:
                ctx.route(pattern,lambda r:r.abort())
        errors=[]
        ctx.on('weberror',lambda e: errors.append(str(e.error)[:180]))
        page=ctx.new_page()
        page.set_default_timeout(6000)
        page.goto(url)
        try:
            tablet(page,engine,work)
        except Exception:
            page.screenshot(path=work/f'{engine}-fail.png')
            print('ERRORS',errors[:2])
            raise
        assert not errors,errors[:2]


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url',nargs='?',default='http://127.0.0.1:3000/')
    parser.add_argument('--engine',choices=['chromium','firefox','webkit'],default='chromium')
    parser.add_argument('--screens',type=Path)
    args=parser.parse_args()
    with sync_playwright() as pw,tempfile.TemporaryDirectory() as work:
        browser=getattr(pw,args.engine).launch()
        screens = (args.screens or Path(work)).resolve()
        screens.mkdir(parents=True, exist_ok=True)
        run(browser,args.url,args.engine,screens)
        browser.close()
