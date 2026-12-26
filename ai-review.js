import { designSlides, designPalette } from './ai-design.js';
import { styleDesign } from './ai-presentation-style.js';
import { animations } from './ai-animation.js';
import { playBuilds } from './ai-animate.js';
import { draftImagePanel,imageProvider } from './ai-image.js';
import { storyboard, designInput, alignSpecs, layouts, visuals, themes, transitions, chartLayouts } from './ai-storyboard.js';

const options = choices => choices.map(name => '<option value="' + name + '">' +
  name.charAt(0).toUpperCase()+name.slice(1) + '</option>').join('');
export const slidePreview = `
  <div id="ai-slide-review" hidden>
    <div id="ai-preview" aria-hidden="true" inert></div>
    <div class="ai-line ai-switcher">
      <button id="ai-prev" class="secondary-button" aria-label="Previous draft slide">←</button>
      <span id="ai-slide-index" role="status"></span>
      <button id="ai-forward" class="secondary-button" aria-label="Next draft slide">→</button>
    </div>
    <div class="ai-provider-row">
      <label>Slide layout<select id="ai-layout"></select></label>
      <label>Artwork<select id="ai-art">${options(visuals)}</select></label>
    </div>
    ${draftImagePanel}
    <div class="ai-provider-row ai-builds">
      <label>Animation<select id="ai-animation">${options(animations)}</select></label>
      <button id="ai-play" class="secondary-button">Preview animation</button>
    </div>
    <label id="ai-points-label">Key points<textarea id="ai-points" rows="3" maxlength="400" spellcheck="false" dir="auto" placeholder="One short point per line"></textarea></label>
    <p id="ai-layout-tip"></p>
    <details id="ai-notes-panel"><summary>Speaker notes &amp; camera</summary>
      <textarea id="ai-notes" dir="auto" rows="3" aria-label="Speaker notes" maxlength="1200" spellcheck="false"></textarea>
      <label>Camera move<select id="ai-move">${options(transitions)}</select></label>
    </details>
  </div>`;
export const deckStyle = `<div id="ai-deck-options" class="ai-provider-row" hidden>
  <label>Presentation style<select id="ai-delivery">
    <option value="auto">Auto</option><option value="zoom">Zoom map</option><option value="slides">Classic slides</option></select></label>
  <label>Theme<select id="ai-theme">${options(themes)}</select></label>
  <label>Motion<select id="ai-motion"><option>Subtle</option><option>Cinematic</option><option>None</option></select></label>
  </div>`;

export function setupReview(dialog, el, renderFrame, error, {canIllustrate,illustrate}) {
  let index = 0, plan, timer;
  const preview = el('preview');
  const fit = () => {
    const frame = preview.firstElementChild;
    if (frame && preview.clientWidth) frame.style.transform = 'scale(' + preview.clientWidth / frame.offsetWidth + ')';
  };
  const observer = new ResizeObserver(fit);
  observer.observe(preview);
  dialog.addEventListener('close', () => { observer.disconnect(); clearTimeout(timer); });
  function render(strict = false) {
    clearTimeout(timer);
    try {
      plan = alignSpecs(el('result').value, plan);
      const rows = designInput(plan.outline,plan);
      index = Math.min(index,rows.length-1);
      const presentationStyle = el('delivery').value;
      const defaults = styleDesign(presentationStyle,plan);
      rows.forEach((row,i)=>{
        const spec = plan.specs[i];
        if (spec.image) row.image = spec.image;
        if (spec.cameraOverride) row.transition = spec.cameraOverride;
        else if (presentationStyle === 'slides') row.transition = 'cut';
        else if (presentationStyle === 'zoom') row.transition = i && row.chapter ? 'wide' : 'smooth';
      });
      const slide = rows[index];
      const theme = el('theme').value, motion = el('motion').value;
      const slides = designSlides(rows,{theme,motion});
      if (strict) {
        const missing = rows.findIndex((r,i)=>r.image && !slides[i].frame.items.some(item=>item.src === r.image.src));
        if (missing !== -1) throw Error('Slide ' + (missing+1) + ' has a picture outside its layout. Choose an artwork layout or restore built-in artwork.');
      }
      el('result-title').textContent = 'Review ' + rows.length + (rows.length === 1 ? ' slide' : ' slides');
      preview.innerHTML = renderFrame(slides[index].frame);
      fit();
      el('prev').disabled = index === 0;
      el('forward').disabled = index === rows.length-1;
      el('slide-index').textContent = 'Slide ' + (index+1) + ' of ' + rows.length;
      el('layout').value = slide.layout;
      el('art').value = slide.visual;
      const slot = ['hero','section','closing','editorial'].includes(slide.layout);
      const enabled = canIllustrate();
      el('art').disabled = !slot || !!slide.image;
      el('illustrate').hidden = !slot && !slide.image;
      el('image-info').textContent = !slot ? 'Choose Hero, Section, Editorial or Closing to display this image.' :
        enabled ? imageProvider + '. Sends this image prompt only. Each generation uses additional credits.' :
        'Use OpenRouter for this draft to generate pictures. You can also add them later with AI → Image.';
      el('illustration-form').hidden = !enabled && !slide.image;
      el('image-edit').hidden = !slide.image;
      el('image-alt').value = slide.image?.text || '';
      el('image-prompt').value = plan.specs[index].imagePrompt || '';
      el('image-generate').disabled = !enabled || !slot || !el('image-prompt').value.trim();
      el('image-generate').textContent = slide.image ? 'Generate another' : 'Generate image';
      el('animation').value = slide.animation;
      el('animation').disabled = motion === 'None';
      el('play').disabled = !slides[index].stop.effects.length;
      el('move').value = slide.transition;
      el('move').disabled = motion === 'None';
      const stage = ['comparison','diagram','process'].includes(slide.layout);
      const points = slide.points;
      const bad = stage && (points.length < 2 || points.length > 4 || (slide.layout === 'comparison' && points.length !== 2));
      el('points-label').hidden = !stage && !points.length;
      if (document.activeElement !== el('points')) el('points').value = points.join('\n');
      if (document.activeElement !== el('notes')) el('notes').value = slides[index].stop.notes;
      el('layout-tip').textContent = bad ? 'Text layout shown. Add ' + (slide.layout === 'comparison' ? 'two' : 'two to four') +
        ' short points for this layout.' : slide.layout === 'metric' ? 'Highlights the first value in your data.' : '';
      error('');
      return {slides, theme, motion, presentationStyle, palette:designPalette(theme), arrangement:defaults.arrangement};
    } catch (reason) {
      preview.replaceChildren();
      // The cause may be an overlong key point. Keep editing possible.
      el('prev').disabled = el('forward').disabled = true;
      if (strict) throw reason;
      error(reason.message);
    }
  }
  function change(field,value) {
    (plan.specs[index] ??= {})[field] = value;
    render();
  }
  el('theme').onchange = el('motion').onchange = () => render();
  el('prev').onclick = () => { if (index) index--; render(); };
  el('forward').onclick = () => { index++; render(); };
  el('layout').onchange = event => change('layout',event.target.value);
  el('move').onchange = event => change('cameraOverride',event.target.value);
  el('animation').onchange = event => change('animation',event.target.value);
  el('play').onclick = () => {
    const slide = render()?.slides[index];
    if (slide) playBuilds(preview,slide.frame,slide.stop);
  };
  el('delivery').onchange = () => {
    const defaults = styleDesign(el('delivery').value,plan);
    if (el('motion').value !== 'None') el('motion').value = defaults.motion;
    render();
  };
  el('image-prompt').oninput = event => {
    plan.specs[index].imagePrompt = event.target.value;
    el('image-generate').disabled = !canIllustrate() || !event.target.value.trim() ||
      !['hero','section','closing','editorial'].includes(el('layout').value);
  };
  el('image-topic').onclick = () => {
    const current = render()?.slides[index];
    if (current) change('imagePrompt',current.frame.title);
    el('image-prompt').focus();
  };
  el('image-alt').oninput = event => { plan.specs[index].image.text = event.target.value; };
  el('image-remove').onclick = () => change('image',undefined);
  el('image-generate').onclick = async () => {
    const spec = plan.specs[index];
    if (!spec?.imagePrompt?.trim() || !canIllustrate() || !render()) return;
    const image = await illustrate(spec.imagePrompt);
    if (image && plan.specs[index] === spec) {
      change('image',image);
      el('image-alt').focus();
    }
  };
  el('art').onchange = event => change('visual',event.target.value);
  el('points').oninput = event => change('points',event.target.value.split('\n').map(s=>s.trim()).filter(Boolean));
  el('notes').oninput = event => { (plan.specs[index] ??= {}).notes = event.target.value; };
  el('result').oninput = () => {
    if (el('slide-review').hidden) return;
    clearTimeout(timer);
    timer = setTimeout(() => render(),220);
  };
  el('result').onblur = () => {
    if (!el('slide-review').hidden && plan?.outline !== el('result').value) render();
  };
  // Follow the outline cursor on explicit navigation, without jumping as
  // someone types or pastes a new outline. A chapter points to its first slide.
  function followLine() {
    const field = el('result');
    if (el('slide-review').hidden || field.selectionStart !== field.selectionEnd) return;
    const line = field.value.slice(0,field.selectionStart).split('\n').length - 1;
    const lines = field.value.split('\n').slice(0,line+1);
    const titles = lines.filter(value => /^\S/.test(value) && !/^#\s/.test(value)).length;
    const target = Math.max(0, titles - (/^#\s/.test(lines[line]) ? 0 : 1));
    if (index !== target) { index = target; render(); }
  }
  el('result').onclick = followLine;
  el('result').onkeyup = e => {
    if (['ArrowDown','ArrowUp','Home','End'].includes(e.key)) followLine();
  };
  return {
    start(reply,request) {
      index = 0;
      plan = storyboard(reply, request);
      el('illustrate').open = false;
      el('delivery').value = request.presentationStyle || 'auto';
      el('layout').innerHTML = options(layouts.filter(name => !chartLayouts.includes(name) || plan.table));
      el('theme').value = plan.theme;
      el('motion').value = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'None' : styleDesign(request.presentationStyle,plan).motion;
      el('result').value = plan.outline;
      render(true);
    },
    finish: () => render(true),
  };
}
