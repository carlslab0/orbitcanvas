"""Stop navigation with a connected projector, on a phone and in offline HTML."""
import argparse
import json
from pathlib import Path
import tempfile

from playwright.sync_api import expect, sync_playwright


SECRET = 'SPEAKER_DO_NOT_SHOW'
HIDDEN = 'NOT_AN_AUDIENCE_LABEL'


def fixture(count=14):
    frames, steps = [], []
    for i in range(1, count+1):
        title = 'Idea ' + str(i)
        name = f'scene-{i}'
        item = f'caption-{i}'
        frames.append(dict(id=name, title=title, w=700, h=440, theme=['white','aqua','coral','violet'][i%4],
                           x=((i-1)%4)*1000, y=((i-1)//4)*680,
                           items=[dict(id=item, type='text', x=75, y=238, w=452, h=66, fontSize=32,
                                       text=f'Reveal {i}', layerName=HIDDEN)]))
        steps.append(dict(type='stop',id=f'visit-{i}', notes=SECRET, target=dict(type='frame', frameId=name),
                          effects=[dict(id=f'fade-{i}', kind='appear', itemId=item)]))
    steps[1]['title'] = 'Café <img src=x onerror=alert(1)>'
    section = dict(type='section',id='part-1',title='Launch',children=steps[:5])
    subsection = dict(type='section',id='part-3',title='Decisions',children=steps[10:])
    second = dict(type='section',id='part-2',title='Results',children=[*steps[5:10],subsection])
    return dict(title='New horizons', version=8, frames=frames, story=[section,second])


def prepare(page,url,deck=None):
    page.goto(url)
    expect(page.locator('#deck-name')).to_be_enabled()
    page.set_input_files('#import-file', dict(name='talk.orbit.json',mimeType='application/json',
                                               buffer=json.dumps(deck or fixture()).encode()))
    expect(page.locator('#deck-name')).to_have_value('New horizons')


def stage_at(page,number,visible):
    active = page.locator('body > .presentation > .viewport .frame.is-current')
    expect(active).to_have_attribute('data-frame-id',f'scene-{number}')
    obj = active.locator('.frame-item.effect-hidden')
    expect(obj).to_have_count(0 if visible else 1)


def query(page,text):
    page.fill('#finder-query',text)


def explore(page,audience=None,output=None):
    stage_at(page,1,False)
    page.keyboard.press('ArrowRight')
    stage_at(page,1,True)
    if audience:
        stage_at(audience,1,True)
    page.keyboard.press('g')
    finder = page.locator('#stop-finder')
    expect(finder).to_be_visible()
    expect(page.locator('#finder-query')).to_be_focused()
    expect(page.locator('#finder-back')).to_be_hidden()
    query(page,'no such stop')
    expect(page.locator('#finder-go')).to_be_disabled()
    query(page,'cafe')
    expect(page.locator('#finder-list [role=option]')).to_have_count(1)
    expect(page.locator('#finder-list img')).to_have_count(0)
    query(page,'decisions')
    expect(page.locator('#finder-list [role=option]')).to_have_count(4)
    page.keyboard.press('ArrowDown')
    expect(page.locator('#finder-title')).to_have_text('Idea 12')
    expect(page.locator('#finder-list [aria-selected=true] small')).to_have_text('Results / Decisions')
    expect(page.locator('#finder-preview .is-current .frame-item.effect-hidden')).to_have_count(1)
    page.select_option('#finder-moment','1')
    expect(page.locator('#finder-preview .is-current .frame-item.effect-hidden')).to_have_count(0)
    assert SECRET not in finder.text_content() and HIDDEN not in finder.text_content()
    if output:
        finder.screenshot(path=output)
    if audience:
        stage_at(audience,1,True)
        expect(audience.locator('.stop-finder')).to_have_count(0)
        assert SECRET not in audience.content() and HIDDEN not in audience.content()
    page.click('#finder-go')
    expect(finder).to_have_count(0)
    stage_at(page,12,True)
    if audience:
        stage_at(audience,12,True)
    page.click('.stop-finder')
    expect(page.locator('#finder-back')).to_have_text('Return to stop 1')
    page.click('#finder-back')
    stage_at(page,1,True)
    if audience:
        stage_at(audience,1,True)
    page.keyboard.press('1')
    page.keyboard.press('0')
    expect(page.locator('#finder-query')).to_have_value('10')
    page.keyboard.press('Enter')
    stage_at(page,10,False)
    page.keyboard.press('g')
    page.keyboard.press('Escape')
    expect(finder).to_have_count(0)
    stage_at(page,10,False)
    page.keyboard.press('o')
    expect(page.locator('#presentation-progress')).to_have_text('Overview')
    page.click('.stop-finder')
    query(page,'#2')
    page.keyboard.press('Enter')
    stage_at(page,2,False)
    page.click('.stop-finder')
    page.click('#finder-back')
    expect(page.locator('#presentation-progress')).to_have_text('Overview')
    page.keyboard.press('ArrowRight')
    stage_at(page,1,False)
    page.click('.auto-toggle')
    page.click('.stop-finder')
    expect(page.locator('.auto-toggle')).to_have_attribute('aria-pressed','false')
    page.click('#finder-close')
    print('PASS Search, preview, reveal choice, exact return, number entry, overview and autoplay pause')


def exercise(browser, url, work, mobile, screenshots):
    ctx = browser.new_context(viewport={'width': 390 if mobile else 1440, 'height': 844 if mobile else 900},
                              has_touch=mobile,reduced_motion='reduce')
    errors = []
    ctx.on('weberror',lambda e: errors.append(str(e.error)[:150]))
    page = ctx.new_page()
    page.set_default_timeout(12000)
    if url.startswith('file:'):
        ctx.route('http://**/*',lambda route: route.abort())
        ctx.route('https://**/*',lambda route: route.abort())
    prepare(page,url)
    page.click('#present')
    if mobile:
        page.tap('.stop-finder')
        page.tap('#finder-row-5')
        finder = page.locator('#stop-finder')
        if screenshots:
            finder.screenshot(path=screenshots/'phone.png')
        assert finder.evaluate("d => d.scrollWidth <= d.clientWidth+1")
        page.tap('#finder-go')
        stage_at(page,5,False)
        page.tap('.stop-finder')
        page.tap('#finder-back')
        stage_at(page,1,False)
        print('PASS Tap to preview and jump on a narrow phone')
    else:
        page.click('#presenter-toggle')
        with page.expect_popup() as event:
            page.click('#audience-open')
        audience = event.value
        expect(audience.locator('.frame.is-current')).to_have_count(1)
        explore(page,audience,screenshots/'screen.png' if screenshots else None)
        page.click('#exit-presentation')
        page.click('#present')
        page.click('.stop-finder')
        expect(page.locator('#finder-back')).to_be_hidden()
        page.click('#finder-close')
        page.click('#exit-presentation')
        page.click('#file-toggle')
        with page.expect_download() as downloaded:
            page.click('#export-html')
        path = work / 'present.html'
        downloaded.value.save_as(path)
        raw = path.read_bytes()
        assert SECRET.encode() not in raw and HIDDEN.encode() not in raw
        reader = ctx.new_page()
        reader.goto(path.as_uri())
        explore(reader)
    ctx.close()
    assert not errors,errors[:3]


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url',nargs='?',default='http://127.0.0.1:3000/')
    parser.add_argument('--engine',choices=['chromium','firefox','webkit'],default='chromium')
    parser.add_argument('--screens',type=Path)
    args = parser.parse_args()
    with sync_playwright() as pw, tempfile.TemporaryDirectory() as work:
        browser = getattr(pw,args.engine).launch()
        for mobile in [False,True]:
            exercise(browser,args.url,Path(work),mobile,args.screens)
        browser.close()
