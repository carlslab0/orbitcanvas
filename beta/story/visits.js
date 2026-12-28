import { t } from '../i18n/index.js';
import { POSE_LIMITS } from '../core/model.js';
import { paintView, paintPoses } from '../present/playback.js';

// Each click starts its own clock. Draw all bars to the same scale without
// pretending the speaker's wait between groups is a fixed interval.
export function visitTiming(stop, cues, labels, escapeHtml) {
  const ms = stop.transition.travel === 'cut' ? 0 : stop.transition.duration;
  const rows = cues.map(group => Math.max(...group.map(e => e.wait + e.duration)));
  const longest = Math.max(1, ms, ...rows);
  const bar = (label, wait, duration) => `<div class="visit-row">
    <span>${escapeHtml(label)}</span><small>${wait ? wait + ' + ' : ''}${duration} ms</small>
    <div><i style="margin-left:${100 * wait / longest}%;width:${100 * duration / longest}%"></i></div></div>`;
  return `<div class="field-group visit-timing"><h3>${t('Travel and reveals')}</h3>
    ${bar(ms ? t('Camera') : t('Instant cut'),0,ms)}
    ${(stop.poses || []).filter(p => labels.has(p.itemId)).map(p => bar(labels.get(p.itemId),0,ms)).join('')}
    ${cues.map((group,i) => `<strong>${t('Click')} ${i+1} · ${rows[i]} ms</strong>
      ${group.map(e => bar(labels.get(e.itemId), e.wait, e.duration)).join('')}`).join('')}
    <p class="inspector-hint">${t('Shared objects move with the camera. Each click starts a group. Times show delay + duration.')}</p>
    <button class="secondary-button inspector-action" id="preview-visit">${t('Preview from previous stop')}</button>
  </div>`;
}

export function editVisit({stop, item, label, snapshot, apply, notify}) {
  const view = snapshot.steps.find(v => v.id === stop.id);
  if (!view) return notify(t('Choose a playable stop.'));
  const dialog = document.createElement('dialog');
  dialog.className = 'utility-dialog';
  dialog.id = 'visit-dialog';
  dialog.setAttribute('aria-labelledby','visit-title');
  const defaults = {dx:0, dy:0, rotation:0, scale:100, opacity:item.opacity ?? 100};
  const names = {dx:t('Offset X'), dy:t('Offset Y'), rotation:t('Rotate (°)'), scale:t('Scale (%)'), opacity:t('Opacity (%)')};
  dialog.innerHTML = `<div class="dialog-heading"><h2 id="visit-title">${t('Move for this visit')}</h2></div>
    <form>
      <p class="visit-label"></p>
      <div id="visit-stage">
        <div class="presentation hide-story-path" inert aria-hidden="true">
          <div class="viewport"><div class="world"></div></div>
        </div>
      </div>
      <p>${t('Drag to move the selected object. Offsets start at its shared position. All reveals are visible here.')}</p>
      <div class="visit-fields">
      ${Object.entries(names).map(([field,name]) => {
        const [min,max] = POSE_LIMITS[field];
        return `<label class="field-label">${name}<input required type="number" step="1" id="visit-${field}" min="${min}" max="${max}"></label>`;
      }).join('')}
      </div>
      <div class="visit-buttons">
        <button type="button" class="secondary-button" id="visit-reset">${t('Reset')}</button>
        <button type="button" class="secondary-button" id="visit-cancel">${t('Cancel')}</button>
        <button type="submit" class="primary-button" id="visit-save">${t('Apply')}</button>
      </div>
    </form>`;
  const el = key => dialog.querySelector('#visit-' + key);
  dialog.querySelector('.visit-label').textContent = label;
  const screen = el('stage'), stage = screen.querySelector('.presentation'), world = stage.querySelector('.world');
  const template = document.createElement('template');
  template.innerHTML = snapshot.html;
  template.content.querySelectorAll('audio,video,source,button').forEach(n => n.remove());
  template.content.querySelectorAll('img').forEach(n => {
    if (!n.getAttribute('src')?.startsWith('data:')) n.removeAttribute('src');
  });
  world.append(template.content);
  const target = world.querySelector('[data-item-id="' + item.id + '"],[data-heading-id="' + item.id + '"]');
  if (!target) return notify(t('This object is unavailable.'));
  target.classList.add('visit-target');
  const others = (view.poses || []).filter(p => p.itemId !== item.id);
  const current = view.poses?.find(p => p.itemId === item.id);
  for (const key of Object.keys(names)) el(key).value = current?.[key] ?? defaults[key];
  const pose = () => {
    const value = {itemId:item.id};
    for (const key of Object.keys(names)) {
      if (!el(key).validity.valid) continue;
      const n = el(key).valueAsNumber;
      if (n !== defaults[key]) value[key] = n;
    }
    return value;
  };
  function draw() {
    paintPoses(world, [...others,pose()], new Map());
  }
  function fit() {
    stage.style.transform = 'scale(' + screen.clientWidth / 1280 + ')';
  }
  const observer = new ResizeObserver(fit);
  dialog.onclose = () => { observer.disconnect(); dialog.remove(); };
  dialog.onkeydown = e => e.stopPropagation();
  dialog.oninput = draw;
  el('reset').onclick = () => {
    for (const key of Object.keys(names)) el(key).value = defaults[key];
    draw();
  };
  el('cancel').onclick = () => dialog.close();
  dialog.querySelector('form').onsubmit = event => {
    event.preventDefault();
    const result = pose();
    dialog.close();
    apply(Object.keys(result).length > 1 ? result : null);
  };
  let drag;
  screen.onpointerdown = event => {
    if (event.button !== 0 || drag) return;
    screen.setPointerCapture(event.pointerId);
    drag = {x:event.clientX, y:event.clientY, dx:+el('dx').value, dy:+el('dy').value, id:event.pointerId};
  };
  screen.onpointermove = event => {
    if (drag?.id !== event.pointerId) return;
    const scale = new DOMMatrixReadOnly(world.style.transform).a * screen.clientWidth / 1280;
    for (const [key, delta] of [['dx',event.clientX - drag.x], ['dy',event.clientY - drag.y]]) {
      const [min,max] = POSE_LIMITS[key];
      el(key).value = Math.max(min, Math.min(max, Math.round(drag[key] + delta / scale)));
    }
    draw();
  };
  screen.onlostpointercapture = () => { drag = null; };
  document.body.append(dialog);
  dialog.showModal();
  observer.observe(screen);
  fit();
  paintView(stage, view, 0, 1280,720,true);
}
