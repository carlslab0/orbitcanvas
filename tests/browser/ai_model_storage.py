"""Exercise Orbit's model manager using local files, IndexedDB and Cache Storage."""
import argparse
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


def open_manager(page):
    page.click('#open-ai')
    page.click('#ai-model-manager > summary')
    expect(page.locator('#ai-engine')).to_be_enabled()
    expect(page.locator('#ai-model-space')).to_contain_text('Stored by Orbit AI')


def import_file(page, name, data):
    with page.expect_file_chooser() as picker:
        page.click('#ai-choose-gguf')
    chooser = picker.value
    assert chooser.element.get_attribute('id') == 'ai-gguf'
    chooser.set_files(dict(name=name, mimeType='application/octet-stream', buffer=data))


def confirmation(button, *, accept):
    questions = []

    def answer(dialog):
        questions.append((dialog.type, dialog.message))
        if accept:
            dialog.accept()
        else:
            dialog.dismiss()

    button.page.once('dialog', answer)
    button.press('Enter')
    assert len(questions) == 1 and questions[0][0] == 'confirm', questions
    if not accept:
        expect(button).to_be_focused()
    return questions[0][1]


def seed_caches(page):
    # Current and older revisions in the real caches. These tiny placeholders
    # exercise storage management only. No inference or download is started.
    page.evaluate("""async () => {
      const {gpuAssets} = await import('./ai/ai-webgpu.js');
      const {cpuAssets} = await import('./ai/ai-cpu.js');
      const obsolete = [
        ['orbit-wllama-v0', cpuAssets[0][1]],
        ['webllm/model', gpuAssets.at(-1)[1].replace(/[a-f0-9]{40}/, 'a'.repeat(40))]
      ];
      const unrelated = [
        ['webllm/model', 'https://example.org/another-model.bin'],
        ['orbit-webllm', 'https://example.org/index.js'],
        ['unrelated', gpuAssets[0][1]]
      ];
      window.fixtures = {gpu:gpuAssets, cpu:cpuAssets, obsolete, unrelated};
      for (const [name, url] of Object.values(fixtures).flat())
        await (await caches.open(name)).put(url, new Response('test'));
    }""")


def check_caches(page, remaining):
    actual = page.evaluate("""async () => {
      const groups = {};
      for (const [key, entries] of Object.entries(fixtures)) {
        groups[key] = [];
        for (const [cacheName, url] of entries)
          groups[key].push(await (await caches.match(url,{cacheName}))?.text());
      }
      return groups;
    }""")
    for group, values in actual.items():
        assert values == ['test' if group in remaining else None] * len(values), (group, values)


def exercise(browser, url):
    from ai_cpu import tiny_model

    with browser.new_context(locale='en-US', service_workers='block', reduced_motion='reduce') as context:
        unexpected = []
        origin = urlsplit(url).netloc

        def intercept(route):
            if urlsplit(route.request.url).netloc != origin or context_offline:
                unexpected.append(route.request.url)
                return route.abort()
            route.continue_()

        context_offline = False
        context.route('**/*', intercept)
        page = context.new_page()
        page.set_default_timeout(7000)
        # A browser that lost GPU support must still be able to reclaim space.
        page.add_init_script("""Object.defineProperty(navigator,'gpu',{value:undefined});
                                Object.defineProperty(window,'LanguageModel',{value:undefined});""")
        page.goto(url)
        page.click('#welcome-dismiss')
        context_offline = True
        context.set_offline(True)
        open_manager(page)
        items = page.locator('#ai-local-model-list')
        space = page.locator('#ai-model-space')
        keep = page.locator('#ai-store-gguf')
        selected = page.locator('#ai-engine option:checked')
        expect(keep).not_to_be_checked()
        page.fill('#ai-text', 'Keep this private')
        question = confirmation(items.get_by_role('button', name='Download', exact=True).first, accept=False)
        assert 'Hugging Face' in question and 'jsDelivr' in question and 'Keep this private' not in question
        import_file(page, 'invalid.gguf', bytes(64))
        expect(page.locator('#ai-error')).to_contain_text('GGUF')
        expect(items).not_to_contain_text('invalid.gguf')

        data = tiny_model()
        import_file(page, 'temporary.gguf', data)
        expect(selected).to_contain_text('temporary.gguf')
        expect(items).to_contain_text('This tab only')
        direct = page.locator('#ai-remove-model')
        expect(direct).to_have_text('Close file')
        assert 'temporary.gguf' in confirmation(direct, accept=False)
        expect(space).to_contain_text('· 0 B')
        question = confirmation(items.get_by_role('button', name='Download runtime'), accept=False)
        assert 'jsDelivr' in question and 'Hugging Face' not in question
        expect(page.locator('#ai-text')).to_have_value('Keep this private')
        keep.check()
        import_file(page, 'private.gguf', data)
        expect(selected).to_contain_text('private.gguf')
        expect(direct).to_have_text('Delete model')
        expect(items).to_contain_text('Saved locally')
        expect(space).not_to_contain_text('· 0 B')
        assert '.gguf' not in page.evaluate('JSON.stringify([localStorage,sessionStorage])')

        # Serve only the local editor again. Read the file size back from IndexedDB.
        context_offline = False
        context.set_offline(False)
        page.reload()
        expect(page.locator('#open-ai')).to_be_enabled()
        context_offline = True
        context.set_offline(True)
        seed_caches(page)
        open_manager(page)
        expect(items).not_to_contain_text('temporary.gguf')
        expect(selected).to_contain_text('private.gguf')
        assert page.evaluate("""async () => {
          const {modelFiles, getModel} = await import('./ai/ai-model-files.js');
          const {rows} = await modelFiles();
          return rows.length === 1 && (await getModel(rows[0].id)).size;
        }""") == len(data)
        print('PASS Tab-only GGUF, opt-in file storage and reopening without a download')

        cleanup = items.get_by_role('button', name='Clean up', exact=True)
        confirmation(cleanup, accept=True)
        expect(cleanup).to_have_count(0)
        check_caches(page, {'gpu', 'cpu', 'unrelated'})
        remove_gpu = items.get_by_role('button', name='Remove Qwen2.5 0.5B · WebGPU')
        confirmation(remove_gpu, accept=True)
        expect(remove_gpu).to_have_count(0)
        check_caches(page, {'cpu', 'unrelated'})

        # A partial GPU download and a runtime without any GGUF are reclaimable.
        page.evaluate("""async () => {
          const [name, url] = fixtures.gpu[0];
          await (await caches.open(name)).put(url,new Response('test'));
        }""")
        remove_file = items.get_by_role('button', name='Remove private.gguf')
        assert 'private.gguf' in confirmation(remove_file, accept=False)
        expect(remove_file).to_be_visible()
        assert 'from this browser' in confirmation(direct, accept=True)
        expect(items).not_to_contain_text('private.gguf')
        expect(direct).to_be_hidden()
        expect(items).to_contain_text('Incomplete')
        confirmation(cleanup, accept=True)
        expect(cleanup).to_have_count(0)
        expect(space).to_contain_text('· 0 B')
        check_caches(page, {'unrelated'})
        assert not unexpected, unexpected
        print('PASS Removed stale, incomplete and unused files while keeping unrelated caches offline')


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
