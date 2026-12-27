import { t } from '../i18n/index.js';

// Keep public titles in this presentation only. A revisit is a separate choice.
export function setupRecap({ panel, stage }) {
  const tools = document.createElement('details');
  tools.id = 'recap-tools';
  tools.innerHTML = `
    <summary>${t('Review recap')}</summary>
    <p>${t('Public stop titles in visit order. Uncheck any to omit. Download before exiting Present. This list stays on this device.')}</p>
    <div id="recap-visits"></div>
    <button id="recap-download" disabled>${t('Download recap (.txt)')}</button>`;
  panel.querySelector('#pace-panel').after(tools);
  // Let Space toggle the summary without advancing the presentation.
  tools.querySelector('summary').onkeydown = event => {
    if (event.key === ' ') event.stopPropagation();
  };
  tools.ontoggle = () => {
    if (tools.open) stage.querySelector('.auto-toggle[aria-pressed="true"]')?.click();
  };
  const visits = tools.querySelector('#recap-visits');
  const download = tools.querySelector('#recap-download');
  const selected = () => [...visits.querySelectorAll('input:checked')];
  visits.onchange = () => { download.disabled = !visits.querySelector('input:checked'); };
  download.onclick = () => {
    const lines = selected().map((box, i) => (i + 1) + '. ' + box.value);
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([lines.join('\n') + '\n'], { type: 'text/plain;charset=utf-8' }));
    link.download = 'orbit-recap.txt';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 5000);
  };

  let active;
  stage.addEventListener('close', () => {
    active = undefined;
    tools.open = false;
    visits.replaceChildren();
    download.disabled = true;
  });
  return (index, label) => {
    if (index === active) return;
    active = index;
    if (!label) return;
    const row = document.createElement('label');
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.value = label;
    box.checked = true;
    row.append(box, label);
    visits.append(row);
    download.disabled = false;
  };
}
