import { headingObjects, newEffect } from './model.js';
import { boundsForFrames } from './story.js';

export const animations = Object.freeze(['auto','none','rise','focus','cascade','trace']);

// Keep chart scaffolding visible. A point, the segment leading into it and
// its labels arrive together, including all series for that row.
function chartGroups(parts) {
  const rows = new Map();
  for (const part of parts) {
    const role = /^plot-(?:mark|segment|value|label)(?:[12])?(\d)-/.exec(part.id);
    if (!role) continue;
    const index = Number(role[1]);
    if (!rows.has(index)) rows.set(index, []);
    rows.get(index).push(part);
  }
  return [...rows.keys()].sort((a,b) => a-b).map(i => rows.get(i));
}

function contentGroups(frame, items) {
  const groups = new Map();
  for (const item of items) {
    const key = item.groupId || item;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }
  const result = [];
  for (const parts of groups.values()) {
    if (parts.some(item => item.locked || item.jumpId || item.href ||
        item.type === 'audio' || item.type === 'video' || ['brand','number','panel'].includes(item.layoutRole))) continue;
    const [item] = parts;
    if (parts.length === 1 && (item.type === 'line' ||
        item.type === 'shape' && item.w >= frame.w && item.h >= frame.h)) continue;
    result.push({parts, box:boundsForFrames(parts)});
  }
  result.sort((a,b) => a.box.y - b.box.y || a.box.x - b.box.x);
  const builds = result.flatMap(({parts}) => parts[0].groupId?.startsWith('chart-') ? chartGroups(parts) : [parts]);
  // Keep the title as a reading anchor when there is other content to reveal.
  const headings = headingObjects(frame).filter(h => h.text.trim());
  const heading = headings.find(h => h.field === 'subtitle') || (!builds.length && headings.find(h => h.field === 'title'));
  if (heading) builds.unshift([heading]);
  return builds;
}

// Orbit stores offsets from the final position, and plays them in reverse
// for entrances. Translate the entire group along one shallow quadratic arc.
function entrancePath(frame, parts, cinematic) {
  // Heading geometry depends on the display font. Keep its travel short and
  // independent of the frame's position on the canvas.
  const box = parts[0].type === 'heading'
    ? {x:0, y:0, w:frame.w*.97, h:frame.h*.97} : boundsForFrames(parts);
  const room = (start, end, size) => {
    const space = Math.max(start, size-end, 0);
    const offset = Math.floor(Math.min(size*(cinematic ? .095 : .055), space));
    return start > size-end ? -offset : offset;
  };
  const dx = room(box.x,box.x+box.w,frame.w);
  const dy = room(box.y,box.y+box.h,frame.h);
  if (!dx && !dy) return;
  const path = [];
  for (let i=1; i<=10; i++) {
    const t = i/10;
    const x = Math.round(dx*t) || 0, y = Math.round(dy*t*t) || 0;
    if (x !== (path.at(-1)?.[0] ?? 0) || y !== (path.at(-1)?.[1] ?? 0)) path.push([x,y]);
  }
  return path;
}

function timing(style, i, count, cinematic) {
  const stagger = (step,cap) => Math.round(i*Math.min(step,cap/Math.max(1,count-1)));
  if (style === 'cascade') return {duration:cinematic ? 480 : 300,
    delay:cinematic ? stagger(235,1700) : stagger(155,1100)};
  if (style === 'focus') return {duration:cinematic ? 520 : 340,
    delay:i ? (cinematic ? 325 : 205) : 0};
  return {duration:style === 'trace' ? (cinematic ? 790 : 480) : (cinematic ? 500 : 300),
    delay:cinematic ? stagger(125,1100) : stagger(70,700)};
}

// A model can select a preset, never object IDs, arbitrary keyframes or
// playback instructions. The designer may supply its own local layout groups.
export function animateStop(frame, stop, animation = 'auto', {
  motion, transition, index = 0, reducedMotion
} = {}, {reveal, builds, content} = {}) {
  if (!frame || frame.free || stop?.target?.type !== 'frame' || stop.target.frameId !== frame.id)
    throw Error('Choose a story stop that shows this frame.');
  const next = structuredClone(stop);
  if (frame.locked) return next;
  const reduced = reducedMotion ?? (motion == null && globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  const still = reduced || motion === 'None' || motion === false;
  const cinematic = motion === 'Cinematic';
  next.transition = still || transition === 'cut' ? {travel:'cut',bend:0,duration:100} : {
    travel:transition === 'wide' ? 'wide' : 'custom', pullback:cinematic ? 32 : 9,
    bend:(index%2 ? 1 : -1)*(cinematic ? 135 : 26),duration:cinematic ? 1050 : 560,easing:'smooth'
  };
  next.effects = [];
  next.visibility = [];
  if (still || animation === 'none') return next;
  const style = animations.includes(animation) ? animation : 'auto';
  const groups = style === 'auto' && reveal ? reveal.map(item => [item]) :
    builds?.length ? builds : contentGroups(frame,content || frame.items);
  groups.forEach((parts,i) => {
    const time = timing(style,i,groups.length,cinematic);
    const path = style === 'trace' ? entrancePath(frame,parts,cinematic) : undefined;
    for (const item of parts) {
      let move;
      if (style === 'trace') move = path ? 'path' : 'wipe';
      else if (style === 'focus') move = !i ? 'pop' : undefined;
      else if (style === 'cascade') move = ['arrow','line','drawing'].includes(item.type) ? 'wipe' : 'rise';
      else if (cinematic || style === 'rise') move = 'rise';
      next.effects.push(newEffect(item.id, 'fade-in', {
        ...time, start:next.effects.length ? 'with' : undefined, motion:move, path
      }));
    }
  });
  return next;
}
