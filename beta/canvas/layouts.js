import { t } from '../i18n/index.js';
import { chartItems } from './charts.js';
import { FRAME_LAYOUTS, FONT_FAMILIES, headingObjects, newItem } from '../core/model.js';

// Frame headings always keep authored overrides in frame.headings. Resolve
// the inherited geometry at render time so it scales when a frame is resized.
const columns = { cover:0, article:1, split:1, compare:2, process:3, chart:0, closing:1 };
const unit = frame => Math.min(frame.w / 560, frame.h / 320);
const points = (frame, size) => Math.min(480, Math.max(6, Math.round(unit(frame)*size)));

export function inheritedHeading(frame, field) {
  const layout = frame.layout;
  if (!layout) return {};
  const { id, color, fontFamily } = layout;
  const cover = id === 'cover';
  const narrow = id === 'split';
  const style = {
    x:7, width:narrow ? 42 : 86, align:cover ? 'center' : 'left',
    y:({ eyebrow:cover ? 15 : 5, title:cover ? 29 : 12, subtitle:cover ? 67 : 31 })[field],
    size:points(frame, ({ eyebrow:12, title:cover ? 44 : narrow ? 28 : 33, subtitle:cover ? 20 : 16 })[field]),
  };
  if (id === 'chart') Object.assign(style, {
    x:5, width:28, y:({ eyebrow:19, title:29, subtitle:57 })[field],
    size:points(frame, ({ eyebrow:11, title:25, subtitle:15 })[field]),
  });
  if (id === 'closing') Object.assign(style, {
    x:8, width:84, y:({ eyebrow:14, title:26, subtitle:50 })[field],
    size:points(frame, ({ eyebrow:12, title:42, subtitle:19 })[field]),
  });
  if (color) style.color = color;
  if (fontFamily) style.fontFamily = fontFamily;
  return style;
}

const logoOf = frame => frame?.items.find(i => i.layoutRole === 'brand' && i.locked && i.src);
export function layoutDefaults(id, frames) {
  const source = frames.find(f => f.layout?.id === id);
  const mark = logoOf(source);
  return { layout:{ id, ...source?.layout }, logo:mark && { src:mark.src, aspect:mark.w / mark.h } };
}

export function seedLayout(frame, id, layoutItems) {
  if (id === 'chart') {
    frame.eyebrow = t('Quarterly review');
    frame.title = t('Growth');
    frame.subtitle = t('What changed this quarter?');
    frame.items = chartItems({ type:'bar', title:t('Quarterly sales'), color:'#6447db',
      rows:[12, 19, 17, 26].map((value,i) => ({label:'Q'+(i+1),value})) });
  } else if (id === 'closing') {
    frame.eyebrow = t('Discussion');
    frame.title = t('Questions?');
    frame.subtitle = t('What would you like to explore?');
    frame.items = [newItem('text', {text:t('Add contact details'), layoutRole:'body'})];
  } else if (id === 'compare' || id === 'process') {
    frame.title = id === 'compare' ? t('Compare') : t('Our process');
    frame.items = layoutItems(id);
    frame.items.forEach((item, i) => { item.layoutRole = ['panel','number','body'][i%3]; });
  } else {
    frame.subtitle = t('Add a subtitle');
    if (id !== 'cover') frame.items = [newItem('text', { text:t('Add your text'), layoutRole:'body' })];
  }
  return frame;
}

function box(frame, x, y, w, h) {
  return { x:Math.round(frame.w*x/100), y:Math.round(frame.h*y/100),
    w:Math.max(1,Math.round(frame.w*w/100)), h:Math.max(1, Math.round(frame.h*h/100)) };
}

function slot(frame, role, index, numbered) {
  const { id, color, fontFamily } = frame.layout;
  if (role === 'photo') return id === 'split' && !index && box(frame,53,10,40,78);
  const n = columns[id];
  if (index >= n || (role !== 'body' && n < 2)) return;
  if (id === 'closing') return {
    ...box(frame,8,77,80,13), fontSize:points(frame,15), align:'left',
    fontFamily:fontFamily || 'system-ui', color:color || (frame.theme === 'violet' ? '#ffffff' : '#584292'),
  };
  const stride = 90/n, x = 6+stride*index;
  if (role === 'panel') return box(frame,x,46,stride-2,41);
  const number = role === 'number';
  const top = number ? 50 : numbered && n > 1 ? 62 : 46;
  return {
    ...box(frame,x+1,top,id === 'split' ? 42 : stride-4,number ? 10 : 87-top),
    fontFamily:fontFamily || 'system-ui',
    color:color || (number ? '#584292' : frame.theme === 'violet' && !numbered ? '#ffffff' : '#26233e'),
    fontSize:points(frame, number ? 16 : n > 1 ? 21 : 20), align:n > 1 ? 'center' : 'left',
  };
}

// Fill vacant slots only. Existing content must not move when an author
// adds a photo or another text box from the toolbar.
export function placeInLayout(frame, item) {
  if (!frame.layout || !['image','text'].includes(item.type)) return false;
  const role = item.type === 'image' ? 'photo' : 'body';
  const count = frame.items.filter(i => i.layoutRole === role).length;
  const base = slot(frame, role, count, frame.items.some(i => i.layoutRole === 'number'));
  if (!base) {
    if (item.type === 'text') {
      if (frame.layout.color) item.color = frame.layout.color;
      if (frame.layout.fontFamily) item.fontFamily = frame.layout.fontFamily;
    }
    return false;
  }
  Object.assign(item, base, { layoutRole:role, layoutBase:base });
  return true;
}

// Fit the first intact chart as one group. Scale the existing parts rather
// than regenerating them so links, formatting and effect IDs survive reflow.
function chartSlot(frame, source, reset) {
  const card = frame.items.find(i => i.chartData && i.groupId?.startsWith('chart-'));
  if (!card || frame.layout.id !== 'chart') return;
  const parts = frame.items.filter(i => i.groupId === card.groupId);
  if (parts.some(i => i.locked) || card.rotation) return;
  if (source.layout?.id === 'chart' && !reset) return card.groupId;
  const scale = Math.min(frame.w * .60 / card.w, frame.h * .72 / card.h);
  const x = frame.w * .66 - card.w * scale / 2, y = (frame.h - card.h * scale) / 2;
  const left = card.x, top = card.y;
  for (const part of parts) {
    part.x = x + (part.x - left) * scale;
    part.y = y + (part.y - top) * scale;
    part.w *= scale;
    part.h *= scale;
    if (part.fontSize) part.fontSize = Math.max(6, Math.min(500, part.fontSize * scale));
    if (part.strokeWidth) part.strokeWidth *= scale;
  }
  return card.groupId;
}

// A retained baseline makes an ordinary inspector edit a local override.
// First placement preserves explicit text styling and uses the new geometry.
// Subsequent placements can distinguish a manual move from a layout position.
export function planLayout(source, { layout, reset, logo }) {
  const frame = { ...source, layout:{...layout}, items:source.items.map(item => ({...item})) };
  const unmatched = [], unmatchedIds = new Set(), overrides = [];
  if (reset) delete frame.headings;
  for (const { field, role, text } of headingObjects(frame)) {
    if (text && frame.headings?.[field]) overrides.push(role);
  }
  const plot = chartSlot(frame, source, reset);
  const seen = { number:0, panel:0, body:0, photo:0 };
  const numbered = frame.items.some(i => i.layoutRole === 'number');
  for (const item of frame.items) {
    if (plot && item.groupId === plot) continue;
    if (item.layoutRole === 'brand' && item.locked) continue;
    const label = (item.text || item.layerName || item.type).slice(0,55);
    const role = item.layoutRole || (item.type === 'text' ? 'body' : item.type === 'image' ? 'photo' : '');
    if (item.locked || item.groupId || item.rotation || !Object.hasOwn(seen,role)) {
      unmatchedIds.add(item.id);
      unmatched.push(label + (item.locked ? ' (locked)' : item.groupId ? ' (group)' : ''));
      continue;
    }
    const base = slot(frame,role,seen[role]++,numbered);
    if (!base) { unmatchedIds.add(item.id); unmatched.push(label); continue; }
    let preserved = false;
    for (const [key,value] of Object.entries(base)) {
      const manual = item.layoutBase ? item.layoutBase[key] !== item[key] :
        !item.layoutRole && (key === 'color' ? item.color !== '#26233e' && !(item.color === '#ffffff' && frame.theme === 'violet') :
          ['fontFamily','fontSize','align'].includes(key) && item[key] != null);
      if (manual && !reset) preserved = true;
      else item[key] = value;
    }
    if (preserved) overrides.push(label);
    item.layoutBase = base;
    item.layoutRole = role;
  }
  if (frame.illustration && !frame.backdrop) unmatched.push(t('Illustration'));
  if (logo) {
    const h = Math.min(frame.h*.07, frame.w*.18/logo.aspect), w = h*logo.aspect;
    const existing = logoOf(frame);
    const mark = newItem('image', { src:logo.src, x:frame.w*.96-w, y:frame.h*.97-h, w,h,
      text:t('Brand logo'), locked:true, layoutRole:'brand', layerName:t('Brand logo') });
    if (existing) frame.items[frame.items.indexOf(existing)] = { ...mark, id:existing.id };
    else frame.items.push(mark);
  }
  return { frame, unmatched, unmatchedIds, overrides };
}

async function logoFile(file) {
  if (file.size > 5*1024*1024 || !/^image\/(png|jpeg|webp)$/.test(file.type)) throw Error();
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 420/bitmap.width, 200/bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width*scale));
  canvas.height = Math.max(1, Math.round(bitmap.height*scale));
  canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
  bitmap.close();
  return { src:canvas.toDataURL(), aspect:canvas.width/canvas.height };
}

function swatch(id) {
  const n = columns[id];
  if (id === 'chart') return '<svg viewBox="0 0 100 56" aria-hidden="true" fill="currentColor">' +
    '<path d="M5 18h25v5H5zM5 29h20v2H5z"/><path opacity=".6" d="M38 43V31h10v12zM53 43V14h10v29zM68 43V22h10v21zM83 43V8h10v35z"/></svg>';
  if (id === 'closing') return '<svg viewBox="0 0 100 56" aria-hidden="true" fill="currentColor">' +
    '<path d="M8 16h65v8H8z"/><path opacity=".5" d="M8 29h80v3H8zM8 43h38v3H8z"/></svg>';
  const title = id === 'cover' ? [17,20,66] : [8,8,id === 'split' ? 32 : 54];
  return '<svg viewBox="0 0 100 56" aria-hidden="true"><rect fill="currentColor" x="'+ title[0] +
    '" y="'+ title[1] +'" width="'+ title[2] +'" height="5" rx="1"/><rect fill="currentColor" opacity=".5" x="'+
    (n ? 8 : 26) +'" y="'+(n ? 16 : 30)+'" width="'+(n ? 28 : 48)+'" height="2" rx="1"/>'+
    Array.from({length:n}, (_,i) => '<rect fill="currentColor" opacity=".24" x="'+ (8+86*i/n) +
      '" y="25" width="'+(id === 'split' ? 36 : 86/n-2)+'" height="23" rx="2"/>').join('') +
    (id === 'split' ? '<rect x="51" y="8" width="41" height="40" rx="3" fill="currentColor" opacity=".55"/>' : '') + '</svg>';
}

export function openLayouts({ frames, selected, add, make, render, icon, apply }) {
  if (document.getElementById('layouts')) return;
  const dialog = document.createElement('dialog');
  dialog.className = 'utility-dialog';
  dialog.id = 'layouts';
  dialog.setAttribute('aria-labelledby','layout-title');
  dialog.innerHTML = `
    <div class="dialog-heading"><h2 id="layout-title">${t('Layout gallery')}</h2>
      <button id="layout-close" class="icon-button" aria-label="${t('Close')}">${icon('close')}</button></div>
    <div class="layout-body">
      <label class="layout-target">${t('Apply to')} <select id="layout-scope"></select></label>
      <div class="layout-picks" role="group" aria-label="${t('Frame layout')}">
        ${Object.entries(FRAME_LAYOUTS).map(([id,name]) => '<button data-layout="'+id+'">'+swatch(id)+name+'</button>').join('')}
      </div>
      <div class="layout-main">
        <section>
          <div id="layout-preview" inert></div>
          <label class="layout-target">${t('Preview')} <select id="layout-page"></select></label>
          <div id="layout-summary" aria-live="polite"></div>
          <div id="layout-details"></div>
        </section>
        <section class="layout-style">
          <strong>${t('Inherited style')}</strong>
          <label>${t('Font')} <select id="layout-font"><option value="">${t('Theme font')}</option></select></label>
          <label class="layout-row"><input type="checkbox" id="layout-tint">${t('Text color')}
            <input id="layout-color" aria-label="${t('Text color')}" type="color" value="#26233e"></label>
          <label class="layout-row"><input type="checkbox" id="layout-reset">${t('Reset local overrides')}</label>
          <small>${t('Reset restores heading styles and matched object positions, fonts, sizes, alignment and colors.')}</small>
          <strong>${t('Locked logo')}</strong>
          <label id="layout-reuse"><input type="checkbox" id="layout-copy">${t('Use this layout’s logo')}</label>
          <label>${t('Set or replace logo')}<input id="layout-file" type="file" accept="image/png,image/jpeg,image/webp"></label>
          <small>${t('PNG, JPEG or WebP up to 5 MB. Unlock in Layers to edit a logo separately.')}</small>
        </section>
      </div>
    </div>
    <footer><span role="alert" id="layout-error"></span><button id="layout-cancel">${t('Cancel')}</button>
      <button id="layout-apply"></button></footer>`;
  const el = key => dialog.querySelector('#layout-'+key);
  const scope = el('scope'), page = el('page'), preview = el('preview');
  const current = selected[0];
  const linked = current?.layout ? frames.filter(f => f.layout?.id === current.layout.id) : [];
  scope.add(new Option(t('New frame'),'add'));
  if (selected.length) scope.add(new Option(t('Change layout · Selected (')+selected.length+')','selected'));
  if (linked.length) scope.add(new Option((t('All using') + ' ')+FRAME_LAYOUTS[current.layout.id]+' ('+linked.length+')','linked'));
  if (frames.length) scope.add(new Option(t('All frames (')+frames.length+')','all'));
  scope.value = add || !selected.length ? 'add' : 'selected';
  for (const font of FONT_FAMILIES) el('font').add(new Option(font,font));

  let id, defaults, logo, plans = [], request = 0;
  function fit() {
    const node = preview.firstElementChild;
    const frame = plans[page.selectedIndex]?.frame;
    if (!node || !frame) return;
    const scale = Math.min(preview.clientWidth/frame.w, preview.clientHeight/frame.h);
    node.style.transform = 'translate(-50%, -50%) scale('+scale+')';
  }
  function show() {
    const plan = plans[page.selectedIndex];
    if (!plan) return;
    const template = document.createElement('template');
    template.innerHTML = render(plan.frame);
    template.content.querySelectorAll('audio,video,source,button').forEach(n => n.remove());
    template.content.querySelectorAll('img').forEach(n => {
      if (!n.getAttribute('src')?.startsWith('data:')) n.removeAttribute('src');
    });
    template.content.querySelectorAll('[id]').forEach(n => n.removeAttribute('id'));
    template.content.querySelectorAll('[data-item-id]').forEach(n => {
      if (plan.unmatchedIds.has(n.dataset.itemId)) n.classList.add('layout-unmatched');
    });
    preview.replaceChildren(template.content);
    fit();
    el('details').textContent = [
      plan.unmatched.length ? (t('Unmatched, kept in place ·') + ' ')+plan.unmatched.join(', ') : '',
      plan.overrides.length ? (t('Local overrides kept ·') + ' ')+plan.overrides.join(', ') : '',
      plan.frame.layout.id === 'chart' && !plan.frame.items.some(i => i.chartData) ?
        t('Changing layout preserves the existing content. Add a new Chart frame for editable sample data.') : '',
      plan.frame.layout.id === 'split' && !plan.frame.items.some(i => i.layoutRole === 'photo') ?
        t('Use Image after applying to fill the photo slot on the right.') : '',
    ].filter(Boolean).join('\n');
  }
  function update() {
    const inserting = scope.value === 'add';
    const targets = inserting ? [make(id)] : scope.value === 'selected' ? selected : scope.value === 'linked' ? linked : frames;
    const layout = { id };
    if (el('font').value) layout.fontFamily = el('font').value;
    if (el('tint').checked) layout.color = el('color').value;
    el('reset').disabled = inserting;
    el('reuse').hidden = !defaults.logo || !!logo;
    const mark = logo || (el('copy').checked ? defaults.logo : undefined);
    const opts = { layout, reset:!inserting && el('reset').checked, logo:mark };
    plans = targets.map(f => planLayout(f,opts));
    const i = page.selectedIndex;
    page.replaceChildren(...plans.map(({ frame, unmatched },index) =>
      new Option((index+1)+' · '+(frame.title || t('Untitled'))+(unmatched.length ? ' ('+unmatched.length+' unmatched)' : ''), index)));
    page.selectedIndex = Math.max(0, Math.min(i,plans.length-1));
    const count = plans.reduce((sum,p) => sum+p.unmatched.length,0);
    const affected = plans.filter(p=>p.unmatched.length).length;
    el('summary').textContent = count ? count+(' ' + t('unmatched across') + ' ')+affected+(affected === 1 ? ' frame' : ' frames') : t('All content matched');
    el('apply').textContent = inserting ? t('Add frame') : t('Change layout (')+plans.length+')';
    show();
  }
  function pick(key) {
    id = key;
    defaults = layoutDefaults(id,[...selected,...frames]);
    el('font').value = defaults.layout.fontFamily || '';
    el('color').value = defaults.layout.color || '#26233e';
    el('tint').checked = !!defaults.layout.color;
    el('copy').checked = scope.value === 'add';
    for (const button of dialog.querySelectorAll('[data-layout]')) button.setAttribute('aria-pressed', button.dataset.layout === id);
    update();
  }
  for (const button of dialog.querySelectorAll('[data-layout]')) button.onclick = () => pick(button.dataset.layout);
  scope.onchange = () => { page.selectedIndex = 0; el('copy').checked = scope.value === 'add'; update(); };
  page.onchange = show;
  for (const key of ['font','reset','tint','copy']) el(key).onchange = update;
  el('color').oninput = () => { el('tint').checked = true; update(); };
  el('file').onchange = async event => {
    const ticket = ++request;
    const file = event.target.files[0];
    el('error').textContent = '';
    el('apply').disabled = true;
    try {
      const loaded = file && await logoFile(file);
      if (ticket === request) logo = loaded;
    } catch {
      if (ticket !== request) return;
      event.target.value = '';
      logo = undefined;
      el('error').textContent = t('Choose a PNG, JPEG or WebP image up to 5 MB.');
    }
    if (ticket === request && dialog.open) { el('apply').disabled = false; update(); }
  };
  const observer = new ResizeObserver(fit);
  dialog.onclose = () => { observer.disconnect(); dialog.remove(); };
  el('close').onclick = el('cancel').onclick = () => dialog.close();
  el('apply').onclick = () => {
    const error = apply(plans.map(plan => plan.frame), scope.value === 'add');
    if (error) el('error').textContent = error;
    else dialog.close();
  };
  document.body.append(dialog);
  dialog.showModal();
  observer.observe(preview);
  pick(current?.layout?.id || 'article');
}
