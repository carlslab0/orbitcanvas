import { creativeKeys, savedSettings, slideCounts, talkMinutes } from './ai-creative-settings.js';

// The caller supplies only text entered by the author. Never serialize a request,
// a model response, or connection settings. Apply the same rules on reload.
// Old versions saved by default. Existing rows never count as consent.
export const historyKey = 'orbitcanvas.infinitezoom.orbit.ai.history', enabledKey = historyKey + '.enabled';
const limit = 40, pinLimit = 10;
const styles = {
  draft: ['Professional', 'Conversational', 'Persuasive'],
  rewrite: ['Polish', 'Shorten', 'Expand'],
};

function sensitive(value) {
  return /:\/\/|\b(?:sk[-_]|gh[pousr]_|github_pat_|xox[baprs]-|hf_|AIza|AKIA|eyJ)[\w-]{4,}/i.test(value) ||
    /\b(?:bearer\s+|authorization\s*:)|(?:^|[^a-z0-9])(?:api[ _-]?key|password|token|secret|key)["']?\s*[:=]/i.test(value) ||
    /-----BEGIN .*PRIVATE KEY/i.test(value) ||
    /[a-z0-9]{40,}/i.test(value);
}

function prompt(entry) {
  if (!entry || !['draft','rewrite','route','ask','revise','image','animate','visual'].includes(entry.task)) return;
  const { task } = entry;
  if (typeof entry.text !== 'string' || entry.text.length > 2000) return;
  const text = entry.text.trim();
  if (!text && (task !== 'revise' || entry.action === 'custom')) return;
  if (sensitive(text) || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u200b\u202a-\u202e\u2066-\u2069]/.test(text)) return;
  const action = task === 'revise' ? entry.action : '';
  if (task === 'revise' && !['translate','improve','shorten','custom'].includes(action)) return;
  const target = action === 'translate' && typeof entry.target === 'string' ? entry.target.trim() : '';
  if (action === 'translate' && (!/^\p{L}[\p{L}\p{M} ()'’,-]{0,63}$/u.test(target) || sensitive(target))) return;
  const language = ['en','de','es','fr','ja'].includes(entry.language) ? entry.language : 'en';
  const count = task === 'draft' && slideCounts.includes(entry.count) ? entry.count : 5;
  const minutes = task === 'route' && talkMinutes.includes(entry.minutes) ? entry.minutes : 5;
  const style = styles[task]?.includes(entry.style) ? entry.style : styles[task]?.[0] || '';
  const provider = ['device','cloud','custom','manual'].includes(entry.provider) ? entry.provider : '';
  const model = typeof entry.model === 'string' && /^[a-z0-9~_][a-z0-9+._:/~-]{0,159}$/i.test(entry.model) &&
    !/\/\/|:\d{2,5}(?:\/|$)/.test(entry.model) && !sensitive(entry.model) ? entry.model : '';
  const design = task === 'draft' && ['zoom','slides'].includes(entry.presentationStyle) ?
    {presentationStyle:entry.presentationStyle} : {};
  if (task === 'draft') Object.assign(design,savedSettings(entry));
  if (task === 'draft' && entry.sourceOnly === true) design.sourceOnly = true;
  if (task === 'visual' && ['process','diagram','chart'].includes(entry.visualKind)) design.visualKind = entry.visualKind;
  return { task, text, language, count, style, minutes, action, target, provider, model, ...design };
}

function byTime(a, b) { return Number(b.pinned) - Number(a.pinned) || b.at - a.at; }

function decode(raw) {
  let records;
  try { records = JSON.parse(raw); } catch { return []; }
  if (!Array.isArray(records)) return [];
  const rows = [];
  let pins = 0;
  for (const record of records.slice(0, limit)) {
    const data = prompt(record);
    if (!data || !Number.isSafeInteger(record.at) || record.at < 0 || record.at > 8640000000000000 ||
        typeof record.id !== 'string' || !/^\d{1,16}-\d{1,2}$/.test(record.id) || rows.some(row => row.id === record.id)) continue;
    rows.push({ id:record.id, ...data, at:record.at, pinned:record.pinned === true && ++pins <= pinLimit });
  }
  return rows.sort(byTime);
}

function local() {
  try { return globalThis.localStorage; } catch { return null; }
}

export function createHistory({ storage = local(), now = Date.now } = {}) {
  let rows = [], enabled = false, persistent = !!storage, saved;

  // Fetch before each operation so another tab can pause or erase history.
  // Keep the in-memory copy if a quota error leaves the stored value unchanged.
  function refresh() {
    if (!storage) return;
    try {
      const current = storage.getItem(historyKey);
      enabled = storage.getItem(enabledKey) === '1';
      if (current !== saved) {
        rows = decode(current);
        saved = current;
      }
    } catch {
      // A failed read cannot establish consent or authorize overwriting existing rows.
      enabled = false;
      storage = null;
      persistent = false;
    }
  }
  function write(key, value) {
    if (!storage) return;
    try {
      if (value === null) storage.removeItem(key);
      else storage.setItem(key, value);
      if (key === historyKey) saved = value;
    } catch {
      persistent = false;
      // A failed preference change applies only to this page.
      if (key === enabledKey) storage = null;
    }
  }
  function store() {
    rows = rows.sort(byTime).slice(0, limit);
    write(historyKey, rows.length ? JSON.stringify(rows) : null);
    return true;
  }
  function save(entry) {
    refresh();
    if (!enabled) return false;
    const data = prompt(entry);
    if (!data) return false;
    // A rerun updates its timestamp and model, while retaining the pin.
    const match = rows.find(row => ['task','text','language','count','style','minutes','action','target','presentationStyle','visualKind','sourceOnly',...creativeKeys]
      .every(key => row[key] === data[key]));
    const at = now();
    let suffix = 0;
    while (rows.some(row => row.id === at + '-' + suffix)) suffix++;
    if (match) rows.splice(rows.indexOf(match), 1);
    rows.unshift({ id:match?.id || at + '-' + suffix, ...data, at, pinned:match?.pinned || false });
    return store();
  }
  function list(query = '') {
    refresh();
    const term = query.trim().toLowerCase();
    return rows.filter(row => [row.text,row.task,row.action,row.target,row.style,row.language,row.provider,row.model,row.presentationStyle || '',...creativeKeys.map(key=>row[key] || '')]
      .some(value => value.toLowerCase().includes(term))).map(row => ({ ...row }));
  }
  function remove(id) {
    refresh();
    const index = rows.findIndex(row => row.id === id);
    if (index < 0) return false;
    rows.splice(index, 1);
    return store();
  }
  function pin(id) {
    refresh();
    const row = rows.find(item => item.id === id);
    if (!row || (!row.pinned && rows.filter(item => item.pinned).length >= pinLimit)) return false;
    row.pinned = !row.pinned;
    return store();
  }
  function clear() {
    refresh();
    rows = [];
    return store();
  }
  function setEnabled(value) {
    refresh();
    enabled = value === true;
    write(enabledKey, enabled ? '1' : null);
    return true;
  }
  return {
    list, save, remove, pin, clear, setEnabled,
    get enabled() { refresh(); return enabled; },
    get persistent() { refresh(); return persistent; },
  };
}
