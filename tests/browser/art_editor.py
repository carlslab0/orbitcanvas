"""Regression checks for the illustration editor in a served or portable Orbit."""
import argparse
from playwright.sync_api import expect, sync_playwright


def prepare(page):
    page.evaluate("""async () => {
      const portable = !!document.querySelector('template#portable-help');
      const module = path => import(portable ? 'orbit/' + path : './' + path + '.js');
      const { editArt } = await module('zoom/art-editor');
      const { parseDeck } = await module('core/model');
      const { categories, illustration } = await module('zoom/catalog');
      const messages = [], changes = [];
      const make = body => ({
        type:'image', src:'data:image/svg+xml;base64,' + btoa(
          '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200" viewBox="0 0 300 200">' +
          body + '</svg>'),
        id:'drawing', x:0, y:0, w:300, h:200
      });
      const open = item => editArt({item, apply: patch => changes.push(patch), notify: s => messages.push(s)});
      const fixture = make('<g transform="translate(30 20) scale(0.8)">' +
        '<rect width="100" height="80" fill="#ff8822"/><circle cx="200" cy="50" r="44" fill="#ff8822"/>' +
        '</g><ellipse cx="145" cy="154" rx="50" ry="25" fill="#264155"/>');
      window.artTest = { open, make, fixture, messages, changes, categories, illustration, parseDeck };
    }""")


def change(input_node, value):
    input_node.evaluate("""(node, value) => {
        node.value = value;
        node.dispatchEvent(new Event('input'));
        node.dispatchEvent(new Event('change'));
    }""", value)


def edit(page):
    page.evaluate("() => { artTest.open(artTest.fixture); }")
    pad = page.locator('#art-pad')
    rect = page.locator('#art-host rect')
    circle = page.locator('#art-host circle')
    before = rect.bounding_box()
    rect.click()
    change(page.locator('#art-part-colors input').first, '#225599')
    expect(rect).to_have_attribute('fill', '#225599')
    expect(circle).to_have_attribute('fill', '#ff8822')
    page.click('#art-undo')
    expect(rect).to_have_attribute('fill', '#ff8822')
    page.click('#art-redo')
    page.click('#art-reset')
    expect(rect).to_have_attribute('fill', '#ff8822')
    change(page.locator('#art-colors input').first, '#6677ff')
    for part in (rect, circle):
        expect(part).to_have_attribute('fill', '#6677ff')
    page.click('#art-group')
    page.click('#art-hide')
    expect(rect).to_be_hidden()
    page.click('#art-restore')
    expect(rect).to_be_visible()
    x, y = before['x'] + before['width']/2, before['y'] + before['height']/2
    page.mouse.move(x, y)
    page.mouse.down()
    page.mouse.move(x+18, y+5, steps=4)
    page.mouse.up()
    assert abs(rect.bounding_box()['x'] - before['x'] - 18) < .02
    pad.press('Shift+ArrowLeft')
    assert abs(rect.bounding_box()['x'] - before['x'] - 8) < .02
    change(page.locator('#art-size'), '120')
    assert abs(rect.bounding_box()['width'] - before['width']*1.2) < .02
    change(page.locator('#art-rotate'), '45')
    page.click('#art-larger')
    expect(page.locator('#art-fit')).to_have_text('150%')
    page.click('#art-fit')
    page.click('[data-art-style=lagoon]')
    lagoon = rect.get_attribute('fill')
    assert lagoon != '#6677ff'
    page.click('[data-art-style=meadow]')
    page.click('[data-art-style=lagoon]')
    expect(rect).to_have_attribute('fill', lagoon)
    page.keyboard.press('Control+z')
    expect(rect).to_have_attribute('fill', '#6677ff')
    page.keyboard.press('Control+Shift+z')
    expect(rect).to_have_attribute('fill', lagoon)
    transform = rect.get_attribute('transform')
    assert transform.startswith('matrix(')
    page.click('#art-apply')
    expect(page.locator('#art-editor')).to_have_count(0)
    assert page.evaluate("""() => {
      const {changes, fixture, open, parseDeck} = artTest;
      if (changes.length !== 1) return false;
      const frame = {free:true, id:'free', items:[{...fixture, ...changes[0]}]};
      const saved = parseDeck(JSON.stringify({version:8,title:'SVG',frames:[frame],story:[]}));
      const image = saved.frames[0].items[0];
      open(image);
      return image.src === changes[0].src && image.src !== fixture.src;
    }""")
    expect(rect).to_have_attribute('transform', transform)
    page.click('[data-art-style=sunset]')
    page.click('#art-cancel')
    expect(page.locator('#art-editor')).to_have_count(0)
    assert page.evaluate('artTest.changes.length') == 1


def mobile(page):
    page.set_viewport_size({'width': 375, 'height': 720})
    count = page.evaluate("""async () => {
        const {categories, illustration, open} = artTest;
        const card = categories.flatMap(group => group.cards)
            .find(card => card.parts.length > 1);
        open(await illustration(card, 'de'));
        return card.parts.length;
    }""")
    expect(page.locator('#art-editor')).to_be_visible()
    layers = page.locator('#art-layers button')
    expect(layers).to_have_count(count)
    page.locator('#art-layers img').evaluate_all('images => Promise.all(images.map(img => img.decode()))')
    layers.first.click()
    expect(layers.first).to_have_attribute('aria-pressed', 'true')
    page.keyboard.press('ArrowRight')
    expect(page.locator('#art-apply')).to_be_enabled()
    page.click('#art-undo')
    expect(page.locator('#art-apply')).to_be_disabled()
    page.click('#art-hide')
    expect(layers.first).to_be_disabled()
    page.click('#art-restore')
    expect(layers.first).to_be_enabled()
    page.click('#art-next')
    expect(page.locator('#art-part-tools')).to_be_visible()
    assert page.locator('#art-editor').evaluate("""d =>
      [...d.querySelectorAll('.art-body,.art-inspector,.art-footer')].every(e => e.scrollWidth <= e.clientWidth+1)""")
    page.click('#art-hide')
    page.click('#art-undo')
    page.click('#art-cancel')
    expect(page.locator('#art-editor')).to_have_count(0)


def static_shapes_only(page):
    assert page.evaluate("""() => {
      const {open, make, messages} = artTest;
      const unsupported = ['<image href="https://example.invalid/x"/>', '<script/>',
        '<foreignObject/>', '<style/>', '<animate/>', '<path onload="void 0"/>',
        '<path fill="url(https://example.invalid/p.svg)"/>', '<g style="display:block"/>'];
      unsupported.forEach(markup => open(make('<circle r="20"/>' + markup)));
      return messages.length === unsupported.length && !document.getElementById('art-editor');
    }""")


def placed_illustration(page):
    """Exercise the actual library, inspector and project history together."""
    page.click('#illustrations')
    page.click('#art-library [data-category="05"]')
    page.locator('#art-library .iz-motif').first.click()

    def reopen():
        page.click('#edit-illustration')
        page.click('#art-next')
        return page.locator('#art-part-colors input').first.input_value()

    original = reopen()
    page.click('[data-art-style=lagoon]')
    page.click('#art-apply')
    expect(page.locator('#art-editor')).to_have_count(0)
    edited = reopen()
    assert edited != original
    page.click('#art-cancel')
    page.keyboard.press('Control+z')
    assert reopen() == original
    page.click('#art-cancel')
    page.keyboard.press('Control+Shift+z')
    assert reopen() == edited
    page.click('#art-cancel')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url', nargs='?', default='http://127.0.0.1:3000/')
    parser.add_argument('--chromium')
    args = parser.parse_args()
    with sync_playwright() as pw, pw.chromium.launch(executable_path=args.chromium) as browser:
        page = browser.new_page(locale='de-DE', viewport={'width': 1366, 'height': 768})
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.set_default_timeout(6000)
        page.goto(args.url)
        prepare(page)
        edit(page)
        placed_illustration(page)
        mobile(page)
        static_shapes_only(page)
        assert not errors, errors[:2]
        print('PASS illustration editing, undo, SVG round trip, mobile controls and static shape validation')
