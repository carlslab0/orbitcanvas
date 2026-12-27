import test from 'node:test';
import assert from 'node:assert/strict';
import { initialEditorView } from '../../web/story/views.js';

const frames = [{ id: 'a' }, { id: 'b' }];
const visit = (type, frameId) => ({ type: 'stop', target: { type, frameId } });
const story = [{ type: 'section', children: [visit('frame', 'b'), visit('frame', 'a'), visit('frame', 'b')] }];

test('a project made of slides opens in Slides, including sections and repeated visits', () => {
  const routes = [{ id: 'main' }, { id: 'summary', story: [visit('frame', 'a')] }];
  assert.equal(initialEditorView({ frames, story, routes }), 'slides');
});

test('open the canvas for free content, missing frames, camera moves and empty projects', () => {
  assert.equal(initialEditorView({ frames: [], story: [] }), 'map');
  assert.equal(initialEditorView({ frames, story: [] }), 'map');
  assert.equal(initialEditorView({ frames: [...frames, { id: 'free', free: true }], story }), 'map');
  assert.equal(initialEditorView({ frames, story: [visit('frame', 'missing')] }), 'map');
  for (const type of ['region', 'object', 'wide', 'canvas']) {
    assert.equal(initialEditorView({ frames, story: [...story, visit(type, 'a')] }), 'map');
    const routes = [{ id: 'main' }, { id: 'tour', story: [visit(type, 'a')] }];
    assert.equal(initialEditorView({ frames, story, routes }), 'map');
  }
});
