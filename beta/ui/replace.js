import { t } from '../i18n/index.js';
import { projectFields, projectMatches, planReplacements, replacementText } from '../core/replace.js';

export function openReplace({deck, icon, query, apply}) {
  const fields = projectFields(deck);
  const kinds = {all:t('All'), title:t('Title'), text:t('Text'), note:t('Note'), cell:t('Chart cell')};
  const dialog = document.createElement('dialog');
  dialog.className = 'utility-dialog';
  dialog.id = 'replace-dialog';
  dialog.setAttribute('aria-labelledby', 'replace-heading');
  dialog.innerHTML = `
    <div class="dialog-heading">
      <h2 id="replace-heading">${t('Find and replace')}</h2>
      <button class="icon-button" aria-label="${t('Close')}">${icon('close')}</button>
    </div>
    <div class="replace-fields">
      <label>${t('Search')}<input type="text" id="replace-query" autocomplete="off" spellcheck="false" maxlength="500" autofocus></label>
      <label>${t('Replace with')}<input type="text" id="replace-value" autocomplete="off" spellcheck="false" maxlength="500"></label>
    </div>
    <div class="replace-filters" role="group" aria-label="${t('Search in')}">
      ${Object.entries(kinds).map(([key, name]) => `<button data-kind="${key}" aria-pressed="${key === 'all'}">${name}</button>`).join('')}
    </div>
    <div class="replace-count">
      <label><input id="replace-all" type="checkbox">${t('Select all')}</label>
      <span role="status" id="replace-count"></span>
    </div>
    <div id="replace-list" role="group" aria-label="${t('Preview')}"></div>
    <p id="replace-message" role="alert"></p>
    <footer>
      <span>${t('Only checked matches change. Review calculations separately.')}</span>
      <button id="replace-cancel">${t('Cancel')}</button>
      <button id="replace-submit">${t('Replace selected')}</button>
    </footer>`;
  const el = key => dialog.querySelector('#replace-' + key);
  const input = el('query'), value = el('value'), all = el('all'), list = el('list');
  const filters = [...dialog.querySelectorAll('[data-kind]')];
  let matches = [], visible = [], kind = 'all';
  const selected = new Set();
  const changesValue = ({field, start, end}) =>
    field.value.slice(start, end) !== replacementText(field, value.value);

  function status() {
    const total = visible.filter(match => !match.field.locked).length;
    el('message').textContent = '';
    all.checked = total > 0 && selected.size === total;
    all.indeterminate = selected.size > 0 && !all.checked;
    all.disabled = !total;
    el('count').textContent = t('{0} selected · {1} matches', selected.size, visible.length);
    el('submit').disabled = !value.value || ![...selected].some(changesValue);
  }

  function render() {
    selected.clear();
    visible = matches.filter(match => kind === 'all' || match.field.kind === kind);
    for (const button of filters) button.setAttribute('aria-pressed', String(kind === button.dataset.kind));
    list.replaceChildren();
    if (!visible.length) {
      const help = document.createElement('p');
      help.textContent = input.value.trim() ? t('No matches in this selection.') :
        t('Find a phrase or number. Searching for 12 000 also finds 12000.');
      list.append(help);
    }
    const fragment = document.createDocumentFragment();
    for (const match of visible) {
      const {field, start, end} = match;
      const row = document.createElement('label');
      row.className = 'replace-match';
      row.innerHTML = '<input type="checkbox"><span><small></small><span class="replace-snippet"></span></span>';
      const box = row.querySelector('input');
      box.disabled = !!field.locked;
      box.onchange = () => {
        if (box.checked) selected.add(match);
        else selected.delete(match);
        status();
      };
      row.querySelector('small').textContent = kinds[field.kind] + ' · ' + field.label +
        (field.locked ? ' · ' + t('Protected') : '');
      const before = document.createElement('mark');
      before.textContent = field.value.slice(start, end);
      const after = document.createElement('ins');
      const left = (start > 55 ? '…' : '') + field.value.slice(Math.max(start - 55, 0), start);
      const right = field.value.slice(end, end + 65) + (field.value.length > end + 65 ? '…' : '');
      row.querySelector('.replace-snippet').append(left, before, after, right);
      fragment.append(row);
    }
    list.append(fragment);
    list.scrollTop = 0;
    preview();
  }

  function preview() {
    visible.forEach(({field}, i) => {
      list.children[i].querySelector('ins').textContent = field.locked ? '' : replacementText(field, value.value);
    });
    status();
  }
  function search() {
    matches = [];
    for (const match of projectMatches(fields, input.value)) {
      if (matches.length === 2500) {
        matches = [];
        render();
        list.firstChild.textContent = t('More than 2,500 matches. Use a longer phrase.');
        return;
      }
      matches.push(match);
    }
    render();
  }
  for (const button of filters) button.onclick = () => { kind = button.dataset.kind; render(); };
  all.onchange = () => {
    selected.clear();
    visible.forEach((match, i) => {
      if (match.field.locked) return;
      list.children[i].querySelector('input').checked = all.checked;
      if (all.checked) selected.add(match);
    });
    status();
  };
  input.oninput = search;
  value.oninput = preview;
  el('submit').onclick = () => {
    try {
      const changes = [...selected].filter(changesValue);
      apply(planReplacements(deck, changes, value.value), changes.length);
      dialog.close();
    } catch (error) {
      el('message').textContent = error.message;
    }
  };
  dialog.querySelector('.icon-button').onclick = el('cancel').onclick = () => dialog.close();
  dialog.onclose = () => dialog.remove();
  document.body.append(dialog);
  input.value = query;
  search();
  dialog.showModal();
  (query ? value : input).focus();
}
