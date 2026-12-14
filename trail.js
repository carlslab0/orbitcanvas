import { paintView, trailKeyframes } from './playback.js';

const clamp = (n,low=-100000,high=100000) => Math.round(Math.max(low,Math.min(n,high)));
const distance = ([x,y],[a,b]) => Math.hypot(x-a,y-b);

// Keep a straight tap as one segment. Long gestures get an evenly spaced
// set of points, preserving the original endpoint and the fixed anchor.
export function compactTrail(raw) {
  const clean = [[0,0]], lengths = [0];
  for (const [x,y] of raw) {
    const pt = [clamp(x),clamp(y)];
    const d = distance(pt,clean.at(-1));
    if (d) {
      clean.push(pt);
      lengths.push(lengths.at(-1)+d);
    }
  }
  if (clean.length <= 65) return clean.slice(1);
  const out = [];
  let i = 1;
  for (let k=1; k<64; ++k) {
    const length = lengths.at(-1)*k/64;
    while (lengths[i]<length) i++;
    const [x,y] = clean[i-1], [a,b] = clean[i];
    const t = (length-lengths[i-1])/(lengths[i]-lengths[i-1]);
    out.push([clamp(x+(a-x)*t),clamp(y+(b-y)*t)]);
  }
  out.push(clean.at(-1));
  return out;
}

function trailDialog(exit, icon) {
  const dialog = document.createElement('dialog');
  dialog.className = 'utility-dialog';
  dialog.id = 'trail-dialog';
  dialog.setAttribute('aria-labelledby','trail-title');
  dialog.innerHTML = `
    <div class="dialog-heading">
      <h2 id="trail-title">${icon('route')} ${exit ? 'Exit' : 'Entrance'} path</h2>
      <button id="trail-close" class="icon-button" aria-label="Close motion editor">${icon('close')}</button>
    </div>
    <div class="trail-body">
      <div class="trail-tip" id="trail-tip">Draw out from the dot or tap for a straight line. ${exit
        ? 'The object follows the line and fades away.' : 'The object starts at the other end and travels back to the dot.'}</div>
      <div id="trail-stage">
        <div class="presentation hide-story-path" aria-hidden="true" inert><div class="viewport"><div class="world"></div></div></div>
        <svg id="trail-surface" viewBox="0 0 1280 720" tabindex="0" role="group" aria-label="Draw motion path" aria-describedby="trail-tip">
          <path id="trail-outline"/><path id="trail-line"/>
          <circle id="trail-anchor" r="13"/>
          <circle id="trail-end" r="11"/>
          <path id="trail-arrow" d="M-14 -12L12 0L-14 12L-7 0Z"/>
        </svg>
      </div>
      <div class="trail-presets" role="group" aria-label="Path presets">
        <button data-trail="left">${icon('arrow-left')} Left</button>
        <button data-trail="right">${icon('arrow-right')} Right</button>
        <button data-trail="below">${icon('arrow-down')} Below</button>
        <button data-trail="arc">${icon('route')} Arc</button>
        <button data-trail="loop">${icon('undo')} Loop</button>
      </div>
      <div class="trail-values">
        <label>Offset X<input id="trail-x" type="number" step="1" min="-100000" max="100000"></label>
        <label>Offset Y<input id="trail-y" type="number" step="1" min="-100000" max="100000"></label>
        <label>Time (ms)<input id="trail-duration" type="number" min="50" max="5000" step="50"></label>
        <button id="trail-play">${icon('play')} Preview</button>
      </div>
      <span id="trail-report" role="status"></span>
    </div>
    <div class="trail-foot">
      <button id="trail-reset">Reset</button>
      <button id="trail-cancel">Cancel</button>
      <button id="trail-save">Apply</button>
    </div>`;
  return dialog;
}

export function editTrail({effect, snapshot, step, icon, apply, notify}) {
  const view = snapshot.steps.find(v => v.id===step.id);
  if (!view) return notify('Choose a stop with a visible object first.');
  const exit = effect.kind === 'fade-out';
  const dialog = trailDialog(exit,icon), el = key => dialog.querySelector('#trail-'+key);
  const screen = el('stage'), surface = el('surface');
  const stage = screen.querySelector('.presentation'), world = stage.querySelector('.world');
  const template = document.createElement('template');
  template.innerHTML = snapshot.html;
  template.content.querySelectorAll('audio,video,source,button').forEach(node=>node.remove());
  template.content.querySelectorAll('[id]').forEach(node=>node.removeAttribute('id'));
  template.content.querySelectorAll('img').forEach(node=>{
    if (!node.getAttribute('src')?.startsWith('data:')) node.removeAttribute('src');
  });
  const frames = new Set(view.frameIds);
  template.content.querySelectorAll('.frame').forEach(frame=>{
    if (!frames.has(frame.dataset.frameId)) frame.remove();
  });
  world.append(template.content);
  const target = Array.from(world.querySelectorAll('.frame-item')).find(node=>node.dataset.itemId===effect.itemId);
  if (!target) return notify('This object is unavailable. Choose a different stop or object.');
  if (snapshot.surface) world.insertAdjacentHTML('beforebegin',snapshot.surface);
  document.body.append(dialog);
  dialog.showModal();
  // Render the state just before this cue. Ensure the object being animated
  // is visible at rest even if it is hidden by a preceding exit.
  let occurrence = step.effects.slice(0,step.effects.indexOf(effect)).filter(e=>e.itemId===effect.itemId).length;
  const cue = view.effects.findIndex(group=>group.some(action=>action.itemId===effect.itemId && occurrence--===0));
  paintView(stage, view, Math.max(0,cue), 1280,720);
  target.classList.remove('effect-hidden');
  target.classList.add('trail-highlight');
  const camera = new DOMMatrixReadOnly(world.style.transform);
  const scale = camera.a;
  const rect = target.getBoundingClientRect(), outer = stage.getBoundingClientRect();
  const x = (rect.left + rect.width/2 - outer.left)*1280/outer.width;
  const y = (rect.top + rect.height/2 - outer.top)*720/outer.height;
  const from = (dx,dy) => [clamp(dx/scale),clamp(dy/scale)];
  const observer = new ResizeObserver(()=>{
    stage.style.transform = 'scale(' + screen.getBoundingClientRect().width/1280 + ')';
  });
  observer.observe(screen);
  let points = [], drag, animation;
  const frame = target.closest('.frame');
  const box = frame.classList.contains('free-layer') ? outer : frame.querySelector('.frame-content').getBoundingClientRect();
  const space = (low,high) => Math.max(0,(high-low)*1280/outer.width - 6);
  const left = space(Math.max(box.left,outer.left), rect.left);
  const right = space(rect.right,Math.min(box.right,outer.right));
  const above = space(Math.max(box.top,outer.top),rect.top);
  const below = space(rect.bottom, Math.min(box.bottom,outer.bottom));
  const wide = Math.max(100,Math.min(380,Math.max(left,right)));
  const high = Math.max(60,Math.min(230, Math.max(above,below)));
  const sign = right>left ? 1 : -1;
  const up = below>above ? 1 : -1;
  function preset(name) {
    if (name==='arc') return Array.from({length:24},(_,i)=>{
      const t = (i+1)/24;
      return from(sign*wide*t,up*high*.76*Math.sin(t*Math.PI));
    });
    if (name==='loop') return Array.from({length:40},(_,i)=>{
      const t = (i+1)/40*Math.PI*2;
      const offset = Math.min(1,t/1.57);
      return from(sign*wide*(.38*(1-Math.cos(t))+.21*t/6.283),up*high*(.46*Math.sin(t)+.48*offset));
    });
    if (name==='below') return [from(0,Math.max(58,Math.min(224,below)))];
    return [from(name==='left' ? -Math.max(50,Math.min(300,left)) : Math.max(50,Math.min(300,right)),0)];
  }
  function stop() {
    animation?.cancel();
    animation = undefined;
    screen.classList.remove('is-playing');
  }
  function refresh(next) {
    stop();
    points = next;
    const valid = points.some(([dx,dy])=>dx || dy);
    const coords = [[x,y],...points.map(([dx,dy])=>[x+dx*scale,y+dy*scale])];
    const d = 'M' + coords.map(pair=>pair.join(' ')).join('L');
    for (const key of ['outline','line']) el(key).setAttribute('d',d);
    for (const [id,[cx,cy]] of [['anchor',coords[0]], ['end',coords.at(-1)]]) {
      el(id).setAttribute('cx',cx);
      el(id).setAttribute('cy',cy);
    }
    const arrow = el('arrow');
    arrow.style.display = valid ? '' : 'none';
    if (valid) {
      const curve = el('line'), mid = curve.getTotalLength()*.55;
      const a = curve.getPointAtLength(Math.max(0,mid-3)), b=curve.getPointAtLength(mid+3);
      const degrees = Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI + (exit ? 0 : 180);
      arrow.setAttribute('transform','translate('+a.x+' '+a.y+') rotate('+degrees+')');
    }
    el('x').value = points.at(-1)?.[0] ?? 0;
    el('y').value = points.at(-1)?.[1] ?? 0;
    el('play').disabled = el('save').disabled = !valid;
    const outside = coords.some(([px,py])=>px<0 || px>1280 || py<0 || py>720);
    el('report').textContent = !valid ? 'Draw a path or choose a direction.' : outside
      ? 'Part of this path is outside the camera view.' : 'The frame clips anything that moves past its edge.';
  }
  function reset() {
    el('duration').value = effect.duration ?? 900;
    refresh(effect.path ? structuredClone(effect.path) : preset('arc'));
  }
  function moveEnd(dx,dy) {
    const next = points.slice(0,-1);
    next.push([clamp(dx),clamp(dy)]);
    refresh(next);
  }
  for (const node of dialog.querySelectorAll('[data-trail]')) node.onclick = () => refresh(preset(node.dataset.trail));
  for (const key of ['x','y']) el(key).onchange = () => moveEnd(+el('x').value,+el('y').value);
  el('duration').onchange = () => { el('duration').value = clamp(+el('duration').value || 900,50,5000); };
  surface.onkeydown = e => {
    const d = e.shiftKey ? 20 : 2;
    const choices = {ArrowLeft:[-d,0],ArrowRight:[d,0],ArrowDown:[0,d],ArrowUp:[0,-d]};
    if (!Object.hasOwn(choices,e.key)) return;
    e.preventDefault();
    const [dx,dy] = choices[e.key];
    moveEnd(+el('x').value+dx,+el('y').value+dy);
  };
  function sample(e) {
    const bounds = surface.getBoundingClientRect();
    const point = from((e.clientX-bounds.left)*1280/bounds.width-x,(e.clientY-bounds.top)*720/bounds.height-y);
    if (drag.track.length && distance(point,drag.track.at(-1))*scale<3) return;
    drag.track.push(point);
    if (drag.track.length>512) drag.track=drag.track.filter((_,i)=>!(i%2));
    refresh(compactTrail(drag.track));
  }
  surface.onpointerdown = e => {
    if (drag || e.button!==0) return;
    drag = {id:e.pointerId, previous:points, track:[]};
    surface.setPointerCapture(e.pointerId);
    sample(e);
  };
  surface.onpointermove = e => {
    if (drag?.id===e.pointerId) sample(e);
  };
  surface.onpointerup = e => {
    if (drag?.id!==e.pointerId) return;
    sample(e);
    drag = undefined;
  };
  surface.onlostpointercapture = e => {
    if (drag?.id!==e.pointerId) return;
    refresh(drag.previous);
    drag = undefined;
  };
  el('play').onclick = () => {
    stop();
    screen.classList.add('is-playing');
    const opacity = Number(target.style.getPropertyValue('--item-opacity') || '1');
    const frames = trailKeyframes(points,exit,opacity);
    animation = target.animate(frames,{duration:+el('duration').value,easing:'ease-in-out'});
    animation.onfinish = () => { screen.classList.remove('is-playing'); };
  };
  el('reset').onclick = reset;
  el('close').onclick = el('cancel').onclick = () => dialog.close();
  el('save').onclick = () => {
    const error = apply(points,+el('duration').value);
    if (error) return el('report').textContent = error;
    dialog.close();
  };
  dialog.onclose = () => { stop(); observer.disconnect(); dialog.remove(); };
  reset();
}
