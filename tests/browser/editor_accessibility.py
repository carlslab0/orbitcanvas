"""Optional WCAG scans for common editor states using a local axe-core script.

Pass the path to axe.min.js from axe-core 4.10.3. Everything runs in a
disposable browser profile. These checks complement keyboard and touch tests.
"""
import argparse
from pathlib import Path
from playwright.sync_api import expect, sync_playwright


COMMON = {
    'Resume': ['present', 'exit-presentation', 'file-toggle'],
    'Orbit AI': ['open-ai'], 'Editor': [], 'Project menu': ['file-toggle'], 'Templates': ['templates'], 'Board': ['view-storyboard'],
    'Library': ['file-toggle', 'open-library'], 'Find': ['find-tools'],
    'Export': ['open-export'], 'Text': ['add-text'], 'Draw': ['draw-tool'],
    'Shapes': ['shapes-tool'], 'Layers': ['layers-tab'], 'Present': ['present'],
    'New project': ['file-toggle', 'new-deck'],
    'Blank canvas': ['file-toggle', 'new-deck', 'start-canvas'],
    'Blank slide': ['file-toggle', 'new-deck', 'start-slides'],
}
DESKTOP = {
    'Routes': ['manage-routes'],
    'Slides': ['view-slides'], 'Layout gallery': ['layout-gallery'],
    'Chapter planner': ['file-toggle', 'paste-outline'], 'Audience preview': ['check-now', 'preview-audience'],
    'Presenter': ['present', 'presenter-toggle'],
    'Keyboard': ['show-shortcuts'], 'Styles': ['file-toggle', 'deck-styles'],
    'Check': ['file-toggle', 'open-checks'], 'History': ['file-toggle', 'history-open'],
    'Add camera stop': ['draw-view'],
    'Motion': ['animation-tab'], 'Stop': ['stop-tab'], 'Connections': ['connect-tool'],
    'Chart': ['chart-tool'], 'Media': ['media-tool'], 'Background': ['file-toggle', 'canvas-background'],
}


def audit(browser, url, script, mobile, steps):
    size = dict(width=390, height=844) if mobile else dict(width=1400, height=900)
    with browser.new_context(viewport=size, is_mobile=mobile, has_touch=mobile,
                             reduced_motion='reduce') as context:
        page = context.new_page()
        page.set_default_timeout(10000)
        page.goto(url)
        expect(page.locator('#file-toggle')).to_be_enabled()
        if steps == ['layers-tab'] and mobile:
            page.tap('#toggle-story')
        for action in steps:
            (page.tap if mobile else page.click)('#' + action)
        if 'exit-presentation' in steps:
            expect(page.locator('#resume-menu')).to_be_visible()
        page.add_script_tag(path=str(script))
        return page.evaluate("""async () => {
          await document.fonts.ready;
          const result = await axe.run(document, {
            runOnly: {type: 'tag', values: ['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']},
            resultTypes: ['violations']
          });
          return result.violations.flatMap(rule => rule.nodes.map(node =>
            [rule.id, node.target.join(' '), node.failureSummary]));
        }""")


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url')
    parser.add_argument('script', type=Path)
    args = parser.parse_args()
    failures = set()
    count = 0
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        for mobile, checks in [(True, COMMON), (False, COMMON | DESKTOP)]:
            for name, actions in checks.items():
                issues = audit(browser, args.url, args.script.resolve(strict=True), mobile, actions)
                count += 1
                print('Mobile' if mobile else 'Desktop', name, len(issues), 'violations', flush=True)
                for rule, target, info in issues:
                    if (rule, target) not in failures:
                        print(rule, target, info)
                    failures.add((rule, target))
        browser.close()
    assert not failures, failures
    print('PASS No automatic axe violations across', count, 'editor states')
