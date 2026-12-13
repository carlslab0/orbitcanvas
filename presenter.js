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

export function paintPresenterTools(stage, state) {
  const viewport = stage.querySelector('.viewport');
  if (!viewport) return;
  const mode = ['laser', 'spotlight', 'blank'].includes(state?.mode) ? state.mode : '';
  let layer = viewport.querySelector(':scope > .presenter-tool-layer');
  if (!layer && (mode || stage.hasAttribute('data-presenter-local'))) {
    layer = document.createElement('div');
    layer.className = 'presenter-tool-layer';
    layer.setAttribute('aria-hidden', 'true');
    viewport.append(layer);
    const world = viewport.querySelector(':scope > .world');
    let current, frameRequest;
    function schedule() {
      if (current?.anchor && frameRequest == null) frameRequest = requestAnimationFrame(draw);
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
      if (world?.getAnimations().some(animation => animation.playState === 'running')) schedule();
    }
    layer.paintPoint = next => { current = next; draw(); };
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
    blank: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m6 18 12-12"/>',
    show: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m9 9 5 3-5 3z"/>',
  };
  const icon = name => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + icons[name] + '</svg>';
  const labels = { laser: 'Laser pointer', spotlight: 'Spotlight', blank: 'Blank screen' };
  const keys = { laser: 'L', spotlight: 'S', blank: 'B' };
  const wrapper = document.createElement('div');
  wrapper.className = 'presenter-highlights';
  wrapper.innerHTML = `
    <button class="presenter-highlights-toggle" type="button" aria-label="Presentation highlights"
      aria-expanded="false" aria-controls="presenter-highlights-panel" title="Presentation highlights">${icon('tools')}</button>
    <div id="presenter-highlights-panel" class="presenter-highlights-panel" role="group" aria-label="Presentation highlights" hidden>
      <span class="presenter-highlights-title" aria-hidden="true">Highlights</span>
      ${Object.keys(labels).map(mode => `<button type="button" data-highlight-mode="${mode}"
        aria-pressed="false" aria-keyshortcuts="${keys[mode]}">${icon(mode)}<span>${labels[mode]}</span><kbd aria-hidden="true">${keys[mode]}</kbd></button>`).join('')}
      <p class="presenter-highlights-hint">Move, drag, or use arrow keys to point.</p>
    </div>
    <span class="presenter-tool-status" role="status" aria-atomic="true"></span>`;
  const header = stage.querySelector('.presentation-header');
  if (header) header.querySelector('#presenter-toggle')?.before(wrapper);
  if (!wrapper.parentNode) (header || stage).append(wrapper);
  const toggle = wrapper.querySelector('.presenter-highlights-toggle');
  const panel = wrapper.querySelector('.presenter-highlights-panel');
  const status = wrapper.querySelector('.presenter-tool-status');
  const buttons = [...panel.querySelectorAll('button')];
  const restore = document.createElement('button');
  restore.className = 'presenter-unblank';
  restore.type = 'button';
  restore.hidden = true;
  restore.title = 'Show presentation (B)';
  restore.innerHTML = icon('show') + '<span>Show presentation</span><kbd aria-hidden="true">B</kbd>';
  stage.append(restore);
  stage.setAttribute('data-presenter-local', '');
  paintPresenterTools(stage, null);
  const layer = stage.querySelector('.presenter-tool-layer');
  if (!layer) return { state: null, reset() {} };

  let state = null, pending, moveTimer, lingerTimer, touchPointer;
  function setOpen(open, returnFocus = false) {
    panel.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    if (open) (buttons.find(button => button.getAttribute('aria-pressed') === 'true') || buttons[0]).focus();
    else if (returnFocus) toggle.focus({ preventScroll: true });
  }
  function update(next, notify = true) {
    if (next && next.mode !== 'blank' && !next.anchor) next = { ...next, anchor: mapPresenterPoint(stage, next) };
    const changedMode = next?.mode !== state?.mode;
    if (!changedMode && next?.x === state?.x && next?.y === state?.y && next?.visible === state?.visible &&
        next?.anchor?.x === state?.anchor?.x && next?.anchor?.y === state?.anchor?.y) return;
    state = next;
    paintPresenterTools(stage, state);
    if (changedMode) {
      const mode = state?.mode;
      const isBlank = mode === 'blank';
      const wasRestoring = document.activeElement === restore;
      for (const button of buttons) {
        const name = button.dataset.highlightMode;
        button.setAttribute('aria-pressed', String(mode === name));
        if (name === 'blank') button.querySelector('span').textContent = isBlank ? 'Show presentation' : labels.blank;
      }
      toggle.innerHTML = icon(mode || 'tools');
      toggle.title = mode ? 'Presentation highlights · ' + labels[mode] : 'Presentation highlights';
      restore.hidden = !isBlank;
      status.textContent = isBlank ? 'Screen blanked. Press B to show the presentation.'
        : mode ? labels[mode] + ' on. Use arrow keys to point or Escape to stop.'
        : 'Presentation highlights off.';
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
    setOpen(false, panel.contains(document.activeElement));
    update(null, notify);
  }
  function select(mode) {
    if (state?.mode === mode) return reset();
    // Suspend scheduled transitions before changing what the audience sees.
    stage.querySelector('.auto-toggle[aria-pressed="true"]')?.click();
    clearMotion();
    setOpen(false, panel.contains(document.activeElement));
    update({ mode, x: .5, y: .5, visible: mode !== 'laser' });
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
  function consume(event) {
    event.preventDefault();
    event.stopImmediatePropagation();
  }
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
  restore.onclick = () => reset();
  stage.addEventListener('click', event => {
    if (!panel.hidden && !wrapper.contains(event.target)) setOpen(false);
    if (state?.mode === 'blank' && event.target.closest('.presentation-controls, .explore-dock, .playback-tools button:not(.screen-toggle)')) consume(event);
  }, true);
  layer.addEventListener('pointerdown', event => {
    event.stopPropagation();
    if (!state || state.mode === 'blank' || event.button !== 0) return;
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
    if (event.pointerType === 'mouse' || event.pointerId === touchPointer) point(event);
  });
  function dropPoint() {
    if (state?.mode === 'laser') queue({ ...(pending || state), visible: false });
  }
  function finishPoint(event) {
    event.stopPropagation();
    if (touchPointer !== event.pointerId) return;
    if (event.type === 'pointerup') {
      point(event);
      lingerTimer = setTimeout(dropPoint, 650);
    } else dropPoint();
    touchPointer = undefined;
  }
  layer.addEventListener('pointerup', finishPoint);
  layer.addEventListener('pointercancel', finishPoint);
  layer.addEventListener('pointerleave', event => { if (event.pointerType === 'mouse') dropPoint(); });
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
    if (event.altKey || event.ctrlKey || event.metaKey || target.closest?.('input, textarea, select, audio, video, [contenteditable]')) return;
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
    if (key.startsWith('arrow')) {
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
  return { get state() { return state; }, reset };
}
