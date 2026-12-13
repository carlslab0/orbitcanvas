// Geometry here is in frame coordinates. Only handle sizes and snap tolerance use screen pixels.
import { boundsForFrames, visualBox } from './story.js';
import { makeId, newItem } from './model.js';

export function duplicateItems(items, dx = 0, dy = 0) {
  const groups = new Map();
  return items.map(item => {
    const copy = newItem(item.type, { ...item, x: item.x + dx, y: item.y + dy });
    if (item.groupId) {
      const chart = item.groupId.startsWith('chart-');
      if (chart && item.id.startsWith('plot-')) copy.id = makeId(item.id.split('-').slice(0, 2).join('-'));
      if (!groups.has(item.groupId)) groups.set(item.groupId, makeId(chart ? 'chart' : 'group'));
      copy.groupId = groups.get(item.groupId);
    }
    return copy;
  });
}

export function groupMembers(frame, id, individual = false) {
  const item = frame.items.find(entry => entry.id === id);
  if (!item) return [];
  return individual || !item.groupId ? [item] : frame.items.filter(entry => entry.groupId === item.groupId);
}

export function groupSelection(frame, items, release) {
  const groupId = makeId('group');
  const ids = new Set(items.map(item => item.groupId).filter(Boolean));
  for (const item of frame.items) {
    if (ids.has(item.groupId)) delete item.groupId;
  }
  if (!release) for (const item of items) item.groupId = groupId;
}

const radians = degrees => degrees * Math.PI / 180;
const center = rect => ({ x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 });
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
function rotate(point, origin, degrees) {
  const angle = radians(degrees), dx = point.x - origin.x, dy = point.y - origin.y;
  return {
    x: origin.x + dx * Math.cos(angle) - dy * Math.sin(angle),
    y: origin.y + dx * Math.sin(angle) + dy * Math.cos(angle),
  };
}
function selectionBox(items) {
  return items.length === 1 ? items[0] : boundsForFrames(items);
}

export function selectionHandles(items, scale) {
  if (!items.length || items.some(item => item.locked)) return '';
  const rect = selectionBox(items);
  const collective = items.length > 1;
  const data = collective ? '' : ' data-item-id="' + items[0].id + '"';
  return `<div class="transform-controls${collective ? ' collective' : ''}"
      style="left:${rect.x}px;top:${rect.y}px;width:${rect.w}px;height:${rect.h}px;transform:rotate(${rect.rotation || 0}deg);--handle-scale:${1 / scale}">
      <span class="rotate-handle" data-rotate${data} title="Rotate · Shift for 15° steps" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 11a7 7 0 1 0-2 6M19 5v6h-6"/></svg>
      </span>
      <span class="resize-handle item-resize" data-resize${data} title="Resize · Shift to keep proportions" aria-hidden="true"></span>
    </div>`;
}

export function beginTransform(items, pointer, frame) {
  const box = selectionBox(items);
  const origin = center(box);
  const degree = box.rotation || 0;
  const anchor = rotate({ x: box.x, y: box.y }, origin, degree);
  const start = { x: pointer.x - frame.x, y: pointer.y - frame.y };
  const theta = pt => Math.atan2(pt.y - origin.y, pt.x - origin.x) * 180 / Math.PI;
  const originals = items.map(item => ({ item, ...center(item), angle: item.rotation || 0, w: item.w, h: item.h,
    fontSize: item.fontSize ?? Math.max(12, Math.min(36, frame.w * .042)), stroke: item.strokeWidth }));
  const point = pointer => ({ x: pointer.x - frame.x, y: pointer.y - frame.y });
  return {
    turn(pointer, constrain) {
      let delta = theta(point(pointer)) - theta(start);
      const step = constrain ? 15 : 1;
      delta = Math.round((degree + delta) / step) * step - degree;
      for (const original of originals) {
        const { item } = original;
        const next = rotate(original, origin, delta);
        item.x = next.x - item.w / 2;
        item.y = next.y - item.h / 2;
        item.rotation = ((original.angle + delta) % 360 + 360) % 360;
      }
    },
    resize(pointer, constrain) {
      const cursor = point(pointer);
      const startLocal = rotate(start, anchor, -degree);
      const currentLocal = rotate(cursor, anchor, -degree);
      let w = Math.min(100000, Math.max(1, box.w + currentLocal.x - startLocal.x));
      let h = Math.min(100000, Math.max(1, box.h + currentLocal.y - startLocal.y));
      const uniform = constrain || items.length > 1;
      if (uniform) {
        const factor = Math.min(100000 / Math.max(box.w, box.h), Math.max(1 / Math.min(box.w, box.h),
          distance(cursor, anchor) / Math.max(1, distance(start, anchor))));
        w = box.w * factor;
        h = box.h * factor;
      }
      for (const original of originals) {
        const { item } = original;
        const next = items.length === 1 ? rotate({ x: anchor.x + w / 2, y: anchor.y + h / 2 }, anchor, degree)
          : { x: anchor.x + (original.x - anchor.x) * w / box.w, y: anchor.y + (original.y - anchor.y) * h / box.h };
        item.w = Math.max(1, original.w * w / box.w);
        item.h = Math.max(1, original.h * h / box.h);
        item.x = next.x - item.w / 2;
        item.y = next.y - item.h / 2;
        if (uniform && item.type === 'text') item.fontSize = Math.max(6, Math.min(500, original.fontSize * h / box.h));
        if (uniform && original.stroke) item.strokeWidth = Math.min(4096, original.stroke * h / box.h);
      }
    },
  };
}

export function snapTargets(deck, frame, selected) {
  const targets = [];
  for (const layer of deck.frames) {
    if (!layer.free && (layer !== frame || selected.length)) targets.push(layer);
    if (!selected.length && !layer.free) continue;
    if (layer !== frame && !layer.free && !frame.free) continue;
    for (const item of layer.items) {
      if (selected.includes(item)) continue;
      const rect = visualBox(item);
      rect.x += layer.x;
      rect.y += layer.y;
      targets.push(rect);
    }
  }
  return targets;
}

export function snapMove(box, targets, dx, dy, scale) {
  const guides = [];
  function align(axis, cross, size, other, delta, perpendicular) {
    let best = 5 / scale, correction = 0, guide;
    const min = box[cross] + perpendicular;
    const max = min + box[other];
    for (const target of targets) {
      if (min - target[cross] - target[other] > 420 / scale || target[cross] - max > 420 / scale) continue;
      // Matching centers or corresponding edges first keeps nearby objects predictable.
      for (const [a, b] of [[.5,.5],[0,0],[1,1],[1,0],[0,1]]) {
        const position = target[axis] + target[size] * a;
        const diff = position - (box[axis] + delta + box[size] * b);
        if (Math.abs(diff) >= best) continue;
        best = Math.abs(diff);
        correction = diff;
        guide = { axis, position, from: Math.min(min, target[cross]), to: Math.max(max, target[cross] + target[other]) };
      }
    }
    if (guide) guides.push(guide);
    return delta + correction;
  }
  return { dx: align('x', 'y', 'w', 'h', dx, dy), dy: align('y', 'x', 'h', 'w', dy, dx), guides };
}

export function guideMarkup(guides, scale) {
  return (guides || []).map(({ axis, position, from, to }) => {
    const start = from - 10 / scale, length = to - from + 20 / scale;
    const style = axis === 'x'
      ? `left:${position}px;top:${start}px;width:${1.5 / scale}px;height:${length}px`
      : `top:${position}px;left:${start}px;height:${1.5 / scale}px;width:${length}px`;
    return '<span class="snap-guide" style="' + style + '"></span>';
  }).join('');
}
