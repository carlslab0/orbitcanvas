import { t, language, playerLanguage } from '../i18n/index.js';
import { setupNavigator } from '../story/navigator.js';
import { setupStageFocus } from './focus.js';
import { bindClipRange, syncMedia } from '../canvas/media.js';
import { setupPresenterTools, paintPresenterTools, mapPresenterPoint, presenterInkConfig } from './presenter.js';
import { cameraFlight, motionCurve, pointOnCurve } from '../core/story.js';

// Distances, not pointer sampling frequency, determine progress along a
// hand-drawn path. Keep the object opaque until the outer fifth of the move.
// Reverse these exact positions for an entrance. WebM uses the same samples.
export function trailPoints(path, exit, opacity) {
  const points = [{x:0,y:0,offset:0}];
  let total = 0;
  for (const [x,y] of path) {
    const last = points.at(-1);
    const distance = Math.hypot(x-last.x,y-last.y);
    if (!distance) continue;
    total += distance;
    points.push({x,y,offset:total});
  }
  if (!total) return [];
  for (const pt of points) pt.offset /= total;
  const index = points.findIndex(pt=>pt.offset >= .8);
  const a = points[index-1], b = points[index];
  if (b.offset > .8) {
    const t = (.8 - a.offset) / (b.offset - a.offset);
    points.splice(index,0,{x:a.x+(b.x-a.x)*t, y:a.y+(b.y-a.y)*t, offset:.8});
  }
  for (const pt of points) {
    pt.opacity = opacity * Math.min(1,5*(1-pt.offset));
    if (!exit) pt.offset = 1-pt.offset;
  }
  return exit ? points : points.reverse();
}

export function trailKeyframes(path,exit,opacity) {
  return trailPoints(path,exit,opacity).map(({offset,x,y,opacity}) =>
    ({offset,translate:x + 'px ' + y + 'px',opacity}));
}

// Serialized with readerScript, including the projector opened from a local file.
export function motionReduced(world) {
  return world.orbitReduced || matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function runningMotion(world) {
  return world.getAnimations({subtree:true}).filter(animation => {
    const node = animation.effect?.target;
    return (animation === world.orbitFlight || animation === node?.orbitMove || animation === node?.orbitEffect)
      && ['running','paused'].includes(animation.playState);
  });
}

export function controlMotion(world, action, elapsed) {
  const animations = runningMotion(world);
  for (const animation of animations) {
    if (action === 'pause') {
      // Pin the presentation clock immediately. WAAPI pause alone takes
      // effect on a future frame, which can differ between displays.
      const time = elapsed ?? animation.currentTime ?? 0;
      animation.pause();
      animation.currentTime = Math.min(time, animation.effect.getComputedTiming().endTime);
    } else if (action === 'resume') animation.play();
    else animation.finish();
  }
  world.orbitPaused = action === 'pause' && !!animations.length;
  world.refreshMotion?.();
  return animations[0]?.currentTime;
}

export function setupMotionControls(world, panel, stop) {
  const system = matchMedia('(prefers-reduced-motion: reduce)');
  const pause = document.createElement('button'), reduce = document.createElement('button');
  pause.className = 'pause-motion';
  reduce.className = 'reduce-motion';
  reduce.textContent = t('Reduce motion');
  panel.append(pause, reduce);
  function refresh() {
    pause.textContent = world.orbitPaused ? '▶' : 'Ⅱ';
    pause.title = world.orbitPaused ? t('Resume motion') : t('Pause motion');
    pause.setAttribute('aria-label', pause.title);
    pause.setAttribute('aria-pressed', String(!!world.orbitPaused));
    reduce.setAttribute('aria-pressed', String(!!motionReduced(world)));
    reduce.disabled = system.matches;
    reduce.title = system.matches ? t('Reduced motion enabled by your device') : t('Reduce motion');
    reduce.setAttribute('aria-label', reduce.title);
  }
  world.refreshMotion = refresh;
  function change(action) {
    const elapsed = controlMotion(world, action);
    world.dispatchEvent(new CustomEvent('orbit-motion', {detail:{action, elapsed, reduced: !!motionReduced(world)}}));
  }
  function preference() {
    change(motionReduced(world) ? 'finish' : 'resume');
  }
  reduce.onclick = () => {
    world.orbitReduced = !world.orbitReduced;
    preference();
  };
  pause.onclick = () => {
    stop();
    change(world.orbitPaused ? 'resume' : 'pause');
  };
  system.addEventListener('change', preference);
  refresh();
}

export function poseTransform(pose, base) {
  return pose
      ? 'translate(' + (pose.dx || 0) + 'px,' + (pose.dy || 0) + 'px) rotate(' + (pose.rotation || 0)
          + 'deg) scale(' + ((pose.scale ?? 100) / 100) + ') ' + base.transform
      : base.transform;
}

// A long unscripted jump should not sweep several screens of unrelated slides
// past the audience. Keep authored consecutive moves and overview zooms intact.
export function distantJump(from, to, previous, index) {
  if (previous < 0 || index < 0 || Math.abs(previous - index) <= 1 || from.wide || to.wide) return false;
  const a = from.rect, b = to.rect;
  const dx = (a.x - b.x + (a.w - b.w) / 2) / Math.max(1, a.w, b.w);
  const dy = (a.y - b.y + (a.h - b.h) / 2) / Math.max(1, a.h, b.h);
  return Math.hypot(dx, dy) > 3;
}

// Only shared objects move. A newly appearing frame starts at its destination.
// The source transform is preserved so rotations on the artwork survive resets.
// A visit's transform stays separate from the translate/scale of reveal effects.
export function paintPoses(world, poses, visible, previousFrames, timing) {
  if (!poses?.length && !world.orbitPosed) return;
  const next = new Map((poses || []).map(p => [p.itemId, p]));
  const previous = new Set(previousFrames);
  world.orbitPosed = !!next.size;
  for (const node of world.querySelectorAll('.frame-item,[data-heading-id]')) {
    const id = node.dataset.itemId ?? node.dataset.headingId;
    const pose = next.get(id);
    if (!pose && !node.orbitBase) continue;
    const css = node.style;
    const base = node.orbitBase ??= { transform:css.transform, opacity:css.getPropertyValue('--item-opacity') };
    const transform = poseTransform(pose, base);
    const opacity = pose?.opacity == null ? base.opacity : String(pose.opacity / 100);
    const frame = node.closest('.frame');
    const animate = timing && previous.has(frame.dataset.frameId) && frame.classList.contains('is-current')
      && !node.classList.contains('effect-hidden') && visible.get(id) !== false;
    const interrupted = animate && node.orbitMove?.playState === 'running';
    const before = interrupted && getComputedStyle(node);
    // Keep the transform functions in the same order during travel, even
    // when the original artwork already has its own rotation.
    const neutral = 'translate(0px, 0px) rotate(0deg) scale(1) ' + base.transform;
    const start = animate && {
      transform:interrupted ? before.transform : css.transform === base.transform ? neutral : css.transform,
      opacity:interrupted ? before.opacity : css.getPropertyValue('--item-opacity') || '1',
    };
    node.orbitMove?.cancel();
    node.orbitMove = null;
    css.transform = transform;
    css.setProperty('--item-opacity', opacity);
    if (animate) {
      const end = {transform:pose ? css.transform : neutral, opacity:opacity || '1'};
      if (start.transform !== end.transform || +start.opacity !== +end.opacity) {
        node.orbitMove = node.animate([start, end], timing);
        world.orbitPosed = true;
      }
    }
  }
}

// These functions are also embedded in the offline HTML file. Keep them self-contained.
// The editor, live audience and offline reader share the same rendering rules.
// Settle to the previous cue before advancing so a quick double click cannot
// leave an invisible object interactive or a partial animation running.
export function paintEffects(world, visible, cue, overview = false) {
  const playing = new Map((cue || []).map(effect => [effect.itemId, effect]));
  const reduced = motionReduced(world);
  for (const item of world.querySelectorAll('.frame-item,[data-heading-id]')) {
    item.orbitEffect?.cancel();
    item.orbitEffect = null;
    const id = item.dataset.itemId ?? item.dataset.headingId;
    const wasHidden = item.classList.contains('effect-hidden');
    const hidden = visible.get(id) === false;
    item.classList.toggle('effect-hidden', hidden);
    item.inert = hidden || (!overview && !item.closest('.frame.is-current'));
    if (hidden) item.setAttribute('aria-hidden', 'true');
    else item.removeAttribute('aria-hidden');
    if (item.inert) item.querySelectorAll('audio,video').forEach(player => player.pause());
    const effect = playing.get(id);
    if (!effect || reduced || wasHidden === hidden || (!effect.wait && !effect.duration)) continue;
    const off = { opacity: 0 };
    const on = { opacity: Number(item.style.getPropertyValue('--item-opacity') || '1') };
    if (effect.duration && effect.motion === 'rise') {
      off.translate = hidden ? '0 -24px' : '0 24px';
      on.translate = '0 0';
    } else if (effect.duration && effect.motion === 'pop') {
      off.scale = '.72';
      on.scale = '1';
    } else if (effect.duration && effect.motion === 'wipe') {
      off.clipPath = 'inset(0 100% 0 0)';
      on.clipPath = 'inset(0 0 0 0)';
    }
    const keys = effect.motion === 'path' && effect.path
      ? trailKeyframes(effect.path,hidden,on.opacity) : [];
    const animation = item.animate(keys.length ? keys : hidden ? [on, off] : [off, on], {
      duration: effect.duration, delay: effect.wait, easing: 'ease-in-out', fill: 'backwards',
    });
    item.orbitEffect = animation;
    // Do not allow an invisible link to activate in the delay before an entrance.
    if (!hidden && effect.wait) {
      item.inert = true;
      const unlock = () => {
        if (item.orbitEffect === animation) item.inert = false;
      };
      animation.finished.then(unlock, () => {});
    }
  }
}

// Shared by the editor player, projector, portable player and every export.
// Clean fits the complete slide, including small slides on large projectors.
export function stageCamera(view, width, height) {
  const { rect, wide, clean } = view;
  const pad = clean ? 0 : wide ? 90 : 75;
  const scale = Math.min(clean ? Infinity : view.maxScale, (width - 2 * Math.min(pad, width * .12)) / (rect.w || 1),
    (height - 2 * Math.min(pad, height * .12)) / (rect.h || 1));
  const x = width / 2 - (rect.x + rect.w / 2) * scale;
  const y = height / 2 - (rect.y + rect.h / 2) * scale;
  return { x, y, scale };
}

// Keep the spatial context during a flight, even when landing on a clean
// slide. An interrupted flight must never end the next flight early.
export function stageFlight(world, motion, width, height) {
  // A Clean landing hides neighbours at rest. During travel only reveal
  // artwork the camera could cross, including bends, pullbacks and the
  // actual start of an interrupted flight. Between adjacent translate/scale
  // keys each inverse viewport edge stays between its endpoint values.
  const frames = world.querySelectorAll('.frame:not(.free-layer)');
  if (frames.length >= 24 && width && height) {
    let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
    for (const key of motion.effect.getKeyframes()) {
      const m = new DOMMatrixReadOnly(key.transform);
      left = Math.min(left, -m.e / m.a);
      top = Math.min(top, -m.f / m.d);
      right = Math.max(right, (width - m.e) / m.a);
      bottom = Math.max(bottom, (height - m.f) / m.d);
    }
    // Include a margin for the frame shadow. Free artwork can extend
    // beyond its wrapper, so never exclude the free layer by its bounds.
    for (const frame of frames) {
      const {style} = frame;
      const x = parseFloat(style.left), y = parseFloat(style.top);
      frame.classList.toggle('outside-flight', x > right + 64 || y > bottom + 64 ||
        x + parseFloat(style.width) < left - 64 || y + parseFloat(style.height) < top - 64);
    }
  }
  world.classList.add('stage-flight');
  world.orbitFlight = motion;
  const settle = () => {
    if (world.orbitFlight !== motion) return;
    world.classList.remove('stage-flight');
    for (const frame of world.querySelectorAll('.outside-flight')) frame.classList.remove('outside-flight');
    world.orbitFlight = null;
  };
  motion.finished.then(settle, settle);
}

export function paintView(stage, view, cursor, width, height, revealAll = false, cue, previousFrames, timing) {
  const { wide, frameIds, initial, effects } = view;
  const { x, y, scale } = stageCamera(view, width, height);
  const world = stage.querySelector('.world');
  world.style.setProperty('--edge-font', 13 / scale + 'px');
  world.style.transform = 'translate(' + x + 'px,' + y + 'px) scale(' + scale + ')';
  stage.classList.toggle('is-group', wide && !view.overview);
  stage.classList.toggle('is-overview', !!view.overview);
  stage.classList.toggle('clean-stage', !!view.clean);
  const frames = new Set(frameIds);
  for (const frame of world.querySelectorAll('.frame')) {
    frame.classList.toggle('is-current', frames.has(frame.dataset.frameId));
  }
  for (const edge of world.querySelectorAll('.connection,[data-edge-from]')) {
    const { from, to, edgeFrom, edgeTo } = edge.dataset;
    const ids = from ? [from, to] : (edgeFrom + ' ' + edgeTo).split(' ').filter(Boolean);
    edge.classList.toggle('outside-step', !ids.length || ids.some(id => !frames.has(id)));
  }
  const visible = new Map(initial);
  for (const group of effects.slice(0, cursor)) {
    for (const effect of group) visible.set(effect.itemId, effect.kind !== 'fade-out');
  }
  paintPoses(world, view.poses, visible, previousFrames, timing);
  paintEffects(world, revealAll ? new Map() : visible, cue, view.overview);
}

// Store a world-space focal point so projector and presenter can have different aspect ratios.
// Individual transforms compose outside the animated story transform, leaving the stop untouched.
export function paintExploration(world, state) {
  world.classList.toggle('stage-explore', !!state);
  world.style.scale = '';
  world.style.translate = '';
  if (!state) return;
  for (const animation of world.getAnimations()) animation.cancel();
  const viewport = world.parentElement;
  const base = new DOMMatrixReadOnly(world.style.transform);
  const x = viewport.clientWidth / 2 - (base.e + state.x * base.a) * state.zoom;
  const y = viewport.clientHeight / 2 - (base.f + state.y * base.a) * state.zoom;
  world.style.translate = x + 'px ' + y + 'px';
  world.style.scale = String(state.zoom);
}

export function setupExploration(stage, panel, pause, report) {
  const viewport = stage.querySelector('.viewport');
  const world = viewport.querySelector('.world');
  const toggle = document.createElement('button');
  toggle.className = 'explore-toggle';
  toggle.title = t('Explore freely (E)');
  toggle.setAttribute('aria-label', toggle.title);
  toggle.setAttribute('aria-pressed', 'false');
  toggle.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="10" cy="10" r="7"/><path d="M15 15l6 6M7 10h6M10 7v6"/></svg>';
  panel.prepend(toggle);
  const dock = document.createElement('div');
  dock.className = 'explore-dock';
  dock.hidden = true;
  dock.innerHTML = '<span>' + t('Drag to pan · Tap to zoom') + '</span><button aria-label="' + t('Zoom out') + '" title="' + t('Zoom out (−)') + '">−</button><output></output><button aria-label="' + t('Zoom in') + '" title="' + t('Zoom in (+)') + '">+</button><button title="' + t('Return to this view (Esc)') + '">' + t('Back to story') + '</button>';
  stage.append(dock);
  const [, minus, percent, plus, resume] = dock.children;
  let state, notification;
  const pointers = new Map();
  function paint() {
    paintExploration(world, state);
    if (!state) return;
    percent.textContent = Math.round(state.zoom * 100) + '%';
    minus.disabled = state.zoom <= .25;
    plus.disabled = state.zoom >= 12;
    if (report && !notification) notification = requestAnimationFrame(() => { notification = null; report(); });
  }
  function begin(saved) {
    if (state) return;
    pause();
    const base = new DOMMatrixReadOnly(world.style.transform);
    state = saved ? { ...saved } : {
      x: (viewport.clientWidth / 2 - base.e) / base.a,
      y: (viewport.clientHeight / 2 - base.f) / base.a,
      zoom: 1,
    };
    toggle.setAttribute('aria-pressed', 'true');
    dock.hidden = false;
    stage.classList.add('exploring');
    paint();
  }
  function reset(notify = true) {
    if (!state) return;
    state = null;
    pointers.clear();
    if (notification) cancelAnimationFrame(notification);
    notification = null;
    if (dock.contains(document.activeElement)) toggle.focus({ preventScroll: true });
    toggle.setAttribute('aria-pressed', 'false');
    dock.hidden = true;
    stage.classList.remove('exploring');
    paint();
    if (notify) report?.();
  }
  function move(factor, from = { x: 0, y: 0 }, to = from) {
    begin();
    const scale = new DOMMatrixReadOnly(world.style.transform).a;
    const zoom = Math.max(.25, Math.min(12, state.zoom * factor));
    state.x += (from.x / state.zoom - to.x / zoom) / scale;
    state.y += (from.y / state.zoom - to.y / zoom) / scale;
    state.zoom = zoom;
    paint();
  }
  function point(event) {
    const rect = viewport.getBoundingClientRect();
    return { x: event.clientX - rect.left - rect.width / 2, y: event.clientY - rect.top - rect.height / 2 };
  }
  function gesture() {
    const [a, b] = pointers.values();
    return b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2,
      distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) } : { x: a.x, y: a.y, distance: 1 };
  }
  viewport.addEventListener('wheel', event => {
    if (event.target.closest('audio,video') || !event.deltaY) return;
    event.preventDefault();
    const amount = event.deltaY * (event.deltaMode ? 30 : 1);
    move(Math.exp(-Math.max(-1, Math.min(1, amount * (event.ctrlKey ? .009 : .002)))), point(event));
  }, { passive: false });
  viewport.addEventListener('pointerdown', event => {
    if (event.button !== 0 || event.target.closest('audio,video') || pointers.size >= 2) return;
    const start = point(event);
    pointers.set(event.pointerId, { ...start, start, tap: !!state });
    if (pointers.size > 1) {
      begin();
      for (const p of pointers.values()) p.tap = false;
    }
    if (state) viewport.setPointerCapture(event.pointerId);
  });
  viewport.addEventListener('pointermove', event => {
    const pointer = pointers.get(event.pointerId);
    if (!pointer) return;
    const before = gesture();
    const p = point(event);
    if (Math.hypot(p.x - pointer.start.x, p.y - pointer.start.y) > 5) pointer.tap = false;
    Object.assign(pointer, p);
    if (!state) return;
    const after = gesture();
    move(after.distance / before.distance, before, after);
  });
  function release(event) {
    const pointer = pointers.get(event.pointerId);
    pointers.delete(event.pointerId);
    if (event.type === 'pointerup' && state && pointer?.tap) move(1.7, point(event));
  }
  viewport.addEventListener('pointerup', release);
  viewport.addEventListener('pointercancel', release);
  viewport.addEventListener('pointerleave', release);
  viewport.addEventListener('click', event => {
    if (!state || event.target.closest('audio,video')) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);
  minus.onclick = () => move(1 / 1.4);
  plus.onclick = () => move(1.4);
  resume.onclick = () => reset();
  toggle.onclick = () => state ? reset() : begin();
  stage.addEventListener('cancel', event => {
    if (state) { event.preventDefault(); reset(); }
  });
  stage.addEventListener('close', () => reset(false));
  stage.querySelector('.presentation-controls').addEventListener('click', event => {
    if (event.target.closest('button:not(#presentation-path,.stop-finder,#presentation-overview)')) reset();
  }, true);
  window.addEventListener('keydown', event => {
    if (!stage.isConnected || (stage.matches('dialog') && !stage.open) ||
        event.altKey || event.metaKey || event.ctrlKey || event.target.closest?.('#stop-finder,select,audio,video,input,textarea')) return;
    const key = event.key.toLowerCase();
    if (key === 'e' && !event.repeat) toggle.click();
    else if (['=', '+', '-'].includes(key)) move(key === '-' ? 1 / 1.4 : 1.4);
    else if (!state) return;
    else if (['escape', '0', 'arrowright', 'arrowleft', 'pageup', 'pagedown'].includes(key)) reset();
    else if (key === 'o') return; // Overview records the current exploration before clearing it.
    else if (key === ' ' && !event.target.closest('button')) reset();
    else return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);
  return { get state() { return state; }, reset, paint, restore: begin };
}

// Shared by Present, the standalone HTML reader and the hosted viewer.
// Keep this function self-contained so readerScript can embed it.
export function setupPlaybackTools(stage, next, back, ended, restart, report) {
  const panel = document.createElement('div');
  panel.className = 'playback-tools';
  panel.innerHTML = `<button class="auto-toggle" title="${t('Start autoplay')}" aria-label="${t('Start autoplay')}" aria-pressed="false">▶︎</button>
    <select aria-label="${t('Autoplay interval')}" title="${t('Time per step')}">
      <option value="2">2s</option><option value="5" selected>5s</option><option value="10">10s</option>
      <option value="15">15s</option><option value="30">30s</option><option value="60">60s</option>
    </select>
    <button class="repeat-toggle" aria-pressed="false" aria-label="${t('Loop presentation')}" title="${t('Loop presentation')}">↻</button>
    <button class="screen-toggle" title="${t('Full screen')}" aria-label="${t('Full screen')}">
      <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 7V2h5m6 0h5v5m0 6v5h-5m-6 0H2v-5"/></svg>
    </button>`;
  const header = stage.querySelector('.presentation-header');
  if (header) header.querySelector('#presenter-toggle').before(panel);
  else stage.append(panel);
  const [toggle, speed, repeat, screen] = panel.children;
  const canvas = stage.querySelector('.viewport');
  // A full-bleed slide may have artwork underneath the navigation bars.
  // Leave them available while operating a keyboard or a pointer control.
  let idleTimer;
  function showControls() {
    stage.classList.remove('stage-idle');
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => stage.classList.add('stage-idle'), 2400);
  }
  for (const event of ['pointermove', 'pointerdown', 'keydown', 'focusin']) {
    stage.addEventListener(event, showControls, true);
  }
  showControls();
  let timer, start, ownsScreen = false;
  function showPlayIcon(playing) {
    toggle.innerHTML = '<svg aria-hidden="true" viewBox="0 0 16 16" width="15" height="15" fill="currentColor"><path d="' +
      (playing ? 'M3 2h3.5v12H3zm6.5 0H13v12H9.5z' : 'M3 1.5 14 8 3 14.5Z') + '"/></svg>';
  }
  showPlayIcon(false);
  function play(active) {
    clearTimeout(timer);
    timer = undefined;
    showPlayIcon(active);
    toggle.title = active ? t('Pause autoplay') : t('Start autoplay');
    toggle.setAttribute('aria-label', toggle.title);
    toggle.setAttribute('aria-pressed', String(active));
    if (!active) return;
    let interval = Number(speed.value) * 1000;
    for (const animation of runningMotion(canvas.querySelector('.world'))) {
      const remaining = animation.effect.getComputedTiming().endTime - (animation.currentTime || 0);
      interval = Math.max(interval, remaining + 250);
    }
    timer = setTimeout(() => {
      if (!stage.isConnected || (stage.matches('dialog') && !stage.open)) return play(false);
      if (ended()) {
        if (repeat.getAttribute('aria-pressed') !== 'true') return play(false);
        restart();
      } else next();
      play(true);
    }, interval);
  }
  function stop() { if (timer) play(false); }
  const world = canvas.querySelector('.world');
  setupMotionControls(world, panel, stop);
  const explore = setupExploration(stage, panel, () => {
    stop();
    controlMotion(world, 'finish');
  }, report);
  toggle.onclick = () => {
    explore.reset();
    if (timer) return stop();
    if (world.orbitPaused) panel.querySelector('.pause-motion').click();
    if (ended()) restart();
    play(true);
  };
  repeat.onclick = () => repeat.setAttribute('aria-pressed', String(repeat.getAttribute('aria-pressed') !== 'true'));
  speed.onchange = () => { if (timer) play(true); };
  screen.hidden = !document.fullscreenEnabled;
  screen.onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else {
        await document.documentElement.requestFullscreen();
        ownsScreen = true;
      }
    } catch { screen.title = t('Full screen is unavailable in this window'); }
  };
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement) ownsScreen = false;
    screen.title = document.fullscreenElement ? t('Exit full screen') : t('Full screen');
    screen.setAttribute('aria-label', screen.title);
  });
  stage.addEventListener('close', () => {
    stop();
    if (ownsScreen && document.fullscreenElement) document.exitFullscreen().catch(() => {});
  });
  stage.addEventListener('click', event => {
    // Choosing Pen pauses a running show once. If the presenter explicitly
    // resumes autoplay, completing a stroke should not pause it again.
    if (stage.dataset.presenterTool === 'pen' && event.target.closest('.presenter-tool-layer')) return;
    if (canvas.contains(event.target) || event.target.closest('.presentation-controls')) stop();
  }, true);
  stage.addEventListener('keydown', event => {
    if (event.target.closest('select')) return event.stopPropagation();
    if (['ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'o', 'O'].includes(event.key) ||
        (event.key === ' ' && !event.target.closest('button'))) stop();
  });
  canvas.addEventListener('play', stop, true);
  canvas.addEventListener('touchstart', event => {
    start = !explore.state && event.touches.length === 1 && !event.target.closest('audio,video') ? event.touches[0] : null;
  }, { passive: true });
  canvas.addEventListener('touchcancel', () => { start = null; });
  canvas.addEventListener('touchend', event => {
    if (!start || explore.state) { start = null; return; }
    const dx = event.changedTouches[0].clientX - start.clientX;
    const dy = event.changedTouches[0].clientY - start.clientY;
    start = null;
    if (Math.abs(dx) < 48 || Math.abs(dx) < 1.5 * Math.abs(dy)) return;
    if (event.cancelable) event.preventDefault();
    stop();
    if (dx < 0) next();
    else back();
  }, { passive: false });
  return explore;
}

export function startReader(data, live = false, localSession) {
  document.documentElement.lang = language;
  document.body.innerHTML = '<main class="presentation"><div class="viewport"><div class="world"></div></div></main>';
  const stage = document.querySelector('.presentation');
  const world = stage.querySelector('.world');
  setupStageFocus(stage);
  let index = 0, cursor = 0, detail, lastSequence = -1;
  let previous, forward, progress, lastView, lastIndex, motion, explore, liveZoom;
  world.style.transition = 'none';
  function load(snapshot) {
    data = snapshot;
    document.title = data.title;
    lastView = null;
    world.parentElement.querySelector(':scope > .canvas-surface')?.remove();
    if (data.surface) world.insertAdjacentHTML('beforebegin', data.surface);
    world.innerHTML = data.html;
  }
  function draw(animateCue = false, returning = false) {
    if (!data) return;
    const view = detail || data.steps[index] || data.overview;
    if (world.orbitPaused || (lastView === view && world.orbitFlight)) controlMotion(world, 'finish');
    const initial = new DOMMatrixReadOnly(getComputedStyle(world).transform);
    if (lastView !== view) {
      if (!live && lastView) presenterTools.clearInk();
      motion?.cancel();
      world.querySelectorAll('audio,video').forEach(player => player.pause());
      if (lastView && !motionReduced(world)) {
        const reverse = lastIndex === index + 1;
        const settings = reverse ? lastView : view;
        if (settings.travel !== 'cut' && !distantJump(lastView, view, lastIndex, index)) {
          const destination = stageCamera(view, innerWidth, innerHeight);
          motion = world.animate(...cameraFlight(lastView.rect, view.rect, initial,
            destination.scale, innerWidth, innerHeight, settings, reverse));
          stageFlight(world, motion, innerWidth, innerHeight);
        }
      }
    }
    paintView(stage, view, cursor, innerWidth, innerHeight, false,
      animateCue ? view.effects[cursor - 1] : undefined, lastView?.frameIds,
      lastView !== view && motion?.playState === 'running' ? motion.effect.getTiming() : undefined);
    if (live) paintExploration(world, liveZoom);
    else if (explore?.state) explore.paint();
    syncMedia(world, view, live, returning);
    lastView = view;
    lastIndex = index;
    if (!live) {
      previous.disabled = !detail && !cursor && index < 0;
      forward.disabled = !detail && index === data.steps.length - 1 && cursor >= view.effects.length;
      progress.dataset.stopId = view.id || '';
      progress.textContent = detail ? t('Frame detail') : index < 0 ? t('Overview') : (index + 1) + ' / ' + data.steps.length;
    }
  }
  window.addEventListener('resize', () => { motion?.cancel(); draw(); });
  if (live) {
    matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', () => {
      if (motionReduced(world)) controlMotion(world, 'finish');
    });
    const session = localSession || location.hash.slice(1);
    const receive = event => {
      const msg = event.data;
      if (msg?.session !== session ||
          !Number.isInteger(msg.sequence) || msg.sequence <= lastSequence) return;
      lastSequence = msg.sequence;
      if (msg.reduced != null) world.orbitReduced = msg.reduced;
      if (msg.clock) return controlMotion(world, msg.clock.action, msg.clock.elapsed);
      if (msg.toolsOnly) return paintPresenterTools(stage, msg.presenter);
      if (!msg.motionOnly) paintPresenterTools(stage, msg.presenter);
      liveZoom = msg.explore;
      if (msg.motionOnly && data) {
        if (liveZoom) controlMotion(world, 'finish');
        return paintExploration(world, liveZoom);
      }
      if (msg.snapshot) load(msg.snapshot);
      index = msg.index;
      cursor = msg.cursor;
      detail = msg.detail;
      stage.classList.toggle('hide-story-path', msg.hidePath);
      draw(msg.animateCue === true, msg.returning === true);
    };
    if (localSession) {
      const channel = new MessageChannel();
      channel.port1.onmessage = receive;
      opener?.postMessage({ session, ready: true }, '*', [channel.port2]);
    } else {
      window.addEventListener('message', event => {
        if (event.origin === location.origin && event.source === opener) receive(event);
      });
      opener?.postMessage({ session, ready: true }, location.origin);
    }
    return;
  }
  load(data);
  const controls = document.createElement('nav');
  controls.className = 'presentation-controls';
  controls.innerHTML = '<button class="presentation-button" aria-label="' + t('Previous') + '">←</button><span id="presentation-progress"></span><button class="presentation-button" aria-label="' + t('Next') + '">→</button><button class="presentation-button" aria-label="' + t('Overview') + '">⌂</button>';
  stage.append(controls);
  const overview = controls.lastElementChild;
  overview.id = 'presentation-overview';
  [previous, progress, forward] = controls.children;
  const presenterTools = setupPresenterTools(stage, () => {});
  const blank = () => presenterTools.state?.mode === 'blank';
  function advance(delta) {
    if (blank()) return;
    if (detail) return journey.back();
    const animateCue = delta > 0 && cursor < (data.steps[index]?.effects.length || 0);
    if (animateCue) cursor++;
    else if (delta < 0 && cursor) cursor--;
    else if (index + delta >= -1 && index + delta < data.steps.length) {
      index += delta;
      cursor = delta > 0 ? 0 : data.steps[index]?.effects.length || 0;
    }
    draw(animateCue);
  }
  explore = setupPlaybackTools(stage, () => advance(1), () => advance(-1),
    () => forward.disabled, () => { if (!blank()) { index = 0; cursor = 0; draw(); } });
  const journey = setupNavigator(stage, () => ({
    steps: data.steps, index, cursor, details: data.details || [],
    detailId: detail?.frameId, exploration: explore.state, exitExplore: explore.reset, routeId: data.activeRouteId,
  }), (number, reveal, options) => {
    if (blank()) return;
    explore.reset();
    detail = options.detail;
    index = number;
    cursor = Math.min(reveal, data.steps[index]?.effects.length || 0);
    draw(false, options.returning);
    if (options.exploration) explore.restore(options.exploration);
  }, paintView, () => data);
  previous.onclick = () => advance(-1);
  forward.onclick = () => advance(1);
  overview.onclick = () => journey.jump(-1);
  stage.querySelector('.viewport').onclick = event => {
    if (blank()) return;
    if (event.target.closest('audio,video')) return;
    const link = event.target.closest('[data-link],[data-jump-id]');
    if (link?.dataset.link) {
      const url = new URL(link.dataset.link);
      if (['http:', 'https:'].includes(url.protocol)) window.open(url.href, '_blank', 'noopener,noreferrer');
      return;
    }
    if (link?.dataset.jumpId) {
      const destination = data.steps.findIndex(step => step.id === link.dataset.jumpId);
      if (destination >= 0 && (detail || destination !== index)) {
        return journey.jump(destination, 0, { fromMap: true });
      }
    }
    if (detail) return advance(1);
    const frameId = event.target.closest('.frame:not(.free-layer)')?.dataset.frameId;
    const wide = data.steps[index]?.wide && data.steps[index].frameIds.includes(frameId);
    const jump = (index < 0 || wide) && frameId ? data.steps.findIndex(step => step.frameId === frameId) : -1;
    if (jump >= 0) journey.jump(jump, 0, { fromMap: true });
    else if ((wide || index < 0) && frameId && data.details?.some(view => view.frameId === frameId)) {
      journey.jump(index, 0, { fromMap: true, detail: data.details.find(view => view.frameId === frameId) });
    } else advance(1);
  };
  window.onkeydown = event => {
    if (event.target.closest('#stop-finder,audio,video,input,textarea,select')) return;
    if (event.key === 'Enter' && event.target.matches('[role="link"]')) return event.target.click();
    if (event.key === 'ArrowLeft' || event.key === 'PageUp') advance(-1);
    if (event.key === 'ArrowRight' || event.key === 'PageDown' || (event.key === ' ' && event.target === document.body)) advance(1);
    if (event.key.toLowerCase() === 'o') overview.click();
  };
  draw();
  return snapshot => {
    journey.dismiss();
    detail = undefined;
    const id = data.steps[index]?.id;
    const updated = snapshot.steps.findIndex(step => step.id === id);
    index = index < 0 ? -1 : updated >= 0 ? updated : Math.min(index, snapshot.steps.length - 1);
    cursor = updated < 0 ? 0 : Math.min(cursor, snapshot.steps[updated].effects.length);
    explore.reset();
    presenterTools.clearInk();
    load(snapshot);
    journey.refresh();
    draw();
  };
}

export async function embedPictures(snapshot) {
  const container = document.createElement('template');
  container.innerHTML = snapshot.html;
  const failed = [];
  for (const img of container.content.querySelectorAll('img')) {
    if (img.src.startsWith('data:')) continue;
    try {
      const response = await fetch(img.src, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(8000) });
      const blob = await response.blob();
      if (!response.ok || !/^image\/(png|jpeg|webp|gif)$/i.test(blob.type)) throw Error();
      const reader = new FileReader();
      img.src = await new Promise((resolve, reject) => {
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
      await img.decode();
    } catch {
      failed.push(img);
    }
  }
  if (failed.length && !confirm(failed.length + (' ' + t('remote image(s) could not be embedded. Export with placeholders?')))) return false;
  for (const img of failed) img.replaceWith(document.createTextNode(img.alt || t('Image unavailable')));
  snapshot.html = container.innerHTML;
  return true;
}

export function readerScript() {
  const script = [motionReduced, runningMotion, controlMotion, setupMotionControls, poseTransform, distantJump, paintPoses, setupNavigator, motionCurve, pointOnCurve, cameraFlight, trailPoints, trailKeyframes, paintEffects, stageCamera, stageFlight, paintView, paintExploration, setupExploration, setupPlaybackTools, setupStageFocus, bindClipRange, syncMedia, mapPresenterPoint, presenterInkConfig, paintPresenterTools, setupPresenterTools, startReader].join('\n');
  return playerLanguage(script) + script;
}

export function offlineFile(data, css) {
  const json = JSON.stringify(data).replaceAll('<', '\\u003c');
  return `<!doctype html><html lang="${language}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Orbit</title>
  <style>${css}</style><body><script>${readerScript()}\nstartReader(${json});</script></body></html>`;
}

// A plan entry with no cursor shows all the artwork, matching classic PDF
// and PowerPoint exports. A numeric cursor captures that reveal exactly.
export function staticSlides(snapshot, plan, hidePath = false, textOnly = false) {
  const stage = document.createElement('div');
  stage.className = 'presentation';
  const template = document.createElement('template');
  template.innerHTML = (snapshot.surface || '') + '<div class="world" style="transition:none">' + snapshot.html + '</div>';
  if (textOnly) {
    for (const media of template.content.querySelectorAll('[src]')) media.removeAttribute('src');
    for (const surface of template.content.querySelectorAll('[style*="url("]')) surface.style.backgroundImage = 'none';
  }
  stage.append(template.content);
  stage.querySelectorAll('audio,video').forEach(player => {
    const card = player.parentElement;
    card.dataset.mediaLabel = player.getAttribute('aria-label') || '';
    if (!textOnly && player.tagName === 'AUDIO') card.remove();
    else player.remove();
  });
  stage.classList.toggle('hide-story-path', hidePath);
  const pages = plan || snapshot.steps.map((_, index) => ({ index }));
  // Serialize one page at a time. Materializing a long story up front would
  // duplicate every embedded photo once per stop and once per reveal.
  return {
    length: pages.length,
    *[Symbol.iterator]() {
      for (const { index, cursor } of pages) {
        const view = snapshot.steps[index];
        paintView(stage, view, cursor ?? 0, 1280, 720, cursor == null);
        const copy = cursor == null ? stage : stage.cloneNode(true);
        if (copy !== stage) copy.querySelectorAll('.effect-hidden').forEach(element => element.remove());
        yield { html: copy.innerHTML, width: 1280, height: 720, className: stage.className,
          stop: { id: view.id, label: view.label, section: view.section, cursor } };
      }
    },
  };
}
