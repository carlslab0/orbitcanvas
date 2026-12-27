import { savedLooks, setupShelf } from './ai-look-shelf.js';
import { t } from '../i18n/index.js';
import { canCompareArtwork, comparisonPanel, previewAlternatives } from './ai-alternatives.js';
import { creativeChoices, advanceVariation } from './ai-creative-settings.js';
import { arrange, creativeSelect } from './ai-creative-ui.js';

export const lookControls = `
  <div id="ai-look-tools">
    <div class="ai-provider-row">
      ${creativeSelect('direction','Visual style','look',false)}
      ${creativeSelect('pace','Motion pace','pace')}
    </div>
    <div class="ai-look-actions">
      <button type="button" class="secondary-button" id="ai-compare-looks" aria-expanded="false" aria-controls="ai-alternatives">Compare looks</button>
      <button type="button" class="secondary-button" id="ai-remix-deck">Remix deck</button>
      <button type="button" class="ai-link" id="ai-save-look">Save look</button>
      <button type="button" class="ai-link" id="ai-undo-look" disabled>Undo look</button>
    </div>
    ${comparisonPanel}
    ${savedLooks(true)}
    <p id="ai-look-status" role="status"></p>
  </div>`;

// A look is a local arrangement of the same draft. History records only
// design choices, so undoing a remix never overwrites newer notes or images.
export function setupLooks(dialog,el,renderFrame,{render,goTo}) {
  const panel = el('alternatives'), list = el('alternative-list'), film = el('filmstrip');
  const controls = ['save-look','compare-looks','all-slides','remix-deck','look'].map(el);
  const undo = el('undo-look'), modes = el('compare-mode');
  const history = [];
  const compare = el('compare-looks'), actions = compare.parentElement;
  arrange(dialog,'(max-width:740px)',narrow => {
    if (narrow) {
      el('draft-settings').prepend(compare,panel);
    } else {
      actions.prepend(compare);
      actions.after(panel);
    }
  });
  let current, undoPlan;
  const observer = new ResizeObserver(changes => {
    for (const {target,contentRect} of changes) {
      const frame = target.firstElementChild;
      if (frame && contentRect.width) frame.style.transform = 'scale(' + contentRect.width/frame.offsetWidth + ')';
    }
  });
  const clear = host => {
    for (const node of host.querySelectorAll('.ai-miniature')) observer.unobserve(node);
    host.replaceChildren();
  };
  dialog.addEventListener('close',()=>observer.disconnect());
  function thumbnail(host,frame,name,selected,choose,title) {
    const button = document.createElement('button');
    const picture = document.createElement('span');
    const label = document.createElement('span');
    button.type = 'button';
    button.setAttribute('aria-pressed',String(selected));
    if (title) button.setAttribute('aria-label',title);
    picture.className = 'ai-miniature';
    picture.inert = true;
    picture.setAttribute('aria-hidden','true');
    picture.innerHTML = renderFrame(frame);
    label.textContent = name;
    button.append(picture,label);
    host.append(button);
    observer.observe(picture);
    button.onclick = choose;
  }
  function toggle(button,panel,show) {
    panel.hidden = !show;
    button.setAttribute('aria-expanded',String(show));
  }
  function start(plan) {
    clear(film);
    clear(list);
    toggle(el('compare-looks'),panel,false);
    toggle(el('all-slides'),film,false);
    modes.querySelector('[value=direction]').checked = true;
    history.length = 0;
    undoPlan = plan;
    current = null;
    undo.disabled = true;
    el('look').value = plan.direction;
    el('pace').value = plan.pace || 'auto';
    el('look-status').textContent = '';
  }
  function remember() {
    const {plan} = current;
    // Keep associations on the spec, not the index, when the author
    // reorders or rewrites slides. Do not retain deleted image data.
    const slides = new WeakMap(plan.specs.map(spec => [spec,spec.variation]));
    history.push({direction:plan.direction,variation:plan.variation,slides});
    if (history.length > 20) history.shift();
  }
  const lookFields = {theme:'theme',pace:'pace',presentationStyle:'delivery',motion:'motion'};
  function values() {
    return Object.fromEntries(Object.entries(lookFields).map(([field,id])=>[field,el(id).value]));
  }
  function applyFields(look) {
    for (const [field,id] of Object.entries(lookFields)) if (look[field] !== undefined) el(id).value = look[field];
  }
  const shelf = setupShelf(dialog,el,true,look=>{
    if (!current) return;
    remember();
    history.at(-1).settings = values();
    applyFields(look);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) el('motion').value = 'None';
    const {plan} = current;
    plan.direction = el('look').value = look.direction;
    plan.variation = look.variation;
    el('look-status').textContent = t('{0} applied to the deck.',t(creativeChoices.direction[look.direction]));
    render();
  });
  el('save-look').onclick = () => {
    if (!current) return;
    const {direction,variation} = current.plan;
    el('look-status').textContent = shelf.save({direction,variation,...values()});
  };
  function change(direction) {
    if (!current || current.plan.direction === direction) return;
    remember();
    current.plan.direction = direction;
    el('look').value = direction;
    el('look-status').textContent = t('{0} applied to the deck.',t(creativeChoices.direction[direction]));
    render();
  }
  function choose(mode,value) {
    if (!current) return;
    if (mode === 'direction') return change(value);
    remember();
    if (mode === 'visual') {
      const spec = current.plan.specs[current.index];
      history.at(-1).art = new WeakMap([[spec,{before:spec.visual,after:value}]]);
      spec.visual = value;
      el('look-status').textContent = t('Artwork changed on slide {0}.',current.index+1);
    } else if (mode === 'theme') {
      history.at(-1).settings = {theme:el('theme').value};
      el('theme').value = value;
      el('look-status').textContent = t('{0} applied to the deck.',t(value));
    } else {
      current.plan.specs[current.index].variation = value;
      el('look-status').textContent = t('New arrangement for slide {0}.',current.index+1);
    }
    render();
  }
  modes.onchange = () => render();
  // Keep the editor's undo and text-field undo outside the preview list.
  list.onkeydown = event => {
    if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey ||
        event.key.toLowerCase() !== 'z' || undo.disabled) return;
    event.preventDefault();
    event.stopPropagation();
    undo.click();
  };
  function update({plan,index,rows,options,slides}) {
    if (current && index !== current.index) el('look-status').textContent = '';
    current = {plan,index,rows,options,slides};
    undoPlan = plan;
    el('saved-looks').inert = false;
    controls.forEach(button => { button.disabled = false; });
    if (!history.length && document.activeElement === undo) el('remix-deck').focus({preventScroll:true});
    undo.disabled = !history.length;
    el('pace').disabled = options.motion === 'None';
    const focused = document.activeElement;
    const active = [list,film].find(host=>host.contains(focused));
    const position = active && Array.from(active.children).indexOf(focused);
    clear(list);
    clear(film);
    if (!panel.hidden) {
      const art = modes.querySelector('[value=visual]');
      art.disabled = art.parentElement.hidden = !canCompareArtwork(rows[index]);
      if (art.disabled && art.checked) modes.querySelector('[value=slide]').checked = true;
      const mode = modes.querySelector(':checked').value;
      el('compare-hint').textContent = mode === 'visual' ? t('Choose editable artwork for slide {0} only.',index+1)
        : mode === 'slide' ? t('Choose an arrangement for slide {0} only.',index+1)
        : t('Pick a look for the whole deck. Text, notes and pictures stay the same.');
      for (const {frame,name,value,chosen} of previewAlternatives(mode,current)) {
        thumbnail(list,frame,name,chosen,()=>{ if (!chosen) choose(mode,value); });
      }
    }
    if (!film.hidden) slides.forEach(({frame},i) => {
      thumbnail(film,frame,String(i+1),i===index,()=>goTo(i),t('Slide {0} · {1}',i+1,rows[i].title));
    });
    if (active) active.children[position]?.focus({preventScroll:true});
  }
  function invalidate(plan) {
    // A different slide may overflow after a deck-wide change. Retain the
    // aligned specs for Undo while disabling previews of the invalid deck.
    undoPlan = plan;
    current = null;
    clear(film);
    clear(list);
    el('saved-looks').inert = true;
    controls.forEach(button => { button.disabled = true; });
    undo.disabled = !undoPlan || !history.length;
  }
  el('compare-looks').onclick = () => {
    toggle(compare,panel,panel.hidden);
    render();
    if (!panel.hidden) panel.scrollIntoView({block:'nearest'});
  };
  el('all-slides').onclick = () => {
    toggle(el('all-slides'),film,film.hidden);
    render();
  };
  el('look').onchange = e => change(e.target.value);
  el('pace').onchange = () => render();
  el('remix-deck').onclick = () => {
    if (!current) return;
    remember();
    const {plan} = current;
    plan.variation = advanceVariation(plan.variation);
    for (const spec of plan.specs) {
      if (spec.variation != null) spec.variation = advanceVariation(spec.variation);
    }
    el('look-status').textContent = t('New arrangement for the deck.');
    render();
  };
  undo.onclick = () => {
    if (!undoPlan || !history.length) return;
    const plan = undoPlan;
    const before = history.pop();
    plan.direction = el('look').value = before.direction;
    plan.variation = before.variation;
    if (before.settings) applyFields(before.settings);
    let status = t('Previous look restored.');
    for (const spec of [...plan.specs,...(plan.removed || []).map(entry=>entry.spec)]) {
      if (before.slides.has(spec)) spec.variation = before.slides.get(spec);
      const artwork = before.art?.get(spec);
      if (artwork && spec.visual === artwork.after) {
        spec.visual = artwork.before;
        const index = plan.specs.indexOf(spec);
        const name = spec.visual || 'auto';
        if (index >= 0) status = t('{0} restored on slide {1}.',t(name[0].toUpperCase()+name.slice(1)),index+1);
      }
    }
    el('look-status').textContent = status;
    render();
  };
  return {start, update, invalidate};
}
