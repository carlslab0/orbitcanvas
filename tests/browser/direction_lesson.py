"""Play the new direct demo, reuse its template and inspect the offline export."""
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import expect
from chapters import save
from endurance import export


def play(page, url):
    page.goto(url)
    progress = page.locator('#presentation-progress')
    expect(progress).to_have_text('1 / 9')
    for index in range(2, 10):
        # A first press can reveal a build on the current slide.
        for _ in range(4):
            page.keyboard.press('ArrowRight')
            page.wait_for_timeout(75)
            if progress.inner_text() == f'{index} / 9':
                break
        expect(progress).to_have_text(f'{index} / 9')


def exercise(browser, url, output=None):
    with browser.new_context(locale='de-DE', service_workers='block', reduced_motion='reduce',
                             viewport=dict(width=1280, height=800)) as context, TemporaryDirectory() as work:
        context.set_default_timeout(7000)
        errors = []
        context.on('weberror', lambda event: errors.append(str(event.error)))
        page = context.new_page()
        play(page, url + '?demo=water-cycle')
        page.goto(url + '?demo=water-cycle')
        page.locator('.presentation .item-text', has_text='Verdunstung').first.click()
        expect(page.locator('#presentation-progress')).to_have_text('4 / 9')
        page.goto(url + '?template=water-cycle')
        expect(page.locator('#template-title')).to_have_text('Wo ist die Pfütze geblieben?')
        context.set_offline(True)
        page.click('#template-next')
        expect(page.locator('#template-position')).to_contain_text('2 / 9')
        page.click('#template-use')
        expect(page.locator('#deck-name')).to_have_value('Wo ist die Pfütze geblieben?')
        deck = save(page)
        assert len(deck['frames']) == 7
        assert 'Vermutungen' in deck['story'][1]['children'][0]['notes']
        html = export(page, 'html', Path(output or work) / 'Wasserkreislauf.html')
        assert b'Vermutungen' not in html
        if output:
            export(page, 'deck', Path(output) / 'Wasserkreislauf.orbit')
        assert not errors, errors
        print('PASS Nine-stop German demo, editable water lesson, notes and offline HTML export')
