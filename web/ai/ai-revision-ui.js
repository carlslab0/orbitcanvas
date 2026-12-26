import { t } from '../i18n/index.js';
import { isRevisionText, previewRevisionFrame } from './ai-fields.js';

export const revisionReview = `
  <div id="ai-revision-review" hidden>
    <div class="revision-info">
      <span id="ai-revision-source"></span>
      <label>Destination
        <select id="ai-revision-destination">
          <option value="new">New copy</option>
          <option value="current">Current deck</option>
        </select>
      </label>
    </div>
    <details id="ai-revision-preview" hidden>
      <summary>Preview frames</summary>
      <select id="ai-revision-frame" aria-label="Frame to preview"></select>
      <div class="revision-pair">
        <div>Original<div class="revision-canvas" id="ai-revision-original" inert></div></div>
        <div>With selected changes<div class="revision-canvas" id="ai-revision-after" inert></div></div>
      </div>
      <p role="status" id="ai-revision-preview-status"></p>
    </details>
    <div class="revision-tools">
      <strong id="ai-revision-count" role="status"></strong>
      <button type="button" class="ai-link" id="ai-revision-all">Select all</button>
      <button type="button" class="ai-link" id="ai-revision-none">Select none</button>
      <button type="button" class="ai-link" id="ai-revision-warnings" aria-pressed="false" hidden>Check wording</button>
      <input id="ai-revision-filter" type="search" dir="auto" spellcheck="false" autocomplete="off" placeholder="Filter changes" aria-label="Filter changes by field or text">
    </div>
    <div id="ai-revision-list"></div>
    <p id="ai-revision-empty" role="status"></p>
    <template id="ai-revision-row">
      <div class="revision-row">
        <label class="revision-field"><input type="checkbox" checked><span></span></label>
        <div class="revision-pair">
          <div><small>Original</small><div class="revision-before" dir="auto"></div></div>
          <label><small>Replacement</small><textarea dir="auto" spellcheck="false" autocomplete="off"></textarea></label>
        </div>
        <div class="revision-note"><span></span><small></small></div>
      </div>
    </template>
  </div>`;

// A changed number can be a valid localization. Flag it without blocking the edit.
function numbers(text) {
  return (text.match(/[+−-]?\p{N}+(?:[.,]\p{N}+)*%?/gu) || []).sort().join(' ');
}

export function setupRevisionReview(dialog, el, {deck,renderFrame,onChange,canCopy}) {
  const part = key => el('revision-' + key);
  const destination = part('destination'), filter = part('filter');
  const list = part('list'), count = part('count'), empty = part('empty');
  const allowCopy = () => typeof canCopy === 'function' ? canCopy() : canCopy;
  const preview = part('preview'), picker = part('frame'), warnings = part('warnings');
  let rows = [], pendingPreview, showingWarnings = false;
  const panels = [part('original'),part('after')];
  const fit = () => {
    for (const panel of panels) {
      const frame = panel.firstElementChild;
      if (frame && panel.clientWidth) frame.style.transform = 'scale(' +
        Math.min(panel.clientWidth/frame.offsetWidth,panel.clientHeight/frame.offsetHeight) + ')';
    }
  };
  const sizes = new ResizeObserver(fit);
  for (const panel of panels) sizes.observe(panel);
  dialog.addEventListener('close', () => { sizes.disconnect(); clearTimeout(pendingPreview); });
  function draw() {
    clearTimeout(pendingPreview);
    if (!preview.open || preview.hidden) return;
    const frame = deck.frames.find(f=>f.id === picker.value);
    const status = part('preview-status');
    try {
      const next = previewRevisionFrame(frame,rows.map(r=>r.field),selected());
      for (const [i,view] of [frame,next].entries()) {
        panels[i].style.aspectRatio = view.w + ' / ' + view.h;
        panels[i].innerHTML = renderFrame(view);
      }
      fit();
      status.textContent = rows.some(r=>r.field.frameId === frame.id && r.check.checked && !r.valid) ?
        t('Invalid changes are omitted from this preview.') : '';
    } catch {
      for (const panel of panels) panel.replaceChildren();
      status.textContent = t('This frame could not be previewed. Check your edits and reopen Orbit AI if the deck changed.');
    }
  }
  picker.onchange = preview.ontoggle = draw;
  function selected() {
    const edits = new Map();
    for (const {field,input,check,valid} of rows) {
      if (valid && check.checked && !check.disabled) edits.set(field.id, input.value);
    }
    return edits;
  }

  function update() {
    let checked = 0, changed = 0, invalid = 0, visible = 0;
    for (const row of rows) {
      if (!row.node.hidden) visible++;
      if (row.check.disabled) continue;
      changed++;
      if (!row.check.checked) continue;
      checked++;
      if (!row.valid) invalid++;
    }
    const status = checked + ' of ' + changed + ' selected' + (invalid ? ' · ' + invalid + (' ' + t('to fix')) : '');
    if (count.textContent !== status) count.textContent = status;
    empty.textContent = !rows.length ? t('No changes to review. Try another model or adjust your directions.') :
      !visible ? t('No matching changes. Try a different filter.') : '';
    const flagged = rows.filter(r=>r.flagged).length;
    warnings.hidden = !flagged && !showingWarnings;
    warnings.textContent = showingWarnings ? t('Show all') : (t('Check') + ' ') + flagged + (flagged === 1 ? ' warning' : ' warnings');
    warnings.setAttribute('aria-pressed',String(showingWarnings));
    const filtered = showingWarnings || filter.value.trim();
    part('all').textContent = filtered ? t('Select visible') : t('Select all');
    part('none').textContent = filtered ? t('Clear visible') : t('Select none');
    part('all').disabled = part('none').disabled = visible === 0;
  }
  function changed() {
    update();
    clearTimeout(pendingPreview);
    if (preview.open) pendingPreview = setTimeout(draw,120);
    onChange();
  }
  function toggle(value) {
    for (const {node,check} of rows) if (!node.hidden && !check.disabled) check.checked = value;
    changed();
  }
  part('all').onclick = () => toggle(true);
  part('none').onclick = () => toggle(false);
  destination.onchange = changed;
  filter.oninput = () => {
    const query = filter.value.trim().toLowerCase();
    for (const {node,field,input,note,flagged} of rows) {
      node.hidden = (showingWarnings && !flagged) || !!query && ![field.kind, field.label, field.text, input.value, note.textContent]
        .some(value => value.toLowerCase().includes(query));
    }
    update();
  };
  warnings.onclick = () => { showingWarnings = !showingWarnings; filter.oninput(); };

  function makeRow(field, text) {
    const node = part('row').content.firstElementChild.cloneNode(true);
    const check = node.querySelector('input'), input = node.querySelector('textarea');
    const note = node.querySelector('.revision-note span');
    const length = node.querySelector('.revision-note small');
    const row = {node,field,input,check,note};
    node.dataset.fieldId = field.id;
    node.querySelector('.revision-field span').textContent = field.label;
    node.querySelector('.revision-before').textContent = field.text;
    input.setAttribute('aria-label', (t('Replacement for') + ' ') + field.label);
    note.id = 'ai-revision-note-' + field.id;
    input.setAttribute('aria-describedby',note.id);
    input.value = text;
    input.rows = Math.min(8, Math.max(2, text.split('\n').length, Math.ceil(text.length / 42)));
    const originalNumbers = numbers(field.text);
    function inspect() {
      const value = input.value;
      row.valid = isRevisionText(value, field.limit);
      const warnings = [];
      check.disabled = value === field.text;
      if (check.disabled) warnings.push(t('Unchanged'));
      else if (!row.valid) warnings.push(value.length > field.limit ? t('Shorten the replacement.') : 'Enter plain text or deselect this field.');
      else {
        if (numbers(value) !== originalNumbers) warnings.push(t('Check the numbers.'));
        if (value.length < field.text.length * 0.35 && field.text.length > 24) warnings.push(t('Check for missing details.'));
        if (value.length > field.text.length * 1.25 + 6 && field.kind !== 'notes') warnings.push(t('Longer text may wrap.'));
      }
      input.setAttribute('aria-invalid', String(!row.valid));
      note.textContent = warnings.join(' ');
      row.flagged = !check.disabled && !!warnings.length;
      length.textContent = value.length + ' / ' + field.limit;
    }
    check.onchange = changed;
    input.oninput = () => { inspect(); changed(); };
    inspect();
    return row;
  }

  return {
    snapshot() {
      return {destination:destination.value,values:rows.map(({input,check}) => [input.value,check.checked])};
    },
    start(fields, edits, {action, target, model, gpu} = {}, state) {
      const title = {translate:(t('Translation to') + ' ') + target, improve:t('Clarity and flow'), shorten:t('Shorter wording'), custom:t('Custom edit')};
      part('source').textContent = [title[action],model].filter(Boolean).join(' · ');
      const copy = !!allowCopy();
      destination.options[0].disabled = !copy;
      destination.disabled = !copy;
      destination.value = copy ? state?.destination || 'new' : 'current';
      filter.value = '';
      showingWarnings = false;
      rows = fields.filter(field => edits.has(field.id) && edits.get(field.id) !== field.text)
        .map((field,i) => {
          const row = makeRow(field, state?.values[i][0] ?? edits.get(field.id));
          row.check.checked = state ? state.values[i][1] : !gpu;
          return row;
        });
      const fragment = dialog.ownerDocument.createDocumentFragment();
      for (const {node} of rows) fragment.append(node);
      list.replaceChildren(fragment);
      const affected = new Set(rows.filter(r=>!['notes','stop'].includes(r.field.kind)).map(r=>r.field.frameId));
      const previous = picker.value;
      const frames = deck.frames.filter(f=>!f.free && affected.has(f.id));
      picker.replaceChildren(...frames.map((frame,i) => new Option((i+1) + ' · ' + (frame.title || t('Untitled frame')),frame.id)));
      if (frames.some(f=>f.id === previous)) picker.value = previous;
      preview.hidden = !frames.length;
      for (const panel of panels) panel.replaceChildren();
      draw();
      update();
    },
    selected,
    invalid: () => rows.some(row => row.check.checked && !row.check.disabled && !row.valid),
    fresh: () => destination.value === 'new' && !!allowCopy(),
    update
  };
}
