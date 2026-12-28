import { t } from '../i18n/index.js';
import { adjustRuns } from '../canvas/richtext.js';

// Include rotations when framing a diagram that has already been moved or resized.
function bounds(items) {
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
  for (const {x, y, w, h, rotation = 0} of items) {
    const angle = rotation * Math.PI / 180;
    const c = Math.abs(Math.cos(angle)), s = Math.abs(Math.sin(angle));
    const dx = (w * c + h * s) / 2, dy = (w * s + h * c) / 2;
    left = Math.min(left, x + w / 2 - dx);
    top = Math.min(top, y + h / 2 - dy);
    right = Math.max(right, x + w / 2 + dx);
    bottom = Math.max(bottom, y + h / 2 + dy);
  }
  return { left, top, width: right - left, height: bottom - top };
}

// Test the actual typeset label at the diagram's own scale. Never change the
// box, other labels or poses. Restoring the original text restores its size.
function fitLabel(node, item) {
  const clipped = () => node.scrollWidth > node.clientWidth || node.scrollHeight > node.clientHeight;
  if (item.fontSize > 6 && clipped()) {
    let lo = 6, hi = Math.floor(item.fontSize);
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      node.style.fontSize = mid + 'px';
      if (clipped()) hi = mid - 1;
      else lo = mid;
    }
    item.fontSize = lo;
    node.style.fontSize = lo + 'px';
  }
}

export function editDiagram({ items, itemMarkup, apply }) {
  const parts = items.filter(item => ['text','drawing','line','circle','shape','arrow'].includes(item.type));
  if (!parts.length) return;
  const dialog = document.createElement('dialog');
  dialog.className = 'utility-dialog';
  dialog.id = 'diagram-editor';
  dialog.setAttribute('aria-labelledby', 'diagram-title');
  dialog.innerHTML = `
    <div class="dialog-heading">
      <h2 id="diagram-title">${t('Edit diagram')}</h2>
      <button class="icon-button" id="diagram-close" aria-label="${t('Close')}">
        <svg class="icon" aria-hidden="true"><use href="#i-close"/></svg>
      </button>
    </div>
    <div class="diagram-body">
      <div class="diagram-view">
        <div id="diagram-screen" aria-hidden="true"><div id="diagram-stage"></div></div>
        <div class="diagram-palette">
          <h3 id="diagram-swatches">${t('Diagram colors')}</h3>
          <div id="diagram-colors" role="group" aria-labelledby="diagram-swatches"></div>
          <p>${t('Each color changes everywhere in this diagram.')}</p>
        </div>
      </div>
      <div class="diagram-copy">
        <h3 id="diagram-text">${t('Diagram labels')}</h3>
        <p>${t('Select a label in the preview to edit it.')}</p>
        <div id="diagram-labels" role="group" aria-labelledby="diagram-text"></div>
        <label class="diagram-fit"><input type="checkbox" id="diagram-fit" checked> ${t('Fit new text to the shapes')}</label>
      </div>
    </div>
    <div class="diagram-actions">
      <button class="secondary-button" id="diagram-reset">${t('Reset')}</button>
      <span role="status"></span>
      <button class="secondary-button" id="diagram-cancel">${t('Cancel')}</button>
      <button class="primary-button" id="diagram-apply">${t('Apply')}</button>
    </div>`;
  const el = id => dialog.querySelector('#diagram-' + id);
  const stage = el('stage'), screen = el('screen'), fit = el('fit');
  const box = bounds(parts);
  stage.style.width = box.width + 'px';
  stage.style.height = box.height + 'px';
  const observer = new ResizeObserver(() => {
    const scale = Math.min(screen.clientWidth / box.width, screen.clientHeight / box.height) * .9;
    stage.style.transform = 'translate(-50%,-50%) scale(' + scale + ')';
  });

  // Keys are original colors, not the live swatches. Assigning the same
  // color to two swatches and then separating them remains reversible.
  const labels = new Map(), colors = new Map();
  const inPreview = new Map(parts.map(item => [item.id, item]));
  function addColor(color) {
    if (!color || colors.has(color)) return;
    const input = document.createElement('input');
    input.type = 'color';
    input.value = color;
    input.title = t('Color') + ' ' + color;
    input.setAttribute('aria-label', input.title);
    colors.set(color, input);
    el('colors').append(input);
  }
  for (const item of parts) {
    if (item.locked) continue;
    addColor(item.color);
    if (item.strokeWidth) addColor(item.strokeColor);
    if (item.type !== 'text') continue;
    for (const run of item.runs ?? []) addColor(run.color);
    const row = document.createElement('label');
    const number = document.createElement('span');
    number.textContent = String(labels.size + 1).padStart(2, '0');
    const field = document.createElement('textarea');
    field.rows = 1;
    field.setAttribute('aria-label', t('Label') + ' ' + (labels.size + 1));
    field.value = item.text;
    row.append(number, field);
    labels.set(item.id, field);
    el('labels').append(row);
    field.onfocus = () => highlight(field);
    field.onblur = () => highlight(null);
  }
  if (!labels.size) dialog.querySelector('.diagram-copy').hidden = true;

  let next;
  const paint = value => colors.get(value)?.value ?? value;
  function highlight(active) {
    for (const node of stage.children) {
      node.classList.toggle('editing-label', !!active && labels.get(node.dataset.itemId) === active);
    }
  }
  function render() {
    next = structuredClone(items);
    const markup = [];
    for (const item of next) {
      if (!inPreview.has(item.id)) continue;
      if (!item.locked) {
        item.color = paint(item.color);
        if (item.strokeWidth) item.strokeColor = paint(item.strokeColor);
        if (item.type === 'text') {
          const value = labels.get(item.id).value;
          const marked = item.runs?.length;
          adjustRuns(item, value);
          // The caller merges fields onto existing items. Explicitly clear lost marks.
          if (marked && !item.runs) item.runs = [];
          item.text = value;
          for (const run of item.runs ?? []) if (run.color) run.color = paint(run.color);
        }
      }
      // The app renderer escapes project text. Disable links in the preview.
      markup.push(itemMarkup({ ...item, x: item.x - box.left, y: item.y - box.top,
        href: undefined, jumpId: undefined }, false));
    }
    stage.innerHTML = markup.join('');
    const byId = new Map(next.map(item => [item.id, item]));
    let warning = false;
    for (const node of stage.children) {
      const id = node.dataset.itemId;
      const field = labels.get(id);
      if (!field) continue;
      const changed = field.value !== inPreview.get(id).text;
      if (fit.checked && changed) fitLabel(node, byId.get(id));
      const clipped = node.scrollWidth > node.clientWidth || node.scrollHeight > node.clientHeight;
      field.setAttribute('aria-invalid', String(clipped));
      warning ||= clipped;
    }
    dialog.querySelector('[role=status]').textContent = warning ? t('Clipped text') : '';
    highlight(document.activeElement);
  }
  stage.onclick = event => {
    const item = inPreview.get(event.target.closest('.frame-item')?.dataset.itemId);
    if (!item || item.locked) return;
    const field = labels.get(item.id);
    if (field) {
      field.focus();
      field.select();
    } else {
      colors.get(item.color)?.click();
    }
  };
  dialog.oninput = render;
  el('reset').onclick = () => {
    for (const [id, field] of labels) field.value = inPreview.get(id).text;
    for (const [color, input] of colors) input.value = color;
    fit.checked = true;
    render();
  };
  el('close').onclick = el('cancel').onclick = () => dialog.close();
  el('apply').onclick = () => {
    dialog.close();
    apply(next);
  };
  dialog.onkeydown = event => event.stopPropagation();
  dialog.onclose = () => {
    observer.disconnect();
    dialog.remove();
  };
  document.body.append(dialog);
  dialog.showModal();
  observer.observe(screen);
  render();
}
