import { t } from '../i18n/index.js';
import { pictureSource } from './linked-pictures.js';

const masks = {
  round: 'inset(0 round 14% / 14%)',
  oval: 'ellipse(50% 50% at 50% 50%)',
  diamond: 'polygon(50% 0,100% 50%,50% 100%,0 50%)',
  hexagon: 'polygon(25% 0,75% 0,100% 50%,75% 100%,25% 100%,0 50%)',
  arch: 'inset(0 round 50% 50% 0 0)',
};
const looks = {
  mono: 'grayscale(1)', sepia: 'sepia(.88)', vivid: 'saturate(1.7) contrast(1.08)',
  cool: 'sepia(.18) hue-rotate(155deg) saturate(1.35)',
  warm: 'sepia(.38) saturate(1.45) hue-rotate(-12deg)',
};
const keys = ['stretch','zoom','cropX','cropY','flipX','flipY','mask','filter','brightness','contrast'];
const clamp = (n,low=0,high=100) => Math.max(low,Math.min(n,high));
const cropped = item => item.zoom != null || item.cropX != null || item.cropY != null;

export function photoEffects(item) {
  const effects = {};
  if (item.stretch === true && !cropped(item)) effects.stretch = true;
  if (typeof item.mask === 'string' && Object.hasOwn(masks,item.mask)) effects.mask = item.mask;
  if (typeof item.filter === 'string' && Object.hasOwn(looks,item.filter)) effects.filter = item.filter;
  for (const key of ['brightness','contrast']) {
    if (Number.isFinite(item[key]) && Math.round(item[key]) !== 100) {
      effects[key] = clamp(Math.round(item[key]),0,200);
    }
  }
  return effects;
}

// The crop has its own origin. Mirror the whole clipped rectangle around its
// center so changing the focal point can never expose a blank edge.
function styles(item) {
  const effects = photoEffects(item);
  const clip = effects.mask ? 'clip-path:' + masks[effects.mask] + ';' : '';
  const flip = item.flipX || item.flipY ? 'scale:' + (item.flipX ? -1 : 1) + ' ' + (item.flipY ? -1 : 1) + ';' : '';
  const focus = (item.cropX ?? 50) + '% ' + (item.cropY ?? 50) + '%';
  const crop = cropped(item) ? 'object-fit:cover;object-position:' + focus + ';transform-origin:' + focus +
      ';transform:scale(' + ((item.zoom ?? 100) / 100) + ');' : effects.stretch ? 'object-fit:fill;' : '';
  const filter = [looks[effects.filter],
    effects.brightness != null && 'brightness(' + effects.brightness + '%)',
    effects.contrast != null && 'contrast(' + effects.contrast + '%)'].filter(Boolean).join(' ');
  return {
    window: 'position:absolute;inset:0;overflow:hidden;' + clip + flip,
    image: crop + (filter ? 'filter:' + filter + ';' : ''),
  };
}

export function photoMarkup(item,escapeHtml) {
  const src = pictureSource(item.src);
  if (!src) {
    const blocked = t('Linked picture blocked');
    const description = item.text?.trim();
    const label = description ? description + ' · ' + blocked : blocked;
    return '<span class="blocked-picture" role="img" aria-label="' + escapeHtml(label) + '">' +
      escapeHtml(blocked) + '</span>';
  }
  const css = styles(item);
  return '<span data-photo-mask="' + (photoEffects(item).mask || '') + '" style="' + css.window +
    '"><img style="' + css.image + '" src="' + escapeHtml(src) + '" alt="' + escapeHtml(item.text) +
    '" draggable="false" referrerpolicy="no-referrer"></span>';
}

// Editable PowerPoint uses the same silhouette on a transparent canvas.
export function clipPicture(ctx,mask,w,h) {
  if (!mask || !Object.hasOwn(masks,mask)) return;
  ctx.save();
  ctx.scale(w,h);
  ctx.beginPath();
  if (mask === 'oval') ctx.arc(.5,.5,.5,0,Math.PI*2);
  else if (mask === 'arch') {
    ctx.arc(.5,.5,.5,Math.PI,Math.PI*2);
    ctx.lineTo(1,1);
    ctx.lineTo(0,1);
  } else if (mask === 'round') ctx.roundRect(0,0,1,1,.14);
  else {
    const pts = mask === 'hexagon'
      ? [[.25,0],[.75,0],[1,.5],[.75,1],[.25,1],[0,.5]]
      : [[.5,0],[1,.5],[.5,1],[0,.5]];
    for (const [x,y] of pts) ctx.lineTo(x,y);
  }
  ctx.closePath();
  ctx.restore();
  ctx.clip();
}

function controls(icon) {
  const dialog = document.createElement('dialog');
  dialog.className = 'utility-dialog';
  dialog.id = 'photo-dialog';
  dialog.setAttribute('aria-labelledby','photo-title');
  const range = (key,title,min,max) => '<label for="ph-' + key + '">' + title + '<output></output>' +
    '<input type="range" min="' + min + '" max="' + max + '" id="ph-' + key + '"></label>';
  const buttons = (key,choices) => Object.entries(choices).map(([id,name]) =>
    '<button data-' + key + '="' + id + '">' +
    (key === 'mask' ? '<i style="clip-path:' + (masks[id] || 'none') + '"></i>' : '') + name + '</button>').join('');
  dialog.innerHTML = `
    <div class="dialog-heading">
      <h2 id="photo-title">${icon('image')} ${t('Edit image')}</h2>
      <button id="ph-close" class="icon-button" aria-label="${t('Close image editor')}">${icon('close')}</button>
    </div>
    <div class="ph-body">
      <div class="ph-stage">
        <div class="ph-pad"><div id="ph-preview" tabindex="0" role="group" aria-label="${t('Reposition image')}" aria-describedby="ph-tip">
          <span><img draggable="false" alt="" referrerpolicy="no-referrer"></span>
        </div></div>
        <p id="ph-tip"></p>
        <button id="ph-replace" class="secondary-button">${t('Replace image')}</button>
        <input hidden id="ph-file" type="file" accept="image/png,image/jpeg,image/webp,image/gif">
        <div id="ph-error" role="alert"></div>
      </div>
      <section class="ph-controls" aria-label="${t('Image settings')}">
        <div class="ph-choices"><button id="ph-fit">${t('Fit whole image')}</button><button id="ph-fill">${t('Fill & crop')}</button><button id="ph-stretch">${t('Stretch')}</button></div>
        ${range('zoom',t('Zoom'),100,600)}
        <div class="ph-pair"><button id="ph-flipX">${t('Flip across')}</button><button id="ph-flipY">${t('Flip vertically')}</button></div>
        <h3>${t('Shape')}</h3>
        <div class="ph-choices" role="group" aria-label="${t('Shape')}">${buttons('mask',{'':t('Original'),round:t('Rounded'),oval:t('Oval'),diamond:t('Diamond'),hexagon:t('Hexagon'),arch:t('Arch')})}</div>
        <h3>${t('Color')}</h3>
        <div class="ph-choices" role="group" aria-label="${t('Color')}">${buttons('filter',{'':t('Original'),mono:t('Mono'),sepia:t('Sepia'),vivid:t('Vivid'),cool:t('Cool'),warm:t('Warm')})}</div>
        ${range('brightness',t('Brightness'),0,200)}
        ${range('contrast',t('Contrast'),0,200)}
      </section>
    </div>
    <div class="ph-foot">
      <button id="ph-reset" class="secondary-button">${t('Reset edits')}</button>
      <button id="ph-cancel" class="secondary-button">${t('Cancel')}</button>
      <button id="ph-apply" class="primary-button">${t('Apply')}</button>
    </div>`;
  return dialog;
}

export function editPhoto(item,icon,apply) {
  const draft = { ...item };
  const dialog = controls(icon);
  const el = key => dialog.querySelector('#ph-' + key);
  const preview = el('preview'), windowBox = preview.firstElementChild, img = windowBox.firstElementChild;
  const keysRange = ['zoom','brightness','contrast'];
  const pressed = (node,on) => node.setAttribute('aria-pressed',String(!!on));
  let drag;
  const fit = () => { delete draft.stretch; delete draft.zoom; delete draft.cropX; delete draft.cropY; };
  function draw() {
    const css = styles(draft);
    windowBox.style.cssText = css.window;
    img.style.cssText = css.image;
    for (const key of keysRange) {
      const field = el(key);
      field.value = draft[key] ?? 100;
      field.previousElementSibling.value = field.value + '%';
    }
    for (const key of ['flipX','flipY']) pressed(el(key),draft[key]);
    for (const key of ['mask','filter']) {
      for (const node of dialog.querySelectorAll('[data-' + key + ']')) {
        pressed(node,node.dataset[key] === (draft[key] || ''));
      }
    }
    const fill = cropped(draft);
    pressed(el('fill'),fill);
    if (fill) delete draft.stretch;
    pressed(el('stretch'),draft.stretch);
    pressed(el('fit'),!fill && !draft.stretch);
    el('tip').textContent = draft.src && !pictureSource(draft.src) ? t('Use File → Load linked pictures or replace this picture with a local file.') : fill
      ? t('Drag or use arrow keys to position. Zoom in for more room.')
      : draft.stretch ? t('Stretch fits the box exactly. Proportions can change.')
      : t('Use Fill & crop or zoom in to reposition.');
    preview.classList.toggle('can-move',fill);
  }
  function size() {
    const pad = preview.parentNode, scale = Math.min(pad.clientWidth / item.w,pad.clientHeight / item.h);
    preview.style.width = item.w * scale + 'px';
    preview.style.height = item.h * scale + 'px';
  }
  function position(start,dx,dy) {
    if (!img.naturalWidth || !cropped(draft)) return;
    const {width:w, height:h} = preview.getBoundingClientRect();
    const scale = Math.max(w / img.naturalWidth,h / img.naturalHeight) * (draft.zoom ?? 100) / 100;
    const x = img.naturalWidth * scale - w, y = img.naturalHeight * scale - h;
    if (x > .1 && dx) draft.cropX = clamp(start.x - dx * (draft.flipX ? -100 : 100) / x);
    if (y > .1 && dy) draft.cropY = clamp(start.y - dy * (draft.flipY ? -100 : 100) / y);
    draw();
  }
  const pos = () => ({ x: draft.cropX ?? 50, y: draft.cropY ?? 50 });
  preview.onpointerdown = e => {
    if (e.button || !cropped(draft) || drag) return;
    drag = { id:e.pointerId, start:pos(), x:e.clientX, y:e.clientY };
    preview.setPointerCapture(e.pointerId);
  };
  preview.onpointermove = e => {
    if (drag?.id === e.pointerId) position(drag.start,e.clientX - drag.x,e.clientY - drag.y);
  };
  preview.onlostpointercapture = e => { if (drag?.id === e.pointerId) drag = undefined; };
  function zoomBy(n) {
    draft.zoom = clamp((draft.zoom || 100) + n,100,600);
    draw();
  }
  preview.onkeydown = e => {
    const d = e.shiftKey ? 24 : 4;
    const steps = { ArrowLeft:[-d,0],ArrowRight:[d,0],ArrowUp:[0,-d],ArrowDown:[0,d] };
    if (Object.hasOwn(steps,e.key)) position(pos(),...steps[e.key]);
    else if (['+','=','-'].includes(e.key)) zoomBy(e.key === '-' ? -10 : 10);
    else return;
    e.preventDefault();
  };
  preview.addEventListener('wheel',e => {
    if (e.ctrlKey || !e.deltaY) return;
    e.preventDefault();
    zoomBy(-Math.sign(e.deltaY) * 10);
  },{ passive:false });
  for (const key of keysRange) el(key).oninput = e => {
    draft[key] = Number(e.target.value);
    draw();
  };
  el('stretch').onclick = () => { fit(); draft.stretch = true; draw(); };
  el('fit').onclick = () => { fit(); draw(); };
  el('fill').onclick = () => { draft.zoom ??= 100; draw(); };
  for (const key of ['flipX','flipY']) el(key).onclick = () => {
    draft[key] = !draft[key];
    draw();
  };
  for (const key of ['mask','filter']) {
    for (const node of dialog.querySelectorAll('[data-' + key + ']')) node.onclick = () => {
      draft[key] = node.dataset[key];
      if (key === 'mask' && draft.mask) draft.zoom ??= 100;
      draw();
    };
  }
  el('reset').onclick = () => {
    for (const key of keys) delete draft[key];
    draw();
  };
  el('replace').onclick = () => el('file').click();
  el('file').onchange = async e => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    el('error').textContent = '';
    el('replace').disabled = el('apply').disabled = true;
    try {
      if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type) || file.size > 2 * 1024 * 1024) {
        throw new Error(t('Choose a PNG, JPEG, WebP or GIF under 2 MB.'));
      }
      const result = await new Promise((resolve,reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error(t('Cannot read this file.')));
        reader.readAsDataURL(file);
      });
      const test = new Image();
      test.src = result;
      await test.decode();
      if (!dialog.open) return;
      draft.src = img.src = result;
      draw();
    } catch (error) {
      el('error').textContent = error.name === 'Error' ? error.message : t('Cannot open this image. Try another file.');
    } finally {
      el('replace').disabled = el('apply').disabled = false;
    }
  };
  el('apply').onclick = () => {
    const patch = { src:draft.src,...photoEffects(draft) };
    for (const key of ['zoom','cropX','cropY']) if (draft[key] != null) patch[key] = draft[key];
    for (const key of ['flipX','flipY']) if (draft[key]) patch[key] = true;
    const changed = [...keys,'src'].some(k => item[k] !== patch[k]);
    if (changed) {
      const error = apply(keys,patch);
      if (error) { el('error').textContent = error; return; }
    }
    dialog.close();
  };
  el('close').onclick = el('cancel').onclick = () => dialog.close();
  const observer = new ResizeObserver(size);
  dialog.onclose = () => { observer.disconnect(); dialog.remove(); };
  document.body.append(dialog);
  const source = pictureSource(item.src);
  if (source) img.src = source;
  draw();
  dialog.showModal();
  observer.observe(preview.parentNode);
  size();
}
