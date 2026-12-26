"""Check text checkpoints, cancellation, stale tabs and full storage."""
import argparse
import json
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


def boot(context, url):
    page = context.new_page()
    # Register before the app so an interrupted renderer cannot run a
    # last-minute blur, pagehide or visibilitychange save in this test.
    page.add_init_script("""
      for (const type of ['pagehide','visibilitychange','blur','focusout','change']) {
        window.addEventListener(type, e => {
          if (window.interrupt) e.stopImmediatePropagation();
        }, true);
      }
    """)
    page.goto(url)
    expect(page.locator('#file-toggle')).to_be_enabled()
    expect(page.locator('#save-status')).to_have_text('Saved locally')
    return page


def checkpoint(page, selector, text):
    field = page.locator(selector)
    field.fill(text)
    expect(page.locator('#save-status')).to_have_text('Draft saved locally')
    expect(field).to_be_focused()


def interrupt(page):
    page.evaluate('window.interrupt = true')
    page.close(run_before_unload=False)


def queued_reload(context, url):
    page = boot(context, url)
    # Let the first write commit, but delay the browser's completion notification
    # until after a second edit and reload. The second edit is queued in memory.
    page.evaluate("""() => {
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function(...args) {
        if (this.name === 'decks' && !window.holding) {
          window.holding = true;
          const tx = this.transaction;
          const complete = tx.oncomplete;
          tx.oncomplete = event => {
            window.heldCommit = true;
            setTimeout(() => complete.call(tx, event), 60000);
          };
        }
        return put.apply(this, args);
      };
    }""")
    page.fill('#deck-name', 'Earlier commit')
    page.press('#deck-name', 'Tab')
    page.wait_for_function('window.heldCommit === true')
    page.fill('#deck-name', 'Queued edit')
    page.press('#deck-name', 'Tab')
    expect(page.locator('#save-status')).to_contain_text('Saving')
    page.reload()
    expect(page.locator('#deck-name')).to_have_value('Queued edit')
    expect(page.locator('#save-status')).to_have_text('Saved locally')
    print('PASS Reload after an earlier commit retains the newer queued edit')


def checkpoint_recovery(context, url):
    page = boot(context, url)
    for selector, text in [
            ('#deck-name', 'An edited deck'),
            ('#frame-title', 'First chapter'),
            ('#frame-subtitle', 'Prepare\nMeet the team'),
            ('#stop-notes', 'Presenter notes only 3471'),
            ('#item-text', 'Frame label'),
            ('#inline-text', 'Free canvas label')]:
        if selector == '#stop-notes':
            page.click('#stop-tab')
        if selector == '#inline-text':
            page.click('#free-canvas')
        if selector in ('#item-text', '#inline-text'):
            page.click('#add-text')
        checkpoint(page, selector, text)
        if selector == '#inline-text':
            page.locator(selector).evaluate('e => e.setSelectionRange(0, 4)')
            page.press(selector, 'Control+b')
            expect(page.locator('#save-status')).to_have_text('Draft saved locally')
        interrupt(page)
        page = boot(context, url)
        if selector == '#stop-notes':
            page.click('#stop-tab')
        if selector in ('#item-text', '#inline-text'):
            box = page.locator('#world .item-text').filter(has_text=text)
            expect(box).to_have_count(1)
            if selector == '#inline-text':
                expect(box.locator('span')).to_have_text('Free')
        else:
            expect(page.locator(selector)).to_have_value(text)
    print('PASS Fresh tabs recover six focused fields, including multiline notes and inline marks')


def cancel(context, url):
    page = boot(context, url)
    before = page.input_value('#frame-title')
    checkpoint(page, '#frame-title', 'Draft one')
    checkpoint(page, '#frame-title', 'Draft two')
    page.press('#frame-title', 'Tab')
    page.click('#undo')
    expect(page.locator('#frame-title')).to_have_value(before)
    page.click('#free-canvas')
    page.click('#add-text')
    page.fill('#inline-text', 'Keep me')
    page.press('#inline-text', 'Enter')
    page.locator('#world .item-text').first.dblclick()
    checkpoint(page, '#inline-text', 'Discard me')
    page.press('#inline-text', 'Escape')
    expect(page.locator('#save-status')).to_have_text('Saved locally')
    interrupt(page)
    page = boot(context, url)
    expect(page.locator('#world .item-text')).to_have_text('Keep me')
    expect(page.locator('#frame-title')).to_have_value(before)
    print('PASS Escape restores durable text and one undo spans multiple checkpoints')


def backup(page, expected):
    with page.expect_download() as downloaded:
        page.click('#library-download')
    deck = json.loads(Path(downloaded.value.path()).read_bytes())
    downloaded.value.delete()
    assert deck['frames'][0]['title'] == expected


def failed_write(context, url):
    page = boot(context, url)
    original = page.input_value('#frame-title')
    page.evaluate("""() => {
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function(value, key) {
        if (this.name === 'decks' && typeof key === 'number') {
          throw new DOMException('Full', 'QuotaExceededError');
        }
        return put.apply(this, arguments);
      };
      // WebKit can recreate the StorageManager wrapper between calls.
      if (navigator.storage) Object.defineProperty(navigator, 'storage', {
        configurable: true, value: {estimate: async () => ({usage:95, quota:100})},
      });
    }""")
    page.set_viewport_size(dict(width=390, height=844))
    expect(page.locator('#mobile-save')).to_be_visible()
    expect(page.locator('#mobile-save')).to_have_text('Saved locally')
    if not page.locator('#frame-title').is_visible():
        page.click('#toggle-inspector')
    page.fill('#frame-title', 'Rescue this edit')
    status = page.locator('#save-status')
    expect(status).to_contain_text('Storage full')
    expect(status).not_to_contain_text('Saved locally')
    expect(page.locator('#save-rescue')).to_be_visible()
    page.click('#save-rescue')
    expect(page.locator('.library-message')).to_contain_text('storage is full')
    if page.evaluate('!!navigator.storage'):
        expect(page.locator('#library-space')).to_contain_text('Low browser storage')
    backup(page, 'Rescue this edit')
    expect(boot(context, url).locator('#frame-title')).to_have_value(original)
    print('PASS Persistent quota failure keeps the original and a downloadable draft on mobile')


def concurrent(context, url):
    first = boot(context, url)
    stale = boot(context, url)
    checkpoint(first, '#frame-title', 'Primary tab')
    stale.fill('#frame-title', 'Keep separately')
    expect(stale.locator('#save-status')).to_contain_text('Tab conflict')
    stale.click('#save-rescue')
    expect(stale.locator('.library-message')).to_contain_text('Another tab')
    backup(stale, 'Keep separately')
    expect(boot(context, url).locator('#frame-title')).to_have_value('Primary tab')
    stale.click('#library-recover')
    expect(stale.locator('#deck-name')).to_have_value('Beyond the Horizon copy')
    expect(stale.locator('#frame-title')).to_have_value('Keep separately')
    print('PASS Competing tabs preserve both drafts without overwriting the first')


def fallback(context, url):
    context.add_init_script("Object.defineProperty(window, 'indexedDB', {value:null})")
    page = boot(context, url)
    checkpoint(page, '#frame-title', 'Storage fallback')
    interrupt(page)
    page = boot(context, url)
    expect(page.locator('#frame-title')).to_have_value('Storage fallback')
    page.evaluate("""() => {
      Storage.prototype.setItem = () => { throw new DOMException('Full','QuotaExceededError'); };
    }""")
    page.fill('#frame-title', 'Export this')
    expect(page.locator('#save-status')).to_contain_text('Storage full')
    with page.expect_download() as downloaded:
        page.click('#save-rescue')
    deck = json.loads(Path(downloaded.value.path()).read_bytes())
    downloaded.value.delete()
    assert deck['frames'][0]['title'] == 'Export this'
    print('PASS Single-deck fallback persists during editing and offers a backup when full')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url', nargs='?', default='http://127.0.0.1:3000/')
    parser.add_argument('--engine', choices=['chromium', 'firefox', 'webkit'], default='chromium')
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = getattr(pw, args.engine).launch()
        for test in (queued_reload, checkpoint_recovery, cancel, failed_write, concurrent, fallback):
            with browser.new_context(reduced_motion='reduce') as context:
                context.set_default_timeout(7000)
                errors = []
                context.on('weberror', lambda e: errors.append(str(e.error)))
                test(context, args.url)
                assert not errors, errors[:2]
        browser.close()
