import { t } from '../i18n/index.js';
// Ranges use the same UTF-16 indices as textarea.selectionStart/selectionEnd.
// Runs only add emphasis to the box style. No source HTML or user CSS is stored.
const LIMIT = 256;
const marks = ['bold', 'italic', 'underline'];
const splitPair = (text, n) => n > 0 && n < text.length && text.charCodeAt(n - 1) >= 0xd800 &&
  text.charCodeAt(n - 1) <= 0xdbff && text.charCodeAt(n) >= 0xdc00 && text.charCodeAt(n) <= 0xdfff;
const styleKeys = [...marks, 'color'];

function append(runs, start, end, style) {
  if (end <= start || !styleKeys.some(key => style[key])) return;
  const previous = runs.at(-1);
  if (previous?.end === start && styleKeys.every(key => previous[key] === style[key])) {
    previous.end = end;
    return;
  }
  const run = { start, end };
  for (const key of styleKeys) if (style[key]) run[key] = style[key];
  runs.push(run);
}

// Imported overlapping marks combine. The most recently started color wins.
// Split only at range boundaries, even when a pasted text box is very long.
export function normalizeRuns(text, runs) {
  if (typeof text !== 'string' || !text || !Array.isArray(runs) || !runs.length) return [];
  const events = [];
  for (const source of runs.slice(0, LIMIT)) {
    if (!source || !Number.isSafeInteger(source.start) || !Number.isSafeInteger(source.end)) continue;
    let { start, end, color } = source;
    if (start < 0 || start >= text.length || end <= start) continue;
    end = Math.min(end, text.length);
    if (splitPair(text, start)) start--;
    if (splitPair(text, end)) end++;
    const style = {};
    for (const key of marks) if (source[key] === true) style[key] = true;
    if (typeof color === 'string' && /^#[a-f0-9]{6}$/i.test(color)) style.color = color.toLowerCase();
    if (Object.keys(style).length) events.push({ index: start, style }, { index: end, style, remove: true });
  }
  const result = [];
  const active = new Set();
  let cursor = 0;
  events.sort((a, b) => a.index - b.index);
  for (const { index, style, remove } of events) {
    if (cursor < index && active.size) append(result, cursor, index, Object.assign({}, ...active));
    if (remove) active.delete(style);
    else active.add(style);
    cursor = index;
  }
  return result.slice(0, LIMIT);
}

function storeRuns(item, runs) {
  if (runs.length) item.runs = runs;
  else delete item.runs;
}

// Keep marks on unchanged text and inherit the style inside a single run.
// The optional selection disambiguates edits within repeated letters.
export function adjustRuns(item, newText, selection) {
  const text = item.text;
  if (!item.runs?.length || text === newText) return;
  const delta = newText.length - text.length;
  let start = 0, end = text.length;
  if (delta < 0 && selection && selection.start === selection.end) {
    // Deletion on a collapsed caret reports the caret position, not the
    // removed range. Prefix matching alone would misplace repeated letters.
    if (selection.type?.endsWith('Backward')) selection = { ...selection, start: selection.start + delta };
    if (selection.type?.endsWith('Forward')) selection = { ...selection, end: selection.end - delta };
  }
  if (selection && selection.start >= 0 && selection.end <= text.length && selection.start <= selection.end + delta &&
      text.slice(0, selection.start) === newText.slice(0, selection.start) &&
      text.slice(selection.end) === newText.slice(selection.end + delta)) {
    ({ start, end } = selection);
  } else {
    while (start < Math.min(text.length, newText.length) && text[start] === newText[start]) start++;
    while (end > start && end + delta > start && text[end - 1] === newText[end + delta - 1]) end--;
  }
  if (splitPair(text, start) || splitPair(newText, start)) start--;
  if (splitPair(text, end) || splitPair(newText, end + delta)) end++;
  const result = [];
  for (const run of item.runs) {
    if (run.end <= start) append(result, run.start, run.end, run);
    else if (run.start >= end) append(result, run.start + delta, run.end + delta, run);
    else if (run.start <= start && run.end >= end) append(result, run.start, run.end + delta, run);
    else {
      append(result, run.start, start, run);
      append(result, end + delta, run.end + delta, run);
    }
  }
  storeRuns(item, result);
}

function escape(text) {
  return text.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

export function textMarkup(item) {
  const text = String(item.text ?? '');
  let cursor = 0, html = '';
  for (const run of normalizeRuns(text, item.runs)) {
    const css = (run.bold ? 'font-weight:900;-webkit-text-stroke:.025em currentColor;' : '') +
      (run.italic ? 'font-style:italic;font-synthesis:style;' : '') +
      (run.underline ? 'text-decoration:underline;' : '') +
      (run.color ? 'color:' + run.color + ';' : '');
    html += escape(text.slice(cursor, run.start)) +
      '<span style="' + css + '">' + escape(text.slice(run.start, run.end)) + '</span>';
    cursor = run.end;
  }
  return html + escape(text.slice(cursor));
}

function selectionState(runs, start, end, key) {
  let count = 0;
  for (const run of runs) {
    if (run[key]) count += Math.max(0, Math.min(end, run.end) - Math.max(start, run.start));
  }
  return !count ? 'false' : count === end - start ? 'true' : 'mixed';
}

function format(runs, start, end, key, color) {
  const output = [];
  const clear = selectionState(runs, start, end, key) === 'true' && key !== 'color';
  const cuts = new Set([start, end]);
  for (const run of runs) cuts.add(run.start).add(run.end);
  let cursor = 0, i = 0;
  for (const next of [...cuts].sort((a, b) => a - b)) {
    while (i < runs.length && runs[i].end <= cursor) i++;
    const style = runs[i]?.start <= cursor ? { ...runs[i] } : {};
    if (cursor >= start && next <= end) {
      if (key === 'clear') {
        cursor = next;
        continue;
      }
      if (clear) delete style[key];
      else style[key] = key === 'color' ? color : true;
    }
    append(output, cursor, next, style);
    cursor = next;
  }
  return output;
}

// Keep prefixes as text so the same markers, nesting and numbers travel
// through clipboard, audience HTML and editable PowerPoint. Remap emphasis
// by prefix offsets rather than treating a multi-line edit as replacement.
export function editList(draft, start, end, command) {
  const { text } = draft;
  const from = start ? text.lastIndexOf('\n', start - 1) + 1 : 0;
  let pos = 0;
  const lines = text.split('\n').map(line => {
    const [prefix, indent, marker = ''] = /^([ \t]*)((?:•|-|\d+[.)])[ \t]+)?/.exec(line);
    const selected = pos >= from && pos <= (start === end ? start : end - 1);
    const entry = { pos, selected, prefix, indent, marker, content: line.slice(prefix.length) };
    pos += line.length + 1;
    return entry;
  });
  const targets = lines.filter(line => line.selected && (line.content || line.marker || start === end));
  const numbered = command === 'numbers';
  const remove = targets.every(line => numbered ? /^\d/.test(line.marker) : /^[•-]/.test(line.marker));
  for (const line of targets) {
    if (command === 'indent') line.indent = '    ' + line.indent;
    else if (command === 'outdent') line.indent = line.indent.replace(/^(?:\t| {1,4})/, '');
    else line.marker = remove ? '' : numbered ? '1. ' : '• ';
  }
  // Renumber only the touched list, restarting children after each parent.
  const counters = new Map();
  let active = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.marker) {
      counters.clear();
      active = false;
      continue;
    }
    const depth = line.indent.replaceAll('\t', '    ').length;
    for (const key of counters.keys()) if (key > depth) counters.delete(key);
    active ||= line.selected || lines[i-1]?.selected;
    if (/^\d/.test(line.marker)) {
      const n = active ? (counters.get(depth) || 0) + 1 : parseInt(line.marker, 10);
      counters.set(depth, n);
      if (active) line.marker = n + '. ';
    }
  }
  const offsets = [];
  let delta = 0;
  draft.text = lines.map(line => {
    const next = line.indent + line.marker;
    delta += next.length - line.prefix.length;
    offsets.push({ pos: line.pos, content: line.pos + line.prefix.length, delta });
    return next + line.content;
  }).join('\n');
  function remap(index) {
    let lo = 0, hi = offsets.length;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (offsets[mid].pos <= index) lo = mid;
      else hi = mid;
    }
    const row = offsets[lo];
    return Math.max(index, row.content) + row.delta;
  }
  const runs = [];
  for (const run of draft.runs || []) append(runs, remap(run.start), remap(run.end), run);
  storeRuns(draft, runs);
  return [remap(start), remap(end)];
}

// Both the inspector and the free canvas edit a draft. Canvas changes commit
// together on blur, so Escape can discard the entire edit, including marks.
export function bindRichText({ item, input, mutate, notify, inline = false, onCancel, preview }) {
  input.dir = 'auto';
  // A textarea can lose its first newline when parsed from HTML.
  input.value = item.text;
  const panel = document.createElement('div');
  const prefix = inline ? 'inline' : 'rich';
  panel.className = inline ? 'rich-controls rich-inline' : 'rich-controls';
  panel.innerHTML = `<span class="rich-caption">${t('Select words above to format')}</span>
    <div role="group" aria-label="${t('Format selected text')}">
      <button type="button" id="${prefix}-bold" title="${t('Bold selection (Ctrl/⌘ + B)')}" aria-label="${t('Bold selection')}">B</button>
      <button type="button" id="${prefix}-italic" title="${t('Italic selection (Ctrl/⌘ + I)')}" aria-label="${t('Italic selection')}">I</button>
      <button type="button" id="${prefix}-underline" title="${t('Underline selection (Ctrl/⌘ + U)')}" aria-label="${t('Underline selection')}">U</button>
      <input id="${prefix}-color" type="color" aria-label="${t('Selection color')}" title="${t('Selection color')}">
      <button type="button" id="${prefix}-clear" aria-label="${t('Clear selection formatting')}" title="${t('Clear selection formatting')}">
        <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true">
          <path d="M3 5V3h14v2M10 3v12M7 15h5M3 17 17 3"/>
        </svg>
      </button>
    </div>
    <div role="group" class="list-tools" aria-label="${t('Format selected lines')}">
      <button type="button" id="${prefix}-bullets" aria-label="${t('Bulleted list')}" title="${t('Bulleted list')}">• ≡</button>
      <button type="button" id="${prefix}-numbers" aria-label="${t('Numbered list')}" title="${t('Numbered list')}">1. ≡</button>
      <button type="button" id="${prefix}-outdent" aria-label="${t('Decrease indent')}" title="${t('Decrease indent')}">← ≡</button>
      <button type="button" id="${prefix}-indent" aria-label="${t('Increase indent')}" title="${t('Increase indent')}">→ ≡</button>
    </div>`;
  const control = key => panel.querySelector('#' + prefix + '-' + key);
  const color = control('color');
  const draft = { text: item.text, runs: item.runs };
  const viewport = window.visualViewport;
  if (inline) {
    input.onpointerdown = event => event.stopPropagation();
    // A non-modal popover stays upright at any zoom or rotation. Keep the
    // controls inside the text object so a canvas redraw cleans them up.
    if (panel.showPopover) {
      panel.popover = 'manual';
      panel.querySelector('.rich-caption').remove();
      color.remove();
      input.after(panel);
      viewport?.addEventListener('resize', refresh);
      viewport?.addEventListener('scroll', refresh);
      panel.onpointerdown = event => { event.preventDefault(); event.stopPropagation(); };
    }
  } else input.closest('label').after(panel);
  let before;
  function selection() {
    let { selectionStart: start, selectionEnd: end } = input;
    if (end > start) {
      if (splitPair(input.value, start)) start--;
      if (splitPair(input.value, end)) end++;
    }
    return { start, end };
  }

  function updateDraft() {
    adjustRuns(draft, input.value, before);
    draft.text = input.value;
    before = undefined;
  }
  function refresh() {
    const { start, end } = selection();
    const runs = draft.runs || [];
    const selected = start < end;
    if (inline) {
      if (!panel.isConnected) return;
      if (!selected || document.activeElement !== input) {
        if (panel.matches(':popover-open')) panel.hidePopover();
        return;
      }
      if (!panel.matches(':popover-open')) panel.showPopover();
      const bounds = input.getBoundingClientRect();
      const left = bounds.left + (bounds.width - panel.offsetWidth) / 2;
      const x = viewport?.offsetLeft || 0, y = viewport?.offsetTop || 0;
      const right = x + (viewport?.width || innerWidth);
      const bottom = y + (viewport?.height || innerHeight);
      panel.style.left = Math.max(x + 5, Math.min(right - panel.offsetWidth - 5, left)) + 'px';
      const above = bounds.top - panel.offsetHeight - 10;
      panel.style.top = Math.max(y + 5, Math.min(bottom - panel.offsetHeight - 5,
        above > y + 6 ? above : bounds.bottom + 10)) + 'px';
    } else panel.querySelector('.rich-caption').textContent = selected ? t('Format selected text') : t('Select words above to format');
    for (const key of marks) {
      control(key).disabled = !selected;
      control(key).setAttribute('aria-pressed', selectionState(runs, start, end, key));
    }
    const active = runs.filter(run => run.end > start && run.start < end);
    control('clear').disabled = !selected || !active.length;
    color.disabled = !selected;
    if (document.activeElement !== color) color.value = active[0]?.color || item.color;
  }
  function commit() {
    if (item.text === draft.text && (item.runs === draft.runs ||
        JSON.stringify(item.runs) === JSON.stringify(draft.runs))) return onCancel?.();
    const height = inline ? input.scrollHeight : 0;
    mutate(() => {
      if (inline && item.text !== draft.text) item.h = Math.max(item.h, height);
      item.text = draft.text;
      storeRuns(item, draft.runs || []);
    }, inline);
  }
  function apply(key) {
    updateDraft();
    const { start, end } = selection();
    if (start === end) return;
    const runs = format(draft.runs || [], start, end, key, color.value);
    if (runs.length > LIMIT) return notify(t('Too many styles in one box. Try splitting the text.'));
    storeRuns(draft, runs);
    if (!inline) commit();
    else preview?.(draft);
    input.focus({ preventScroll: true });
    input.setSelectionRange(start, end);
    refresh();
  }

  input.addEventListener('beforeinput', event => { before = { ...selection(), type: event.inputType }; });
  input.addEventListener('input', () => { updateDraft(); preview?.(draft); refresh(); });
  let cancelled = false;
  if (inline) input.addEventListener('blur', () => {
    viewport?.removeEventListener('resize', refresh);
    viewport?.removeEventListener('scroll', refresh);
    if (cancelled) return onCancel();
    updateDraft();
    commit();
  }, { once: true });
  else input.addEventListener('change', () => { updateDraft(); commit(); });
  for (const event of ['select', 'selectionchange', 'focus', 'keyup', 'pointerup']) input.addEventListener(event, refresh);
  input.addEventListener('keydown', event => {
    if (inline) event.stopPropagation();
    if (event.isComposing) return;
    if (inline && (event.key === 'Escape' || (event.key === 'Enter' && !event.shiftKey))) {
      event.preventDefault();
      cancelled = event.key === 'Escape';
      input.blur();
      return;
    }
    if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
    const key = { b: 'bold', i: 'italic', u: 'underline' }[event.key.toLowerCase()];
    if (!key || input.selectionStart === input.selectionEnd) return;
    event.preventDefault();
    apply(key);
  });
  for (const key of [...marks, 'clear']) {
    control(key).onmousedown = event => event.preventDefault();
    control(key).onclick = () => apply(key);
  }
  for (const command of ['bullets', 'numbers', 'indent', 'outdent']) {
    control(command).onmousedown = event => event.preventDefault();
    control(command).onclick = () => {
      updateDraft();
      const { start, end } = selection();
      const range = editList(draft, start, end, command);
      input.value = draft.text;
      if (!inline) commit();
      else preview?.(draft);
      input.focus({ preventScroll: true });
      input.setSelectionRange(...range);
      refresh();
    };
  }
  color.onchange = () => apply('color');
  refresh();
}
