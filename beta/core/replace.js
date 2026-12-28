import { t } from '../i18n/index.js';
import { storyEntries } from './story.js';
import { activeRoute } from '../story/routes.js';
import { chartSpec, chartItems, redrawChart } from '../canvas/charts.js';
import { adjustRuns } from '../canvas/richtext.js';

// Strip only thousands separators, never line breaks or spaces between words.
// Keep offsets in the original UTF-16 text so preview, edits and rich text agree.
const groupSpace = /(?<=\d)[ \u00a0\u202f\u2009](?=\d{3}(?!\d))/gu;
const compact = value => value.replace(groupSpace, '');
const normalize = value => value.replace(/(?<=\d),(?=\d)/gu, '.').replace(/[\u00a0\u202f\u2009]/gu, ' ');

export function phrasePattern(query) {
  const phrase = normalize(compact(query.trim()));
  if (!phrase) return null;
  const literal = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const start = /^\d/.test(phrase) ? '(?<!\\d|\\d[.,])' : '';
  const end = /\d$/.test(phrase) ? '(?!\\d|[.,]\\d)' : '';
  return new RegExp(start + literal + end, 'giu');
}

// Numbered list markers, padded position labels and common slide prefixes
// are structural. A quantity at the start of a sentence remains editable.
const position = /^(?:[ \t]*\d{1,3}(?=[ \t]*[·•|/]|[.)][ \t]|[ \t]{2,}\p{L})|[ \t]*0\d{1,2}[ \t]*$)|(?<=[ \t]{2}|[|/·] )\d{1,3}(?=[ \t]*(?:$|[·•|/]))/gmu;

export function isPositionItem(frame, item) {
  // Authors can turn the short numbered slot in a layout into a real caption.
  return /^\d{1,3}$/.test(item.text) && (item.layoutRole === 'number' ||
    (item.jumpId && item.groupId && (frame.chapterOverview || (item.w === 52 && item.h === 26))));
}

export function* phraseMatches(text, pattern, protect = true) {
  if (!pattern || !text) return;
  const spaces = [];
  const plain = normalize(text.replace(groupSpace, (_, index) => {
    spaces.push(index - spaces.length);
    return '';
  }));
  const numbers = protect ? text.matchAll(position) : [];
  const markers = numbers[Symbol.iterator]();
  let marker = markers.next().value;
  let skipped = 0;
  for (const match of plain.matchAll(pattern)) {
    while (spaces[skipped] <= match.index) skipped++;
    const start = match.index + skipped;
    const finish = match.index + match[0].length;
    while (spaces[skipped] < finish) skipped++;
    const end = finish + skipped;
    while (marker && marker.index + marker[0].length <= start) marker = markers.next().value;
    if (!marker || marker.index >= end) yield { start, end };
  }
}

function chartSources(deck) {
  const sources = new Map();
  for (const frame of deck.frames) {
    for (const card of frame.items) {
      if (!card.groupId?.startsWith('chart-') || !card.id.startsWith('plot-card-')) continue;
      const parts = frame.items.filter(item => item.groupId === card.groupId);
      let data = card.chartData;
      if (!data) {
        // Legacy charts store the values only in their drawing.
        try { data = chartItems(chartSpec(parts))[0].chartData; }
        catch { continue; }
      }
      const id = card.dataId || card.id;
      if (!sources.has(id)) sources.set(id, { data:structuredClone(data), views:[], locked:false, numeric:false });
      const source = sources.get(id);
      source.views.push({frame, parts});
      source.numeric ||= card.text !== 'Table chart';
      source.locked ||= parts.some(item => item.locked) ||
        JSON.stringify([data.head, data.cells]) !== JSON.stringify([source.data.head, source.data.cells]);
    }
  }
  return sources.values();
}

// This whitelist deliberately excludes generated numbering, IDs, timings,
// jump targets, links, positions and chart artwork (ticks, totals, labels).
export function projectFields(deck) {
  const fields = [];
  function add(kind, label, owner, key, limit, extra) {
    const value = owner[key];
    if (typeof value === 'string' && value) fields.push({kind, label, owner, key, value, limit, ...extra});
  }
  add('title', t('Presentation name'), deck, 'title', 160);
  let frameNumber = 0;
  for (const frame of deck.frames) {
    const name = frame.free ? t('Free canvas') : t('Frame {0}', ++frameNumber);
    const label = frame.title && !frame.free ? name + ' · ' + frame.title.slice(0, 60) : name;
    if (!frame.free) {
      add('title', name, frame, 'title', 160);
      add('text', label + ' · ' + t('Subtitle'), frame, 'subtitle', 500);
      if (frame.generatedEyebrow !== frame.eyebrow) {
        add('text', label + ' · ' + t('Small heading'), frame, 'eyebrow', 160);
      }
    }
    for (const item of frame.items) {
      if (item.groupId?.startsWith('chart-')) {
        if (item.id.startsWith('plot-title-')) {
          const locked = frame.items.some(part => part.groupId === item.groupId && part.locked);
          add('title', label + ' · ' + t('Chart'), item, 'text', 48, {locked, chartTitle:true});
        }
      } else if (!isPositionItem(frame, item) && ['text','image','video','audio'].includes(item.type)) {
        const description = item.type === 'text' ? item.layerName : t('Alt text');
        add('text', description ? label + ' · ' + description : label, item, 'text', undefined, {locked:item.locked});
      }
    }
  }
  for (const connection of deck.connections) add('text', t('Connection'), connection, 'label', 60);
  for (const route of [{name:activeRoute(deck).name, story:deck.story}, ...(deck.routes ?? []).filter(r => r.story)]) {
    let n = 0;
    for (const {node} of storyEntries(route)) {
      const prefix = deck.routes ? route.name + ' · ' : '';
      const name = prefix + (node.type === 'section' ? t('Section') : t('Stop') + ' ' + (++n));
      add('title', name, node, 'title', 160);
      add('note', name + ' · ' + t('Private'), node, 'notes', 10000);
    }
  }
  for (const source of chartSources(deck)) {
    const { data, views, locked } = source;
    const name = views[0].parts.find(item => item.id.startsWith('plot-title-'))?.text || t('Chart');
    const label = name + (views.length > 1 ? ' · ' + t('{0} linked views', views.length) : '');
    [data.head, ...data.cells].forEach((row, i) => row.forEach((value, j) => {
      const hint = i ? t('Row {0}, column {1}', i, j + 1) : t('Column heading {0}', j + 1);
      add('cell', label + ' · ' + hint, row, j, j ? (i ? 18 : 16) : 24,
        {source, locked, numeric:!!(i && j && source.numeric)});
    }));
  }
  return fields;
}

export function* projectMatches(fields, query) {
  const pattern = phrasePattern(query);
  if (!pattern) return;
  for (const field of fields) {
    for (const range of phraseMatches(field.value, pattern, field.kind !== 'cell')) {
      yield { field, ...range };
    }
  }
}

export function replacementText(field, value) {
  return field.numeric ? compact(value).trim() : value;
}

// Clone the deck and selected references together. Every owner in the plan
// then points into the clone, and a failed validation leaves history untouched.
export function planReplacements(deck, choices, replacement) {
  const {next, edits} = structuredClone({next:deck, edits:choices});
  const groups = new Map(), changed = new Set();
  for (const {field, start, end} of edits) {
    if (field.locked) throw Error(t('Unlock the linked view or unlink the data first.'));
    if (field.owner[field.key] !== field.value) throw Error(t('The content changed. Check again.'));
    if (!groups.has(field)) groups.set(field, []);
    groups.get(field).push({start, end});
  }
  for (const [field, ranges] of groups) {
    const {owner, key, source, limit, value} = field;
    const insert = replacementText(field, replacement);
    const size = ranges.reduce((n, r) => n + insert.length - (r.end - r.start), value.length);
    if (limit && size > Math.max(limit, value.length)) throw Error(t('Shorten the replacement in {0}.', field.label));
    for (const range of ranges.sort((a, b) => b.start - a.start)) {
      const text = owner[key].slice(0, range.start) + insert + owner[key].slice(range.end);
      if (key === 'text') adjustRuns(owner, text, range);
      owner[key] = text;
    }
    if (field.chartTitle && !owner[key].trim()) throw Error(t('Choose a chart title of up to 48 characters.'));
    if (source) changed.add(source);
  }
  for (const {views, data} of changed) {
    for (const {frame, parts} of views) {
      const items = redrawChart(next, parts, data);
      const index = frame.items.indexOf(parts[0]);
      frame.items = frame.items.filter(item => item.groupId !== parts[0].groupId);
      frame.items.splice(index, 0, ...items);
    }
  }
  return next;
}
