import { pictureExclusion } from './ai-brief.js';
import { t } from '../i18n/index.js';
import { imageEstimate, imageModelSelect } from './ai-image.js';
import { imageLayouts, imageSuggestions, imageIdea, imageLimit } from './ai-storyboard.js';

export const pictureOptions = `
  <div id="ai-picture-options" hidden>
    <div class="ai-line" id="ai-picture-row">
      <label for="ai-picture-mode">Slide images</label>
      <select id="ai-picture-mode" aria-describedby="ai-picture-hint">
        <option value="review">Review suggestions</option>
        <option value="auto">Generate automatically</option>
        <option value="off">Built-in artwork only</option>
      </select>
    </div>
    <div id="ai-picture-choice" hidden>${imageModelSelect('ai-auto-model')}</div>
    <p id="ai-picture-hint"></p>
  </div>`;

export const pictureReview = `
  <div id="ai-picture-bar" hidden>
    <details id="ai-picture-plan">
      <summary><strong id="ai-picture-title"></strong><span>Choose slides &amp; edit prompts</span></summary>
      <div id="ai-picture-settings">
        <p>Only checked prompts go to the image model through OpenRouter. Prices are estimates. Skip generation to keep built-in artwork.</p>
        ${imageModelSelect('ai-picture-model')}
      </div>
      <div id="ai-picture-list"></div>
    </details>
    <button class="secondary-button" id="ai-picture-generate"></button>
    <p id="ai-picture-message" role="status"></p>
  </div>`;

const countText = n => t(n === 1 ? '{0} image' : '{0} images', n);

// The only place that grants automatic image requests. This setting is never
// sourced from a model response, prompt history, preferences or an imported file.
export function setupPictureOptions(el) {
  const mode = el('picture-mode'), model = el('auto-model');
  function reset() { mode.value = 'review'; }
  function update(enabled) {
    const data = !!el('table').value.trim();
    const excluded = enabled && pictureExclusion(el('text').value);
    el('picture-options').hidden = !enabled;
    mode.querySelector('[value=auto]').disabled = data;
    if ((!enabled || data || excluded) && mode.value === 'auto') reset();
    mode.disabled = el('picture-row').hidden = !!excluded;
    const auto = mode.value === 'auto', n = imageLimit(Number(el('count').value));
    el('picture-choice').hidden = !auto;
    el('picture-hint').textContent = excluded ? t('Your brief turns off image requests.') :
      auto ?
      (t('For this draft, Orbit sends suggested prompts to OpenRouter for up to') + ' ') + countText(n) +
      ' (' + imageEstimate(model.value,n) + (' ' + t('extra if all are used). Actual charges may vary.')) :
      mode.value === 'off' ? t('Use editable Orbit artwork. No image requests.') :
      data ? t('Review image prompts before generating. Automatic images are off for drafts with chart data.') :
      t('Orbit plans motion and suggests pictures. Review the prompts and cost before generating images.');
    return enabled && auto ? (t('Draft + up to') + ' ') + countText(n) + ' · ' + t('{0} extra',imageEstimate(model.value,n)) : '';
  }
  function take(enabled) {
    if (!enabled || mode.value === 'off' || pictureExclusion(el('text').value)) return {planImages:false};
    const autoImages = mode.value === 'auto' && !el('table').value.trim() ? imageLimit(Number(el('count').value)) : 0;
    if (autoImages) reset();
    return {planImages:true, autoImages, pictureModel:model.value};
  }
  return {update,reset,take};
}

// A choice belongs to the slide spec, so moving a slide never transfers a
// paid image or an approved prompt to whatever takes its old position.
export function setupPictureReview(el, {render,generate,showSlide}) {
  const model = el('picture-model'), single = el('illustration-model');
  const list = el('picture-list'), button = el('picture-generate'), message = el('picture-message');
  let active, entries = [], current, ready = true, seen, allowance = 0;
  function start(request,plan) {
    active = !!request.planImages && !pictureExclusion(request.text);
    // Consent applies to the requested draft. Editing a mismatched reply
    // back to the requested length must never restore automatic generation.
    const requested = request.count, returned = plan.specs.length;
    const mismatch = requested === returned ? null : {requested,returned};
    allowance = active && !mismatch && request.autoImages > 0 ?
      Math.min(request.autoImages,imageLimit(requested)) : 0;
    seen = new WeakSet(plan.specs.filter(spec=>!spec.layout || imageLayouts.includes(spec.layout)));
    el('picture-plan').open = false;
    model.value = single.value = request.pictureModel || model.options[0].value;
    message.textContent = '';
    entries = [];
    return mismatch;
  }
  const pending = () => entries.filter(({spec})=>!spec.image && spec.wantImage);
  function refresh() {
    const done = entries.filter(({spec})=>spec.image).length;
    const picked = pending(), n = picked.length;
    el('picture-title').textContent = [done ? t('{0} ready',countText(done)) : '',
      n ? t('{0} selected',countText(n)) : ''].filter(Boolean).join(' · ') || t('Add images');
    button.hidden = !n;
    button.disabled = !ready || !n || picked.some(({spec})=>!spec.imagePrompt?.trim());
    button.textContent = n ? (t('Generate') + ' ') + countText(n) + ' · ' + imageEstimate(model.value,n) : '';
  }
  model.onchange = () => { single.value = model.value; refresh(); };
  single.onchange = () => { model.value = single.value; refresh(); };
  function edit(spec,value) {
    spec.imagePrompt = value;
    spec.imageAlt = '';
    refresh();
  }
  function update(rows,plan,index) {
    current = index;
    ready = true;
    entries = [];
    list.replaceChildren();
    if (active) {
      rows.forEach((row,i)=>{
        const spec = plan.specs[i];
        if (!imageLayouts.includes(row.layout)) return;
        if (!seen.has(spec)) {
          seen.add(spec);
          if (!plan.table) Object.assign(spec,imageIdea(row.title,plan.theme));
        }
        entries.push({spec,row,i});
      });
      const picks = new Set(imageSuggestions(rows,plan.specs));
      for (const {spec,row,i} of entries) {
        spec.wantImage ??= picks.has(i);
        const line = document.createElement('div'), label = document.createElement('label'), box = document.createElement('input');
        const text = document.createElement('span'), prompt = document.createElement('textarea');
        box.type = 'checkbox';
        box.checked = !!spec.wantImage && !spec.image;
        box.disabled = !!spec.image;
        box.setAttribute('aria-label',(t('Generate image for slide') + ' ') + (i+1));
        text.textContent = (i+1) + '. ' + row.title;
        prompt.rows = 3;
        prompt.maxLength = 1200;
        prompt.spellcheck = false;
        prompt.autocomplete = 'off';
        prompt.dir = 'auto';
        prompt.placeholder = t('Describe an image for this slide');
        prompt.setAttribute('aria-label',(t('Image prompt for slide') + ' ') + (i+1));
        prompt.value = spec.imagePrompt || '';
        // The text box has its own accessible name. Clicking into it must
        // never implicitly check a paid generation.
        prompt.oninput = () => {
          edit(spec,prompt.value);
          if (current === i) {
            el('image-prompt').value = prompt.value;
            el('image-generate').disabled = !prompt.value.trim();
          }
        };
        box.onchange = () => { spec.wantImage = box.checked; refresh(); };
        label.append(box,text);
        line.append(label);
        if (spec.image) {
          const preview = document.createElement('button'), thumb = document.createElement('img');
          preview.className = 'ai-link';
          thumb.src = spec.image.src;
          thumb.alt = '';
          preview.append(thumb,t('View slide'));
          preview.onclick = () => showSlide(i);
          line.append(preview);
        } else line.append(prompt);
        list.append(line);
      }
    }
    el('picture-bar').hidden = !entries.length;
    refresh();
  }
  function syncSingle(spec,value) {
    edit(spec,value);
    const i = entries.findIndex(entry=>entry.spec === spec);
    const prompt = list.children[i]?.querySelector('textarea');
    if (prompt) prompt.value = value;
  }
  function invalidate() { ready = false; refresh(); }
  function jobs(selected) {
    return selected.map(({spec,i,row})=>({
      number:i+1, prompt:spec.imagePrompt.trim(),
      accept(image) {
        spec.image = {...image,text:spec.imageAlt || row.title};
        spec.wantImage = false;
        render();
      }
    }));
  }
  function automatic(count) {
    const limit = Math.min(count,allowance);
    allowance = 0;
    if (!ready || !(limit > 0)) return [];
    return jobs(pending().filter(({spec})=>spec.imagePrompt?.trim()).slice(0,limit));
  }
  function report(text) { message.textContent = text; }
  button.onclick = () => {
    if (!ready || !render()) return;
    const selected = pending();
    if (!selected.length || selected.some(({spec})=>!spec.imagePrompt?.trim())) return;
    generate(jobs(selected),model.value,report);
  };
  return {start,update,invalidate,syncSingle,automatic,report,enabled:()=>active};
}
