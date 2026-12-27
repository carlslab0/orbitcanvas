"""Check mixed text formatting in the editor, saved decks and audience HTML."""
from pathlib import Path
import json
import sys
import tempfile

from playwright.sync_api import expect, sync_playwright


def select_text(page, start, end):
    page.locator('#item-text').evaluate(
        '(e, [a,b]) => {e.focus(); e.setSelectionRange(a,b)}', [start, end])


def download(page, folder, kind):
    page.click('#file-toggle')
    with page.expect_download() as save:
        page.click('#export-' + kind)
    path = folder / save.value.suggested_filename
    save.value.save_as(path)
    return path


def exercise(page, folder):
    page.click('#file-toggle')
    page.click('#new-deck')
    page.click('#start-canvas')
    page.click('#add-text')
    page.fill('#inline-text', 'Plan a trip')
    page.press('#inline-text', 'Enter')
    box = page.locator('#viewport .item-text')
    runs = box.locator('span')
    expect(box).to_have_text('Plan a trip')
    box.dblclick()
    page.locator('#inline-text').evaluate('e => e.setSelectionRange(0, 4)')
    page.press('#inline-text', 'Control+b')
    expect(page.locator('#inline-bold')).to_have_attribute('aria-pressed', 'true')
    page.press('#inline-text', 'Shift+Enter')
    page.press('#inline-text', 'Escape')
    expect(box).to_have_text('Plan a trip')
    expect(runs).to_have_count(0)
    box.dblclick()
    page.locator('#inline-text').evaluate('e => e.setSelectionRange(2, 4)')
    page.click('#inline-italic')
    page.press('#inline-text', 'Control+u')
    page.press('#inline-text', 'Enter')
    expect(runs).to_have_text(['an'])
    expect(runs.first).to_have_css('font-style', 'italic')
    expect(runs.first).to_have_css('text-decoration-line', 'underline')
    page.click('#undo')
    expect(runs).to_have_count(0)
    print('PASS Inline toolbar and shortcuts, Escape cancellation and a single undo step')
    select_text(page, 0, 4)
    page.click('#rich-bold')
    expect(runs).to_have_text(['Plan'])
    expect(runs.first).to_have_css('font-weight', '900')
    select_text(page, 2, 6)
    page.press('#item-text', 'Control+i')
    expect(runs).to_have_text(['Pl', 'an', ' a'])
    expect(runs.nth(1)).to_have_css('font-style', 'italic')
    expect(page.locator('#rich-bold')).to_have_attribute('aria-pressed', 'mixed')
    page.press('#item-text', 'Control+i')
    expect(runs).to_have_text(['Plan'])
    select_text(page, 7, 11)
    page.click('#rich-underline')
    page.locator('#rich-color').evaluate("""e => {
        e.value = '#55aa88';
        e.dispatchEvent(new Event('change'));
    }""")
    expect(runs).to_have_text(['Plan', 'trip'])
    expect(runs.last).to_have_css('color', 'rgb(85, 170, 136)')
    page.click('#rich-clear')
    expect(runs).to_have_text(['Plan'])
    page.click('#undo')
    expect(runs).to_have_text(['Plan', 'trip'])
    page.click('#redo')
    expect(runs).to_have_text(['Plan'])
    page.click('#undo')
    expect(runs).to_have_text(['Plan', 'trip'])
    print('PASS Overlapping word styles, keyboard formatting, color, clearing and undo')

    select_text(page, 5, 6)
    page.keyboard.insert_text('the')
    page.press('#item-text', 'Tab')
    expect(box).to_have_text('Plan the trip')
    expect(runs).to_have_text(['Plan', 'trip'])
    box.dblclick()
    page.locator('#inline-text').evaluate('e => e.setSelectionRange(0, 1)')
    page.keyboard.insert_text('We p')
    page.press('#inline-text', 'Enter')
    expect(runs.last).to_have_text('trip')
    select_text(page, 0, 2)
    page.keyboard.press('Control+u')
    expect(runs.first).to_have_text('We')
    page.reload()
    expect(runs.first).to_have_text('We')
    expect(runs.last).to_have_text('trip')
    page.click('#present')
    expect(page.locator('#presentation-world .item-text span').last).to_have_css('color', 'rgb(85, 170, 136)')
    page.click('#exit-presentation')
    data = json.loads(download(page, folder, 'deck').read_text())
    text = data['frames'][0]['items'][0]
    assert text['runs'][-1] == {'start': 12, 'end': 16, 'color': '#55aa88', 'underline': True}
    viewer = page.context.new_page()
    viewer.goto(download(page, folder, 'html').as_uri())
    expect(viewer.locator('.item-text span').last).to_have_text('trip')
    expect(viewer.locator('.item-text span').last).to_have_css('color', 'rgb(85, 170, 136)')
    viewer.close()
    print('PASS Edit using inspector and inline, reload, present and export mixed formatting offline')

    text['text'] = '🌘 <em>Hi</em>'
    text['runs'] = [
        {'start': 1, 'end': 2, 'bold': True},
        {'start': 3, 'end': 100, 'color': '#abcdef" title="oops'},
        {'start': 3, 'end': 100, 'italic': True, 'css': 'display:none'},
        {'start': -1, 'end': 2, 'underline': True},
        {'start': '3', 'end': 4, 'bold': True},
    ]
    page.set_input_files('#import-file', {
        'name': 'styles.orbit.json', 'mimeType': 'application/json',
        'buffer': json.dumps(data).encode(),
    })
    expect(box).to_have_text(text['text'])
    expect(box.locator('em, [title], [style*="display"]')).to_have_count(0)
    expect(runs).to_have_text(['🌘', '<em>Hi</em>'])
    expect(runs.first).to_have_css('font-weight', '900')
    expect(runs.last).to_have_css('font-style', 'italic')
    print('PASS Import treats text literally, preserves surrogate pairs and filters invalid styles')
    box.click()
    page.fill('#item-text', 'aaa')
    select_text(page, 0, 1)
    page.click('#rich-bold')
    select_text(page, 1, 1)
    page.press('#item-text', 'Backspace')
    page.press('#item-text', 'Tab')
    expect(box).to_have_text('aa')
    expect(runs).to_have_count(0)


def main():
    url = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:3000/'
    with sync_playwright() as pw, tempfile.TemporaryDirectory() as temp:
        browser = pw.chromium.launch()
        context = browser.new_context(viewport={'width': 1440, 'height': 900}, reduced_motion='reduce')
        errors = []
        context.on('page', lambda p: p.on('pageerror', lambda e: errors.append(str(e)[:250])))
        if url.startswith('file:'):
            context.set_offline(True)
        page = context.new_page()
        page.set_default_timeout(5000)
        page.goto(url)
        expect(page.locator('#offline-state')).to_contain_text(
            'Offline editor' if url.startswith('file:') else 'Ready offline', timeout=15000)
        context.set_offline(True)
        exercise(page, Path(temp))
        page.close()
        mobile = browser.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True)
        mobile.on('page', lambda p: p.on('pageerror', lambda e: errors.append(str(e)[:250])))
        mobile.set_offline(url.startswith('file:'))
        page = mobile.new_page()
        page.set_default_timeout(5000)
        page.goto(url)
        page.tap('#file-toggle')
        page.tap('#new-deck')
        page.tap('#start-canvas')
        page.tap('#add-text')
        page.fill('#inline-text', 'One bold word')
        page.locator('#inline-text').evaluate('e => e.setSelectionRange(4, 8)')
        page.tap('#inline-bold')
        expect(page.locator('#inline-text')).to_be_focused()
        page.press('#inline-text', 'Enter')
        expect(page.locator('#viewport .item-text span')).to_have_text('bold')
        expect(page.locator('.rich-inline')).to_have_count(0)
        print('PASS Apply a word style by touch on a narrow phone layout')
        assert not errors, errors
        browser.close()


if __name__ == '__main__':
    main()
