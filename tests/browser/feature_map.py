"""Explore Orbit's feature map without changing the open presentation."""
import argparse

from playwright.sync_api import expect, sync_playwright
from frame_sets import download


def check_graph(graph):
    expect(graph).to_be_visible()
    expect(graph.locator('[data-topic]')).to_have_count(8)
    expect(graph.locator('[data-tool]')).to_have_count(40)
    clipped = graph.evaluate("""svg => {
        const bounds = svg.getBoundingClientRect();
        return [...svg.querySelectorAll('text')].filter(node => {
            const box = node.getBoundingClientRect();
            return !box.width || box.left < bounds.left - 1 || box.right > bounds.right + 1 ||
                   box.top < bounds.top - 1 || box.bottom > bounds.bottom + 1;
        }).map(node => node.textContent);
    }""")
    assert not clipped, clipped


def exercise(browser, url):
    for locale, heading, illustration in [
        ('en-US', 'Feature map', 'Visuals · Illustration library'),
        ('de-DE', 'Funktionskarte', 'Grafiken · Motivbibliothek'),
    ]:
        with browser.new_context(locale=locale, viewport=dict(width=1366, height=860),
                                 reduced_motion='reduce') as context:
            page = context.new_page()
            page.set_default_timeout(10000)
            errors = []
            page.on('pageerror', lambda error: errors.append(str(error)))
            page.goto(url + '?tool=feature-map')
            panel = page.locator('#feature-map')
            graph = panel.locator('svg.feature-graph')
            tree = panel.locator('.fm-tree')
            search = panel.locator('input')
            caption = panel.locator('footer strong')
            launch = panel.locator('footer button')
            expect(panel.locator('h2')).to_have_text(heading)
            check_graph(graph)
            expect(tree).to_be_hidden()
            page.keyboard.press('Escape')
            expect(panel).to_have_count(0)
            original = download(page)

            page.click('#file-toggle')
            page.click('#open-feature-map')
            motif = graph.locator('[data-tool=visuals-0]')
            motif.click()
            expect(caption).to_have_text(illustration)
            expect(panel.locator('footer p')).to_contain_text('179')
            expect(motif).to_have_attribute('aria-pressed', 'true')
            # The sample deck has no editable zoom scenes.
            graph.locator('[data-tool=zoom-4]').click()
            expect(launch).to_be_hidden()
            search.fill('no-such-tool-871')
            expect(graph.locator('[aria-pressed=true]')).to_have_count(0)
            expect(launch).to_be_hidden()
            expect(panel.locator('#fm-count')).to_have_text('0 Treffer' if locale == 'de-DE' else '0 results')
            search.fill('MOTIVBIBLIOTHEK')
            expect(caption).to_have_text(illustration)
            expect(graph.locator('[data-tool][tabindex="0"]')).to_have_count(1)
            search.press('Enter')
            expect(motif).to_be_focused()
            page.keyboard.press('Enter')
            expect(launch).to_be_focused()
            page.keyboard.press('Enter')
            expect(panel).to_have_count(0)
            expect(page.locator('#art-library')).to_be_visible()
            page.click('#art-library .iz-close')

            page.keyboard.press('/')
            finder = page.locator('#editor-search-query')
            finder.fill(heading)
            finder.press('Enter')
            expect(panel).to_be_visible()
            search.fill('vortrag kurzen')
            expect(graph.locator('[data-tool=ai-4]')).to_have_attribute('aria-pressed', 'true')
            page.set_viewport_size(dict(width=390, height=844))
            expect(graph).to_be_hidden()
            expect(tree).to_be_visible()
            expect(tree.locator('[data-tool=ai-4]')).to_have_attribute('aria-pressed', 'true')
            search.fill('no-such-tool-871')
            expect(tree.locator('button:visible')).to_have_count(0)
            search.clear()
            expect(tree.locator('button:visible')).to_have_count(40)
            tree.locator('[data-tool=visuals-0]').click()
            expect(caption).to_have_text(illustration)
            assert panel.evaluate('p => p.scrollWidth <= p.clientWidth + 1')
            panel.locator('header button').click()
            expect(panel).to_have_count(0)
            assert download(page) == original
            assert not errors, errors[:2]
            print('PASS Feature map, keyboard, responsive layout, tool launch and unchanged deck', locale)

    with browser.new_context(locale='de-DE', viewport=dict(width=390, height=844),
                             has_touch=True, reduced_motion='reduce') as context:
        page = context.new_page()
        page.goto(url)
        expect(page.locator('#file-toggle')).to_be_enabled()
        page.tap('#file-toggle')
        page.tap('#open-feature-map')
        panel = page.locator('#feature-map')
        panel.locator('input').fill('illustration library')
        panel.locator('.fm-tree [data-tool=visuals-0]').tap()
        expect(panel.locator('footer strong')).to_contain_text('Motivbibliothek')
        panel.locator('footer button').tap()
        expect(page.locator('#art-library')).to_be_visible()
        print('PASS Feature map touch navigation')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url', nargs='?', default='http://127.0.0.1:3000/')
    parser.add_argument('--chromium')
    args = parser.parse_args()
    with sync_playwright() as pw, pw.chromium.launch(executable_path=args.chromium) as browser:
        exercise(browser, args.url)
