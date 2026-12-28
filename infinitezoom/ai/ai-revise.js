import { t } from '../i18n/index.js';
import { collectFields, applyFields } from './ai-fields.js';
import { revisionBatches, readRevision } from './ai-revision-plan.js';
import { localRevision } from './ai-local-revision.js';

export const revisionPreflight = `
  <section id="ai-confirm" hidden>
    <h3 id="ai-confirm-title" tabindex="-1">Check what’s included</h3>
    <p id="ai-where"></p>
    <p id="ai-direction"></p>
    <div class="ai-line ai-included">
      <strong id="ai-request-count" role="status"></strong>
      <button type="button" class="ai-link" id="ai-toggle-fields">Deselect all</button>
    </div>
    <div id="ai-sources" role="group" aria-label="Text included for revision"></div>
    <p id="ai-confirm-hint"></p>
  </section>`;

// Keep scope approval and model output private to this dialog. Buttons act on
// local ordinals, never object IDs or UI instructions supplied by a provider.
export function setupRevision(el, {deck, checkProject, refresh}) {
  let inputs = [], spec, batches = [], cursor = 0, responses, problem, skipped;
  let active, attempts = [];
  const excluded = new Set();
  function update() {
    problem = '';
    for (const {field,box} of inputs) {
      if (box.checked) excluded.delete(field.ref);
      else excluded.add(field.ref);
    }
    const fields = inputs.filter(({box}) => box.checked).map(({field}) => field);
    try {
      batches = revisionBatches(fields,spec);
      if (!fields.length) problem = t('Include at least one field to continue.');
    } catch (reason) { problem = reason.message; batches = []; }
    const count = batches.length;
    const notes = fields.filter(f => f.kind === 'notes').length;
    el('request-count').textContent = t('{0} of {1} fields',fields.length,inputs.length) + ' · ' +
      (spec.manual ? t(count === 1 ? '{0} prompt' : '{0} prompts',count) : t(count === 1 ? '{0} request' : '{0} requests',count));
    el('toggle-fields').textContent = fields.length ? t('Deselect all') : t('Select all');
    el('confirm-hint').textContent = problem || ((notes ? (t('Includes') + ' ') + t(notes === 1 ? '{0} private speaker note' : '{0} private speaker notes', notes) + '. ' : '') +
      (spec.manual ? (t('You choose when to copy each prompt.') + ' ') : spec.compact ? (t('Processing stays on your device.') + ' ') :
        (t('Each request may use credits.') + ' ')) + t('Review the results before anything changes.'));
    cursor = 0;
    skipped = 0;
    responses = new Map();
    refresh();
  }
  el('toggle-fields').onclick = () => {
    const select = !inputs.some(({box}) => box.checked);
    for (const {box} of inputs) box.checked = select;
    update();
  };
  function prepare(options) {
    checkProject();
    const fields = collectFields(deck,options);
    if (!fields.length) throw Error(t('No editable wording in this selection. Include another frame or change the scope.'));
    spec = options;
    el('where').textContent = options.manual ? t('Copy the checked text and instructions into ChatGPT yourself.') :
      (options.compact ? (t('Runs locally with') + ' ') : (t('Send only the checked text and instructions to') + ' ')) + options.destination + '.';
    const action = {translate:(t('Translate to') + ' ') + options.target, improve:t('Improve wording'), shorten:'Shorten', custom:t('Custom instructions')};
    el('direction').textContent = [action[options.action],options.text].filter(Boolean).join(' · ');
    // Keep exclusions when retrying, including when switching models.
    inputs = fields.map(field => {
      const row = document.createElement('label'), box = document.createElement('input');
      box.type = 'checkbox';
      box.checked = !excluded.has(field.ref);
      const body = document.createElement('span'), tag = document.createElement('small');
      tag.textContent = field.label;
      const source = document.createElement('span');
      source.textContent = field.text;
      source.dir = 'auto';
      body.append(tag,source);
      row.append(box,body);
      box.onchange = update;
      return {field,box,row};
    });
    el('sources').replaceChildren(...inputs.map(i=>i.row));
    el('sources').scrollTop = 0;
    update();
  }
  function check() {
    checkProject();
    const latest = collectFields(deck,spec);
    if (inputs.some(({field,box},i) => box.checked &&
        (field.ref !== latest[i]?.ref || field.text !== latest[i]?.text)))
      throw Error(t('The deck changed. Go back and check the text again.'));
  }
  function addResult() {
    const fields = batches.flatMap(batch=>batch.fields);
    active = {fields, options:{...spec}, edits:new Map(responses),skipped};
    attempts.unshift(active);
    attempts.length = Math.min(4,attempts.length);
    return active;
  }
  function accept(edits) {
    for (const [id,value] of edits) responses.set(id,value);
    cursor++;
    if (cursor === batches.length) return addResult();
  }
  async function generate(send, signal, progress) {
    if (problem) throw Error(problem);
    while (cursor < batches.length) {
      signal.throwIfAborted();
      check();
      const batch = batches[cursor];
      const plan = spec.gpu ? localRevision(batch,spec) :
        {prompt:batch.prompt, decode:reply=>readRevision(reply,batch.fields)};
      progress(cursor+1,batches.length);
      const reply = await send(plan.prompt,plan.schema);
      signal.throwIfAborted();
      check();
      let edits;
      try { edits = plan.decode(reply); }
      catch (reason) {
        if (!spec.gpu) throw reason;
        // Qwen handles one independent field per call. Leave the source
        // intact when its answer is invalid and disclose this at review.
        skipped++;
        edits = new Map();
      }
      const done = accept(edits);
      if (done) return done;
    }
  }
  function handoff(value) {
    check();
    if (value !== undefined) {
      const done = accept(readRevision(value,batches[cursor].fields));
      if (done) return done;
    }
    const task = batches[cursor];
    el('clipboard').value = task.prompt;
    el('paste').value = '';
    el('handoff').querySelector('h3').textContent = (t('ChatGPT · Prompt') + ' ') + t('{0} of {1}',cursor+1,batches.length);
  }
  function apply(edits,fresh) {
    checkProject();
    if (!edits.size) throw Error(t('Select at least one change.'));
    const next = applyFields(deck,active.fields,edits);
    if (fresh && next.title === deck.title) {
      const suffix = ' · ' + (active.options.action === 'translate' ? active.options.target : t('Revised'));
      next.title = next.title.slice(0,160-suffix.length).trimEnd() + suffix;
    }
    return next;
  }
  return {
    prepare, generate, handoff, apply, reset:update,
    enabled: () => !problem && batches.length > 0,
    current: () => active,
    attempts: () => attempts.slice(),
    choose(i) { active = attempts[i]; return active; },
    progress: () => cursor,
  };
}
