import { t } from '../i18n/index.js';
// Geometry here is in frame coordinates. Only handle sizes and snap tolerance use screen pixels.
import { boundsForFrames, visualBox } from '../core/story.js';
import { makeId, newItem } from '../core/model.js';

export function duplicateItems(items, dx = 0, dy = 0) {
  const groups = new Map();
  return items.map(item => {
    const copy = newItem(item.type, { ...item, x: item.x + dx, y: item.y + dy });
    // Ordinary copies own independent data. Reuse data explicitly links cards.
    delete copy.dataId;
    if (item.groupId) {
      const chart = item.groupId.startsWith('chart-');
      if (chart && item.id.startsWith('plot-')) copy.id = makeId(item.id.split('-').slice(0, 2).join('-'));
      if (!groups.has(item.groupId)) groups.set(item.groupId, makeId(chart ? 'chart' : item.groupId.startsWith('diagram-') ? 'diagram' : 'group'));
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

// Layer rows run front-to-back, while the canvas paints back-to-front.
// Keep the group's internal order even when its members were interleaved.
export function moveLayer(frame, itemId, aboveId) {
  const members = new Set(groupMembers(frame, itemId));
  if (!members.size || [...members].some(item => item.locked)) return;
  const others = frame.items.filter(item => !members.has(item));
  let index = 0;
  if (aboveId != null) {
    const anchor = groupMembers(frame, aboveId).at(-1);
    if (!anchor || members.has(anchor)) return;
    index = others.indexOf(anchor) + 1;
  }
  others.splice(index, 0, ...members);
  return others.some((item, i) => item !== frame.items[i]) ? others : undefined;
}

export function groupSelection(frame, items, release) {
  const groupId = makeId('group');
  const ids = new Set(items.map(item => item.groupId).filter(Boolean));
  for (const item of frame.items) {
    if (ids.has(item.groupId)) {
      delete item.groupId;
      delete item.chartData;
      delete item.dataId;
    }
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

// A selected library diagram can be grabbed between its pieces. Leave gaps
// in an arbitrary multi-selection open for picking and panning.
export function diagramGrip(items) {
  const group = items[0]?.groupId;
  if (items.length < 2 || !group?.startsWith('diagram-') ||
      items.some(item => item.locked || item.groupId !== group)) return '';
  const {x, y, w, h} = boundsForFrames(items);
  return `<span class="diagram-grip" aria-hidden="true" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px"></span>`;
}

export function selectionHandles(items, scale) {
  if (!items.length || items.some(item => item.locked)) return '';
  const rect = selectionBox(items);
  const collective = items.length > 1;
  const data = collective ? '' : ' data-item-id="' + items[0].id + '"';
  return `<div class="transform-controls${collective ? ' collective' : ''}"
      style="left:${rect.x}px;top:${rect.y}px;width:${rect.w}px;height:${rect.h}px;transform:rotate(${rect.rotation || 0}deg);--handle-scale:${1 / scale}">
      <span class="rotate-handle" data-rotate${data} title="${t('Rotate · Shift for 15° steps')}" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 11a7 7 0 1 0-2 6M19 5v6h-6"/></svg>
      </span>
      <span class="resize-handle item-resize" data-resize${data} title="${t('Resize · Shift to keep proportions')}" aria-hidden="true"></span>
    </div>`;
}

export function beginTransform(items, pointer, frame) {
  // For a single selection the box is the live item. Every pointer move
  // must use the geometry at pointerdown, including after a direction change.
  const box = { ...selectionBox(items) };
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

// Prefer the first open area near the usual insertion point. Score a bounded
// grid, independent of the number of items on the canvas. Explicit drops skip it.
export function suggestPlacement(frame, item, obstacles) {
  const box = visualBox(item);
  const x = item.x, y = item.y, w = box.w, h = box.h;
  const roomX = frame.w - w, roomY = frame.h - h;
  if (roomX < 0 || roomY < 0 || !obstacles.length) return;
  const margin = Math.min(8, frame.w * .02, frame.h * .02);
  let cost = Infinity;
  function candidate(left, top) {
    left = Math.max(0, Math.min(roomX, left));
    top = Math.max(0, Math.min(roomY, top));
    const distance = Math.hypot((left - box.x) / frame.w, (top - box.y) / frame.h);
    let loss = distance * .025;
    for (const other of obstacles) {
      const dx = Math.min(left + w, other.x + other.w + margin) - Math.max(left, other.x - margin);
      const dy = Math.min(top + h, other.y + other.h + margin) - Math.max(top, other.y - margin);
      if (dx > 0 && dy > 0) loss += dx * dy * (other.weight || 1) / (w * h);
      if (loss >= cost) return;
    }
    cost = loss;
    item.x = Math.round(x + left - box.x);
    item.y = Math.round(y + top - box.y);
  }
  candidate(box.x, box.y);
  if (!cost) return;
  for (let row = 0; row <= 12; row++) {
    for (let col = 0; col <= 12; col++) {
      candidate(margin + (roomX - 2 * margin) * col / 12, margin + (roomY - 2 * margin) * row / 12);
    }
  }
}

// A native dialog provides focus containment, Escape and a clickable backdrop.
// Its buttons use the same commands as the keyboard and inspector.
export function commandMenu({ x, y, title, commands, icon }) {
  const menu = document.createElement('dialog');
  menu.id = 'canvas-commands';
  menu.setAttribute('aria-labelledby', 'canvas-command-title');
  const label = document.createElement('h2');
  label.id = 'canvas-command-title';
  label.textContent = title;
  menu.append(label);
  const buttons = [];
  for (const [id, glyph, caption, run, hint] of commands) {
    const button = document.createElement('button');
    button.dataset.command = id;
    button.innerHTML = icon(glyph);
    button.append(document.createTextNode(caption));
    if (hint) {
      const key = document.createElement('kbd');
      key.textContent = hint;
      button.append(key);
    }
    button.onclick = () => {
      menu.close();
      menu.remove();
      run();
    };
    menu.append(button);
    buttons.push(button);
  }
  menu.onkeydown = event => {
    const index = buttons.indexOf(document.activeElement);
    const target = { ArrowUp: index - 1, ArrowDown: index + 1, Home: 0, End: buttons.length - 1 };
    if (!Object.hasOwn(target, event.key)) return;
    event.preventDefault();
    buttons[(target[event.key] + buttons.length) % buttons.length].focus();
  };
  // A long press can synthesize a click on the menu just opened at
  // pointerup. Require a fresh press before acting, including on the backdrop.
  let pressed = false;
  menu.addEventListener('pointerdown', () => { pressed = true; }, true);
  menu.addEventListener('click', event => {
    if (event.detail && !pressed) {
      event.preventDefault();
      event.stopImmediatePropagation();
    } else if (event.target === menu) menu.close();
  }, true);
  const dismiss = () => menu.close();
  menu.onclose = () => {
    window.removeEventListener('resize', dismiss);
    menu.remove();
  };
  document.body.append(menu);
  menu.showModal();
  menu.style.left = Math.max(8, Math.min(x, innerWidth - menu.offsetWidth - 8)) + 'px';
  menu.style.top = Math.max(8, Math.min(y, innerHeight - menu.offsetHeight - 8)) + 'px';
  window.addEventListener('resize', dismiss);
}
