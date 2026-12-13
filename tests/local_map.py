"""The local MCP Apps view works without a server or a network connection."""
from pathlib import Path
import sys
import os
from playwright.sync_api import sync_playwright, expect


url = sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:3000/'
with sync_playwright() as pw:
    browser = pw.chromium.launch()
    for width in (1310, 320):
        ctx = browser.new_context(viewport={'width': width, 'height': 780}, reduced_motion='reduce')
        page = ctx.new_page()
        page.set_default_timeout(5500)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(url)
        expect(page.locator('#offline-state')).to_contain_text(
            'Offline editor' if url.startswith('file:') else 'Ready offline', timeout=20000)
        ctx.set_offline(True)
        page.reload()
        expect(page.locator('#deck-name')).to_have_value('Beyond the Horizon')
        if width>800:
            page.click('#stop-tab')
            page.fill('#stop-notes', 'SPEAKER_SECRET')
            page.press('#stop-notes', 'Tab')
        page.click('#file-toggle')
        page.click('#mcp-workspace')
        page.click('#workspace-map')
        frame = page.frame_locator('#workspace-map-panel iframe')
        expect(frame.locator('#cursor')).to_have_text('1 / 4')
        expect(frame.locator('#preview')).to_be_hidden()
        frame.locator('#next').click()
        expect(frame.locator('#cursor')).to_have_text('2 / 4')
        assert frame.locator('#title').evaluate('() => window.origin') == 'null'
        assert 'SPEAKER_SECRET' not in frame.locator('body').inner_text()
        assert page.locator('#workspace-dialog').evaluate('(d)=>d.scrollWidth<=d.clientWidth')
        if 'ORBIT_MAP_SCREENSHOTS' in os.environ:
            page.wait_for_timeout(150)
            page.locator('#workspace-dialog').screenshot(path=str(Path(os.environ['ORBIT_MAP_SCREENSHOTS'],f'map-{width}.png')))
        page.click('#workspace-setup')
        expect(page.locator('#workspace-map-panel iframe')).to_have_count(0)
        page.click('#workspace-map')
        expect(frame.locator('#cursor')).to_have_text('1 / 4')
        page.click('#workspace-close')
        expect(page.locator('#workspace-map-panel iframe')).to_have_count(0)
        assert not errors, errors
        print(f'PASS Local map with service disabled, isolated display and clean teardown at {width}px')
        ctx.close()
    browser.close()
