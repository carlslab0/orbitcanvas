// Optional independent protocol check. See MCP.md for how to install the test-only SDK.
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const require = createRequire(process.argv[2] ? resolve(process.argv[2], 'package.json') : import.meta.url);
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { StdioClientTransport } = require('@modelcontextprotocol/sdk/client/stdio.js');
const client = new Client({ name: 'orbit-compatibility', version: '1' });
const root = await mkdtemp(join(tmpdir(), 'orbit-sdk-'));
const script = fileURLToPath(new URL('../orbit_mcp_server.py', import.meta.url));
const transport = new StdioClientTransport({ command: process.env.PYTHON || 'python3',
  args: [script, '--workspace', root, '--allow-write'] });

async function tool(name, args) {
  const result = await client.callTool({ name, arguments: args });
  assert.equal(result.isError, false, JSON.stringify(result.content).slice(0, 170));
  return result.structuredContent;
}

try {
  await client.connect(transport);
  const { tools } = await client.listTools();
  assert.ok(tools.some(t => t.name === 'create_from_outline'));
  assert.ok(tools.some(t => t.name === 'edit_deck'));
  assert.ok(tools.every(t => t.inputSchema.type === 'object'));
  const { contents } = await client.readResource({ uri: 'orbit://workspace/index' });
  assert.equal(JSON.parse(contents[0].text).writable, true);
  console.log('PASS TypeScript client discovery and resource read');
  const deck_id = 'launch';
  const empty = await tool('create_deck', { deck_id, title: 'Launch' });
  const guide = await client.readResource({ uri: 'orbit://workspace/guide' });
  const operations = JSON.parse(guide.contents[0].text.slice(guide.contents[0].text.indexOf('[')));
  const edit = { deck_id, expected_revision: empty.revision, operations };
  const draft = await tool('edit_deck', { ...edit, mode: 'validate' });
  assert.equal(draft.saved, false);
  assert.equal(draft.preview.stops, 3);
  const live = await tool('edit_deck', { ...edit, mode: 'commit' });
  assert.equal(live.stops, 3);
  assert.notEqual(live.revision, empty.revision);
  const storyMap = tools.find(t => t.name === 'show_story');
  const resourceUri = storyMap._meta.ui.resourceUri;
  const mapResource = await client.readResource({uri: resourceUri});
  assert.equal(mapResource.contents[0].mimeType, 'text/html;profile=mcp-app');
  const result = await client.callTool({name: 'show_story', arguments: {deck_id}});
  assert.equal(result._meta.orbitStory.steps.length, 3);
  assert.match(result.content[0].text, /3 playable stops/);
  console.log('PASS TypeScript client sees MCP Apps resource, metadata and text fallback');
  const conflict = await client.callTool({ name: 'edit_deck', arguments: { ...edit, mode: 'commit' } });
  assert.equal(conflict.isError, true);
  const story = await client.readResource({ uri: 'orbit://decks/launch/story' });
  assert.equal(JSON.parse(story.contents[0].text).playable_stops, 3);
  const disk = JSON.parse(await readFile(join(root, 'launch.orbit.json'), 'utf8'));
  assert.equal(disk.story[1].target.type, 'wide');
  assert.equal(disk.connections[0].from, 'intro');
  assert.equal(disk.frames[1].items[0].jumpId, 'together');
  console.log('PASS TypeScript client edit, structured responses, revision conflicts and file round trip');
} finally {
  await client.close();
  await rm(root, { recursive: true, force: true });
}
