// Shared by Present, the hosted viewer and the portable audience file.
// Keep dependencies explicit. A connected projector has no navigation UI.
export function setupNavigator(stage, read, go, paint) {
  const marker = stage.querySelector('.presentation-counter') || stage.querySelector('#presentation-progress');
  const button = document.createElement('button');
  button.className = 'stop-finder';
  button.title = 'Find a stop (G)';
  button.type = 'button';
  button.setAttribute('aria-label', button.title);
  button.setAttribute('aria-keyshortcuts', 'G');
  button.setAttribute('aria-haspopup', 'dialog');
  marker.replaceWith(button);
  button.append(marker);
  button.insertAdjacentHTML('beforeend', '<svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12"><path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>');
  let modal, saved;
  // close events run on a later animation frame. A presenter can press G
  // immediately after a jump, before that event has arrived.
  function dismiss() {
    if (!modal) return;
    const current = modal;
    current.close();
    current.onclose();
  }
  stage.addEventListener('close', () => { saved = undefined; dismiss(); });
  const active = () => stage.isConnected && (!stage.matches('dialog') || stage.open) &&
    stage.dataset.presenterTool !== 'blank';
  function open(initial = '') {
    if (!active() || modal) return;
    stage.querySelector('.auto-toggle[aria-pressed="true"]')?.click();
    const { data, index, cursor } = read();
    const { steps } = data;
    const entries = steps.map((step, i) => ({
      index: i, title: step.label || 'Stop ' + (i + 1), section: step.section || '', type: step.target.type,
    }));
    entries.unshift({ index: -1, title: 'Overview', type: 'canvas', section: '' });
    const panel = document.createElement('dialog');
    modal = panel;
    panel.id = 'stop-finder';
    panel.setAttribute('aria-labelledby', 'finder-heading');
    panel.innerHTML = `
      <div class="finder-bar">
        <h2 id="finder-heading">Find a stop</h2>
        <button id="finder-close" aria-label="Close stop finder" type="button">×</button>
      </div>
      <div class="finder-body">
        <div class="finder-choices">
          <input type="search" id="finder-query" autocomplete="off" placeholder="Number, name or section" aria-label="Search stops"
            role="combobox" aria-expanded="true" aria-controls="finder-list" aria-autocomplete="list">
          <div id="finder-list" role="listbox" aria-label="Story stops"></div>
          <div id="finder-empty" role="status" hidden>No matching stops</div>
        </div>
        <div class="finder-result">
          <div id="finder-preview" inert aria-hidden="true">
            <div class="presentation"><div class="viewport"><div class="world"></div></div></div>
          </div>
          <div class="finder-caption"><strong id="finder-title"></strong>
            <select id="finder-moment" aria-label="Reveal to show"></select>
          </div>
        </div>
      </div>
      <div class="finder-foot">
        <button type="button" id="finder-back"></button>
        <button type="button" id="finder-go">Go to stop</button>
      </div>`;
    const el = key => panel.querySelector('#finder-' + key);
    const query = el('query'), list = el('list'), back = el('back');
    const moment = el('moment'), preview = el('preview'), jump = el('go');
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
    const stopIndex = saved ? steps.findIndex(step => step.id === saved.id) : -1;
    if (stopIndex < 0 && !saved?.overview) saved = undefined;
    back.hidden = !saved;
    if (saved) {
      back.textContent = stopIndex < 0 ? 'Return to overview' : 'Return to stop ' + (stopIndex + 1);
      back.onclick = () => {
        const previous = saved;
        saved = undefined;
        dismiss();
        go(stopIndex, previous.cursor);
      };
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
      jump.disabled = !selected;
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
      moment.replaceChildren(new Option('Start', '0'));
      moment.hidden = !count;
      for (let n = 1; n <= count; n++) moment.add(new Option('Reveal ' + n, String(n)));
      if (number === index) moment.value = String(Math.min(cursor, count));
      jump.textContent = number < 0 ? 'Show overview' : 'Go to stop ' + (number + 1);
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
        extra.textContent = entry.section || ({frame: 'Frame', wide: 'Zoom out', object: 'Object', canvas: 'Canvas', region: 'View'})[entry.type];
        row.append(number, title, extra);
        row.onclick = () => choose(entry.index);
        row.ondblclick = () => jump.click();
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
        jump.click();
      } else if (['ArrowDown', 'ArrowUp'].includes(event.key) && choices.length) {
        event.preventDefault();
        const pos = choices.findIndex(entry => entry.index === highlighted);
        choose(choices[(pos + (event.key === 'ArrowUp' ? -1 : 1) + choices.length) % choices.length].index);
      }
    };
    jump.onclick = () => {
      if (!selected) return;
      const next = Number(moment.value);
      if (index !== highlighted || cursor !== next) {
        saved = { id: steps[index]?.id, overview: index < 0, cursor };
      }
      dismiss();
      go(highlighted, next);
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
}
