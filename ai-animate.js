import { animateStop, animations } from './ai-animation.js';
import { storySteps } from './story.js';
import { timelineForStop, visibilityAt } from './animation.js';
import { paintEffects } from './playback.js';
import { parseDeck } from './model.js';

const cameras = ['smooth','wide','cut'];
const count = (n,noun) => n + ' ' + noun + (n === 1 ? '' : 's');
export const animateOptions = '<div id="ai-animate-options" hidden>' +
  '<div class="ai-line"><strong>Story stops to animate</strong><button class="ai-link" id="ai-animate-all">Select all</button></div>' +
  '<div id="ai-animate-stops" role="group" aria-label="Story stops to animate"></div><p id="ai-animate-hint"></p></div>';
export const animateReview = '<div id="ai-animate-review" hidden><div id="ai-animate-list"></div>' +
  '<div id="ai-animate-preview" class="revision-canvas" inert></div><p id="ai-animate-caption" role="status"></p></div>';

export function playBuilds(panel, frame,stop) {
  const timeline = timelineForStop({frames:[frame]},stop);
  if (!timeline.cues.length) return;
  paintEffects(panel,visibilityAt(timeline,0));
  // Generated builds are a single cue with staggered starts. Reuse Orbit’s
  // playback renderer, including its reduced motion and path handling.
  paintEffects(panel,visibilityAt(timeline,timeline.cues.length),timeline.cues.flat());
}

export function motionPlan(items, text, gpu) {
  const keys = items.map((_,i)=>'stop'+(i+1));
  const allowed = animations.filter(a=>a !== 'auto');
  const template = Object.fromEntries(keys.map(key=>[key,{animation:'rise',camera:'smooth'}]));
  const prompt = [
    'Direct the animation of these Orbit presentation stops. Use rise for a gentle entrance, focus for emphasis, cascade for sequences, trace for moving objects along a path, none for still frames.',
    'Use a smooth camera for nearby ideas, wide for context, or cut for instant changes. Respect the author’s instructions.',
    'Return only a JSON object with exactly these keys and two properties per stop. Example format: ' + JSON.stringify(template),
    'Direction: ' + JSON.stringify(text),
    ...items.map(({frame},i)=>keys[i]+': '+JSON.stringify({title:frame.title,objects:frame.items.length}))
  ].join('\n');
  const record = properties => ({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
  const schema = gpu ? record(Object.fromEntries(keys.map(key=>[key,record({
    animation:{type:'string',enum:allowed},camera:{type:'string',enum:cameras}
  })]))) : undefined;
  return {prompt,schema,decode(raw) {
    const message = 'No usable animation plan. Try fewer stops or a different model.';
    if (typeof raw !== 'string' || raw.length > 12000) throw Error(message);
    let obj;
    try { obj = JSON.parse(raw.trim().replace(/^```(?:json)?\s*([\s\S]*?)```$/i,'$1')); }
    catch { throw Error(message); }
    if (!obj || Array.isArray(obj) || Object.keys(obj).length !== keys.length) throw Error(message);
    return keys.map(key=>{
      const row = obj[key];
      if (!allowed.includes(row?.animation) || !cameras.includes(row?.camera) || Object.keys(row).length !== 2)
        throw Error(message);
      return {animation:row.animation,camera:row.camera};
    });
  }};
}

export function setupAnimate(dialog,el,{deck,selection,renderFrame,refresh}) {
  const panel = el('animate-preview'), list = el('animate-list');
  const items = [], frames = new Map(deck.frames.map(f=>[f.id,f]));
  const selected = new Set(selection);
  const active = deck.activeRouteId;
  let rows = [];
  function fit() {
    const frame = panel.firstElementChild;
    if (frame && panel.clientWidth) frame.style.transform = 'scale(' +
      Math.min(panel.clientWidth/frame.offsetWidth,panel.clientHeight/frame.offsetHeight) + ')';
  }
  const observer = new ResizeObserver(fit);
  observer.observe(panel);
  dialog.addEventListener('close',()=>observer.disconnect());
  storySteps(deck).forEach((stop,i)=>{
    const frame = stop.target.type === 'frame' && frames.get(stop.target.frameId);
    if (!frame || frame.locked || frame.free) return;
    const label = document.createElement('label'), box = document.createElement('input');
    const title = (i+1) + '. ' + (frame.title || 'Untitled frame');
    box.type = 'checkbox';
    box.checked = selected.has(frame.id) && items.filter(r=>r.box.checked).length < 12;
    label.append(box,document.createTextNode(title + ' · ' + count(frame.items.length,'object')));
    el('animate-stops').append(label);
    items.push({box,frame,stop,title,index:i});
    box.onchange = () => { sync(); refresh(); };
  });
  const chosen = () => items.filter(r=>r.box.checked);
  function sync() {
    const n = chosen().length;
    el('animate-all').hidden = !items.length;
    el('animate-all').textContent = n ? 'Deselect all' : items.length > 12 ? 'Select first 12' : 'Select all';
    el('animate-hint').textContent = !items.length ? 'Add a full-frame stop to your story to animate it.' :
      n + ' selected · Choose 1–12 full-frame stops. Review changes before replacing existing builds and camera moves.';
  }
  sync();
  el('animate-all').onclick = () => {
    const select = !chosen().length;
    items.forEach((r,i)=>{ r.box.checked = select && i < 12; });
    sync();
    refresh();
  };
  function choice(names,value,name) {
    const select = document.createElement('select');
    select.setAttribute('aria-label',name);
    select.replaceChildren(...names.map(n=>new Option(n[0].toUpperCase()+n.slice(1),n)));
    select.value = value;
    return select;
  }
  const make = row=>animateStop(row.frame,row.stop,row.build.value,
    {transition:row.camera.value,index:row.index,motion:'Subtle'});
  function preview(row) {
    const stop = make(row);
    panel.style.aspectRatio = row.frame.w + ' / ' + row.frame.h;
    panel.innerHTML = renderFrame(row.frame);
    fit();
    playBuilds(panel,row.frame,stop);
    el('animate-caption').textContent = row.title + ' · ' + count(stop.effects.length,'effect') + ' · ' + row.camera.value +
      ' camera. Present to see the camera move.' + (matchMedia('(prefers-reduced-motion: reduce)').matches ? ' Reduced motion is on.' : '');
  }
  function review(plan) {
    list.replaceChildren();
    rows = chosen().map((entry,i)=>{
      const {title,stop} = entry;
      const line = document.createElement('div'), label = document.createElement('label');
      const box = document.createElement('input'), button = document.createElement('button');
      box.type = 'checkbox';
      box.checked = true;
      box.onchange = refresh;
      label.append(box,document.createTextNode(title + (stop.effects.length ? ' · replaces ' + count(stop.effects.length,'effect') : '')));
      const build = choice(animations,plan[i].animation,'Entrance for '+title);
      const camera = choice(cameras,plan[i].camera,'Camera for '+title);
      const row = {...entry,box,build,camera};
      button.className = 'ai-link';
      button.textContent = 'Preview';
      button.onclick = build.onchange = camera.onchange = ()=>preview(row);
      line.append(label,build,camera,button);
      list.append(line);
      return row;
    });
    preview(rows[0]);
  }
  function prepare(text,gpu) {
    const batch = chosen();
    const before = batch.map(({frame,stop})=>[frame.title,frame.items.length,JSON.stringify(stop)]);
    const plan = motionPlan(batch,text,gpu);
    return {...plan,apply() {
      const copy = structuredClone(deck), stops = storySteps(copy);
      for (const [i,row] of rows.entries()) {
        if (!row.box.checked) continue;
        const [title,count,old] = before[i], next = stops[row.index];
        if (!deck.frames.includes(row.frame) || row.frame.locked || row.frame.title !== title || row.frame.items.length !== count ||
            deck.activeRouteId !== active || JSON.stringify(next) !== old) throw Error('The story changed. Review the stops again.');
        Object.assign(next,make(row));
      }
      const saved = JSON.stringify(copy,null,2);
      if (new Blob([saved]).size > 25 * 1024 ** 2) throw Error('These changes exceed the 25 MB file limit.');
      parseDeck(saved);
      return copy;
    }};
  }
  return {prepare,review,enabled:()=>chosen().length > 0 && chosen().length <= 12,selected:()=>rows.filter(r=>r.box.checked).length};
}
