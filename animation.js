import { viewForStop, visualBox } from './story.js';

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
        const box = visualBox(item);
        if (frame.free) return box.x < rect.x + rect.w && box.y < rect.y + rect.h &&
          box.x + box.w > rect.x && box.y + box.h > rect.y;
        const left = frame.x + Math.max(0, box.x);
        const top = frame.y + Math.max(0, box.y);
        const right = frame.x + Math.min(frame.w, box.x + box.w);
        const bottom = frame.y + Math.min(frame.h, box.y + box.h);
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
