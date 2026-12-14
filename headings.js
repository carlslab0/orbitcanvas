import { normalizeHeading, FONT_FAMILIES } from './model.js';

const fields = ['eyebrow','title','subtitle'];
const names = { title:'Title', subtitle:'Subtitle', eyebrow:'Small heading' };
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

export function headingMarkup(frame, escapeHtml) {
  return fields.map(field => {
    if (!frame[field] && field !== 'title') return '';
    const tag = tags[field];
    const style = headingStyle(frame.headings?.[field]);
    return '<'+tag+' class="' + classes[field] + '" data-heading="' + field + '" style="' +
      style + '">' + escapeHtml(frame[field] || '') + '</'+tag+'>';
  }).join('');
}

function headingDialog(icon) {
  const dialog = document.createElement('dialog');
  dialog.className = 'utility-dialog';
  dialog.id = 'headings-dialog';
  dialog.setAttribute('aria-labelledby','headings-title');
  dialog.innerHTML = `
    <div class="dialog-heading">
      <h2 id="headings-title">${icon('text')} Frame headings</h2>
      <button id="headings-close" class="icon-button" aria-label="Close headings">${icon('close')}</button>
    </div>
    <div class="hd-body">
      <div class="hd-stage">
        <div id="headings-preview" aria-hidden="true"></div>
        <p>Drag any heading to move it. Use the fields to fine-tune its position.</p>
      </div>
      <section class="hd-controls" aria-label="Heading settings">
        <div class="hd-fields" role="group" aria-label="Choose text">
          ${['title','subtitle','eyebrow'].map(id=>'<button data-hd-field="'+id+'">'+names[id]+'</button>').join('')}
        </div>
        <label><span id="headings-current">Title</span>
          <textarea id="headings-text" rows="2"></textarea>
        </label>
        <div class="hd-type">
          <label>Font<select id="headings-font"><option value="">Theme font</option></select></label>
          <label>Size<input type="number" id="headings-size" min="6" max="480"></label>
        </div>
        <div class="hd-tools">
          <button id="headings-bold" aria-label="Bold" title="Bold"><b>B</b></button>
          <button id="headings-italic" aria-label="Italic" title="Italic"><i>I</i></button>
          <select id="headings-align" aria-label="Text alignment">
            <option value="left">Left</option><option value="center">Center</option><option value="right">Right</option>
          </select>
          <input id="headings-color" type="color" aria-label="Heading color" title="Heading color">
          <button id="headings-auto" title="Restore theme color">Auto</button>
        </div>
        <div class="hd-geometry">
          <label>Left %<input id="headings-x" type="number" min="0" max="98"></label>
          <label>Top %<input id="headings-y" type="number" min="0" max="98"></label>
          <label>Width %<input id="headings-width" type="number" min="2" max="100"></label>
        </div>
        <p id="headings-warning" role="status"></p>
      </section>
    </div>
    <footer><button id="headings-reset">${icon('undo')} Reset style</button>
      <button id="headings-cancel">Cancel</button><button id="headings-apply">Apply</button>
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
      node.style.cssText = headingStyle(draft.headings[key]);
      node.classList.toggle('hd-chosen',key === field);
    }
    const node = nodes[field];
    const rect = content.getBoundingClientRect();
    const box = node.getBoundingClientRect();
    const line = parseFloat(getComputedStyle(node).lineHeight) || 0;
    const clipped = box.left < rect.left-1 || box.right > rect.right+1 || box.top < rect.top-1 ||
      box.bottom > rect.bottom+1 || node.scrollHeight > node.clientHeight+Math.max(1,line*.33);
    el('warning').textContent = draft[field] && clipped ? 'Some text is clipped. Adjust the size, width or position.' : '';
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
    el('current').textContent = names[field];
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
