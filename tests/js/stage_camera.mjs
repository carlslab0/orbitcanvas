import test from 'node:test';
import assert from 'node:assert/strict';
import { createSampleDeck, newStop, parseDeck } from '../../web/core/model.js';
import { viewForStop } from '../../web/core/story.js';
import { stageCamera } from '../../web/present/playback.js';

test('full-frame visits opt in individually and legacy decks retain context', () => {
  const deck = createSampleDeck();
  const target = deck.story[0].target;
  const visit = newStop(target);
  assert.equal(visit.stage, 'clean');
  deck.story.push(newStop(target, { stage: 'context' }));
  assert.deepEqual(parseDeck(JSON.stringify(deck)), deck);
  for (const stop of deck.story) delete stop.stage;
  const legacy = parseDeck(JSON.stringify(deck));
  assert.deepEqual(legacy, deck);
  assert.equal(viewForStop(legacy, legacy.story[0]).clean, false);
  assert.ok(!viewForStop(legacy, newStop({ type: 'canvas' })).clean);
  const old = parseDeck(JSON.stringify({version: 1, frames: deck.frames}));
  assert.equal(viewForStop(old, old.story[0]).clean, false);
});

test('clean fits every aspect ratio, center and resolution without clipping', () => {
  for (const [w, h] of [[320, 180], [400, 300], [720, 1280], [10000, 3000]]) {
    const rect = { x: -1453, y: 1700, w, h };
    for (const [width, height] of [[1280, 720], [1920, 1080], [3840, 2160], [390, 844]]) {
      const {scale, x, y} = stageCamera({ rect, clean: true, maxScale: 2.2 }, width, height);
      const left = rect.x * scale + x, top = rect.y * scale + y;
      assert.ok(Math.abs(left * 2 + w * scale - width) < 1e-8);
      assert.ok(Math.abs(top * 2 + h * scale - height) < 1e-8);
      assert.ok(left >= -1e-8 && top >= -1e-8);
      assert.ok(Math.min(left, top) < 1e-8);
    }
  }
});
