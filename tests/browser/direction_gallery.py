"""Exercise sample selection without a model or network."""
from playwright.sync_api import expect


def exercise(browser, url):
    for locale, width, subject, name, motif in [
        ('de-DE', 375, 'water', 'Wasserkreislauf', 'rain'),
        ('en-US', 1280, 'library', 'Library hours', 'architecture')
    ]:
        with browser.new_context(locale=locale, service_workers='block',
                                 viewport=dict(width=width, height=800)) as context:
            page = context.new_page()
            page.set_default_timeout(5000)
            page.goto(url)
            page.click('#welcome-design')
            context.set_offline(True)
            page.select_option('#ai-sample', subject)
            expect(page.locator('#ai-sample option:checked')).to_have_text(name)
            source = page.locator('#ai-source')
            preview = source.get_attribute('placeholder')
            expect(source).to_have_value('')
            assert page.locator('#ai-scroll').evaluate('e => e.scrollWidth <= e.clientWidth+1')
            page.locator('#ai-load-sample').press('Enter')
            expect(source).to_have_value(preview)
            expect(page.locator('#ai-samples')).to_be_hidden()
            edited = preview + '\nMy own ending'
            source.fill(edited)
            source.evaluate('e => e.setSelectionRange(6, 9)')
            page.locator('#ai-references > summary').press('Enter')
            references = page.locator('#ai-reference-list details')
            expect(references).to_have_count(3)
            references.last.locator('summary').press('Enter')
            expect(references.last.locator('p')).to_be_visible()
            page.locator('#ai-resume-outline').press('Enter')
            expect(source).to_be_focused()
            assert source.evaluate('e => [e.selectionStart,e.selectionEnd]') == [6, 9]
            expect(source).to_have_value(edited)
            source.fill(preview)
            page.click('#ai-offline-colors summary')
            choice = page.locator('#ai-offline-colors [data-theme="Plum"]')
            choice.press('Enter')
            expect(choice).to_have_attribute('aria-pressed', 'true')
            expect(page.locator('#ai-offline-theme')).to_have_value('Plum')
            page.click('#ai-offline-colors [data-theme="auto"]')
            expect(page.locator('#ai-offline-theme')).to_have_value('auto')
            expect(choice).to_have_attribute('aria-pressed', 'false')
            assert page.locator('#ai-scroll').evaluate('e => e.scrollWidth <= e.clientWidth+1')
            choice.click()
            page.click('#ai-next')
            expect(page.locator('#ai-theme')).to_have_value('Plum')
            expect(page.locator('#ai-art')).to_have_value(motif)
            expect(page.locator('#ai-preview .frame')).to_be_visible()
            page.fill('#ai-result', 'Einleitung\n  Ein Beispiel.\nEine Frage\nDanke!\n  Der Versuch beginnt.')
            page.click('#ai-draft-checks summary')
            hints = page.locator('#ai-hint-list button')
            expect(hints).to_have_count(2)
            hints.last.press('Enter')
            expect(page.locator('#ai-result')).to_be_focused()
            page.keyboard.insert_text('Jetzt beginnt der Versuch')
            expect(hints).to_have_count(1)
            print('PASS', locale, subject, motif, 'and a stronger ending')
