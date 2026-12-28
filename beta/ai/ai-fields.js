import { parseDeck } from '../core/model.js';
import { normalizeRuns } from '../canvas/richtext.js';
import { storyEntries } from '../core/story.js';

const limits = {deck:160, title:160, subtitle:500, eyebrow:160, text:500, description:160,
  section:160, stop:160, label:60, notes:10000};
const placeholders = {deck:'Untitled presentation', title:'Untitled frame', section:'Untitled section', text:'Add your text'};
const address = /^(?:(?:[a-z][a-z\d+.-]*:\/\/|www\.|mailto:|data:|tel:)\S+|\S+@\S+|[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}(?:[/?#]\S*)?)$/i;
const unsafe = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u200b\u2028-\u202e\u2066-\u2069\ufeff\p{Cs}]|<\/?[a-z][^>]*>|<!|<\?/iu;

export function isRevisionText(text, limit) {
  return typeof text === 'string' && text.length <= limit && !!text.trim() && !unsafe.test(text);
}

// Both collection and application walk exactly the same writable slots. Keep
// object references here, never in the fields sent to the review interface.
function visitFields(deck, { frameIds, notes = false, structure = true }, visit) {
  const selected = frameIds == null ? null : new Set(frameIds);
  const global = !selected && structure;
  function add(owner, key, kind, label, frameId, routeId) {
    const text = owner[key];
    if (owner.locked || typeof text !== 'string' || !/\p{L}/u.test(text) ||
        address.test(text.trim()) || text.trim() === placeholders[kind]) return;
    // Imported text can exceed the editor's limit. Don't truncate it or
    // require shortening before a user can review it.
    const limit = Math.max(limits[kind], text.length);
    const ref = JSON.stringify([kind, frameId, owner.id, owner.type, routeId, owner.runs,
      owner.target, owner.from, owner.to]);
    visit({kind, label, text, limit, ref, ...(frameId ? {frameId} : {})}, owner, key);
  }
  if (global) add(deck, 'title', 'deck', 'Presentation title');
  let number = 0;
  for (const frame of deck.frames) {
    const name = frame.free ? 'Free canvas' : 'Frame ' + ++number;
    if (frame.locked || selected && !selected.has(frame.id)) continue;
    if (!frame.free) {
      for (const key of ['title','subtitle','eyebrow']) add(frame, key, key, name + ' · ' + key, frame.id);
    }
    const lockedGroups = new Set(frame.items.filter(item => item.locked && item.groupId).map(item => item.groupId));
    frame.items.forEach((item, index) => {
      if (item.groupId?.startsWith('chart-') || lockedGroups.has(item.groupId) || item.layoutRole === 'number') return;
      if (item.type === 'text') add(item, 'text', 'text', name + ' · text ' + (index + 1), frame.id);
      if (['image','audio','video'].includes(item.type)) {
        const label = item.type === 'image' ? 'alt text' : item.type + ' label';
        add(item, 'text', 'description', name + ' · ' + label + ' ' + (index + 1), frame.id);
      }
    });
  }
  if (global) deck.connections?.forEach((edge, i) => add(edge, 'label', 'label', 'Connection ' + (i + 1)));
  if (!deck.story || !structure && !notes) return;
  let section = 0, stop = 0;
  for (const {node} of storyEntries(deck)) {
    if (node.type === 'section') {
      if (global) add(node, 'title', 'section', 'Section ' + ++section, undefined, deck.activeRouteId);
      continue;
    }
    const name = 'Stop ' + ++stop;
    const frameId = node.target.frameId;
    if (selected && !selected.has(frameId)) continue;
    if (structure) add(node, 'title', 'stop', name + ' · title', frameId, deck.activeRouteId);
    if (notes) add(node, 'notes', 'notes', name + ' · notes', frameId, deck.activeRouteId);
  }
}

export function collectFields(deck, options = {}) {
  const fields = [];
  visitFields(deck, options, field => fields.push({id:String(fields.length + 1), ...field}));
  return fields;
}

// Preserve unchanged emphasized phrases even when their position changes.
// For a translation, map complete words by ordinal when possible, and use
// relative positions on grapheme boundaries for different word counts.
function remapRuns(item, text) {
  const source = item.text;
  const words = value => Array.from(value.matchAll(/\S+/gu), m => [m.index, m.index + m[0].length]);
  const before = words(source), after = words(text);
  const boundaries = [0];
  const graphemes = Intl.Segmenter ? new Intl.Segmenter(undefined, {granularity:'grapheme'}).segment(text) : text;
  for (const part of graphemes) boundaries.push(boundaries.at(-1) + (part.segment ?? part).length);
  function offset(index, end) {
    const target = index * text.length / source.length;
    const word = before.findIndex(pair => pair[end] === index);
    if (word !== -1 && after.length >= before.length) {
      if (before.length === after.length) return after[word][end];
      return after.reduce((a,b) => Math.abs(b[end]-target) < Math.abs(a[end]-target) ? b : a)[end];
    }
    const next = boundaries.findIndex(n => n >= target);
    if (!next) return 0;
    if (!end && next === boundaries.length-1) return boundaries[next-1];
    return boundaries[next] - target < target - boundaries[next-1] ? boundaries[next] : boundaries[next-1];
  }
  const mapped = item.runs.map(run => {
    const phrase = source.slice(run.start,run.end);
    const exact = text.indexOf(phrase);
    if (exact >= 0 && text.lastIndexOf(phrase) === exact && source.indexOf(phrase) === source.lastIndexOf(phrase))
      return {...run, start:exact, end:exact + phrase.length};
    const start = offset(run.start,0), end = offset(run.end,1);
    return {...run, start, end:end > start ? end : boundaries.find(n => n > start)};
  });
  return normalizeRuns(text, mapped);
}

// A preview only clones one frame. It uses the same checks and run mapping
// as Apply without re-parsing the rest of the project on each keystroke.
export function previewRevisionFrame(frame, fields, edits) {
  const subset = fields.filter(f => f.frameId === frame.id && f.kind !== 'notes' && f.kind !== 'stop' && edits.has(f.id));
  const changes = new Map(subset.map(f => [f.id, edits.get(f.id)]));
  return editedCopy({frames:[frame]},subset,changes).frames[0];
}

function editedCopy(deck, fields, edits) {
  const invalid = 'Choose valid text changes to apply.';
  const stale = 'The selected text changed. Review the presentation again.';
  if (!Array.isArray(fields) || !(edits instanceof Map)) throw Error(invalid);
  const byId = new Map(), pending = new Map();
  for (const field of fields) {
    if (typeof field?.id !== 'string' || !/^[1-9]\d*$/.test(field.id) || byId.has(field.id)) throw Error(invalid);
    byId.set(field.id, field);
  }
  for (const [id, text] of edits) {
    const field = byId.get(id);
    if (!field || pending.has(field.ref)) throw Error(invalid);
    pending.set(field.ref, {field, text});
  }
  const copy = structuredClone(deck);
  visitFields(copy, {notes:true}, (current, owner, key) => {
    const edit = pending.get(current.ref);
    if (!edit) return;
    const {field, text} = edit;
    if (field.text !== current.text || field.frameId !== current.frameId ||
        field.kind !== current.kind || field.limit !== current.limit) throw Error(stale);
    if (!isRevisionText(text, current.limit))
      throw Error(current.label + ' needs plain text up to ' + current.limit + ' characters.');
    if (current.kind === 'text' && owner.runs?.length && text !== current.text) owner.runs = remapRuns(owner, text);
    owner[key] = text;
    pending.delete(current.ref);
  });
  if (pending.size) throw Error(stale);
  return copy;
}

export function applyFields(deck, fields, edits) {
  const copy = editedCopy(deck,fields,edits);
  const saved = JSON.stringify(copy, null, 2);
  if (new Blob([saved]).size > 25 * 1024 ** 2) throw Error('These changes exceed the 25 MB file limit.');
  parseDeck(saved);
  return copy;
}
