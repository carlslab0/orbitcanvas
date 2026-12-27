"""Compare a short, source-only draft with the original brief, without a provider."""
import json
from playwright.sync_api import expect


def exercise(browser, url):
    brief = ('Pilotprojekt Schulweg: Im April kamen 18 von 30 Kindern zu Fuß, im Mai 24 von 30. '
             'Das sind 6 mehr, eine Ursache ist nicht bekannt. '
             'Schließe mit der Frage „Sollen wir im Juni weiterzählen?“')
    slides = [
        dict(title='April', detail='Im April kamen 18 von 30 Kindern zu Fuß'),
        dict(title='Mai', detail='im Mai 24 von 30.'),
        dict(title='Das sind 6 mehr', detail='eine Ursache ist nicht bekannt.'),
        dict(title='Juni', detail='Sollen wir im Juni weiterzählen?'),
    ]
    with browser.new_context(locale='de-DE', service_workers='block', viewport=dict(width=375, height=814)) as context:
        page = context.new_page()
        page.set_default_timeout(7000)
        page.goto(url)
        page.click('#open-ai')
        context.set_offline(True)
        page.click('#ai-providers > summary')
        page.check('#ai-manual')
        page.fill('#ai-text', brief)
        page.get_by_role('checkbox', name='Nur meine Angaben').check()
        expect(page.locator('#ai-excerpt-help')).to_contain_text('Originalsprache')
        expect(page.locator('#ai-language')).to_be_disabled()
        page.click('#ai-next')
        assert 'verbatim' in page.input_value('#ai-clipboard')
        page.fill('#ai-paste', json.dumps([dict(title='April', detail='Weniger Verkehr')]))
        page.click('#ai-next')
        expect(page.locator('#ai-error')).to_contain_text('stimmt nicht')
        expect(page.locator('#ai-review')).to_be_hidden()
        page.fill('#ai-paste', json.dumps(slides))
        page.click('#ai-next')
        expect(page.locator('#ai-preview .frame')).to_be_visible()
        expect(page.locator('#ai-original-input')).to_have_text(brief)
        expect(page.locator('#ai-check')).to_contain_text('Fakten und Schlussfolgerungen')
        expect(page.locator('#ai-count-warning')).to_contain_text('kürzeren Entwurf')
        expect(page.locator('#ai-count-warning')).to_be_in_viewport()
        expect(page.locator('#ai-original-input')).to_be_in_viewport()
        outline = page.input_value('#ai-result')
        assert all(slide['detail'] in outline for slide in slides)
        assert outline.endswith('Sollen wir im Juni weiterzählen?')
        print('PASS Unsupported claim rejected and shorter source-only draft reviewed offline')
