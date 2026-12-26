import { t } from '../i18n/index.js';
// Shared by Present, the hosted viewer and the portable audience file.
// Keep dependencies explicit. A connected projector has no navigation UI.
export function setupNavigator(stage, read, go, paint, snapshot, onExit) {
  const marker = stage.querySelector('.presentation-counter') || stage.querySelector('#presentation-progress');
  const button = document.createElement('button');
  button.className = 'stop-finder';
  button.title = t('Find a stop (G)');
  button.type = 'button';
  button.setAttribute('aria-label', button.title);
  button.setAttribute('aria-keyshortcuts', 'G');
  button.setAttribute('aria-haspopup', 'dialog');
  marker.replaceWith(button);
  button.append(marker);
  button.insertAdjacentHTML('beforeend', '<svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12"><path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>');
  // Keep history local to this show. Only the resulting view is sent to
  // the projector. A normal detour never needs to clone the deck's HTML.
  const history = [];
  const resume = stage.querySelector('#return-story') || document.createElement('button');
  if (!resume.isConnected) stage.querySelector('.presentation-controls').append(resume);
  resume.id = 'return-story';
  resume.type = 'button';
  resume.className = 'story-return';
  resume.hidden = true;
  resume.onclick = back;
  let modal;
  function destination() {
    const saved = history.at(-1);
    if (!saved) return;
    const { steps, details, routeId } = read();
    const index = saved.index < 0 ? -1 : steps.findIndex(step => step.id === saved.id);
    const detail = saved.detail && details.find(frame => frame.id === saved.detail || frame.frameId === saved.detail);
    const missing = saved.changed || routeId !== saved.routeId || (saved.index >= 0 && index < 0) || (saved.detail && !detail);
    const target = index < 0 && saved.index >= 0 ? Math.min(saved.index, steps.length - 1) : index;
    const label = detail ? t('frame detail') : target < 0 ? t('overview') : t('stop {0}', target + 1);
    return { target, detail, missing, label: (saved.changed ? (t('View changed ·') + ' ') : missing ? (t('View removed ·') + ' ') : '') + (t('Return to') + ' ') + label };
  }
  function refreshReturn() {
    const previous = destination();
    resume.hidden = !previous;
    if (!previous) return;
    resume.title = previous.label;
    resume.setAttribute('aria-label', previous.label);
    resume.textContent = previous.label;
  }
  function jump(number, reveal = 0, { detail, fromMap = false, focus = document.activeElement } = {}) {
    if (!active()) return;
    const { steps, index, cursor, detailId, exploration, routeId } = read();
    const same = number === index && cursor === reveal && !detailId && !detail && !exploration;
    if (same) return;
    // Opening the map and choosing a card is one detour. The overview
    // itself can still be a destination, e.g. via Previous or the finder.
    const origin = history.at(-1);
    if (fromMap && index < 0 && !detailId && !exploration && origin?.map) {
      // Explicitly selecting a card starts its first reveal. Keep the
      // previous cue available via Return when this is a restart.
      if (!detail && !origin.detail && origin.id === steps[number]?.id &&
          origin.cursor === reveal && !origin.exploration) return back();
      origin.map = false;
    } else {
      history.push({ id: steps[index]?.id, index, cursor, detail: detailId, routeId,
        exploration: exploration && { ...exploration }, focus, map: number < 0 && !detail });
    }
    go(number, reveal, { detail });
    refreshReturn();
  }
  function back() {
    if (!active()) return;
    // Free exploration is an overlay on the current visit. Leave that
    // overlay first, without consuming the confirmed jump underneath it.
    const { exploration, exitExplore } = read();
    if (exploration) return exitExplore();
    const previous = destination();
    if (!previous) return;
    const saved = history.pop();
    go(previous.target, previous.missing ? 0 : saved.cursor, {
      detail: previous.detail, returning: true,
      exploration: previous.missing ? null : saved.exploration,
    });
    refreshReturn();
    const { focus } = saved;
    if (stage.contains(focus) && !focus.closest('[hidden],[inert],:disabled')) focus.focus({ preventScroll: true });
    else button.focus({ preventScroll: true });
  }
  // close events run on a later animation frame. A presenter can press G
  // immediately after a jump, before that event has arrived.
  function dismiss() {
    if (!modal) return;
    const current = modal;
    current.close();
    current.onclose();
  }
  function restore(entries = []) {
    history.length = 0;
    for (const entry of entries) history.push(entry);
    refreshReturn();
  }
  stage.addEventListener('close', () => {
    onExit?.(history);
    restore();
    dismiss();
  });
  const active = () => stage.isConnected && (!stage.matches('dialog') || stage.open) &&
    stage.dataset.presenterTool !== 'blank';
  function open(initial = '') {
    if (!active() || modal) return;
    stage.querySelector('.auto-toggle[aria-pressed="true"]')?.click();
    const focus = document.activeElement;
    const { index, cursor, exploration } = read();
    const data = snapshot();
    const { steps } = data;
    const entries = steps.map((step, i) => ({
      index: i, title: step.label || (t('Stop') + ' ') + (i + 1), section: step.section || '', type: step.target.type,
    }));
    entries.unshift({ index: -1, title: t('Overview'), type: 'canvas', section: '' });
    const panel = document.createElement('dialog');
    modal = panel;
    panel.id = 'stop-finder';
    panel.setAttribute('aria-labelledby', 'finder-heading');
    panel.innerHTML = `
      <div class="finder-bar">
        <h2 id="finder-heading">${t('Find a stop')}</h2>
        <button id="finder-close" aria-label="${t('Close stop finder')}" type="button">×</button>
      </div>
      <div class="finder-body">
        <div class="finder-choices">
          <input type="search" id="finder-query" autocomplete="off" placeholder="${t('Number, name or section')}" aria-label="${t('Search stops')}"
            role="combobox" aria-expanded="true" aria-controls="finder-list" aria-autocomplete="list">
          <div id="finder-list" role="listbox" aria-label="${t('Story stops')}"></div>
          <div id="finder-empty" role="status" hidden>${t('No matching stops')}</div>
        </div>
        <div class="finder-result">
          <div id="finder-preview" inert aria-hidden="true">
            <div class="presentation"><div class="viewport"><div class="world"></div></div></div>
          </div>
          <div class="finder-caption"><strong id="finder-title"></strong>
            <select id="finder-moment" aria-label="${t('Reveal to show')}"></select>
          </div>
        </div>
      </div>
      <div class="finder-foot">
        <button type="button" id="finder-back"></button>
        <button type="button" id="finder-go">${t('Go to stop')}</button>
      </div>`;
    const el = key => panel.querySelector('#finder-' + key);
    const query = el('query'), list = el('list'), restore = el('back');
    const moment = el('moment'), preview = el('preview'), confirm = el('go');
    const canvas = preview.firstElementChild, world = canvas.querySelector('.world');
    const template = document.createElement('template');
    template.innerHTML = data.html;
    // A thumbnail must not start audio, fetch third-party media or share
    // element IDs with the stage. Use public, already composed markup only.
    template.content.querySelectorAll('audio,video,source,button').forEach(node => node.remove());
    template.content.querySelectorAll('img').forEach(node => {
      if (!node.getAttribute('src')?.startsWith('data:')) node.removeAttribute('src');
    });
    template.content.querySelectorAll('[id]').forEach(node => node.removeAttribute('id'));
    if (data.surface) world.insertAdjacentHTML('beforebegin', data.surface);
    world.append(template.content);
    canvas.classList.toggle('hide-story-path', stage.classList.contains('hide-story-path'));
    const fit = () => { canvas.style.transform = 'scale(' + preview.clientWidth / 1280 + ')'; };
    const observer = new ResizeObserver(fit);
    observer.observe(preview);
    let highlighted = index, choices = [], selected;
    const normalize = value => String(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const rows = new Map();
    const previous = exploration ? { label: t('Back to story') } : destination();
    restore.hidden = !previous;
    if (previous) {
      restore.textContent = previous.label;
      restore.onclick = () => { dismiss(); back(); };
    }
    function refresh() {
      const current = steps[highlighted] || data.overview;
      paint(canvas, current, Number(moment.value), 1280, 720);
      fit();
    }
    function choose(number) {
      const entry = entries[number + 1];
      selected?.setAttribute('aria-selected', 'false');
      selected = rows.get(number);
      confirm.disabled = !selected;
      preview.style.visibility = selected ? '' : 'hidden';
      moment.hidden = true;
      el('title').textContent = selected ? entry.title : '';
      if (!selected) {
        query.removeAttribute('aria-activedescendant');
        return;
      }
      highlighted = number;
      selected.setAttribute('aria-selected', 'true');
      selected.scrollIntoView({ block: 'nearest' });
      query.setAttribute('aria-activedescendant', selected.id);
      const count = steps[number]?.effects.length || 0;
      moment.replaceChildren(new Option(t('Start'), '0'));
      moment.hidden = !count;
      for (let n = 1; n <= count; n++) moment.add(new Option((t('Reveal') + ' ') + n, String(n)));
      if (number === index) moment.value = String(Math.min(cursor, count));
      confirm.textContent = number < 0 ? t('Show overview') : (t('Go to stop') + ' ') + (number + 1);
      refresh();
    }
    function filter() {
      const term = normalize(query.value.trim());
      const numeric = /^#?\d+$/.test(term);
      choices = entries.filter(entry => numeric
        ? entry.index + 1 === Number(term.replace('#', ''))
        : normalize(entry.title + ' ' + entry.section + ' ' + entry.type).includes(term));
      list.replaceChildren();
      rows.clear();
      el('empty').hidden = choices.length > 0;
      for (const entry of choices) {
        const row = document.createElement('div');
        row.id = 'finder-row-' + (entry.index + 1);
        row.setAttribute('role', 'option');
        row.setAttribute('aria-selected', 'false');
        if (entry.index === index) row.setAttribute('aria-current', 'step');
        const number = document.createElement('b');
        number.textContent = entry.index < 0 ? '⌂' : String(entry.index + 1);
        const title = document.createElement('span');
        title.textContent = entry.title;
        const extra = document.createElement('small');
        extra.textContent = entry.section || ({frame: t('Frame'), wide: t('Zoom out'), object: t('Object'), canvas: t('Canvas'), region: t('View')})[entry.type];
        row.append(number, title, extra);
        row.onclick = () => choose(entry.index);
        row.ondblclick = () => confirm.click();
        list.append(row);
        rows.set(entry.index, row);
      }
      choose(!term && rows.has(index) ? index : choices[0]?.index);
    }
    query.oninput = filter;
    moment.onchange = refresh;
    query.onkeydown = event => {
      if (event.key === 'Enter' && !event.isComposing) {
        event.preventDefault();
        confirm.click();
      } else if (['ArrowDown', 'ArrowUp'].includes(event.key) && choices.length) {
        event.preventDefault();
        const pos = choices.findIndex(entry => entry.index === highlighted);
        choose(choices[(pos + (event.key === 'ArrowUp' ? -1 : 1) + choices.length) % choices.length].index);
      }
    };
    confirm.onclick = () => {
      if (!selected) return;
      const next = Number(moment.value);
      dismiss();
      jump(highlighted, next, { focus });
    };
    el('close').onclick = dismiss;
    panel.onkeydown = event => {
      if (event.key === 'Escape') {
        event.preventDefault();
        dismiss();
      }
    };
    panel.onclose = () => {
      observer.disconnect();
      panel.remove();
      if (modal === panel) modal = undefined;
    };
    document.body.append(panel);
    panel.showModal();
    query.value = initial;
    filter();
    query.focus({ preventScroll: true });
  }
  button.onclick = () => open();
  window.addEventListener('keydown', event => {
    if (!active() || modal || event.altKey || event.ctrlKey || event.metaKey ||
        event.target.closest?.('input,textarea,select,video,audio,[contenteditable]') ||
        document.querySelector('dialog[open]:not(#presentation)')) return;
    if (!event.repeat && (event.key.toLowerCase() === 'g' || /^[1-9]$/.test(event.key))) {
      event.preventDefault();
      event.stopImmediatePropagation();
      open(event.key.length === 1 && /[1-9]/.test(event.key) ? event.key : '');
    }
  }, true);
  return { jump, back, refresh: refreshReturn, dismiss, restore };
}
