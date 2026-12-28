import { creativeChoices, savedSettings } from './ai-creative-settings.js';
import { t, language } from '../i18n/index.js';
import { createHistory, enabledKey, historyKey } from './ai-history.js';

// Keep the in-memory fallback alive when the dialog is closed and reopened.
const history = createHistory();
const tasks = { draft:'Create slides', rewrite:'Rewrite', route:'Shorter talk', ask:'Ask Orbit', revise:'Revise deck',image:'Generate image',animate:'Animate',visual:'Visual' };
const providers = { device:'On device', manual:'Copy and paste', cloud:'OpenRouter', custom:'Custom provider' };
const dateFormat = () => new Intl.DateTimeFormat(language, {dateStyle:'medium', timeStyle:'short'});
const icon = path => `<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="${path}"/></svg>`;
const pinIcon = icon('M15 3l6 6-3 1-4 5v4l-9-9h4l5-4zM10 14l-7 7');
const trashIcon = icon('M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7');

export const historyButton = `
  <button type="button" id="ai-history" aria-controls="ai-history-panel" aria-expanded="false">
    ${icon('M3 4v5h5M3 9a9 9 0 1 1 0 6M12 7v5l3 2')}<span>History</span>
  </button>`;

export const historyPanel = `
  <section id="ai-history-panel" aria-labelledby="ai-history-title" hidden>
    <div class="ai-line">
      <h3 id="ai-history-title" tabindex="-1">Prompt history</h3>
      <button type="button" class="ai-link" id="ai-history-pause">Enable saving</button>
    </div>
    <p id="ai-history-privacy"></p>
    <div class="ai-history-filters">
      <input type="search" dir="auto" id="ai-history-search" autocomplete="off" spellcheck="false"
        placeholder="Search prompts or models" aria-label="Search prompts or models">
      <select id="ai-history-task" aria-label="Filter by task"><option value="">All tasks</option>
        ${Object.entries(tasks).map(([id,name]) => `<option value="${id}">${name}</option>`).join('')}
      </select>
      <button type="button" id="ai-history-pinned" aria-pressed="false">${pinIcon} Pinned</button>
    </div>
    <div class="ai-line ai-history-summary">
      <span role="status" id="ai-history-count"></span>
      <button type="button" class="ai-link" id="ai-history-reset" hidden>Reset filters</button>
      <button type="button" class="ai-link" id="ai-history-clear">Clear all</button>
    </div>
    <div id="ai-history-confirmation" role="group" aria-labelledby="ai-history-question" hidden>
      <strong id="ai-history-question"></strong>
      <button type="button" class="secondary-button" id="ai-history-cancel">Cancel</button>
      <button type="button" class="secondary-button" id="ai-history-confirm">Delete</button>
    </div>
    <ul id="ai-history-list" aria-label="Saved prompts"></ul>
    <p id="ai-history-empty"></p>
  </section>`;

function details(row) {
  const format = row.task === 'draft' ? t('{0} slides', row.count) + ' · ' + t(row.style) :
    row.task === 'route' ? row.minutes + ' min' : row.action || row.style;
  const choices = Object.entries(savedSettings(row)).map(([key,value]) => t(creativeChoices[key][value]));
  return [format, row.presentationStyle, ...choices, row.target || row.language.toUpperCase(), t(providers[row.provider]), row.model]
    .filter(Boolean).join(' · ');
}

export function setupHistory(dialog, el, { restore, show, error, refresh }) {
  const get = name => el('history-' + name);
  const toggle = el('history'), panel = get('panel'), search = get('search'), task = get('task');
  const list = get('list'), pinned = get('pinned'), pause = get('pause'), clear = get('clear');
  const confirmation = get('confirmation'), confirm = get('confirm'), cancel = get('cancel');
  const summary = get('count').parentElement;
  let onlyPinned = false, pending;

  function dismiss() {
    confirmation.hidden = true;
    summary.after(confirmation);
    pending = null;
  }
  function ask(button, row) {
    pending = {button,row};
    get('question').textContent = row ? t('Delete this prompt?') : t('Clear all prompts, including pinned ones?');
    confirm.textContent = row ? t('Delete') : t('Clear all');
    if (row) button.closest('li').append(confirmation);
    else summary.after(confirmation);
    confirmation.hidden = false;
    cancel.focus();
  }
  cancel.onclick = () => {
    pending.button.focus();
    dismiss();
  };
  panel.addEventListener('keydown', event => {
    if (pending && event.key === 'Escape') {
      event.preventDefault();
      cancel.click();
    }
  });
  clear.onclick = () => ask(clear);
  confirm.onclick = () => {
    const {row,button} = pending;
    const index = row ? [...list.children].indexOf(button.closest('li')) : 0;
    if (row) history.remove(row.id);
    else history.clear();
    render();
    (list.children[Math.min(index, list.children.length - 1)]?.querySelector('button') || search).focus();
  };

  function item(row) {
    const li = document.createElement('li');
    li.dataset.historyId = row.id;
    li.innerHTML = `
      <button type="button" data-history-action="restore">
        <span class="ai-history-meta"><strong></strong><time></time><span>Reuse</span></span>
        <span class="ai-history-text" dir="auto"></span><small></small>
      </button>
      <button type="button" class="icon-button" data-history-action="pin">${pinIcon}</button>
      <button type="button" class="icon-button" data-history-action="delete">${trashIcon}</button>`;
    const [reuse, pin, remove] = li.querySelectorAll('button');
    reuse.querySelector('strong').textContent = t(tasks[row.task]);
    const time = reuse.querySelector('time');
    time.dateTime = new Date(row.at).toISOString();
    time.textContent = dateFormat().format(row.at);
    const title = row.text || (row.target ? (t('Translate to') + ' ') + row.target : row.action === 'shorten' ? t('Shorten') : t('Improve wording'));
    reuse.querySelector('.ai-history-text').textContent = title;
    reuse.querySelector('small').textContent = details(row);
    reuse.title = t('Reuse prompt for editing');
    reuse.setAttribute('aria-label', (t('Reuse') + ' ') + t('{0} prompt · {1}', t(tasks[row.task]), title));
    reuse.onclick = () => {
      const current = history.list().find(entry=>entry.id === row.id);
      if (current) restore(current);
      else render();
    };
    pin.setAttribute('aria-pressed', String(row.pinned));
    pin.setAttribute('aria-label', pin.title = row.pinned ? t('Unpin prompt') : t('Pin prompt'));
    remove.setAttribute('aria-label', remove.title = 'Delete prompt');
    remove.onclick = () => ask(remove, row);
    pin.onclick = () => {
      if (!history.pin(row.id)) return error(t('You can pin up to 10 prompts. Unpin one to add another.'));
      render();
      (list.querySelector(`[data-history-id="${row.id}"] [data-history-action="pin"]`) || pinned).focus();
    };
    return li;
  }

  function render() {
    dismiss();
    error('');
    const enabled = history.enabled, rows = history.list(search.value).filter(row =>
      (!onlyPinned || row.pinned) && (!task.value || row.task === task.value));
    const filtered = !!search.value.trim() || !!task.value || onlyPinned;
    pause.textContent = enabled ? t('Pause saving') : t('Enable saving');
    get('privacy').textContent = [
      enabled ? t('This browser stores up to 40 prompts and their settings across decks.') :
        t('Saving is off. Enable it to keep up to 40 prompts and their settings across decks.'),
      history.persistent ? '' : t('Browser storage unavailable. Changes may last only until reload.'),
      t('Anyone using this browser profile can see saved prompts. Reuse opens a prompt for editing without sending it.'),
    ].filter(Boolean).join(' ');
    pinned.setAttribute('aria-pressed', String(onlyPinned));
    get('reset').hidden = !filtered;
    clear.hidden = !rows.length && !(filtered && history.list().length);
    get('count').textContent = t(rows.length === 1 ? '{0} prompt' : '{0} prompts', rows.length);
    list.replaceChildren(...rows.map(item));
    get('empty').textContent = rows.length ? '' : filtered ? t('No matching prompts. Try a different search or reset the filters.') :
      enabled ? t('No prompts yet. Your recent prompts will appear here.') : t('No saved prompts.');
  }
  get('reset').onclick = () => {
    search.value = task.value = '';
    onlyPinned = false;
    render();
    search.focus();
  };
  search.oninput = task.onchange = render;
  pinned.onclick = () => { onlyPinned = !onlyPinned; render(); };
  pause.onclick = () => { history.setEnabled(!history.enabled); render(); };
  toggle.onclick = () => show(panel.hidden ? 'history' : 'compose');
  function storageChanged(event) {
    if (event.key !== null && ![historyKey,enabledKey].includes(event.key)) return;
    if (!panel.hidden) render();
    else list.replaceChildren();
    refresh();
  }
  window.addEventListener('storage',storageChanged);
  dialog.addEventListener('close',()=>window.removeEventListener('storage',storageChanged),{once:true});
  function update(stage, busy) {
    const active = stage === 'history', entering = active && panel.hidden;
    toggle.hidden = !active && stage !== 'compose';
    toggle.disabled = panel.inert = !!busy;
    toggle.setAttribute('aria-expanded', String(active));
    toggle.querySelector('span').textContent = active ? t('Compose') : t('History');
    panel.hidden = !active;
    if (entering) {
      render();
      (matchMedia('(pointer:coarse)').matches ? get('title') : search).focus({preventScroll:true});
    }
  }
  return {save:history.save, enabled:()=>history.enabled, update};
}
