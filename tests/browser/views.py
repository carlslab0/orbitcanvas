"""One project and undo stack across Canvas, Slides and Storyboard."""
import argparse
from playwright.sync_api import expect, sync_playwright
from navigator import fixture, prepare, SECRET
from frame_sets import download
from smoke import drag_center


def talk():
    deck = fixture(3)
    steps = deck['story'][0]['children']
    for i, target in enumerate([
        dict(type='object', frameId='scene-2', itemId='caption-2'),
        dict(type='wide', frameIds=['scene-1','scene-3']),
        dict(type='region', rect=dict(x=0,y=0,w=600,h=340)),
        dict(type='canvas'),
        dict(type='frame', frameId='scene-1'),
        dict(type='frame', frameId='missing'),
    ]):
        steps.append(dict(type='stop',id='extra-'+str(i),target=target,notes='Notes '+str(i)))
    deck['connections'] = [dict(id='link', **{'from':'scene-1','to':'scene-2','label':'Test link'})]
    return deck


def size_check(page):
    # Check actual hit targets, including the compact layout inside two rails.
    sizes = [(320,640),(390,844),(568,320),(768,1024),(820,1180),(940,810),
             (1024,768),(1100,760),(1180,800),(1280,720),(1366,800),(1920,1080)]
    for w,h in sizes:
        page.set_viewport_size(dict(width=w,height=h))
        page.evaluate("() => new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
        issues = page.evaluate("""() => {
          const primary = ['templates', 'view-storyboard', 'add-text'];
          const problems = primary.filter(id => !document.getElementById(id)?.getClientRects().length);
          for (const button of document.querySelectorAll(
            '#templates,#add-text,.editor-views button,.canvas-authoring button,.canvas-tools button,#slide-tools button,#slide-layout,#slide-stepper button,#slide-edit-map')) {
            const b = button.getBoundingClientRect();
            if (!b.width || !b.height) continue;
            if (b.left<0 || b.right>innerWidth+1 || b.bottom>innerHeight+1 ||
                !button.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))) problems.push(button.id);
          }
          return problems;
        }""")
        assert not issues,(w,h,issues)
    page.set_viewport_size(dict(width=1280,height=720))


def run(browser, url):
    context = browser.new_context(locale='en-US', viewport=dict(width=1280,height=720), reduced_motion='reduce')
    page = context.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.set_default_timeout(4000)
    prepare(page,url,talk())
    visible = page.locator('#world .frame:visible')
    expect(page.locator('#view-map')).to_have_accessible_name('Canvas')
    expect(page.locator('#view-slides')).to_have_accessible_name('Slides')
    expect(page.locator('#draw-view')).to_have_accessible_name('Add camera stop')
    expect(page.locator('#view-map')).to_have_attribute('aria-pressed','true')
    expect(visible).to_have_count(3)
    size_check(page)
    page.click('#zoom-in')
    camera = lambda: page.locator('#world').evaluate('e=>e.style.transform')
    initial = camera()
    page.click('#view-slides')
    expect(visible).to_have_count(1)
    expect(visible).to_have_attribute('data-frame-id','scene-1')
    expect(page.locator('#world .connection-layer')).to_be_hidden()
    page.click('#zoom-in')
    zoom = camera()
    page.click('#view-map')
    assert camera()==initial
    expect(page.locator('#world .connection-layer')).to_be_visible()
    page.click('#view-slides')
    assert camera()==zoom
    page.click('#fit')
    # Background drags should never move an isolated frame, and dragging a
    # text box beyond its slide must not transfer it to a hidden layer.
    before = visible.bounding_box()
    drag_center(page,visible,52,-7)
    assert visible.bounding_box()==before
    label = visible.locator('.item-text')
    drag_center(page,label,480,0)
    assert label.bounding_box()['x']+label.bounding_box()['width'] <= before['x']+before['width']+1
    page.click('#undo')
    page.click('#add-text')
    text = page.locator('#item-text')
    text.fill('Quarterly change')
    page.click('#view-map')
    expect(text).to_be_focused()
    page.click('#view-slides')
    expect(text).to_be_focused()
    expect(page.locator('#world .item-text.selected')).to_have_text('Quarterly change')
    text.press('Tab')
    page.click('#slide-larger')
    expect(page.locator('#fontSize')).to_have_value('26')
    page.click('#slide-italic')
    page.click('#slide-underline')
    expect(page.locator('#underline')).to_have_attribute('aria-pressed','true')
    page.click('#view-storyboard')
    expect(page.locator('#storyboard .board-card[aria-pressed=true]')).to_have_attribute('data-stop','visit-1')
    page.keyboard.press('Escape')
    expect(page.locator('#view-storyboard')).to_be_focused()
    expect(page.locator('#world .item-text.selected')).to_have_text('Quarterly change')
    page.click('#view-map')
    page.click('#undo')
    expect(page.locator('#underline')).to_have_attribute('aria-pressed','false')
    page.click('#view-slides')
    page.click('#redo')
    expect(page.locator('#underline')).to_have_attribute('aria-pressed','true')
    size_check(page)
    print('PASS Selection, draft focus, independent zoom, text tools, undo and responsive controls')
    page.click('#slide-next')
    expect(visible).to_have_attribute('data-frame-id','scene-2')
    page.click('#slide-next')
    expect(visible).to_have_attribute('data-frame-id','scene-3')
    preview = page.locator('#slide-preview')
    for n,(label,count) in enumerate([('Object',1),('Selected frames',2),('Canvas region',1),('Whole canvas',3)]):
        page.click('#slide-next')
        expect(preview).to_be_visible()
        expect(preview).to_contain_text('Camera preview · '+label)
        expect(preview).not_to_contain_text(SECRET)
        expect(preview.locator('.frame.is-current')).to_have_count(count)
        expect(visible).to_have_count(0)
        expect(page.locator('#add-text')).to_be_disabled()
        expect(page.locator('#slide-position')).to_have_text(f'{n+4} / 9')
    size_check(page)
    expect(page.locator('#slide-edit-map')).to_have_accessible_name('Edit on canvas')
    page.click('#slide-edit-map')
    expect(page.locator('#view-map')).to_be_focused()
    expect(page.locator('#add-text')).to_be_enabled()
    expect(visible).to_have_count(3)
    expect(page.locator('#stop-notes')).to_have_value('Notes 3')
    page.click('#view-slides')
    page.click('#slide-next')
    expect(visible).to_have_attribute('data-frame-id','scene-1')
    expect(page.locator('#add-text')).to_be_enabled()
    page.click('#frame-tab')
    page.click('#stop-tab')
    expect(page.locator('#stop-notes')).to_have_value('Notes 4')
    page.click('#slide-next')
    expect(preview).to_contain_text('Repair target')
    expect(preview.locator('.frame')).to_have_count(0)
    page.click('#retarget-stop')
    page.select_option('#stop-target','scene-2')
    page.click('#confirm-stop')
    expect(visible).to_have_attribute('data-frame-id','scene-2')
    page.click('#undo')
    expect(preview).to_contain_text('Repair target')
    page.click('#view-storyboard')
    page.click('[data-stop=visit-3]')
    page.click('#board-open')
    expect(visible).to_have_attribute('data-frame-id','scene-3')
    page.select_option('#slide-layout','compare')
    expect(visible).to_contain_text('Before')
    expect(visible).to_contain_text('After')
    page.click('#view-map')
    expect(visible).to_have_count(4)
    page.click('#undo')
    expect(visible).to_have_count(3)
    data = download(page)
    assert len(data['frames'])==3 and len(data['story'][0]['children'])==9
    assert data['frames'][0]['items'][-1]['text']=='Quarterly change'
    assert not errors,errors
    print('PASS Camera previews, repeated visits, missing targets, Storyboard open and layout undo')
    context.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url')
    parser.add_argument('--engine',default='chromium',choices=['chromium','firefox','webkit'])
    args=parser.parse_args()
    with sync_playwright() as pw:
        browser = getattr(pw,args.engine).launch()
        run(browser,args.url)
        browser.close()
