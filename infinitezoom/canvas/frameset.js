// Frame geometry is in world coordinates. Objects stay in their frame's local
// coordinates. The editor wraps each gesture in its existing history transaction.
import { duplicateItems } from './creative.js';
import { mapHeadingIds } from '../core/animation.js';
import { copyPoses, newConnection, newEffect, newFrame, newSection, newStop } from '../core/model.js';
import { boundsForFrames, canvasBoxes, viewForStop } from '../core/story.js';

const LIMIT = 1e7; // model.js positionOr
const regular = frame => !frame.free;

export function selectedFrames(deck, ids) {
  const selected = new Set(ids);
  return deck.frames.filter(frame => regular(frame) && selected.has(frame.id));
}

export function frameBounds(frames) {
  return boundsForFrames(frames.filter(regular));
}

// Supply a parallel array of {x, y} captured at pointerdown for absolute drag
// deltas. Without it, each call nudges from the current positions.
export function moveFrames(frames, dx, dy, origins = frames) {
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return false;
  for (const [i, frame] of frames.entries()) {
    if (frame.free) continue;
    const origin = origins[i];
    if (!Number.isFinite(origin?.x) || !Number.isFinite(origin?.y)) return false;
    // Clamp the shared translation, never the individual frames.
    dx = Math.max(-LIMIT - origin.x, Math.min(LIMIT - origin.x, dx));
    dy = Math.max(-LIMIT - origin.y, Math.min(LIMIT - origin.y, dy));
  }
  let changed = false;
  for (const [i, frame] of frames.entries()) {
    if (frame.free) continue;
    const x = origins[i].x + dx, y = origins[i].y + dy;
    if (frame.x !== x || frame.y !== y) changed = true;
    frame.x = x;
    frame.y = y;
  }
  return changed;
}

export function arrangeFrames(frames, action) {
  const selected = frames.filter(regular);
  const distribute = action === 'across' || action === 'down';
  if (selected.length < (distribute ? 3 : 2)) return false;
  const horizontal = ['left', 'center', 'right', 'across'].includes(action);
  if (!horizontal && !['top', 'middle', 'bottom', 'down'].includes(action)) return false;
  const axis = horizontal ? 'x' : 'y', size = horizontal ? 'w' : 'h';
  const bounds = frameBounds(selected);
  let positions;
  if (distribute) {
    // Keep the outside edges when possible. Spread a stack instead of
    // introducing negative gaps that can reverse the order of small frames.
    selected.sort((a, b) => a[axis] - b[axis]);
    const occupied = selected.reduce((sum, frame) => sum + frame[size], 0);
    const gap = Math.max(0, (bounds[size] - occupied) / (selected.length - 1));
    let cursor = bounds[axis];
    positions = selected.map(frame => {
      const start = cursor;
      cursor += frame[size] + gap;
      return start;
    });
  } else {
    const edge = ['center', 'middle'].includes(action) ? .5 : ['right', 'bottom'].includes(action) ? 1 : 0;
    positions = selected.map(frame => bounds[axis] + edge * (bounds[size] - frame[size]));
  }
  const shift = Math.min(0, LIMIT - positions.reduce((end, value) => Math.max(end, value), -LIMIT));
  if (positions.some(value => value + shift < -LIMIT)) return false;
  // Fractional gaps can accumulate rounding error. Repeating an arrangement
  // must leave coordinates and history untouched when it already matches.
  if (selected.every((frame, i) => Math.abs(frame[axis] - (positions[i] + shift)) < 1e-7)) return false;
  selected.forEach((frame, i) => { frame[axis] = positions[i] + shift; });
  return true;
}

function beside(deck, frames, dy) {
  const bounds = frameBounds(frames);
  bounds.y += dy;
  const obstacles = canvasBoxes(deck.frames).filter(box =>
    box.y < bounds.y + bounds.h && box.y + box.h > bounds.y);
  let x = bounds.x + bounds.w + 64;
  for (const box of obstacles.sort((a, b) => a.x - b.x)) {
    if (x + bounds.w + 64 <= box.x) break;
    x = Math.max(x, box.x + box.w + 64);
  }
  if (frames.every(frame => frame.x + x - bounds.x <= LIMIT)) return x - bounds.x;
  // At the right edge, find a clear slot to the left instead.
  x = bounds.x - bounds.w - 64;
  for (const box of obstacles.sort((a, b) => (b.x + b.w) - (a.x + a.w))) {
    if (x >= box.x + box.w + 64) break;
    x = Math.min(x, box.x - bounds.w - 64);
  }
  return x - bounds.x;
}

// Copy only self-contained views. The source story and free layer are never
// modified. A second pass resolves forward jumps after all new stops exist.
export function duplicateFrames(deck, frames, dx, dy = 0) {
  const sources = selectedFrames(deck, frames.map(frame => frame.id));
  if (!sources.length) return [];
  dx ??= beside(deck, sources, dy);
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return [];
  const frameIds = new Map(), itemIds = new Map(), stopIds = new Map();
  const copies = sources.map(source => {
    const copy = newFrame(source);
    frameIds.set(source.id, copy.id);
    copy.items = duplicateItems(source.items);
    mapHeadingIds(source, copy, itemIds);
    source.items.forEach((item, index) => itemIds.set(item.id, copy.items[index].id));
    return copy;
  });
  moveFrames(copies, dx, dy);
  const inside = id => frameIds.has(id);

  function copyTarget(stop) {
    const target = stop.target;
    if (target.type === 'frame' && inside(target.frameId)) {
      return { type: 'frame', frameId: frameIds.get(target.frameId) };
    }
    if (target.type === 'object' && inside(target.frameId) && viewForStop(deck, stop)) {
      return { type: 'object', frameId: frameIds.get(target.frameId), itemId: itemIds.get(target.itemId) };
    }
    if (target.type === 'wide' && target.frameIds.length >= 2 && target.frameIds.every(inside)) {
      return { type: 'wide', frameIds: target.frameIds.map(id => frameIds.get(id)) };
    }
    if (target.type === 'region') {
      const ids = viewForStop(deck, stop).frameIds;
      if (!ids.length || !ids.every(inside)) return;
      const rect = { ...target.rect };
      rect.x += copies[0].x - sources[0].x;
      rect.y += copies[0].y - sources[0].y;
      if (Math.abs(rect.x) <= LIMIT && Math.abs(rect.y) <= LIMIT) return { ...target, rect };
    }
  }

  function copyStory(nodes) {
    return nodes.flatMap(node => {
      if (node.type === 'section') {
        const children = copyStory(node.children);
        return children.length ? [{ ...newSection(node.title), children }] : [];
      }
      const target = copyTarget(node);
      if (!target) return [];
      // This copy stays inside the same private deck, like duplicateFrame.
      const { title, notes, transition, automatic } = node;
      const copy = newStop(target, { title, notes, transition, automatic, stage: node.stage ?? null });
      stopIds.set(node.id, copy.id);
      copyPoses(node, copy, itemIds);
      copy.effects = node.effects.filter(effect => itemIds.has(effect.itemId))
        .map(effect => newEffect(itemIds.get(effect.itemId), effect.kind, effect));
      copy.visibility = node.visibility.filter(entry => itemIds.has(entry.itemId))
        .map(({ itemId, visible }) => ({ itemId: itemIds.get(itemId), visible }));
      return [copy];
    });
  }

  const story = copyStory(deck.story);
  for (const frame of copies) {
    for (const item of frame.items) {
      if (stopIds.has(item.jumpId)) item.jumpId = stopIds.get(item.jumpId);
      else delete item.jumpId;
    }
  }
  const connections = deck.connections.filter(link => inside(link.from) && inside(link.to))
    .map(link => newConnection(frameIds.get(link.from), frameIds.get(link.to), link.label, link));
  deck.frames.push(...copies);
  deck.story.push(...story);
  deck.connections.push(...connections);
  return copies;
}
