import { t } from '../i18n/index.js';
// Reports stay in editor memory. Keep source labels out of the deck, snapshots,
// share records and audience exports. Never build markup from imported strings.
const names = { editable: 'Editable', font: 'Font substitution', fixed: 'Fixed image', omitted: 'Omitted' };

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function counts(rows) {
  const totals = new Map();
  for (const { status } of rows) totals.set(status, (totals.get(status) || 0) + 1);
  return Object.entries(names).filter(([key]) => totals.has(key))
    .map(([key, name]) => totals.get(key) + ' ' + name.toLowerCase() +
      (totals.get(key) > 1 && ['font', 'fixed'].includes(key) ? 's' : '')).join(' · ') || t('No objects');
}

export function showConversions(container, pages, attach) {
  container.replaceChildren();
  container.append(element('strong', counts(pages.flatMap(page => page.rows))));
  for (const { number, rows } of pages) {
    const details = element('details');
    const summary = element('summary', (t('Slide') + ' ') + number + ' · ' + counts(rows));
    details.append(summary);
    if (attach) attach(details, number);
    // Expand only requested lists. A 24-slide review can have 12,000 entries.
    function populate() {
      if (!details.open || details.querySelector('ol')) return;
      const list = element('ol');
      rows.forEach(({ label, status, reason }) => {
        const row = element('li');
        row.append(element('bdi', label), element('strong', names[status], 'ppt-' + status));
        if (reason) row.append(element('small', reason));
        list.append(row);
      });
      details.append(list);
    }
    details.ontoggle = populate;
    details.open = pages.length === 1;
    populate();
    container.append(details);
  }
}

export function rememberConversion(direction, pages) {
  const button = document.getElementById('ppt-report');
  if (!button) return;
  const data = pages.map(({ number, rows }) => ({ number, rows }));
  button.hidden = false;
  button.onclick = () => {
    document.getElementById('file-toggle').click();
    const dialog = element('dialog', '', 'utility-dialog');
    dialog.id = 'ppt-results';
    dialog.setAttribute('aria-labelledby', 'ppt-report-title');
    const header = element('div', '', 'dialog-heading');
    const heading = element('h2', 'PowerPoint ' + direction + ' report');
    heading.id = 'ppt-report-title';
    const close = element('button', '✕', 'icon-button');
    close.setAttribute('aria-label', t('Close'));
    close.onclick = () => dialog.close();
    header.append(heading, close);
    const content = element('div', '', 'ppt-review');
    showConversions(content, data);
    dialog.append(header, content);
    dialog.onclose = () => dialog.remove();
    document.body.append(dialog);
    dialog.showModal();
  };
}

export function clearConversion() {
  const button = document.getElementById('ppt-report');
  button.hidden = true;
  button.onclick = null;
}
