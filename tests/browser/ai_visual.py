"""Editable visual generation, review and one-step undo with all provider traffic intercepted."""
import argparse
from copy import deepcopy
import json

from playwright.sync_api import expect, sync_playwright

from ai_cloud import KEY, mock_openrouter
from ai_editor import load
from ai_editor_cloud import connect, select
from ai_history import enable_history
from chapters import save
from publish import SECRET, fixture


DESKTOP = dict(width=1440, height=920)
PRIVATE = (KEY, SECRET, 'Export options', 'Discover', 'Reveal 0', 'frame-0', 'box-0', 'stop-0')
FLOW = dict(type='process', title='Seed to harvest', labels=[
    'Prepare soil', 'Sow seeds', 'Water gently', 'Thin seedlings', 'Check roots', 'Harvest'])
MAP = dict(type='diagram', title='土壌の健康', labels=['水分と空気', '栄養分', '微生物', '根と茎'])
SOURCE = 'Region,Expected,Measured\nAster Bay,173,196\nThyme Cove,281,-30.75\nMint Hill,302,194'
CELLS = ('Aster Bay', 'Thyme Cove', 'Mint Hill', 'Measured', 'Expected', '173', '281', '-30.75')


def compose(page, kind, brief):
    page.click('#open-ai')
    select(page, 'mode', 'cloud')
    select(page, 'task', 'visual')
    page.select_option('#ai-visual-kind', kind)
    page.fill('#ai-text', brief)


def generate(page, mock, answer):
    before = len(mock.prompts)
    frames = page.locator('#world .frame').count()
    mock.answer = json.dumps(answer, ensure_ascii=False)
    page.click('#ai-next')
    expect(page.locator('#ai-visual-review')).to_be_visible()
    expect(page.locator('#ai-visual-type')).to_have_value(answer['type'])
    expect(page.locator('#ai-visual-title')).to_have_value(answer['title'])
    expect(page.locator('#ai-next')).to_have_text('Insert visual')
    assert len(mock.prompts) == before + 1 and not mock.errors, mock.errors
    assert not any(word in mock.prompts[-1] for word in PRIVATE)
    expect(page.locator('#world .frame')).to_have_count(frames)


def preview(page):
    panel = page.locator('#ai-visual-preview')
    expect(panel.locator('.frame')).to_be_visible()
    expect(panel.locator('a, img, iframe, script')).to_have_count(0)
    page.wait_for_function("""() => {
        const panel = document.querySelector('#ai-visual-preview');
        return Math.abs(panel.clientWidth-panel.firstElementChild.getBoundingClientRect().width) <= 1;
    }""")
    overflow = panel.locator('.item-text').evaluate_all("""rows => rows.filter(el =>
        el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1
    ).map(el => [el.textContent, el.scrollWidth, el.clientWidth, el.scrollHeight, el.clientHeight, el.style.fontSize])""")
    assert not overflow, overflow
    return panel.locator('.frame-item').evaluate_all('rows => rows.map(el => el.dataset.itemId)')


def verify_items(items, ids, title):
    assert ids == [item['id'] for item in items]
    assert len({item['groupId'] for item in items}) == 1
    assert any(item['type'] == 'text' and item['text'] == title for item in items)
    assert all(not {'src', 'href', 'jumpId', 'locked'}.intersection(item) for item in items)


def undo(page, original):
    page.click('#undo')
    assert save(page) == original


def flowchart(page, mock, original):
    brief = 'Explain planting, watering and harvesting.'
    compose(page, 'auto', brief)
    enable_history(page)
    connect(page)
    assert not mock.prompts
    generate(page, mock, FLOW)
    assert brief in mock.prompts[-1]
    expect(page.locator('#ai-visual-preview .item-arrow')).to_have_count(5)
    preview(page)
    page.select_option('#ai-visual-type', 'diagram')
    expect(page.locator('#ai-visual-preview .item-arrow')).to_have_count(0)
    page.fill('#ai-visual-title', '樹木の生長を観察する' * 4)
    page.fill('#ai-visual-labels', '\n'.join('林' * 39 + c for c in 'abcdef'))
    for kind in ['diagram', 'process']:
        page.select_option('#ai-visual-type', kind)
        preview(page)
    page.fill('#ai-visual-title', 'Growing herbs')
    page.fill('#ai-visual-labels', 'Repeat\nRepeat')
    expect(page.locator('#ai-next')).to_be_disabled()
    expect(page.locator('#ai-visual-problem')).to_be_visible()
    page.fill('#ai-visual-labels', 'Prepare soil\nPlant seeds\nWater\nGather leaves')
    select(page, 'visual-color', 'teal')
    expect(page.locator('#ai-next')).to_be_enabled()
    page.set_viewport_size(dict(width=320, height=680))
    for selector in ('#orbit-ai', '#ai-scroll', '#ai-visual-review', '#ai-visual-edit'):
        assert page.locator(selector).evaluate('n=>n.scrollWidth<=n.clientWidth + 1'), selector
    preview(page)
    page.set_viewport_size(DESKTOP)
    ids = preview(page)
    assert len(mock.prompts) == 1
    page.click('#ai-next')
    expect(page.locator('#orbit-ai')).to_have_count(0)
    approved = save(page)
    added = approved['frames'][-1]
    assert approved['frames'][:-1] == original['frames'] and approved['story'][:-1] == original['story']
    assert approved['story'][-1]['target']['frameId'] == added['id']
    verify_items(added['items'], ids, 'Growing herbs')
    arrows = [item for item in added['items'] if item['type'] == 'arrow']
    assert len(arrows) == 3 and all(item['color'] == '#087462' for item in arrows)
    assert 'Gather leaves' in [item['text'] for item in added['items']]
    undo(page, original)
    print('PASS New frame, editable multilingual preview, phone layout, invalid edits, accent and exact Undo')


def concept(page, mock, original):
    page.click('#fit')
    page.locator('#world .frame').first.click(position=dict(x=16, y=16))
    compose(page, 'diagram', 'Show how soil supports plant roots.')
    page.select_option('#ai-language', 'ja')
    generate(page, mock, MAP)
    assert 'Japanese' in mock.prompts[-1]
    page.select_option('#ai-visual-destination', 'current')
    ids = preview(page)
    page.click('#ai-next')
    expect(page.locator('#orbit-ai')).to_have_count(0)
    approved = save(page)
    frame = approved['frames'][0]
    items = frame['items'][len(original['frames'][0]['items']):]
    verify_items(items, ids, MAP['title'])
    assert all(0 <= item['x'] <= frame['w']-item['w'] and 0 <= item['y'] <= frame['h']-item['h'] for item in items)
    assert sum(item['type'] == 'line' for item in items) == len(MAP['labels'])
    expected = deepcopy(original)
    expected['frames'][0]['items'].extend(items)
    assert approved == expected
    undo(page, original)
    print('PASS Current frame insertion scales the native map and preserves original items, notes and story')


def chart(page, mock, original):
    compose(page, 'chart', 'Compare regional results against the forecast.')
    before = len(mock.prompts)
    page.fill('#ai-visual-data', 'East,3\nWest,=6+1')
    page.click('#ai-next')
    expect(page.locator('#ai-error')).to_be_visible()
    assert len(mock.prompts) == before
    page.fill('#ai-visual-data', SOURCE)
    for bad in [dict(type='bar', title='Sales rise 80%'), dict(type='bar', title='New', rows=[1, 2]),
                dict(type='bar', title='<img src=x onerror=alert(1)>')]:
        mock.answer = json.dumps(bad)
        page.click('#ai-next')
        expect(page.locator('#ai-error')).to_be_visible()
        expect(page.locator('#ai-review')).to_be_hidden()
    generate(page, mock, dict(type='bar', title='Regional comparison'))
    expect(page.locator('#ai-visual-values')).to_have_value(SOURCE)
    for kind in ['bar', 'table', 'line']:
        page.select_option('#ai-visual-type', kind)
        preview(page)
    page.fill('#ai-visual-values', SOURCE.replace('281', '289'))
    ids = preview(page)
    stored = page.evaluate("localStorage.getItem('orbit.ai.history') || ''")
    assert len(mock.prompts) == before + 4
    assert not any(word in stored + ''.join(mock.prompts) for word in (*PRIVATE, *CELLS))
    page.click('#ai-next')
    expect(page.locator('#edit-chart')).to_be_visible()
    approved = save(page)
    items = approved['frames'][-1]['items']
    verify_items(items, ids, 'Regional comparison')
    assert items[0]['chartData']['cells'] == [['Aster Bay', '173', '196'], ['Thyme Cove', '289', '-30.75'],
                                              ['Mint Hill', '302', '194']]
    assert items[0]['text'] == 'Line chart' and items[0]['groupId'].startswith('chart-')
    undo(page, original)
    approved['title'] = 'Native chart reopened'
    load(page, approved)
    assert save(page) == approved
    page.click('#world [data-item-id^="plot-title-"]')
    page.click('#edit-chart')
    expect(page.locator('[aria-label="Series 2 name"]')).to_have_value('Measured')
    expect(page.locator('[aria-label="Series 2, row 2"]')).to_have_value('-30.75')
    page.fill('[aria-label="Series 2, row 2"]', '-12.5')
    page.click('#chart-submit')
    revised = save(page)['frames'][-1]['items']
    assert revised[0]['chartData']['cells'][1] == ['Thyme Cove', '289', '-12.5']
    undo(page, approved)
    page.click('#open-ai')
    select(page, 'task', 'visual')
    page.select_option('#ai-visual-kind', 'chart')
    page.fill('#ai-visual-data', 'Private,7788')
    page.select_option('#ai-visual-kind', 'process')
    page.click('#ai-history')
    row = page.locator('#ai-history-list li').filter(has_text='Compare regional results against the forecast.')
    row.locator('[data-history-action=restore]').click()
    expect(page.locator('#ai-visual-kind')).to_have_value('chart')
    expect(page.locator('#ai-visual-data')).to_have_value('')
    assert len(mock.prompts) == before + 4
    page.click('#ai-close')
    print('PASS Source stays local, unsafe and invented values blocked, native chart reopens and edits after export')


def canvas(page, mock):
    load(page, dict(title='Canvas test', version=8, frames=[], story=[]))
    original = save(page)
    compose(page, 'process', 'Show how to grow herbs.')
    generate(page, mock, FLOW)
    page.select_option('#ai-visual-destination', 'current')
    ids = preview(page)
    page.click('#ai-next')
    expect(page.locator('#world .free-layer .item-arrow')).to_have_count(5)
    approved = save(page)
    frame, = approved['frames']
    assert frame['free'] and approved['story'][0]['target']['type'] == 'canvas'
    verify_items(frame['items'], ids, FLOW['title'])
    undo(page, original)
    print('PASS Empty canvas receives one editable group and a canvas stop, both removed by Undo')


def exercise(browser, url):
    with browser.new_context(service_workers='block', viewport=DESKTOP, reduced_motion='reduce') as context:
        context.set_default_timeout(7000)
        mock = mock_openrouter(context, url)
        page = context.new_page()
        page.goto(url)
        load(page, fixture())
        original = save(page)
        flowchart(page, mock, original)
        concept(page, mock, original)
        chart(page, mock, original)
        canvas(page, mock)
        assert len(mock.auth) == 1 and not mock.errors, mock.errors


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url', nargs='?', default='http://127.0.0.1:3000/')
    parser.add_argument('--engine', choices=['chromium', 'firefox', 'webkit'], default='chromium')
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = getattr(pw, args.engine).launch()
        exercise(browser, args.url)
        browser.close()
