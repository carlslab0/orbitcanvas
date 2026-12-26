import { t } from '../i18n/index.js';
// The reader embeds these functions as source. Keep their dependencies local.
export function mapPresenterPoint(stage, point, toWorld = true) {
  if (!Number.isFinite(point?.x) || !Number.isFinite(point?.y)) return null;
  const viewport = stage.querySelector('.viewport');
  const world = viewport?.querySelector(':scope > .world');
  if (!world) return null;
  const bounds = viewport.getBoundingClientRect();
  const origin = world.getBoundingClientRect();
  const style = getComputedStyle(world);
  const transform = style.transform === 'none' ? new DOMMatrixReadOnly() : new DOMMatrixReadOnly(style.transform);
  // Explore applies CSS individual scale/translate outside the story transform.
  const scale = transform.a * (Number.parseFloat(style.scale) || 1);
  if (!scale || !bounds.width || !bounds.height) return null;
  const offsetX = origin.left - bounds.left;
  const offsetY = origin.top - bounds.top;
  return toWorld
    ? { x: (point.x * bounds.width - offsetX) / scale, y: (point.y * bounds.height - offsetY) / scale }
    : { x: (point.x * scale + offsetX) / bounds.width, y: (point.y * scale + offsetY) / bounds.height };
}

export function presenterInkConfig() {
  return {
    keepStrokes: 24,
    keepPoints: 128,
    colors: [
      { id: 'gold', name: t('Gold'), value: '#ffd36e' },
      { id: 'coral', name: t('Coral'), value: '#ff7899' },
      { id: 'mint', name: t('Mint'), value: '#72efd7' },
      { id: 'white', name: t('White'), value: '#ffffff' },
    ],
  };
}

export function paintPresenterTools(stage, state) {
  const viewport = stage.querySelector('.viewport');
  if (!viewport) return;
  const mode = ['laser', 'spotlight', 'pen', 'blank'].includes(state?.mode) ? state.mode : '';
  let layer = viewport.querySelector(':scope > .presenter-tool-layer');
  if (!layer && (mode || stage.hasAttribute('data-presenter-local'))) {
    layer = document.createElement('div');
    layer.className = 'presenter-tool-layer';
    layer.setAttribute('aria-hidden', 'true');
    viewport.append(layer);
    const world = viewport.querySelector(':scope > .world');
    const config = presenterInkConfig();
    const palette = new Map(config.colors.map(color => [color.id, color.value]));
    const svgElement = name => document.createElementNS('http://www.w3.org/2000/svg', name);
    const ink = svgElement('svg');
    ink.classList.add('presenter-ink');
    const paths = svgElement('g');
    ink.append(paths);
    layer.append(ink);
    let current, frameRequest, lastStrokes;
    function schedule() {
      if ((current?.anchor || current?.strokes?.length) && frameRequest == null) frameRequest = requestAnimationFrame(draw);
    }
    function drawStrokes(strokes) {
      if (strokes === lastStrokes) return;
      lastStrokes = strokes;
      let count = 0;
      for (const stroke of Array.isArray(strokes) ? strokes.slice(-config.keepStrokes) : []) {
        const color = palette.get(stroke?.color);
        const points = Array.isArray(stroke?.points) ? stroke.points.slice(0, config.keepPoints * 2) : [];
        if (!color || points.length < 2 || points.length % 2 ||
            points.some(value => !Number.isFinite(value) || Math.abs(value) > 1e8)) continue;
        let definition = 'M' + points[0] + ' ' + points[1];
        for (let i = 2; i < points.length; i += 2) definition += 'L' + points[i] + ' ' + points[i + 1];
        if (points.length === 2) definition += 'l.0001 0';
        let group = paths.children[count++];
        if (!group) {
          group = svgElement('g');
          group.append(svgElement('path'), svgElement('path'));
          paths.append(group);
        }
        const [back, front] = group.children;
        if (front.getAttribute('d') !== definition) {
          back.setAttribute('d', definition);
          front.setAttribute('d', definition);
        }
        if (front.getAttribute('stroke') !== color) front.setAttribute('stroke', color);
      }
      while (paths.children.length > count) paths.lastElementChild.remove();
    }
    function projectStrokes() {
      if (!current?.strokes?.length) return;
      const origin = mapPresenterPoint(stage, { x: 0, y: 0 }, false);
      const unit = mapPresenterPoint(stage, { x: 1, y: 1 }, false);
      if (!origin || !unit) return;
      const { width, height } = viewport.getBoundingClientRect();
      paths.setAttribute('transform', 'matrix(' + [
        (unit.x - origin.x) * width, 0, 0, (unit.y - origin.y) * height, origin.x * width, origin.y * height,
      ].join(' ') + ')');
    }
    function draw() {
      if (frameRequest != null) cancelAnimationFrame(frameRequest);
      frameRequest = undefined;
      const projected = mapPresenterPoint(stage, current?.anchor, false);
      const x = projected?.x ?? current?.x ?? .5;
      const y = projected?.y ?? current?.y ?? .5;
      const inView = !projected || (x >= 0 && x <= 1 && y >= 0 && y <= 1);
      const percent = value => Number.isFinite(value) ? Math.min(1, Math.max(0, value)) * 100 + '%' : '50%';
      layer.style.setProperty('--presenter-x', inView ? percent(x) : '-200%');
      layer.style.setProperty('--presenter-y', percent(y));
      layer.classList.toggle('presenter-point-visible', inView && (current?.mode === 'spotlight' || current?.visible === true));
      // Skip an off-screen spotlight while leaving the local pointing surface usable.
      layer.style.background = !inView && current?.mode === 'spotlight' ? 'none' : '';
      layer.style.visibility = !inView && current?.mode === 'spotlight' && !stage.hasAttribute('data-presenter-local') ? 'hidden' : '';
      projectStrokes();
      if (world?.getAnimations().some(animation => animation.playState === 'running')) schedule();
    }
    layer.paintPoint = next => {
      current = next;
      drawStrokes(next?.mode === 'pen' ? next.strokes : undefined);
      draw();
    };
    new ResizeObserver(schedule).observe(viewport);
    if (world) new MutationObserver(schedule).observe(world, { attributes: true, attributeFilter: ['style'] });
  }
  if (!layer) return;
  layer.hidden = !mode;
  if (mode) stage.dataset.presenterTool = mode;
  else stage.removeAttribute('data-presenter-tool');
  const world = viewport.querySelector(':scope > .world');
  if (world) world.inert = mode === 'blank';
  layer.paintPoint(mode ? state : null);
}

export function setupPresenterTools(stage, onChange) {
  const icons = {
    tools: '<path d="M12 3v4m0 10v4M3 12h4m10 0h4"/><circle cx="12" cy="12" r="6"/>',
    laser: '<path d="m3 21 9-9m4-8v2m4 2h2m-5 3 2 2m-7-8-2-2"/><circle cx="14" cy="10" r="2"/>',
    spotlight: '<circle cx="12" cy="12" r="7"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/>',
    pen: '<path d="m3 21 4.5-1 12-12a2.1 2.1 0 0 0-3-3l-12 12L3 21Zm11-13 3 3M12 21h9"/>',
    blank: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m6 18 12-12"/>',
    show: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m9 9 5 3-5 3z"/>',
  };
  const icon = name => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + icons[name] + '</svg>';
  const labels = { laser: t('Laser pointer'), spotlight: t('Spotlight'), pen: t('Pen'), blank: t('Blank screen') };
  const keys = { laser: 'L', spotlight: 'S', pen: 'P', blank: 'B' };
  const ink = presenterInkConfig();
  const wrapper = document.createElement('div');
  wrapper.className = 'presenter-highlights';
  wrapper.innerHTML = `
    <button class="presenter-highlights-toggle" type="button" aria-label="${t('Presentation highlights')}"
      aria-expanded="false" aria-controls="presenter-highlights-panel" title="${t('Presentation highlights')}">${icon('tools')}</button>
    <div id="presenter-highlights-panel" class="presenter-highlights-panel" role="group" aria-label="${t('Presentation highlights')}" hidden>
      <div class="presenter-highlights-title">
        <span aria-hidden="true">${t('Highlights')}</span>
        <button type="button" class="presenter-highlights-dismiss" aria-label="${t('Close highlights')}" aria-keyshortcuts="Escape" title="${t('Close highlights (Esc)')}">
          <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M5 5l10 10M5 15 15 5"/></svg>
        </button>
      </div>
      ${Object.keys(labels).map(mode => `<button type="button" data-highlight-mode="${mode}"
        aria-pressed="false" aria-keyshortcuts="${keys[mode]}">${icon(mode)}<span>${labels[mode]}</span><kbd aria-hidden="true">${keys[mode]}</kbd></button>`).join('')}
      <div class="presenter-ink-options" hidden>
        <div class="presenter-ink-colors" role="group" aria-label="${t('Ink color')}">
          ${ink.colors.map((color, i) => `<button type="button" class="presenter-ink-swatch"
            data-ink-color="${color.id}" style="--ink-swatch:${color.value}" aria-pressed="${i === 0}"
            aria-label="${color.name} ink" title="${color.name} ink"><span class="presenter-ink-dot" aria-hidden="true"></span>${color.name}</button>`).join('')}
        </div>
        <button type="button" class="presenter-pencil" aria-pressed="false" title="${t('Ignore finger marks while using a pen')}">${t('Pencil only')}</button>
        <div class="presenter-ink-actions">
          <button type="button" class="presenter-ink-undo" title="${t('Undo stroke (Ctrl/Cmd+Z)')}" disabled>${t('Undo stroke')}</button>
          <button type="button" class="presenter-ink-clear" disabled>${t('Clear ink')}</button>
        </div>
      </div>
      <p class="presenter-highlights-hint">${t('Move, drag, or use arrow keys to point.')}</p>
    </div>
    <span class="presenter-tool-status" role="status" aria-atomic="true"></span>`;
  const header = stage.querySelector('.presentation-header');
  if (header) header.querySelector('#presenter-toggle')?.before(wrapper);
  if (!wrapper.parentNode) (header || stage).append(wrapper);
  const toggle = wrapper.querySelector('.presenter-highlights-toggle');
  const panel = wrapper.querySelector('.presenter-highlights-panel');
  const dismiss = panel.querySelector('.presenter-highlights-dismiss');
  const status = wrapper.querySelector('.presenter-tool-status');
  const buttons = [...panel.querySelectorAll('[data-highlight-mode]')];
  const options = panel.querySelector('.presenter-ink-options');
  const swatches = [...options.querySelectorAll('[data-ink-color]')];
  const pencil = options.querySelector('.presenter-pencil');
  let automatic = true;
  pencil.onclick = () => {
    automatic = false;
    pencil.setAttribute('aria-pressed', String(pencil.getAttribute('aria-pressed') !== 'true'));
  };
  const undoInk = options.querySelector('.presenter-ink-undo');
  const clearInkButton = options.querySelector('.presenter-ink-clear');
  const hint = panel.querySelector('.presenter-highlights-hint');
  const restore = document.createElement('button');
  restore.className = 'presenter-unblank';
  restore.type = 'button';
  restore.hidden = true;
  restore.title = t('Show presentation (B)');
  restore.innerHTML = icon('show') + '<span>' + t('Show presentation') + '</span><kbd aria-hidden="true">B</kbd>';
  stage.append(restore);
  stage.setAttribute('data-presenter-local', '');
  paintPresenterTools(stage, null);
  const layer = stage.querySelector('.presenter-tool-layer');
  if (!layer) return { state: null, reset() {}, clearInk() {} };

  let state = null, pending, moveTimer, lingerTimer, touchPointer;
  let color = ink.colors[0].id, strokes = [], stroke, penPointer, inkTimer;
  function setOpen(open, returnFocus = false) {
    panel.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    if (open) (buttons.find(button => button.getAttribute('aria-pressed') === 'true') || buttons[0]).focus();
    else if (returnFocus) toggle.focus({ preventScroll: true });
  }
  dismiss.onclick = () => setOpen(false, true);
  // Tab and the stop finder can leave this popup without generating a click.
  document.addEventListener('focusin', event => {
    if (!panel.hidden && !wrapper.contains(event.target)) setOpen(false);
  });
  function update(next, notify = true) {
    if (next && ['laser', 'spotlight'].includes(next.mode) && !next.anchor) {
      next = { ...next, anchor: mapPresenterPoint(stage, next) };
    }
    const changedMode = next?.mode !== state?.mode;
    if (!changedMode && next?.x === state?.x && next?.y === state?.y && next?.visible === state?.visible &&
        next?.anchor?.x === state?.anchor?.x && next?.anchor?.y === state?.anchor?.y && next?.strokes === state?.strokes) return;
    state = next;
    paintPresenterTools(stage, state);
    if (!state?.strokes?.length && (document.activeElement === undoInk || document.activeElement === clearInkButton)) {
      // Disabling a focused control would leave keyboard users on the document.
      pencil.focus({ preventScroll: true });
    }
    undoInk.disabled = clearInkButton.disabled = !state?.strokes?.length;
    if (changedMode) {
      const mode = state?.mode;
      const isBlank = mode === 'blank';
      const wasRestoring = document.activeElement === restore;
      for (const button of buttons) {
        const name = button.dataset.highlightMode;
        button.setAttribute('aria-pressed', String(mode === name));
        if (name === 'blank') button.querySelector('span').textContent = isBlank ? t('Show presentation') : labels.blank;
      }
      toggle.innerHTML = icon(mode || 'tools');
      toggle.title = mode ? (t('Presentation highlights ·') + ' ') + labels[mode] : t('Presentation highlights');
      restore.hidden = !isBlank;
      options.hidden = mode !== 'pen';
      hint.textContent = mode === 'pen' ? t('Ink clears when you change stops or leave Pen.')
        : t('Move, drag, or use arrow keys to point.');
      status.textContent = isBlank ? t('Screen blanked. Press B to show the presentation.')
        : mode === 'pen' ? t('Pen on. Draw on the slide or press Escape to stop.')
        : mode ? labels[mode] + ' on. Use arrow keys to point or Escape to stop.'
        : t('Presentation highlights off.');
      if (isBlank) restore.focus({ preventScroll: true });
      else if (wasRestoring) toggle.focus({ preventScroll: true });
    }
    if (notify) onChange?.(state);
  }
  function clearMotion() {
    clearTimeout(moveTimer);
    clearTimeout(lingerTimer);
    if (touchPointer != null && layer.hasPointerCapture(touchPointer)) layer.releasePointerCapture(touchPointer);
    moveTimer = lingerTimer = pending = touchPointer = undefined;
  }
  function reset(notify = true) {
    clearMotion();
    discardInk();
    setOpen(false, panel.contains(document.activeElement));
    update(null, notify);
  }
  function select(mode) {
    if (state?.mode === mode) return reset();
    // Suspend scheduled transitions before changing what the audience sees.
    stage.querySelector('.auto-toggle[aria-pressed="true"]')?.click();
    clearMotion();
    discardInk();
    if (mode !== 'pen') setOpen(false, panel.contains(document.activeElement));
    update(mode === 'pen' ? { mode, strokes: [] } : { mode, x: .5, y: .5, visible: mode !== 'laser' });
  }
  function queue(next) {
    pending = next;
    if (moveTimer != null) return;
    moveTimer = setTimeout(() => {
      moveTimer = undefined;
      const next = pending;
      pending = undefined;
      if (next?.mode === state?.mode) update(next);
    }, 34);
  }
  function point(event) {
    if (!state || state.mode === 'blank') return;
    const rect = layer.getBoundingClientRect();
    const percent = (value, size) => Math.round(Math.max(0, Math.min(1, value / Math.max(1, size))) * 10000) / 10000;
    queue({ ...state, x: percent(event.clientX - rect.left, rect.width),
      y: percent(event.clientY - rect.top, rect.height), visible: true, anchor: null });
  }
  function stopStroke() {
    clearTimeout(inkTimer);
    const pointer = penPointer;
    inkTimer = penPointer = stroke = undefined;
    if (pointer != null && layer.hasPointerCapture(pointer)) layer.releasePointerCapture(pointer);
  }
  function discardInk() {
    stopStroke();
    strokes = [];
  }
  function clearInk(notify = true) {
    if (state?.mode !== 'pen' || (!strokes.length && !stroke)) return;
    discardInk();
    update({ ...state, strokes }, notify);
  }
  function publishInk() {
    clearTimeout(inkTimer);
    inkTimer = undefined;
    if (state?.mode !== 'pen') return;
    const visible = stroke?.points.length
      ? [...strokes.slice(1 - ink.keepStrokes), { color: stroke.color, points: [...stroke.points] }]
      : strokes;
    update({ ...state, strokes: visible });
  }
  // Make room for a long mark without repeatedly thinning its first half.
  // Prefer points that barely deviate from the line joining their neighbors.
  // Keep both neighbors on this pass so a corner cannot vanish in a batch.
  function simplifyStroke(points) {
    const candidates = [];
    for (let i = 2; i < points.length - 2; i += 2) {
      const x = points[i] - points[i - 2], y = points[i + 1] - points[i - 1];
      const dx = points[i + 2] - points[i - 2], dy = points[i + 3] - points[i - 1];
      const length2 = dx * dx + dy * dy;
      const t = length2 ? Math.max(0, Math.min(1, (x * dx + y * dy) / length2)) : 0;
      candidates.push({ i, error: (x - t * dx) ** 2 + (y - t * dy) ** 2 });
    }
    const remove = new Set();
    for (const { i } of candidates.sort((a, b) => a.error - b.error)) {
      if (remove.has(i - 2) || remove.has(i + 2)) continue;
      remove.add(i);
      if (remove.size >= ink.keepPoints / 4) break;
    }
    return points.filter((_, i) => !remove.has(i - i % 2));
  }
  function recordPoint(event) {
    if (stroke.last && Math.hypot(event.clientX - stroke.last.x, event.clientY - stroke.last.y) < 1.5) return;
    const rect = layer.getBoundingClientRect();
    const fraction = (value, size) => Math.min(1, Math.max(0, value / Math.max(1, size)));
    const point = mapPresenterPoint(stage, {
      x: fraction(event.clientX - rect.left, rect.width),
      y: fraction(event.clientY - rect.top, rect.height),
    });
    if (!point || Math.abs(point.x) > 1e8 || Math.abs(point.y) > 1e8) return;
    if (stroke.points.length >= ink.keepPoints * 2) stroke.points = simplifyStroke(stroke.points);
    stroke.points.push(Math.round(point.x * 100) / 100, Math.round(point.y * 100) / 100);
    stroke.last = { x: event.clientX, y: event.clientY };
    if (inkTimer == null) inkTimer = setTimeout(publishInk, 34);
  }
  function startStroke(event) {
    if (event.pointerType === 'touch' && pencil.getAttribute('aria-pressed') === 'true') return;
    if (event.pointerType === 'pen' && stroke?.pointerType === 'touch') stopStroke();
    if (penPointer != null) return;
    if (!panel.hidden) setOpen(false, true);
    penPointer = event.pointerId;
    layer.setPointerCapture(penPointer);
    stroke = { color, points: [], last: null, pointerType: event.pointerType };
    recordPoint(event);
    publishInk();
  }
  function finishStroke(event) {
    if (penPointer !== event.pointerId) return;
    if (event.type === 'pointerup') recordPoint(event);
    if (event.type === 'pointerup' && stroke.points.length) {
      strokes = [...strokes.slice(1 - ink.keepStrokes), { color: stroke.color, points: stroke.points }];
    }
    stopStroke();
    publishInk();
  }
  function undoStroke() {
    if (stroke) stopStroke();
    else if (strokes.length) strokes = strokes.slice(0, -1);
    else return;
    publishInk();
    status.textContent = t('Last ink stroke removed.');
  }
  function consume(event) {
    event.preventDefault();
    event.stopImmediatePropagation();
  }
  // Detect a stylus on the Pen control itself, before the first palm contact.
  // While writing, block both direct pointer handlers and touch-generated
  // clicks on controls, e.g. Next under the heel of a hand. Resume on pen-up.
  stage.addEventListener('pointerdown', event => {
    if (event.pointerType === 'touch' && stroke?.pointerType === 'pen') return consume(event);
    if (automatic && event.pointerType === 'pen' &&
        (event.target.closest('[data-highlight-mode="pen"], [data-ink-color]') ||
         (event.target === layer && state?.mode === 'pen'))) pencil.setAttribute('aria-pressed', 'true');
  }, true);
  stage.addEventListener('touchstart', event => {
    if (stroke?.pointerType === 'pen') consume(event);
  }, { capture: true, passive: false });
  function togglePanel() { setOpen(panel.hidden, !panel.hidden); }
  let touchStart, touchHandled;
  toggle.addEventListener('pointerdown', event => {
    touchHandled = false;
    touchStart = event.pointerType === 'touch' ? { x: event.clientX, y: event.clientY, id: event.pointerId } : null;
  });
  // Chromium can suppress a compatibility click immediately after a canvas drag.
  toggle.addEventListener('pointerup', event => {
    if (touchStart?.id !== event.pointerId ||
        Math.hypot(event.clientX - touchStart.x, event.clientY - touchStart.y) > 10 ||
        !toggle.contains(document.elementFromPoint(event.clientX, event.clientY))) return;
    touchHandled = true;
    togglePanel();
  });
  toggle.onclick = event => {
    if (!touchHandled || event.detail === 0) togglePanel();
    touchHandled = false;
  };
  for (const button of buttons) button.onclick = () => select(button.dataset.highlightMode);
  for (const swatch of swatches) swatch.onclick = () => {
    color = swatch.dataset.inkColor;
    for (const button of swatches) button.setAttribute('aria-pressed', String(button === swatch));
  };
  undoInk.onclick = undoStroke;
  clearInkButton.onclick = () => { clearInk(); status.textContent = t('Ink cleared.'); };
  restore.onclick = () => reset();
  stage.addEventListener('click', event => {
    if (!panel.hidden && !wrapper.contains(event.target)) setOpen(false);
    if (state?.mode === 'blank' && event.target.closest('.presentation-controls, .explore-dock, .playback-tools button:not(.screen-toggle)')) consume(event);
  }, true);
  layer.addEventListener('pointerdown', event => {
    event.stopPropagation();
    if (!state || state.mode === 'blank' || event.button !== 0) return;
    if (state.mode === 'pen') { event.preventDefault(); return startStroke(event); }
    if (event.pointerType !== 'mouse') {
      if (touchPointer != null) return;
      clearTimeout(lingerTimer);
      touchPointer = event.pointerId;
      layer.setPointerCapture(event.pointerId);
    }
    point(event);
  });
  layer.addEventListener('pointermove', event => {
    event.stopPropagation();
    if (state?.mode === 'pen') {
      if (event.pointerId === penPointer) {
        for (const sample of event.getCoalescedEvents?.() || []) recordPoint(sample);
        recordPoint(event);
      }
    } else if (event.pointerType === 'mouse' || event.pointerId === touchPointer) point(event);
  });
  function dropPoint() {
    if (state?.mode === 'laser') queue({ ...(pending || state), visible: false });
  }
  function finishPoint(event) {
    event.stopPropagation();
    if (state?.mode === 'pen') return finishStroke(event);
    if (touchPointer !== event.pointerId) return;
    if (event.type === 'pointerup') {
      point(event);
      lingerTimer = setTimeout(dropPoint, 650);
    } else dropPoint();
    touchPointer = undefined;
  }
  layer.addEventListener('pointerup', finishPoint);
  layer.addEventListener('pointercancel', finishPoint);
  layer.addEventListener('lostpointercapture', finishPoint);
  layer.addEventListener('pointerleave', event => { if (event.pointerType === 'mouse') dropPoint(); });
  window.addEventListener('blur', () => {
    // A window switch can swallow the release. Never leave touch blocked or
    // connect the unfinished line to the next stroke after returning.
    touchStart = undefined;
    if (stroke) { stopStroke(); publishInk(); }
    if (touchPointer != null) { clearMotion(); dropPoint(); }
  });
  layer.addEventListener('click', consume);
  layer.addEventListener('wheel', consume, { passive: false });
  for (const type of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) {
    layer.addEventListener(type, event => event.stopPropagation(), { passive: true });
  }

  window.addEventListener('keydown', event => {
    if (!stage.isConnected || (stage.matches('dialog') && !stage.open)) return;
    const key = event.key.toLowerCase();
    const target = event.target;
    if (target.closest?.('#stop-finder')) return;
    if (key === 'escape' && (!panel.hidden || state)) {
      if (!panel.hidden) setOpen(false, true);
      else reset();
      return consume(event);
    }
    if (event.altKey || target.closest?.('input, textarea, select, audio, video, [contenteditable]')) return;
    if (state?.mode === 'pen' && key === 'z' && (event.ctrlKey || event.metaKey) && !event.shiftKey) {
      undoStroke();
      return consume(event);
    }
    if (event.ctrlKey || event.metaKey) return;
    if (!panel.hidden && ['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'home', 'end'].includes(key)) {
      const choices = [...panel.querySelectorAll('button:enabled')].filter(button => button !== dismiss && !button.closest('[hidden]'));
      const offset = key === 'arrowup' || key === 'arrowleft' ? -1 : 1;
      const current = choices.indexOf(target);
      const index = key === 'home' ? 0 : key === 'end' || (current < 0 && offset < 0) ? choices.length - 1 :
        (current + offset + choices.length) % choices.length;
      choices[index].focus();
      return consume(event);
    }
    const match = Object.keys(keys).find(mode => keys[mode].toLowerCase() === key);
    if (match) {
      if (!event.repeat) select(match);
      return consume(event);
    }
    if (!state) return;
    if (state.mode === 'blank') {
      if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'pageup', 'pagedown', 'home', 'end', 'e', 'o', '0', '+', '=', '-'].includes(key) ||
          (key === ' ' && !target.closest?.('button'))) consume(event);
      return;
    }
    if (state.mode !== 'pen' && key.startsWith('arrow')) {
      const from = pending || mapPresenterPoint(stage, state.anchor, false) || state;
      const step = event.shiftKey ? .12 : .035;
      const clamp = value => Math.min(1, Math.max(0, value));
      const x = clamp(from.x + (Number(key === 'arrowright') - Number(key === 'arrowleft')) * step);
      const y = clamp(from.y + (Number(key === 'arrowdown') - Number(key === 'arrowup')) * step);
      queue({ ...state, x, y, visible: true, anchor: null });
      consume(event);
    }
  }, true);
  stage.addEventListener('cancel', event => {
    if (!panel.hidden) setOpen(false, true);
    else if (state) reset();
    else return;
    consume(event);
  });
  stage.addEventListener('close', () => reset(false));
  return { get state() { return state; }, reset, clearInk };
}
