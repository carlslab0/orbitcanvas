import { t } from '../i18n/index.js';

// Advisory checks on the author's outline, before automatic chapter breaks.
// Never send a slide or its notes to a provider to perform these checks.
export function draftHints(rows) {
  const hints = [], titles = new Map();
  rows.forEach(({title, chapter, detail}, index) => {
    if (chapter) titles.clear();
    const key = title.normalize('NFKC').trim().replace(/\s+/gu,' ').toLowerCase();
    if (titles.has(key)) hints.push({index, kind:'repeat', first:titles.get(key)});
    else {
      titles.set(key,index);
      // A stand-alone section divider may deliberately be a single word.
      if (rows.length >= 3 && detail.trim()) {
        const label = key.replace(/[.!?:…]+$/u,'').trim();
        if (!index && /^(?:introduction|welcome|overview|einleitung|willkommen|überblick)$/.test(label))
          hints.push({index,kind:'opening'});
        if (index === rows.length-1 && /^(?:conclusion|summary|thank you|thanks|fazit|zusammenfassung|vielen dank|danke)$/.test(label))
          hints.push({index,kind:'ending'});
      }
    }
    if (Array.from(title).length > 70) hints.push({index,kind:'title'});
    if (Array.from(detail).length > 300) hints.push({index,kind:'detail'});
  });
  return hints;
}

function hintText({index,kind,first}) {
  if (kind === 'opening') return t('Slide {0} opens with a generic title. Try the question your talk will answer.',index+1);
  if (kind === 'ending') return t('Slide {0} ends with a generic title. Name the people involved, the result or the next step.',index+1);
  if (kind === 'repeat') return t('Slide {0} repeats the title of slide {1}. Make it distinct.',index+1,first+1);
  if (kind === 'title') return t('Slide {0} has a long title. Aim for 70 characters or fewer.',index+1);
  return t('Slide {0} has over 300 characters of detail. Consider splitting it.',index+1);
}

const segmenter = typeof Intl.Segmenter === 'function' && new Intl.Segmenter(undefined,{granularity:'word'});

// Estimate speaking time, independent of automatic playback or rehearsal data.
export function speechSeconds({title,detail,points = [],notes}) {
  const script = notes?.trim() || [title,detail,...points].join(' ');
  let words = 0;
  if (segmenter) {
    for (const part of segmenter.segment(script)) if (part.isWordLike) words++;
  } else words = script.trim().split(/\s+/u).filter(Boolean).length;
  return Math.max(5,words / 2);
}

function clock(seconds) {
  return Math.floor(seconds/60) + ':' + String(seconds % 60).padStart(2,'0');
}

export const draftChecks = `
  <details id="ai-draft-checks">
    <summary>Draft check <span id="ai-hint-count" role="status"></span><span id="ai-speech-time"></span></summary>
    <div class="ai-time-plan">
      <label>Time budget (min)<input type="number" inputmode="numeric" min="1" max="1440" step="1" value="5" id="ai-budget" aria-describedby="ai-time-help"></label>
      <output for="ai-budget" id="ai-balance"></output>
    </div>
    <p id="ai-time-help">Estimate at 120 words per minute, at least 5 seconds per slide. Uses notes when provided, otherwise slide text. Rehearse to account for pauses.</p>
    <div id="ai-hint-list"></div>
    <p id="ai-hint-help">Checks repeated titles within a chapter, generic openings and endings with supporting text, and text length. Suggestions are optional.</p>
  </details>`;

export function setupDraftChecks(el,edit) {
  const list = el('hint-list'), count = el('hint-count');
  const budget = el('budget'), time = el('speech-time'), balance = el('balance');
  let durations = [], sources = [];
  function report() {
    const total = Math.ceil(durations.reduce((sum,n) => sum+n,0));
    const estimate = t('About {0} min',clock(total));
    const valid = budget.value !== '' && budget.validity.valid;
    const remaining = budget.valueAsNumber * 60 - total;
    budget.setAttribute('aria-invalid',String(!valid));
    const warning = !valid || remaining < 0;
    balance.classList.toggle('over',warning);
    time.classList.toggle('over',warning);
    balance.textContent = !valid ? t('Enter 1 to 1440 whole minutes.') :
      remaining < 0 ? t('{0} min over budget',clock(-remaining)) :
      remaining === 0 ? t('On budget') : t('{0} min to spare',clock(remaining));
    time.textContent = t('Speaking time') + ' · ' + estimate + (warning ? ' · ' + balance.textContent : '');
    el('notes-time').textContent = t('Draft check') + ' · ' + estimate + ' · ' + balance.textContent;
  }
  el('notes-time').onclick = () => {
    el('draft-checks').open = true;
    budget.focus();
    budget.scrollIntoView({block:'center'});
  };
  budget.oninput = report;
  return {
    updateNotes(index,notes) {
      durations[index] = speechSeconds({...sources[index],notes});
      report();
    },
    update(rows) {
      sources = rows.map(({title,detail,points}) => ({title,detail,points}));
      durations = rows.map(speechSeconds);
      report();
      const hints = draftHints(rows);
      el('draft-checks').hidden = false;
      const label = hints.length ? t(hints.length === 1 ? '{0} suggestion' : '{0} suggestions',hints.length) : t('No text suggestions');
      if (count.textContent !== label) count.textContent = label;
      list.replaceChildren(...hints.map(hint => {
        const item = document.createElement('button');
        item.type = 'button';
        item.className = 'ai-link';
        item.onclick = () => edit(hint);
        item.textContent = hintText(hint);
        return item;
      }));
    },
    invalidate() { el('draft-checks').hidden = true; }
  };
}
