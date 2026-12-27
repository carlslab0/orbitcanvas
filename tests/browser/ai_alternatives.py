"""Compare styles, palettes and individual slide arrangements on an offline draft."""
import argparse

from playwright.sync_api import expect, sync_playwright

from ai_draft_exit import discard
from ai_cloud import mock_openrouter
from ai_editor import load
from ai_history import enable_history, history
from ai_looks import sample
from chapters import save
from publish import fixture


def frames(host):
    # Compare native slide coordinates, independent of each thumbnail's display scale.
    return host.locator('.frame').evaluate_all("""frames => frames.map(frame => ({
        background: frame.style.background,
        text: [...frame.querySelectorAll('.frame-kicker, .frame-title, .item-text')].map(el => el.textContent),
        geometry: [...frame.querySelectorAll('.frame-title, .frame-item')].map(({style}) =>
            [style.left, style.top, style.width, style.height])
    }))""")


def compare(page):
    page.click('#open-ai')
    enable_history(page)
    outline = sample(page)
    page.click('#ai-compare-looks')
    page.click('#ai-all-slides')
    film = page.locator('#ai-filmstrip')
    cards = page.locator('#ai-alternative-list button')
    preview = page.locator('#ai-preview')
    undo = page.locator('#ai-undo-look')
    expect(film.locator('button')).to_have_count(5)
    expect(cards).to_have_count(4)
    expect(undo).to_be_disabled()
    initial = frames(film)
    style = page.input_value('#ai-look')
    theme = page.input_value('#ai-theme')
    assert all(f['text'] == initial[0]['text'] for f in frames(cards))
    page.locator('#ai-alternative-list button[aria-pressed=false]').first.click()
    styled = frames(film)
    expect(page.locator('#ai-look')).not_to_have_value(style)
    assert styled[0]['geometry'] != initial[0]['geometry']
    assert [f['text'] for f in styled] == [f['text'] for f in initial]

    page.click('#ai-compare-mode input[value=theme] + span')
    expect(cards).to_have_count(8)
    palettes = frames(cards)
    assert len({f['background'] for f in palettes}) == 8
    assert all(f['text'] == styled[0]['text'] for f in palettes)
    choice = next(i for i, f in enumerate(palettes) if f['background'] != styled[0]['background'])
    cards.nth(choice).click()
    expect(page.locator('#ai-theme')).not_to_have_value(theme)
    expect(cards.nth(choice)).to_have_attribute('aria-pressed', 'true')
    themed = frames(film)
    assert frames(preview) == [palettes[choice]] == themed[:1]
    assert all(a['background'] != b['background'] and a['text'] == b['text'] for a, b in zip(styled, themed))

    page.click('#ai-compare-mode input[value=slide] + span')
    page.click('#ai-forward')
    expect(page.locator('#ai-slide-index')).to_have_text('Slide 2 of 5')
    variants = frames(cards)
    assert 2 <= cards.count() == len(variants) <= 4
    assert all(f['text'] == themed[1]['text'] for f in variants)
    choice = next(i for i, f in enumerate(variants) if f['geometry'] != themed[1]['geometry'])
    cards.nth(choice).click()
    changed = variants[choice]
    assert frames(preview) == [changed]
    assert frames(film) == [themed[0], changed, *themed[2:]]
    page.click('#ai-prev')
    assert frames(preview) == themed[:1]
    assert all(f['text'] == themed[0]['text'] for f in frames(cards))
    film.locator('button').nth(1).click()
    assert frames(preview) == [changed]
    expect(page.locator('#ai-result')).to_have_value(outline)

    for previous in (themed, styled, initial):
        undo.click()
        assert frames(film) == previous
        assert frames(preview) == [previous[1]]
    expect(undo).to_be_disabled()
    expect(page.locator('#ai-theme')).to_have_value(theme)
    expect(page.locator('#ai-look')).to_have_value(style)
    expect(page.locator('#ai-result')).to_have_value(outline)
    discard(page)


def exercise(browser, url):
    with browser.new_context(locale='en-US', service_workers='block', reduced_motion='no-preference',
                             viewport=dict(width=1366, height=820)) as context:
        context.set_default_timeout(6500)
        mock = mock_openrouter(context, url)
        page = context.new_page()
        page.on('pageerror', lambda error: mock.errors.append(str(error)))
        page.goto(url)
        load(page, fixture())
        original = save(page)
        context.set_offline(True)
        compare(page)
        assert not history(page)
        assert not mock.requests and not mock.auth and not mock.exchanges
        assert not mock.errors, mock.errors
        assert save(page) == original
        print('PASS Offline style, palette and slide comparisons, navigation and undo')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url', nargs='?', default='http://127.0.0.1:3000/')
    parser.add_argument('--engine', choices=['chromium', 'firefox', 'webkit'], default='chromium')
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = getattr(pw, args.engine).launch()
        exercise(browser, args.url)
        browser.close()
