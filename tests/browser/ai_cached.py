"""Install Orbit from localhost, then create and present the German sample offline."""
import argparse
from pathlib import Path
import tempfile

from playwright.sync_api import expect, sync_playwright

from ai_cloud import mock_openrouter
from ai_editor_cloud import select
from ai_history import enable_history, history
from ai_looks import sample
from chapters import save


def create(page):
    page.click('#open-ai')
    enable_history(page)
    select(page, 'task', 'draft')
    outline = sample(page)
    assert outline.startswith('# Stadtlichter\nDie letzte Tram\n')
    expect(page.locator('#ai-result-title')).to_contain_text('5 Folien')
    page.select_option('#ai-delivery', 'zoom')
    page.click('#ai-tour-panel > summary')
    page.click('#ai-arrangements input[value=radial] + span')
    page.select_option('#ai-destination', 'new')
    page.select_option('#ai-motion', 'Cinematic')
    page.check('#ai-wide-chapters')
    page.click('#ai-next')
    expect(page.locator('#chapters-summary')).to_contain_text('2 zusätzliche Stationen')
    page.click('#chapters-back')
    page.uncheck('#ai-wide-chapters')
    page.select_option('#ai-motion', 'None')
    page.click('#ai-next')
    expect(page.locator('#chapters input[value=radial]')).to_be_checked()
    page.click('#chapters-apply')
    expect(page.locator('#world .frame')).to_have_count(6)
    deck = save(page)
    hub, *slides = deck['frames']
    overview, first, second = deck['story']
    assert [first['title'], second['title']] == ['Stadtlichter', 'Die Nachtschicht']
    assert [slide['title'] for slide in slides] == [
        'Die letzte Tram', 'Am Fenster', 'Endstation', 'Passt genau', 'Einsteigen, bitte!']
    assert overview['target']['frameId'] == hub['id']
    assert [stop['target']['frameId'] for stop in first['children'] + second['children']] == [
        slide['id'] for slide in slides]
    # The two chapters extend in opposite directions from the linked overview.
    assert slides[0]['x'] > hub['x'] > slides[-1]['x']
    assert slides[0]['y'] < hub['y'] < slides[-1]['y']
    assert not history(page)


def play(page):
    progress = page.locator('#presentation-progress')
    current = page.locator('.presentation .frame.is-current')
    expect(progress).to_have_text('1 / 6')
    current.locator('.item-text', has_text='Die Nachtschicht').click()
    expect(progress).to_have_text('4 / 6')
    expect(current.locator('.frame-title')).to_have_text('Endstation')


def exercise(browser, url, path):
    with browser.new_context(locale='de-DE', reduced_motion='reduce',
                             viewport=dict(width=1366, height=820)) as context:
        mock = mock_openrouter(context, url)
        page = context.new_page()
        page.goto(url)
        ready = page.locator('#offline-state')
        expect(ready).to_contain_text('Offline bereit', timeout=30000)
        page.wait_for_function("navigator.serviceWorker.controller?.state === 'activated'")
        context.set_offline(True)
        response = page.reload()
        assert response.ok and response.from_service_worker
        expect(ready).to_contain_text('Offline bereit', timeout=20000)
        create(page)
        page.click('#present')
        play(page)
        page.click('#exit-presentation')
        page.click('#file-toggle')
        with page.expect_download() as downloaded:
            page.click('#export-html')
        downloaded.value.save_as(path)
        assert not mock.requests and not mock.auth and not mock.exchanges
        assert not mock.errors, mock.errors

    # No editor cache, service worker or local library is available to this viewer.
    with browser.new_context(offline=True, service_workers='block', reduced_motion='reduce') as context:
        page = context.new_page()
        errors = []
        page.on('pageerror', lambda error: errors.append(error))
        page.goto(path.as_uri())
        play(page)
        assert not errors, errors
    print('PASS Cached German outline, radial deck, chapter navigation and standalone offline HTML')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url', nargs='?', default='http://127.0.0.1:3000/')
    args = parser.parse_args()
    with sync_playwright() as pw, tempfile.TemporaryDirectory() as folder:
        browser = pw.chromium.launch()
        exercise(browser, args.url, Path(folder) / 'stadtlichter.html')
        browser.close()
