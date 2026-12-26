"""Opt-in public catalog check from a fresh localhost page. No key or generation."""
import argparse
from playwright.sync_api import sync_playwright
from ai_cloud import ROOT


def exercise(browser):
    context = browser.new_context(service_workers='block')
    local = 'http://localhost:8790/'
    remote = 'https://openrouter.ai/api/v1/models'
    seen = []

    def intercept(route):
        req = route.request
        if req.url == local:
            return route.fulfill(content_type='text/html', body='<!doctype html><title>Catalog check</title>')
        if req.url == local + 'ai/ai-cloud.js':
            return route.fulfill(path=ROOT / 'web/ai/ai-cloud.js')
        if req.url == remote and req.method == 'GET' and not seen:
            assert not {'cookie', 'referer', 'authorization'}.intersection(req.headers)
            seen.append(req.url)
            return route.continue_()
        return route.abort()

    context.route('**/*', intercept)
    page = context.new_page()
    page.on('requestfailed', lambda req: print('Request failed', req.failure))
    page.goto(local)
    info = page.evaluate("""async () => {
      const { cloudModels, CLOUD_MODEL_ID } = await import('./ai/ai-cloud.js');
      const models = await cloudModels();
      return {count: models.length, default: models.find(m => m.id === CLOUD_MODEL_ID),
              providers: new Set(models.map(m => m.id.split('/')[0])).size};
    }""")
    assert seen == [remote] and info['count'] > 1 and info['default']['price']
    print('PASS Live public OpenRouter catalog', info)
    context.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--engine', choices=['chromium', 'firefox', 'webkit'], default='chromium')
    parser.add_argument('--live', action='store_true', help='Allow a single public GET to OpenRouter')
    args = parser.parse_args()
    if args.live:
        with sync_playwright() as pw:
            browser = getattr(pw, args.engine).launch()
            exercise(browser)
            browser.close()
    else:
        print('SKIP pass --live for one public model listing request.')
