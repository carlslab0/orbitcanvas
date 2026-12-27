"""Permanent library deletion and interrupted saves, with real IndexedDB transactions."""
import argparse
import json

from playwright.sync_api import expect, sync_playwright

from library_e2e import card, menu, open_library
from versions import boot, close, history, named, rename


def stores(page):
    return page.evaluate("""async () => {
      const result = op => new Promise((resolve, reject) => {
        op.onsuccess = () => resolve(op.result);
        op.onerror = () => reject(op.error);
      });
      const db = await result(indexedDB.open('orbit.library'));
      const tx = db.transaction(['projects', 'decks', 'settings']);
      const projects = await result(tx.objectStore('projects').getAll());
      const decks = await result(tx.objectStore('decks').getAllKeys());
      const settings = await result(tx.objectStore('settings').getAllKeys());
      db.close();
      return {projects, decks, settings};
    }""")


def trash(page, title):
    card(page, title).locator('[data-action=trash]').click()
    expect(card(page, title)).to_have_count(0)
    page.click('#library-trash')
    expect(card(page, title)).to_be_visible()


def permanent(context, url):
    page = boot(context, url)
    title = 'Private <em>draft</em>'
    rename(page, title)
    rows = history(page)
    named(page, 'Private checkpoint')
    expect(rows).to_have_count(2)
    close(page)
    menu(page, 'new-deck')
    page.click('#start-canvas')
    expect(page.locator('#deck-name')).to_have_value('Untitled presentation')
    rename(page, 'Keep')
    open_library(page)
    trash(page, title)
    page.set_viewport_size(dict(width=320, height=660))
    deck = card(page, title)
    remove = deck.locator('[data-action=delete]')
    confirm = deck.locator('[data-action=confirm]')
    remove.click()
    expect(deck.locator('[data-action=cancel]')).to_be_focused()
    expect(deck.locator('em')).to_have_count(0)
    assert page.locator('#library-list').evaluate('el => el.scrollWidth <= el.clientWidth')
    page.keyboard.press('Escape')
    expect(remove).to_be_focused()
    # Include an orphaned snapshot and a different owner with the same first digit.
    page.evaluate("""async () => {
      const op = indexedDB.open('orbit.library');
      await new Promise(resolve => op.onsuccess = resolve);
      const tx = op.result.transaction(['decks', 'settings'], 'readwrite');
      const library = tx.objectStore('settings').get('libraryId');
      tx.objectStore('decks').put('orphan', 'version:1:lost');
      tx.objectStore('decks').put('other', 'version:10:another');
      await new Promise(resolve => tx.oncomplete = resolve);
      op.result.close();
      for (const [id, route] of [[1, ''], [1, 'briefing'], [10, 'another']]) {
        const key = 'orbit-show:' + JSON.stringify([library.result + '/' + id, route]);
        sessionStorage.setItem(key, route || 'main');
      }
      const remove = IDBObjectStore.prototype.delete;
      IDBObjectStore.prototype.delete = function(key) {
        if (this.name === 'projects') {
          IDBObjectStore.prototype.delete = remove;
          throw Error('Simulated deletion failure');
        }
        return remove.call(this, key);
      };
    }""")
    bookmarks = """() => Object.keys(sessionStorage).filter(key => key.startsWith('orbit-show:'))
      .map(key => sessionStorage.getItem(key)).sort()"""
    before = stores(page)
    assert len([key for key in before['decks'] if str(key).startswith('version:1:')]) == 3
    assert 'versions:1' in before['settings'] and 'versions:2' in before['settings']
    remove.click()
    confirm.click()
    expect(page.locator('.library-message')).to_contain_text('Simulated deletion failure')
    expect(page.locator('#save-status')).to_have_text('Saved locally')
    assert stores(page) == before
    assert page.evaluate(bookmarks) == ['another', 'briefing', 'main']
    remove.click()
    confirm.click()
    expect(page.locator('#library-trash')).to_be_focused()
    expect(page.locator('.library-empty')).to_contain_text('Trash is empty.')
    after = stores(page)
    assert after['projects'] == [row for row in before['projects'] if row['id'] != 1]
    assert after['decks'] == [key for key in before['decks'] if key != 1 and not str(key).startswith('version:1:')]
    assert after['settings'] == [key for key in before['settings'] if key != 'versions:1']
    assert page.evaluate(bookmarks) == ['another']
    page.reload()
    expect(page.locator('#deck-name')).to_have_value('Keep')
    print('PASS Cancel, roll back and permanently remove just one project with all its versions')


def stale_delete(context, url):
    first = boot(context, url)
    rename(first, 'Review')
    menu(first, 'new-deck')
    first.click('#start-canvas')
    expect(first.locator('#deck-name')).to_have_value('Untitled presentation')
    open_library(first)
    trash(first, 'Review')
    card(first, 'Review').locator('[data-action=delete]').click()
    other = boot(context, url)
    open_library(other)
    other.click('#library-trash')
    card(other, 'Review').locator('[data-action=restore]').click()
    other.click('#library-decks')
    # The title and Trash status match again. Only the revision has changed.
    trash(other, 'Review')
    before = stores(other)
    card(first, 'Review').locator('[data-action=confirm]').click()
    expect(first.locator('.library-message')).to_contain_text('This deck changed')
    assert stores(first) == before
    print('PASS Refuse stale deletion after another tab restores and trashes the same deck')


def trashed_draft(context, url, permanent_delete=False):
    first = boot(context, url)
    rename(first, 'Original')
    stale = boot(context, url)
    open_library(first)
    card(first, 'Original').locator('[data-action=trash]').click()
    expect(first.locator('#deck-name')).to_have_value('Untitled presentation')
    stale.fill('#deck-name', 'Interrupted edit')
    stale.press('#deck-name', 'Enter')
    expect(stale.locator('#save-status')).to_contain_text('Tab conflict')
    stale.fill('#frame-title', 'New content in tab B')
    stale.press('#frame-title', 'Tab')
    expect(stale.locator('#save-status')).to_contain_text('Tab conflict')
    if permanent_delete:
        open_library(first)
        first.click('#library-trash')
        original = card(first, 'Original')
        original.locator('[data-action=delete]').click()
        original.locator('[data-action=confirm]').click()
        expect(original).to_have_count(0)
    before = stores(first)
    stale.reload()
    expect(stale.locator('#deck-name')).to_be_enabled()
    journal = "sessionStorage.getItem('orbit.library.pending')"
    if permanent_delete:
        expect(stale.locator('#deck-name')).to_have_value('Untitled presentation')
        assert stale.evaluate(journal) is None
        assert stores(stale) == before
        print('PASS Never revive a permanently deleted project from a stale tab')
        return
    expect(stale.locator('#save-status')).to_contain_text('Tab conflict')
    assert stores(stale) == before
    stale.click('#save-rescue')
    with stale.expect_download() as downloaded:
        stale.click('#library-download')
    draft = json.loads(downloaded.value.path().read_bytes())
    downloaded.value.delete()
    assert draft['title'] == 'Interrupted edit'
    assert draft['frames'][0]['title'] == 'New content in tab B'
    assert stale.evaluate(journal)
    stale.click('#library-recover')
    expect(stale.locator('#deck-name')).to_have_value('Interrupted edit copy')
    assert stale.evaluate(journal) is None
    stale.reload()
    expect(stale.locator('#deck-name')).to_have_value('Interrupted edit copy')
    expect(stale.locator('#frame-title')).to_have_value('New content in tab B')
    after = stores(stale)['projects']
    assert len(after) == len(before['projects']) + 1 and after[:-1] == before['projects']
    assert after[0]['title'] == 'Original' and after[0]['trashed']
    print('PASS Keep a conflicting edit across reload and save it separately from the trashed original')


def fallback_copy(context, url):
    page = boot(context, url)
    rename(page, 'Library original')
    original = stores(page)['projects'][0]
    page.close()

    def fallback():
        tab = context.new_page()
        tab.add_init_script("Object.defineProperty(window, 'indexedDB', {value: null})")
        tab.goto(url)
        expect(tab.locator('#deck-name')).to_be_enabled()
        expect(tab.locator('#open-library')).to_be_hidden()
        return tab

    offline = fallback()
    offline.fill('#frame-title', 'Work during outage')
    offline.press('#frame-title', 'Tab')
    rename(offline, 'Temporary deck')
    stored = offline.evaluate("localStorage.getItem('orbit.deck.v8')")
    offline.close()
    page = boot(context, url)
    expect(page.locator('#deck-name')).to_have_value('Library original')
    expect(page.locator('#library-fallback')).to_contain_text('Temporary deck')
    page.keyboard.press('Escape')
    assert stores(page)['projects'] == [original]
    assert page.evaluate("localStorage.getItem('orbit.deck.v8')") == stored
    open_library(page)
    with page.expect_download() as downloaded:
        page.click('#fallback-download')
    data = json.loads(downloaded.value.path().read_bytes())
    downloaded.value.delete()
    assert data['title'] == 'Temporary deck' and data['frames'][0]['title'] == 'Work during outage'
    assert 'fallbackId' not in data
    page.close()
    page = boot(context, url)
    other = boot(context, url)
    expect(other.locator('#fallback-recover')).to_be_visible()
    page.click('#fallback-recover')
    expect(page.locator('#deck-name')).to_have_value('Temporary deck')
    expect(page.locator('#frame-title')).to_have_value('Work during outage')
    other.click('#fallback-recover')
    expect(other.locator('#library-fallback')).to_be_hidden()
    other.close()
    page.reload()
    expect(page.locator('#deck-name')).to_have_value('Temporary deck')
    expect(page.locator('#library-dialog')).to_be_hidden()
    projects = stores(page)['projects']
    assert len(projects) == 2 and projects[0] == original
    # Merely opening the same fallback again must not generate a fresh offer.
    fallback().close()
    page.reload()
    expect(page.locator('#deck-name')).to_have_value('Temporary deck')
    open_library(page)
    expect(page.locator('#library-fallback')).to_be_hidden()
    assert stores(page)['projects'] == projects
    print('PASS Recover fallback edits once after a storage outage, cancellation and competing tabs')


def full_storage(context, url, conflict=False):
    page = context.new_page()
    page.add_init_script("""
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function(value, key) {
        if (this.name === 'decks' && typeof key === 'number' && value.includes('Blocked draft') && !window.allowWrite)
          throw new DOMException('Full', 'QuotaExceededError');
        return put.apply(this, arguments);
      };
    """)
    page.goto(url)
    rename(page, 'Saved')
    page.fill('#deck-name', 'Blocked draft')
    page.press('#deck-name', 'Enter')
    expect(page.locator('#save-status')).to_contain_text('Storage full')
    if conflict:
        other = boot(context, url)
        rename(other, 'Newer edit')
    before = stores(page)
    page.reload()
    expect(page.locator('#deck-name')).to_have_value('Blocked draft')
    expect(page.locator('#save-status')).to_contain_text('Tab conflict' if conflict else 'Storage full')
    assert stores(page) == before
    assert page.evaluate("!!JSON.parse(sessionStorage.getItem('orbit.library.pending')).libraryId")
    page.click('#save-rescue')
    with page.expect_download() as downloaded:
        page.click('#library-download')
    assert json.loads(downloaded.value.path().read_bytes())['title'] == 'Blocked draft'
    downloaded.value.delete()
    page.evaluate('window.allowWrite = true')
    page.click('#library-recover')
    expect(page.locator('#deck-name')).to_have_value('Blocked draft copy')
    assert page.evaluate("sessionStorage.getItem('orbit.library.pending')") is None
    assert stores(page)['projects'][0] == before['projects'][0]
    print('PASS Keep an exportable draft after a quota failure during reload' + (' with a tab conflict' if conflict else ''))


def wrong_library(context, url):
    page = boot(context, url)
    rename(page, 'Current library')
    before = stores(page)
    page.evaluate("""async () => {
      const op = indexedDB.open('orbit.library');
      await new Promise(resolve => op.onsuccess = resolve);
      const tx = op.result.transaction(['projects', 'decks']);
      const row = tx.objectStore('projects').get(1);
      const deck = tx.objectStore('decks').get(1);
      await new Promise(resolve => tx.oncomplete = resolve);
      op.result.close();
      const json = JSON.stringify({...JSON.parse(deck.result), title: 'From another library'});
      sessionStorage.setItem('orbit.library.pending', JSON.stringify({
        libraryId: 'old-library', id: 1, revision: row.result.revision, json
      }));
    }""")
    page.reload()
    expect(page.locator('#deck-name')).to_have_value('Current library')
    assert page.evaluate("sessionStorage.getItem('orbit.library.pending')") is None
    assert stores(page) == before
    print('PASS Never replay a different library’s journal even when row and revision match')


def exercise(browser, url):
    for test in (permanent, stale_delete, wrong_library, trashed_draft, fallback_copy,
                 lambda ctx, url: trashed_draft(ctx, url, permanent_delete=True), full_storage,
                 lambda ctx, url: full_storage(ctx, url, conflict=True)):
        with browser.new_context(reduced_motion='reduce', locale='en-US') as context:
            context.set_default_timeout(7000)
            errors = []
            context.on('weberror', lambda event: errors.append(str(event.error)))
            test(context, url)
            assert not errors, errors[:2]


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url', nargs='?', default='http://127.0.0.1:3000/')
    parser.add_argument('--chromium', help='Path to a local Chromium executable')
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=args.chromium)
        exercise(browser, args.url)
        browser.close()
