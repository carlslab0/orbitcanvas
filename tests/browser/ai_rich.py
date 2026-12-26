"""Exercise the AI storyboard, slide designer and chapter planner using a manual reply."""
import argparse
import json
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

from chapters import save
from publish import SECRET, fixture


TABLE = 'Month,Visitors\nMarch,18\nApril,27\nMay,24'
RESULT = {
    'theme': 'Studio', 'arrangement': 'timeline',
    'slides': [
        dict(chapter='Planting a garden', layout='hero', visual='orbit', title='The school garden',
             detail='Start with a sunny corner.', notes='Ask who has grown herbs before.'),
        dict(layout='comparison', title='Choose your plants', detail='Set up a planting station.',
             points=['Basil', 'Parsley'], transition='smooth'),
        dict(chapter='Visiting the garden', layout='bar', title='Spring visitors',
             detail='April was the busiest month.', data=[dict(label='Untrusted row', value=999)]),
        dict(layout='editorial', title='Ask the visitors', detail='Ask which crop they want next.'),
        dict(layout='closing', title='Choose a date', detail='Invite the class to come back next month.'),
    ],
}
NOTE = 'Have a student demonstrate each step.'
POINTS = ['Fill the pot', 'Plant the seeds', 'Water gently']
DESKTOP = dict(width=1440, height=920)


def check_mobile(page):
    page.set_viewport_size(dict(width=375, height=740))
    page.wait_for_function("""() => {
        const area = document.querySelector('#ai-preview');
        const slide = area.firstElementChild.getBoundingClientRect();
        return area.clientWidth > 200 && area.clientWidth < 375 &&
               Math.abs(area.clientWidth - slide.width) < 2 && Math.abs(area.clientHeight - slide.height) < 2;
    }""")
    for selector in ('#orbit-ai', '#ai-scroll', '#ai-workbench'):
        assert page.locator(selector).evaluate('n => n.scrollWidth <= n.clientWidth + 1'), selector
    page.click('#ai-prev')
    expect(page.locator('#ai-preview .frame-title')).to_have_text('Choose your plants')
    page.click('#ai-forward')
    expect(page.locator('#ai-preview .frame-title')).to_have_text('Spring visitors')
    page.set_viewport_size(DESKTOP)


def verify(approved, original):
    assert approved['frames'][:3] == original['frames']
    assert approved['story'][:3] == original['story']
    hub, hero, process, chart, editorial, closing = approved['frames'][3:]
    assert hub['title'] == 'Chapters'
    assert hero['backdrop']['color'] == hub['backdrop']['color'] == '#062e28'
    assert any(item.get('variant') == 'drop' for item in hero['items'])
    assert [f['eyebrow'] for f in (hero, process, chart, editorial, closing)] == [
        'Growing together'] * 2 + ['Visiting the garden'] * 3
    assert closing['title'] == 'Pick a date'
    assert [item['text'] for item in process['items'] if item['text'] in POINTS] == POINTS
    card, = [item for item in chart['items'] if 'chartData' in item]
    assert card['text'] == 'Line chart' and card['groupId'].startswith('chart-')
    assert card['chartData']['head'] == ['Month', 'Visitors']
    assert card['chartData']['cells'] == [['March', '18'], ['April', '27'], ['May', '24']]
    assert 'Untrusted row' not in json.dumps(approved)
    overview, first, second = approved['story'][3:]
    assert overview['target']['frameId'] == hub['id']
    assert [first['title'], second['title']] == ['Growing together', 'Visiting the garden']
    assert {item['jumpId'] for item in hub['items'] if 'jumpId' in item} == {
        first['children'][0]['id'], second['children'][0]['id']}
    assert first['children'][0]['notes'] == RESULT['slides'][0]['notes']
    step = first['children'][1]
    assert step['notes'] == NOTE and step['transition']['travel'] == 'wide'
    effects = {e['itemId']: e for e in step['effects']}
    parts = {item['text']: effects[item['id']] for item in process['items'] if item['id'] in effects}
    delays = [parts[name]['delay'] for name in POINTS]
    assert 0 == delays[0] < delays[1] < delays[2]
    labels = [item for item in process['items'] if item['type'] == 'text' and item['text'].isdigit()]
    assert [item['text'] for item in labels] == ['01', '02', '03']
    assert [effects.get(item['id'], {}).get('delay') for item in labels] == delays, list(parts)
    assert all(parts[name]['motion'] == 'rise' for name in POINTS)
    arrows = [effects[item['id']] for item in process['items'] if item['type'] == 'arrow']
    assert [arrow['delay'] for arrow in arrows] == delays[1:]
    assert all(arrow['motion'] == 'wipe' for arrow in arrows)
    assert all(item['id'] not in effects for item in process['items'][-4:])


def exercise(browser, url):
    context = browser.new_context(locale='en-US', service_workers='block', viewport=DESKTOP, reduced_motion='reduce')
    context.set_default_timeout(6500)
    errors = []
    context.on('weberror', lambda event: errors.append(str(event.error)))

    def local_only(route):
        target = urlsplit(route.request.url)
        if target.scheme in ('http', 'https') and (target.netloc != urlsplit(url).netloc or
                                                    target.path.startswith('/api/')):
            errors.append('Unexpected network request to ' + target.netloc)
            return route.abort()
        route.continue_()

    context.route('**/*', local_only)
    page = context.new_page()
    page.goto(url)
    # File uploads bypass the inert page while the library is loading. Wait
    # for startup to finish so its four-frame sample cannot replace our deck.
    expect(page.locator('#deck-name')).to_be_enabled()
    page.set_input_files('#import-file', dict(name='private.orbit.json', mimeType='application/json',
                                              buffer=json.dumps(fixture()).encode()))
    expect(page.locator('#toast')).to_have_text('Presentation imported')
    expect(page.locator('#deck-name')).to_have_value('Export options')
    original = save(page)
    page.click('#open-ai')
    expect(page.locator('#ai-provider-name')).to_have_text('OpenRouter')
    if page.locator('#ai-providers:not([open])').count():
        page.click('#ai-providers > summary')
    page.check('#ai-manual')
    page.fill('#ai-text', 'Plan a spring garden visit for a class.')
    page.select_option('#ai-count', '5')
    page.click('#ai-data summary')
    page.fill('#ai-table', TABLE)
    page.click('#ai-next')
    prompt = page.input_value('#ai-clipboard')
    assert 'March' in prompt and 'April' in prompt and SECRET not in prompt
    page.fill('#ai-paste', json.dumps(RESULT))
    page.click('#ai-next')
    preview = page.locator('#ai-preview')
    expect(preview.locator('.frame-title')).to_have_text('The school garden')
    expect(page.locator('#ai-result-title')).to_contain_text('5 slides')
    expect(page.locator('#ai-theme')).to_have_value('Studio')
    expect(page.locator('#ai-motion')).to_have_value('None')
    page.select_option('#ai-theme', 'Botanical')
    page.select_option('#ai-motion', 'Cinematic')
    page.select_option('#ai-art', 'leaf')
    expect(preview.locator('[data-variant=drop]')).to_have_count(2)
    page.click('#ai-forward')
    expect(page.locator('#ai-layout')).to_have_value('comparison')
    page.select_option('#ai-layout', 'process')
    # Auto now choreographs different entrances for the same process.
    # The export assertions below specifically verify Cascade's rise/wipe pairs.
    page.select_option('#ai-animation', 'cascade')
    page.fill('#ai-points', 'x' * 201)
    expect(page.locator('#ai-error')).to_contain_text('Shorten')
    expect(page.locator('#ai-points')).to_be_editable()
    page.fill('#ai-points', '\n'.join(POINTS))
    expect(page.locator('#ai-error')).to_be_empty()
    expect(preview.locator('.item-arrow')).to_have_count(2)
    page.click('#ai-notes-panel summary')
    page.fill('#ai-notes', NOTE)
    page.select_option('#ai-move', 'wide')
    page.click('#ai-forward')
    expect(page.locator('#ai-layout')).to_have_value('bar')
    page.select_option('#ai-layout', 'metric')
    expect(page.locator('#ai-metric option:checked')).to_contain_text('April')
    expect(preview.get_by_text('27', exact=True)).to_be_visible()
    page.select_option('#ai-metric', '2')
    expect(preview.get_by_text('24', exact=True)).to_be_visible()
    page.select_option('#ai-layout', 'line')
    expect(page.locator('#ai-metric')).to_be_hidden()
    expect(preview.locator('[data-item-id^="plot-segment"]')).to_have_count(2)
    check_mobile(page)
    page.locator('#ai-result').evaluate("""field => {
        const start = field.value.indexOf('The school garden');
        field.focus();
        field.setSelectionRange(start,start);
        field.click();
    }""")
    expect(page.locator('#ai-slide-index')).to_have_text('Slide 1 of 5')
    page.click('#ai-forward')
    page.click('#ai-forward')
    print('PASS JSON handoff, data, theme, illustration, editable process, camera, chart and phone preview')

    page.fill('#ai-result', page.input_value('#ai-result').replace('Choose a date', 'Pick a date'))
    page.select_option('#ai-destination', 'current')
    page.click('#ai-next')
    expect(page.locator('#chapters-summary')).to_contain_text('2 chapters · 5 slides')
    expect(page.locator('#chapters input[value=timeline]')).to_be_checked()
    expect(page.locator('#world .frame')).to_have_count(3)
    expect(page.locator('#chapters-back')).to_have_text('Back to design')
    page.click('#chapters-back')
    expect(page.locator('#ai-review')).to_be_visible()
    expect(page.locator('#ai-layout')).to_have_value('line')
    expect(page.locator('#ai-theme')).to_have_value('Botanical')
    page.click('#ai-prev')
    expect(page.locator('#ai-points')).to_have_value('\n'.join(POINTS))
    expect(page.locator('#ai-notes')).to_have_value(NOTE)
    expect(page.locator('#ai-move')).to_have_value('wide')
    page.click('#ai-next')
    page.get_by_label('Chapter 1 name').fill('Growing together')
    expect(page.locator('#world .frame')).to_have_count(3)
    # WebKit can take longer to finish this click while the editor draws
    # the linked overview and all five new slides in a busy test run.
    page.click('#chapters-apply', timeout=15000)
    expect(page.locator('#orbit-ai')).to_have_count(0)
    expect(page.locator('#world .frame')).to_have_count(9)
    approved = save(page)
    verify(approved, original)
    page.click('#undo')
    assert save(page) == original
    context.close()
    assert not errors, errors[:2]
    print('PASS Back to design, chapter renaming, native chart and reveals, linked overview, save and exact undo')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url', nargs='?', default='http://127.0.0.1:3000/')
    parser.add_argument('--engine', choices=['chromium', 'firefox', 'webkit'], default='chromium')
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = getattr(pw, args.engine).launch()
        exercise(browser, args.url)
        browser.close()
