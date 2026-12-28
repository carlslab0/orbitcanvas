"""Infinite Zoom in the static site or a separately served portable editor."""
import argparse
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import expect, sync_playwright
import json


def editor(browser, url, errors):
    page = browser.new_page(locale='de-DE', viewport={'width':1366,'height':845}, reduced_motion='reduce')
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(url)
    expect(page.locator('#file-toggle')).to_be_enabled()
    return page


def download(page, selector, target):
    page.locator('#file-toggle').click()
    with page.expect_download() as save:
        page.locator(selector).click()
    save.value.save_as(target)


def pick(page, term, key):
    page.locator('#iz-search').fill(term)
    card = page.locator('.iz-motif').first
    expect(card).to_have_attribute('data-art-key', key)
    card.click()


def exercise(browser, url, directory):
    errors = []
    page = editor(browser, url, errors)
    page.click('#templates')
    expect(page.locator('.tpl-use')).to_have_count(10)
    page.click('#template-infinitezoom')
    expect(page.locator('.tpl-use')).to_have_count(9)
    page.click('#template-close')
    page.click('#illustrations')
    expect(page.locator('#art-library [role=status]')).to_have_text('179 Motive')
    page.fill('#iz-search', 'Biene')
    page.locator('.iz-fav').first.click()
    page.click('[data-category=favorites]')
    expect(page.locator('.iz-motif')).to_have_count(1)
    page.click('[data-category=diagrams]')
    expect(page.locator('.iz-motif')).to_have_count(16)
    page.click('[data-art-key=diagram-process]')
    page.click('#edit-diagram')
    page.locator('#diagram-labels textarea').first.fill('Start')
    page.click('#diagram-apply')
    expect(page.locator('#world .item-text').filter(has_text='Start')).to_have_count(1)
    page.click('#undo')
    expect(page.locator('#world .item-text').filter(has_text='Start')).to_have_count(0)
    page.click('#illustrations')
    page.click('[data-category=favorites]')
    page.click('.iz-motif')
    page.click('#zoom-from-image')
    expect(page.locator('#zb-title')).to_have_value('Biene')
    page.click('#zb-close')

    page.click('#infinite-zoom')
    page.locator('.tpl-use').first.click()
    expect(page.locator('#story-count')).to_have_text('8')
    page.click('#story-scenes')
    page.locator('#zs-texts textarea').first.fill('Verwerfen')
    page.click('#zs-cancel')
    page.click('#edit-scenes')
    expect(page.locator('#zs-texts textarea').first).not_to_have_value('Verwerfen')
    page.locator('#zs-texts textarea').first.fill('Unsere Erde')
    page.fill('#zs-notes','private-note-17')
    page.click('#zs-next')
    page.click('#zs-extend')
    pick(page, 'Erde', '01-a01-23')
    expect(page.locator('#zs-index option')).to_have_count(9)
    page.click('#zs-change')
    pick(page, 'Biene', '05-a05-10')
    expect(page.locator('#zs-name')).to_have_text('Biene')
    image = page.locator('#zs-art [aria-pressed=true]')
    item_id = image.get_attribute('data-id')
    original = image.locator('img').get_attribute('src')
    page.click('#zs-edit')
    page.click('[data-art-style=lagoon]')
    page.click('#art-apply')
    expect(page.locator('#art-editor')).to_have_count(0)
    edited = image.locator('img').get_attribute('src')
    assert edited != original
    box = page.locator('#zoom-scenes .tpl-screen').bounding_box()
    x,y = box['x'] + .72 * box['width'], box['y'] + .4 * box['height']
    page.mouse.move(x, y)
    page.mouse.down()
    page.mouse.move(x - 15, y + 20, steps=3)
    page.mouse.up()
    dx = int(page.input_value('#zs-dx'))
    assert dx < 0
    page.fill('#zs-title','Die Biene')
    page.locator('#zs-texts textarea').first.fill('Die Biene')
    page.click('#zs-apply')
    expect(page.locator('#story-count')).to_have_text('9')
    page.click('#undo')
    expect(page.locator('#story-count')).to_have_text('8')
    page.click('#redo')
    expect(page.locator('#story-count')).to_have_text('9')
    path = directory / 'probe.orbit'
    download(page, '#export-deck', path)
    deck = json.loads(path.read_text(encoding='utf-8'))
    assert len(deck['story']) == 9
    assert next(i for i in deck['frames'][0]['items'] if i['id'] == item_id)['src'] == edited
    assert next(p for p in deck['story'][2]['poses'] if p['itemId'] == item_id)['dx'] == dx
    page.context.close()

    page = editor(browser, url, errors)
    page.set_input_files('#import-file', path)
    expect(page.locator('#story-count')).to_have_text('9')
    page.click('#story-scenes')
    expect(page.locator('#zs-texts textarea').first).to_have_value('Unsere Erde')
    expect(page.locator('#zs-notes')).to_have_value('private-note-17')
    page.select_option('#zs-index', '2')
    expect(page.locator('#zs-title')).to_have_value('Die Biene')
    expect(page.locator('#zs-dx')).to_have_value(str(dx))
    assert page.locator('#zs-art [aria-pressed=true] img').get_attribute('src') == edited
    page.click('#zs-cancel')
    page.click('#present')
    for n in range(1,10):
        if n > 1:
            page.keyboard.press('ArrowRight')
        expect(page.locator('#presentation-progress')).to_have_text(f'{n} / 9')
    page.keyboard.press('Escape')
    html = directory / 'talk.html'
    download(page, '#export-html', html)
    source = html.read_text(encoding='utf-8')
    assert 'private-note-17' not in source
    audience = browser.new_page(reduced_motion='reduce')
    audience.on('pageerror', lambda error: errors.append(str(error)))
    audience.set_content(source)
    for n in range(1,10):
        if n > 1:
            audience.keyboard.press('ArrowRight')
        expect(audience.locator('#presentation-progress')).to_have_text(f'{n} / 9')
    audience.close()

    page.click('#infinite-zoom')
    page.click('#template-start-zoom')
    page.click('#zb-own')
    pick(page,'Biene','05-a05-10')
    page.click('#zb-add')
    pick(page,'Erde','01-a01-23')
    page.fill('#zb-project','Bienen auf der Erde')
    page.select_option('#zb-duration','3000')
    page.click('#zb-create')
    expect(page.locator('#story-count')).to_have_text('2')
    page.reload()
    expect(page.locator('#deck-name')).to_have_value('Bienen auf der Erde')
    expect(page.locator('#story-count')).to_have_text('2')
    page.click('#story-scenes')
    page.click('#zs-next')
    expect(page.locator('#zs-duration')).to_have_value('3000')
    page.context.close()
    assert not errors, errors
    print('PASS templates, favorites, diagram, builder, motion, SVG, reimport, 9-stop playback and audience export')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url', nargs='?', default='http://127.0.0.1:3000/')
    parser.add_argument('--chromium')
    args = parser.parse_args()
    with TemporaryDirectory() as work, sync_playwright() as pw, pw.chromium.launch(executable_path=args.chromium) as browser:
        exercise(browser, args.url, Path(work))
