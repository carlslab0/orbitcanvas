import { creativeChoices } from './ai-creative-settings.js';

const key = 'orbitcanvas.infinitezoom.orbit.ai.looks', limit = 12;

function choice(group, value) {
  return typeof value === 'string' && Object.hasOwn(creativeChoices[group], value);
}

// Build both the record and its identity from design settings alone, even on reload.
function look(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return;
  const { direction, theme, pace, presentationStyle, motion, variation } = input;
  if (direction === 'auto' || !choice('direction', direction) ||
      theme === 'auto' || !choice('theme', theme) || !choice('pace', pace) ||
      !['auto','zoom','slides'].includes(presentationStyle) ||
      !['None','Subtle','Cinematic'].includes(motion) ||
      !Number.isInteger(variation) || variation < 0 || variation > 65535) return;
  const id = [direction, theme, pace, presentationStyle, motion, variation].join('-');
  return { id, direction, theme, pace, presentationStyle, motion, variation };
}

export function lookLibrary(storage) {
  // Access storage only on demand. A denied read or failed write must reach the caller.
  const local = () => storage === undefined ? globalThis.localStorage : storage;
  function list() {
    const raw = local().getItem(key);
    let records;
    try { records = JSON.parse(raw); } catch { return []; }
    if (!Array.isArray(records)) return [];
    const rows = [];
    for (const record of records) {
      const row = look(record);
      if (!row || row.id !== record.id || rows.some(item => item.id === row.id)) continue;
      rows.push(row);
      if (rows.length === limit) break;
    }
    return rows;
  }
  function save(input) {
    const row = look(input);
    if (!row) throw new TypeError('Invalid look settings');
    const others = list().filter(item => item.id !== row.id);
    local().setItem(key, JSON.stringify([row, ...others].slice(0, limit)));
    return row;
  }
  function remove(id) {
    const rows = list();
    const remaining = rows.filter(row => row.id !== id);
    if (remaining.length === rows.length) return false;
    if (!remaining.length) return clear();
    local().setItem(key, JSON.stringify(remaining));
    return true;
  }
  function clear() {
    local().removeItem(key);
    return true;
  }
  return { list, save, remove, clear };
}
