import { viewForStop, visualBox } from './story.js';

// A built-in heading is a stable slot on its frame. Keep the v8 strings as
// the sole source of text and the existing CSS as the sole source of layout.
// Empty slots retain their identity so refilling one restores its cues.
const roles = { eyebrow: 'kicker', title: 'title', subtitle: 'subtitle' };
export function headingId(frame, field) {
  return frame.headingIds?.[field] ?? 'heading-' + field + '-' + frame.id;
}

export function headingObjects(frame) {
  if (!frame || frame.free) return [];
  return Object.entries(roles).map(([field, role]) => ({
    id: headingId(frame, field), type: 'heading', field, role, text: frame[field] || '',
  }));
}

export function mapHeadingIds(source, copy, ids) {
  for (const { id, field } of headingObjects(source)) ids.set(id, headingId(copy, field));
}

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
    ? [...frame.items, ...headingObjects(frame)].filter((item) => {
        if (target.type === 'object') return item.id === target.itemId;
        // A region may intersect only a corner of the frame. Headings have
        // CSS-dependent bounds, so offer them on whole-frame views only.
        if (item.type === 'heading') return target.type !== 'region' && item.text.trim();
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

// A cue is one press of Next. Never start conflicting animations on a single
// target. If a grouped edit would do so, give the next action its own click.
export function effectCues(effects) {
  const cues = [];
  let members, end, offset;
  for (const effect of effects) {
    if (!members || !['with', 'after'].includes(effect.start) || members.has(effect.itemId)) {
      members = new Set();
      cues.push([]);
      end = offset = 0;
    }
    members.add(effect.itemId);
    if (effect.start === 'after') offset = end;
    const duration = effect.kind === 'appear' ? 0 : (effect.duration ?? 300);
    const wait = offset + (effect.delay ?? 0);
    end = Math.max(end, wait + duration);
    const cue = { itemId:effect.itemId, kind:effect.kind, motion:effect.motion || 'fade', duration, wait };
    if (effect.motion === 'path' && effect.path) cue.path = effect.path;
    cues.at(-1).push(cue);
  }
  return cues;
}

export function timelineForStop(deck, stop) {
  const items = new Set(objectsInStop(deck, stop).map(({ item }) => item.id));
  const effects = (stop?.effects ?? []).filter(({ itemId }) => items.has(itemId));
  const starting = new Map((stop?.visibility ?? []).map(({ itemId, visible }) => [itemId, visible]));
  const initial = new Map();
  for (const { itemId, kind } of effects) {
    if (!initial.has(itemId)) initial.set(itemId, starting.get(itemId) ?? (kind === 'fade-out'));
  }
  const poses = stop?.poses?.filter(pose => items.has(pose.itemId));
  return { effects, initial, cues: effectCues(effects), ...(poses?.length ? {poses} : {}) };
}

export function visibilityAt({ cues, initial }, cursor) {
  const visibility = new Map(initial);
  for (const cue of cues.slice(0, cursor)) for (const { itemId, kind } of cue) {
    visibility.set(itemId, kind !== 'fade-out');
  }
  return visibility;
}
