import { motionCurve, pointOnCurve } from './story.js';

// These functions are also embedded in the offline HTML file. Keep them self-contained.
export function paintView(stage, view, cursor, width, height, revealAll = false) {
  const { rect, wide, frameIds, initial, effects } = view;
  const pad = wide ? 90 : 75;
  const scale = Math.min(view.maxScale, (width - 2 * Math.min(pad, width * .12)) / (rect.w || 1),
    (height - 2 * Math.min(pad, height * .12)) / (rect.h || 1));
  const x = width / 2 - (rect.x + rect.w / 2) * scale;
  const y = height / 2 - (rect.y + rect.h / 2) * scale;
  const world = stage.querySelector('.world');
  world.style.transform = 'translate(' + x + 'px,' + y + 'px) scale(' + scale + ')';
  stage.classList.toggle('is-group', wide && !view.overview);
  stage.classList.toggle('is-overview', !!view.overview);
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
  for (const effect of effects.slice(0, cursor)) visible.set(effect.itemId, effect.kind !== 'fade-out');
  for (const item of world.querySelectorAll('.frame-item')) {
    const hidden = !revealAll && visible.get(item.dataset.itemId) === false;
    item.classList.toggle('effect-hidden', hidden);
    item.inert = hidden || !item.closest('.frame.is-current');
    if (item.inert) item.querySelectorAll('audio,video').forEach(player => player.pause());
  }
}

// Shared by Present, the standalone HTML reader and the hosted viewer.
// Keep this function self-contained so readerScript can embed it.
export function setupPlaybackTools(stage, next, back, ended, restart) {
  const panel = document.createElement('div');
  panel.className = 'playback-tools';
  panel.innerHTML = `<button class="auto-toggle" title="Start autoplay" aria-label="Start autoplay" aria-pressed="false">▶</button>
    <select aria-label="Autoplay interval" title="Time per step">
      <option value="2">2s</option><option value="5" selected>5s</option><option value="10">10s</option>
      <option value="15">15s</option><option value="30">30s</option><option value="60">60s</option>
    </select>
    <button class="repeat-toggle" aria-pressed="false" aria-label="Loop presentation" title="Loop presentation">↻</button>
    <button class="screen-toggle" title="Full screen" aria-label="Full screen">
      <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 7V2h5m6 0h5v5m0 6v5h-5m-6 0H2v-5"/></svg>
    </button>`;
  const header = stage.querySelector('.presentation-header');
  if (header) header.querySelector('#presenter-toggle').before(panel);
  else stage.append(panel);
  const [toggle, speed, repeat, screen] = panel.children;
  const canvas = stage.querySelector('.viewport');
  let timer, start, ownsScreen = false;
  function play(active) {
    clearTimeout(timer);
    timer = undefined;
    toggle.textContent = active ? 'Ⅱ' : '▶';
    toggle.title = active ? 'Pause autoplay' : 'Start autoplay';
    toggle.setAttribute('aria-label', toggle.title);
    toggle.setAttribute('aria-pressed', String(active));
    if (active) timer = setTimeout(() => {
      if (!stage.isConnected || (stage.matches('dialog') && !stage.open)) return play(false);
      if (ended()) {
        if (repeat.getAttribute('aria-pressed') !== 'true') return play(false);
        restart();
      } else next();
      play(true);
    }, Number(speed.value) * 1000);
  }
  function stop() { if (timer) play(false); }
  toggle.onclick = () => {
    if (timer) return stop();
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
    } catch { screen.title = 'Full screen is unavailable in this window'; }
  };
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement) ownsScreen = false;
    screen.title = document.fullscreenElement ? 'Exit full screen' : 'Full screen';
    screen.setAttribute('aria-label', screen.title);
  });
  stage.addEventListener('close', () => {
    stop();
    if (ownsScreen && document.fullscreenElement) document.exitFullscreen().catch(() => {});
  });
  stage.addEventListener('click', event => {
    if (canvas.contains(event.target) || event.target.closest('.presentation-controls')) stop();
  }, true);
  stage.addEventListener('keydown', event => {
    if (event.target.closest('select')) return event.stopPropagation();
    if (['ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'o', 'O'].includes(event.key) ||
        (event.key === ' ' && !event.target.closest('button'))) stop();
  });
  canvas.addEventListener('play', stop, true);
  canvas.addEventListener('touchstart', event => {
    start = event.touches.length === 1 && !event.target.closest('audio,video') ? event.touches[0] : null;
  }, { passive: true });
  canvas.addEventListener('touchcancel', () => { start = null; });
  canvas.addEventListener('touchend', event => {
    if (!start) return;
    const dx = event.changedTouches[0].clientX - start.clientX;
    const dy = event.changedTouches[0].clientY - start.clientY;
    start = null;
    if (Math.abs(dx) < 48 || Math.abs(dx) < 1.5 * Math.abs(dy)) return;
    if (event.cancelable) event.preventDefault();
    stop();
    if (dx < 0) next();
    else back();
  }, { passive: false });
}

export function startReader(data, live = false, localSession) {
  document.body.innerHTML = '<main class="presentation"><div class="viewport"><div class="world"></div></div></main>';
  const stage = document.querySelector('.presentation');
  const world = stage.querySelector('.world');
  let index = 0, cursor = 0, detail, lastSequence = -1;
  let previous, forward, progress, lastView, lastIndex, motion;
  world.style.transition = 'none';
  function load(snapshot) {
    data = snapshot;
    document.title = data.title;
    lastView = null;
    world.innerHTML = data.html;
  }
  function draw() {
    if (!data) return;
    const view = detail || data.steps[index] || data.overview;
    const initial = new DOMMatrixReadOnly(getComputedStyle(world).transform);
    paintView(stage, view, cursor, innerWidth, innerHeight);
    if (lastView !== view) {
      motion?.cancel();
      world.querySelectorAll('audio,video').forEach(player => player.pause());
      if (lastView && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        const reverse = lastIndex === index + 1;
        const settings = reverse ? lastView : view;
        const origin = { x: (innerWidth / 2 - initial.e) / initial.a,
          y: (innerHeight / 2 - initial.f) / initial.a, w: 0, h: 0 };
        const curve = motionCurve(origin, view.rect, reverse ? -settings.bend : settings.bend);
        const destination = new DOMMatrixReadOnly(world.style.transform);
        const keys = Array.from({ length: 25 }, (_, i) => {
          const point = pointOnCurve(curve, i / 24);
          const scale = initial.a * (destination.a / initial.a) ** (i / 24);
          const x = innerWidth / 2 - point.x * scale, y = innerHeight / 2 - point.y * scale;
          return { transform: 'translate(' + x + 'px,' + y + 'px) scale(' + scale + ')' };
        });
        motion = world.animate(keys, { duration: settings.duration, easing: 'cubic-bezier(.27,.73,.26,1)' });
      }
    }
    lastView = view;
    lastIndex = index;
    if (!live) {
      previous.disabled = !cursor && index < 0;
      forward.disabled = index === data.steps.length - 1 && cursor >= view.effects.length;
      progress.textContent = index < 0 ? 'Overview' : (index + 1) + ' / ' + data.steps.length;
    }
  }
  window.addEventListener('resize', () => { motion?.cancel(); draw(); });
  if (live) {
    const session = localSession || location.hash.slice(1);
    const receive = event => {
      const msg = event.data;
      if (msg?.session !== session ||
          !Number.isInteger(msg.sequence) || msg.sequence <= lastSequence) return;
      lastSequence = msg.sequence;
      if (msg.snapshot) load(msg.snapshot);
      index = msg.index;
      cursor = msg.cursor;
      detail = msg.detail;
      stage.classList.toggle('hide-story-path', msg.hidePath);
      draw();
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
  controls.innerHTML = '<button class="presentation-button" aria-label="Previous">←</button><span id="presentation-progress"></span><button class="presentation-button" aria-label="Next">→</button><button class="presentation-button" aria-label="Overview">⌂</button>';
  stage.append(controls);
  [previous, progress, forward] = controls.children;
  function advance(delta) {
    if (delta > 0 && cursor < (data.steps[index]?.effects.length || 0)) cursor++;
    else if (delta < 0 && cursor) cursor--;
    else if (index + delta >= -1 && index + delta < data.steps.length) {
      index += delta;
      cursor = delta > 0 ? 0 : data.steps[index]?.effects.length || 0;
    }
    draw();
  }
  setupPlaybackTools(stage, () => advance(1), () => advance(-1),
    () => forward.disabled, () => { index = 0; cursor = 0; draw(); });
  previous.onclick = () => advance(-1);
  forward.onclick = () => advance(1);
  controls.lastElementChild.onclick = () => { index = -1; cursor = 0; draw(); };
  stage.querySelector('.viewport').onclick = event => {
    if (event.target.closest('audio,video')) return;
    const link = event.target.closest('[data-link],[data-jump-id]');
    if (link?.dataset.link) {
      const url = new URL(link.dataset.link);
      if (['http:', 'https:'].includes(url.protocol)) window.open(url.href, '_blank', 'noopener,noreferrer');
      return;
    }
    if (link?.dataset.jumpId) {
      const destination = data.steps.findIndex(step => step.id === link.dataset.jumpId);
      if (destination >= 0 && destination !== index) {
        index = destination;
        cursor = 0;
        draw();
        return;
      }
    }
    const frameId = event.target.closest('.frame')?.dataset.frameId;
    const wide = data.steps[index]?.wide && data.steps[index].frameIds.includes(frameId);
    const jump = (index < 0 || wide) && frameId ? data.steps.findIndex(step => step.frameId === frameId) : -1;
    if (jump < 0) advance(1);
    else { index = jump; cursor = 0; draw(); }
  };
  window.onkeydown = event => {
    if (event.target.closest('audio,video')) return;
    if (event.key === 'Enter' && event.target.matches('[role="link"]')) return event.target.click();
    if (event.key === 'ArrowLeft' || event.key === 'PageUp') advance(-1);
    if (event.key === 'ArrowRight' || event.key === 'PageDown' || (event.key === ' ' && event.target === document.body)) advance(1);
    if (event.key.toLowerCase() === 'o') controls.lastElementChild.click();
  };
  draw();
  return snapshot => {
    const id = data.steps[index]?.id;
    const updated = snapshot.steps.findIndex(step => step.id === id);
    index = index < 0 ? -1 : updated >= 0 ? updated : Math.min(index, snapshot.steps.length - 1);
    cursor = updated < 0 ? 0 : Math.min(cursor, snapshot.steps[updated].effects.length);
    load(snapshot);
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
  if (failed.length && !confirm(failed.length + ' remote image(s) could not be embedded. Export with placeholders?')) return false;
  for (const img of failed) img.replaceWith(document.createTextNode(img.alt || 'Image unavailable'));
  snapshot.html = container.innerHTML;
  return true;
}

export function readerScript() {
  return [motionCurve, pointOnCurve, paintView, setupPlaybackTools, startReader].join('\n');
}

export function offlineFile(data, css) {
  const json = JSON.stringify(data).replaceAll('<', '\\u003c');
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Orbit</title>
  <style>${css}</style><body><script>${readerScript()}\nstartReader(${json});</script></body></html>`;
}

export function staticSlides(snapshot) {
  const stage = document.createElement('div');
  stage.className = 'presentation';
  stage.innerHTML = '<div class="world" style="transition:none">' + snapshot.html + '</div>';
  stage.querySelectorAll('audio,video').forEach(player => {
    if (player.tagName === 'AUDIO') player.parentElement.remove();
    else player.remove();
  });
  return snapshot.steps.map(view => {
    paintView(stage, view, 0, 1280, 720, true);
    return { html: stage.innerHTML, width: 1280, height: 720, className: stage.className };
  });
}
