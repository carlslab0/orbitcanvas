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

function validateSeries(names) {
  if (names == null) return;
  if (!Array.isArray(names) || names.length < 2 || names.length > 3) {
    throw new Error('Compare 2 or 3 series.');
  }
  const clean = names.map(name => typeof name === 'string' ? name.trim() : '');
  if (clean.some(name => !name || name.length > 16)) throw new Error('Use series names of 1 to 16 characters.');
  if (new Set(clean.map(name => name.toLowerCase())).size !== clean.length) {
    throw new Error('Give each series a different name.');
  }
  return clean;
}

function validateRows(rows, series) {
  if (!Array.isArray(rows) || rows.length < 2 || rows.length > maxRows) {
    throw new Error('Use 2 to ' + maxRows + ' rows of data.');
  }
  return rows.map((row, i) => {
    const label = String(row?.label ?? '').trim();
    if (!label || label.length > 24) throw new Error('Give row ' + (i + 1) + ' a label of up to 24 characters.');
    const values = series ? row.value : [row.value];
    if (!Array.isArray(values) || values.length !== (series?.length ?? 1) || values.some(Array.isArray)) {
      throw new Error('Enter one value per series on row ' + (i + 1) + '.');
    }
    const numbers = values.map(numeric);
    const bad = numbers.indexOf(null);
    if (bad !== -1) {
      const field = series ? ' for ' + series[bad] : '';
      throw new Error('Enter a number on row ' + (i + 1) + field + ' with up to 9 digits and 4 decimal places.');
    }
    return { label, value: series ? numbers : numbers[0] };
  });
}

// Read one spreadsheet record, respecting quoted separators and doubled quotes.
// The editor uses single-line labels. Reject incomplete or multiline fields.
function tableLine(line, separator, number) {
  const cells = [];
  let field = '', quoted = false, closed = false;
  const error = () => new Error('Check the quotation marks on line ' + number + '.');
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quoted) {
      if (c !== '"') field += c;
      else if (line[i + 1] === '"') { field += '"'; i++; }
      else { quoted = false; closed = true; }
    } else if (c === separator) {
      cells.push(field.trim());
      field = '';
      closed = false;
    } else if (c === '"') {
      if (closed || field.trim()) throw error();
      quoted = true;
    } else {
      if (closed && c.trim()) throw error();
      field += c;
    }
  }
  if (quoted) throw error();
  cells.push(field.trim());
  return cells;
}

// Clipboard tables, comma-separated CSV and semicolon CSV with decimal commas.
// A header supplies the legend. Without one, name series in column order.
export function parseChartTable(source) {
  if (typeof source !== 'string' || source.length > 10000) throw new Error('Paste a smaller table with 2 to 4 columns.');
  const lines = source.replace(/^\uFEFF/, '').split(/\r\n?|\n/).filter(line => line.trim());
  const first = (lines[0] ?? '').replace(/"(?:[^"]|"")*"/g, '');
  const separator = ['\t', ';', ','].find(c => first.includes(c));
  if (!separator) throw new Error('Separate labels and values with commas, semicolons or tabs.');
  const table = lines.map((line, i) => tableLine(line, separator, i + 1));
  const [label, ...head] = table[0];
  const count = head.length;
  if (count < 1 || count > 3) throw new Error('Use one label column and up to 3 value columns.');
  if (table.some(row => row.length !== count + 1)) throw new Error('Use the same number of columns on each line.');
  const known = /^(label|name|category|day|month|year|period|week|quarter|date|product|region)?$/i.test(label);
  const named = head.every(value => /^[\p{L}_]/u.test(value));
  const heading = (named && (count > 1 || known || /^(value|number|amount|total|count|quantity|sales|visitors)$/i.test(head[0]))) ||
    (count > 1 && known && head.every(value => /^\d{4}$/.test(value)));
  if (heading) table.shift();
  const series = count > 1 ? validateSeries(heading ? head : head.map((_, i) => 'Series ' + (i + 1))) : undefined;
  const rows = validateRows(table.map(([label, ...values]) => ({ label, value: series ? values : values[0] })), series);
  return series ? { series, rows } : { rows };
}

export function parseChartData(source) {
  return parseChartTable(source).rows;
}

function partsByRole(items) {
  const map = new Map();
  for (const item of items) {
    const key = /^plot-(card|accent|title|ring|total|caption|axis|rule|zero|(?:guide|tick)[0-4]|(?:series|key)[0-2]|label\d|(?:value|mark|segment)[12]?\d)-/.exec(item.id)?.[1];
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
  const spec = { type, title: parts.get('title').text, color: parts.get('accent').color, rows: [] };
  const names = [0, 1, 2].map(i => parts.get('series' + i)?.text);
  const count = names[2] != null || parts.has('value20') ? 3 :
    names[0] != null || names[1] != null || parts.has('value10') ? 2 : 1;
  if (count > 1) {
    spec.series = names.slice(0, count);
    if (spec.series.includes(undefined)) throw new Error('Undo the removed chart legend before editing the data.');
  }
  for (let i = 0; i < maxRows; i++) {
    const label = parts.get('label' + i);
    const values = Array.from({ length: count }, (_, j) => parts.get('value' + (j * maxRows + i)));
    if (label || values.some(Boolean) || parts.has('mark' + i)) {
      if (i !== spec.rows.length || !label || values.includes(undefined)) throw new Error('Undo the removed chart row before editing the data.');
      const numbers = values.map(item => numeric(item.text) ?? item.text);
      spec.rows.push({ label: label.text, value: count > 1 ? numbers : numbers[0] });
    }
  }
  return spec;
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

function comparisonColors(accent) {
  const distance = swatch => Math.hypot(...[1, 3, 5].map(i =>
    parseInt(accent.slice(i, i + 2), 16) - parseInt(swatch.slice(i, i + 2), 16)));
  const choices = ['#129781', '#e6792b', '#5743cf'];
  return [accent, ...choices.sort((a, b) => distance(b) - distance(a))];
}

function lineSegments(add, values, yAt, center, offset, color) {
  for (let i = 1; i < values.length; i++) {
    const a = yAt(values[i - 1]), b = yAt(values[i]);
    add('segment' + (offset + i), 'drawing', center(i - 1) - 2, Math.min(a, b) - 2,
      center(i) - center(i - 1) + 4, Math.abs(a - b) + 4, color,
      { variant: 'pen', strokeWidth: 4, ink: a <= b ? '0,0 100,100' : '0,100 100,0' });
  }
}

// A compact data table doubles as a legend. Values stay readable when lines
// cross or two bars have the same height. Its columns align to category centers.
function comparisonPlot({ add, text, rows, series, type, color }) {
  const palette = comparisonColors(color);
  const values = rows.flatMap(row => row.value);
  const bottom = Math.min(...values, 0), top = Math.max(...values, 0) || (bottom ? 0 : 1);
  const left = 150, width = 615, start = 100, end = 288 + (3 - series.length) * 29;
  const stride = width / rows.length;
  const center = i => left + (i + .5) * stride;
  const yAt = value => end - (value - bottom) / (top - bottom) * (end - start);
  const axis = yAt(0);
  for (let i = 0; i <= 4; i++) {
    const value = top - (top - bottom) * i / 4;
    const y = yAt(value);
    if (Math.abs(axis - y) < 20) continue;
    add('guide' + i, 'line', left, y, width, 1, '#e8e8f4');
    text('tick' + i, Number(value.toFixed(6)), 34, y - 10, left - 48, 20, 14, 500, 'right', muted);
  }
  add('axis', 'line', left, axis - 1, width, 2, '#c7c6db');
  text('zero', 0, 34, axis - 10, left - 48, 20, 14, 600, 'right', muted);

  rows.forEach(({ label }, i) => {
    text('label' + i, label, center(i) - stride / 2 + 2, end + 5, stride - 4, 38, 16, 650, 'center', muted, 1.8);
  });
  add('rule', 'line', 35, end + 46, 730, 1.5, '#e8e8f4');
  const gap = Math.min(5, stride * .045);
  const barW = Math.min(74, (stride * .76 - gap * (series.length - 1)) / series.length);
  series.forEach((name, j) => {
    const shade = palette[j];
    const y = end + 51 + 29 * j;
    add('key' + j, 'circle', 35, y + 7, 12, 12, shade);
    text('series' + j, name, 56, y, left - 60, 26, 16, 650);
    // Reserve ten slots per series. The first retains legacy single-series IDs.
    const offset = j * maxRows;
    if (type === 'line') lineSegments(add, rows.map(row => row.value[j]), yAt, center, offset, shade);
    rows.forEach(({ value }, i) => {
      const x = center(i), markY = yAt(value[j]);
      if (type === 'bar') {
        const barX = x + (j - (series.length - 1) / 2) * (barW + gap) - barW / 2;
        add('mark' + (offset + i), 'shape', barX, Math.min(markY, axis), barW,
          Math.max(1, Math.abs(axis - markY)), value[j] === 0 ? '#c7c6db' : shade);
      } else {
        add('mark' + (offset + i), 'circle', x - 6, markY - 6, 12, 12, shade);
      }
      text('value' + (offset + i), value[j], x - stride / 2 + 2, y, stride - 4, 26, 17, 600, 'center');
    });
  });
}

// DOM-free chart generation for the editor and local scripting tools.
export function chartItems(spec, previousItems = []) {
  const { type, color } = spec;
  const title = String(spec.title ?? '').trim();
  if (!title || title.length > 48) throw new Error('Choose a chart title of up to 48 characters.');
  if (!Object.hasOwn(kinds, type)) throw new Error('Choose a chart type.');
  if (typeof color !== 'string' || !/^#[a-f0-9]{6}$/i.test(color)) throw new Error('Choose a chart color.');
  const series = validateSeries(spec.series);
  if (series && type === 'donut') throw new Error('Donuts use one series. Choose Bar or Line to compare series.');
  const rows = validateRows(spec.rows, series);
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
  if (series) {
    comparisonPlot({ add, text, rows, series, type, color });
  } else if (type === 'donut') {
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
    if (type === 'line') lineSegments(add, values, yAt, center, 0, color);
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
            <label for="chart-table">Paste labels and 1–3 value columns. Add a header row to name each series.</label>
            <textarea id="chart-table" rows="7" placeholder="Day,East,West&#10;Mon,48,30&#10;Tue,27,42&#10;Wed,63,51" maxlength="10000" spellcheck="false"></textarea>
            <button type="button" id="chart-apply">Use table</button>
          </div>
          <div id="chart-grid">
            <div id="chart-columns" class="chart-row chart-columns"></div>
            <div id="chart-rows"></div>
            <div class="chart-additions">
              <button type="button" id="chart-add">+ Add row</button>
              <button type="button" id="chart-series-add">+ Add series</button>
              <span id="chart-count"></span>
            </div>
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
  const columns = el('columns');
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

  function readSeries() {
    return [...columns.querySelectorAll('input')].map(input => input.value);
  }

  function readRows() {
    return [...rows.children].map(row => {
      const [label, ...values] = row.querySelectorAll('input');
      return { label: label.value, value: values.length === 1 ? values[0].value : values.map(field => field.value) };
    });
  }

  function preview() {
    for (const button of dialog.querySelectorAll('[data-chart-type]')) {
      button.setAttribute('aria-pressed', String(type === button.dataset.chartType));
    }
    for (const button of dialog.querySelectorAll('[data-chart-color]')) {
      button.setAttribute('aria-pressed', String(color.value === button.dataset.chartColor));
    }
    const palette = comparisonColors(color.value);
    [...columns.querySelectorAll('.chart-series > span')].forEach((dot, i) => dot.style.backgroundColor = palette[i]);
    submit.disabled = true;
    try {
      const spec = { title: title.value, color: color.value, type, rows: readRows() };
      const names = readSeries();
      if (names.length) spec.series = names;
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
      const [label, ...values] = row.querySelectorAll('input');
      const remove = row.lastElementChild;
      label.setAttribute('aria-label', 'Label ' + (i + 1));
      values.forEach((value, j) => {
        value.setAttribute('aria-label', values.length === 1 ? 'Value ' + (i + 1) :
          'Series ' + (j + 1) + ', row ' + (i + 1));
      });
      remove.setAttribute('aria-label', 'Remove row ' + (i + 1));
      remove.disabled = n === 2;
    });
    el('count').textContent = n + ' / ' + maxRows;
    el('add').disabled = n === maxRows;
    el('series-add').disabled = readSeries().length === 3;
    preview();
  }

  function addRow(row) {
    const entry = document.createElement('div');
    entry.className = 'chart-row';
    const values = row ? [row.value].flat() : Array(readSeries().length || 1).fill('');
    entry.innerHTML = '<input maxlength="24" autocomplete="off" placeholder="Label">' +
      '<input inputmode="decimal" maxlength="18" autocomplete="off" placeholder="0">'.repeat(values.length) +
      '<button type="button" title="Remove row"><svg class="icon"><use href="#i-close"/></svg></button>';
    const [label, ...inputs] = entry.querySelectorAll('input');
    label.value = row?.label ?? '';
    inputs.forEach((field, j) => { field.value = values[j]; });
    entry.lastElementChild.onclick = () => {
      const next = entry.nextElementSibling || entry.previousElementSibling;
      entry.remove();
      syncRows();
      next.firstElementChild.focus();
    };
    rows.append(entry);
    return label;
  }

  function setRows(data) {
    const series = data.series || [];
    el('grid').dataset.series = series.length || 1;
    columns.innerHTML = '<span>Label</span>' + (series.length ? '' : '<span>Value</span>');
    series.forEach((name, j) => {
      const column = document.createElement('div');
      column.className = 'chart-series';
      column.innerHTML = '<span aria-hidden="true"></span>' +
        '<button type="button" title="Remove series" aria-label="Remove series ' + (j + 1) + '">' +
        '<svg class="icon"><use href="#i-close"/></svg></button>' +
        '<input maxlength="16" autocomplete="off" aria-label="Series ' + (j + 1) + ' name">';
      column.querySelector('input').value = name;
      column.querySelector('button').onclick = () => changeSeries(j);
      columns.append(column);
    });
    rows.replaceChildren();
    for (const row of data.rows) addRow(row);
    syncRows();
  }

  function changeSeries(removeIndex) {
    const names = readSeries();
    const adding = removeIndex == null;
    if (adding) {
      if (!names.length) names.push('Series 1');
      const taken = new Set(names.map(name => name.trim().toLowerCase()));
      let next = names.length + 1;
      while (taken.has('series ' + next)) next++;
      names.push('Series ' + next);
      if (type === 'donut') type = 'bar';
    } else names.splice(removeIndex, 1);
    const data = readRows().map(({ label, value }) => {
      const values = [value].flat();
      if (adding) values.push(0);
      else values.splice(removeIndex, 1);
      return { label, value: names.length === 1 ? values[0] : values };
    });
    setRows({ rows: data, series: names.length > 1 ? names : undefined });
    const field = adding ? columns.lastElementChild.querySelector('input') : el('series-add');
    field.focus();
    if (adding) field.select();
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
      const table = parseChartTable(source);
      if (table.series && type === 'donut') type = 'bar';
      showPaste(false, table);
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
  el('grid').addEventListener('paste', event => {
    const source = event.clipboardData?.getData('text/plain') || '';
    if (!/[\n\r\t]/.test(source.trim())) return;
    event.preventDefault();
    paste(source);
  });
  el('grid').oninput = title.oninput = color.oninput = preview;
  el('series-add').onclick = () => changeSeries();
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
    columns.replaceChildren();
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
      showPaste(false, spec);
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
