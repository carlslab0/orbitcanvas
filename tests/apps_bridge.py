"""Orbit MCP Apps integration using the official AppBridge in an offline browser.

npm install --prefix /tmp/orbit-apps-sdk @modelcontextprotocol/ext-apps@2.0.4 @modelcontextprotocol/sdk@1.32.2 esbuild@0.27.4
python3 tests/apps_bridge.py /tmp/orbit-apps-sdk
"""
import argparse
import asyncio
from datetime import timedelta
from hashlib import sha256
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile

from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client
from playwright.async_api import async_playwright, expect
from pydantic import AnyUrl

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from orbit_mcp.operations import apply_operations
from orbit_mcp.server import EXAMPLE

URI = 'ui://orbit/story-map-v1.html'
MIME = 'text/html;profile=mcp-app'
NOTE = 'PRIVATE_SPEAKER_NOTE'
PNG = ('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR'
       '42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=')


def bundle(prefix):
    executable = prefix / 'node_modules' / '.bin' / ('esbuild.cmd' if os.name == 'nt' else 'esbuild')
    return subprocess.check_output(
        [str(executable), '--bundle', '--format=iife', '--platform=browser', '--target=chrome110', '--log-level=error'],
        cwd=prefix, input=Path(__file__).with_name('apps_host.mjs').read_bytes(), timeout=30).decode()


def wire(obj):
    return obj.model_dump(mode='json', by_alias=True, exclude_none=True)


async def exercise(browser, host, path, rendering, mock_preview):
    revision = sha256(path.read_bytes()).hexdigest()
    args = [str(ROOT / 'orbit_mcp_server.py'), '--workspace', str(path.parent)]
    if rendering:
        args.append('--allow-render')
    params = StdioServerParameters(command=sys.executable, args=args,
                                   env={k: v for k, v in os.environ.items() if k.startswith('PLAYWRIGHT_')})
    async with stdio_client(params) as streams, ClientSession(*streams, read_timeout_seconds=timedelta(seconds=50)) as client:
        await client.initialize()
        tools = {t.name: wire(t) for t in (await client.list_tools()).tools}
        assert 'edit_deck' not in tools
        assert ('preview_stop' in tools) == rendering
        tool = tools['show_story']
        assert tool['_meta']['ui']['resourceUri'] == URI
        contents = (await client.read_resource(AnyUrl(URI))).contents
        assert len(contents) == 1
        resource = wire(contents[0])
        assert resource['uri'] == URI and resource['mimeType'] == MIME
        csp = resource['_meta']['ui']['csp']
        assert csp['connectDomains'] == csp['resourceDomains'] == []
        args = {'deck_id': 'trip'}
        result = wire(await client.call_tool('show_story', args))
        assert not result['isError']
        story = result['_meta']['orbitStory']
        assert story['revision'] == revision and story['render'] == rendering
        titles = ['The challenge', 'The big picture', 'The plan']
        assert [step['title'] for step in story['steps']] == titles and story['skipped'] == 1
        outline = '\n'.join(part['text'] for part in result['content'] if part['type'] == 'text')
        assert all(title in outline for title in titles)
        assert NOTE not in json.dumps([tool, resource, result])
        print('PASS stdio metadata, Apps resource, text fallback and note-free playable stop order')

        width = 780 if rendering else 390
        page = await browser.new_page(offline=True, viewport={'width': width, 'height': 750})
        page.set_default_timeout(7000)
        errors, requests, calls, previews = [], [], [], []
        page.on('pageerror', lambda error: errors.append(str(error)[:200]))
        page.on('request', lambda request: requests.append(request.url[:100]) if request.url.startswith('http') else None)

        # Only the parent host can forward requests, and only this particular
        # preview is authorized. The sandboxed application never sees the SDK client.
        async def forward(source, name, arguments):
            assert source['frame'] == page.main_frame and rendering
            calls.append((name, arguments))
            expected = {**args, 'expected_revision': revision, 'stop': 2}
            if len(calls) == 2:
                expected.update(style='paper', include_free_text=False)
            assert name == 'preview_stop' and arguments == expected
            if mock_preview:
                reply = {'content': [{'type': 'image', 'mimeType': 'image/png', 'data': PNG}]}
            else:
                reply = wire(await client.call_tool(name, arguments))
            assert not reply.get('isError') and NOTE not in json.dumps(reply)
            previews.append(next(part['data'] for part in reply['content'] if part['type'] == 'image'))
            return reply

        try:
            await page.expose_binding('forwardPreview', forward)
            await page.set_content('<!doctype html><body style="margin:0">')
            await page.add_script_tag(content=host)
            await page.evaluate('data => window.mountStory(data)',
                                dict(tool=tool, resource=resource, result=result, args=args))
            await page.wait_for_function('hostState.ready || hostState.errors.length')
            state = await page.evaluate('hostState')
            assert state.get('app', {}).get('name') and not state['errors'], state
            frame = page.frame_locator('iframe')
            title = frame.locator('#stop-title')
            await expect(title).to_have_text(titles[0])
            assert await title.evaluate('() => window.origin') == 'null'
            assert await title.evaluate('() => document.documentElement.scrollWidth <= innerWidth')
            await expect(frame.locator('#previous')).to_be_disabled()
            await frame.get_by_role('button', name='Go to The plan').click()
            await expect(title).to_have_text(titles[2])
            await expect(frame.locator('#next')).to_be_disabled()
            await frame.locator('#steps').select_option(index=0)
            await expect(title).to_have_text(titles[0])
            assert not calls
            for button, position in [('next', 1), ('next', 2), ('previous', 1)]:
                await frame.locator('#' + button).click()
                await expect(title).to_have_text(titles[position])
            assert not calls
            print(f'PASS official AppBridge initialization, map navigation, next and previous at {width}px')
            preview = frame.locator('#preview')
            if rendering:
                await preview.click()
                image = frame.locator('img#image')
                await expect(image).to_be_visible(timeout=50000)
                assert len(calls) == len(previews) == 1
                assert await image.get_attribute('src') == 'data:image/png;base64,' + previews[0]
                await image.evaluate('img => img.decode()')
                size = await image.evaluate('img => [img.naturalWidth, img.naturalHeight]')
                assert size == ([1, 1] if mock_preview else [1280, 720])
                if story['styles']:
                    await frame.locator('#style').select_option('paper')
                    await expect(image).to_be_hidden()
                    assert len(calls) == 1
                    await preview.click()
                    await expect(image).to_be_visible(timeout=50000)
                    assert len(previews) == 2 and (mock_preview or previews[0] != previews[1])
                    print('PASS preview an alternative deck style inside the map without saving')
                await frame.locator('#next').click()
                await expect(title).to_have_text(titles[2])
                await expect(image).to_be_hidden()
                await expect(frame.locator('#map')).to_be_visible()
                assert len(calls) == (2 if story['styles'] else 1)
                print('PASS revision-bound preview_stop call through the bridge and PNG display',
                      '(mock response)' if mock_preview else '(real renderer)')
            else:
                assert not await preview.is_visible() or await preview.is_disabled()
            await page.evaluate('window.closeStory()')
            await expect(page.locator('iframe')).to_have_count(0)
            assert not requests and not errors, (requests, errors)
            assert not await page.evaluate('hostState.errors.length')
            assert revision == sha256(path.read_bytes()).hexdigest()
            print('PASS resource teardown, no external requests and unchanged workspace')
        finally:
            await page.close()


async def run(host, mock_preview):
    with tempfile.TemporaryDirectory() as temp:
        path = Path(temp) / 'trip.orbit.json'
        deck = apply_operations({'version': 8, 'title': 'Trip', 'frames': [], 'story': [], 'connections': []}, EXAMPLE)
        deck['story'][0]['notes'] = NOTE
        # Skipping an unavailable stop must not change the preview index sent by the map.
        deck['story'].insert(1, {'type': 'stop', 'id': 'lost', 'target': {'type': 'frame', 'frameId': 'missing'}})
        path.write_text(json.dumps(deck), encoding='utf-8')
        async with async_playwright() as pw:
            browser = await pw.chromium.launch()
            try:
                for rendering in [False, True]:
                    await exercise(browser, host, path, rendering, mock_preview)
            finally:
                await browser.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('prefix', type=Path, help='Directory containing node_modules with ext-apps and esbuild')
    parser.add_argument('--mock-preview', action='store_true', help='Inject only the preview response in the host')
    options = parser.parse_args()
    asyncio.run(run(bundle(options.prefix.resolve()), options.mock_preview))
