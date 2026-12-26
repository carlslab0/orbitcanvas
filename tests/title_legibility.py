"""Check the sample at presentation size in each engine."""
from pathlib import Path
import argparse
from playwright.sync_api import sync_playwright, expect

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('url')
parser.add_argument('--engine', choices=['chromium','firefox','webkit'], default='chromium')
parser.add_argument('--screens', type=Path)
args = parser.parse_args()
with sync_playwright() as pw:
    browser = getattr(pw, args.engine).launch()
    page = browser.new_page(viewport=dict(width=1280, height=720), reduced_motion='reduce')
    page.goto(args.url)
    page.click('#present')
    for num in range(1, 5):
        expect(page.locator('#presentation-progress')).to_have_text(f'{num} / 4')
        title = page.locator('#presentation-world .frame.is-current .frame-title')
        expect(title).to_be_visible()
        metrics = title.evaluate("""el => {
            const css = getComputedStyle(el), title = el.getBoundingClientRect();
            const subtitle = el.parentElement.querySelector('.frame-subtitle').getBoundingClientRect();
            return [parseFloat(css.letterSpacing) / parseFloat(css.fontSize),
                    el.scrollHeight - el.clientHeight, subtitle.top - title.bottom];
        }""")
        assert metrics[0] >= -.025 and metrics[1] <= 1 and metrics[2] >= 5, (num, metrics)
        if args.screens:
            page.locator('#presentation-world .frame.is-current').screenshot(path=args.screens / f'{args.engine}-{num}.png')
        page.keyboard.press('ArrowRight')
    print('PASS Sample title spacing, line box and subtitle clearance', args.engine)
    browser.close()
