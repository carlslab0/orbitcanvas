import { t } from '../i18n/index.js';
// A tab-local playback bookmark. Never put presenter text, media or links in
// storage. Only local library projects with a stable identity survive reload.
import { timelineForStop } from '../core/animation.js';
import { storySteps, viewForStop } from '../core/story.js';

export function playbackBookmarks() {
  const cache = new Map();
  const prefix = project => 'orbitcanvas.infinitezoom.orbit-show:[' + JSON.stringify(project ?? null) + ',';
  const key = (project, route) => prefix(project) + JSON.stringify(route || '') + ']';
  function read(project, route) {
    const name = key(project, route);
    if (!cache.has(name)) {
      let record;
      try {
        const candidate = project && JSON.parse(sessionStorage.getItem(name));
        const valid = value => value && Number.isSafeInteger(value.index) && value.index >= -1 &&
          Number.isSafeInteger(value.cursor) && value.cursor >= 0;
        if (valid(candidate) && Array.isArray(candidate.history) && candidate.history.every(valid)) record = candidate;
      } catch { /* Storage is optional. */ }
      cache.set(name, record);
    }
    return cache.get(name);
  }
  function write(project, route, record) {
    const name = key(project, route);
    cache.set(name, record);
    if (project) {
      try { sessionStorage.setItem(name, JSON.stringify(record)); }
      catch { try { sessionStorage.removeItem(name); } catch { /* Memory only. */ } }
    }
  }
  function resetTemporary() { cache.clear(); }
  function forget(project) {
    const start = prefix(project);
    for (const name of cache.keys()) if (name.startsWith(start)) cache.delete(name);
    // Include routes that haven't been opened since the last reload.
    try {
      for (const name of Object.keys(sessionStorage)) {
        if (name.startsWith(start)) sessionStorage.removeItem(name);
      }
    } catch { /* Storage is optional. */ }
  }
  // Creating named routes gives the original Briefing its first stable ID.
  function nameFirstRoute(project, route) {
    const record = read(project);
    if (record) write(project, route, record);
  }
  return { read, write, resetTemporary, nameFirstRoute, forget };
}

// Compare the actual reveal groups, not just their count. A removed or
// reordered cue must never silently show a different build to the audience.
function signature(deck, step, cursor) {
  if (!cursor || !step) return '';
  const { cues } = timelineForStop(deck, step);
  return JSON.stringify(cues.slice(0, cursor).map(group => group.map(e => [e.itemId, e.kind])));
}

export function bookmark(deck, steps, current, history) {
  function capture({ index, cursor, detail, map }) {
    const step = steps[index];
    return { index, id: step?.id, cursor, detail, map, signature: signature(deck, step, cursor) };
  }
  return { ...capture(current), history: history.map(capture) };
}

export function locateBookmark(deck, record) {
  if (!record) return;
  const steps = storySteps(deck).filter(step => viewForStop(deck, step));
  if (!steps.length) return;
  function locate(saved) {
    const index = saved.index < 0 ? -1 : steps.findIndex(step => step.id === saved.id);
    const detail = saved.detail && deck.frames.find(f => f.id === saved.detail && !f.free);
    const moved = (index < 0 && saved.index >= 0) || (saved.detail && !detail);
    const target = moved ? Math.min(saved.index, steps.length - 1) : index;
    const step = steps[target];
    const changed = moved || signature(deck, step, saved.cursor) !== saved.signature;
    return { index: target, id: step?.id, detail: detail?.id, cursor: changed ? 0 : saved.cursor,
      routeId: deck.activeRouteId, map: !!saved.map, changed: !!changed };
  }
  const position = locate(record);
  const label = position.detail ? t('detail') : position.index < 0 ? t('overview') : t('stop {0}', position.index + 1);
  const history = record.history.map(locate);
  const warning = position.changed ? t('Story changed') : history.some(h => h.changed) ? t('Return changed') : '';
  return { ...position, history, label: (warning ? warning + ' · ' : '') + t('Resume {0}', label) +
    (position.cursor ? ' ' + t('· effect {0}', position.cursor) : '') };
}
