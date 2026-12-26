"""Run against the cloud preview with Python Playwright and Chromium."""
import sys
import re
import zipfile
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright, expect

url = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:3000/'
with sync_playwright() as pw, TemporaryDirectory() as temp:
    browser = pw.chromium.launch()
    page = browser.new_page()
    page.set_default_timeout(6500)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(url)
    page.click('#stop-tab')
    secret = 'private-never-send-2184'
    page.fill('#stop-notes', secret)
    page.press('#stop-notes', 'Tab')
    page.wait_for_timeout(200)
    page.reload()
    page.click('#stop-tab')
    expect(page.locator('#stop-notes')).to_have_value(secret)
    page.click('#present')
    page.click('#presenter-toggle')
    expect(page.locator('#private-notes')).to_have_text(secret)
    with page.expect_popup() as popup:
        page.click('#audience-open')
    audience = popup.value
    expect(audience.locator('.frame.is-current')).to_have_count(1)
    assert secret not in audience.content()
    page.click('#next-frame')
    expect(audience.locator('.frame.is-current .frame-title')).to_have_text(page.locator('#presentation-world .frame.is-current .frame-title').inner_text())
    audience.reload()
    expect(audience.locator('.frame.is-current')).to_have_count(1)
    page.click('#exit-presentation')
    print('PASS Private notes, audience window, sync and reconnect')
    for fmt in ['html', 'pdf', 'pptx']:
        page.click('#file-toggle')
        with page.expect_download(timeout=20000) as event:
            page.click('#export-' + fmt)
        path = Path(temp) / ('deck.' + fmt)
        event.value.save_as(path)
        raw = path.read_bytes()
        assert secret.encode() not in raw
        if fmt == 'html':
            with browser.new_context(offline=True) as offline:
                reader = offline.new_page()
                reader.goto(path.as_uri())
                expect(reader.locator('#presentation-progress')).to_have_text('1 / 4')
                reader.keyboard.press('ArrowRight')
                expect(reader.locator('#presentation-progress')).to_have_text('2 / 4')
        if fmt == 'pdf':
            assert len(re.findall(rb'/Type\s*/Page\b', raw)) == 4
        if fmt == 'pptx':
            with zipfile.ZipFile(path) as slides:
                assert len([n for n in slides.namelist() if re.fullmatch(r'ppt/slides/slide\d+.xml', n)]) == 4
                assert all(secret.encode() not in slides.read(n) for n in slides.namelist())
        print('PASS', fmt, 'four stops without private notes')
    assert not errors, errors
    browser.close()
