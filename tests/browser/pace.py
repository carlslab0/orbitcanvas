"""Run private presenter pace checks against Orbit or its standalone HTML."""
import csv
from pathlib import Path
import sys
from tempfile import TemporaryDirectory

from playwright.sync_api import expect, sync_playwright


URL = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:3000/'
NOTE = 'private-pace-note-01d2'


def seconds(text):
    minutes, second = map(int, text.split(':'))
    return minutes * 60 + second


def near(value, expected):
    assert abs(value - expected) < 2, (value, expected)


def open_presenter(page):
    page.click('#present')
    page.click('#presenter-toggle')
    expect(page.locator('#pace-panel')).to_be_visible()


def rehearsal(page, folder):
    page.click('#stop-tab')
    page.fill('#stop-notes', NOTE)
    page.press('#stop-notes', 'Tab')
    page.clock.install()
    open_presenter(page)
    budget = page.locator('#pace-minutes')
    expect(budget).to_have_value('15')
    budget.fill('1')
    budget.press('ArrowUp')
    expect(budget).to_have_value('2')
    budget.fill('1')
    budget.press('PageDown')
    expect(page.locator('#presentation-progress')).to_have_text('1 / 4')
    elapsed = page.locator('#elapsed')
    remaining = page.locator('#pace-remaining')

    # Fast forwarding simulates timer callbacks throttled in a background tab.
    page.clock.fast_forward(12000)
    near(seconds(elapsed.inner_text()), 12)
    near(seconds(remaining.inner_text()), 48)
    page.click('#next-frame')
    page.clock.fast_forward(7000)
    page.click('#pace-pause')
    expect(page.locator('#pace-pause')).to_have_text('Resume')
    paused = elapsed.inner_text()
    page.clock.fast_forward(45000)
    expect(elapsed).to_have_text(paused)
    page.click('#next-frame')
    page.click('#previous-frame')
    page.set_viewport_size({'width': 1330, 'height': 820})
    expect(elapsed).to_have_text(paused)
    page.click('#pace-pause')
    page.clock.fast_forward(46000)
    near(seconds(elapsed.inner_text()), 65)
    near(seconds(remaining.inner_text()), 5)
    expect(page.locator('#pace-remaining-label')).to_have_text('Over time')
    page.click('#presentation-overview')
    page.clock.fast_forward(3000)
    page.click('#pace-pause')
    page.locator('#pace-report summary').press('Space')
    expect(page.locator('#presentation-progress')).to_have_text('Overview')
    rows = page.locator('#pace-stop-list')
    expect(rows.locator('[data-pace-stop="0"] small')).to_have_text('1 visit')
    expect(rows.locator('[data-pace-stop="1"] small')).to_have_text('2 visits')
    expect(rows.locator('[data-pace-stop="2"] time')).to_have_text('00:00')
    expect(rows.locator('[data-pace-stop="3"] small')).to_have_text('Unvisited')
    expect(rows.locator('[data-pace-stop="-1"] strong')).to_have_text('Overview')
    near(seconds(rows.locator('[data-pace-stop="-1"] time').inner_text()), 3)
    near(seconds(rows.locator('[data-pace-stop="1"] time').inner_text()), 53)

    with page.expect_download() as downloaded:
        page.click('#pace-export')
    target = folder / downloaded.value.suggested_filename
    downloaded.value.save_as(target)
    assert target.name == 'orbit-rehearsal.csv'
    text = target.read_text(encoding='utf-8-sig')
    assert NOTE not in text
    records = {row['Stop']: row for row in csv.DictReader(text.splitlines())}
    assert sorted(records) == ['1', '2', '3', '4', 'Overview', 'Total']
    assert records['2']['Visits'] == '2'
    assert records['Total']['Planned minutes'] == '1'
    near(float(records['Total']['Seconds']), 68)

    with page.expect_popup() as popup:
        page.click('#audience-open')
    audience = popup.value
    expect(audience.locator('.presentation .viewport')).to_be_visible()
    expect(audience.locator('#pace-panel')).to_have_count(0)
    assert NOTE not in audience.content()

    page.click('#exit-presentation')
    open_presenter(page)
    expect(budget).to_have_value('1')
    near(seconds(elapsed.inner_text()), 0)
    if not page.locator('#pace-report').evaluate('element => element.open'):
        page.locator('#pace-report summary').click()
    page.click('#pace-last')
    expect(rows.locator('[data-pace-stop="1"] small')).to_have_text('2 visits')
    near(seconds(rows.locator('[data-pace-stop="1"] time').inner_text()), 53)
    page.click('#pace-current')
    expect(rows.locator('[data-pace-stop="1"] small')).to_have_text('Unvisited')
    page.clock.fast_forward(6000)
    page.click('#pace-restart')
    near(seconds(elapsed.inner_text()), 0)
    expect(rows.locator('[data-pace-stop="0"] small')).to_have_text('1 visit')
    expect(page.locator('#pace-pause')).to_have_text('Pause')
    page.click('#exit-presentation')
    print('PASS Rehearsal timing, revisits, pause, restart, overrun, mobile input shortcuts and same-deck history')
    print('PASS CSV report and audience privacy')


def mobile(page):
    page.tap('#present')
    page.tap('#presenter-toggle')
    pace = page.locator('#pace-panel')
    rect = pace.bounding_box()
    assert rect and rect['x'] >= 0 and rect['x'] + rect['width'] <= 321
    page.tap('#pace-pause')
    expect(page.locator('#pace-pause')).to_have_text('Resume')
    page.tap('#pace-restart')
    expect(page.locator('#pace-pause')).to_have_text('Pause')
    page.locator('#pace-report summary').tap()
    expect(page.locator('#pace-stop-list [data-pace-stop="0"]')).to_be_visible()
    expect(page.locator('#pace-export')).to_be_visible()
    print('PASS Rehearsal controls and report fit a 320px touch viewport')


with sync_playwright() as pw, TemporaryDirectory() as temp:
    browser = pw.chromium.launch()
    errors = []

    def open_editor(viewport, touch=False):
        context = browser.new_context(viewport=viewport, has_touch=touch, is_mobile=touch,
                                      offline=URL.startswith('file:'), reduced_motion='reduce')
        page = context.new_page()
        page.set_default_timeout(6500)
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(URL)
        return page

    desktop = open_editor({'width': 1440, 'height': 900})
    rehearsal(desktop, Path(temp))
    desktop.context.close()
    mobile(open_editor({'width': 320, 'height': 725}, touch=True))
    browser.close()
    assert not errors, errors
