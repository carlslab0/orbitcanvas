import { t, language } from '../i18n/index.js';
import { sampleOutline } from './ai-examples.js';
import { colorGallery, creativeSelect, setupColors } from './ai-creative-ui.js';

export const outlinePanel = `
  <section id="ai-outline" hidden>
    <h3>Design an outline</h3>
    <div id="ai-samples" class="ai-line">
      <select id="ai-sample" aria-label="Sample outline">
        <option value="tram">The last tram</option>
        <option value="water">Water cycle</option>
        <option value="library">Library hours</option>
      </select>
      <button type="button" class="ai-link" id="ai-load-sample">Load sample</button>
    </div>
    <p id="ai-outline-help">Use one title per line, up to 12 slides. Indent details and start chapters with # and a space.</p>
    <label for="ai-source">Slide outline</label>
    <textarea id="ai-source" rows="10" dir="auto" spellcheck="false" autocomplete="off" aria-describedby="ai-outline-help" maxlength="12000"></textarea>
    <div class="ai-line"><span id="ai-source-count" role="status"></span></div>
    <details id="ai-references" hidden>
      <summary>Read examples alongside your outline</summary>
      <p>Your outline stays unchanged.</p>
      <div id="ai-reference-list"></div>
      <button type="button" class="ai-link" id="ai-resume-outline">Resume editing</button>
    </details>
    <div class="ai-creative-grid">
      ${creativeSelect('direction','Visual style','offline-direction')}
      ${creativeSelect('theme','Color theme','offline-theme')}
    </div>
    ${colorGallery('offline')}
    <p>Designed on this device. No AI requests, credits or prompt history.</p>
    <p id="ai-cache-advice">To reopen without internet, wait for “Ready offline” in File before disconnecting.</p>
  </section>`;

// A separate editor keeps local content out of the brief even after Back.
// This path only prepares a design request. It cannot grant image consent.
export function setupOutline(el,show,refresh,creative,dialog) {
  const source = el('source');
  const syncColors = setupColors(el,'offline');
  let syncLook = false, previous;
  dialog.addEventListener('look-selected',()=>{ syncLook = true; });
  source.placeholder = sampleOutline(language);
  const reference = el('references');
  el('resume-outline').onclick = () => {
    reference.open = false;
    source.focus();
    source.scrollIntoView({block:'center'});
  };
  reference.ontoggle = () => {
    const list = el('reference-list');
    if (!reference.open || list.childElementCount) return;
    for (const option of el('sample').options) {
      const row = document.createElement('details');
      const heading = document.createElement('summary');
      heading.textContent = option.textContent;
      const text = document.createElement('p');
      text.textContent = sampleOutline(language,option.value);
      row.append(heading,text);
      list.append(row);
    }
  };
  function update() {
    let n = 0, underSlide = false;
    for (const line of source.value.split('\n')) {
      if (!line.trim()) continue;
      if (/^#\s/.test(line)) underSlide = false;
      else if (!underSlide || /^\S/.test(line)) { n++; underSlide = true; }
    }
    el('samples').hidden = !!source.value.trim();
    reference.hidden = !el('samples').hidden;
    if (reference.hidden) reference.open = false;
    el('source-count').textContent = t(n === 1 ? '{0} slide' : '{0} slides',n);
    refresh();
  }
  source.oninput = update;
  el('sample').onchange = () => { source.placeholder = sampleOutline(language,el('sample').value); };
  el('load-sample').onclick = () => {
    if (source.value.trim()) return;
    source.value = sampleOutline(language,el('sample').value);
    update();
    source.focus();
    source.setSelectionRange(0,0);
    source.scrollTop = 0;
  };
  function open(edited,prior) {
    previous = prior;
    if (edited !== undefined) {
      source.value = edited;
      el('offline-direction').value = el('look').value;
      el('offline-theme').value = el('theme').value;
    } else if (!source.value.trim() || syncLook) {
      el('offline-direction').value = el('looks').querySelector(':checked').value;
      el('offline-theme').value = el('create-theme').value;
    }
    syncColors();
    syncLook = false;
    const status = document.getElementById('offline-state');
    el('cache-advice').hidden = !status || status.hidden || !!document.getElementById('portable-styles');
    show('outline');
    update();
    source.focus({preventScroll:true});
  }
  el('from-outline').onclick = () => open();
  return {
    open,
    request:() => ({
      task:'draft', localOutline:true, planImages:false, presentationStyle:el('formats').value,
      ...(previous || creative.take()), resumeOutline:!!previous,
      direction:el('offline-direction').value, theme:el('offline-theme').value
    })
  };
}
