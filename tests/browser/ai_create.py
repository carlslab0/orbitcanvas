"""Verify slide styles, builds and image approval with an intercepted OpenRouter session."""
import argparse
import json
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

from ai_cloud import KEY, mock_openrouter
from ai_editor import load
from ai_editor_cloud import TOPIC, connect, select
from chapters import save
from publish import SECRET, fixture


IMAGE_REQUEST = 'A terracotta pot with a sprig of basil'
DRAFT_REQUEST = 'A small herb garden on a windowsill'
DEFAULT_IMAGE = 'microsoft/mai-image-2.7-flash'
OTHER_IMAGE = 'google/gemini-3.1-flash-lite-image'
ALT = 'A green leaf on a cream background'
PLAN = dict(theme='Botanical', arrangement='timeline', slides=[
    dict(chapter='Plant', title='Find sunlight', detail='Choose a sunny window.', layout='hero',
         notes='Ask which window faces south.', animation='rise', image={'src': 'https://invalid.test/image'}),
    dict(title='Prepare soil', detail='Fill a small pot.', layout='editorial'),
    dict(chapter='Maintain', title='Check moisture', detail='Water when the surface dries.', layout='closing'),
])


def mock_images(context, mock):
    mock.images = []
    mock.image = dict(url='https://invalid.test/rejected.png')

    def intercept(route):
        req = route.request
        if req.method != 'POST':
            return route.fallback()  # The shared mock handles CORS.
        if ('referer' in req.headers or 'cookie' in req.headers or req.headers.get('authorization') != 'Bearer ' + KEY):
            mock.errors.append('Unexpected image request metadata')
            return route.abort()
        mock.requests.append('/api/v1/images')
        mock.images.append(req.post_data_json)
        route.fulfill(headers={'Access-Control-Allow-Origin': '*'}, json={'data': [mock.image]})

    context.route('https://openrouter.ai/api/v1/images', intercept)


def verify_image_request(body, expected, model):
    assert body == dict(model=model, prompt=body['prompt'], n=1, aspect_ratio='1:1', response_format='b64_json',
                        provider=dict(data_collection='deny', allow_fallbacks=False))
    assert body['prompt'].endswith(expected)
    for private in (SECRET, 'Discover', 'Reveal 0', TOPIC, 'Find sunlight', 'faces south', KEY):
        assert private not in json.dumps(body)


def insert_image(page, mock, original):
    page.locator('#world .frame-title').first.click()
    page.click('#open-ai')
    select(page, 'mode', 'device')
    select(page, 'task', 'image')
    page.fill('#ai-text', IMAGE_REQUEST)
    expect(page.locator('#ai-next')).to_have_text('Use OpenRouter')
    page.click('#ai-next')
    expect(page.locator('input[name=ai-mode][value=cloud]')).to_be_checked()
    if page.locator('#ai-providers:not([open])').count():
        page.click('#ai-providers > summary')
    page.check('#ai-manual')
    expect(page.locator('#ai-next')).to_have_text('Use OpenRouter')
    page.click('#ai-next')
    expect(page.locator('#ai-manual')).not_to_be_checked()
    expect(page.locator('#ai-next')).to_have_text('Connect OpenRouter')
    expect(page.locator('#ai-image-model')).to_have_value(DEFAULT_IMAGE)
    expect(page.locator('#ai-image-model option')).to_have_count(2)
    assert not mock.requests and not mock.auth
    connect(page)
    assert not mock.images and not mock.prompts
    page.click('#ai-next')
    expect(page.locator('#ai-error')).to_contain_text('no usable image')
    expect(page.locator('#ai-image-review')).to_be_hidden()
    expect(page.locator('#ai-text')).to_have_value(IMAGE_REQUEST)
    assert len(mock.images) == 1
    verify_image_request(mock.images[0], IMAGE_REQUEST, DEFAULT_IMAGE)

    # Generate a valid raster fixture entirely in the browser. The app must decode it locally.
    mock.image = page.evaluate("""() => {
        const c = document.createElement('canvas');
        c.width = c.height = 96;
        const g = c.getContext('2d');
        g.fillStyle = '#fff8dd'; g.fillRect(0,0,96,96);
        g.fillStyle = '#137750'; g.beginPath(); g.ellipse(48,48,18,34,.6,0,2*Math.PI); g.fill();
        return {media_type:'image/png', b64_json:c.toDataURL('image/png').split(',')[1]};
    }""")
    page.select_option('#ai-image-model', OTHER_IMAGE)
    assert len(mock.images) == 1
    page.click('#ai-next')
    preview = page.locator('#ai-image-review img')
    expect(preview).to_be_visible()
    source = preview.get_attribute('src')
    assert source.startswith('data:image/jpeg;base64,')
    assert preview.evaluate('async img => { await img.decode(); return img.naturalWidth; }') == 96
    expect(page.locator('#world .item-image')).to_have_count(0)
    expect(page.locator('#ai-image-destination')).to_have_value('current')
    page.fill('#ai-alt', ALT)
    page.click('#ai-next')
    expect(page.locator('#orbit-ai')).to_have_count(0)
    approved = save(page)
    image = approved['frames'][0]['items'].pop()
    assert image['type'] == 'image' and image['src'] == source and image['text'] == ALT
    assert approved == original
    page.click('#undo')
    assert save(page) == original
    assert len(mock.images) == 2
    verify_image_request(mock.images[-1], IMAGE_REQUEST, OTHER_IMAGE)
    print('PASS Remote URL rejected, inline image reviewed, described, embedded on the selected frame and undone')


def image_frame(page, mock):
    data = fixture()
    data['title'] = 'Image destination'
    data['story'].insert(1, dict(type='stop', id='close-up',
                                 target=dict(type='object', frameId='frame-0', itemId='box-0')))
    load(page, data)
    original = save(page)
    for camera in (False, True):
        page.locator('#world .frame-title').first.click()
        if camera:
            page.click('#view-slides')
            page.click('#slide-next')
            expect(page.locator('#slide-preview')).to_contain_text('Camera preview · Object')
        page.click('#open-ai')
        select(page, 'task', 'image')
        page.fill('#ai-text', IMAGE_REQUEST)
        before = len(mock.images)
        page.click('#ai-next')
        preview = page.locator('#ai-image-review img')
        expect(preview).to_be_visible()
        source = preview.get_attribute('src')
        verify_image_request(mock.images[-1], IMAGE_REQUEST, DEFAULT_IMAGE)
        destination = page.locator('#ai-image-destination')
        if camera:
            expect(destination.locator('option[value=current]')).to_have_js_property('disabled', True)
            expect(destination).to_have_value('new')
        else:
            expect(destination).to_have_value('current')
            destination.select_option('new')
        page.fill('#ai-alt', ALT)
        expect(page.locator('#world .item-image')).to_have_count(0)
        expect(page.locator('#ai-next')).to_be_enabled()
        page.click('#ai-next')
        expect(page.locator('#orbit-ai')).to_have_count(0)
        assert len(mock.images) == before + 1
        approved = save(page)
        frame = approved['frames'].pop()
        stop = approved['story'].pop()
        assert approved == original
        assert stop['target'] == dict(type='frame', frameId=frame['id'])
        image, = [item for item in frame['items'] if item['type'] == 'image']
        assert image['src'] == source and image['text'] == ALT
        assert 0 < image['w'] == image['h']
        assert 0 <= image['x'] <= frame['w'] - image['w'] and 0 <= image['y'] <= frame['h'] - image['h']
        page.click('#undo')
        assert save(page) == original
    print('PASS New image frame by choice or from a camera preview, approved source and description, one Undo')


def illustrate(page, mock):
    page.click('#ai-illustrate summary')
    expect(page.locator('#ai-image-info')).to_contain_text('credits')
    assert 'Find sunlight' in page.input_value('#ai-image-prompt')
    expect(page.locator('#ai-image-generate')).to_be_enabled()
    page.select_option('#ai-illustration-model', OTHER_IMAGE)
    page.click('#ai-image-topic')
    expect(page.locator('#ai-image-prompt')).to_have_value('Find sunlight')
    page.fill('#ai-image-prompt', DRAFT_REQUEST)
    assert len(mock.images) == 2
    page.click('#ai-image-generate')
    preview = page.locator('#ai-preview .item-image img')
    expect(preview).to_be_visible()
    verify_image_request(mock.images[-1], DRAFT_REQUEST, OTHER_IMAGE)
    page.fill('#ai-image-alt', ALT)
    source = preview.get_attribute('src')
    page.click('#ai-forward')
    expect(preview).to_have_count(0)
    assert 'Prepare soil' in page.input_value('#ai-image-prompt')
    assert DRAFT_REQUEST not in page.input_value('#ai-image-prompt')
    page.click('#ai-prev')
    expect(preview).to_have_attribute('src', source)
    expect(page.locator('#ai-image-alt')).to_have_value(ALT)
    return source


def verify_deck(deck, style, source):
    frames, story = deck['frames'], deck['story']
    assert len(frames) == (3 if style == 'slides' else 4)
    slides = frames[-3:]
    assert [f['title'] for f in slides] == [s['title'] for s in PLAN['slides']]
    first, second = story[-2:]
    assert [first['title'], second['title']] == ['Plant', 'Maintain']
    stops = first['children'] + second['children']
    assert [s['target']['frameId'] for s in stops] == [f['id'] for f in slides]
    assert stops[0]['notes'] == PLAN['slides'][0]['notes']
    assert any(effect.get('motion') == 'path' for effect in stops[0]['effects'])
    images = [item for f in frames for item in f['items'] if item['type'] == 'image']
    if style == 'slides':
        assert len(story) == 2 and not deck['connections']
        assert len({f['y'] for f in slides}) == 1 and slides[0]['x'] < slides[1]['x'] < slides[2]['x']
        assert all(stop['transition']['travel'] == 'cut' for stop in stops)
        image, = images
        assert image in slides[0]['items'] and image['src'] == source and image['text'] == ALT
        assert source.startswith('data:image/jpeg;base64,')
    else:
        agenda = frames[0]
        assert len(story) == 3 and story[0]['target']['frameId'] == agenda['id']
        assert {item['jumpId'] for item in agenda['items'] if 'jumpId' in item} == {stops[0]['id'], stops[2]['id']}
        a, b, c = [frame['id'] for frame in slides]
        assert {(edge['from'], edge['to']) for edge in deck['connections']} == {
            (agenda['id'], a), (a, b), (agenda['id'], c)}
        assert stops[2]['transition']['travel'] == 'wide' and not images
    assert not any(value in json.dumps(deck) for value in (KEY, SECRET, DRAFT_REQUEST, 'invalid.test'))


def create_deck(page, mock, style):
    page.click('#open-ai')
    select(page, 'task', 'draft')
    select(page, 'format', style)
    page.fill('#ai-text', TOPIC)
    page.select_option('#ai-count', '3')
    count = len(mock.prompts)
    mock.answer = json.dumps(PLAN)
    page.click('#ai-next')
    expect(page.locator('#ai-delivery')).to_have_value(style)
    assert len(mock.prompts) == count + 1 and TOPIC in mock.prompts[-1]
    assert ('skip the agenda' if style == 'slides' else 'interactive agenda') in mock.prompts[-1]
    assert SECRET not in mock.prompts[-1] and DRAFT_REQUEST not in mock.prompts[-1]
    expect(page.locator('#ai-animation')).to_have_value('rise')
    expect(page.locator('#ai-preview .item-image')).to_have_count(0)
    source = illustrate(page, mock) if style == 'slides' else None
    page.select_option('#ai-delivery', 'zoom' if style == 'slides' else 'slides')
    page.select_option('#ai-delivery', style)
    expect(page.locator('#ai-motion')).to_have_value('Subtle' if style == 'slides' else 'Cinematic')
    page.select_option('#ai-animation', 'none')
    expect(page.locator('#ai-play')).to_be_disabled()
    page.select_option('#ai-animation', 'trace')
    page.click('#ai-play')
    expect(page.locator('#ai-preview .frame-title')).to_have_text('Find sunlight')
    page.select_option('#ai-destination', 'new')
    page.click('#ai-next')
    summary = '2 chapters · 3 slides' + (' · 1 linked overview' if style == 'zoom' else '')
    expect(page.locator('#chapters-summary')).to_have_text(summary)
    expect(page.locator('#chapters-style')).to_have_text('Full-screen slides' if style == 'slides' else 'Zoom map')
    expect(page.locator('#chapters fieldset')).to_be_hidden()
    page.click('#chapters-apply')
    expect(page.locator('#orbit-ai')).to_have_count(0)
    verify_deck(save(page), style, source)
    print('PASS', style, 'style, animation preview, chapter approval and exported deck')


def exercise(browser, url):
    with browser.new_context(locale='en-US', service_workers='block', viewport=dict(width=1440, height=920),
                             reduced_motion='no-preference') as context:
        context.set_default_timeout(7500)
        mock = mock_openrouter(context, url)
        mock_images(context, mock)
        page = context.new_page()
        page.on('response', lambda response: mock.errors.append(urlsplit(response.url).path)
                if response.status >= 400 else None)
        page.goto(url)
        assert not mock.errors, mock.errors
        expect(page.locator('#deck-name')).to_be_enabled()
        load(page, fixture())
        insert_image(page, mock, save(page))
        create_deck(page, mock, 'slides')
        create_deck(page, mock, 'zoom')
        image_frame(page, mock)
        assert len(mock.auth) == 1 and len(mock.images) == 5 and len(mock.prompts) == 2
        expected = ['/api/v1/auth/keys', '/api/v1/key']
        for path in ('images', 'images', 'chat/completions', 'images', 'chat/completions', 'images', 'images'):
            expected += ['/api/v1/key', '/api/v1/' + path]
        assert mock.requests == expected
    assert not mock.errors, mock.errors
    print('PASS Only the expected simulated sign-in, credit checks and seven explicit requests')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url', nargs='?', default='http://127.0.0.1:3000/')
    parser.add_argument('--engine', choices=['chromium', 'firefox', 'webkit'], default='chromium')
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = getattr(pw, args.engine).launch()
        exercise(browser, args.url)
        browser.close()
