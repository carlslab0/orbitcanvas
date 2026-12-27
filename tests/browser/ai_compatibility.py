"""Local AI capability notices and the account-free outline fallback."""
import argparse
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


# Never start an actual model. The same browser can offer either, both or
# neither of the models depending on language, hardware and the local cache.
CAPABILITIES = """([native, gpu]) => {
  window.modelStarts ??= 0;
  Object.defineProperty(window, 'LanguageModel', {configurable:true, value:native && {
    availability:async () => native,
    create() { window.modelStarts++; throw Error('unexpected model download'); }
  }});
  Object.defineProperty(navigator, 'gpu', {configurable:true, value:gpu && {
    requestAdapter:async () => ({
      features:new Set(gpu === 'weak' ? [] : ['shader-f16']),
      limits:{maxComputeWorkgroupStorageSize:32768, maxStorageBuffersPerShaderStage:10}
    })
  }});
  Object.defineProperty(window, 'caches', {configurable:true, value:{
    match:async () => gpu === 'cached' ? new Response('cached') : undefined
  }});
}"""


def local_models(page, german):
    notice = page.locator('#ai-local-help')
    support = page.locator('#ai-support')
    next_button = page.locator('#ai-next')
    warning = 'Browser nicht verfügbar' if german else 'unavailable in this browser'
    page.click('#welcome-dismiss')
    page.click('#open-ai')
    page.fill('#ai-text', 'A week in Berlin')
    expect(notice).to_be_hidden()
    page.click('#ai-providers > summary')
    page.click('label:has(input[name=ai-mode][value=device])')

    # First exercise the real browser, including Firefox without any overrides.
    expect(support).to_be_visible()
    expect(support).not_to_have_text('Browser wird geprüft…' if german else 'Checking this browser…')
    if page.evaluate('() => !window.LanguageModel?.availability && !navigator.gpu') or next_button.is_disabled():
        expect(support).to_contain_text(warning)
        expect(notice).to_be_visible()
        expect(next_button).to_be_disabled()
    else:
        expect(notice).to_be_hidden()
    print('PASS Real browser:', support.inner_text())

    def probe(native=None, gpu=None):
        page.evaluate(CAPABILITIES, [native, gpu])
        # Changing the requested output language triggers a fresh probe.
        page.select_option('#ai-language', 'es' if page.input_value('#ai-language') == 'fr' else 'fr')

    probe()
    expect(support).to_contain_text(warning)
    expect(notice).to_contain_text('ohne Konto' if german else 'without an account')
    expect(notice).to_contain_text(page.locator('#ai-from-outline strong').inner_text())
    expect(next_button).to_be_disabled()
    expect(page.locator('#ai-scope')).to_be_hidden()
    expect(page.locator('#ai-device')).to_be_in_viewport(ratio=0.99)
    details = notice.locator('summary')
    details.press('Enter')
    expect(page.locator('#ai-native-reason')).to_contain_text('fehlt die Prompt API' if german else 'lacks the Prompt API')
    expect(page.locator('#ai-gpu-reason')).to_contain_text('Hardwarebeschleunigung' if german else 'hardware acceleration')
    assert page.locator('#ai-scroll').evaluate('e => e.scrollWidth <= e.clientWidth + 1')
    details.press('Enter')

    for native, gpu, engine, message in (
        ('downloadable', None, 'native', 'mehrere GB' if german else 'several GB'),
        ('downloading', 'weak', 'native', 'lädt das Modell' if german else 'is downloading'),
        ('available', None, 'native', 'Lokale KI ist bereit' if german else 'AI is ready'),
        ('unavailable', 'download', 'gpu', '297 MB'),
        (None, 'cached', 'gpu', 'gespeichert' if german else 'is cached'),
    ):
        probe(native, gpu)
        expect(support).to_contain_text(message)
        expect(support).to_contain_text('Qwen' if engine == 'gpu' else 'Gemini Nano')
        expect(page.locator('#ai-engine')).to_have_value(engine)
        expect(page.locator('#ai-engine-row')).to_be_hidden()
        expect(next_button).to_be_enabled()
        expect(notice).to_be_hidden()
        expect(page.locator('#ai-scope')).to_be_visible()

    probe('available', 'download')
    expect(page.locator('#ai-engine-row')).to_be_visible()
    expect(page.locator('#ai-engine')).to_have_value('native')
    page.select_option('#ai-engine', 'gpu')
    expect(support).to_contain_text('297 MB')
    expect(notice).to_be_hidden()
    probe('unavailable', 'weak')
    expect(support).to_contain_text(warning)
    expect(next_button).to_be_disabled()
    page.click('#ai-from-outline')
    page.click('#ai-load-sample')
    page.click('#ai-next')
    expect(page.locator('#ai-preview .frame')).to_be_visible()
    expect(page.locator('#ai-account-bar')).to_be_hidden()
    assert page.evaluate('window.modelStarts') == 0


def exercise(browser, url):
    for locale, width, height in (('de-DE', 390, 844), ('en-US', 1280, 720)):
        with browser.new_context(locale=locale, viewport=dict(width=width, height=height)) as context:
            page = context.new_page()
            page.set_default_timeout(6000)
            page.goto(url)
            expect(page.locator('#welcome')).to_be_visible()
            external = []
            origin = urlsplit(url).netloc

            def check_origin(request):
                dest = urlsplit(request.url)
                if dest.scheme in ('http', 'https') and dest.netloc != origin:
                    external.append(dest.netloc)

            context.on('request', check_origin)
            context.set_offline(True)
            local_models(page, locale.startswith('de'))
            assert not external, external
            print('PASS Local AI availability, download states and offline preview', locale, width)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url', nargs='?', default='http://127.0.0.1:3000/')
    parser.add_argument('--browser', choices=('chromium', 'firefox', 'webkit'), default='chromium')
    parser.add_argument('--chromium')
    args = parser.parse_args()
    with sync_playwright() as pw:
        executable = args.chromium if args.browser == 'chromium' else None
        with getattr(pw, args.browser).launch(executable_path=executable) as browser:
            exercise(browser, args.url)
