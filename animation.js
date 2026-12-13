import { viewForStop } from './story.js';

export const EFFECT_LABELS = Object.freeze({
  appear: 'Appear',
  'fade-in': 'Fade in',
  'fade-out': 'Fade out',
});

export function objectsInStop(deck, stop) {
  const view = stop && viewForStop(deck, stop);
  if (!view) return [];
  const visibleFrames = new Set(view.frameIds);
  const { target } = stop;
  return deck.frames.flatMap((frame) => visibleFrames.has(frame.id)
    ? frame.items.filter((item) => {
        if (target.type === 'object') return item.id === target.itemId;
        if (target.type !== 'region') return true;
        const { rect } = target;
        if (frame.free) return item.x < rect.x + rect.w && item.y < rect.y + rect.h &&
          item.x + item.w > rect.x && item.y + item.h > rect.y;
        const left = frame.x + Math.max(0, item.x);
        const top = frame.y + Math.max(0, item.y);
        const right = frame.x + Math.min(frame.w, item.x + item.w);
        const bottom = frame.y + Math.min(frame.h, item.y + item.h);
        return Math.max(left, rect.x) < Math.min(right, rect.x + rect.w) &&
          Math.max(top, rect.y) < Math.min(bottom, rect.y + rect.h);
      }).map((item) => ({ frame, item }))
    : []);
}

export function timelineForStop(deck, stop) {
  const items = new Set(objectsInStop(deck, stop).map(({ item }) => item.id));
  const effects = (stop?.effects ?? []).filter(({ itemId }) => items.has(itemId));
  const starting = new Map((stop?.visibility ?? []).map(({ itemId, visible }) => [itemId, visible]));
  const initial = new Map();
  for (const { itemId, kind } of effects) {
    if (!initial.has(itemId)) initial.set(itemId, starting.get(itemId) ?? (kind === 'fade-out'));
  }
  return { effects, initial };
}

export function visibilityAt({ effects, initial }, cursor) {
  const visibility = new Map(initial);
  for (const { itemId, kind } of effects.slice(0, cursor)) {
    visibility.set(itemId, kind !== 'fade-out');
  }
  return visibility;
}
