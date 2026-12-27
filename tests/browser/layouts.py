"""A twenty-frame layout change keeps local styles, links and animation targets."""
import argparse
import base64

from playwright.sync_api import expect, sync_playwright
from navigator import fixture, prepare
from frame_sets import download


def run(browser, url):
    page = browser.new_page(locale='en-US', viewport=dict(width=1280,height=720), reduced_motion='reduce')
    page.set_default_timeout(5000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    deck = fixture(20)
    first = deck['frames'][0]
    first.update(headings=dict(title=dict(color='#be0d47', size=37)), subtitle='Subtitle')
    first['items'][0].update(jumpId='visit-4', fontFamily='Verdana')
    first['items'].append(dict(type='shape',id='fixed',x=15,y=25,locked=True,layerName='Pinned badge'))
    deck['story'][0]['children'][0]['effects'].append(
        dict(id='reveal',kind='appear',itemId='heading-title-scene-1'))
    prepare(page,url,deck)
    original = download(page)
    page.click('#layout-gallery')
    page.click('[data-layout=process]')
    expect(page.locator('#layout-preview')).to_contain_text('Discover')
    page.click('#layout-cancel')
    assert download(page) == original
    page.click('#change-layout')
    page.select_option('#layout-scope','all')
    page.click('[data-layout=article]')
    page.select_option('#layout-font','Georgia')
    page.locator('#layout-color').evaluate("""e => {
      e.value='#4239ac';e.dispatchEvent(new Event('input'));
    }""")
    expect(page.locator('#layout-details')).to_contain_text('Pinned badge')
    expect(page.locator('#layout-preview .frame-title')).to_have_css('color','rgb(190, 13, 71)')
    page.select_option('#layout-page','1')
    expect(page.locator('#layout-preview .frame-title')).to_have_css('color','rgb(66, 57, 172)')
    logo = dict(name='badge.png', mimeType='image/png', buffer=base64.b64decode(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='))
    page.set_input_files('#layout-file',logo)
    expect(page.locator('#layout-preview img')).to_have_count(1)
    page.click('#layout-apply')
    saved = download(page)
    assert saved['story'] == original['story']
    assert len(saved['frames']) == 20
    for frame, before in zip(saved['frames'], original['frames']):
        assert frame['layout'] == dict(id='article',fontFamily='Georgia', color='#4239ac')
        assert frame['items'][0]['y'] != before['items'][0]['y']
        assert frame['items'][0]['id'] == before['items'][0]['id']
        assert frame['items'][-1]['layoutRole']=='brand' and frame['items'][-1]['locked']
    first = saved['frames'][0]
    assert first['headings'] == original['frames'][0]['headings']
    assert first['items'][1] == original['frames'][0]['items'][1]
    assert first['items'][0]['fontFamily']=='Verdana' and first['items'][0]['jumpId']=='visit-4'
    page.click('#undo')
    assert download(page) == original
    page.click('#redo')
    assert download(page) == saved
    print('PASS 20 frames, locked logo, preview, matched text, unchanged links and cues, single undo')
    prepare(page,url,saved)
    assert download(page) == saved
    expect(page.locator('#view-slides')).to_have_attribute('aria-pressed', 'true')
    page.select_option('#slide-layout','change')
    page.check('#layout-reset')
    page.click('#layout-apply')
    result = download(page)
    assert 'headings' not in result['frames'][0]
    assert result['frames'][0]['items'][0]['fontFamily']=='Georgia'
    assert result['frames'][1:] == saved['frames'][1:]
    page.select_option('#slide-layout','article')
    added = download(page)['frames'][-1]
    assert added['layout'] == first['layout'] and added['items'][-1]['locked']
    page.select_option('#slide-layout','change')
    page.select_option('#layout-scope','linked')
    page.select_option('#layout-font','Arial')
    page.click('#layout-apply')
    assert all(f['layout']['fontFamily']=='Arial' for f in download(page)['frames'])
    page.select_option('#slide-layout','split')
    page.set_input_files('#image-file',logo)
    expect(page.locator('#world .slide-focus .item-image')).to_have_count(1)
    photo = download(page)['frames'][-1]['items'][-1]
    assert photo['layoutRole']=='photo' and photo['x']>280
    page.select_option('#slide-layout','chart')
    chart = download(page)['frames'][-1]
    card = next(i for i in chart['items'] if i.get('chartData'))
    assert chart['layout']['id'] == 'chart' and card['x'] > chart['w'] / 3
    assert card['chartData']['cells'][-1] == ['Q4','26']
    page.locator('#world .slide-focus [data-item-id^="plot-title-"]').click()
    page.click('#edit-chart')
    page.fill('#chart-title','Annual sales')
    page.click('#chart-submit')
    changed = download(page)['frames'][-1]
    assert any(i.get('text') == 'Annual sales' for i in changed['items'])
    updated = next(i for i in changed['items'] if i.get('chartData'))
    assert updated['id'] == card['id'] and abs(updated['x'] - card['x']) < 1
    page.select_option('#slide-layout','closing')
    final = download(page)['frames'][-1]
    assert final['title'] == 'Questions?' and final['layout']['id'] == 'closing'
    page.reload()
    assert download(page)['frames'][-1] == final
    expect(page.locator('#view-slides')).to_have_attribute('aria-pressed', 'true')
    print('PASS Editable chart layout, shared chart identity and closing frame after reload')
    page.select_option('#slide-layout','gallery')
    page.set_viewport_size(dict(width=390,height=844))
    assert page.locator('#layouts').evaluate('e=>e.scrollWidth<=e.clientWidth')
    page.click('#layout-cancel')
    for w in [320, 390, 768, 1280, 1440]:
        page.set_viewport_size(dict(width=w,height=844))
        target = page.locator('#layout-gallery').bounding_box()
        assert target['width']>=24 and target['height']>=24,(w,target)
    assert not errors,errors
    print('PASS Round-trip, override reset, Slides gallery and new slide style inheritance')
    page.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url')
    parser.add_argument('--engine',default='chromium',choices=['chromium','firefox','webkit'])
    args=parser.parse_args()
    with sync_playwright() as pw:
        browser = getattr(pw,args.engine).launch()
        run(browser,args.url)
        browser.close()
