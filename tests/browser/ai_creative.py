"""Create, compare, remix and approve a draft with intercepted OpenRouter requests."""
import argparse
import json

from playwright.sync_api import expect, sync_playwright

from ai_cloud import mock_openrouter
from ai_create import mock_images
from ai_editor import load
from ai_editor_cloud import connect, select
from ai_history import enable_history, history, reuse
from ai_smart_draft import SLIDES, image_replies
from chapters import save
from publish import fixture


BRIEF = 'Help a class grow a windowsill garden.'
SETTINGS = dict(narrative='workshop', audience='students', creativity='bold',
                density='minimal', pace='brisk', theme='Midnight')


def geometry(page, selector='#ai-preview'):
    return page.locator(selector).evaluate("""node => [...node.querySelectorAll('.frame-item, .frame-title')].map(el =>
        [el.style.left,el.style.top,el.style.width,el.style.height,el.textContent])""")


def preview_stops(page, count):
    page.click('#ai-play-draft')
    expect(page.locator('#ai-draft-player')).to_be_visible()
    expect(page.locator('#ai-draft-position')).to_contain_text(f' of {count}')
    page.click('#ai-play-draft')
    expect(page.locator('#ai-draft-player')).to_be_hidden()


def story_path(page, original):
    page.select_option('#ai-delivery', 'zoom')
    page.click('#ai-tour-panel > summary')
    page.click('#ai-arrangements input[value=radial] + span')
    expect(page.locator('#ai-arrangements input[value=row] + span')).to_be_hidden()
    closeups = page.locator('#ai-closeups')
    wide = page.locator('#ai-wide-chapters')
    summary = page.locator('#ai-tour-summary')
    expect(closeups).not_to_be_checked()
    expect(wide).not_to_be_checked()
    closeups.check()
    wide.check()
    # Keep the process detail in Planting and skip the suggestion in Care.
    process = page.get_by_label('2. Cover lightly', exact=True)
    comparison = page.get_by_label('4. Room side', exact=True)
    expect(process).to_be_checked()
    expect(comparison).to_be_checked()
    comparison.click()
    expect(summary).to_have_text('1 close-up · Chapter pullbacks')

    for selector, value, restore, count in (('#ai-delivery', 'slides', 'zoom', 5),
                                            ('#ai-motion', 'None', 'Cinematic', 6)):
        page.select_option(selector, value)
        expect(closeups).to_be_disabled()
        expect(wide).to_be_disabled()
        expect(summary).to_be_empty()
        preview_stops(page, count)
        page.select_option(selector, restore)
        expect(closeups).to_be_enabled()
        expect(wide).to_be_enabled()
        expect(process).to_be_checked()
        expect(comparison).not_to_be_checked()

    # One overview, five slides, one close-up and two chapter pullbacks.
    expected_stops = 9
    preview_stops(page, expected_stops)
    expect(page.locator('#world .frame')).to_have_count(len(original['frames']))
    page.select_option('#ai-destination', 'current')
    page.click('#ai-next')
    expect(page.locator('#chapters-summary')).to_contain_text('3 extra stops')
    expect(page.locator('#chapters input[value=radial]')).to_be_checked()
    page.click('#chapters-back')
    expect(comparison).not_to_be_checked()
    expect(summary).to_have_text('1 close-up · Chapter pullbacks')
    page.click('#ai-next')
    page.click('#chapters-apply')
    approved = save(page)
    overview, planting, care = approved['story'][len(original['story']):]
    stops = [overview, *planting['children'], *care['children']]
    assert len(stops) == expected_stops
    assert [s['target']['type'] for s in stops] == [
        'frame', 'frame', 'frame', 'object', 'wide', 'frame', 'frame', 'frame', 'wide']
    frames = approved['frames'][-5:]
    hub = approved['frames'][-6]
    assert frames[0]['y'] < hub['y'] < frames[-1]['y']
    assert frames[0]['x'] > hub['x'] > frames[-1]['x']
    point, = [item for item in frames[1]['items'] if item.get('text') == 'Cover lightly']
    assert stops[3]['target'] == dict(type='object', frameId=frames[1]['id'], itemId=point['id'])
    assert planting['children'][-1]['target']['frameIds'] == [f['id'] for f in frames[:2]]
    assert care['children'][-1]['target']['frameIds'] == [f['id'] for f in frames[2:]]
    page.click('#undo')
    assert save(page) == original
    approved['title'] = 'Reopened story path'
    load(page, approved)
    assert save(page) == approved


def exercise(browser, url):
    with browser.new_context(locale='en-US', service_workers='block', viewport=dict(width=1366, height=820),
                             reduced_motion='no-preference') as context:
        context.set_default_timeout(6500)
        mock = mock_openrouter(context, url)
        mock_images(context, mock)
        page = context.new_page()
        page.on('pageerror', lambda error: mock.errors.append(str(error)))
        page.goto(url)
        expect(page.locator('#deck-name')).to_be_enabled()
        image_replies(page, mock)
        load(page, fixture())
        original = save(page)
        page.click('#open-ai')
        select(page, 'mode', 'cloud')
        enable_history(page)
        page.fill('#ai-text', BRIEF)
        page.click('#ai-customize > summary')
        page.click('#ai-mix')
        expect(page.locator('#ai-looks input[value=auto]')).not_to_be_checked()
        expect(page.locator('#ai-create-narrative')).not_to_have_value('auto')
        page.click('#ai-creative-reset')
        expect(page.locator('#ai-looks input[value=auto]')).to_be_checked()
        select(page, 'direction', 'gallery')
        page.click('#ai-creative-details summary')
        for key, value in SETTINGS.items():
            page.select_option('#ai-create-' + key, value)
        assert not mock.requests
        connect(page)
        mock.answer = json.dumps(dict(slides=SLIDES, theme='Studio'))
        page.click('#ai-next')
        expect(page.locator('#ai-look')).to_have_value('gallery')
        expect(page.locator('#ai-theme')).to_have_value('Midnight')
        expect(page.locator('#ai-pace')).to_have_value('brisk')
        prompt, = mock.prompts
        assert all(term in prompt for term in ('gallery', 'Midnight', 'workshop', 'Students', 'bold', BRIEF))
        stored, = history(page)
        assert all(stored[k] == v for k, v in SETTINGS.items()) and stored['direction'] == 'gallery'
        assert 'variation' not in stored and 'autoImages' not in stored
        assert not mock.images
        page.click('#ai-picture-plan > summary')
        page.get_by_label('Generate image for slide 3', exact=True).uncheck()
        page.click('#ai-picture-generate')
        image = page.locator('#ai-preview .item-image img')
        expect(image).to_be_visible()
        src = image.get_attribute('src')
        assert len(mock.images) == 1
        page.click('#ai-picture-plan > summary')
        sent = mock.requests.copy()

        page.click('#ai-compare-looks')
        page.click('#ai-all-slides')
        cards = page.locator('#ai-alternative-list button')
        thumbs = page.locator('#ai-filmstrip button')
        expect(cards).to_have_count(4)
        expect(thumbs).to_have_count(5)
        for i in range(4):
            expect(cards.nth(i).locator('img')).to_have_attribute('src', src)
        before = geometry(page)
        # WebKit leaves mouse-clicked buttons unfocused. Check keyboard navigation explicitly.
        cards.nth(3).focus()
        cards.nth(3).press('Enter')
        expect(page.locator('#ai-look')).to_have_value('kinetic')
        expect(cards.nth(3)).to_be_focused()
        assert geometry(page) != before
        page.click('#ai-notes-panel summary')
        page.fill('#ai-notes', 'Invite two volunteers.')
        page.click('#ai-undo-look')
        assert geometry(page) == before
        expect(page.locator('#ai-notes')).to_have_value('Invite two volunteers.')
        expect(image).to_have_attribute('src', src)
        other = geometry(page, '#ai-filmstrip button:nth-child(2)')
        page.click('#ai-compare-mode input[value=slide] + span')
        page.locator('#ai-alternative-list button[aria-pressed=false]').first.click()
        assert geometry(page) != before
        assert geometry(page, '#ai-filmstrip button:nth-child(2)') == other
        expect(image).to_have_attribute('src', src)
        remixed = geometry(page)
        page.click('#ai-remix-deck')
        assert geometry(page) != remixed
        assert geometry(page, '#ai-filmstrip button:nth-child(2)') != other
        page.click('#ai-undo-look')
        page.click('#ai-undo-look')
        expect(page.locator('#ai-undo-look')).to_be_disabled()
        assert geometry(page) == before

        page.click('#ai-draft-caption')
        page.select_option('#ai-animation', 'glide')
        page.select_option('#ai-draft-direction', 'right')
        page.fill('#ai-draft-distance', '64')
        page.locator('#ai-draft-distance').blur()
        page.fill('#ai-draft-revealMs', '612')
        page.locator('#ai-draft-revealMs').blur()
        page.select_option('#ai-pace', 'slow')
        expect(page.locator('#ai-draft-revealMs')).to_have_value('612')
        expect(page.locator('#ai-draft-direction')).to_have_value('right')
        expect(page.locator('#ai-draft-distance')).to_have_value('64')
        expect(page.locator('#ai-draft-duration')).to_have_value(str(round(930 * 1.28)))
        thumbs.nth(1).click()
        expect(page.locator('#ai-slide-index')).to_have_text('Slide 2 of 5')
        page.select_option('#ai-animation', 'pulse')
        page.select_option('#ai-draft-order', 'reverse')
        page.set_viewport_size(dict(width=375, height=730))
        for selector in ('#orbit-ai', '#ai-scroll', '#ai-workbench'):
            assert page.locator(selector).evaluate('n=>n.scrollWidth<=n.clientWidth+1'), selector
        page.set_viewport_size(dict(width=1366, height=820))
        thumbs.first.click()
        expect(page.locator('#ai-draft-revealMs')).to_have_value('612')
        expect(image).to_have_attribute('src', src)
        assert mock.requests == sent
        page.select_option('#ai-destination', 'current')
        page.click('#ai-next')
        page.click('#chapters-apply')
        approved = save(page)
        added = approved['frames'][len(original['frames']):]
        assert [f['title'] for f in added[-5:]] == [s['title'] for s in SLIDES]
        assert sum(item.get('src') == src for f in added for item in f['items']) == 1
        assert 'Invite two volunteers.' in json.dumps(approved['story'])
        page.click('#undo')
        assert save(page) == original
        page.click('#open-ai')
        reuse(page, BRIEF)
        expect(page.locator('#ai-looks input[value=gallery]')).to_be_checked()
        for key, value in SETTINGS.items():
            expect(page.locator('#ai-create-' + key)).to_have_value(value)
        assert mock.requests == sent
        page.click('#ai-next')
        expect(page.locator('#ai-compare-looks')).to_be_visible()
        assert len(mock.prompts) == 2 and mock.prompts[1] != prompt
        assert len(mock.images) == 1 and len(history(page)) == 1
        sent = mock.requests.copy()
        story_path(page, original)
        assert mock.requests == sent
        assert not mock.errors, mock.errors
        print('PASS Creative controls, local looks, image retention, pace overrides, approval, undo and prompt reuse')
        print('PASS Optional story path, motion and style restrictions, preview, chapter stops, undo and reopen')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url', nargs='?', default='http://127.0.0.1:3000/')
    parser.add_argument('--engine', choices=['chromium', 'firefox', 'webkit'], default='chromium')
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = getattr(pw, args.engine).launch()
        exercise(browser, args.url)
        browser.close()
