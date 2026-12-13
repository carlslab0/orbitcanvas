export const DEFAULT_MOVE = Object.freeze({ bend: 0, duration: 620 });

export function storyEntries(deck) {
  const entries = [];
  function visit(siblings, parent, depth, ancestors) {
    siblings.forEach((node, index) => {
      entries.push({ node, siblings, parent, index, depth, ancestors });
      if (node.type === 'section') visit(node.children, node, depth + 1, [...ancestors, node.id]);
    });
  }
  visit(deck.story, null, 0, []);
  return entries;
}

export function storySteps(deck) {
  return storyEntries(deck).map(({ node }) => node).filter((node) => node.type === 'stop');
}

export function frameStop(deck, frameId) {
  if (deck.frames.some(frame => frame.id === frameId && frame.free)) {
    return storySteps(deck).find(stop => stop.target.type === 'canvas');
  }
  return storySteps(deck).find(({ target }) => target.type === 'frame' && target.frameId === frameId);
}

// All camera fitting, marquee selection and alignment use the visible bounding box.
export function visualBox(item) {
  if (!item.rotation) return { x: item.x, y: item.y, w: item.w, h: item.h };
  const theta = item.rotation * Math.PI / 180;
  const c = Math.abs(Math.cos(theta)), s = Math.abs(Math.sin(theta));
  const w = item.w * c + item.h * s, h = item.h * c + item.w * s;
  return { x: item.x + (item.w - w) / 2, y: item.y + (item.h - h) / 2, w, h };
}

// The free layer uses world coordinates. Its transparent wrapper has no camera bounds.
export function canvasBoxes(frames) {
  return frames.flatMap(frame => frame.free ? frame.items.map(visualBox) : [frame.rotation ? visualBox(frame) : frame]);
}

export function boundsForFrames(frames) {
  frames = canvasBoxes(frames);
  if (!frames.length) return { x: 0, y: 0, w: 0, h: 0 };
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const { x, y, w, h } of frames) {
    left = Math.min(left, x);
    top = Math.min(top, y);
    right = Math.max(right, x + w);
    bottom = Math.max(bottom, y + h);
  }
  return { x: left, y: top, w: right - left, h: bottom - top };
}

function intersection(a, b) {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const w = Math.min(a.x + a.w, b.x + b.w) - x;
  const h = Math.min(a.y + a.h, b.y + b.h) - y;
  return w > 0 && h > 0 ? { x, y, w, h } : null;
}

export function viewForStop(deck, stop) {
  const target = stop?.target ?? { type: 'canvas' };
  const frame = deck.frames.find(({ id }) => id === target.frameId);
  switch (target.type) {
    case 'frame':
      return frame ? { rect: frame, frameIds: [frame.id], wide: false, maxScale: 2.2 } : null;
    case 'object': {
      const item = frame?.items.find(({ id }) => id === target.itemId);
      const box = item && visualBox(item);
      const rect = frame?.free ? box : box && intersection(frame, { ...box, x: frame.x + box.x, y: frame.y + box.y });
      return rect ? { rect, frameIds: [frame.id], wide: false, maxScale: 6 } : null;
    }
    case 'region':
      return {
        rect: target.rect, wide: true, maxScale: target.fit === true ? 72 : 6,
        frameIds: deck.frames.filter(candidate => canvasBoxes([candidate]).some(box => intersection(box, target.rect))).map(({ id }) => id),
      };
    case 'wide': {
      const frames = deck.frames.filter(({ id }) => target.frameIds.includes(id));
      return frames.length >= 2 ? {
        rect: boundsForFrames(frames), frameIds: frames.map(({ id }) => id), wide: true, maxScale: 2.2,
      } : null;
    }
    case 'canvas':
      return { rect: boundsForFrames(deck.frames), frameIds: deck.frames.map(({ id }) => id), wide: true, maxScale: 2.2 };
    default:
      return null;
  }
}

export function motionCurve(from, to, bend = 0) {
  const start = { x: from.x + from.w / 2, y: from.y + from.h / 2 };
  const end = { x: to.x + to.w / 2, y: to.y + to.h / 2 };
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const distance = Math.hypot(dx, dy);
  const normal = distance ? { x: -dy / distance, y: dx / distance } : { x: 0, y: -1 };
  return {
    start, end, normal,
    control: { x: (start.x + end.x) / 2 + 2 * normal.x * bend, y: (start.y + end.y) / 2 + 2 * normal.y * bend },
  };
}

export function pointOnCurve({ start, end, control }, progress) {
  const remaining = 1 - progress;
  return {
    x: remaining ** 2 * start.x + 2 * remaining * progress * control.x + progress ** 2 * end.x,
    y: remaining ** 2 * start.y + 2 * remaining * progress * control.y + progress ** 2 * end.y,
  };
}
