"""Exercise localized phone controls with touch and keyboard input."""
import argparse

from playwright.sync_api import expect, sync_playwright


def title(page, width):
    name = page.locator('#deck-name')
    assert name.evaluate('el => el.scrollWidth <= el.clientWidth'), (width, name.bounding_box())
    name.tap()
    expect(name).to_be_focused()
    long_name = 'An unusually long presentation title ' * 3
    name.fill(long_name)
    name.press('End')
    page.keyboard.type('!')
    assert name.evaluate('el => el.scrollLeft > 0 && el.scrollLeft + el.clientWidth >= el.scrollWidth - 2')
    name.press('Home')
    page.keyboard.type('A')
    assert name.evaluate('el => el.scrollLeft <= 1')
    name.press('Enter')
    expect(name).to_have_value('A' + long_name + '!')
    assert page.locator('.app-header').evaluate("""header =>
        [...header.querySelectorAll('#file-toggle, .header-actions button, .header-actions a')]
          .filter(el => el.offsetWidth).every(el => {
            const r = el.getBoundingClientRect();
            return r.left >= 0 && r.right <= innerWidth &&
              el.contains(document.elementFromPoint(r.x + r.width/2, r.y + r.height/2));
          })"""), width
    name.fill('Beyond the Horizon')
    name.press('Enter')


def toolbar(page, width, lang):
    page.tap('#add-frame')
    page.tap('#undo')
    for action, label in [('undo', 'Rückgängig'), ('redo', 'Wiederholen')]:
        button = page.locator('#' + action)
        expect(button).to_be_enabled()
        expect(button).to_have_accessible_name(label if lang == 'de' else action.title())
    clipped = page.locator('.app-toolbar button').evaluate_all("""buttons => buttons.filter(button => {
        const label = button.querySelector('span');
        return button.scrollWidth > button.clientWidth + 1 ||
          (label && label.clientWidth > 1 && label.scrollWidth > label.clientWidth + 1);
    }).map(button => button.id)""")
    assert not clipped, (lang, width, clipped)
    page.tap('#redo')


def library(page, width):
    page.tap('#file-toggle')
    page.tap('#open-library')
    card = page.locator('.library-card[aria-current]')
    actions = card.locator('.library-actions button')
    expect(actions).to_have_count(5)
    assert page.locator('#library-list').evaluate('el => el.scrollWidth <= el.clientWidth'), width
    card.locator('.library-star').focus()
    for button in actions.all():
        page.keyboard.press('Tab')
        expect(button).to_be_focused()
        assert button.evaluate("""el => {
            const list = el.closest('#library-list').getBoundingClientRect();
            const r = el.getBoundingClientRect();
            const style = getComputedStyle(el);
            const outline = parseFloat(style.outlineOffset) + parseFloat(style.outlineWidth);
            return r.width >= 38 && r.height >= 40 &&
                r.left - outline >= list.left && r.right + outline <= list.right &&
                r.top - outline >= list.top && r.bottom + outline <= list.bottom &&
                el.contains(document.elementFromPoint(r.x + r.width/2, r.y + r.height/2));
        }"""), (width, button.get_attribute('data-action'))
        button.tap(trial=True)
    page.keyboard.press('Escape')


def exercise(browser, url):
    for lang in ('de', 'en'):
        with browser.new_context(locale=lang, has_touch=True, is_mobile=True,
                                 reduced_motion='reduce') as context:
            page = context.new_page()
            page.set_viewport_size(dict(width=320, height=740))
            page.goto(url)
            expect(page.locator('#file-toggle')).to_be_enabled()
            expect(page.locator('html')).to_have_attribute('lang', lang)
            for width in (320, 360, 390):
                page.set_viewport_size(dict(width=width, height=740))
                title(page, width)
                library(page, width)
            for width in (375, 390, 412, 430, 460):
                page.set_viewport_size(dict(width=width, height=844))
                toolbar(page, width, lang)
            print('PASS', lang, 'phone title, library actions and toolbar labels')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url', nargs='?', default='http://127.0.0.1:3000/')
    parser.add_argument('--chromium')
    args = parser.parse_args()
    with sync_playwright() as pw, pw.chromium.launch(executable_path=args.chromium) as browser:
        exercise(browser, args.url)
