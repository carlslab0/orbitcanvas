"""Check static camera crops in the offline draft review."""
import argparse

from playwright.sync_api import expect, sync_playwright

from ai_cloud import mock_openrouter
from ai_looks import sample


def zoom(page):
    return page.locator('#ai-preview').evaluate("""panel => {
        const frame = panel.querySelector('.frame');
        return frame.getBoundingClientRect().width / panel.clientWidth;
    }""")


def exercise(browser, url):
    with browser.new_context(locale='en-US', service_workers='block', reduced_motion='no-preference',
                             viewport=dict(width=1366, height=820)) as context:
        context.set_default_timeout(6500)
        mock = mock_openrouter(context, url)
        page = context.new_page()
        page.on('pageerror', lambda error: mock.errors.append(str(error)))
        page.goto(url)
        expect(page.locator('#open-ai')).to_be_enabled()
        context.set_offline(True)
        page.click('#open-ai')
        outline = sample(page)
        page.select_option('#ai-delivery', 'zoom')
        page.click('#ai-tour-panel > summary')
        toggle = page.locator('#ai-preview-closeup')
        expect(toggle).to_be_hidden()
        page.check('#ai-closeups')
        buttons = page.locator('#ai-tour-choices button')
        expect(buttons).to_have_count(2)
        info = page.locator('#ai-tour-info')
        page.select_option('#ai-pace', 'brisk')
        page.select_option('#ai-motion', 'Subtle')
        expect(info).to_contain_text('555 ms')
        page.select_option('#ai-motion', 'Cinematic')
        page.select_option('#ai-pace', 'slow')
        expect(info).to_contain_text('1168 ms')
        expect(toggle).to_contain_text('The last tram')
        expect(toggle).to_have_attribute('aria-pressed', 'false')
        assert abs(zoom(page) - 1) < .001

        # A partial entrance must not hide objects in the static region.
        page.click('#ai-play')
        toggle.focus()
        toggle.press('Enter')
        expect(toggle).to_be_focused()
        expect(toggle).to_have_attribute('aria-pressed', 'true')
        expect(page.locator('#ai-preview .effect-hidden')).to_have_count(0)
        assert zoom(page) >= 1.05
        assert not page.locator('#ai-preview').evaluate('n=>n.getAnimations({subtree:true}).length')
        toggle.press('Space')
        assert abs(zoom(page) - 1) < .001
        toggle.click()
        page.click('#ai-play')
        expect(toggle).to_have_attribute('aria-pressed', 'false')
        assert abs(zoom(page) - 1) < .001

        # A manually added stop must behave just like a suggested one.
        page.click('#ai-forward')
        expect(toggle).to_be_hidden()
        second = page.get_by_label('2. Window seat', exact=True)
        second.check()
        expect(buttons).to_have_count(3)
        expect(toggle).to_contain_text('Window seat')
        page.click('#ai-prev')
        second.focus()
        page.keyboard.press('Tab')
        manual = page.get_by_role('button', name='Preview close-up on slide 2 · Window seat')
        expect(manual).to_be_focused()
        manual.press('Enter')
        expect(toggle).to_be_focused()
        expect(toggle).to_have_attribute('aria-pressed', 'true')
        expect(page.locator('#ai-slide-index')).to_have_text('Slide 2 of 5')
        expect(second).to_be_checked()
        assert zoom(page) >= 1.05
        second.uncheck()
        expect(buttons).to_have_count(2)
        expect(toggle).to_be_hidden()
        assert abs(zoom(page) - 1) < .001

        # This object is a text item. Its box should stay centred on resize.
        page.click('#ai-forward')
        toggle.click()
        ratio = zoom(page)
        assert ratio >= 1.05
        page.set_viewport_size(dict(width=375, height=730))
        page.wait_for_function("""() => {
            const panel = document.querySelector('#ai-preview');
            const box = panel.getBoundingClientRect();
            const item = [...panel.querySelectorAll('.item-text')].find(
                node => node.textContent.includes('The driver hangs')).getBoundingClientRect();
            return Math.abs(item.x + item.width / 2 - box.x - box.width / 2) < 1 &&
                   Math.abs(item.y + item.height / 2 - box.y - box.height / 2) < 1;
        }""")
        assert abs(zoom(page) - ratio) < .001
        for selector in ('#orbit-ai', '#ai-scroll', '#ai-workbench', '#ai-slide-review', '#ai-preview-closeup',
                         '#ai-tour-panel', '#ai-tour-choices'):
            assert page.locator(selector).evaluate('n=>n.scrollWidth<=n.clientWidth+1'), selector
        # A change in system motion preference must not animate the jump.
        page.emulate_media(reduced_motion='reduce')
        buttons.first.focus()
        buttons.first.press('Space')
        expect(toggle).to_be_focused()
        expect(toggle).to_be_in_viewport()
        expect(page.locator('#ai-preview')).to_be_in_viewport(ratio=.99)
        expect(toggle).to_have_attribute('aria-pressed', 'true')
        expect(page.locator('#ai-slide-index')).to_have_text('Slide 1 of 5')
        assert zoom(page) >= 1.05
        assert not page.locator('#ai-preview').evaluate('n=>n.getAnimations({subtree:true}).length')
        for field, value, restore in [('motion', 'None', 'Cinematic'), ('delivery', 'slides', 'zoom')]:
            page.select_option('#ai-' + field, value)
            expect(toggle).to_be_hidden()
            expect(buttons).to_have_count(0)
            assert abs(zoom(page) - 1) < .001
            page.select_option('#ai-' + field, restore)
            expect(buttons).to_have_count(2)
            expect(toggle).to_have_attribute('aria-pressed', 'false')
            toggle.click()
        page.click('#ai-play-draft')
        expect(toggle).to_be_hidden()
        expect(page.locator('#ai-draft-position')).to_contain_text('of 8')
        page.click('#ai-play-draft')
        expect(toggle).to_have_attribute('aria-pressed', 'false')
        expect(page.locator('#ai-result')).to_have_value(outline)
        assert not mock.requests and not mock.auth and not mock.exchanges
        assert not mock.errors, mock.errors
        print('PASS Offline close-up crops, keyboard jumps, travel timing, reduced motion and mobile resizing')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url', nargs='?', default='http://127.0.0.1:3000/')
    parser.add_argument('--executable')
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=args.executable)
        exercise(browser, args.url)
        browser.close()
