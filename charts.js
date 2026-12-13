import { storySteps } from './story.js';
import { makeId, newItem } from './model.js';

// A chart is a regular group. Its visible text objects are the data source.
// Stable roles in object IDs preserve story targets and animation references.
const kinds = { bar: 'Bar', line: 'Line', donut: 'Donut' };
const colors = ['#6447db', '#1670cf', '#008972', '#cc4e77', '#dd6127'];
const ink = '#202044';
const muted = '#64657e';
const maxRows = 10;
const original = {
  title: 'Monthly visitors', type: 'bar', color: colors[0],
  rows: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'].map((label, i) =>
    ({ label, value: [135, 250, 192, 315, 268, 408][i] })),
};

function numeric(raw) {
  const value = String(raw ?? '').trim().replace(',', '.');
  if (!/^[+-]?(?:\d+(?:\.\d{0,4})?|\.\d{1,4})$/.test(value) || Math.abs(Number(value)) >= 1e9) return null;
  return Number(value);
}

function validateRows(rows) {
  if (!Array.isArray(rows) || rows.length < 2 || rows.length > maxRows) {
    throw new Error('Use 2 to ' + maxRows + ' rows of data.');
  }
  return rows.map((row, i) => {
    const label = String(row?.label ?? '').trim();
    if (!label || label.length > 24) throw new Error('Give row ' + (i + 1) + ' a label of up to 24 characters.');
    const value = numeric(row.value);
    if (value === null) throw new Error('Enter a number on row ' + (i + 1) + ' with up to 9 digits and 4 decimal places.');
    return { label, value };
  });
}

// Clipboard tables, comma-separated CSV and semicolon CSV with decimal commas.
// Quoted cells may include separators and doubled quotes. Never evaluate formulas.
export function parseChartData(source) {
  if (typeof source !== 'string' || source.length > 10000) throw new Error('Paste a smaller table with two columns.');
  const lines = source.replace(/^\uFEFF/, '').split(/\r\n?|\n/).filter(line => line.trim());
  const rows = lines.map((line, i) => {
    const parts = line.trim().match(/^(?:"((?:[^"]|"")*)" *|([^",;\t]*))([,;\t])(?: *"((?:[^"]|"")*)"|([^"]*))$/);
    if (!parts || (parts[5]?.includes(parts[3]))) throw new Error('Use just a label and a value on line ' + (i + 1) + '.');
    return { label: (parts[1] ?? parts[2]).replaceAll('""', '"').trim(), value: (parts[4] ?? parts[5]).trim() };
  });
  const first = rows[0];
  if (first && /^[a-z]/i.test(first.value) &&
      (/^(value|number|amount|total|count|quantity|sales|visitors)$/i.test(first.value) ||
       /^(label|name|category|day|month|year|period)$/i.test(first.label))) rows.shift();
  return validateRows(rows);
}

function partsByRole(items) {
  const map = new Map();
  for (const item of items) {
    const key = /^plot-(card|accent|title|ring|total|caption|axis|guide[0-4]|(?:label|value|mark|segment)\d)-/.exec(item.id)?.[1];
    if (!key || map.has(key) || !item.groupId?.startsWith('chart-') || item.groupId !== items[0].groupId) {
      throw new Error('This chart has been regrouped. Insert a new chart to start again.');
    }
    map.set(key, item);
  }
  return map;
}

export function chartSpec(items) {
  const parts = partsByRole(items);
  const type = Object.keys(kinds).find(key => parts.get('card')?.text === kinds[key] + ' chart');
  if (!type || !parts.has('title') || !parts.has('accent')) throw new Error('This group is missing a chart part.');
  const rows = [];
  for (let i = 0; i < maxRows; i++) {
    const label = parts.get('label' + i), value = parts.get('value' + i);
    if (label || value || parts.has('mark' + i)) {
      if (i !== rows.length || !label || !value) throw new Error('Undo the removed chart row before editing the data.');
      rows.push({ label: label.text, value: numeric(value.text) ?? value.text });
    }
  }
  return { type, title: parts.get('title').text, color: parts.get('accent').color, rows };
}

// The donut uses one embedded vector picture, with native editable legend markers,
// labels and values. Only validated hex colors and computed numbers enter the SVG.
function donutImage(rows, palette, total) {
  const point = t => [150 + 148 * Math.sin(t * Math.PI * 2), 150 - 148 * Math.cos(t * Math.PI * 2)];
  let sum = 0;
  let svg = '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300" viewBox="0 0 300 300">';
  rows.forEach(({ value }, i) => {
    if (!value) return;
    const start = point(sum / total);
    sum += value;
    const end = point(sum / total);
    svg += value === total ? `<circle cx="150" cy="150" r="148" fill="${palette[i]}"/>` :
      `<path d="M150,150 L${start} A148,148 0 ${value > total / 2 ? 1 : 0} 1 ${end} Z" fill="${palette[i]}" stroke="white" stroke-width="2"/>`;
  });
  svg += '<circle cx="150" cy="150" r="96" fill="white"/></svg>';
  return 'data:image/svg+xml;base64,' + btoa(svg);
}

function donutColors(accent) {
  const hex = accent.toLowerCase();
  const candidates = ['#23b79c', '#ffc252', '#f47a88', '#488ee7', '#b26dda',
    '#395663', '#c1d34c', '#ae6443', '#77c9f3', '#6447db'];
  // Keep the first category distinct even with a custom accent.
  const similar = color => [1, 3, 5].every(i =>
    Math.abs(parseInt(hex.slice(i, i + 2), 16) - parseInt(color.slice(i, i + 2), 16)) < 60);
  return [hex, ...candidates.filter(color => color !== hex).sort((a, b) => similar(a) - similar(b))];
}

function fitText(text, max, width, lines = 1) {
  const units = [...text].reduce((sum, c) => sum + (/[ .,i1l]/.test(c) ? .45 : /[a-z0-9]/.test(c) ? .72 : 1.05), 0);
  return Math.max(6, Math.min(max, Math.floor(width * lines / units)));
}

function fitToCard(items, previous) {
  const card = previous.get('card');
  if (!card) return;
  const scale = card.w / 800;
  const theta = (card.rotation || 0) * Math.PI / 180;
  const cos = Math.cos(theta), sin = Math.sin(theta);
  const cx = card.x + card.w / 2, cy = card.y + card.h / 2;
  for (const item of items) {
    const dx = (item.x + item.w / 2 - 400) * scale, dy = (item.y + item.h / 2 - 225) * scale;
    item.w *= scale;
    item.h *= scale;
    item.x = cx + dx * cos - dy * sin - item.w / 2;
    item.y = cy + dy * cos + dx * sin - item.h / 2;
    if (item.fontSize) item.fontSize = Math.min(500, Math.max(6, item.fontSize * scale));
    if (item.strokeWidth) item.strokeWidth *= scale;
    if (card.rotation) item.rotation = card.rotation;
  }
}

// DOM-free chart generation for the editor and local scripting tools.
export function chartItems(spec, previousItems = []) {
  const { type, color } = spec;
  const title = String(spec.title ?? '').trim();
  if (!title || title.length > 48) throw new Error('Choose a chart title of up to 48 characters.');
  if (!Object.hasOwn(kinds, type)) throw new Error('Choose a chart type.');
  if (typeof color !== 'string' || !/^#[a-f0-9]{6}$/i.test(color)) throw new Error('Choose a chart color.');
  const rows = validateRows(spec.rows);
  const previous = partsByRole(previousItems);
  const groupId = previous.get('card')?.groupId || makeId('chart');
  const items = [];
  function add(role, kind, x, y, w, h, color, props = {}) {
    const old = previous.get(role);
    const item = newItem(kind, { x, y, w, h, color, groupId, ...props,
      runs: old?.text === props.text ? old?.runs : undefined,
      jumpId: old?.jumpId, href: old?.href, opacity: old?.opacity, locked: old?.locked });
    item.id = old?.id ?? makeId('plot-' + role);
    items.push(item);
  }
  function text(role, value, x, y, w, h, size, weight, align = 'left', color = ink, lines = 1) {
    const label = String(value);
    add(role, 'text', x, y, w, h, color, { text: label, fontSize: fitText(label, size, w, lines),
      weight, align, lineHeight: 1.1, valign: 'middle' });
  }
  add('card', 'shape', 0, 0, 800, 450, '#ffffff', { text: kinds[type] + ' chart' });
  add('accent', 'circle', 37, 46, 18, 18, color);
  text('title', title, 69, 26, 696, 56, 34, 760);

  const values = rows.map(row => row.value);
  const count = rows.length;
  if (type === 'donut') {
    const total = values.reduce((sum, value) => sum + value, 0);
    if (!total || values.some(value => value < 0)) throw new Error('Use a positive total and no negative values for a donut.');
    const palette = donutColors(color);
    add('ring', 'image', 37, 106, 300, 300, '#ffffff', { text: 'Donut chart', src: donutImage(rows, palette, total) });
    text('total', Number(total.toFixed(4)), 98, 224, 178, 42, 34, 760, 'center');
    text('caption', 'Total', 108, 267, 158, 26, 18, 560, 'center', muted);
    const gap = Math.min(56, 315 / count);
    rows.forEach(({ label, value }, i) => {
      const y = 256 + (i - (count - 1) / 2) * gap;
      add('mark' + i, 'circle', 392, y - 7, 14, 14, palette[i]);
      text('label' + i, label, 418, y - 14, 192, 28, 20, 550);
      text('value' + i, value, 614, y - 14, 151, 28, 21, 720, 'right');
    });
  } else {
    const bottom = Math.min(...values, 0);
    const top = Math.max(...values, 0) || (bottom === 0 ? 1 : 0);
    const yAt = value => 352 - (value - bottom) / (top - bottom) * 222;
    const axis = yAt(0);
    const stride = 730 / count;
    const center = i => 35 + (i + .5) * stride;
    for (let i = 0; i <= 4; i++) {
      const y = 130 + i * 55.5;
      if (Math.abs(axis - y) > 5) add('guide' + i, 'line', 35, y, 730, 1.5, '#ebeaf4');
    }
    add('axis', 'line', 35, axis - 1, 730, 2, '#c7c6db');
    if (type === 'line') {
      for (let i = 1; i < count; i++) {
        const a = yAt(values[i - 1]), b = yAt(values[i]);
        add('segment' + i, 'drawing', center(i - 1) - 2, Math.min(a, b) - 2, stride + 4, Math.abs(a - b) + 4,
          color, { variant: 'pen', strokeWidth: 4, ink: a <= b ? '0,0 100,100' : '0,100 100,0' });
      }
    }
    rows.forEach(({ label, value }, i) => {
      const x = center(i), y = yAt(value);
      if (type === 'bar') {
        const width = Math.min(104, stride * .63);
        add('mark' + i, 'shape', x - width / 2, Math.min(y, axis), width, Math.max(1, Math.abs(y - axis)),
          value === 0 ? '#c7c6db' : color);
      } else {
        add('mark' + i, 'circle', x - 8, y - 8, 16, 16, color);
      }
      const left = x - stride / 2 + 2;
      const below = type === 'bar' ? value < 0 : value < ((values[i - 1] ?? value) + (values[i + 1] ?? value)) / 2;
      text('value' + i, value, left, y + (below ? 8 : -40), stride - 4, 30, 21, 740, 'center');
      text('label' + i, label, left, 391, stride - 4, 42, 18, 560, 'center', muted, 1.8);
    });
  }
  fitToCard(items, previous);
  return items;
}

const chartIcons = {
  bar: '<rect x="3" y="12" width="4" height="9" rx="1"/><rect x="10" y="3" width="4" height="18" rx="1"/><rect x="17" y="8" width="4" height="13" rx="1"/>',
  line: '<path d="M3 4v16h18M6 14l5-6 4 4 6-8"/>',
  donut: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><path d="M12 3v5M16 12h5"/>',
};

function checkReferences(deck, previous, items) {
  const remove = new Set(previous.map(item => item.id));
  for (const item of items) remove.delete(item.id);
  if (!remove.size) return;
  for (const stop of storySteps(deck)) {
    if (remove.has(stop.target.itemId) || [...stop.effects, ...stop.visibility].some(entry => remove.has(entry.itemId))) {
      throw new Error('A story stop or animation uses a chart part that would disappear. Adjust it first.');
    }
  }
}

export function setupCharts({ getDeck, notify, itemMarkup, insertChart, updateChart }) {
  const dialog = document.createElement('dialog');
  dialog.id = 'chart-dialog';
  dialog.setAttribute('aria-labelledby', 'chart-heading');
  dialog.innerHTML = `
    <form id="chart-form">
      <header>
        <svg class="icon"><use href="#i-chart"/></svg>
        <h2 id="chart-heading">Insert chart</h2>
        <button type="button" class="icon-button" id="chart-close" aria-label="Close chart editor"><svg class="icon"><use href="#i-close"/></svg></button>
      </header>
      <div class="chart-workshop">
        <div class="chart-design">
          <div class="chart-options" role="group" aria-label="Chart type">
            ${Object.entries(kinds).map(([type, name]) =>
              `<button type="button" data-chart-type="${type}"><svg class="icon" viewBox="0 0 24 24">${chartIcons[type]}</svg>${name}</button>`).join('')}
          </div>
          <div id="chart-screen" aria-label="Chart preview" role="img"><div id="chart-preview" aria-hidden="true" inert></div></div>
          <div id="chart-colors" role="group" aria-label="Accent color">
            <span>Color</span>
            ${colors.map((color, i) => `<button type="button" data-chart-color="${color}" style="--swatch:${color}"
              aria-label="${['Violet','Blue','Teal','Rose','Orange'][i]}"></button>`).join('')}
            <label class="chart-color-field" title="Custom color"><input id="chart-color" type="color" aria-label="Custom color"></label>
          </div>
        </div>
        <div class="chart-editor">
          <label class="chart-field">Chart title<input id="chart-title" maxlength="48" autocomplete="off"></label>
          <div class="chart-data-heading"><h3>Data</h3>
            <input id="chart-file" type="file" accept=".csv,.tsv,text/csv,text/tab-separated-values" hidden>
            <button type="button" id="chart-import" title="Import CSV or TSV">Import CSV</button>
            <button type="button" id="chart-paste" aria-controls="chart-paste-panel" aria-expanded="false">Paste table</button>
          </div>
          <div id="chart-paste-panel" hidden>
            <label for="chart-table">Paste two columns from a spreadsheet or CSV.</label>
            <textarea id="chart-table" rows="7" placeholder="Label,Value&#10;Mon,48&#10;Tue,27&#10;Wed,63" maxlength="10000" spellcheck="false"></textarea>
            <button type="button" id="chart-apply">Use table</button>
          </div>
          <div id="chart-grid">
            <div class="chart-row chart-columns"><span>Label</span><span>Value</span></div>
            <div id="chart-rows"></div>
            <button type="button" id="chart-add">+ Add row</button>
            <span id="chart-count"></span>
          </div>
        </div>
      </div>
      <footer>
        <p id="chart-message" role="alert"></p>
        <p id="chart-tip"></p>
        <button type="button" id="chart-cancel">Cancel</button>
        <button type="submit" id="chart-submit">Insert chart</button>
      </footer>
    </form>`;
  document.body.append(dialog);
  const el = key => dialog.querySelector('#chart-' + key);
  const rows = el('rows');
  const title = el('title');
  const color = el('color');
  const submit = el('submit');
  const message = el('message');
  const screen = el('screen');
  let project, editing, originalItems, type;

  function resizePreview() {
    el('preview').style.transform = 'scale(' + screen.clientWidth / 800 + ')';
  }
  new ResizeObserver(resizePreview).observe(screen);

  function readRows() {
    return [...rows.children].map(row => {
      const [label, value] = row.querySelectorAll('input');
      return { label: label.value, value: value.value };
    });
  }

  function preview() {
    for (const button of dialog.querySelectorAll('[data-chart-type]')) {
      button.setAttribute('aria-pressed', String(type === button.dataset.chartType));
    }
    for (const button of dialog.querySelectorAll('[data-chart-color]')) {
      button.setAttribute('aria-pressed', String(color.value === button.dataset.chartColor));
    }
    submit.disabled = true;
    try {
      const spec = { title: title.value, color: color.value, type, rows: readRows() };
      const items = chartItems(spec);
      el('preview').innerHTML = items.map(item => itemMarkup(item, false)).join('');
      screen.setAttribute('aria-label', kinds[type] + ' chart preview, ' + spec.title);
      screen.classList.remove('invalid');
      if (el('paste-panel').hidden) {
        message.textContent = '';
        submit.disabled = false;
      }
      return spec;
    } catch (error) {
      screen.classList.add('invalid');
      message.textContent = error.message;
    }
  }

  function syncRows() {
    const n = rows.children.length;
    [...rows.children].forEach((row, i) => {
      const [label, value, remove] = row.children;
      label.setAttribute('aria-label', 'Label ' + (i + 1));
      value.setAttribute('aria-label', 'Value ' + (i + 1));
      remove.setAttribute('aria-label', 'Remove row ' + (i + 1));
      remove.disabled = n === 2;
    });
    el('count').textContent = n + ' / ' + maxRows;
    el('add').disabled = n === maxRows;
    preview();
  }

  function addRow(row = { label: '', value: '' }) {
    const entry = document.createElement('div');
    entry.className = 'chart-row';
    entry.innerHTML = '<input maxlength="24" autocomplete="off" placeholder="Label"><input inputmode="decimal" maxlength="18" autocomplete="off" placeholder="0">' +
      '<button type="button" title="Remove row"><svg class="icon"><use href="#i-close"/></svg></button>';
    const [label, value, remove] = entry.children;
    label.value = row.label;
    value.value = row.value;
    remove.onclick = () => {
      const next = entry.nextElementSibling || entry.previousElementSibling;
      entry.remove();
      syncRows();
      next.firstElementChild.focus();
    };
    rows.append(entry);
    return label;
  }

  function setRows(data) {
    rows.replaceChildren();
    for (const row of data) addRow(row);
    syncRows();
  }

  function showPaste(show, data) {
    el('paste-panel').hidden = !show;
    el('grid').hidden = show;
    el('paste').textContent = show ? 'Back to rows' : 'Paste table';
    el('paste').setAttribute('aria-expanded', String(show));
    if (show) {
      message.textContent = '';
      el('table').focus();
      el('table').select();
      submit.disabled = true;
    } else if (data) setRows(data);
    else preview();
  }

  function paste(source) {
    try {
      showPaste(false, parseChartData(source));
      rows.firstElementChild.firstElementChild.focus();
    } catch (error) {
      if (el('paste-panel').hidden) {
        el('table').value = source;
        showPaste(true);
      }
      message.textContent = error.message;
    }
  }
  el('paste').onclick = () => showPaste(el('paste-panel').hidden);
  el('apply').onclick = () => paste(el('table').value);
  el('import').onclick = () => el('file').click();
  el('file').onchange = async event => {
    const [file] = event.target.files;
    event.target.value = '';
    if (!file) return;
    const session = originalItems;
    try {
      if (file.size > 40000) throw new Error();
      const source = await file.text();
      if (session === originalItems && dialog.open) paste(source);
    } catch {
      if (session === originalItems && dialog.open) {
        showPaste(true);
        message.textContent = 'Choose a small CSV or TSV file with 2 to 10 data rows.';
      }
    }
  };
  rows.addEventListener('paste', event => {
    const source = event.clipboardData?.getData('text/plain') || '';
    if (!/[\n\r\t]/.test(source.trim())) return;
    event.preventDefault();
    paste(source);
  });
  rows.oninput = title.oninput = color.oninput = preview;
  el('add').onclick = () => {
    const field = addRow();
    syncRows();
    field.focus();
  };
  for (const button of dialog.querySelectorAll('[data-chart-type]')) {
    button.onclick = () => { type = button.dataset.chartType; preview(); };
  }
  for (const button of dialog.querySelectorAll('[data-chart-color]')) {
    button.onclick = () => { color.value = button.dataset.chartColor; preview(); };
  }
  el('cancel').onclick = el('close').onclick = () => dialog.close();
  dialog.onclose = () => {
    if (dialog.open) return;
    project = editing = originalItems = undefined;
    el('preview').replaceChildren();
    rows.replaceChildren();
    el('table').value = title.value = '';
  };
  el('form').onsubmit = event => {
    event.preventDefault();
    if (submit.disabled) return;
    const spec = preview();
    if (!spec) return;
    try {
      if (project !== getDeck()) throw new Error('The deck changed. Reopen this chart to continue.');
      const items = chartItems(spec, originalItems);
      if (editing) {
        checkReferences(project, originalItems, items);
        updateChart(editing.frame, editing.groupId, items);
      } else insertChart(items, spec.title.trim());
      dialog.close();
    } catch (error) { message.textContent = error.message; }
  };

  function open(frame, groupId) {
    try {
      project = getDeck();
      editing = frame && { frame, groupId };
      originalItems = editing ? frame.items.filter(item => item.groupId === groupId) : [];
      if (originalItems.some(item => item.locked)) return notify('Unlock this chart before editing.');
      const spec = editing ? chartSpec(originalItems) : original;
      type = spec.type;
      title.value = spec.title;
      color.value = spec.color;
      el('heading').textContent = editing ? 'Edit chart' : 'Insert chart';
      submit.textContent = editing ? 'Update chart' : 'Insert chart';
      el('tip').textContent = editing ? 'Updating redraws the group in place.' : 'Adds a new frame and story stop.';
      showPaste(false, spec.rows);
      dialog.showModal();
      resizePreview();
      if (matchMedia('(min-width: 760px)').matches) {
        title.focus();
        title.select();
      } else el('close').focus({ preventScroll: true });
      dialog.querySelector('.chart-workshop').scrollTop = 0;
    } catch (error) { notify(error.message); }
  }
  return { open };
}
