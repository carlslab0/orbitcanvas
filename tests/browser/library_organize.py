"""Offline library organization tests. Run with a local server or file:///…/Orbit.html."""
import json
import sys

from playwright.sync_api import expect, sync_playwright
from library_e2e import card, menu, open_library


URL = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:3000/'
FOLDER = '<b>Field notes</b>'


def metadata(page):
    return page.evaluate("""async () => {
      const result = op => new Promise((resolve, reject) => {
        op.onsuccess = () => resolve(op.result);
        op.onerror = () => reject(op.error);
      });
      const db = await result(indexedDB.open('orbit.library'));
      const tx = db.transaction(['projects', 'decks']);
      const rows = await result(tx.objectStore('projects').getAll());
      const deck = await result(tx.objectStore('decks').get(rows[0].id));
      db.close();
      return {version: db.version, rows, deck};
    }""")


def change_name(page, title):
    name = page.locator('#deck-name')
    name.fill(title)
    name.press('Enter')
    expect(name).to_have_value(title)


def action(page, title, name):
    return card(page, title).locator('[data-action=' + name + ']')


def cross_tab(page, context):
    change_name(page, 'Old name')
    open_library(page)
    expect(card(page, 'Old name')).to_be_visible()
    before = metadata(page)
    other = context.new_page()
    other.goto(URL)
    open_library(other)
    expect(card(other, 'Old name')).to_be_visible()
    action(page, 'Old name', 'favorite').click()
    expect(action(page, 'Old name', 'favorite')).to_have_attribute('aria-pressed', 'true')
    # The second tab's summary predates the star. Move must retain the star.
    action(other, 'Old name', 'move').click()
    folder_name = other.get_by_role('textbox', name='New folder name')
    expect(folder_name).to_be_focused()
    folder_name.fill('   ')
    folder_name.press('Enter')
    expect(folder_name).to_be_visible()
    folder_name.fill('  ' + FOLDER + ' ')
    folder_name.press('Enter')
    expect(other.locator('.library-folder-tag')).to_have_text(FOLDER)
    expect(other.locator('.library-folder-tag b')).to_have_count(0)
    expect(action(other, 'Old name', 'favorite')).to_have_attribute('aria-pressed', 'true')
    after = metadata(other)
    assert before['version'] == after['version'] == 1
    assert after['deck'] == before['deck']
    assert after['rows'] == [{**before['rows'][0], 'folder': FOLDER, 'favorite': True}]
    page.keyboard.press('Escape')
    change_name(page, 'Field trip 10')
    open_library(page)
    expect(card(page, 'Field trip 10').locator('.library-folder-tag')).to_have_text(FOLDER)
    expect(action(page, 'Field trip 10', 'favorite')).to_have_attribute('aria-pressed', 'true')
    # Organizing an outdated summary cannot overwrite a more recent edit.
    action(other, 'Old name', 'favorite').click()
    expect(action(other, 'Field trip 10', 'favorite')).to_have_attribute('aria-pressed', 'false')
    saved = metadata(page)
    assert saved['rows'][0]['revision'] == before['rows'][0]['revision'] + 1
    deck = json.loads(saved['deck'])
    assert deck['title'] == 'Field trip 10' and 'favorite' not in deck and 'folder' not in deck
    other.close()
    page.reload()
    open_library(page)
    expect(card(page, 'Field trip 10').locator('.library-folder-tag')).to_have_text(FOLDER)
    expect(action(page, 'Field trip 10', 'favorite')).to_have_attribute('aria-pressed', 'false')
    page.click('#library-favorites')
    expect(page.locator('.library-empty')).to_contain_text('No favorites yet')
    page.click('.library-empty button')
    action(page, 'Field trip 10', 'favorite').click()
    expect(action(page, 'Field trip 10', 'favorite')).to_have_attribute('aria-pressed', 'true')
    page.keyboard.press('Escape')
    print('PASS Merge organization with stale tabs and deck edits, leaving revision and JSON untouched')


def filters(page):
    for title in ['Field trip 2', 'Gamma']:
        menu(page, 'new-deck')
        page.click('#start-canvas')
        expect(page.locator('#deck-name')).to_have_value('Untitled presentation')
        change_name(page, title)
    open_library(page)
    titles = page.locator('.library-card h3')
    expect(titles).to_have_text(['Gamma', 'Field trip 2', 'Field trip 10'])
    sort = page.locator('#library-sort')
    sort.select_option(label='Title A–Z')
    expect(titles).to_have_text(['Field trip 2', 'Field trip 10', 'Gamma'])
    sort.select_option(label='Title Z–A')
    expect(titles).to_have_text(['Gamma', 'Field trip 10', 'Field trip 2'])
    sort.select_option(label='Most frames')
    expect(titles.first).to_have_text('Field trip 10')
    sort.select_option(label='Oldest first')
    expect(titles).to_have_text(['Field trip 10', 'Field trip 2', 'Gamma'])
    page.click('#library-favorites')
    expect(titles).to_have_text(['Field trip 10'])
    page.click('#library-decks')
    expect(titles).to_have_count(3)
    picker = page.locator('#library-folder')
    picker.select_option(label='Unfiled')
    expect(titles).to_have_text(['Field trip 2', 'Gamma'])
    search = page.locator('#library-search')
    page.keyboard.press('Control+f')
    expect(search).to_be_focused()
    search.fill('MISSING')
    expect(page.locator('.library-empty')).to_contain_text('No matching decks')
    page.click('.library-empty button')
    expect(titles).to_have_count(3)
    expect(search).to_be_focused()
    search.fill('  FIELD tRiP  ')
    expect(titles).to_have_text(['Field trip 10', 'Field trip 2'])
    search.press('ArrowDown')
    expect(action(page, 'Field trip 10', 'open')).to_be_focused()
    page.keyboard.press('Escape')
    expect(search).to_have_value('')
    expect(titles).to_have_count(3)
    search.fill('field trip 2')
    search.press('Enter')
    expect(page.locator('#deck-name')).to_have_value('Field trip 2')
    open_library(page)
    move = action(page, 'Field trip 2', 'move')
    move.click()
    target = page.get_by_label('Move to folder')
    target.select_option(label=FOLDER)
    page.keyboard.press('Escape')
    expect(move).to_be_focused()
    expect(card(page, 'Field trip 2').locator('.library-folder-tag')).to_have_count(0)
    move.click()
    target.select_option(label=FOLDER)
    page.click('.library-card form button[type=submit]')
    expect(card(page, 'Field trip 2').locator('.library-folder-tag')).to_have_text(FOLDER)
    picker.select_option(label=FOLDER)
    expect(titles).to_have_text(['Field trip 10', 'Field trip 2'])
    print('PASS Filter by folder and favorites, sort, search and operate controls with keyboard')


def persistence(page):
    action(page, 'Field trip 10', 'rename').click()
    title = page.locator('.library-card form input')
    title.fill('Proposal')
    title.press('Enter')
    expect(card(page, 'Proposal').locator('.library-folder-tag')).to_have_text(FOLDER)
    action(page, 'Proposal', 'duplicate').click()
    expect(page.locator('#deck-name')).to_have_value('Proposal copy')
    page.reload()
    open_library(page)
    expect(card(page, 'Proposal copy').locator('.library-folder-tag')).to_have_text(FOLDER)
    expect(action(page, 'Proposal copy', 'favorite')).to_have_attribute('aria-pressed', 'false')
    action(page, 'Proposal', 'trash').click()
    expect(card(page, 'Proposal')).to_have_count(0)
    page.click('#library-trash')
    expect(card(page, 'Proposal').locator('.library-folder-tag')).to_have_text(FOLDER)
    page.fill('#library-search', 'Proposal')
    page.press('#library-search', 'Enter')
    expect(action(page, 'Proposal', 'restore')).to_be_focused()
    action(page, 'Proposal', 'restore').click()
    expect(card(page, 'Proposal')).to_have_count(0)
    page.click('#library-favorites')
    expect(card(page, 'Proposal').locator('.library-folder-tag')).to_have_text(FOLDER)
    page.click('#library-decks')
    expect(page.locator('.library-card')).to_have_count(4)
    print('PASS Keep folders through rename, duplicate and Trash, preserve the original favorite')


def narrow(page):
    page.set_viewport_size({'width': 320, 'height': 652})
    fits = 'el => el.scrollWidth <= el.clientWidth'
    dialog = page.locator('#library-dialog')
    action(page, 'Proposal copy', 'move').click()
    picker = page.get_by_label('Move to folder')
    picker.select_option(value='new')
    name = page.get_by_role('textbox', name='New folder name')
    name.fill('M' * 60)
    assert dialog.evaluate(fits) and page.locator('#library-list').evaluate(fits)
    name.press('Enter')
    expect(card(page, 'Proposal copy').locator('.library-folder-tag')).to_have_text('M' * 60)
    assert dialog.evaluate(fits) and page.locator('#library-list').evaluate(fits)
    action(page, 'Proposal copy', 'move').click()
    picker.select_option(label='Unfiled')
    page.click('.library-card form button[type=submit]')
    expect(card(page, 'Proposal copy').locator('.library-folder-tag')).to_have_count(0)
    page.select_option('#library-folder', label='Unfiled')
    expect(page.locator('.library-card')).to_have_count(2)
    print('PASS Create and remove long folder names in a phone-sized library without horizontal overflow')


def folder_conflict(page, context):
    other = context.new_page()
    other.goto(URL)
    open_library(other)
    action(other, 'Gamma', 'move').click()
    other.get_by_label('Move to folder').select_option(value='new')
    destination = other.get_by_role('textbox', name='New folder name')
    destination.fill('Research')
    action(page, 'Gamma', 'move').click()
    page.get_by_label('Move to folder').select_option(label=FOLDER)
    page.click('.library-card form button[type=submit]')
    expect(card(page, 'Gamma')).to_have_count(0)
    destination.press('Enter')
    expect(other.locator('.library-message')).to_contain_text('changed in another tab')
    expect(card(other, 'Gamma').locator('.library-folder-tag')).to_have_text(FOLDER)
    other.close()
    page.select_option('#library-folder', label=FOLDER)
    page.click('#library-new')
    page.click('#start-slides')
    expect(page.locator('#deck-name')).to_have_value('Untitled presentation')
    expect(page.locator('#view-slides')).to_have_attribute('aria-pressed', 'true')
    expect(page.locator('#story-list .story-row')).to_have_count(1)
    open_library(page)
    expect(card(page, 'Untitled presentation').locator('.library-folder-tag')).to_have_text(FOLDER)
    print('PASS Prevent competing moves from reverting a folder and create a deck in the selected folder')


def touch(page):
    page.tap('#file-toggle')
    page.tap('#open-library')
    expect(page.locator('#library-search')).not_to_be_focused()
    page.tap('.library-star')
    expect(page.locator('.library-star')).to_have_attribute('aria-pressed', 'true')
    page.tap('#library-favorites')
    page.tap('.library-card [data-action=move]')
    page.fill('.library-card form input', 'Meetings')
    page.tap('.library-card form button[type=submit]')
    expect(page.locator('.library-folder-tag')).to_have_text('Meetings')
    page.tap('#library-dialog [aria-label="Close library"]')
    expect(page.locator('#library-dialog')).not_to_be_visible()
    print('PASS Use touch controls offline without opening the keyboard on entry')


def offline_editor(context, errors):
    context.set_default_timeout(6000)
    context.on('page', lambda p: p.on('pageerror', lambda e: errors.append(str(e)[:250])))
    if URL.startswith('file:'):
        context.set_offline(True)
    editor = context.new_page()
    editor.goto(URL)
    expect(editor.locator('#offline-state')).to_contain_text(
        'Offline editor' if URL.startswith('file:') else 'Ready offline', timeout=15000)
    context.set_offline(True)
    editor.reload()
    return editor


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        errors = []
        with browser.new_context() as context:
            editor = offline_editor(context, errors)
            cross_tab(editor, context)
            filters(editor)
            persistence(editor)
            narrow(editor)
            folder_conflict(editor, context)
        with browser.new_context(is_mobile=True, has_touch=True, viewport={'width': 360, 'height': 740}) as phone:
            touch(offline_editor(phone, errors))
        assert not errors, errors
        browser.close()
