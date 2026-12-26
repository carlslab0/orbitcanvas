import assert from 'node:assert/strict';
import test from 'node:test';
import { timelineForStop } from '../../web/core/animation.js';
import { chartItems, chartSpec } from '../../web/canvas/charts.js';
import { arrangeFrames, duplicateFrames, frameBounds, moveFrames, selectedFrames } from '../../web/canvas/frameset.js';
import {
  createBlankDeck, newConnection, newEffect, newFrame, newItem, newSection, newStop, parseDeck,
} from '../../web/core/model.js';
import { storyEntries, storySteps, viewForStop } from '../../web/core/story.js';

function arrangement() {
  const a = newFrame({ x: -80, y: 40, w: 200, h: 150 });
  const b = newFrame({ x: 900, y: 640, w: 340, h: 180 });
  const c = newFrame({ x: 210, y: 250, w: 160, h: 130 });
  const free = newFrame({ free: true });
  free.items.push(newItem('circle', { x: -500, y: -800 }));
  a.items.push(newItem('text', { x: 10, y: 15, text: 'Start' }));
  const deck = { ...createBlankDeck(), frames: [a, free, b, c] };
  return { deck, a, b, c, free };
}

test('pick regular frames in layer order and drag from a stable snapshot', () => {
  const { deck, a, b, c, free } = arrangement();
  const before = structuredClone(deck);
  const frames = selectedFrames(deck, [c.id, 'stale', free.id, a.id, a.id]);
  assert.deepEqual(frames, [a, c]);
  assert.deepEqual(selectedFrames(deck, new Set([b.id])), [b]);
  assert.deepEqual(frameBounds(deck.frames), { x: -80, y: 40, w: 1320, h: 780 });
  assert.deepEqual(frameBounds([free]), { x: 0, y: 0, w: 0, h: 0 });
  const origins = frames.map(({ x, y }) => ({ x, y }));
  assert.ok(moveFrames(frames, 50, 5, origins));
  assert.ok(moveFrames(frames, 10.5, 80, origins));
  assert.equal(moveFrames(frames, 10.5, 80, origins), false);
  assert.deepEqual(frameBounds(frames), { x: -69.5, y: 120, w: 450, h: 340 });
  moveFrames(frames, 0, 0, origins);
  assert.deepEqual(deck, before);
  assert.equal(moveFrames(frames, 5, Infinity), false);
  assert.equal(moveFrames(frames, 5, 10, origins.slice(1)), false);
  assert.deepEqual(deck, before);
  moveFrames(deck.frames, 1e9, -1e9);
  assert.equal(b.x, 1e7);
  assert.equal(a.y, -1e7);
  assert.equal(b.x - a.x, 980);
  assert.equal(b.y - a.y, 600);
  assert.deepEqual(free, before.frames[1]);
  assert.deepEqual(a.items, before.frames[0].items);
  assert.deepEqual(parseDeck(JSON.stringify(deck)), deck);
});

test('align unequal frames to either edge or the center without changing layer order', () => {
  for (const [action, axis, size, fraction] of [
    ['left', 'x', 'w', 0], ['center', 'x', 'w', .5], ['right', 'x', 'w', 1],
    ['top', 'y', 'h', 0], ['middle', 'y', 'h', .5], ['bottom', 'y', 'h', 1],
  ]) {
    const { deck, free } = arrangement();
    const before = structuredClone(deck.frames);
    const bounds = frameBounds(deck.frames);
    assert.ok(arrangeFrames(deck.frames, action));
    assert.equal(arrangeFrames(deck.frames, action), false);
    deck.frames.forEach((frame, i) => {
      if (frame !== free) assert.equal(frame[axis] + fraction * frame[size], bounds[axis] + fraction * bounds[size]);
      assert.deepEqual({ ...frame, [axis]: before[i][axis] }, before[i]);
    });
    assert.deepEqual(free, before[1]);
  }
});

test('distribute with equal gaps, including a stack and a selection near the world edge', () => {
  const { deck, a, b, c, free } = arrangement();
  const before = structuredClone(deck);
  assert.equal(arrangeFrames([a, b, free], 'across'), false);
  assert.equal(arrangeFrames(deck.frames, 'unknown'), false);
  assert.deepEqual(deck, before);
  assert.ok(arrangeFrames(deck.frames, 'across'));
  assert.ok(arrangeFrames(deck.frames, 'down'));
  assert.equal(c.x - (a.x + a.w), b.x - (c.x + c.w));
  assert.equal(c.y - (a.y + a.h), b.y - (c.y + c.h));
  assert.deepEqual(frameBounds(deck.frames), frameBounds(before.frames));
  assert.deepEqual(deck.frames, [a, free, b, c]);
  a.x = b.x = c.x = 1e7;
  assert.ok(arrangeFrames(deck.frames, 'across'));
  assert.equal(a.x + a.w, b.x);
  assert.equal(b.x + b.w, c.x);
  assert.equal(c.x, 1e7);
  arrangeFrames(deck.frames, 'top');
  const [copy] = duplicateFrames(deck, [c]);
  assert.equal(copy.x + copy.w + 64, a.x);
  const row = Array.from({ length: 8 }, (_, i) => newFrame({ x: i === 7 ? 5003 : i * 30, w: 51 + i * 10 }));
  assert.ok(arrangeFrames(row, 'across'));
  const aligned = structuredClone(row);
  assert.equal(arrangeFrames(row, 'across'), false);
  assert.deepEqual(row, aligned);
});

test('duplicate only the selected story, preserving visits, branches, links and effect timing', () => {
  const { deck, a, b, c, free } = arrangement();
  const label = a.items[0];
  label.runs = [{ start: 0, end: 2, bold: true }];
  const marker = newItem('shape', { x: 12, y: 15, groupId: 'original', locked: true });
  const back = newItem('text', { x: 10, y: 20, groupId: 'original', text: 'Back' });
  c.items.push(marker, back);
  const open = newStop({ type: 'frame', frameId: a.id }, { notes: 'Private cue', automatic: true });
  const outside = newStop({ type: 'frame', frameId: b.id }, { notes: 'Unselected cue' });
  const wide = newStop({ type: 'wide', frameIds: [c.id, a.id] }, { transition: { bend: 89, duration: 920 } });
  wide.effects = [
    newEffect(label.id, 'fade-in', { motion: 'pop', duration: 420 }),
    newEffect(marker.id, 'fade-out', { start: 'with', delay: 50, motion: 'wipe' }),
    newEffect(free.items[0].id, 'appear'),
  ];
  wide.visibility = [{ itemId: label.id, visible: false }, { itemId: free.items[0].id, visible: true }];
  const detail = newStop({ type: 'object', frameId: c.id, itemId: marker.id }, { title: 'Focus' });
  const repeat = newStop({ type: 'frame', frameId: a.id }, { title: 'Revisit' });
  const crop = newStop({ type: 'region', fit: true, rect: { x: -70, y: 55, w: 120, h: 65 } });
  const part = newSection('Chapter'), branch = newSection('Branch'), skipped = newSection('Unrelated');
  branch.children.push(detail, outside, crop);
  part.children.push(open, wide, branch, repeat);
  skipped.children.push(newStop({ type: 'frame', frameId: b.id }));
  deck.story.push(newStop({ type: 'canvas' }), part, skipped,
    newStop({ type: 'wide', frameIds: [a.id, c.id, b.id] }),
    newStop({ type: 'region', rect: { x: -100, y: 10, w: 1500, h: 1000 } }));
  label.jumpId = detail.id;
  marker.jumpId = outside.id;
  back.jumpId = open.id;
  deck.connections.push(newConnection(a.id, c.id, 'Then'), newConnection(c.id, b.id, 'Excluded'));
  const before = structuredClone(deck);
  const [first, second] = duplicateFrames(deck, [c, a, free], 1800, -80);
  assert.equal(deck.frames.length, 6);
  assert.equal(deck.story.length, before.story.length + 1);
  assert.deepEqual(deck.frames.slice(0, 4), before.frames);
  assert.deepEqual(deck.story.slice(0, -1), before.story);
  assert.deepEqual(deck.connections.slice(0, -1), before.connections);
  assert.equal(second.x - first.x, c.x - a.x);
  assert.equal(second.y - first.y, c.y - a.y);
  assert.deepEqual(first.items[0].runs, label.runs);
  assert.notEqual(first.items[0].runs, label.runs);
  assert.equal(second.items[0].groupId, second.items[1].groupId);
  assert.notEqual(second.items[0].groupId, marker.groupId);
  assert.ok(second.items[0].locked);
  const chapter = deck.story.at(-1);
  assert.equal(chapter.title, 'Chapter');
  assert.equal(chapter.children[2].title, 'Branch');
  const visits = storySteps({ story: [chapter] });
  assert.deepEqual(visits.map(s => s.target.type), ['frame', 'wide', 'object', 'region', 'frame']);
  const [start, overview, zoom, region, last] = visits;
  assert.ok(start.automatic && visits.every(s => viewForStop(deck, s)));
  assert.deepEqual(visits.map(s => s.notes), ['Private cue', '', '', '', '']);
  start.notes = 'New cue';
  assert.equal(open.notes, 'Private cue');
  assert.equal(first.items[0].jumpId, zoom.id);
  assert.equal(second.items[1].jumpId, start.id);
  assert.ok(!('jumpId' in second.items[0]));
  assert.deepEqual(zoom.target, { type: 'object', frameId: second.id, itemId: second.items[0].id });
  assert.equal(last.target.frameId, first.id);
  assert.deepEqual(region.target, { type: 'region', fit: true, rect: { x: 1730, y: -25, w: 120, h: 65 } });
  assert.deepEqual(overview.target.frameIds, [second.id, first.id]);
  assert.deepEqual(overview.transition, wide.transition);
  assert.deepEqual(overview.visibility, [{ itemId: first.items[0].id, visible: false }]);
  const { effects, cues } = timelineForStop(deck, overview);
  assert.equal(cues.length, 1);
  assert.deepEqual(effects.map(e => e.itemId), [first.items[0].id, second.items[0].id]);
  assert.equal(effects[1].motion, 'wipe');
  assert.equal(effects[1].delay, 50);
  assert.equal(deck.connections.length, 3);
  const { from, to, label: caption } = deck.connections.at(-1);
  assert.deepEqual([from, to, caption], [first.id, second.id, 'Then']);
  const ids = [...deck.frames.flatMap(frame => [frame, ...frame.items]), ...deck.connections,
    ...storyEntries(deck).flatMap(({ node }) => [node, ...(node.effects ?? [])])].map(o => o.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual(parseDeck(JSON.stringify(deck)), deck);
});

test('duplicated charts stay editable and automatic placement clears existing artwork', () => {
  const { deck, a, free } = arrangement();
  a.w = 800;
  a.h = 450;
  a.items = chartItems({ type: 'bar', title: 'Forecast', color: '#674ac8', series: ['Plan', 'Actual'],
    rows: [{ label: 'East', value: [10, 21] }, { label: 'West', value: [19, 13] }] });
  free.items.push(newItem('shape', { x: 950, y: 50, w: 300, h: 100 }));
  assert.deepEqual(duplicateFrames(deck, [free]), []);
  const [copy] = duplicateFrames(deck, [a]);
  assert.equal(copy.x, 1314);
  assert.equal(copy.y, a.y);
  assert.equal(deck.story.length, 0);
  assert.deepEqual(chartSpec(copy.items), chartSpec(a.items));
  assert.notEqual(copy.items[0].groupId, a.items[0].groupId);
  assert.deepEqual(parseDeck(JSON.stringify(deck)), deck);
});

test('curved relationships stay in the wide camera when moved, resized and reversed', async () => {
  const {connectionRoute,connectedBounds,pointOnCurve} = await import('../../web/core/story.js');
  const deck = createBlankDeck();
  const a = newFrame({x:0,y:0,w:460,h:200}), b = newFrame({x:0,y:0,w:180,h:310});
  deck.frames.push(a,b);
  const link = newConnection(a.id,b.id,'follows',{heads:'both',color:'#173344',weight:5,dash:'dotted'});
  deck.connections.push(link);
  assert.deepEqual(parseDeck(JSON.stringify(deck)).connections,[link]);
  const check = () => {
    const curve = connectionRoute(a,b,link.bend);
    const reverse = connectionRoute(b,a,-link.bend);
    const bounds = connectedBounds(deck);
    const near = (x,y) => Math.abs(x-y)<1e-5;
    for (let i=0; i<=100; ++i) {
      const p = pointOnCurve(curve,i/100), q = pointOnCurve(reverse,1-i/100);
      assert(near(p.x,q.x) && near(p.y,q.y));
      assert(p.x >= bounds.x-.01 && p.x <= bounds.x+bounds.w+.01);
      assert(p.y >= bounds.y-.01 && p.y <= bounds.y+bounds.h+.01);
    }
    const outside = (p,f) => p.x<f.x || p.x>f.x+f.w || p.y<f.y || p.y>f.y+f.h;
    assert(outside(curve.start,a) && outside(curve.end,b));
  };
  for (let k=0;k<48;++k) {
    b.x=Math.round(2000*Math.cos(k)); b.y=Math.round(1200*Math.sin(k));
    a.w = 100+10*k;
    b.h = 50+8*k;
    for (const bend of [-100,-65,-20,-1,0,1,16,75,100]) {
      link.bend=bend;
      check();
    }
  }
  const twin = {...a,id:b.id};
  const overlap = connectionRoute(a,twin);
  assert.notDeepEqual(overlap.start,overlap.end);
  assert(Number.isFinite(overlap.x+overlap.y));
});
