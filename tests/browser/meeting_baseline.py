"""Record public, local-only meeting fixtures. See MEETING_QA.md for the two-build protocol."""
import argparse
import base64
import json
import platform
import re
import tempfile
from pathlib import Path
from urllib.parse import urlparse

from PIL import Image, ImageChops
from playwright.sync_api import expect, sync_playwright


NOTE = 'ORBIT_QA_NOTES_ONLY'
LAYER = 'ORBIT_QA_LAYER_ONLY'
SLIDES = ['Opening', 'Problem', 'Context', 'Priorities', 'Plan', 'Risks', 'Costs', 'Team', 'Timing', 'Decision']
SIZE = dict(width=1280, height=720)
# Check private fields inside each audience message, including fields never rendered.
# Retain counters only. No raw messages, invitation URLs or session IDs are recorded.
MONITOR = """
if (location.pathname.endsWith('/audience.html')) {
  window.qa = { leaked: false, stop: null, reveal: null };
  addEventListener('message', event => {
    if (event.source !== window.opener || event.origin !== location.origin) return;
    const msg = event.data;
    const data = JSON.stringify(msg);
    if (%s.some(marker => data.includes(marker)) ||
        /"(notes|layerName|privateNotes)"\\s*:/.test(data)) qa.leaked = true;
    if (Number.isInteger(msg.index)) {
      qa.stop = msg.index + 1;
      qa.reveal = msg.cursor;
    }
  });
}
""" % json.dumps([NOTE, LAYER])


def repeat_fixture():
    frames = []
    for i, title in enumerate(['Choices', 'Evidence', 'Questions']):
        frames.append(dict(id=f'f{i}', x=i * 1000, y=0, w=800, h=450, theme=['white', 'aqua', 'coral'][i],
                           title=title, items=[]))
    for j, text in enumerate(['One shared chart', 'Two different visits']):
        frames[0]['items'].append(dict(type='text', id=f'item{j}', x=60, y=245 + j * 60, w=605, h=54,
                                       fontSize=32, text=text, layerName=LAYER))

    def stop(n, frame, title, reveals=()):
        effects = [dict(id=f'cue{n}-{j}', itemId=f'item{j}', kind='appear') for j in reveals]
        return dict(id=f'visit{n}', title=title, type='stop', notes=NOTE, effects=effects,
                    target=dict(type='frame', frameId=f'f{frame}'))

    return dict(title='Review', version=8, frames=frames, story=[
        stop(1, 0, 'Choose', (0, 1)), stop(2, 1, 'Evidence'), stop(3, 2, 'Questions'),
        stop(4, 0, 'Revisit', (1, 0))])


def imported_fixture(page):
    # Generate a valid ten-slide Office document using the same pinned local
    # library on both builds. A source note is deliberately never projected.
    for vendor in ('jszip', 'pptxgen'):
        page.add_script_tag(url=f'./assets/{vendor}.min.js')
    data = page.evaluate("""async ([headings, note]) => {
        const deck = new PptxGenJS();
        deck.layout = 'LAYOUT_WIDE';
        for (const [i, title] of headings.entries()) {
            const slide = deck.addSlide();
            slide.addText(title, {x: 1, y: 1.4, w: 11, h: 1, fontSize: 44, bold: true, color: '222147'});
            slide.addText('Meeting agenda  /  ' + (i + 1),
              {x: 1, y: 5.2, w: 9, h: 0.6, fontSize: 22, color: '483499'});
            slide.addNotes(note + i);
        }
        return deck.write({outputType:'base64'});
    }""", [SLIDES, NOTE])
    page.click('#file-toggle')
    page.click('#new-deck')
    # This fixture also runs against the release preceding the mode picker.
    if page.locator('#new-project-dialog').count():
        page.click('#start-canvas')
    expect(page.locator('#story-list .story-row')).to_have_count(0)
    page.set_input_files('#ppt-file', dict(name='meeting.pptx', mimeType='application/vnd.openxmlformats-officedocument.presentationml.presentation',
                                            buffer=base64.b64decode(data)))
    page.fill('#ppt-range', '1-10')
    page.click('#ppt-add')
    expect(page.locator('#story-list .story-row')).to_have_count(10)


def prepare(page, url, case):
    page.goto(url)
    expect(page.locator('#deck-name')).to_be_enabled()
    expect(page.locator('#offline-state')).to_contain_text('Ready offline', timeout=20000)
    if page.locator('#welcome-dismiss').is_visible():
        page.click('#welcome-dismiss')
    if case == 'branch':
        page.click('#templates')
        page.get_by_role('button', name='Use The 15-minute city', exact=True).click()
        expect(page.locator('#deck-name')).to_have_value('The 15-minute city')
    elif case in ('repeat', 'disconnected'):
        page.click('#file-toggle')
        with page.expect_file_chooser() as picker:
            page.click('#import-deck')
        picker.value.set_files(dict(name='meeting.orbit.json', mimeType='application/json',
                                    buffer=json.dumps(repeat_fixture()).encode()))
        expect(page.locator('#deck-name')).to_have_value('Review')
    elif case == 'powerpoint':
        imported_fixture(page)
    else:
        expect(page.locator('#deck-name')).to_have_value('Beyond the Horizon')
    page.locator('#story-list .story-row').first.click()
    if not page.locator('#stop-notes').is_visible():
        page.click('#stop-tab')
    page.fill('#stop-notes', NOTE)
    page.press('#stop-notes', 'Tab')
    expect(page.locator('#save-status')).to_contain_text('Saved locally')
    if case == 'disconnected':
        page.wait_for_function('!!navigator.serviceWorker.controller')
        page.context.set_offline(True)
        page.reload()
        expect(page.locator('#deck-name')).to_have_value('Review')
        assert not page.evaluate('navigator.onLine')


def verify_return(folder, result):
    # Compare only the same frame in this browser run. Allow minor rounding
    # differences from compositing after a camera move.
    before, after = dict(sample=(1, 5), branch=(1, 4), repeat=(3, 6),
                         powerpoint=(10, 13), disconnected=(3, 6))[result['fixture']]
    files = [result['screenshots'][index - 1] for index in (before, after)]
    with Image.open(folder / files[0]) as a, Image.open(folder / files[1]) as b:
        delta = ImageChops.difference(a.convert('RGB'), b.convert('RGB'))
    maximum = max(high for low, high in delta.getextrema())
    assert maximum <= 3, (files, maximum, delta.getbbox())
    return dict(compared=files, max_channel_difference=maximum)


def record(browser, folder, url, case, legacy, resolution):
    size = dict(width=resolution, height=resolution * 9 // 16)
    context = browser.new_context(viewport=SIZE, reduced_motion='reduce')
    context.add_init_script(script=MONITOR)
    context.set_default_timeout(10000)
    failures = []
    context.on('weberror', lambda err: failures.append(str(err.error)[:100]))
    page = context.new_page()
    prepare(page, url, case)
    page.click('#present')
    page.click('#presenter-toggle')
    expect(page.locator('#private-notes')).to_have_text(NOTE)
    with page.expect_popup() as popup:
        page.click('#audience-open')
    output = popup.value
    # Exercise reconnect. A reload also ensures the popup has the QA monitor
    # on browsers where an initial about:blank popup misses init scripts.
    output.reload()
    output.set_viewport_size(size)
    page.click('#presenter-toggle')
    expect(output.locator('main.presentation')).to_be_visible()
    # A reconnected popup can be resized while Chromium is still painting
    # tiles at the old scale. Compare two settled views at the same size.
    output.wait_for_function('([w,h]) => innerWidth === w && innerHeight === h', arg=[size['width'], size['height']])
    output.evaluate('''async () => {
        await document.fonts.ready;
        for (let i=0; i<3; i++) await new Promise(resolve => requestAnimationFrame(resolve));
    }''')
    result = dict(fixture=case, build=page.locator('.build-version').text_content(), audience=size,
                  connection='cache after disconnection' if case == 'disconnected' else 'online localhost',
                  private_fields=['stop notes', 'layer names', 'presenter controls', 'next cue', 'finder'],
                  route=[], screenshots=[])

    def visit(n, label, cue=0, hidden=None):
        output.wait_for_function('([stop, cue]) => window.qa?.stop === stop && window.qa.reveal === cue',
                                 arg=[n, cue])
        assert output.evaluate('!qa.leaked'), case
        assert NOTE not in output.content() and LAYER not in output.content()
        expect(output.locator('#private-notes,#next-cue,#presenter-panel,#stop-finder,#return-story')).to_have_count(0)
        if n:
            expect(page.locator('#presentation-name')).to_have_text(label)
        else:
            expect(page.locator('#presentation-progress')).to_have_text('Overview')
        if hidden is not None:
            expect(output.locator('.is-current .effect-hidden')).to_have_count(hidden)
        result['route'].append(dict(stop=n, label=label, reveal=cue))
        image = f'{case}-{len(result["route"]):02d}.png'
        output.screenshot(path=folder / image, animations='disabled')
        result['screenshots'].append(image)

    def via_map(index, label):
        page.keyboard.press('o')
        visit(0, 'Overview')
        page.locator('#presentation-world .frame').nth(index - 1).click(position={'x': 20, 'y': 20})
        visit(index, label)

    def resume(n, title, cue, hidden):
        button = page.locator('#return-story')
        if legacy:
            expect(button).to_be_hidden()
            result['return'] = 'unavailable'
        else:
            expect(button).to_have_text(f'Return to stop {n}')
            button.click()
            visit(n, title, cue, hidden)
            result['return'] = 'restored'

    if case == 'sample':
        visit(1, 'Beyond the Horizon')
        current = output.locator('.frame.is-current')
        rect = current.bounding_box()
        result['opening_frame_area_pct'] = round(100 * rect['width'] * rect['height'] / size['width'] / size['height'], 1)
        result['visible_neighbors'] = output.locator('.frame:not(.is-current)').evaluate_all("""frames =>
          frames.filter(frame => {
            const box = frame.getBoundingClientRect();
            const style = getComputedStyle(frame);
            return box.left < innerWidth && box.right > 0 && box.top < innerHeight && box.bottom > 0 &&
              style.visibility === 'visible' && style.display !== 'none' && style.opacity !== '0';
          }).length""")
        if not legacy:
            assert not result['visible_neighbors'], result
        via_map(3, 'Follow the signal')
        page.keyboard.press('ArrowLeft')
        visit(2, 'The big picture')
        resume(1, 'Beyond the Horizon', 0, 0)
    elif case == 'branch':
        visit(1, 'Around the neighborhood')
        page.locator('#presentation-world').get_by_text('Park', exact=True).click()
        visit(3, 'Park', 0, 1)
        page.keyboard.press('ArrowRight')
        visit(3, 'Park', 1, 0)
        resume(1, 'Around the neighborhood', 0, 0)
    elif case == 'powerpoint':
        for i, title in enumerate(SLIDES, 1):
            if i > 1:
                page.keyboard.press('ArrowRight')
            visit(i, title)
            expect(output.locator('.is-current')).to_contain_text(title)
        via_map(3, SLIDES[2])
        resume(10, SLIDES[9], 0, 0)
    else:
        visit(1, 'Choose', 0, 2)
        page.keyboard.press('ArrowRight')
        visit(1, 'Choose', 1, 1)
        page.keyboard.press('ArrowRight')
        visit(1, 'Choose', 2, 0)
        via_map(3, 'Questions')
        resume(1, 'Choose', 2, 0)
        if not legacy:
            page.keyboard.press('ArrowRight')
            visit(2, 'Evidence')
            page.keyboard.press('ArrowRight')
            visit(3, 'Questions')
        page.keyboard.press('ArrowRight')
        visit(4, 'Revisit', 0, 2)
        page.keyboard.press('ArrowRight')
        visit(4, 'Revisit', 1, 1)
        expect(output.locator('.is-current [data-item-id=item0]')).to_have_class(re.compile('effect-hidden'))
        page.keyboard.press('ArrowRight')
        visit(4, 'Revisit', 2, 0)
        if case == 'disconnected':
            page.click('#exit-presentation')
            page.click('#open-export')
            page.select_option('#export-format', 'html')
            with page.expect_download() as save:
                page.click('#export-save')
            with tempfile.TemporaryDirectory() as work:
                html = Path(work, 'show.html')
                save.value.save_as(html)
                assert NOTE not in html.read_text() and LAYER not in html.read_text()
                reader = context.new_page()
                reader.goto(html.as_uri())
                expect(reader.locator('#presentation-progress')).to_have_text('1 / 4')
                reader.keyboard.press('ArrowRight')
                expect(reader.locator('.is-current .effect-hidden')).to_have_count(1)
                reader.screenshot(path=folder / 'offline-player.png', animations='disabled')
                reader.close()
                result['offline_html'] = 'offline-player.png'
    if not legacy:
        result['framing'] = verify_return(folder, result)
    assert not failures, failures
    context.close()
    print(case, result['return'], len(result['screenshots']), 'public views')
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url')
    parser.add_argument('output', type=Path)
    parser.add_argument('--legacy', action='store_true', help='Require pre-Return behavior on the untouched build')
    parser.add_argument('--engine', choices=['chromium', 'firefox', 'webkit'], default='chromium')
    parser.add_argument('--build-id', help='Source revision or working build identifier')
    parser.add_argument('--width', type=int, choices=[1280, 1920], default=1280)
    args = parser.parse_args()
    assert urlparse(args.url).hostname in ('localhost', '127.0.0.1', '::1')
    args.output.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw:
        browser = getattr(pw, args.engine).launch()
        report = dict(browser=args.engine, browser_version=browser.version, reduced_motion=True,
                      device=platform.system() + ' ' + platform.release() + ' ' + platform.machine(),
                      control=SIZE, legacy=args.legacy, revision=args.build_id, fixtures=[])
        for case in ('sample', 'branch', 'repeat', 'powerpoint', 'disconnected'):
            report['fixtures'].append(record(browser, args.output, args.url, case, args.legacy, args.width))
        browser.close()
    (args.output / 'results.json').write_text(json.dumps(report, indent=2) + '\n')


if __name__ == '__main__':
    main()
