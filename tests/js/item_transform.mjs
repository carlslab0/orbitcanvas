import assert from 'node:assert/strict';
import test from 'node:test';
import { beginTransform } from '../../web/canvas/creative.js';

const frame = { x: 30, y: -10, w: 740 };

test('resizing an image keeps the opposite corner fixed across repeated moves and reversals', () => {
  const image = { type: 'image', x: 10, y: 15, w: 100, h: 50 };
  const start = { x: 140, y: 55 };
  const drag = beginTransform([image], start, frame);
  for (const [dx, dy] of [[10, 5], [40, 20], [40, 20], [-80, -45], [-120, -55], [0, 0]]) {
    drag.resize({ x: start.x + dx, y: start.y + dy }, false);
    assert.deepEqual(image, { type: 'image', x: 10, y: 15, w: Math.max(1, 100 + dx), h: Math.max(1, 50 + dy) });
  }
});

test('proportional resizing of rotated text uses its original dimensions and font size', () => {
  const text = { type: 'text', x: 10, y: 15, w: 100, h: 50, rotation: 90, fontSize: 20 };
  // The rotated top-left corner is at (115, -20) in world coordinates.
  const drag = beginTransform([text], { x: 65, y: 80 }, frame);
  for (const factor of [2, .5, 1]) {
    drag.resize({ x: 115 - 50 * factor, y: -20 + 100 * factor }, true);
    assert.equal(text.fontSize, 20 * factor);
    assert.equal(text.w, 100 * factor);
    assert.equal(text.h, 50 * factor);
    assert.ok(Math.abs(frame.x + text.x + (text.w + text.h) / 2 - 115) < 1e-8);
    assert.ok(Math.abs(frame.y + text.y + (text.h - text.w) / 2 + 20) < 1e-8);
  }
});
