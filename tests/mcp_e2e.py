"""Actual MCP SDK client talking to separate Orbit processes. Use --http and/or --render."""
import argparse
import asyncio
import base64
import json
import os
from pathlib import Path
import secrets
import socket
import subprocess
import sys
import tempfile
from contextlib import asynccontextmanager

import httpx
from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client
from mcp.client.streamable_http import streamable_http_client
from pydantic import AnyUrl

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / 'orbit_mcp_server.py'
sys.path.insert(0, str(ROOT))
from orbit_mcp.server import EXAMPLE


def make_command(folder, writable, render):
    args = [sys.executable, str(SCRIPT), '--workspace', str(folder)]
    if writable:
        args.append('--allow-write')
    if render:
        args.append('--allow-render')
    return args


@asynccontextmanager
async def stdio(command):
    config = json.loads(subprocess.check_output([*command, '--print-config']))["mcpServers"]["orbit"]
    params = StdioServerParameters(**config, env={k: v for k, v in os.environ.items()
                                                   if k.startswith('PLAYWRIGHT_')})
    async with stdio_client(params) as streams:
        yield streams


@asynccontextmanager
async def http(command):
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    url = f'http://127.0.0.1:{port}/mcp'
    token = secrets.token_urlsafe(32)
    process = subprocess.Popen([*command, '--transport', 'streamable-http', '--port', str(port)],
                               env={**os.environ, 'ORBIT_MCP_TOKEN': token})
    try:
        # Chromium exports can legitimately take longer than HTTPX's default
        # five seconds. Let the server report its bounded render timeout
        # (175 seconds for video) while keeping connection checks short.
        timeout = httpx.Timeout(5.0, read=185.0 if '--allow-render' in command else 5.0)
        async with httpx.AsyncClient(trust_env=False, timeout=timeout) as client:
            for _ in range(100):
                try:
                    response = await client.get(url)
                    break
                except httpx.ConnectError:
                    await asyncio.sleep(.1)
            else:
                raise RuntimeError('HTTP startup timeout')
            assert response.status_code == 401
            client.headers['Authorization'] = 'Bearer wrong'
            assert (await client.get(url)).status_code == 401
            client.headers['Authorization'] = 'Bearer ' + token
            assert (await client.get(url, headers={'Origin': 'https://example.invalid'})).status_code == 403
            assert (await client.get(url, headers={'Host': 'example.invalid'})).status_code == 421
            print('PASS HTTP authentication and origin/host checks')
            async with streamable_http_client(url, http_client=client) as (read, write, _):
                yield read, write
    finally:
        process.terminate()
        process.wait(timeout=10)


async def exercise(folder, transport, render):
    path = folder / 'trip.orbit.json'

    async with transport(make_command(folder, True, render)) as streams, ClientSession(*streams) as client:
        handshake = await client.initialize()
        assert handshake.serverInfo.name == 'Orbit'
        assert handshake.capabilities.tools and handshake.capabilities.resources
        print('PASS MCP handshake', handshake.protocolVersion, handshake.serverInfo.version)
        tools = {t.name: t for t in (await client.list_tools()).tools}
        assert tools['edit_deck'].annotations.destructiveHint
        assert 'list_images' not in tools and 'place_image' not in tools
        assert 'operations' in tools['edit_deck'].inputSchema['properties']
        assert 'preview_stop' in tools if render else 'preview_stop' not in tools
        assert len((await client.list_resource_templates()).resourceTemplates) >= 3
        assert len((await client.list_resources()).resources) >= 3

        async def call(name, **kwargs):
            result = await client.call_tool(name, kwargs)
            assert not result.isError, str(result.content)[:500]
            assert result.structuredContent is not None, result.content[0].text[:100]
            return result.structuredContent

        async def fail(name, **kwargs):
            result = await client.call_tool(name, kwargs)
            assert result.isError, name
            assert 'SPEAKER_SECRET' not in str(result) and str(folder) not in str(result)
            return result.content[0].text

        current = await call('create_deck', deck_id='trip', title='Trip')
        await fail('create_deck', deck_id='trip', title='Overwrite')
        args = {'deck_id': 'trip', 'expected_revision': current['revision'], 'operations': EXAMPLE}
        await fail('edit_deck', **args, validateOnly=True)
        proposed = await call('edit_deck', **args, mode='validate')
        args['mode'] = 'commit'
        assert not proposed['saved'] and proposed['preview']['frames'] == 2
        assert not json.loads(path.read_text())['frames']
        saved = await call('edit_deck', **args)
        assert saved['objects'] == 1 and saved['stops'] == 3 and saved['connections'] == 1
        assert 'conflict' in (await fail('edit_deck', **args)).lower()
        assert len((await call('list_decks'))['entries']) == 1
        assert (await call('inspect_deck', deck_id='trip', limit=1))['frame_page']['next_offset'] == 1
        assert (await call('inspect_frame', deck_id='trip', frame_id='plan'))['objects']['entries'][0]['jumpId'] == 'together'
        assert (await call('inspect_story', deck_id='trip'))['story']['entries'][1]['target']['type'] == 'wide'
        assert not (await call('audit_deck', deck_id='trip'))['summary']['errors']
        page = await call('inspect_detail', deck_id='trip', owner_id='together', field='frameIds', limit=1)
        assert page['detail']['entries'] == ['intro'] and page['detail']['next_offset'] == 1
        await fail('inspect_detail', deck_id='trip', owner_id='detail', field='notes')
        print('PASS Tool discovery, example batch, dry run, create, edit, inspection and audit')

        source = json.loads(path.read_text())
        source['story'][0]['notes'] = 'SPEAKER_SECRET'
        path.write_text(json.dumps(source))
        assert 'conflict' in (await fail('edit_deck', **{**args, 'expected_revision': saved['revision']})).lower()
        before = path.read_bytes()
        snap = await call('inspect_deck', deck_id='trip')
        rename = {'op': 'set_title', 'title': 'A changed title'}
        await fail('edit_deck', deck_id='trip', mode='commit', expected_revision=snap['revision'],
                   operations=[rename, {'op': 'update_frame', 'id': 'missing', 'x': 45}])
        assert path.read_bytes() == before
        saved = await call('edit_deck', deck_id='trip', mode='commit', expected_revision=snap['revision'], operations=[rename])
        assert json.loads(path.read_text())['story'][0]['notes'] == 'SPEAKER_SECRET'
        for uri in ['workspace/index', 'workspace/guide', 'workspace/operations', 'decks/trip',
                    'decks/trip/story', 'decks/trip/frames/plan']:
            resource = await client.read_resource(AnyUrl('orbit://' + uri))
            text = resource.contents[0].text
            assert 'SPEAKER_SECRET' not in text
            if 'guide' not in uri:
                json.loads(text)
        print('PASS No lost updates, partial writes or speaker notes in MCP resources')
        duplicate = await call('copy_deck', deck_id='trip', expected_revision=saved['revision'],
                               output_id='public', title='Template copy')
        assert duplicate['title'] == 'Template copy'
        assert 'SPEAKER_SECRET' not in (folder / 'public.orbit.json').read_text()
        assert 'SPEAKER_SECRET' in path.read_text()
        layout = {'deck_id':'public', 'expected_revision':duplicate['revision'],
                  'source_id':'trip', 'source_revision':saved['revision'], 'frame_id':'plan'}
        await fail('reuse_frame', **{**layout, 'source_revision':snap['revision']}, mode='commit')
        draft = await call('reuse_frame', **layout, mode='validate')
        assert not draft['saved']
        inserted = await call('reuse_frame', **layout, mode='commit')
        assert inserted['frame_id'] != 'plan' and inserted['stop_id'] != 'detail'
        assert inserted['frames'] == duplicate['frames'] + 1 and inserted['stops'] == duplicate['stops'] + 1
        await fail('reuse_frame', **layout, mode='commit')
        assert 'SPEAKER_SECRET' not in (folder / 'public.orbit.json').read_text()
        print('PASS Reuse a frame across files with revision checks on both decks')
        outline = {'title': 'Fieldwork', 'topics': [{'title': 'Morning', 'body': 'Check the site',
                   'subtopics': [{'title': 'Weather', 'body': 'Log the wind'}]},
                   {'title': 'Evening', 'body': 'Compare results'}]}
        create = {'deck_id': 'visit', 'outline': outline}
        await call('create_from_outline', **create, mode='validate')
        assert not (folder / 'visit.orbit.json').exists()
        built = await call('create_from_outline', **create, mode='commit')
        assert built['frames'] >= 2 and built['stops'] >= 4
        await fail('create_from_outline', **create, mode='commit')
        await fail('edit_deck', deck_id='visit', operations=[rename], mode='commit',
                   expected_revision=built['revision'], validate_only=True)
        print('PASS Note-free copies, structured outlines and strict tool arguments')
        if 'edit_chart' in tools:
            style_args = {'deck_id':'public', 'expected_revision':inserted['revision'], 'style':'paper'}
            draft = await call('apply_style', mode='validate', **style_args)
            assert draft['changes']['frame_colors'] >= 1 and not draft['saved']
            changed = await call('apply_style', mode='commit', **style_args)
            assert changed['changes'] == draft['changes'] and changed['revision'] != inserted['revision']
            await fail('apply_style', mode='commit', **style_args)
            print('PASS Validate and apply deck styles with stale-write protection')
            starter = await call('create_from_template', deck_id='map', template='mind-map')
            assert starter['stops'] == 7
            assert starter['title'] == 'The 15-minute city'
            print('PASS MCP gallery template matches the editable browser design')
            spec = {'type':'bar','title':'Responses','rows':[{'label':'Yes','value':32},{'label':'No','value':10}]}
            made = await call('edit_chart', deck_id='visit', spec=spec,
                              expected_revision=built['revision'], mode='commit')
            read = await call('inspect_chart', deck_id='visit', group_id=made['group_id'])
            assert read['spec']['rows'] == spec['rows']
            spec['type'] = 'donut'
            made2 = await call('edit_chart', deck_id='visit', spec=spec, group_id=made['group_id'],
                               expected_revision=made['revision'], mode='commit')
            assert made['frames'] == made2['frames'] == built['frames'] + 1
            assert made2['group_id'] == made['group_id']
            print('PASS Create and restyle a native chart via MCP without duplicating frames')
        layers = await call('create_deck', deck_id='layers', title='Layers')
        layout = [dict(op='add_frame', id='canvas', x=0, y=0),
                  dict(op='add_frame', id='next', x=1400, y=0),
                  {'op':'add_connection','id':'route','from':'canvas','to':'next','weight':5,'bend':-50},
                  dict(op='update_connection', id='route', heads='both', dash='dashed', bend=-40),
                  *[dict(op='add_item', type='shape', id=name, frameId='canvas', x=30*i, y=80)
                    for i, name in enumerate(['marker', 'base', 'dot'])],
                  dict(op='add_stop', id='go', target=dict(type='frame',frameId='canvas'),
                       transition=dict(travel='wide',easing='smooth')),
                  dict(op='update_stop', id='go', transition=dict(travel='custom',pullback=60)),
                  dict(op='set_heading', frameId='canvas', field='title',
                       value=dict(x=0,y=14,width=68,size=42,fontFamily='Georgia',bold=False)),
                  dict(op='set_background', value=dict(kind='solid',color='#052227')),
                  dict(op='set_background', frameId='canvas', value=dict(kind='gradient',color='#165435',color2='#39d0cf')),
                  dict(op='group_items', ids=['marker','dot'], groupId='marks'),
                  dict(op='translate_items', ids=['dot'], dx=10, dy=14),
                  dict(op='move_layer', id='marker', position='above', aboveId='base')]
        await call('edit_deck', deck_id='layers', mode='commit', operations=layout, expected_revision=layers['revision'])
        data = json.loads((folder/'layers.orbit.json').read_text())
        assert [(o['id'],o['x']) for o in data['frames'][0]['items']] == [('base',30),('marker',10),('dot',70)]
        info = await call('inspect_deck', deck_id='layers')
        assert info['backdrop']['color'] == '#052227'
        heading = (await call('inspect_frame',deck_id='layers',frame_id='canvas'))['frame']['headings']['title']
        assert heading == dict(x=0,y=14,width=68,size=42,fontFamily='Georgia',bold=False)
        print('PASS Heading layout and explicit style overrides')
        assert info['frame_page']['entries'][0]['backdrop']['color2'] == '#39d0cf'
        route = await call('inspect_story', deck_id='layers')
        edge = route['connections']['entries'][0]
        assert edge['weight']==5 and edge['bend']==-40 and edge['heads']=='both' and edge['dash']=='dashed'
        print('PASS Curved frame relationship and line styles')
        moved = await call('edit_deck', deck_id='layers', mode='commit',expected_revision=info['revision'],
                           operations=[dict(op='add_effect',stopId='go',itemId='base',kind='fade-in',id='curve',
                                            motion='path',path=[[34,8],[66,38]]),
                                       dict(op='update_effect',stopId='go',id='curve',path=[[38,-17],[-60,-21]])])
        path_data = json.loads((folder/'layers.orbit.json').read_text())['story'][0]['effects'][0]
        assert moved['saved'] and path_data['path']==[[38,-17],[-60,-21]]
        print('PASS Add and update a custom object motion path')
        step = route['story']['entries'][0]
        assert step['transition'] == dict(bend=0,duration=620,travel='custom',pullback=60,easing='smooth')
        print('PASS Custom camera travel with retained speed curve')
        print('PASS Custom backgrounds and grouped, translated and restacked editable artwork')
        if render:
            result = await client.call_tool('preview_stop', {'deck_id': 'trip', 'stop': 2})
            assert not result.isError, str(result.content)[:240]
            await fail('preview_stop', deck_id='trip', stop=2, expected_revision=snap['revision'])
            assert base64.b64decode(result.content[0].data).startswith(b'\x89PNG')
            before = path.read_bytes()
            edit = {'deck_id':'trip', 'expected_revision':saved['revision'], 'stop':2,
                    'operations':[{'op':'update_frame', 'id':'plan', 'theme':'violet'}]}
            draft = await client.call_tool('preview_edit', edit)
            assert not draft.isError, str(draft.content)[:240]
            assert base64.b64decode(draft.content[0].data).startswith(b'\x89PNG')
            assert result.content[0].data != draft.content[0].data and before == path.read_bytes()
            await fail('preview_edit', **{**edit, 'expected_revision':snap['revision']})
            print('PASS Pending edits preview with stale revision rejection and no file writes')
            for fmt, signature in [('html', b'<!doctype html>'), ('pdf', b'%PDF'), ('pptx', b'PK'), ('pptx-editable', b'PK'), ('webm', bytes.fromhex('1a45dfa3')), ('png', b'\x89PNG')]:
                output = await call('export_deck', deck_id='trip', format=fmt,
                                    expected_revision=saved['revision'], output_id='editable' if fmt == 'pptx-editable' else 'exported')
                if fmt == 'pptx-editable':
                    assert output['filename'] == 'editable.pptx'
                    await fail('export_deck', deck_id='trip', format=fmt,
                               expected_revision=saved['revision'], output_id='exported')
                file = (folder / output['filename']).read_bytes()
                assert file.startswith(signature) and b'SPEAKER_SECRET' not in file
            print('PASS MCP image preview and note-free HTML, PDF, both PowerPoint formats, WebM and PNG exports')

    async with transport(make_command(folder, False, False)) as streams, ClientSession(*streams) as client:
        await client.initialize()
        tools = (await client.list_tools()).tools
        assert all(t.annotations.readOnlyHint for t in tools)
        assert not {'edit_deck', 'create_deck', 'export_deck'} & {t.name for t in tools}
        assert (await client.call_tool('create_deck', {'deck_id': 'new', 'title': 'new'})).isError
        assert not (folder / 'new.orbit.json').exists()
        print('PASS Read-only sessions have no mutation tools')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--http', action='store_true')
    parser.add_argument('--render', action='store_true')
    options = parser.parse_args()
    with tempfile.TemporaryDirectory() as working:
        asyncio.run(exercise(Path(working), http if options.http else stdio, options.render))
