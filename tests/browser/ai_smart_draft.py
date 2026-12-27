"""Verify image approval and per-slide animation in Create slides with intercepted provider traffic."""
import argparse
import json

from playwright.sync_api import expect, sync_playwright

from ai_draft_exit import discard
from ai_cloud import KEY, mock_openrouter
from ai_create import DEFAULT_IMAGE, OTHER_IMAGE, mock_images, verify_image_request
from ai_editor import load
from ai_editor_cloud import TOPIC, connect, select
from ai_history import enable_history
from chapters import save
from publish import SECRET, fixture


EDITED_PROMPT = 'Ceramic watering can, side view, soft afternoon light'
EDITED_ALT = 'A blue watering can with a long spout'
SLIDES = [
    dict(chapter='Planting', title='Basil on the windowsill', detail='Set the pot near a sunny window.',
         layout='hero', visual='leaf', imagePrompt='Watercolor of basil in a terracotta pot',
         imageAlt='Basil leaves above a clay pot', notes='Ask about the classroom windows.',
         animation='trace', transition='smooth', motionPlan=dict(
             duration=930, bend=-125, pullback=23, easing='linear', revealMs=680,
             direction='left', distance=30, sequence='stagger', staggerMs=145)),
    dict(title='Sow the seeds', detail='Start with damp potting soil.', layout='process',
         points=['Fill the pot', 'Add seeds', 'Cover lightly'], animation='cascade', transition='cut',
         motionPlan=dict(revealMs=420, sequence='click')),
    dict(chapter='Care', title='Check the soil', detail='Water when the surface dries.',
         layout='editorial', imagePrompt='A brass mister next to a potted herb',
         imageAlt='Brass mister beside a plant', animation='rise', transition='wide',
         motionPlan=dict(duration=810, revealMs=390, sequence='together')),
    dict(title='Rotate the pot', detail='Turn it to give both sides light.', layout='comparison',
         points=['Window side', 'Room side'], animation='focus', transition='smooth'),
    dict(title='Harvest a few leaves', detail='Leave enough foliage for new growth.',
         layout='closing', animation='none', transition='cut'),
]


def image_replies(page, mock):
    # Two distinct raster fixtures make cross-slide swaps visible in the export.
    first, second = page.evaluate("""() => ['#20734e', '#21459b'].map(color => {
        const c = document.createElement('canvas'), g = c.getContext('2d');
        c.width = c.height = 32;
        g.fillStyle = color;
        g.fillRect(0,0,32,32);
        return {media_type:'image/png', b64_json:c.toDataURL().split(',')[1]};
    })""")
    rejected = mock.image

    def choose_reply(route):
        if route.request.method == 'POST':
            mock.image = {0: first, 1: rejected}.get(len(mock.images), second)
        route.fallback()  # Reuse the shared image mock's authorization and metadata checks.

    page.context.route('https://openrouter.ai/api/v1/images', choose_reply)


def review_plan(page, mock):
    page.click('#open-ai')
    select(page, 'mode', 'cloud')
    enable_history(page)
    expect(page.locator('#ai-task-list')).to_have_value('draft')
    expect(page.locator('#ai-formats')).to_have_value('auto')
    expect(page.locator('#ai-picture-mode')).to_have_value('review')
    expect(page.locator('#ai-count')).to_have_value('5')
    page.fill('#ai-text', TOPIC)
    assert not mock.requests and not mock.auth
    connect(page)
    assert not mock.images and not mock.prompts
    mock.answer = json.dumps(dict(theme='Botanical', arrangement='map', slides=SLIDES))
    page.click('#ai-next')
    expect(page.locator('#ai-picture-plan')).to_be_visible()
    expect(page.locator('#ai-count-warning')).to_be_hidden()
    prompt, = mock.prompts
    assert all(word in prompt for word in (TOPIC, 'imagePrompt', 'imageAlt', 'motionPlan', 'revealMs'))
    assert not any(word in prompt for word in (KEY, SECRET, 'Discover', 'Reveal 0', 'frame-0'))
    expect(page.locator('#ai-preview .item-image')).to_have_count(0)
    if page.locator('#ai-picture-plan:not([open])').count():
        page.click('#ai-picture-plan > summary')
    checks = page.locator('#ai-picture-list input[type=checkbox]')
    first = page.get_by_label('Generate image for slide 1', exact=True)
    third = page.get_by_label('Generate image for slide 3', exact=True)
    prompt3 = page.get_by_label('Image prompt for slide 3', exact=True)
    generate = page.locator('#ai-picture-generate')
    expect(checks).to_have_count(3)  # The process and comparison retain their native graphics.
    expect(first).to_be_checked()
    expect(third).to_be_checked()
    expect(checks.last).not_to_be_checked()
    expect(page.get_by_label('Image prompt for slide 1', exact=True)).to_have_value(SLIDES[0]['imagePrompt'])
    expect(prompt3).to_have_value(SLIDES[2]['imagePrompt'])
    expect(generate).to_contain_text('$0.02')
    third.uncheck()
    expect(generate).to_contain_text('$0.01')
    prompt3.fill(EDITED_PROMPT)
    expect(third).not_to_be_checked()
    third.check()
    page.select_option('#ai-picture-model', OTHER_IMAGE)
    expect(generate).to_contain_text('$0.068')
    page.select_option('#ai-picture-model', DEFAULT_IMAGE)
    expect(generate).to_contain_text('$0.02')
    assert not mock.images
    print('PASS Default Create slides proposes two editable pictures and motion in one text request.')

    generate.click()
    expect(page.locator('#ai-error')).to_contain_text('no usable image')
    expect(first).to_be_disabled()
    expect(third).to_be_checked()
    expect(third).to_be_enabled()
    expect(prompt3).to_have_value(EDITED_PROMPT)
    expect(generate).to_contain_text('$0.01')
    assert len(mock.images) == 2
    verify_image_request(mock.images[0], SLIDES[0]['imagePrompt'], DEFAULT_IMAGE)
    verify_image_request(mock.images[1], EDITED_PROMPT, DEFAULT_IMAGE)
    expect(page.locator('#ai-picture-message')).to_contain_text('slide 3')
    generate.click()
    expect(third).to_be_disabled()
    expect(generate).to_be_hidden()
    expect(page.locator('#ai-error')).to_be_empty()
    assert len(mock.images) == 3
    verify_image_request(mock.images[2], EDITED_PROMPT, DEFAULT_IMAGE)
    history = page.evaluate("localStorage.getItem('orbit.ai.history')")
    assert TOPIC in history and not any(word in history for word in (SLIDES[0]['imagePrompt'], EDITED_PROMPT, KEY))
    expect(page.locator('#world .item-image')).to_have_count(0)
    print('PASS Partial failure keeps the completed picture. Retry sends only the outstanding edited prompt.')


def preview(page):
    page.locator('#ai-picture-list button').first.click()
    expect(page.locator('#ai-animation')).to_have_value('trace')
    expect(page.locator('#ai-move')).to_have_value('smooth')
    for key in ('duration', 'bend', 'pullback', 'sequence', 'staggerMs', 'revealMs'):
        expect(page.locator('#ai-draft-' + key)).to_have_value(str(SLIDES[0]['motionPlan'][key]))
    image = page.locator('#ai-preview .item-image img')
    expect(image).to_be_visible()
    first = image.get_attribute('src')
    expect(page.locator('#ai-image-alt')).to_have_value(SLIDES[0]['imageAlt'])
    # Play a detached chapter preview, including its overview, before approval.
    page.click('#ai-play-draft')
    expect(page.locator('#ai-draft-progress')).to_contain_text('Opening stop')
    stage = page.locator('#ai-draft-player')
    expect(stage).to_be_visible()
    expect(page.locator('#ai-forward')).to_be_hidden()
    expect(stage.locator('.world .frame')).to_have_count(6)
    expect(stage.locator('.world .item-image')).to_have_count(2)
    expect(page.locator('#ai-draft-position')).to_have_text('Stop 2 of 6', timeout=12000)
    expect(page.locator('#ai-draft-progress')).to_contain_text('930 ms')
    expect(stage.locator('.frame.is-current .item-image img')).to_have_attribute('src',first)
    page.click('#ai-play-draft')
    expect(stage).to_be_hidden()
    expect(page.locator('#ai-forward')).to_be_visible()
    expect(stage.locator('.frame')).to_have_count(0)
    expect(page.locator('#ai-preview .item-image img')).to_have_attribute('src',first)
    expect(page.locator('#world .frame')).to_have_count(3)
    play = page.locator('#ai-play')
    play.click()
    assert page.locator('#ai-preview .item-image').evaluate("""node =>
        node.orbitEffect.effect.getTiming().duration === 680 && node.orbitEffect.effect.getKeyframes().length > 2""")
    page.click('#ai-forward')
    expect(page.locator('#ai-animation')).to_have_value('cascade')
    expect(page.locator('#ai-move')).to_have_value('cut')
    expect(page.locator('#ai-draft-sequence')).to_have_value('click')
    page.click('#ai-draft-caption')
    page.fill('#ai-draft-revealMs', '540')
    page.locator('#ai-draft-revealMs').blur()
    expect(page.locator('#ai-draft-caption')).to_contain_text('540 ms')
    expect(image).to_have_count(0)
    for i, label in enumerate(SLIDES[1]['points']):
        play.click()
        expect(page.locator('#ai-preview .item-text:not(.effect-hidden)').filter(has_text=label)).to_have_count(1)
        expect(page.locator('#ai-preview .item-arrow.effect-hidden')).to_have_count(2 - i)
        if i < 2:
            expect(page.locator('#ai-preview .item-arrow.effect-hidden').first).to_have_css('opacity','0')
    expect(play).to_contain_text('Replay')
    page.click('#ai-forward')
    expect(image).to_be_visible()
    second = image.get_attribute('src')
    assert first != second and all(src.startswith('data:image/jpeg;base64,') for src in (first, second))
    if page.locator('#ai-illustrate:not([open])').count():
        page.click('#ai-illustrate > summary')
    expect(page.locator('#ai-image-prompt')).to_have_value(EDITED_PROMPT)
    expect(page.locator('#ai-image-alt')).to_have_value(SLIDES[2]['title'])
    page.fill('#ai-image-alt', EDITED_ALT)
    page.select_option('#ai-destination', 'current')
    page.click('#ai-next')
    expect(page.locator('#chapters-summary')).to_contain_text('2 chapters · 5 slides')
    expect(page.locator('#world .frame')).to_have_count(3)
    page.click('#chapters-back')
    expect(image).to_have_attribute('src', second)
    expect(page.locator('#ai-image-alt')).to_have_value(EDITED_ALT)
    page.click('#ai-next')
    page.click('#chapters-apply')
    expect(page.locator('#orbit-ai')).to_have_count(0)
    print('PASS Trace and three separate builds preview in place. Chapter review preserves artwork and edited alt text.')
    return first, second


def verify(page, original, sources):
    approved = save(page)
    frames = approved['frames'][-5:]
    stops = [stop for chapter in approved['story'][-2:] for stop in chapter['children']]
    assert [f['title'] for f in frames] == [s['title'] for s in SLIDES]
    assert [s['target']['frameId'] for s in stops] == [f['id'] for f in frames]
    pictures = [(i, item) for i, f in enumerate(frames) for item in f['items'] if item['type'] == 'image']
    assert [(i, item['src'], item['text']) for i, item in pictures] == [
        (0, sources[0], SLIDES[0]['imageAlt']), (2, sources[1], EDITED_ALT)]
    assert stops[0]['transition'] == dict(travel='custom', duration=930, bend=-125, pullback=23, easing='linear')
    assert stops[0]['notes'] == SLIDES[0]['notes']
    trace, = [e for e in stops[0]['effects'] if e['itemId'] == pictures[0][1]['id']]
    assert trace['duration'] == 680 and trace['motion'] == 'path' and trace['path'][-1][0] < 0
    assert stops[1]['transition']['travel'] == 'cut'
    assert sum('start' not in e for e in stops[1]['effects']) == 3
    assert all(e['duration'] == 540 for e in stops[1]['effects'])
    assert stops[2]['transition']['travel'] == 'wide' and stops[2]['transition']['duration'] == 810
    assert stops[2]['effects'] and all(e['duration'] == 390 and not e['delay'] for e in stops[2]['effects'])
    assert not stops[-1]['effects']
    exported = json.dumps(approved)
    assert not any(word in exported for word in (KEY, EDITED_PROMPT, SLIDES[0]['imagePrompt'],
                                                  SLIDES[2]['imagePrompt'], SLIDES[2]['imageAlt']))
    page.click('#undo')
    assert save(page) == original
    print('PASS Export contains editable images, descriptions and native timing. One Undo restores the original deck.')


def other_modes(page, mock, original):
    # The model asks for two pictures. A three-slide automatic run authorizes only one.
    mock.answer = json.dumps([SLIDES[0], SLIDES[1], SLIDES[2]])
    page.click('#open-ai')
    page.fill('#ai-text', TOPIC)
    page.select_option('#ai-count', '3')
    mode = page.locator('#ai-picture-mode')
    mode.select_option('auto')
    expect(page.locator('#ai-next')).to_contain_text('1 image')
    page.click('#ai-data > summary')
    page.fill('#ai-table', 'Label,Value\nA,2\nB,4')
    expect(mode).to_have_value('review')
    expect(mode.locator('option[value=auto]')).to_be_disabled()
    page.fill('#ai-table', '')
    mode.select_option('auto')
    before = len(mock.images)
    page.click('#ai-next')
    expect(page.locator('#ai-preview .item-image img')).to_be_visible()
    expect(page.locator('#ai-next')).to_be_visible()
    assert len(mock.images) == before + 1
    verify_image_request(mock.images[-1], SLIDES[0]['imagePrompt'], DEFAULT_IMAGE)
    page.click('#ai-back')
    expect(mode).to_have_value('review')

    # A model can decline illustrations. Never fill the cap just because it is available.
    mock.answer = json.dumps([dict(SLIDES[0], imagePrompt=None), SLIDES[1], SLIDES[-1]])
    mode.select_option('auto')
    page.click('#ai-next')
    expect(page.locator('#ai-status')).to_contain_text('No image requests were sent')
    assert len(mock.images) == before + 1
    page.click('#ai-back')
    expect(mode).to_have_value('review')

    # A previous draft's queue should never show up in an unrelated task.
    select(page, 'task', 'ask')
    page.fill('#ai-text', 'How do I present?')
    mock.answer = 'Click Present.'
    page.click('#ai-next')
    expect(page.locator('#ai-answer')).to_have_text(mock.answer)
    expect(page.locator('#ai-picture-plan')).to_be_hidden()
    page.click('#ai-back')
    select(page, 'task', 'draft')
    mode.select_option('off')
    mock.answer = json.dumps([SLIDES[0], SLIDES[1], SLIDES[2]])
    page.click('#ai-next')
    expect(page.locator('#ai-slide-review')).to_be_visible()
    expect(page.locator('#ai-picture-plan')).to_be_hidden()
    expect(page.locator('#ai-illustrate')).to_be_hidden()
    expect(page.locator('#ai-preview .item-image')).to_have_count(0)
    assert len(mock.images) == before + 1
    page.click('#ai-close')
    assert save(page) == original
    print('PASS Automatic generation respects its cap and resets to review. Off ignores unsolicited picture plans.')


def text_only(page, mock, original):
    page.click('#open-ai')
    page.fill('#ai-text', TOPIC)
    page.select_option('#ai-count', '3')
    mode = page.locator('#ai-picture-mode')
    mode.select_option('auto')
    page.fill('#ai-text', 'Nur Text, keine Bilder. ' + TOPIC)
    expect(mode).to_be_disabled()
    expect(mode).to_have_value('review')
    expect(page.locator('#ai-picture-hint')).to_contain_text('turns off image requests')
    mock.answer = json.dumps(SLIDES[:3])
    before = len(mock.images)
    page.click('#ai-next')
    expect(page.locator('#ai-slide-review')).to_be_visible()
    assert 'imagePrompt' not in mock.prompts[-1]
    expect(page.locator('#ai-picture-plan')).to_be_hidden()
    page.click('#ai-compare-looks')
    page.click('#ai-compare-mode input[value=slide] + span')
    expect(page.locator('#ai-alternative-list button')).to_have_count(4)
    page.click('#ai-compare-looks')
    for i in range(3):
        expect(page.locator('#ai-layout')).to_have_value('statement')
        expect(page.locator('#ai-illustrate')).to_be_hidden()
        expect(page.locator('#ai-preview img')).to_have_count(0)
        if i < 2:
            page.click('#ai-forward')
    page.click('#ai-back')
    page.fill('#ai-text', TOPIC)
    expect(mode).to_be_enabled()
    expect(mode).to_have_value('review')
    assert len(mock.images) == before
    page.click('#ai-close')
    assert save(page) == original
    print('PASS A text-only brief cancels prior image consent and ignores unsolicited image prompts.')


def count_mismatch(page, mock, original):
    # The same four-slide reply is too long for one request and too short for the other.
    mock.answer = json.dumps(SLIDES[:4])
    for requested in (3, 5):
        before = len(mock.images)
        page.click('#open-ai')
        page.fill('#ai-text', TOPIC)
        page.select_option('#ai-count', str(requested))
        page.select_option('#ai-picture-mode', 'auto')
        page.click('#ai-next')
        warning = page.locator('#ai-count-warning')
        expect(warning).to_be_visible()
        expect(warning).to_contain_text(f'Requested {requested} slides, received 4')
        expect(warning).to_contain_text('Automatic images skipped')
        expect(page.locator('#ai-result-title')).to_contain_text('4 slides')
        generate = page.locator('#ai-picture-generate')
        expect(generate).to_be_enabled()
        assert len(mock.images) == before

        # Matching the requested length by hand must not reactivate automatic generation.
        outline = page.locator('#ai-result')
        text = outline.input_value()
        outline.fill(text.partition(SLIDES[3]['title'])[0].rstrip() if requested == 3
                     else text + '\n' + SLIDES[4]['title'])
        expect(page.locator('#ai-result-title')).to_contain_text(f'{requested} slides')
        page.click('#ai-picture-plan > summary')
        first = page.get_by_label('Generate image for slide 1', exact=True)
        expect(first).to_be_checked()
        expect(page.get_by_label('Image prompt for slide 1', exact=True)).to_have_value(SLIDES[0]['imagePrompt'])
        page.get_by_label('Generate image for slide 3', exact=True).uncheck()
        expect(generate).to_contain_text('1 image')
        assert len(mock.images) == before
        generate.click()
        expect(first).to_be_disabled()
        expect(page.locator('#ai-preview .item-image img')).to_be_visible()
        assert len(mock.images) == before + 1
        verify_image_request(mock.images[-1], SLIDES[0]['imagePrompt'], DEFAULT_IMAGE)
        discard(page)
        assert save(page) == original
    print('PASS Short and long replies keep image suggestions and require manual approval even after edits.')


def hold_image_request(page, number):
    page.evaluate("""number => {
        const fetch = window.fetch;
        let count = 0;
        window.pendingImage = null;
        window.fetch = (url, opts) => {
            if (!String(url).endsWith('/images') || ++count !== number) return fetch(url, opts);
            window.fetch = fetch;
            window.pendingImage = opts.signal;
            return new Promise((resolve, reject) => opts.signal.addEventListener('abort',
                () => reject(opts.signal.reason), {once:true}));
        };
    }""", number)


def cancel_batch(page, mock, original):
    # Hold the second picture until Stop. The approved third picture must never start.
    hold_image_request(page, 2)
    page.click('#open-ai')
    page.fill('#ai-text', TOPIC)
    mock.answer = json.dumps(SLIDES)
    page.click('#ai-next')
    page.click('#ai-picture-plan > summary')
    checks = page.locator('#ai-picture-list input[type=checkbox]')
    checks.last.check()
    before = len(mock.images)
    page.click('#ai-picture-generate')
    page.wait_for_function('!!window.pendingImage')
    expect(page.locator('#ai-back')).to_have_text('Stop')
    page.click('#ai-back')
    page.wait_for_function('window.pendingImage.aborted')
    expect(page.locator('#ai-picture-message')).to_contain_text('Stopped')
    expect(checks.first).to_be_disabled()
    expect(page.locator('#ai-picture-generate')).to_contain_text('2 images')
    expect(page.locator('#ai-preview .item-image img')).to_be_visible()
    discard(page)
    assert save(page) == original
    assert len(mock.images) == before + 1
    print('PASS Stop aborts the active picture and skips the next. Closing discards the draft.')


def close_automatic_draft(page, mock, original):
    hold_image_request(page, 1)
    page.click('#open-ai')
    page.fill('#ai-text', TOPIC)
    page.select_option('#ai-picture-mode', 'auto')
    mock.answer = json.dumps(SLIDES)
    page.click('#ai-next')
    page.wait_for_function('window.pendingImage && !window.pendingImage.aborted')
    expect(page.locator('#ai-picture-message')).to_contain_text('Image 1 of 2')
    sent = mock.requests.copy()
    # Observe the signal during the same click, after the app's handler but
    # before the browser delivers the asynchronous dialog close event.
    close = page.locator('#ai-close')
    close.evaluate("""button => button.addEventListener('click', () => {
        window.abortedDuringClick = window.pendingImage.aborted;
    }, {once:true})""")
    close.click()
    assert page.evaluate('window.abortedDuringClick')
    expect(page.locator('#orbit-ai')).to_have_count(0)
    assert save(page) == original
    assert mock.requests == sent
    print('PASS Closing during automatic generation aborts immediately and skips the second image.')


def exercise(browser, url):
    with browser.new_context(service_workers='block', viewport=dict(width=1440, height=920),
                             reduced_motion='no-preference') as context:
        context.set_default_timeout(7500)
        mock = mock_openrouter(context, url)
        mock_images(context, mock)
        page = context.new_page()
        page.on('response', lambda response: mock.errors.append(response.url)
                if response.status >= 400 and response.request.resource_type in ('script', 'stylesheet') else None)
        page.goto(url)
        assert not mock.errors, mock.errors
        expect(page.locator('#deck-name')).to_be_enabled()
        image_replies(page, mock)
        load(page, fixture())
        original = save(page)
        review_plan(page, mock)
        sources = preview(page)
        verify(page, original, sources)
        assert len(mock.prompts) == 1 and len(mock.images) == 3
        other_modes(page, mock, original)
        assert len(mock.auth) == 1 and len(mock.prompts) == 5 and len(mock.images) == 4
        cancel_batch(page, mock, original)
        assert len(mock.prompts) == 6 and len(mock.images) == 5
        close_automatic_draft(page, mock, original)
        assert len(mock.prompts) == 7 and len(mock.images) == 5
        count_mismatch(page, mock, original)
        assert len(mock.prompts) == 9 and len(mock.images) == 7
        text_only(page, mock, original)
        assert len(mock.prompts) == 10 and len(mock.images) == 7
    assert not mock.errors, mock.errors


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url', nargs='?', default='http://127.0.0.1:3000/')
    parser.add_argument('--engine', choices=['chromium', 'firefox', 'webkit'], default='chromium')
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = getattr(pw, args.engine).launch()
        exercise(browser, args.url)
        browser.close()
