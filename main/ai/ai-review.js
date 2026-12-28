import { setupDraftChecks } from './ai-draft-checks.js';
import { prepareChapters } from '../story/chapters.js';
import { outlinePlan } from './ai-outline.js';
import { outlineRanges, canMove, moveSlide } from './ai-order.js';
import { cameraTour, closeupCamera, setupTour } from './ai-tour.js';
import { lookControls, setupLooks } from './ai-looks.js';
import { t, bindMarkup } from '../i18n/index.js';
import { designSlides, designPalette } from './ai-design.js';
import { styleDesign } from './ai-presentation-style.js';
import { animations, maxStagger, visitLimits, pathEntrances } from './ai-animation.js';
import { setupPictureReview } from './ai-pictures.js';
import { playBuilds, setupDraftPlayback } from './ai-animate.js';
import { draftImagePanel,draftPhotoPanel,imageProvider } from './ai-image.js';
import { storyboard, designInput, alignSpecs, layouts, visuals, themes, transitions, chartLayouts, imageLayouts } from './ai-storyboard.js';

const optionName = name => name === 'split' ? 'Split entrance' : name.charAt(0).toUpperCase()+name.slice(1);
const options = choices => choices.map(name => '<option value="' + name + '">' + optionName(name) + '</option>').join('');
const timing = (key,label) => {
  const [min,max] = visitLimits[key];
  return '<label>' + label + '<input type="number" id="ai-draft-' + key + '" min="' + min + '" max="' + max + '"></label>';
};
export const slidePreview = `
  <div id="ai-slide-review" hidden>
    <div id="ai-preview" aria-hidden="true" inert></div>
    <div id="ai-draft-player" hidden inert><div class="presentation"><div class="viewport"></div></div></div>
    <div class="ai-line ai-switcher">
      <button id="ai-prev" class="secondary-button" aria-label="Previous draft slide">←</button>
      <button type="button" class="ai-link" id="ai-all-slides" title="All slides" aria-expanded="false" aria-controls="ai-filmstrip">
        <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5">
          <rect x="1" y="1" width="5.5" height="5.5" rx="1"/><rect x="9.5" y="1" width="5.5" height="5.5" rx="1"/>
          <rect x="1" y="9.5" width="5.5" height="5.5" rx="1"/><rect x="9.5" y="9.5" width="5.5" height="5.5" rx="1"/>
        </svg><span id="ai-slide-index" role="status"></span>
      </button>
      <span id="ai-draft-position" role="status" hidden></span>
      <button id="ai-forward" class="secondary-button" aria-label="Next draft slide">→</button>
      <button id="ai-play-draft" class="ai-link">Play draft</button>
    </div>
    <p id="ai-draft-progress" hidden></p>
    <div id="ai-draft-settings">
    <button type="button" class="secondary-button" id="ai-preview-closeup" aria-controls="ai-preview" aria-pressed="false" hidden>
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round">
        <circle cx="6.5" cy="6.5" r="5"/><path d="M10 10l4.5 4.5M4.5 6.5h4"/><path d="M6.5 4.5v4"/>
      </svg>
      <span>Preview close-up</span>
      <bdi id="ai-closeup-title"></bdi>
    </button>
    <div id="ai-filmstrip" hidden></div>
    <div id="ai-slide-order" role="group" aria-labelledby="ai-order-label">
      <span id="ai-order-label"></span>
      <button type="button" class="secondary-button" id="ai-move-up"><span aria-hidden="true">↑</span> Move slide up</button>
      <button type="button" class="secondary-button" id="ai-move-down"><span aria-hidden="true">↓</span> Move slide down</button>
    </div>
    <div class="ai-provider-row">
      <label>Slide layout<select id="ai-layout"></select></label>
      <label>Artwork<select id="ai-art">${options(visuals)}</select></label>
    </div>
    ${draftPhotoPanel}
    <label id="ai-metric-label" hidden>Highlight a value<select id="ai-metric"></select></label>
    <div class="ai-provider-row ai-builds">
      <label>Animation<select id="ai-animation">${options(animations)}</select></label>
      <button id="ai-play" class="secondary-button">Preview animation</button>
    </div>
    <details id="ai-draft-timing">
      <summary id="ai-draft-caption"></summary>
      <div class="ai-provider-row">
        <label>Reveal<select id="ai-draft-sequence">
          <option value="click">On each click</option><option value="together">Together</option>
          <option value="after">One by one</option><option value="stagger">Stagger</option>
        </select></label>
        <label>Build order<select id="ai-draft-order">
          <option value="reading">Reading order</option><option value="across">Left to right</option><option value="reverse">Reverse</option>
        </select></label>
        ${timing('revealMs','Entrance (ms)')}${timing('staggerMs','Step (ms)')}
        <label>Enter from<select id="ai-draft-direction">${options(['auto','left','right','top','bottom'])}</select></label>
        ${timing('distance','Distance (%)')}
        <label>Easing<select id="ai-draft-easing"><option value="smooth">Smooth</option><option value="classic">Fast start</option><option value="linear">Linear</option></select></label>
        ${timing('duration','Camera travel (ms)')}${timing('bend','Bend')}${timing('pullback','Zoom out (%)')}
      </div>
    </details>
    ${draftImagePanel}
    <label id="ai-points-label">Key points<textarea id="ai-points" rows="3" maxlength="400" spellcheck="false" dir="auto" placeholder="One short point per line"></textarea></label>
    <p id="ai-layout-tip"></p>
    <details id="ai-notes-panel"><summary>Speaker notes &amp; camera</summary>
      <textarea id="ai-notes" dir="auto" rows="3" aria-label="Speaker notes" maxlength="1200" spellcheck="false"></textarea>
      <button type="button" class="ai-link" id="ai-notes-time" aria-controls="ai-draft-checks"></button>
      <label>Camera move<select id="ai-move">${options(transitions)}</select></label>
    </details>
    </div>
  </div>`;
export const deckStyle = `<div id="ai-deck-options" hidden>
  <div class="ai-provider-row" id="ai-style-row">
  <label>Presentation style<select id="ai-delivery">
    <option value="auto">Auto</option><option value="zoom">Zoom map</option><option value="slides">Classic slides</option></select></label>
  <label>Theme<select id="ai-theme">${options(themes)}</select></label>
  <label>Motion<select id="ai-motion"><option>Subtle</option><option>Cinematic</option><option>None</option></select></label>
  </div>
  ${lookControls}
  ${cameraTour}
  </div>`;

export function setupReview(dialog, el, renderFrame, error, {canIllustrate,illustrate,importPhoto}) {
  let index = 0, plan, timer, slidePreview, cursor = 0;
  const pictures = setupPictureReview(el, {render,generate:illustrate,showSlide(i) { index = i; render(); el('prev').parentElement.scrollIntoView({block:'center'}); }});
  const outline = el('result');
  // Export only what the author can inspect in this field, even when the
  // outline is unfinished. The review plan also contains private notes.
  const download = el('save-outline');
  download.onclick = () => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([outline.value], {type:'text/plain;charset=utf-8'}));
    link.download = 'Orbit-' + t('outline') + '.txt';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href),1000);
  };
  let titleEdit;
  function editedTitle(text) {
    if (!titleEdit || !text.startsWith(titleEdit.prefix) || !text.endsWith(titleEdit.suffix)) return;
    const end = text.length - titleEdit.suffix.length;
    if (end >= titleEdit.prefix.length) return text.slice(titleEdit.prefix.length,end);
  }
  const checks = setupDraftChecks(el, hint => {
    index = hint.index;
    if (!render()) return;
    const {start,end} = outlineRanges(outline.value)[index];
    const titleEnd = start + outline.value.slice(start,end).split('\n',1)[0].length;
    const details = hint.kind === 'detail';
    if (!details) titleEdit = {prefix:outline.value.slice(0,start), suffix:outline.value.slice(titleEnd)};
    outline.focus();
    const from = details ? titleEnd + outline.value.slice(titleEnd,end).search(/\S/) : start;
    outline.setSelectionRange(from, details ? end : titleEnd);
    outline.scrollIntoView({block:'center'});
  });
  const tour = setupTour(el,render,i=>{
    index = i;
    if (!render() || !camera) return;
    showCloseup(true);
    closeup.focus();
  });
  const looks = setupLooks(dialog,el,renderFrame,{render,goTo(i) { index = i; render(); }});
  const preview = el('preview');
  const player = setupDraftPlayback(dialog,el,renderFrame);
  const closeup = el('preview-closeup');
  let camera;
  const fit = () => {
    const frame = preview.firstElementChild;
    if (!frame || !preview.clientWidth) return;
    if (camera && closeup.getAttribute('aria-pressed') === 'true') {
      const {x,y,scale} = camera;
      frame.style.transform = `scale(${preview.clientWidth/1280}) translate(${x}px,${y}px) scale(${scale})`;
    } else frame.style.transform = 'scale(' + preview.clientWidth / frame.offsetWidth + ')';
  };
  function showCloseup(active) {
    if (!camera || !slidePreview) return;
    // Discard any partial build so the detail appears fully revealed.
    if (cursor) {
      preview.innerHTML = renderFrame(slidePreview.frame);
      cursor = 0;
      el('play').textContent = t('Preview animation');
    }
    closeup.setAttribute('aria-pressed',active);
    fit();
    preview.scrollIntoView({block:'nearest',behavior:'instant'});
  }
  closeup.onclick = () => showCloseup(closeup.getAttribute('aria-pressed') !== 'true');
  const observer = new ResizeObserver(fit);
  observer.observe(preview);
  dialog.addEventListener('close', () => { observer.disconnect(); clearTimeout(timer); });
  function render(strict = false) {
    clearTimeout(timer);
    timer = undefined;
    player.stop();
    try {
      if (plan.outline !== el('result').value) pictures.report('');
      // A targeted rename can replace a duplicate title entirely. Keep the
      // selected slide's identity only while that one title line is edited.
      const text = outline.value;
      const title = editedTitle(text);
      // A pause between Delete and typing is not a request to remove the
      // slide. Reconcile a real deletion when the outline loses focus.
      if (title?.trim() === '' && document.activeElement === outline && !strict) return;
      let aligned;
      if (title && /^\S[^\n]*$/.test(title) && !/^#\s/.test(title)) {
        aligned = {...plan, outline:text};
      } else {
        aligned = alignSpecs(text,plan);
        titleEdit = undefined;
      }
      const rows = designInput(text,aligned);
      plan = aligned;
      index = Math.min(index,rows.length-1);
      const ranges = outlineRanges(plan.outline);
      const section = rows.slice(0,index+1).findLast(row=>row.chapter)?.chapter;
      el('slide-order').hidden = rows.length === 1;
      el('move-up').disabled = !canMove(ranges,index,-1);
      el('move-down').disabled = !canMove(ranges,index,1);
      el('order-label').textContent = section ? t('Within chapter “{0}”',section) : t('Slide order');
      const presentationStyle = el('delivery').value;
      const defaults = styleDesign(presentationStyle,plan);
      // The chapter dialog can infer breaks in a pasted outline. Plan
      // these before the preview so motion and suggested close-ups agree.
      checks.update(rows);
      prepareChapters(rows,presentationStyle);
      rows.forEach((row,i)=>{
        const spec = plan.specs[i];
        if (spec.image) row.image = spec.image;
        if (spec.cameraOverride) row.cameraOverride = spec.cameraOverride;
        if (spec.timingOverrides) row.timingOverrides = spec.timingOverrides;
      });
      const slide = rows[index];
      const theme = el('theme').value, motion = el('motion').value;
      const options = {theme,motion,presentationStyle,direction:plan.direction,variation:plan.variation,pace:el('pace').value};
      const slides = designSlides(rows,options);
      if (strict) {
        const missing = rows.findIndex((r,i)=>r.image && !slides[i].frame.items.some(item=>item.src === r.image.src));
        if (missing !== -1) throw Error((t('Slide') + ' ') + (missing+1) + (' ' + t('has a picture outside its layout. Choose an artwork layout or restore built-in artwork.')));
      }
      el('result-title').textContent = t('Review {0}', t(rows.length === 1 ? '{0} slide' : '{0} slides', rows.length));
      preview.innerHTML = renderFrame(slides[index].frame);
      slidePreview = slides[index];
      cursor = 0;
      el('play').textContent = t('Preview animation');
      el('play-draft').disabled = false;
      pictures.update(rows,plan,index);
      looks.update({plan,index,rows,options,slides});
      const visits = tour.update(slides,rows,plan,options);
      const arrangement = tour.placement(presentationStyle,defaults.arrangement);
      const detail = visits?.details.get(slidePreview.frame.id);
      camera = closeupCamera(slidePreview.frame,detail);
      closeup.hidden = !camera;
      closeup.setAttribute('aria-pressed',false);
      el('closeup-title').textContent = detail?.title || '';
      fit();
      el('prev').disabled = index === 0;
      el('forward').disabled = index === rows.length-1;
      const position = t('Slide {0} of {1}',index+1,rows.length);
      if (el('slide-index').textContent !== position) {
        el('slide-index').textContent = position;
        el('all-slides').setAttribute('aria-label',position + ' · ' + t('All slides'));
      }
      const spec = plan.specs[index];
      const metric = spec.layout === 'metric' && plan.table;
      el('layout').value = metric ? 'metric' : slide.layout;
      el('metric-label').hidden = !metric;
      if (metric) {
        const auto = slide.layout === 'metric' ? slide.data[0].label : t('Full chart');
        el('metric').replaceChildren(
          new Option(spec.metricIndex == null ? t('Auto') + ' · ' + auto : t('Auto'),''),
          ...metric.rows.map(({label,value},i)=>new Option(label + ' · ' + value,String(i))));
        el('metric').value = spec.metricIndex ?? '';
      }
      el('art').value = slide.visual;
      const slot = imageLayouts.includes(slide.layout);
      const enabled = canIllustrate();
      el('art').disabled = !slot || !!slide.image;
      el('photo-panel').hidden = !slot && !slide.image;
      el('photo-add').textContent = slide.image ? t('Replace picture') : t('Use my photo');
      el('photo-add').disabled = el('photo-frame').disabled = !slot;
      el('photo-frame').value = slide.image?.framing || 'fit';
      el('photo-warning').hidden = slot;
      el('illustrate').hidden = !pictures.enabled() || !slot;
      el('image-info').textContent = enabled ? imageProvider + t('. Sends this image prompt only. Each generation uses additional credits.') :
        t('Use OpenRouter for this draft to generate pictures. You can also add them later with AI → Image.');
      el('illustration-form').hidden = !enabled;
      el('image-edit').hidden = !slide.image;
      el('image-alt').value = slide.image?.text || '';
      el('image-prompt').value = plan.specs[index].imagePrompt || '';
      el('image-generate').disabled = !enabled || !slot || !el('image-prompt').value.trim();
      el('image-generate').textContent = slide.image ? t('Generate another') : t('Generate image');
      el('animation').value = slide.animation;
      el('animation').disabled = motion === 'None';
      const details = slidePreview.motionSettings;
      const builds = slidePreview.stop.effects.length > 0;
      const multiple = builds && details.groupCount > 1;
      el('play').disabled = !builds;
      el('move').value = details.camera;
      el('move').disabled = motion === 'None';
      const moving = details.camera !== 'cut';
      const sequence = {click:t('On each click'),together:t('Together'),after:t('One by one'),stagger:t('Stagger')};
      const entrance = optionName(details.animation);
      el('draft-caption').textContent = [
        builds ? [slide.animation === 'auto' && t(entrance),multiple && sequence[details.sequence],
          details.revealMs + ' ms'].filter(Boolean).join(' · ') : t('Still objects'),
        moving ? t('{0} camera',t(details.camera[0].toUpperCase()+details.camera.slice(1))) + ' · ' + details.duration + ' ms' : t('camera cut')
      ].join('  /  ');
      el('draft-timing').hidden = !moving && !builds;
      const path = builds && pathEntrances.includes(details.animation);
      for (const [key,visible] of Object.entries({sequence:multiple,order:multiple && details.sequence!=='together',
        revealMs:builds,staggerMs:multiple && details.sequence==='stagger',
        direction:path && details.animation!=='split',distance:path,
        duration:moving,easing:moving,bend:moving,pullback:details.camera==='smooth'})) {
        const field = el('draft-'+key);
        field.parentElement.hidden = !visible;
        if (key === 'staggerMs') {
          field.max = maxStagger(details.groupCount);
          field.title = t('{0} to {1}',0,field.max);
        }
        field.value = details[key];
      }
      const stage = ['comparison','diagram','process'].includes(slide.layout);
      const points = slide.points;
      const bad = stage && (points.length < 2 || points.length > 4 || (slide.layout === 'comparison' && points.length !== 2));
      el('points-label').hidden = !stage && !points.length;
      if (document.activeElement !== el('points')) el('points').value = points.join('\n');
      if (document.activeElement !== el('notes')) el('notes').value = slides[index].stop.notes;
      el('layout-tip').textContent = bad ? (t('Text layout shown. Add') + ' ') + t(slide.layout === 'comparison' ? 'two' : 'two to four') +
        (' ' + t('short points for this layout.')) : metric && slide.layout !== 'metric' ?
        t('Several labels match. Showing the full chart until you choose a value.') : '';
      error('');
      return {slides, theme, motion, presentationStyle, tour:visits, palette:designPalette(theme), arrangement};
    } catch (reason) {
      checks.invalidate();
      tour.invalidate();
      preview.replaceChildren();
      closeup.hidden = true;
      camera = undefined;
      pictures.invalidate();
      looks.invalidate(plan);
      slidePreview = null;
      el('play').disabled = el('play-draft').disabled = el('image-generate').disabled = true;
      // The cause may be an overlong key point. Keep editing possible.
      el('prev').disabled = el('forward').disabled = true;
      el('move-up').disabled = el('move-down').disabled = true;
      if (strict) throw reason;
      error(t(reason.message));
    }
  }
  function change(field,value) {
    (plan.specs[index] ??= {})[field] = value;
    render();
  }
  el('theme').onchange = el('motion').onchange = () => render();
  el('play-draft').onclick = () => {
    if (player.playing()) return player.stop();
    try { player.start(render(true)); }
    catch (reason) { player.stop(); error(reason.message); }
  };
  el('prev').onclick = () => { if (index) index--; render(); };
  el('forward').onclick = () => { index++; render(); };
  function reorder(delta) {
    if (el('result').value !== plan.outline) return;
    const previous = plan;
    plan = moveSlide(plan,index,delta);
    if (plan === previous) return;
    el('result').value = plan.outline;
    index += delta;
    pictures.report('');
    try { render(true); }
    catch (reason) {
      plan = previous;
      el('result').value = plan.outline;
      index -= delta;
      render();
      error(t(reason.message));
    }
    // At a chapter boundary keep keyboard focus on the reverse action.
    const button = el(delta === 1 ? 'move-down' : 'move-up');
    (button.disabled ? el(delta === 1 ? 'move-up' : 'move-down') : button).focus();
  }
  el('move-up').onclick = () => reorder(-1);
  el('move-down').onclick = () => reorder(1);
  el('layout').onchange = event => change('layout',event.target.value);
  el('metric').onchange = event => change('metricIndex',event.target.value === '' ? undefined : Number(event.target.value));
  el('move').onchange = event => change('cameraOverride',event.target.value);
  el('animation').onchange = event => change('animation',event.target.value);
  el('draft-timing').onchange = event => {
    const field = event.target, key = field.id.slice('ai-draft-'.length);
    if (key === 'staggerMs' && field.validity.rangeOverflow) field.value = field.max;
    if (!field.value || !field.checkValidity()) { render(); return; }
    change('timingOverrides',{...plan.specs[index].timingOverrides,[key]:field.type==='number' ? field.valueAsNumber : field.value});
  };
  el('play').onclick = () => {
    if (!slidePreview) return;
    closeup.setAttribute('aria-pressed',false);
    fit();
    const step = playBuilds(preview,slidePreview.frame,slidePreview.stop,cursor);
    cursor = step.cursor;
    el('play').textContent = cursor === step.total ? t('Replay animation') :
      t('Next build ({0} of {1})',cursor+1,step.total);
  };
  el('delivery').onchange = () => {
    if (el('motion').value !== 'None') el('motion').value = styleDesign(el('delivery').value).motion;
    render();
  };
  el('image-prompt').oninput = event => {
    pictures.syncSingle(plan.specs[index],event.target.value);
    el('image-generate').disabled = !canIllustrate() || !event.target.value.trim() ||
      !imageLayouts.includes(el('layout').value);
  };
  el('image-topic').onclick = () => {
    const current = render()?.slides[index];
    if (current) {
      pictures.syncSingle(plan.specs[index],current.frame.title);
      render();
    }
    el('image-prompt').focus();
  };
  el('photo-add').onclick = () => el('photo-file').click();
  el('photo-file').onchange = async event => {
    const [file] = event.target.files;
    event.target.value = '';
    if (!file || !render() || !imageLayouts.includes(el('layout').value)) return;
    const spec = plan.specs[index];
    const image = await importPhoto(file);
    if (!image || !dialog.open || spec !== plan.specs[index]) return;
    pictures.report('');
    spec.wantImage = false;
    change('image',{...image,text:slidePreview.frame.title});
    el('image-alt').focus();
    el('image-alt').select();
  };
  el('photo-frame').onchange = event => {
    const {image} = plan.specs[index];
    if (image) change('image',{...image,framing:event.target.value});
  };
  el('image-alt').oninput = event => { plan.specs[index].image.text = event.target.value; };
  el('image-remove').onclick = () => {
    pictures.report('');
    change('image',undefined);
  };
  el('image-generate').onclick = async () => {
    if (!canIllustrate() || !render()) return;
    const spec = plan.specs[index];
    if (!spec.imagePrompt?.trim() || !imageLayouts.includes(el('layout').value)) return;
    const success = await illustrate([{number:index+1,prompt:spec.imagePrompt,accept(image) {
      spec.wantImage = false;
      change('image',{...image,text:spec.imageAlt || slidePreview.frame.title});
    }}],el('illustration-model').value,pictures.report);
    if (success) el('image-alt').focus();
  };
  el('art').onchange = event => change('visual',event.target.value);
  el('points').oninput = event => change('points',event.target.value.split('\n').map(s=>s.trim()).filter(Boolean));
  el('notes').oninput = event => {
    const spec = plan.specs[index];
    if (!spec) return;
    spec.notes = event.target.value;
    if (slidePreview) checks.updateNotes(index,spec.notes);
  };
  function syncOutline() {
    clearTimeout(timer);
    // Validation can scroll an error into view. Avoid moving the button
    // between pointer down and click when downloading unfinished text.
    if (download.matches(':active')) {
      timer = setTimeout(syncOutline,220);
      return;
    }
    if (!el('slide-review').hidden && (timer !== undefined || plan?.outline !== outline.value)) render();
    if (document.activeElement !== outline) titleEdit = undefined;
  }
  outline.oninput = () => {
    if (el('slide-review').hidden) return;
    pictures.invalidate();
    looks.invalidate(plan);
    clearTimeout(timer);
    timer = setTimeout(syncOutline,220);
  };
  outline.onblur = syncOutline;
  // Follow the outline cursor on explicit navigation, without jumping as
  // someone types or pastes a new outline. A chapter points to its first slide.
  function followLine() {
    if (el('slide-review').hidden || outline.selectionStart !== outline.selectionEnd) return;
    const ranges = outlineRanges(outline.value);
    if (!ranges.length) return;
    const next = ranges.findIndex(range => outline.selectionStart <= range.end);
    const target = next === -1 ? ranges.length - 1 : next;
    if (index !== target) { index = target; render(); }
  }
  el('result').onclick = followLine;
  el('result').onkeyup = e => {
    if (['ArrowDown','ArrowUp','Home','End'].includes(e.key)) followLine();
  };
  return {
    start(reply,request) {
      const next = request.localOutline ? outlinePlan(reply,request) : storyboard(reply,request);
      // Back to the offline source is still the same editing session.
      // Keep photo and undo associations on the matched slide objects.
      if (request.localOutline && request.resumeOutline && plan) {
        const aligned = alignSpecs(next.outline,plan);
        const selected = plan.specs[index];
        const known = new Set([...plan.specs,...(plan.removed || []).map(entry=>entry.spec)]);
        if (aligned.specs.some(spec=>known.has(spec))) {
          aligned.specs.forEach((spec,i)=>{
            if (!known.has(spec)) aligned.specs[i] = next.specs[i];
          });
          index = Math.max(0,aligned.specs.indexOf(selected));
          plan = {...aligned,direction:next.direction,theme:next.theme};
          el('look').value = plan.direction;
          el('theme').value = plan.theme;
          el('result').value = plan.outline;
          render(true);
          return;
        }
      }
      index = 0;
      plan = next;
      if (request.localOutline) request = {...request,count:plan.specs.length,planImages:false,autoImages:0};
      const mismatch = pictures.start(request,plan);
      const warning = el('count-warning');
      warning.hidden = !mismatch;
      warning.textContent = mismatch ? t('Requested {0} slides, received {1}. Review the outline before applying.',mismatch.requested,mismatch.returned)
        + (request.autoImages ? ' ' + t('Automatic images skipped.') : '') : '';
      if (request.sourceOnly && mismatch && mismatch.returned < mismatch.requested)
        warning.textContent += ' ' + t('Use this shorter draft or go back and add another observation for each missing slide.');
      looks.start(plan);
      tour.start(plan);
      el('draft-timing').open = false;
      el('illustrate').open = false;
      el('delivery').value = request.presentationStyle || 'auto';
      el('layout').innerHTML = options(layouts.filter(name => !chartLayouts.includes(name) || plan.table));
      bindMarkup(el('layout'));
      el('theme').value = plan.theme;
      el('motion').value = plan.still || matchMedia('(prefers-reduced-motion: reduce)').matches ? 'None' :
        request.savedMotion || styleDesign(request.presentationStyle,plan).motion;
      el('result').value = plan.outline;
      render(true);
    },
    finish: () => render(true),
    automatic:pictures.automatic, report:pictures.report, stopPreview:player.stop,
  };
}
