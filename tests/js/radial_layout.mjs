import test from 'node:test';
import assert from 'node:assert/strict';
import { radialLayout } from '../../web/story/radial-layout.js';

const overview = { w: 960, h: 540 };
const grid = { left: 0, top: 0, dx: 1090, dy: 670 };
const row = () => ({ frame: { ...overview } });

test('six chapters fan out clockwise from north', () => {
  const groups = Array.from({ length: 6 }, () => ({ rows: [row()] }));
  const { hubs, frames } = radialLayout(groups, grid);
  assert.deepEqual(hubs, [{ x: 1090, y: 0 }]);
  assert.deepEqual(frames, [
    { x: 1090, y: -1072 }, { x: 2180, y: -670 }, { x: 2180, y: 670 },
    { x: 1090, y: 1072 }, { x: 0, y: 670 }, { x: 0, y: -670 }
  ]);
});

test('two chapters use opposite diagonals and pinned rows keep their slots', () => {
  const pinned = { frame: { x: -340, y: -80, w: 640, h: 480 }, pinned: true };
  const groups = [{ rows: [row(), pinned, row()] }, { rows: [row()] }];
  const before = structuredClone(groups);
  const plan = radialLayout(groups, { ...grid, left: pinned.frame.x + pinned.frame.w + 160, top: -80 });
  assert.deepEqual(groups, before);
  assert.deepEqual(plan.hubs, [{ x: 1550, y: -80 }]);
  assert.deepEqual(plan.frames, [
    { x: 2640, y: -750 }, { x: 3890, y: -1390 }, { x: 4820, y: -2090 }, { x: 460, y: 590 }
  ]);
});

test('mixed sizes and uneven chapters clear obstacles, other pages and overview links', () => {
  const obstacle = { x: 320, y: -415, w: 1860, h: 900 };
  const left = obstacle.x + obstacle.w + 160;
  for (let count = 1; count <= 100; count++) {
    const groups = [], sizes = [];
    for (let i = 0; i < count; i++) {
      if (!i || [0, 1, 4, 9].includes(i % 11)) groups.push({ rows: [] });
      const frame = { w: 440 + (i * 371) % 1200, h: 260 + (i * 181) % 940 };
      sizes.push(frame);
      groups.at(-1).rows.push({ frame });
    }
    const dx = Math.max(overview.w, ...sizes.map(f => f.w)) + 130;
    const dy = Math.max(overview.h, ...sizes.map(f => f.h)) + 130;
    const { hubs, frames } = radialLayout(groups, { left, top: obstacle.y, dx, dy });
    assert.equal(hubs.length, Math.ceil(groups.length / 6));
    assert.equal(frames.length, count);
    const all = hubs.map(hub => ({ ...overview, ...hub }));
    frames.forEach((point, i) => {
      const frame = { ...sizes[i], ...point };
      assert.ok(frame.y + frame.h <= obstacle.y - 130 || frame.y >= obstacle.y + overview.h + 130);
      all.push(frame);
    });
    let cursor = 0, pageLeft = left;
    hubs.forEach((hub, i) => {
      assert.equal(hub.y, obstacle.y);
      const n = groups.slice(i * 6, i * 6 + 6).reduce((sum, group) => sum + group.rows.length, 0);
      const page = [all[i], ...all.slice(hubs.length + cursor, hubs.length + cursor + n)];
      assert.ok(page.every(f => f.x >= pageLeft));
      pageLeft = Math.max(...page.map(f => f.x + f.w)) + 130;
      cursor += n;
    });
    all.forEach((a, i) => {
      for (const b of all.slice(i + 1)) {
        assert.ok(a.x + a.w + 130 <= b.x || b.x + b.w + 130 <= a.x ||
          a.y + a.h + 130 <= b.y || b.y + b.h + 130 <= a.y);
      }
    });
  }
});
