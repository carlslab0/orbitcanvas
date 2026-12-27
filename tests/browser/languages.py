"""Run with python3 tests/browser/languages.py URL Orbit.html [chromium|webkit]."""
from pathlib import Path
import re
import sys
import tempfile

from playwright.sync_api import expect, sync_playwright

from ai_editor_cloud import select


def export_status(page, count, german):
    page.click('#open-export')
    scope = page.locator('#export-inclusion')
    message = page.locator('#export-message')
    save = page.locator('#export-save')
    for kind, de, en in [
        ('pdf', ('Seite', 'Seiten'), ('page', 'pages')),
        ('pptx', ('Folie', 'Folien'), ('slide', 'slides')),
        ('pptx-editable', ('Folie', 'Folien'), ('slide', 'slides')),
        ('reading', ('Abschnitt', 'Abschnitte'), ('section', 'sections')),
        ('sanitized', ('Ansicht · Offline', 'Ansichten · Offline'), ('view · Offline', 'views · Offline')),
    ]:
        singular, plural = de if german else en
        page.select_option('#export-format', kind)
        scope.select_option('all')
        expect(message).to_have_text(f'{count} {plural}')
        scope.select_option('one')
        expect(message).to_have_text(f'1 {singular}')
    page.select_option('#export-format', 'pdf')
    scope.select_option('custom')
    page.fill('#export-range', '9')
    expect(message).to_have_text(f'Gib gültige Stationsnummern von 1 bis {count} ein.' if german else
                                 f'Enter valid stop numbers from 1 to {count}.')
    expect(save).to_be_disabled()
    page.fill('#export-range', '1, 3')
    expect(message).to_have_text('2 Seiten' if german else '2 pages')
    expect(save).to_be_enabled()
    page.click('#export-close')


def exercise(browser, url, portable):
    errors = []
    # WebKit's offline emulation can reject even the top-level file: URL.
    # In that engine block network requests individually and fail on any attempt.
    guard_file = portable and browser.browser_type.name == 'webkit'
    context = browser.new_context(locale='de-AT', offline=portable and not guard_file,
                                  viewport={'width': 1350, 'height': 850})
    if guard_file:
        def reject_request(route):
            errors.append('Unexpected network request: ' + route.request.url)
            route.abort()

        def reject_socket(socket):
            errors.append('Unexpected WebSocket: ' + socket.url)
            socket.close()

        context.route(re.compile(r'^https?://'), reject_request)
        context.route_web_socket('**/*', reject_socket)
    page = context.new_page()
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(url)
    by_id = lambda name: page.locator('#' + name)
    expect(by_id('file-toggle')).to_be_enabled()
    expect(page.locator('html')).to_have_attribute('lang', 'de')
    expect(by_id('present')).to_have_text('Vorführen')
    expect(by_id('file-toggle')).to_have_accessible_name('Datei- und Projektmenü')
    export_status(page, 4, german=True)
    by_id('add-frame').click()
    expect(by_id('frame-title')).to_have_value('Rahmen 5')
    # Author text is intentionally identical to a translated interface key.
    by_id('frame-title').fill('File')
    by_id('frame-title').blur()
    by_id('file-toggle').click()
    choice = by_id('ui-language')
    expect(choice).to_have_value('auto')
    choice.select_option('en')
    expect(by_id('layers-tab')).to_have_text('Layers')
    expect(by_id('present')).to_have_text('Present')
    expect(by_id('frame-title')).to_have_value('File')
    expect(by_id('undo')).to_be_enabled()
    by_id('menu-ai').click()
    expect(by_id('ai-language')).to_have_value('en')
    by_id('ai-close').click()
    export_status(page, 5, german=False)
    page.reload()
    expect(by_id('file-toggle')).to_be_enabled()
    expect(page.locator('html')).to_have_attribute('lang', 'en')
    by_id('file-toggle').click()
    choice.select_option('de')
    expect(by_id('layers-tab')).to_have_text('Ebenen')
    expect(by_id('story-list').get_by_text('File', exact=True)).to_have_count(1)
    by_id('menu-search').click()
    by_id('editor-search-query').fill('Rahmen')
    expect(page.locator('#editor-search-list strong').first).to_have_text('Rahmen')
    page.keyboard.press('Escape')
    by_id('open-ai').click()
    expect(by_id('ai-language')).to_have_value('de')
    expect(by_id('ai-tone')).to_have_value('Professional')
    expect(by_id('ai-provider-name')).to_have_text('Auf diesem Gerät')
    expect(by_id('ai-cloud')).to_be_hidden()
    select(page, 'mode', 'cloud')
    expect(by_id('ai-next')).to_have_text('Mit OpenRouter verbinden')
    by_id('ai-history').click()
    expect(by_id('ai-history-title')).to_have_text('Promptverlauf')
    by_id('ai-close').click()
    if portable:
        with page.expect_popup() as popup:
            by_id('open-help').click()
        expect(popup.value.locator('h1')).to_have_text('Orbit-Hilfe')
        popup.value.close()
    else:
        guide = context.new_page()
        guide.goto(url.rstrip('/') + '/help.html')
        expect(guide.locator('h1')).to_have_text('Orbit-Hilfe')
        guide.close()
    by_id('file-toggle').click()
    with tempfile.TemporaryDirectory() as output:
        with page.expect_download(timeout=20000) as event:
            by_id('export-html').click()
        path = Path(output) / 'reader.html'
        event.value.save_as(path)
        reader = context.new_page()
        reader.on('pageerror', lambda e: errors.append(str(e)))
        reader.goto(path.as_uri())
        expect(reader.locator('html')).to_have_attribute('lang', 'de')
        reader.locator('[aria-label="Weiter"]').click()
        expect(reader.locator('#presentation-progress')).to_have_text('2 / 5')
        reader.close()
    page.set_viewport_size({'width': 375, 'height': 740})
    by_id('file-toggle').click()
    expect(choice).to_be_visible()
    assert by_id('file-menu').evaluate('el => el.scrollWidth <= el.clientWidth + 1')
    choice.select_option('auto')
    assert page.evaluate("localStorage.getItem('orbit.ui.language')") is None
    assert not errors, errors
    context.close()
    print('PASS', 'Standalone' if portable else 'Hosted', 'editor, AI, help, reader, narrow menu, project text')


def no_storage(browser, url):
    context = browser.new_context(locale='fr-CA')
    page = context.new_page()
    page.add_init_script("""Object.defineProperty(window, 'localStorage', {
        get() { throw new DOMException('Storage disabled', 'SecurityError'); }
    });""")
    page.goto(url)
    expect(page.locator('#present')).to_have_text('Present')
    page.click('#file-toggle')
    page.select_option('#ui-language', 'de')
    expect(page.locator('#present')).to_have_text('Vorführen')
    page.select_option('#ui-language', 'auto')
    expect(page.locator('#present')).to_have_text('Present')
    page.evaluate("""() => {
        Object.defineProperty(navigator, 'languages', {value:['de-CH']});
        window.dispatchEvent(new Event('languagechange'));
    }""")
    expect(page.locator('#present')).to_have_text('Vorführen')
    context.close()
    print('PASS Unknown locale, denied storage and system language change')


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = getattr(pw, sys.argv[3] if len(sys.argv) > 3 else 'chromium').launch()
        exercise(browser, sys.argv[1], False)
        exercise(browser, Path(sys.argv[2]).resolve().as_uri(), True)
        no_storage(browser, sys.argv[1])
        # Native dialog cancellation and the follow-up prompt differ by engine.
        import ai_draft_exit
        ai_draft_exit.exercise(browser, sys.argv[1])
        browser.close()
