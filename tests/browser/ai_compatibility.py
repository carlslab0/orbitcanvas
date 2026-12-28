"""Local AI capability notices and the account-free outline fallback."""
import argparse

from playwright.sync_api import expect, sync_playwright


# Only after checking the actual browser, simulate limits independently of
# the browser brand. No device, model or inference worker needs to be started.
CAPABILITIES = """([native, gpu, cpu, ram]) => {
  window.modelStarts ??= 0;
  Object.defineProperty(window, 'LanguageModel', {configurable:true, value:native && {
    availability:async () => native,
    create() { window.modelStarts++; throw Error('unexpected model download'); }
  }});
  Object.defineProperty(navigator, 'gpu', {configurable:true, value:gpu && {
    requestAdapter:async () => ({
      features:new Set(gpu === 'no-f16' ? [] : ['shader-f16']),
      limits:{
        maxComputeWorkgroupStorageSize:gpu === '16k' ? 16384 : 32768,
        maxStorageBuffersPerShaderStage:gpu === 'few-buffers' ? 8 : 10,
        maxBufferSize:256 * 1024**2, maxStorageBufferBindingSize:128 * 1024**2
      }
    })
  }});
  Object.defineProperty(window, 'caches', {configurable:true, value:{
    keys:async () => [],
    match:async (url,{cacheName}) => gpu === 'cached' && cacheName.includes('webllm')
      ? new Response('cached') : undefined
  }});
  Object.defineProperty(navigator, 'deviceMemory', {configurable:true, value:ram});
  navigator.storage.estimate = async () => ({quota:2 * 1024**3, usage:0});
  WebAssembly.validate = () => cpu;
}"""


def local_models(page, german):
    notice = page.locator('#ai-local-help')
    support = page.locator('#ai-support')
    engine = page.locator('#ai-engine')
    next_button = page.locator('#ai-next')
    checking = 'Browser wird geprüft…' if german else 'Checking this browser…'
    page.click('#welcome-dismiss')
    page.click('#open-ai')
    page.fill('#ai-text', 'A week in Berlin')
    expect(page.locator('input[name=ai-mode][value=device]')).to_be_checked()
    expect(page.locator('#ai-cloud')).to_be_hidden()
    expect(notice).to_be_hidden()

    # Real hardware, storage and WebAssembly support, including Firefox in CI.
    expect(support).to_be_visible()
    expect(support).not_to_have_text(checking)
    expect(engine).to_be_visible()
    if engine.is_enabled():
        expect(engine.locator('option:checked')).to_be_enabled()
        expect(next_button).to_be_enabled()
    else:
        expect(next_button).to_be_disabled()
    print('PASS Real browser', engine.input_value(), support.inner_text())

    def probe(native=None, gpu=None, cpu=True, ram=8):
        page.evaluate(CAPABILITIES, [native, gpu, cpu, ram])
        # Changing the requested output language triggers a fresh probe.
        page.select_option('#ai-language', 'es' if page.input_value('#ai-language') == 'fr' else 'fr')
        expect(support).not_to_have_text(checking)

    probe(ram=2)
    expect(engine).to_have_value('smollm')
    probe()
    expect(engine).to_have_value('qwen-cpu')
    runtime = page.locator('#ai-runtime-kind')
    expect(runtime).to_contain_text('CPU')
    expect(runtime).to_contain_text('WebAssembly')
    expect(page.locator('#ai-remove-model')).to_be_hidden()
    expect(engine.locator('option[value=smollm]')).to_be_enabled()
    expect(engine.locator('option[value=qwen-cpu]')).to_be_enabled()
    expect(support).to_contain_text('CPU-Modus' if german else 'CPU mode')
    expect(support).to_contain_text('Hugging Face')
    expect(next_button).to_have_text('Modell herunterladen' if german else 'Download model')
    expect(page.locator('#ai-device')).to_be_in_viewport(ratio=0.99)
    manager = page.locator('#ai-model-manager > summary')
    manager.press('Enter')
    details = notice.locator('summary')
    details.press('Enter')
    expect(page.locator('#ai-native-reason')).to_contain_text('fehlt die Prompt API' if german else 'lacks the Prompt API')
    reason = page.locator('#ai-gpu-reason')
    values = page.locator('#ai-gpu-values')
    expect(reason).to_contain_text('Hardwarebeschleunigung' if german else 'hardware acceleration')
    expect(page.locator('#ai-choose-gguf')).to_be_enabled()
    for gpu, message, value in (
        ('no-f16', 'shader-f16', 'shader-f16 ×'),
        ('16k', '32 KiB', '16 / 32 KiB'),
        ('few-buffers', '10', '8 / 10'),
    ):
        probe(gpu=gpu)
        expect(reason).to_contain_text(message)
        expect(values).to_contain_text(value)
        expect(engine.locator('option[value=gpu]')).to_be_disabled()
        expect(engine.locator('option:checked')).to_contain_text('CPU')
        expect(next_button).to_be_enabled()
    probe(gpu='download')
    expect(engine).to_have_value('gpu')
    for value in ('shader-f16 ✓', '32 / 32 KiB', '10 / 10', '256 / 256 MiB', '128 / 128 MiB'):
        expect(values).to_contain_text(value)
    assert page.locator('#ai-scroll').evaluate('e => e.scrollWidth <= e.clientWidth + 1')
    details.press('Enter')
    manager.press('Enter')

    for native, gpu, selected, message in (
        ('downloadable', None, 'native', 'mehrere GB' if german else 'several GB'),
        ('downloading', 'no-f16', 'native', 'lädt das Modell' if german else 'is downloading'),
        ('available', None, 'native', 'Lokale KI ist bereit' if german else 'AI is ready'),
        ('unavailable', 'download', 'gpu', '297 MB'),
        (None, 'cached', 'gpu', 'gespeichert' if german else 'is cached'),
    ):
        probe(native, gpu)
        expect(support).to_contain_text(message)
        expect(engine.locator('option:checked')).to_contain_text('Qwen' if selected == 'gpu' else 'Gemini Nano')
        expect(engine).to_have_value(selected)
        expect(runtime).to_contain_text('WebGPU' if selected == 'gpu' else 'Chrome')
        expect(next_button).to_be_enabled()
        expect(page.locator('#ai-scope')).to_be_visible()

    probe('available', 'download')
    expect(engine).to_have_value('native')
    engine.select_option('gpu')
    expect(support).to_contain_text('297 MB')
    engine.select_option('smollm')
    expect(support).to_contain_text('110 MB')
    engine.select_option('qwen-cpu')
    expect(support).to_contain_text('500 MB')

    # With all runtimes disabled the guide still leads to a local outline.
    probe(cpu=False)
    expect(engine).to_be_disabled()
    expect(next_button).to_be_disabled()
    expect(page.locator('#ai-scope')).to_be_hidden()
    expect(support).to_contain_text('Browser nicht verfügbar' if german else 'unavailable in this browser')
    expect(support).to_contain_text('WebAssembly')
    manager.press('Enter')
    expect(page.locator('#ai-choose-gguf')).to_be_disabled()
    details.press('Enter')
    expect(page.locator('#ai-cpu-reason')).to_contain_text('WebAssembly')
    expect(notice).to_contain_text('ohne Konto' if german else 'without an account')
    expect(notice).to_contain_text(page.locator('#ai-from-outline strong').inner_text())
    page.click('#ai-from-outline')
    page.click('#ai-load-sample')
    page.click('#ai-next')
    expect(page.locator('#ai-preview .frame')).to_be_visible()
    expect(page.locator('#ai-account-bar')).to_be_hidden()
    assert page.evaluate('window.modelStarts') == 0


def exercise(browser, url):
    for locale, width, height in (('de-DE', 390, 844), ('en-US', 1280, 720)):
        with browser.new_context(locale=locale, viewport=dict(width=width, height=height),
                                 service_workers='block') as context:
            page = context.new_page()
            page.set_default_timeout(6000)
            page.goto(url)
            expect(page.locator('#welcome')).to_be_visible()
            requests = []
            context.on('request', lambda request: requests.append(request.url))
            context.set_offline(True)
            local_models(page, locale.startswith('de'))
            assert not requests, requests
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
