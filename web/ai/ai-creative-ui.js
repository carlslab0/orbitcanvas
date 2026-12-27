import { palettes } from './ai-palettes.js';
import { savedLooks, setupShelf } from './ai-look-shelf.js';
import { pictureExclusion } from './ai-brief.js';
import { creativeDirection, storyBeats, visualThreads } from './ai-direction.js';
import { t } from '../i18n/index.js';
import { creativeChoices, creativeKeys, defaults, nextVariation, savedSettings } from './ai-creative-settings.js';

const icons = {
  auto:'<rect width="100" height="58" fill="#ece8ff"/><path fill="#6449e8" d="M47 9Q48 28 67 30Q48 32 47 50Q45 32 27 30Q45 28 47 9Z"/><path fill="#9881ff" d="M68 6Q69 16 79 17Q69 18 68 28Q67 18 57 17Q67 16 68 6Z"/>',
  editorial:'<rect width="100" height="58" fill="#ffeacb"/><circle cx="75" cy="27" r="20" fill="#e35032"/><path stroke="#50202a" stroke-width="1.5" d="M7 8h85M7 50h85M7 35h31M7 39h24"/><path stroke="#50202a" stroke-width="5" d="M7 18h42M7 25h28"/>',
  gallery:'<rect width="100" height="58" fill="#133f41"/><circle cx="71" cy="19" r="11" fill="#ffd579"/><path fill="#64c8ab" d="M0 50L50 20 100 48V58H0Z"/><path fill="#389989" d="M0 58L75 31 100 40V58Z"/><path stroke="#fcfadd" stroke-width="3" d="M8 11h29M8 17h19"/>',
  blueprint:'<rect width="100" height="58" fill="#e1efff"/><path stroke="#174d99" stroke-width="3" d="M8 11h46"/><path stroke="#2175cf" stroke-width="1.5" fill="none" d="M8 20h23v28H8zM38 20h23v28H38zM68 20h23v28H68zM31 34h7m23 0h7"/><g fill="#2175cf"><circle cx="19" cy="34" r="6"/><path d="M43 40l6-12 6 12zM74 28h11v12H74z"/></g>',
  kinetic:'<rect width="100" height="58" fill="#251555"/><path fill="#dfff59" d="M59 0h27L48 58H21ZM96 0h4v28L80 58H57Z"/><path stroke="#fff" stroke-width="6" d="M7 15h43M7 24h34M7 33h16"/>',
};

export function creativeSelect(key, label, id = 'create-' + key, allowAuto = true) {
  return '<label>' + label + '<select id="ai-' + id + '">' +
    Object.entries(creativeChoices[key]).filter(([value]) => allowAuto || value !== 'auto')
      .map(([value,name]) => '<option value="' + value + '">' + name + '</option>').join('') + '</select></label>';
}

// Use the very same colors as the editable slides. The select remains the
// source of truth for automatic colors, saved looks and keyboard navigation.
export function colorGallery(id) {
  return `<details class="ai-colors" id="ai-${id}-colors">
    <summary>Compare color themes</summary>
    <div><button type="button" aria-pressed="true" data-theme="auto">
      <svg viewBox="0 8 100 42" aria-hidden="true">${icons.auto}</svg>Auto</button>
    ${Object.entries(palettes).map(([name,p])=>`
      <button type="button" aria-pressed="false" data-theme="${name}">
        <svg viewBox="0 0 96 40" aria-hidden="true">
          <rect width="96" height="40" fill="${p.paper}"/>
          <path stroke="${p.ink}" stroke-width="4" d="M7 11h34M7 18h25"/>
          <path stroke="${p.accent}" stroke-width="2" d="M7 29h32"/>
          <path fill="${p.dark}" d="M49 0h47v40H49z"/>
          <circle fill="${p.pop}" cx="77" cy="15" r="10"/>
          <path fill="${p.light}" d="M49 32L67 14 93 40H49z"/>
          <path fill="${p.accent}" d="M62 40L84 21 96 33V40z"/>
        </svg>${name}
      </button>`).join('')}</div>
  </details>`;
}

export function setupColors(el,id) {
  const panel = el(id+'-colors'), field = el(id+'-theme');
  const buttons = panel.querySelectorAll('button');
  const sync = () => {
    for (const button of buttons) button.setAttribute('aria-pressed',button.dataset.theme === field.value);
  };
  panel.ontoggle = sync;
  field.addEventListener('change',sync);
  for (const button of buttons) button.onclick = () => {
    field.value = button.dataset.theme;
    field.dispatchEvent(new Event('change',{bubbles:true}));
  };
  return sync;
}

export const creativePanel = `
  <section id="ai-creative" aria-labelledby="ai-creative-title">
    <div class="ai-line"><h3 id="ai-creative-title">Creative direction</h3>
      <button type="button" class="ai-link" id="ai-mix">Surprise me</button></div>
    ${savedLooks(false)}
    <fieldset id="ai-looks"><legend>Visual style</legend>
      ${Object.entries(creativeChoices.direction).map(([key,name]) => `<label>
        <input type="radio" name="ai-direction" value="${key}" ${key === 'auto' ? 'checked' : ''}>
        <span><svg viewBox="0 0 100 58" aria-hidden="true">${icons[key]}</svg>${name}</span></label>`).join('')}
    </fieldset>
    <div class="ai-creative-grid">
      ${creativeSelect('narrative','Story approach')}
      ${creativeSelect('creativity','Creativity')}
    </div>
    <details id="ai-story-outline">
      <summary>Story outline</summary>
      <div class="ai-line"><strong id="ai-story-angle" aria-live="polite"></strong>
        <button type="button" class="ai-link" id="ai-change-angle">Try another angle</button>
      </div>
      <details id="ai-angles">
        <summary>Compare three story angles</summary>
        ${[0,1,2].map(()=>'<button type="button" aria-pressed="false"><strong></strong><span></span></button>').join('')}
      </details>
      <p id="ai-visual-thread"></p>
      <ol id="ai-beats"></ol>
      <p>Suggested sequence for the model. The wording can change.</p>
    </details>
    <details id="ai-creative-details">
      <summary>Audience, text, colors &amp; pace</summary>
      <div class="ai-creative-grid">
        ${creativeSelect('audience','Audience')}
        ${creativeSelect('density','Text density')}
        ${creativeSelect('theme','Color theme')}
        ${creativeSelect('pace','Motion pace')}
      </div>
      ${colorGallery('create')}
    </details>
    <div id="ai-creative-actions" class="ai-line" hidden>
      <span id="ai-creative-summary" role="status"></span>
      <button type="button" class="ai-link" id="ai-creative-reset">Reset choices</button>
    </div>
  </section>`;

// Keep the DOM and keyboard order aligned as the desktop columns stack.
export function arrange(dialog,query,place) {
  const size = matchMedia(query);
  const move = () => place(size.matches);
  move();
  size.addEventListener('change',move);
  dialog.addEventListener('close',()=>size.removeEventListener('change',move));
}

export function setupCreative(el,dialog) {
  arrange(dialog,'(max-width:850px)',narrow => {
    el(narrow ? 'text' : 'brief').after(el('creative'));
  });
  const syncColors = setupColors(el,'create');
  const looks = el('looks');
  function read() {
    return Object.fromEntries(creativeKeys.map(key => [key,
      key === 'direction' ? looks.querySelector(':checked').value : el('create-'+key).value]));
  }
  let variation = nextVariation(), angleIndex = variation%3, savedMotion, previousFormat;
  function advance() {
    angleIndex = (angleIndex+1)%3;
    variation = nextVariation();
  }
  const outline = el('story-outline');
  const angles = el('angles').querySelectorAll('button');
  angles.forEach((button,i)=>{
    button.onclick = () => { angleIndex = i; suggest(); };
  });
  function suggest() {
    if (!outline.open) return;
    const plan = creativeDirection({...read(),variation,angleIndex,text:el('text').value.trim(),
      table:!!el('table').value.trim(),style:el('tone').value});
    const count = Number(el('count').value);
    const {beats,angle} = storyBeats(plan,count);
    angles.forEach((button,i)=>{
      const option = storyBeats({...plan,angleIndex:i},count);
      button.setAttribute('aria-pressed',i === angleIndex);
      button.querySelector('strong').textContent = t('Focus on {0}',t(option.angle));
      button.querySelector('span').textContent = t(option.beats[0]) + ' → ' + t(option.beats.at(-1));
    });
    const thread = el('visual-thread');
    thread.hidden = ['text','art'].includes(pictureExclusion(el('text').value));
    thread.textContent = thread.hidden ? '' : t('Suggested visual') + ' · ' + t(visualThreads[plan.narrative]) +
      ' ' + t('Name a specific subject in your brief.');
    const label = t('Focus on {0}',t(angle));
    if (el('story-angle').textContent !== label) el('story-angle').textContent = label;
    el('beats').replaceChildren(...beats.map(beat=>{
      const li = document.createElement('li');
      li.textContent = t(beat);
      return li;
    }));
  }
  outline.ontoggle = suggest;
  el('change-angle').onclick = () => { angleIndex = (angleIndex+1)%3; suggest(); };
  for (const id of ['text','table','count','tone']) el(id).addEventListener('input',suggest);
  function update() {
    syncColors();
    suggest();
    const settings = read();
    const changes = Object.entries(savedSettings(settings));
    el('creative-actions').hidden = !changes.length && !savedMotion && !previousFormat;
    const summary = changes.map(([key,value]) => t(creativeChoices[key][value]));
    if (savedMotion) summary.push(t(savedMotion));
    el('creative-summary').textContent = summary.join(' · ');
  }
  function restore(entry,motion) {
    if (!motion) {
      if (previousFormat) el('formats').value = previousFormat;
      if (savedMotion) advance();
      previousFormat = undefined;
    }
    savedMotion = motion;
    const settings = {...defaults,...savedSettings(entry)};
    for (const [key,value] of Object.entries(settings)) {
      if (key === 'direction') looks.querySelector('[value="' + value + '"]').checked = true;
      else el('create-'+key).value = value;
    }
    update();
  }
  setupShelf(dialog,el,false,row=>{
    previousFormat ??= el('formats').value;
    variation = row.variation;
    el('formats').value = row.presentationStyle;
    restore({...read(),direction:row.direction,theme:row.theme,pace:row.pace},row.motion);
    dialog.dispatchEvent(new Event('look-selected'));
  });
  el('formats').addEventListener('change',()=>{ previousFormat = savedMotion = undefined; update(); });
  el('creative').onchange = update;
  el('creative-reset').onclick = () => { restore({}); looks.querySelector(':checked').focus(); };
  el('mix').onclick = () => {
    const current = read();
    const pick = key => {
      const pool = Object.keys(creativeChoices[key]).filter(v => v !== 'auto' && v !== current[key]);
      return pool[Math.floor(Math.random()*pool.length)];
    };
    // A surprise can change the creative choices, never the audience, factual
    // requirements, language, image budget or connection.
    restore({...current, direction:pick('direction'), narrative:pick('narrative'), theme:pick('theme')},savedMotion);
  };
  update();
  return {restore, suggest, take() {
    const draft = {...read(),variation,angleIndex,savedMotion};
    advance();
    suggest();
    return draft;
  }};
}
