"""MCP file exchange in Chromium. Only the picker is stubbed, using an isolated
browser-managed folder so the tests never need permission to access a real disk."""
import json
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import tomllib
from playwright.sync_api import sync_playwright, expect


URL = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:3000/'
PICKER = """
window.showDirectoryPicker = async () => {
    const root = await navigator.storage.getDirectory();
    window.decks = await root.getDirectoryHandle('My decks', {create: true});
    return decks;
};
window.updateFile = async (name, data) => {
    const file = await decks.getFileHandle(name, {create: true});
    const writer = await file.createWritable();
    await writer.write(data);
    await writer.close();
};
window.readFile = async name => (await (await decks.getFileHandle(name)).getFile()).text();
"""


def start(browser, errors, mobile=False):
    context = browser.new_context(viewport={'width': 360, 'height': 740} if mobile else
                                  {'width': 1280, 'height': 850}, is_mobile=mobile, has_touch=mobile)
    context.add_init_script('window.showDirectoryPicker = undefined;' if mobile else PICKER)
    page = context.new_page()
    page.set_default_timeout(4500)
    page.on('pageerror', lambda e: errors.append(str(e)[:250]))
    if URL.startswith('file:'):
        context.set_offline(True)
    page.goto(URL)
    expect(page.locator('#offline-state')).to_contain_text(
        'Offline editor' if URL.startswith('file:') else 'Ready offline', timeout=15000)
    context.set_offline(True)
    page.on('request', lambda request: errors.append(request.url[:100])
            if request.url.startswith(('http:', 'https:')) else None)
    return page


def workspace(page):
    page.click('#file-toggle')
    page.click('#mcp-workspace')
    expect(page.locator('#workspace-dialog')).to_be_visible()


def local_files(page):
    page.click('#stop-tab')
    page.fill('#stop-notes', 'private-field-marker')
    page.press('#stop-notes', 'Tab')
    workspace(page)
    page.click('#workspace-pick')
    expect(page.locator('#workspace-folder')).to_have_text('My decks')
    expect(page.locator('#workspace-list')).to_contain_text('No matching')
    page.fill('#workspace-name', '../other')
    page.click('#workspace-save')
    expect(page.locator('#workspace-status')).to_contain_text('letters')
    page.fill('#workspace-name', 'CoM9')
    page.click('#workspace-save')
    expect(page.locator('#workspace-status')).to_contain_text('device names')
    page.fill('#workspace-name', 'First')
    page.click('#workspace-save')
    expect(page.locator('#workspace-status')).to_contain_text('Saved First.orbit.json')
    expect(page.locator('#workspace-list article')).to_have_count(1)
    original = page.evaluate("readFile('First.orbit.json')")
    assert 'private-field-marker' not in original
    page.check('#workspace-notes')
    page.click('#workspace-save')
    expect(page.locator('#workspace-status')).to_contain_text('taken')
    assert page.evaluate("readFile('First.orbit.json')") == original
    page.fill('#workspace-name', 'Private')
    page.click('#workspace-save')
    expect(page.locator('#workspace-status')).to_contain_text('Saved Private.orbit.json')
    assert 'private-field-marker' in page.evaluate("readFile('Private.orbit.json')")
    expect(page.locator('#workspace-notes')).not_to_be_checked()
    print('PASS Save named copies, exclude notes by default, protect existing files and reject invalid names')

    page.click('#workspace-close')
    page.evaluate("""async () => {
        const deck = JSON.parse(await readFile('First.orbit.json'));
        deck.title = 'Edited through MCP';
        await updateFile('First.orbit.json', JSON.stringify(deck));
        await updateFile('ignored.txt', 'other');
        await updateFile('Broken.orbit.json', '{');
        await updateFile('not a deck.orbit.json', '{}');
    }""")
    workspace(page)
    expect(page.locator('#workspace-list article')).to_have_count(3)
    expect(page.locator('.ws-changed')).to_have_count(1)
    expect(page.locator('#workspace-skipped')).to_contain_text('1 unsupported filename')
    page.get_by_role('button', name='Open copy of Broken.orbit.json').click()
    expect(page.locator('#workspace-status')).to_contain_text('JSON')
    page.get_by_role('button', name='Reload as copy of First.orbit.json').click()
    expect(page.locator('#deck-name')).to_have_value('Edited through MCP')
    page.fill('#deck-name', 'Browser draft')
    page.press('#deck-name', 'Tab')
    assert json.loads(page.evaluate("readFile('First.orbit.json')"))['title'] == 'Edited through MCP'
    page.click('#file-toggle')
    page.click('#open-library')
    expect(page.locator('.library-card')).to_have_count(2)
    page.keyboard.press('Escape')
    workspace(page)
    expect(page.locator('#workspace-list article')).to_have_count(3)
    expect(page.locator('.ws-changed')).to_have_count(0)
    page.check('#workspace-notes')
    page.click('#workspace-disconnect')
    expect(page.locator('#workspace-notes')).not_to_be_checked()
    expect(page.locator('#workspace-save')).to_be_hidden()
    expect(page.locator('#workspace-list article')).to_have_count(0)
    page.evaluate('''() => {
        window.showDirectoryPicker = async () => { throw new DOMException('Denied', 'NotAllowedError'); };
    }''')
    page.click('#workspace-pick')
    expect(page.locator('#workspace-status')).to_contain_text('Folder access is unavailable')
    expect(page.locator('#workspace-download')).to_be_enabled()
    print('PASS Detect changed files, ignore non-decks, reject malformed JSON and reopen a separate project')


def watch_files(page):
    workspace(page)
    page.click('#workspace-pick')
    expect(page.locator('#workspace-list')).to_contain_text('No matching')
    expect(page.locator('#workspace-watch')).not_to_be_checked()
    page.check('#workspace-watch')
    page.fill('#workspace-name', 'Watch')
    page.click('#workspace-save')
    expect(page.locator('#workspace-list article')).to_have_count(1)
    expect(page.locator('#workspace-badge')).to_be_hidden()
    page.click('#workspace-close')
    page.clock.install()
    page.click('#present')
    page.evaluate("""async () => {
        const deck = JSON.parse(await readFile('Watch.orbit.json'));
        deck.title = 'Revised deck';
        deck.frames[0].title = 'New heading <img src=x>';
        deck.story[0].notes = 'hidden-note';
        await updateFile('Watch.orbit.json', JSON.stringify(deck));
        deck.title = 'A new file';
        deck.frames[0].items.push({type: 'image', src: 'https://orbit.invalid/no-fetch.jpg'});
        await updateFile('Fresh.orbit.json', JSON.stringify(deck));
    }""")
    page.clock.fast_forward(6000)
    expect(page.locator('#workspace-badge')).to_be_hidden()
    page.click('#exit-presentation')
    expect(page.locator('#presentation')).to_be_hidden()
    page.clock.fast_forward(6000)
    expect(page.locator('#workspace-badge')).to_have_text('2', timeout=7500)
    expect(page.locator('#deck-name')).to_have_value('Beyond the Horizon')
    workspace(page)
    expect(page.locator('.ws-new')).to_have_text('New file')
    expect(page.locator('.ws-changed')).to_have_text('File changed')
    page.get_by_role('button', name='Review Watch.orbit.json').click()
    review = page.locator('.ws-review:visible')
    for visible in ['Revised deck', '4 frames', '4 stops', 'Beyond the Horizon', 'New heading <img src=x>']:
        expect(review).to_contain_text(visible)
    expect(review.locator('img')).to_have_count(0)
    expect(review).not_to_contain_text('hidden-note')
    page.click('#workspace-list .ws-review button')
    expect(page.locator('#workspace-badge')).to_have_text('1')
    expect(page.locator('#deck-name')).to_have_value('Beyond the Horizon')
    print('PASS Watch while editing, pause while presenting and review new and changed files safely')

    page.get_by_role('button', name='Open copy of Fresh.orbit.json').click()
    page.click('#workspace-images [value=cancel]')
    expect(page.locator('#deck-name')).to_have_value('Beyond the Horizon')
    page.get_by_role('button', name='Open copy of Fresh.orbit.json').click()
    page.click('#workspace-images [value=skip]')
    expect(page.locator('#deck-name')).to_have_value('A new file')
    expect(page.locator('#workspace-badge')).to_be_hidden()
    expect(page.locator('#world img')).to_have_count(0)
    workspace(page)
    page.click('#workspace-disconnect')
    expect(page.locator('#workspace-watch')).not_to_be_checked()
    page.click('#workspace-close')
    page.evaluate("updateFile('Later.orbit.json', '{}')")
    page.clock.fast_forward(8000)
    expect(page.locator('#workspace-badge')).to_be_hidden()
    print('PASS Skip linked images, clear reviewed badges and stop monitoring on disconnect')


def compare_samples(page):
    # One title and 99 text boxes fill the comparison sample. Adding a
    # subtitle shifts the last box out of the sample without deleting it.
    page.evaluate("""async () => {
        await showDirectoryPicker();
        const items = Array.from({length: 99}, (_, i) =>
            ({id: 'item' + i, type: 'text', text: 'Label ' + i}));
        const deck = {version: 8, title: 'Review', story: [], frames: [{id: 'f', title: 'Chart', items}]};
        await updateFile('Large.orbit.json', JSON.stringify(deck));
    }""")
    workspace(page)
    page.click('#workspace-pick')
    review = page.get_by_role('button', name='Review Large.orbit.json')
    panel = page.locator('.ws-review:visible')
    review.click()
    expect(panel).to_contain_text('Chart')
    expect(panel.get_by_role('button', name='Mark reviewed')).to_have_count(0)

    def subtitle(value):
        page.evaluate("""async title => {
            const deck = JSON.parse(await readFile('Large.orbit.json'));
            deck.frames[0].subtitle = title;
            await updateFile('Large.orbit.json', JSON.stringify(deck));
        }""", value)
        page.click('#workspace-refresh')
        expect(page.locator('.ws-changed')).to_have_count(1)
        review.click()
        expect(panel).to_contain_text('Partial comparison')
        expect(panel).not_to_contain_text('Label 98')

    subtitle('Q2')
    expect(panel).to_contain_text('Added “Q2”')
    expect(panel).not_to_contain_text('Removed')
    panel.get_by_role('button', name='Mark reviewed').click()
    expect(page.locator('.ws-changed')).to_have_count(0)
    subtitle('')
    expect(panel).to_contain_text('Removed “Q2”')
    expect(panel).not_to_contain_text('Added')
    panel.get_by_role('button', name='Mark reviewed').click()
    expect(page.locator('.ws-changed')).to_have_count(0)
    page.evaluate("""async () => {
        const deck = JSON.parse(await readFile('Large.orbit.json'));
        deck.frames[0].items[0].text = 'a'.repeat(99) + '🌍 and more';
        await updateFile('Large.orbit.json', JSON.stringify(deck));
    }""")
    page.click('#workspace-refresh')
    expect(page.locator('.ws-changed')).to_have_count(1)
    review.click()
    expect(panel).to_contain_text('Partial comparison')
    expect(panel).to_contain_text('“Label 0” → “' + 'a' * 99 + '…”')
    print('PASS Review existing files and distinguish sampled text from actual additions and removals')


def fallback_and_setup(page, temp):
    workspace(page)
    expect(page.locator('#workspace-pick')).to_be_hidden()
    expect(page.locator('#workspace-folder-hint')).to_contain_text('unavailable')
    page.fill('#workspace-name', 'Mobile')
    with page.expect_download() as save:
        page.click('#workspace-download')
    path = Path(temp) / save.value.suggested_filename
    assert path.name == 'Mobile.orbit.json'
    save.value.save_as(path)
    data = json.loads(path.read_text())
    data['title'] = 'Handed back by MCP'
    path.write_text(json.dumps(data))
    with page.expect_file_chooser() as picker:
        page.click('#workspace-browse')
    picker.value.set_files(path)
    expect(page.locator('#deck-name')).to_have_value(data['title'])
    workspace(page)
    page.click('#workspace-setup')
    page.click('#workspace-manual summary')
    config = page.locator('#workspace-config')
    client = json.loads(config.input_value())['mcpServers']['orbit']
    assert '--allow-write' not in client['args'] and '--allow-render' not in client['args']
    assert '--workspace' in client['args']
    expect(page.locator('#workspace-copy')).to_be_disabled()
    page.fill('#workspace-python', r'C:\Program Files\Python\python.exe')
    page.fill('#workspace-script', r'C:\Orbit\orbit_mcp_server.py')
    expect(page.locator('#workspace-copy')).to_be_disabled()
    page.fill('#workspace-path', r'C:\Local decks\Travel')
    expect(page.locator('#workspace-copy')).to_be_enabled()
    page.select_option('#workspace-install', 'wheel')
    expect(page.locator('#workspace-script')).to_be_hidden()
    installed = json.loads(config.input_value())['mcpServers']['orbit']
    assert installed['args'] == ['-P', '-m', 'orbit_mcp', '--workspace', r'C:\Local decks\Travel']
    page.select_option('#workspace-install', 'source')
    expect(page.locator('#workspace-script')).to_be_visible()
    for field, value in [('python', 'python'), ('script', './orbit_mcp_server.py'),
                         ('path', '.'), ('path', '~/decks'), ('path', r'C:decks'),
                         ('path', r'\decks'), ('path', r'\\server'), ('path', '/')]:
        target = page.locator('#workspace-' + field)
        original = target.input_value()
        target.fill(value)
        expect(page.locator('#workspace-copy')).to_be_disabled()
        expect(config).to_have_value('')
        expect(page.locator('#workspace-path-hint')).to_contain_text('absolute')
        expect(target).to_have_attribute('aria-invalid', 'true')
        target.fill(original)
        expect(page.locator('#workspace-copy')).to_be_enabled()
    page.fill('#workspace-path', '/decks')
    expect(page.locator('#workspace-copy')).to_be_disabled()
    expect(page.locator('#workspace-path-hint')).to_contain_text('same path format')
    page.fill('#workspace-path', r'\\office\shared\Travel')
    expect(page.locator('#workspace-copy')).to_be_enabled()
    assert json.loads(config.input_value())['mcpServers']['orbit']['args'][-1] == r'\\office\shared\Travel'
    page.fill('#workspace-path', r'C:\Local decks\Travel')
    expect(page.locator('#workspace-images')).to_be_disabled()
    page.check('#workspace-write')
    client = json.loads(config.input_value())['mcpServers']['orbit']
    assert client['args'][-1] == '--allow-write' and client['args'][-2] == r'C:\Local decks\Travel'
    page.select_option('#workspace-format', 'vscode')
    assert json.loads(config.input_value())['servers']['orbit'] == {'type': 'stdio', **client}
    page.select_option('#workspace-format', 'codex')
    assert tomllib.loads(config.input_value())['mcp_servers']['orbit'] == client
    page.click('#workspace-copy')
    expect(page.locator('#workspace-status')).to_have_text(
        re.compile('Copied configuration|Use your browser'))
    page.check('#workspace-images')
    expect(page.locator('#workspace-copy')).to_be_disabled()
    page.fill('#workspace-images-path',r'c:/local decks/travel/')
    expect(page.locator('#workspace-config')).to_have_value('')
    expect(page.locator('#workspace-path-hint')).to_contain_text('separate folder')
    page.fill('#workspace-images-path',r'C:\Local photos\For clients')
    result=tomllib.loads(config.input_value())['mcp_servers']['orbit']
    assert result['args']==client['args']+['--image-library',r'C:\Local photos\For clients']
    expect(page.locator('#workspace-copy')).to_be_enabled()
    page.uncheck('#workspace-write')
    expect(page.locator('#workspace-images')).to_be_disabled()
    expect(page.locator('#workspace-images')).not_to_be_checked()
    assert '--image-library' not in config.input_value()
    page.check('#workspace-write')
    assert '--image-library' not in config.input_value()
    page.check('#workspace-render')
    expect(page.locator('#workspace-render-hint')).to_be_visible()
    page.select_option('#workspace-format', 'json')
    script = str(Path(__file__).resolve().parents[1] / 'orbit_mcp_server.py')
    page.fill('#workspace-python', sys.executable)
    page.fill('#workspace-script', script)
    page.fill('#workspace-path', str(Path(temp).resolve()))
    expect(page.locator('#workspace-copy')).to_be_enabled()
    command = [sys.executable, script, '--workspace', temp, '--allow-write', '--allow-render', '--print-config']
    assert json.loads(config.input_value()) == json.loads(subprocess.check_output(command))
    assert page.locator('#workspace-dialog').evaluate('el => el.scrollWidth <= el.clientWidth')
    print('PASS Mobile file fallback and editable read-only or writable stdio configuration')


if __name__ == '__main__':
    with sync_playwright() as pw, tempfile.TemporaryDirectory() as temp:
        browser = pw.chromium.launch()
        errors = []
        # Chromium does not expose origin-private test storage to file://.
        if not URL.startswith('file:'):
            local_files(start(browser, errors))
            watch_files(start(browser, errors))
            compare_samples(start(browser, errors))
        fallback_and_setup(start(browser, errors, mobile=True), temp)
        assert not errors, errors
        browser.close()
