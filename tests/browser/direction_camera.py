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


def localized_time(browser, url):
    with browser.new_context(locale='de-DE', service_workers='block', reduced_motion='no-preference',
                             viewport=dict(width=375, height=730)) as context:
        mock = mock_openrouter(context, url)
        page = context.new_page()
        page.on('pageerror', lambda error: mock.errors.append(str(error)))
        page.goto(url)
        expect(page.locator('#open-ai')).to_be_enabled()
        context.set_offline(True)
        page.click('#open-ai')
        sample(page)
        page.select_option('#ai-delivery', 'zoom')
        page.select_option('#ai-pace', 'brisk')
        page.select_option('#ai-motion', 'Subtle')
        page.click('#ai-tour-panel > summary')
        page.check('#ai-wide-chapters')
        timing = page.locator('#ai-tour-time')
        expect(timing).to_contain_text('2 zusätzliche Stationen · 1,5 s Kamerafahrt')
        expect(timing).to_contain_text('2 Rückfahrten · je 0,7 s (745 ms)')
        expect(timing).to_contain_text('Redezeit und Pausen sind hier nicht eingerechnet.')
        page.check('#ai-closeups')
        expect(timing).to_contain_text('4 zusätzliche Stationen · 2,6 s Kamerafahrt')
        expect(timing).to_contain_text('2 Detailansichten · je 0,6 s (555 ms)')
        assert timing.evaluate('n=>n.scrollWidth<=n.clientWidth+1')
        page.uncheck('#ai-closeups')
        page.fill('#ai-result', '# Ankunft\nAussteigen')
        expect(timing).to_contain_text('0 zusätzliche Stationen · 0,0 s Kamerafahrt')
        expect(timing).to_contain_text('Für eine Rückfahrt muss ein Kapitel mindestens zwei Folien enthalten.')
        assert not mock.requests and not mock.auth and not mock.exchanges and not mock.errors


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
        # A one-line caption can fall below the minimum close-up height on
        # systems with narrower fonts. Give the text target room to wrap.
        caption = 'The driver hangs her cap beside the route map and waves to the last passenger.'
        outline = sample(page).replace('The driver hangs her cap beside the route map.', caption)
        page.fill('#ai-result', outline)
        page.select_option('#ai-delivery', 'zoom')
        page.click('#ai-tour-panel > summary')
        toggle = page.locator('#ai-preview-closeup')
        expect(toggle).to_be_hidden()
        timing = page.locator('#ai-tour-time')
        expect(timing).to_be_hidden()
        speech = page.locator('#ai-speech-time').inner_text()
        page.check('#ai-closeups')
        buttons = page.locator('#ai-tour-choices button')
        expect(buttons).to_have_count(2)
        info = page.locator('#ai-tour-info')
        page.select_option('#ai-pace', 'brisk')
        page.select_option('#ai-motion', 'Subtle')
        expect(info).to_contain_text('555 ms')
        expect(timing).to_contain_text('2 extra stops · 1.1 s of camera travel')
        page.select_option('#ai-motion', 'Cinematic')
        page.select_option('#ai-pace', 'slow')
        expect(info).to_contain_text('1168 ms')
        page.check('#ai-wide-chapters')
        expect(timing).to_contain_text('4 extra stops · 5.5 s of camera travel')
        expect(timing).to_contain_text('2 pullbacks · 1.6 s each')
        expect(page.locator('#ai-speech-time')).to_have_text(speech)
        page.uncheck('#ai-wide-chapters')
        expect(timing).to_contain_text('2 extra stops · 2.3 s of camera travel')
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
        expect(timing).to_contain_text('3 extra stops · 3.5 s of camera travel')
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

        # Pick the text object explicitly, even when the chapter suggested artwork.
        choices = page.locator('#ai-tour-choices label').all_text_contents()
        selected = page.locator('#ai-tour-choices label:has(input:checked)')
        target = '3. ' + caption
        assert target in choices, (choices, selected.all_text_contents())
        for label in selected.all_text_contents():
            if label not in ('1. The last tram', target):
                page.get_by_label(label, exact=True).uncheck()
        page.get_by_label(target, exact=True).check()
        expect(selected).to_have_text(['1. The last tram', target])
        page.get_by_role('button', name='Preview close-up on slide 3 · ' + caption).click()
        expect(page.locator('#ai-slide-index')).to_have_text('Slide 3 of 5')
        expect(toggle).to_have_attribute('aria-pressed', 'true')
        ratio = zoom(page)
        assert ratio >= 1.05
        page.set_viewport_size(dict(width=375, height=730))
        page.wait_for_function("""caption => {
            const panel = document.querySelector('#ai-preview');
            const box = panel.getBoundingClientRect();
            const item = [...panel.querySelectorAll('.item-text')].find(
                node => node.textContent === caption).getBoundingClientRect();
            return Math.abs(item.x + item.width / 2 - box.x - box.width / 2) < 1 &&
                   Math.abs(item.y + item.height / 2 - box.y - box.height / 2) < 1;
        }""", arg=caption)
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
            expect(timing).to_be_hidden()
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
        page.uncheck('#ai-closeups')
        page.check('#ai-wide-chapters')
        page.fill('#ai-result', '# Arrival\nTravel\n# Departure\nReturn')
        expect(timing).to_contain_text('0 extra stops · 0.0 s of camera travel')
        expect(timing).to_contain_text('A pullback needs at least two slides in one chapter.')
        expect(page.locator('#ai-tour-summary')).to_be_empty()
        page.fill('#ai-result', '# Arrival\nTravel\nWalk\n# Departure\nReturn')
        expect(timing).to_contain_text('1 extra stop · 1.6 s of camera travel')
        expect(timing).to_contain_text('1 pullback')
        page.fill('#ai-result', '# Empty chapter')
        expect(timing).to_be_hidden()
        page.fill('#ai-result', outline)
        expect(timing).to_contain_text('2 extra stops')
        assert not mock.requests and not mock.auth and not mock.exchanges
        assert not mock.errors, mock.errors
    localized_time(browser, url)
    print('PASS Offline close-up crops, keyboard jumps, localized travel timing, reduced motion and mobile resizing')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url', nargs='?', default='http://127.0.0.1:3000/')
    parser.add_argument('--executable')
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=args.executable)
        exercise(browser, args.url)
        browser.close()
