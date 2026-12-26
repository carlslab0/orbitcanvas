import { t } from '../i18n/index.js';
import { closeupCandidate } from './ai-closeups.js';

// These are optional local stops, never provider-generated object IDs.
// Keep choices on the draft specs so they travel with a reordered slide.
export const cameraTour = `
  <details id="ai-tour-panel">
    <summary>Story path <span id="ai-tour-summary"></span></summary>
    <div class="ai-tour-controls">
      <label><input id="ai-closeups" type="checkbox"> Add close-ups</label>
      <label><input id="ai-wide-chapters" type="checkbox"> Pull back after each chapter</label>
    </div>
    <p id="ai-tour-info"></p>
    <div id="ai-tour-choices"></div>
  </details>`;

export function tourTargets(slides, rows) {
  const candidates = slides.map(({frame},i) => closeupCandidate({...rows[i],frame}));
  // Choose one substantial focus per chapter. A chart or photo is usually
  // worth more time than a decorative illustration. Never force a close-up.
  const picks = [];
  let best = -1, priority = -1;
  for (let i=0; i<rows.length; i++) {
    if (rows[i].chapter) {
      if (best >= 0) picks.push(best);
      best = priority = -1;
    }
    if (!candidates[i]) continue;
    const plot = slides[i].frame.items.some(item=>item.chartData);
    const score = plot ? 4 : rows[i].image ? 3 : rows[i].layout === 'metric' ? 2 : rows[i].points?.length ? 1 : 0;
    if (score > priority) { best = i; priority = score; }
  }
  if (best >= 0) picks.push(best);
  return {candidates, suggested:new Set(picks.slice(0,3))};
}

export function setupTour(el,render) {
  const panel = el('tour-panel'), close = el('closeups'), wide = el('wide-chapters');
  const list = el('tour-choices'), info = el('tour-info'), summary = el('tour-summary');
  close.onchange = wide.onchange = () => render();
  function start() {
    panel.open = close.checked = wide.checked = false;
  }
  function update(slides,rows,plan,options) {
    const disabled = options.presentationStyle === 'slides' || options.motion === 'None';
    const index = [...list.querySelectorAll('input')].indexOf(document.activeElement);
    list.replaceChildren();
    close.disabled = wide.disabled = disabled;
    const details = new Map(), chapters = !disabled && wide.checked;
    if (disabled) {
      info.textContent = t('Use Auto or Zoom map with motion enabled to add camera stops.');
    } else if (close.checked) {
      const {candidates,suggested} = tourTargets(slides,rows);
      let regions = false;
      candidates.forEach((candidate,i) => {
        if (!candidate) return;
        const spec = plan.specs[i], label = document.createElement('label'), box = document.createElement('input');
        box.type = 'checkbox';
        box.checked = spec.closeup ?? suggested.has(i);
        box.onchange = () => { spec.closeup = box.checked; render(); };
        if (box.checked) {
          details.set(slides[i].frame.id,candidate);
          regions ||= !!candidate.rect;
        }
        label.append(box, (i+1) + '. ' + candidate.title);
        list.append(label);
      });
      info.textContent = !list.childElementCount ? t('No details are large enough for a close-up in this layout.') :
        t('Choose details to visit after their slides.') + (regions ? ' ' + t('Grouped artwork uses fixed camera regions. Recheck them if you move a slide.') : '');
    } else info.textContent = t('Close-ups visit individual details. Pullbacks show chapters with two or more slides.');
    const labels = [];
    if (details.size) labels.push(t(details.size === 1 ? '{0} close-up' : '{0} close-ups', details.size));
    if (chapters) labels.push(t('Chapter pullbacks'));
    summary.textContent = labels.join(' · ');
    list.querySelectorAll('input')[index]?.focus({preventScroll:true});
    if (details.size || chapters) return {details,chapters,pace:options.pace};
  }
  return {start, update};
}
