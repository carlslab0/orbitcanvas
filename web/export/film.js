import { cameraFlight } from '../core/story.js';
import { paintView, poseTransform, trailPoints } from '../present/playback.js';
import { rasterStage, slideStyles } from './exports.js';

const width = 1280, height = 720, fps = 24;

// Use source timing for motion and the chosen reading time for each stop.
// Split out every reveal so delayed and simultaneous cues stay together.
export function filmTimeline(steps, plan, seconds) {
  const events = [];
  let total = 0, frames = 0;
  if (!Number.isFinite(seconds) || seconds < 1 || seconds > 30) throw Error('Choose a hold of 1–30 seconds.');
  for (const {index, cursor} of plan) {
    const view = steps[index], previous = events.at(-1);
    const group = cursor > 0 ? view.effects[cursor - 1] : null;
    const move = previous?.index === index + 1 ? previous.view : view;
    const duration = Math.round(group
      ? Math.max(0, ...group.map(effect => effect.wait + effect.duration))
      : previous && move.travel !== 'cut' ? move.duration : 0);
    const hold = Math.round(seconds * 1000);
    const count = Math.ceil(duration * fps / 1000);
    events.push({ view, index, cursor, group, duration, count, hold, start: total });
    total += duration + hold;
    frames += count + 1;
  }
  return {events, total, frames};
}

// Invert x(t) for the editor's cubic-bezier easing. Sampling at fixed video
// timestamps makes the path independent of how fast this device can render.
function ease(t, mode) {
  if (mode === 'linear' || t <= 0 || t >= 1) return t;
  const smooth = mode === 'smooth';
  function cubic(p, a, b) {
    const q = 1 - p;
    return 3 * q * q * p * a + 3 * q * p * p * b + p ** 3;
  }
  let low = 0, high = 1;
  for (let i=0; i<17; i++) {
    const p = (low + high) / 2;
    if (cubic(p, smooth ? .42 : .27, smooth ? .58 : .26) < t) low = p;
    else high = p;
  }
  return cubic((low + high) / 2, smooth ? 0 : .73, 1);
}

// The video stage is detached. Its serialized SVG cannot observe Web
// Animations, so sample the shared transforms at the encoder's timestamps.
function poseSampler(world, from, to) {
  if (!from.poses?.length && !to.poses?.length) return;
  const poses = view => new Map((view.poses || []).map(p => [p.itemId, p]));
  const before = poses(from), after = poses(to);
  const moving = [];
  for (const node of world.querySelectorAll('.frame-item,[data-heading-id]')) {
    const id = node.dataset.itemId ?? node.dataset.headingId;
    if (!before.has(id) && !after.has(id)) continue;
    const frame = node.closest('.frame').dataset.frameId;
    if (!from.frameIds.includes(frame) || !to.frameIds.includes(frame) ||
        node.classList.contains('effect-hidden')) continue;
    moving.push({node, start: before.get(id) || {}, end: after.get(id) || {}});
  }
  return progress => {
    for (const {node, start, end} of moving) {
      if (node.classList.contains('effect-hidden')) continue;
      const base = node.orbitBase;
      const mix = (key, normal = 0) => (start[key] ?? normal) * (1 - progress) + (end[key] ?? normal) * progress;
      const pose = progress === 1 ? after.get(node.dataset.itemId ?? node.dataset.headingId) :
        { dx: mix('dx'), dy: mix('dy'), rotation: mix('rotation'), scale: mix('scale', 100),
          opacity: mix('opacity', Number(base.opacity || 1) * 100) };
      node.style.transform = poseTransform(pose, base);
      node.style.setProperty('--item-opacity', pose?.opacity == null ? base.opacity : String(pose.opacity / 100));
    }
  };
}

function cameraSampler(world, prev, event, initial, samplePoses) {
  const {view} = event;
  const end = new DOMMatrixReadOnly(world.style.transform);
  const reverse = prev.index === event.index + 1;
  const move = reverse ? prev.view : view;
  const [keys] = cameraFlight(prev.view.rect, view.rect, initial, end.a, width, height, move, reverse);
  const points = keys.map(key => new DOMMatrixReadOnly(key.transform));
  const fading = [];
  for (const frame of world.querySelectorAll('.frame')) {
    const id = frame.dataset.frameId;
    const before = prev.view.frameIds.includes(id);
    const after = view.frameIds.includes(id);
    if (before !== after) fading.push({frame, before});
  }
  return ms => {
    const p = ms / event.duration;
    const progress = ease(p, move.easing);
    samplePoses?.(progress);
    const k = progress * (points.length - 1);
    const i = Math.min(points.length - 2, Math.floor(k));
    const a = points[i], b = points[i+1];
    const blend = name => a[name] + (b[name] - a[name]) * (k - i);
    world.style.transform = 'translate(' + blend('e') + 'px,' + blend('f') + 'px) scale(' + blend('a') + ')';
    for (const {frame, before} of fading) {
      // Keep both ends readable during a pullback.
      const level = Math.min(1, (before ? 1 - p : p) * 2);
      frame.style.opacity = p >= 1 ? '' : String(.15 + .85 * level);
    }
  };
}

function effectSampler(world, group) {
  const effects = new Map(group.map(e => [e.itemId, e]));
  const targets = [];
  for (const item of world.querySelectorAll('.frame-item,[data-heading-id]')) {
    const effect = effects.get(item.dataset.itemId ?? item.dataset.headingId);
    if (effect) {
      const opacity = Number(item.style.getPropertyValue('--item-opacity') || '1');
      const path = effect.motion === 'path' && effect.path
        ? trailPoints(effect.path,effect.kind==='fade-out',opacity) : [];
      targets.push({item,effect,original:item.style.cssText,opacity,path});
    }
  }
  return ms => {
    for (const {item, effect, original, opacity, path} of targets) {
      const elapsed = ms - effect.wait;
      item.style.cssText = original;
      if (elapsed >= effect.duration) continue;
      const t = elapsed <= 0 ? 0 : ease(elapsed / effect.duration, 'smooth');
      const exit = effect.kind === 'fade-out';
      const level = exit ? 1 - t : t;
      item.style.opacity = String(opacity * level);
      if (path.length) {
        const index = Math.max(1,path.findIndex(pt=>pt.offset>=t));
        const a = path[index-1], b = path[index];
        const u = (t-a.offset)/(b.offset-a.offset);
        item.style.translate = (a.x+(b.x-a.x)*u) + 'px ' + (a.y+(b.y-a.y)*u) + 'px';
        item.style.opacity = String(a.opacity+(b.opacity-a.opacity)*u);
      }
      if (effect.motion === 'rise') item.style.translate = '0 ' + (exit ? -24 : 24) * (1 - level) + 'px';
      if (effect.motion === 'pop') item.style.scale = String(.72 + .28 * level);
      if (effect.motion === 'wipe') item.style.clipPath = 'inset(0 ' + (1-level)*100 + '% 0 0)';
    }
  };
}

async function soundtrack(file, total, signal) {
  if (!file) return;
  if (file.size > 50 * 1024 * 1024 || total > 600000) {
    throw Error('Use an audio file up to 50 MB with a video up to 10 minutes.');
  }
  const rate = 48000;
  const context = new OfflineAudioContext(2, 1, rate);
  let clip;
  try {
    clip = await context.decodeAudioData(await file.arrayBuffer());
  } catch {
    throw Error('Cannot open this soundtrack. Try a WAV or MP3 file.');
  }
  signal?.throwIfAborted();
  const result = context.createBuffer(Math.min(2,clip.numberOfChannels), total*48, rate);
  for (let channel = 0; channel < result.numberOfChannels; channel++) {
    result.copyToChannel(clip.getChannelData(channel).subarray(0,result.length), channel);
  }
  return result;
}

export async function renderFilm(snapshot, plan, {
  seconds = 3, hidePath = false, audio, signal, progress,
} = {}) {
  const {createWebM} = await import('./webm.js');
  const {events,total,frames} = filmTimeline(snapshot.steps,plan,seconds);
  if (!events.length) throw Error('Choose at least one stop.');
  signal?.throwIfAborted();
  const sound = await soundtrack(audio, total, signal);
  const stage = document.createElement('div');
  stage.className = 'presentation' + (hidePath ? ' hide-story-path' : '');
  stage.style.cssText = 'position:relative;width:1280px;height:720px';
  const style = document.createElement('style');
  style.textContent = slideStyles();
  const viewport = document.createElement('div');
  viewport.className = 'viewport';
  viewport.innerHTML = (snapshot.surface || '') + '<div class="world" style="transition:none">' + snapshot.html + '</div>';
  viewport.querySelectorAll('.frame-jump').forEach(button => button.remove());
  stage.append(style, viewport);
  for (const media of stage.querySelectorAll('video,audio')) {
    if (media.tagName === 'AUDIO') media.parentElement.remove();
    else media.remove();
  }
  const world = stage.querySelector('.world');
  const surface = { image:new Image(), canvas:document.createElement('canvas'), serializer:new XMLSerializer() };
  const encoder = await createWebM({width,height,fps,signal,audio:sound});
  let previous, rendered = 0, lastYield = performance.now();
  async function frame(time, duration, key) {
    signal?.throwIfAborted();
    const canvas = await rasterStage(stage, width, height, 1, surface);
    signal?.throwIfAborted();
    await encoder.add(canvas, time, duration, key);
    rendered++;
    if (performance.now() - lastYield > 80 || rendered === frames) {
      progress?.(rendered,frames,canvas);
      await new Promise(resolve => setTimeout(resolve, 0));
      lastYield = performance.now();
    }
  }
  try {
    for (const event of events) {
      const {view, cursor, group, count, duration, hold, start} = event;
      const initial = previous && new DOMMatrixReadOnly(world.style.transform);
      const samplePoses = count && !group && poseSampler(world, previous.view, view);
      paintView(stage, view, cursor ?? 0, width, height, cursor == null);
      const destination = world.style.transform;
      if (count) {
        world.classList.toggle('stage-flight', !group);
        const sample = group ? effectSampler(world, group) : cameraSampler(world, previous, event, initial, samplePoses);
        for (let i=0; i<count; i++) {
          const ms = Math.round(duration * i / count);
          sample(ms);
          await frame(start + ms, Math.round(duration * (i+1) / count) - ms, i === 0);
        }
        sample(duration);
        world.classList.remove('stage-flight');
        world.style.transform = destination;
      }
      await frame(start + duration, hold, true);
      previous = event;
    }
    signal?.throwIfAborted();
    return await encoder.finish();
  } catch (error) {
    encoder.cancel();
    throw error;
  } finally {
    surface.image.removeAttribute('src');
    surface.canvas.width = surface.canvas.height = 0;
  }
}
