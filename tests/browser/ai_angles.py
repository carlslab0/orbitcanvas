"""Check the suggested story against the manual prompt without contacting a model."""
import argparse

from playwright.sync_api import expect, sync_playwright

from ai_cloud import mock_openrouter
from ai_editor import load
from ai_history import enable_history, history
from publish import fixture


def handoff(page, narrative, count):
    beats = page.locator('#ai-beats li')
    expect(beats).to_have_count(count)
    sequence = beats.all_inner_texts()
    assert len(set(sequence)) == count and all(sequence)
    angle = page.locator('#ai-story-angle').inner_text()
    assert angle.startswith('Focus on ')
    brief = page.input_value('#ai-text')
    page.click('#ai-next')
    expect(page.locator('#ai-handoff')).to_be_visible()
    prompt = page.input_value('#ai-clipboard')
    cue = page.locator('#ai-visual-thread').inner_text()
    assert cue.startswith('Suggested visual · ')
    assert cue.split(' · ')[1].removesuffix(' Name a specific subject in your brief.') in prompt
    assert brief in prompt and f'Build exactly {count} slides' in prompt
    assert f'Story ({narrative}), one idea per slide in order: ' + ' → '.join(sequence) + '.' in prompt
    assert 'Where supported, ' + angle.lower() + '.' in prompt
    page.click('#ai-back')
    # The next attempt has a fresh angle, even when the approach stays fixed.
    expect(page.locator('#ai-story-angle')).to_be_visible()
    expect(page.locator('#ai-story-angle')).not_to_have_text(angle)
    expect(beats).not_to_have_text(sequence)


def english(page):
    page.click('#ai-creative-details summary')
    page.click('#ai-create-colors summary')
    page.locator('#ai-create-colors [data-theme="Harbor"]').press('Enter')
    expect(page.locator('#ai-create-theme')).to_have_value('Harbor')
    page.click('#ai-creative-reset')
    expect(page.locator('#ai-create-colors [aria-pressed=true]')).to_have_attribute('data-theme', 'auto')
    page.click('#ai-creative-details summary')
    page.fill('#ai-text', 'Pitch a community garden.')
    page.click('#ai-story-outline > summary')
    beats = page.locator('#ai-beats li')
    expect(beats).to_have_count(5)
    for _ in range(3):
        if beats.first.inner_text() == 'name the opportunity':
            break
        page.click('#ai-change-angle')
    expect(beats.first).to_have_text('name the opportunity')
    page.select_option('#ai-count', '3')
    expect(beats).to_have_text(['name the opportunity', 'propose a change', 'ask for a decision'])
    assert not history(page)
    handoff(page, 'pitch', 3)

    page.fill('#ai-text', 'Run a workshop on planting seeds.')
    page.select_option('#ai-count', '5')
    handoff(page, 'workshop', 5)

    page.select_option('#ai-create-narrative', 'journey')
    page.select_option('#ai-count', '8')
    expect(beats).to_have_count(8)
    previous = beats.all_inner_texts()
    angle = page.locator('#ai-story-angle')
    before = angle.inner_text()
    page.click('#ai-change-angle')
    expect(angle).not_to_have_text(before)
    expect(beats).not_to_have_text(previous)
    expect(page.locator('#ai-create-narrative')).to_have_value('journey')
    handoff(page, 'journey', 8)

    page.click('#ai-mix')
    narrative = page.input_value('#ai-create-narrative')
    assert narrative not in ('auto', 'journey')
    expect(beats.first).not_to_have_text(previous[0])
    handoff(page, narrative, 8)


def german(page):
    page.fill('#ai-text', 'Erkläre die Entstehung der Jahreszeiten.')
    page.select_option('#ai-count', '3')
    summary = page.locator('#ai-story-outline > summary')
    expect(summary).to_have_text('Erzählverlauf')
    summary.click()
    cue = page.locator('#ai-visual-thread')
    expect(cue).to_contain_text('Beobachtung')
    page.fill('#ai-text', 'Nur Text, keine Bilder')
    expect(cue).to_be_hidden()
    page.fill('#ai-text', 'Erkläre die Entstehung der Jahreszeiten.')
    expect(cue).to_be_visible()
    expect(page.locator('#ai-change-angle')).to_have_text('Andere Perspektive ausprobieren')
    for _ in range(3):
        if page.locator('#ai-beats li').first.inner_text() == 'Ein konkretes Rätsel stellen':
            break
        page.click('#ai-change-angle')
    expect(page.locator('#ai-beats li')).to_have_text([
        'Ein konkretes Rätsel stellen', 'Die Funktionsweise zeigen', 'Das Rätsel lösen'])
    angles = {
        'Fokus auf eine überraschende Eigenschaft': 'one surprising property',
        'Fokus auf ein häufiges Missverständnis': 'a common misunderstanding',
        'Fokus auf eine praktische Anwendung': 'a practical application',
    }
    angle = page.locator('#ai-story-angle')
    before = angle.inner_text()
    assert before in angles
    page.set_viewport_size(dict(width=375, height=730))
    expect(page.locator('#ai-customize #ai-creative')).to_be_visible()
    page.click('#ai-change-angle')
    expect(angle).not_to_have_text(before)
    page.click('#ai-angles summary')
    choices = page.locator('#ai-angles button')
    expect(choices).to_have_count(3)
    for i, label in enumerate(angles):
        choice = choices.nth(i)
        choice.press('Enter')
        expect(choice).to_be_focused()
        expect(choice).to_have_attribute('aria-pressed', 'true')
        expect(angle).to_have_text(label)
        beats = page.locator('#ai-beats li').all_inner_texts()
        expect(choice.locator('span')).to_have_text(beats[0] + ' → ' + beats[-1])
    choices.nth(1).press('Space')
    focus = angles[angle.inner_text()]
    for selector in ('#orbit-ai', '#ai-scroll', '#ai-story-outline', '#ai-beats'):
        assert page.locator(selector).evaluate('n => n.scrollWidth <= n.clientWidth + 1'), selector
    assert not history(page)
    page.click('#ai-next')
    expect(page.locator('#ai-handoff')).to_be_visible()
    prompt = page.input_value('#ai-clipboard')
    assert 'question a familiar assumption → explain the overlooked distinction → correct the original assumption' in prompt
    assert f'Where supported, focus on {focus}.' in prompt


def check_motion(page):
    page.emulate_media(reduced_motion='no-preference')
    page.select_option('#ai-count', '3')
    page.select_option('#ai-formats', 'zoom')
    for instruction in ['No animations.', 'Use fade on every slide.']:
        page.fill('#ai-text', 'A trip on the tram. ' + instruction)
        page.click('#ai-next')
        expect(page.locator('#ai-handoff')).to_be_visible()
        page.fill('#ai-paste', 'Board | At the platform.\nSee | Outside the window.\nArrive | After dark.')
        page.click('#ai-next')
        expect(page.locator('#ai-review')).to_be_visible()
        if instruction.startswith('No'):
            expect(page.locator('#ai-motion')).to_have_value('None')
            expect(page.locator('#ai-play')).to_be_disabled()
            expect(page.locator('#ai-move')).to_have_value('cut')
            page.select_option('#ai-motion', 'Subtle')
            expect(page.locator('#ai-animation')).to_be_enabled()
        else:
            for index in range(3):
                if index:
                    page.click('#ai-forward')
                expect(page.locator('#ai-animation')).to_have_value('fade')
        page.click('#ai-back')
        page.click('#ai-back')


def exercise(browser, url):
    for locale, check in [('en-US', english), ('de-DE', german)]:
        with browser.new_context(locale=locale, service_workers='block', reduced_motion='reduce',
                                 viewport=dict(width=1366, height=820)) as context:
            context.set_default_timeout(6500)
            mock = mock_openrouter(context, url)
            page = context.new_page()
            page.on('pageerror', lambda error: mock.errors.append(str(error)))
            page.goto(url)
            load(page, fixture())
            context.set_offline(True)
            page.click('#open-ai')
            enable_history(page)
            page.click('#ai-providers > summary')
            page.check('#ai-manual')
            page.click('#ai-customize > summary')
            check(page)
            if locale == 'en-US':
                check_motion(page)
            assert not mock.requests and not mock.auth and not mock.exchanges
            assert not mock.errors, mock.errors
            print('PASS', locale, 'story outline, angle changes and manual prompt')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url', nargs='?', default='http://127.0.0.1:3000/')
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        exercise(browser, args.url)
        browser.close()
