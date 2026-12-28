import { t } from '../i18n/index.js';
import { headingObjects, normalizeHeading, FONT_FAMILIES } from '../core/model.js';
import { inheritedHeading } from './layouts.js';

const fields = ['eyebrow','title','subtitle'];
const names = { title:'Title', subtitle:'Subtitle', eyebrow:'Small heading' };
export { names as headingNames };
const classes = { title:'frame-title', subtitle:'frame-subtitle', eyebrow:'frame-kicker' };
const tags = { title:'h2', subtitle:'p', eyebrow:'span' };

// All dynamic values are bounded numbers, hex colors or known choices.
function headingStyle(value) {
  const s = normalizeHeading(value);
  let css = '';
  if (s.x != null) css += 'left:' + s.x + '%;';
  if (s.y != null) css += 'top:' + s.y + '%;bottom:auto;';
  if (s.width != null) css += 'max-width:none;width:' + s.width + '%;';
  if (s.size != null) css += 'font-size:' + s.size + 'px;';
  if (s.fontFamily) css += 'font-family:' + s.fontFamily + ';letter-spacing:normal;line-height:1.15;';
  if (s.align) css += 'text-align:' + s.align + ';';
  if (s.color) css += 'color:' + s.color + ';';
  if (s.bold != null) css += 'font-weight:' + (s.bold ? '750' : '400') + ';';
  if (s.italic && !s.fontFamily) css += 'line-height:1.15;';
  if (s.italic != null) css += 'font-style:' + (s.italic ? 'italic' : 'normal') + ';';
  return css;
}

export function headingMarkup(frame, escapeHtml, selectedId) {
  return headingObjects(frame).map(({ field, role, id, text }) => {
    if (!text && field !== 'title') return '';
    const tag = tags[field];
    const style = headingStyle({...inheritedHeading(frame,field), ...frame.headings?.[field]});
    return '<'+tag+' class="' + classes[field] + (selectedId === id ? ' selected' : '') +
      '" data-heading="' + field + '" data-heading-id="' + escapeHtml(id) +
      '" data-heading-role="' + role + '" dir="auto" style="' + style + '">' + escapeHtml(text) + '</'+tag+'>';
  }).join('');
}

// Plain text only. Keep the actual heading as the positioning container,
// including its bottom anchor, even when the editor needs another line.
export function editHeadingText(node, heading, preview, finish) {
  const input = document.createElement('textarea');
  input.id = 'inline-heading';
  input.dir = 'auto';
  input.setAttribute('aria-label', (t('Edit') + ' ') + t(names[heading.field]).toLowerCase());
  input.maxLength = heading.field === 'subtitle' ? 500 : 160;
  input.value = heading.text;
  input.rows = 1;
  const width = node.offsetWidth;
  if (width) node.style.width = width + 'px';
  let cancelled = false;
  function fit() {
    input.style.height = 'auto';
    input.style.height = input.scrollHeight + 'px';
  }
  input.onpointerdown = event => event.stopPropagation();
  input.oninput = () => { fit(); preview(input); };
  input.onkeydown = event => {
    event.stopPropagation();
    if (event.isComposing || event.keyCode === 229) return;
    if (event.key === 'Escape' || event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      cancelled = event.key === 'Escape';
      input.blur();
    }
  };
  input.onblur = () => finish(cancelled ? heading.text : input.value);
  node.replaceChildren(input);
  fit();
  input.focus({ preventScroll: true });
  input.select();
}

export function headingInspector({ inspector, frame, heading, node, mutate, edit, style }) {
  const { field } = heading;
  const current = frame.headings?.[field] || {};
  const css = node && getComputedStyle(node);
  inspector.innerHTML = `<div class="field-group">
    <h3>${t(names[field])}</h3>
    <label class="field-label"><span>${t('Text')}</span><textarea rows="2" id="heading-text"></textarea></label>
    <button class="secondary-button" id="heading-inline">${t('Edit on canvas')}</button>
    <div class="hd-type">
      <label class="field-label">${t('Font')}<select id="heading-font"><option value="">${t('Theme font')}</option></select></label>
      <label class="field-label">${t('Size')}<input id="heading-size" type="number" min="6" max="480"></label>
    </div>
    <div class="heading-format">
      <button class="secondary-button" id="heading-bold" aria-label="${t('Bold')}"><b>B</b></button>
      <button class="secondary-button" id="heading-italic" aria-label="${t('Italic')}"><i>I</i></button>
      <input type="color" id="heading-color" aria-label="${t('Heading color')}">
      <select id="heading-align" aria-label="${t('Text alignment')}">
        <option value="left">${t('Left')}</option><option value="center">${t('Center')}</option><option value="right">${t('Right')}</option>
      </select>
    </div>
    <button class="secondary-button" id="edit-headings">${t('Move and style headings')}</button>
    <button class="secondary-button" id="heading-reset">${t('Reset style')}</button>
  </div>`;
  const el = key => inspector.querySelector('#heading-' + key);
  const patch = (change, key) => {
    const value = normalizeHeading(change && { ...current, ...change });
    mutate(() => {
      if (Object.keys(value).length) (frame.headings ??= {})[field] = value;
      else if (frame.headings) {
        delete frame.headings[field];
        if (!Object.keys(frame.headings).length) delete frame.headings;
      }
    });
    el(key)?.focus({ preventScroll: true });
  };
  el('text').maxLength = field === 'subtitle' ? 500 : 160;
  el('inline').onclick = edit;
  inspector.querySelector('#edit-headings').onclick = style;
  for (const font of FONT_FAMILIES) el('font').add(new Option(font, font));
  el('font').value = current.fontFamily || '';
  el('font').onchange = e => patch({ fontFamily: e.target.value }, 'font');
  el('size').value = current.size ?? (css ? Math.round(parseFloat(css.fontSize)) : '');
  el('size').onchange = e => patch({ size: e.target.valueAsNumber }, 'size');
  el('align').value = current.align || inheritedHeading(frame,field).align || 'left';
  if (frame.layout) el('font').options[0].text = t('Layout font');
  el('align').onchange = e => patch({ align: e.target.value }, 'align');
  const rgb = css?.color.match(/\d+/g);
  if (rgb?.length >= 3) el('color').value = '#' + rgb.slice(0,3).map(v => Number(v).toString(16).padStart(2,'0')).join('');
  el('color').onchange = e => patch({ color: e.target.value }, 'color');
  for (const key of ['bold', 'italic']) {
    const active = current[key] ?? (key === 'bold' ? Number(css?.fontWeight) >= 600 : css?.fontStyle === 'italic');
    el(key).setAttribute('aria-pressed', active);
    el(key).onclick = () => patch({ [key]: !active }, key);
  }
  el('reset').onclick = () => patch(null, 'reset');
}

function headingDialog(icon) {
  const dialog = document.createElement('dialog');
  dialog.className = 'utility-dialog';
  dialog.id = 'headings-dialog';
  dialog.setAttribute('aria-labelledby','headings-title');
  dialog.innerHTML = `
    <div class="dialog-heading">
      <h2 id="headings-title">${icon('text')} ${t('Frame headings')}</h2>
      <button id="headings-close" class="icon-button" aria-label="${t('Close headings')}">${icon('close')}</button>
    </div>
    <div class="hd-body">
      <div class="hd-stage">
        <div id="headings-preview" aria-hidden="true"></div>
        <p>${t('Drag any heading to move it. Use the fields to fine-tune its position.')}</p>
      </div>
      <section class="hd-controls" aria-label="${t('Heading settings')}">
        <div class="hd-fields" role="group" aria-label="${t('Choose text')}">
          ${['title','subtitle','eyebrow'].map(id=>'<button data-hd-field="'+id+'">'+t(names[id])+'</button>').join('')}
        </div>
        <label><span id="headings-current">${t('Title')}</span>
          <textarea id="headings-text" rows="2"></textarea>
        </label>
        <div class="hd-type">
          <label>${t('Font')}<select id="headings-font"><option value="">${t('Theme font')}</option></select></label>
          <label>${t('Size')}<input type="number" id="headings-size" min="6" max="480"></label>
        </div>
        <div class="hd-tools">
          <button id="headings-bold" aria-label="${t('Bold')}" title="${t('Bold')}"><b>B</b></button>
          <button id="headings-italic" aria-label="${t('Italic')}" title="${t('Italic')}"><i>I</i></button>
          <select id="headings-align" aria-label="${t('Text alignment')}">
            <option value="left">${t('Left')}</option><option value="center">${t('Center')}</option><option value="right">${t('Right')}</option>
          </select>
          <input id="headings-color" type="color" aria-label="${t('Heading color')}" title="${t('Heading color')}">
          <button id="headings-auto" title="${t('Restore theme color')}">${t('Auto')}</button>
        </div>
        <div class="hd-geometry">
          <label>${t('Left %')}<input id="headings-x" type="number" min="0" max="98"></label>
          <label>${t('Top %')}<input id="headings-y" type="number" min="0" max="98"></label>
          <label>${t('Width %')}<input id="headings-width" type="number" min="2" max="100"></label>
        </div>
        <p id="headings-warning" role="status"></p>
      </section>
    </div>
    <footer><button id="headings-reset">${icon('undo')} ${t('Reset style')}</button>
      <button id="headings-cancel">${t('Cancel')}</button><button id="headings-apply">${t('Apply')}</button>
    </footer>`;
  return dialog;
}

export function editHeadings({ source, frame, field='title', icon, apply }) {
  if (document.getElementById('headings-dialog')) return;
  const dialog = headingDialog(icon);
  const el = key => dialog.querySelector('#headings-' + key);
  const preview = el('preview'), text = el('text');
  const draft = {title:frame.title, subtitle:frame.subtitle, eyebrow:frame.eyebrow || '',
    headings:structuredClone(frame.headings || {})};
  const copy = source.cloneNode(true);
  copy.classList.remove('selected','path-picked','overview-member');
  copy.style.left = copy.style.top = '0';
  copy.style.transformOrigin = '0 0';
  copy.querySelectorAll('.frame-index,.resize-handle,.transform-controls,button,input,textarea').forEach(node=>node.remove());
  copy.querySelectorAll('a,[tabindex]').forEach(node=>node.tabIndex=-1);
  const content = copy.querySelector('.frame-content');
  const nodes = {};
  for (const key of fields) {
    const node = content.querySelector('[data-heading="'+key+'"]') || document.createElement(tags[key]);
    node.dataset.heading = key;
    node.className = classes[key];
    if (!node.parentNode) content.append(node);
    nodes[key] = node;
  }
  preview.append(copy);
  for (const font of FONT_FAMILIES) el('font').add(new Option(font,font));
  const buttons = dialog.querySelectorAll('[data-hd-field]');
  let drag;
  const fit = () => {
    const scale = Math.min(preview.clientWidth/frame.w, preview.clientHeight/frame.h);
    copy.style.left = (preview.clientWidth - frame.w*scale)/2 + 'px';
    copy.style.top = (preview.clientHeight - frame.h*scale)/2 + 'px';
    copy.style.transform = 'scale(' + scale + ')';
    copy.style.setProperty('--hd-line', (2/Math.max(.001,scale)) + 'px');
  };

  function update() {
    for (const key of fields) {
      const node = nodes[key];
      node.textContent = draft[key];
      node.hidden = !draft[key];
      node.style.cssText = headingStyle({...inheritedHeading(frame,key), ...draft.headings[key]});
      node.classList.toggle('hd-chosen',key === field);
    }
    const node = nodes[field];
    const rect = content.getBoundingClientRect();
    const box = node.getBoundingClientRect();
    const line = parseFloat(getComputedStyle(node).lineHeight) || 0;
    const clipped = box.left < rect.left-1 || box.right > rect.right+1 || box.top < rect.top-1 ||
      box.bottom > rect.bottom+1 || node.scrollHeight > node.clientHeight+Math.max(1,line*.33);
    el('warning').textContent = draft[field] && clipped ? t('Some text is clipped. Adjust the size, width or position.') : '';
  }

  function positions() {
    const node = nodes[field], value = draft.headings[field] || {};
    const defaults = { x:node.hidden ? 7 : Math.round(node.offsetLeft/content.clientWidth*100),
      y:node.hidden ? {title:27,subtitle:78,eyebrow:12}[field] : Math.round(node.offsetTop/content.clientHeight*100),
      width:node.hidden ? 86 : Math.round(node.offsetWidth/content.clientWidth*100) };
    for (const key of ['x','y','width']) {
      if (el(key) !== document.activeElement) el(key).value = value[key] ?? defaults[key];
    }
  }

  function controls() {
    const style = getComputedStyle(nodes[field]);
    el('font').value = draft.headings[field]?.fontFamily || '';
    if (frame.layout) el('font').options[0].text = t('Layout font');
    el('size').value = Math.round(parseFloat(style.fontSize));
    el('bold').setAttribute('aria-pressed', Number(style.fontWeight)>=600);
    el('italic').setAttribute('aria-pressed', style.fontStyle==='italic');
    el('align').value = ['center','right'].includes(style.textAlign) ? style.textAlign : 'left';
    const rgb = style.color.match(/\d+/g);
    if (rgb?.length>=3) el('color').value = '#' + rgb.slice(0,3).map(v=>Number(v).toString(16).padStart(2,'0')).join('');
    el('auto').setAttribute('aria-pressed',!draft.headings[field]?.color);
    positions();
  }

  function choose(key) {
    field = key;
    for (const button of buttons) button.setAttribute('aria-pressed',button.dataset.hdField===field);
    el('current').textContent = t(names[field]);
    text.maxLength = field === 'subtitle' ? 500 : 160;
    text.value = draft[field];
    update();
    controls();
  }

  function patch(changes) {
    const value = normalizeHeading({...draft.headings[field],...changes});
    if (Object.keys(value).length) draft.headings[field] = value;
    else delete draft.headings[field];
    update();
  }

  for (const button of buttons) button.onclick = () => choose(button.dataset.hdField);
  text.oninput = () => { draft[field] = text.value; update(); positions(); };
  for (const key of ['size','x','y','width']) {
    const input=el(key);
    input.oninput = () => {
      if (input.validity.valid && input.value !== '') {
        patch({[key]:input.valueAsNumber});
        positions();
      }
    };
    input.onchange = () => {
      patch({[key]:input.value === '' ? undefined : input.valueAsNumber});
      input.value = draft.headings[field]?.[key] ?? '';
      controls();
    };
  }
  for (const key of ['bold','italic']) el(key).onclick = () => {
    patch({[key]:el(key).getAttribute('aria-pressed')!=='true'});
    controls();
  };
  el('font').onchange = () => { patch({fontFamily:el('font').value}); controls(); };
  el('align').onchange = () => patch({align:el('align').value});
  el('color').oninput = () => { patch({color:el('color').value}); el('auto').setAttribute('aria-pressed','false'); };
  el('auto').onclick = () => { patch({color:undefined}); controls(); };
  el('reset').onclick = () => { delete draft.headings[field]; update(); controls(); };
  preview.onpointerdown = event => {
    const key = event.target.closest('[data-heading]')?.dataset.heading;
    if (!key || drag || event.button!==0) return;
    event.preventDefault();
    if (dialog.contains(document.activeElement)) document.activeElement.blur();
    choose(key);
    const rect = content.getBoundingClientRect();
    const box = nodes[key].getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    drag = { id:event.pointerId, rect, dx:event.clientX-box.left, dy:event.clientY-box.top,
      original:draft.headings[field] };
    preview.setPointerCapture(event.pointerId);
  };
  preview.onpointermove = event => {
    if (!drag || drag.id!==event.pointerId) return;
    const {rect,dx,dy}=drag;
    patch({x:(event.clientX-dx-rect.left)*100/rect.width,y:(event.clientY-dy-rect.top)*100/rect.height});
    positions();
  };
  preview.onpointerup = event => { if (drag?.id===event.pointerId) drag=undefined; };
  preview.onpointercancel = preview.onlostpointercapture = event => {
    if (drag?.id!==event.pointerId) return;
    if (drag.original) draft.headings[field]=drag.original;
    else delete draft.headings[field];
    drag=undefined;
    update();
    positions();
  };
  const observer = new ResizeObserver(fit);
  dialog.onclose = () => { observer.disconnect(); dialog.remove(); };
  el('cancel').onclick = el('close').onclick = () => dialog.close();
  el('apply').onclick = () => { dialog.close(); apply(draft); };
  document.body.append(dialog);
  dialog.showModal();
  observer.observe(preview);
  fit();
  choose(field);
  if (matchMedia('(pointer:fine)').matches) {
    text.focus({preventScroll:true});
    text.select();
  }
}
