"""Check the real offline assets and document dependencies in a disposable profile."""
import json
import sys
from playwright.sync_api import sync_playwright, expect
from publish import fixture

url = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:3000/'
engine = sys.argv[2] if len(sys.argv) > 2 else 'chromium'
with sync_playwright() as pw:
    browser = getattr(pw, engine).launch()
    ctx = browser.new_context()
    page = ctx.new_page()
    page.goto(url)
    state = page.locator('#offline-state')
    expect(state).to_contain_text('Ready offline', timeout=20000)
    page.wait_for_function('!!navigator.serviceWorker.controller')
    ctx.set_offline(True)
    page.reload()
    expect(state).to_contain_text('Ready offline', timeout=20000)
    page.click('#present')
    page.keyboard.press('ArrowRight')
    expect(page.locator('#presentation-progress')).to_have_text('2 / 4')
    page.keyboard.press('Escape')
    doc = fixture()
    doc['frames'][0]['items'].append(dict(type='image', id='web', x=20, y=50, w=40, h=60,
                                         src='https://example.invalid/photo.jpg'))
    page.locator('#import-file').set_input_files(dict(name='media.orbit.json', mimeType='application/json',
                                                      buffer=json.dumps(doc).encode()))
    expect(page.locator('#deck-name')).to_have_value(doc['title'])
    page.click('#file-toggle')
    expect(state).to_contain_text('1 external')
    page.keyboard.press('Escape')
    # Simulate partial eviction in this disposable context only.
    removed = page.evaluate("""async () => {
      const cache = await caches.open((await caches.keys()).find(key => key.startsWith('orbit-static-')));
      return cache.delete('./export/film.js');
    }""")
    assert removed
    page.click('#file-toggle')
    expect(state).to_contain_text('Offline cache incomplete')
    expect(state).not_to_contain_text('Ready offline')
    print('PASS Offline reload and presentation, external media warning and incomplete cache detection', engine)
    browser.close()
