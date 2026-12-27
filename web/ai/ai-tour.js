import { language, t } from '../i18n/index.js';
import { viewForStop } from '../core/story.js';
import { stageCamera } from '../present/playback.js';
import { chapterCameraDuration, chapterCameraStops } from '../story/camera-stops.js';
import { draftRows, prepareChapters } from '../story/chapters.js';
import { closeupCandidate } from './ai-closeups.js';

// These are optional local stops, never provider-generated object IDs.
// Keep choices on the draft specs so they travel with a reordered slide.
const diagrams = {
  map:[[25,5],[11,17],[11,29],[39,17],[39,29]],
  radial:[[25,17],[10,6],[42,6],[40,28],[8,28]],
  row:[[7,17],[19,17],[31,17],[43,17]],
  timeline:[[7,17],[19,8],[31,26],[43,8]]
};
function canvasChoice([mode,points]) {
  const branch = mode === 'map' || mode === 'radial';
  const lines = points.slice(1).map(([x,y],i) => {
    const [a,b] = points[branch ? mode === 'map' && i%2 ? i : 0 : i];
    return '<path d="M' + a + ' ' + b + 'L' + x + ' ' + y + '" stroke="currentColor"/>';
  });
  const marks = points.map(([x,y],i)=>'<rect x="' + (x-5) + '" y="' + (y-3.5) +
    '" width="10" height="7" rx="1.5" fill="currentColor" opacity="' + (i ? '.65' : '1') + '"/>');
  return '<label><input type="radio" name="ai-arrangement" value="' + mode +
    '"><span><svg viewBox="0 0 50 34" aria-hidden="true">' + [...lines,...marks].join('') +
    '</svg>' + mode[0].toUpperCase()+mode.slice(1) + '</span></label>';
}

export const cameraTour = `
  <details id="ai-tour-panel">
    <summary>Story path <span id="ai-tour-summary"></span></summary>
    <fieldset id="ai-arrangements"><legend>Canvas layout</legend>
      ${Object.entries(diagrams).map(canvasChoice).join('')}
    </fieldset>
    <div class="ai-tour-controls">
      <label><input id="ai-closeups" type="checkbox"> Add close-ups</label>
      <label><input id="ai-wide-chapters" type="checkbox"> Pull back after each chapter</label>
    </div>
    <div id="ai-tour-info">
      <output id="ai-tour-time" for="ai-closeups ai-wide-chapters ai-motion ai-pace" aria-atomic="true" hidden></output>
      <p id="ai-tour-hints"></p>
    </div>
    <div id="ai-tour-choices"></div>
  </details>`;

// Reserve a visit for each third of the chapters with usable details.
// Prefer fresh subjects, then content priority. Break ties toward the
// opening, midpoint and end without relying on generated item IDs.
function spreadPicks(picks) {
  if (picks.length <= 3) return picks;
  const seen = new Set();
  return [0,1,2].map(part => {
    const start = Math.floor(part*picks.length/3);
    const end = Math.floor((part+1)*picks.length/3);
    const target = part*(picks.length-1)/2;
    const [best] = picks.slice(start,end).sort((a,b) =>
      Number(seen.has(a.subject)) - Number(seen.has(b.subject)) ||
      b.score - a.score || Math.abs(a.chapter-target) - Math.abs(b.chapter-target));
    seen.add(best.subject);
    return best;
  });
}

export function tourTargets(slides, rows) {
  const candidates = slides.map(({frame},i) => closeupCandidate({...rows[i],frame}));
  // Choose one substantial focus per chapter. A chart or photo is usually
  // worth more time than a decorative illustration. Never force a close-up.
  const picks = [];
  let best;
  for (let i=0; i<rows.length; i++) {
    if (rows[i].chapter) {
      if (best) picks.push(best);
      best = undefined;
    }
    if (!candidates[i]) continue;
    const {items} = slides[i].frame;
    const plot = items.find(item=>item.chartData);
    const photo = items.find(item=>item.id === candidates[i].itemId && item.type === 'image');
    const score = plot ? 4 : photo ? 3 : rows[i].layout === 'metric' ? 2 : rows[i].points?.length ? 1 : 0;
    if (!best || score > best.score) {
      const subject = photo?.src || JSON.stringify([rows[i].layout,candidates[i].title,plot?.chartData]);
      best = {index:i,chapter:picks.length,score,subject};
    }
  }
  if (best) picks.push(best);
  return {candidates, suggested:new Set(spreadPicks(picks).map(pick=>pick.index))};
}

// The review shows one frame at the origin. Use the same margins and zoom
// limit as the 1280 × 720 draft player, even in a narrow preview.
export function closeupCamera(frame,detail) {
  if (!detail) return;
  const target = detail.rect ? {type:'region',rect:detail.rect} :
    {type:'object',frameId:frame.id,itemId:detail.itemId};
  const view = viewForStop({frames:[{...frame,x:0,y:0}]},{target});
  if (view) return stageCamera(view,1280,720);
}

// Use the planner's validated targets. Placement shifts regions but does
// not change their eligibility, so the review needs no canvas layout.
export function tourTiming(slides,design) {
  const groups = [];
  for (const row of prepareChapters(draftRows(slides),design.presentationStyle)) {
    if (row.chapter != null) groups.push({title:row.chapter,rows:[]});
    groups.at(-1).rows.push(row);
  }
  const after = chapterCameraStops(groups,slides.map(slide=>slide.frame),design);
  const stops = after ? [...after.values()].flat() : [];
  const pullbacks = stops.filter(stop=>stop.target.type === 'wide').length;
  const duration = stops.reduce((total,stop)=>total + stop.transition.duration,0);
  return {closeups:stops.length-pullbacks,pullbacks,duration};
}

function timingText({closeups,pullbacks,duration},options,chapters) {
  const seconds = ms => (ms/1000).toLocaleString(language,{minimumFractionDigits:1,maximumFractionDigits:1});
  const total = closeups + pullbacks;
  const lines = [t(total === 1 ? '{0} extra stop' : '{0} extra stops',total) + ' · ' +
    t('{0} s of camera travel',seconds(duration))];
  for (const [count,wide] of [[closeups,false],[pullbacks,true]]) {
    if (!count) continue;
    const name = wide ? t(count === 1 ? '{0} pullback' : '{0} pullbacks',count) :
      t(count === 1 ? '{0} close-up' : '{0} close-ups',count);
    const ms = chapterCameraDuration(options.motion,options.pace,wide);
    lines.push(name + ' · ' + t(count === 1 ? '{0} s ({1} ms)' : '{0} s each ({1} ms)',seconds(ms),ms));
  }
  if (chapters && !pullbacks) lines.push(t('A pullback needs at least two slides in one chapter.'));
  if (total) lines.push(t('Speaking time and pauses are excluded.'));
  return lines.join('\n');
}

export function setupTour(el,render,previewDetail) {
  const panel = el('tour-panel'), close = el('closeups'), wide = el('wide-chapters');
  const list = el('tour-choices'), info = el('tour-hints'), summary = el('tour-summary'), time = el('tour-time');
  close.onchange = wide.onchange = () => render();
  const canvas = el('arrangements');
  let arrangement;
  canvas.onchange = event => { arrangement = event.target.value; render(); };
  function placement(style,fallback) {
    const zoom = style === 'zoom', linear = style === 'slides';
    canvas.hidden = linear;
    const mode = linear ? 'row' : zoom && !['map','radial'].includes(arrangement) ? 'map' : arrangement || fallback;
    for (const radio of canvas.querySelectorAll('input')) {
      radio.parentElement.hidden = radio.disabled = linear || zoom && !['map','radial'].includes(radio.value);
      radio.checked = radio.value === mode;
    }
    return mode;
  }
  function start(plan) {
    arrangement = plan.arrangement;
    panel.open = close.checked = wide.checked = false;
  }
  function invalidate() {
    time.hidden = true;
    time.textContent = info.textContent = summary.textContent = '';
    list.replaceChildren();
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
        const row = document.createElement('div');
        label.append(box, (i+1) + '. ' + candidate.title);
        row.append(label);
        if (box.checked) {
          details.set(slides[i].frame.id,candidate);
          regions ||= !!candidate.rect;
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'ai-link';
          button.textContent = t('Preview');
          button.setAttribute('aria-label',t('Preview close-up on slide {0} · {1}',i+1,candidate.title));
          button.setAttribute('aria-controls','ai-preview');
          button.onclick = () => previewDetail(i);
          row.append(button);
        }
        list.append(row);
      });
      const hints = [t('Choose details to visit after their slides.')];
      if (regions) hints.push(t('Grouped artwork uses fixed camera regions. Recheck them if you move a slide.'));
      info.textContent = list.childElementCount ? hints.join(' ') : t('No details are large enough for a close-up in this layout.');
    } else info.textContent = chapters ? '' : t('Close-ups visit individual details. Pullbacks show chapters with two or more slides.');
    const tour = {details,chapters,pace:options.pace};
    time.hidden = disabled || !(close.checked || chapters);
    const timing = time.hidden ? null : tourTiming(slides,{...options,tour});
    const text = timing ? timingText(timing,options,chapters) : '';
    if (time.textContent !== text) time.textContent = text;
    const labels = [];
    if (timing?.closeups) labels.push(t(timing.closeups === 1 ? '{0} close-up' : '{0} close-ups', timing.closeups));
    if (timing?.pullbacks) labels.push(t('Chapter pullbacks'));
    summary.textContent = labels.join(' · ');
    list.querySelectorAll('input')[index]?.focus({preventScroll:true});
    if (details.size || chapters) return tour;
  }
  return {start, update, placement, invalidate};
}
