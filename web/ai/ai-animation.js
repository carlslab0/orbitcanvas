import { headingObjects, newEffect } from '../core/model.js';
import { effectCues, objectsInStop } from '../core/animation.js';
import { boundsForFrames } from '../core/story.js';

export const animations = Object.freeze(['auto','none','rise','focus','cascade','trace']);

// Draft slides retain their original presets. Existing visits can also keep
// either track unchanged, and expose the player's individual entrance styles.
export const visitChoices = {
  animation:['rise','focus','cascade','trace','fade','wipe','pop','none','keep'],
  camera:['smooth','direct','wide','cut','keep'],
  easing:['smooth','linear','classic'],
  sequence:['stagger','together','after','click'],
  direction:['auto','left','right','top','bottom'],
  order:['reading','reverse','across']
};
export const visitLimits = {
  duration:[100,4000], bend:[-2000,2000], pullback:[0,95],
  revealMs:[50,5000], staggerMs:[0,5000], distance:[1,100]
};

// Draft directions are optional. Keep usable fields from a partial answer.
// The slide's own controls are the sole source of animation and camera choices.
export function draftMotionPlan(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return;
  const plan = {};
  for (const [key,[min,max]] of Object.entries(visitLimits)) {
    const n = value[key];
    if (Object.hasOwn(value,key) && Number.isInteger(n) && n >= min && n <= max) plan[key] = n;
  }
  for (const key of ['easing','sequence','order','direction']) {
    if (Object.hasOwn(value,key) && visitChoices[key].includes(value[key])) plan[key] = value[key];
  }
  if (Object.keys(plan).length) return plan;
}

// A row or branch builds as a unit. The labels, the connector leading into
// the group and any data series for that row all arrive together.
function indexedGroups(parts,pattern) {
  const rows = new Map();
  for (const part of parts) {
    const role = pattern.exec(part.id);
    if (!role) continue;
    const index = Number(role[1]);
    if (!rows.has(index)) rows.set(index, []);
    rows.get(index).push(part);
  }
  return [...rows.keys()].sort((a,b) => a-b).map(i => rows.get(i));
}

function contentGroups(frame, items, visible, closeUp=false) {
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
    if (!closeUp && !frame.free && parts.length === 1 && (item.type === 'line' ||
        item.type === 'shape' && item.w >= frame.w && item.h >= frame.h)) continue;
    const onStage = visible ? parts.filter(part=>visible.has(part.id)) : parts;
    if (onStage.length) {
      const diagram = item.groupId?.startsWith('visual-') && parts.some(p=>/^visual-step\d-/.test(p.id));
      result.push({parts:onStage, box:boundsForFrames(onStage), diagram});
    }
  }
  result.sort((a,b) => a.box.y - b.box.y || a.box.x - b.box.x);
  const builds = result.flatMap(({parts,diagram}) => {
    if (closeUp) return [parts];
    if (diagram) return indexedGroups(parts,/^visual-step(\d)-/);
    if (parts[0].groupId?.startsWith('chart-'))
      return indexedGroups(parts,/^plot-(?:mark|segment|value|label)(?:[12])?(\d)-/);
    return [parts];
  });
  // Keep the title as a reading anchor when there is other content to reveal.
  const headings = headingObjects(frame).filter(h => h.text.trim() && (!visible || visible.has(h.id)));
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

function motionOff(motion,reducedMotion) {
  const reduced = reducedMotion ?? (motion == null && globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  return reduced || motion === 'None' || motion === false;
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
  const still = motionOff(motion,reducedMotion);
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

// Resolve the player's visible objects locally. Keep a group with a locked
// member protected even if that member falls outside the current region.
export function visitBuilds(deck, stop) {
  const sources = new Map(), poses = new Map(stop.poses?.map(p=>[p.itemId,p]));
  for (const {frame,item} of objectsInStop(deck,stop)) {
    if (frame.locked) continue;
    if (!sources.has(frame)) sources.set(frame,new Set());
    sources.get(frame).add(item.id);
  }
  const groups = [];
  for (const [frame,visible] of sources) {
    for (const parts of contentGroups(frame,frame.items,visible,stop.target.type === 'object')) {
      // The title and subtitle are laid out by CSS. Keep heading travel short.
      const bounds = parts[0].type === 'heading' ?
        {x:.045*frame.w,y:.05*frame.h,w:.91*frame.w,h:.9*frame.h} :
        boundsForFrames(parts.map(part=>{
          const pose = poses.get(part.id);
          if (!pose) return part;
          const ratio = (pose.scale ?? 100)/100;
          return {...part, x:part.x+(pose.dx || 0)+(1-ratio)*part.w/2,
            y:part.y+(pose.dy || 0)+(1-ratio)*part.h/2, w:part.w*ratio,h:part.h*ratio,
            rotation:(part.rotation || 0)+(pose.rotation || 0)};
        }));
      groups.push({parts,frame,bounds, x:frame.x+bounds.x, y:frame.y+bounds.y});
    }
  }
  return groups;
}

export function visitSettings(plan,index) {
  const trace = plan.animation === 'trace', cascade = plan.animation === 'cascade';
  return {duration:560, bend:(index%2 ? 26 : -26), pullback:9, easing:'smooth',
    revealMs:trace ? 480 : plan.animation === 'focus' ? 340 : 300,
    staggerMs:cascade ? 155 : plan.animation === 'focus' ? 205 : 70,
    sequence:'stagger', order:'reading', direction:'auto', distance:20, ...plan};
}

function draftCamera(row,style,chapterStart) {
  const allowed = ['smooth','wide','cut'];
  if (allowed.includes(row.cameraOverride)) return row.cameraOverride;
  if (style === 'slides') return 'cut';
  if (style !== 'zoom' && allowed.includes(row.transition)) return row.transition;
  return chapterStart ? 'wide' : 'smooth';
}

function automaticEntrance(row,cinematic,chart) {
  const {layout} = row;
  if (layout === 'quote' || layout === 'editorial' && row.detail?.length > 260) return 'none';
  if (chart || layout === 'process' || layout === 'diagram') return 'cascade';
  if (layout === 'metric') return 'focus';
  if (layout === 'hero' || layout === 'section') return cinematic || row.image ? 'trace' : 'rise';
  if (layout === 'closing' || row.image) return 'fade';
  return 'rise';
}

// Use the prepared layout (including fallbacks after edits), then layer any
// bounded directions from the model or author over the local pacing.
export function draftMotion(row,index=0,motion,presentationStyle,reducedMotion) {
  const {layout,chapter} = row;
  const cinematic = motion === 'Cinematic' || motion == null && presentationStyle === 'zoom';
  const chart = ['bar','line','donut','table'].includes(layout);
  const feature = ['hero','section','closing'].includes(layout);
  const chapterStart = index > 0 && !!chapter;
  const camera = draftCamera(row,presentationStyle,chapterStart);
  const automatic = !animations.includes(row.animation) || row.animation === 'auto';
  const animation = automatic ? automaticEntrance(row,cinematic,chart) : row.animation;

  // Give chapter changes room to travel and settle quickly on data and
  // text. Keep paired comparisons simultaneous and dense charts compact.
  const wide = camera === 'wide';
  const calm = chart || layout === 'quote' || layout === 'metric';
  const expansive = wide || chapterStart || feature;
  const pace = (subtle,film) => cinematic ? film : subtle;
  const duration = wide ? pace(820,1350) : expansive ? pace(660,1160) : calm ? pace(450,830) : pace(540,980);
  const arc = expansive ? pace(46,160) : calm ? pace(10,45) : pace(24,95);
  const pullback = expansive ? pace(12,32) : calm ? pace(4,12) : pace(8,23);
  const revealMs = animation === 'trace' ? pace(470,720) : chart ? pace(260,370) : pace(310,490);
  const step = animation === 'cascade' ? pace(150,220) : animation === 'focus' ? pace(190,300) : pace(85,140);
  const count = row.data?.length || 0;
  const staggerMs = chart && count > 1 ? Math.min(step,Math.floor(pace(850,1350)/(count-1))) : step;
  const settings = {
    animation,camera,duration,bend:(index%2 ? 1 : -1)*arc,pullback,easing:'smooth',revealMs,
    sequence:automatic && layout === 'comparison' ? 'together' : 'stagger',
    staggerMs,order:'reading',direction:'auto',distance:pace(10,20),
    ...draftMotionPlan(row.motionPlan)
  };
  if (motionOff(motion,reducedMotion)) return {...settings,camera:'cut',animation:'none'};
  return settings;
}

// Plan once from the composed slide. The review controls use these exact
// settings even when invalid points or missing data changed the layout.
export function animateDraft(visit,slide,{frame,builds,content},{index,motion,presentationStyle,reducedMotion}) {
  // Axes, chart titles and explanatory captions remain visible. A build is
  // one data row or one complete step including its incoming connector.
  const chart = content.filter(item=>item.groupId?.startsWith('chart-'));
  const sets = builds.length || !content.length ? builds : contentGroups(frame,chart.length ? chart : content);
  const groups = sets.map(parts=>{
    const bounds = boundsForFrames(parts);
    return {parts,frame,bounds,x:bounds.x,y:bounds.y};
  });
  const settings = draftMotion(slide,index,motion,presentationStyle,reducedMotion);
  const stop = animateVisit(visit,{rect:frame},groups,settings);
  return {stop,motionSettings:{...settings,groupCount:groups.length}};
}

function visitPath({bounds,frame},view,{direction,distance}) {
  // The infinite canvas has no clipping frame. A close-up can occupy its
  // entire target rectangle, so allow travel within the surrounding padding.
  const {rect} = view;
  const area = frame.free ? {x:rect.x-.1*rect.w,y:rect.y-.1*rect.h,w:rect.w*1.2,h:rect.h*1.2} :
    {x:0,y:0,w:frame.w,h:frame.h};
  const room = {
    left:bounds.x-area.x, right:area.x+area.w-bounds.x-bounds.w,
    top:bounds.y-area.y, bottom:area.y+area.h-bounds.y-bounds.h
  };
  const horizontal = room.left > room.right ? 'left' : 'right';
  const vertical = room.top > room.bottom ? 'top' : 'bottom';
  const from = direction === 'auto' ? (Math.max(room.left,room.right) >= Math.max(room.top,room.bottom) ?
    horizontal : vertical) : direction;
  const sideways = from === 'left' || from === 'right';
  const cross = sideways ? vertical : horizontal;
  const sign = side => ['left','top'].includes(side) ? -1 : 1;
  const length = Math.min(100000,Math.floor(room[from]*distance/100));
  if (length <= 0) return; // A flush edge uses a wipe without leaving the stage.
  const height = Math.min(length*.24,Math.max(0,Math.floor(room[cross])));
  const path = [];
  for (let i=1;i<=16;i++) {
    const t = i/16;
    const run = sign(from)*Math.round(length*t) || 0;
    const arc = sign(cross)*Math.round(4*t*(1-t)*height) || 0;
    const [x,y] = sideways ? [run,arc] : [arc,run];
    if (x !== (path.at(-1)?.[0] ?? 0) || y !== (path.at(-1)?.[1] ?? 0)) path.push([x,y]);
  }
  return path;
}

// A repeat of the same object can start a new click even with start:'with'.
// Find boundaries before filtering. The editor supplies the player's timeline
// so unavailable objects stay in the file but cannot become click leaders.
function retainCues(effects,ids,timeline) {
  const playable = timeline?.effects ?? effects;
  const cues = timeline?.cues ?? effectCues(playable);
  const leaders = new Set();
  let index = 0;
  for (const cue of cues) {
    const end = index+cue.length;
    if (ids.has(playable[index].itemId)) {
      while (index < end && ids.has(playable[index].itemId)) index++;
      if (index < end) leaders.add(playable[index].id);
    }
    index = end;
  }
  return effects.filter(effect=>{
    if (leaders.has(effect.id)) delete effect.start;
    return !ids.has(effect.itemId);
  });
}

// Only the app resolves object IDs and generates offsets. An unchecked group
// keeps its visibility and effects, including any previous entrance or exit.
export function animateVisit(stop,view,groups,settings,timeline) {
  const {animation,camera,duration,bend,pullback,easing,order,sequence,revealMs,staggerMs} = settings;
  const next = structuredClone(stop);
  if (camera !== 'keep') {
    next.transition = camera === 'cut' ? {travel:'cut',bend:0,duration:100} : {
      bend,duration,...(easing !== 'classic' && {easing}),
      ...(camera === 'smooth' ? {travel:'custom',pullback} : camera === 'wide' ? {travel:'wide'} : {})
    };
  }
  if (animation === 'keep') return next;
  const ids = new Set(groups.flatMap(group=>group.parts.map(item=>item.id)));
  next.visibility = next.visibility.filter(v=>!ids.has(v.itemId));
  next.effects = retainCues(next.effects,ids,timeline);
  if (animation === 'none') return next;
  const sequenceGroups = [...groups];
  if (order === 'reverse') sequenceGroups.reverse();
  if (order === 'across') sequenceGroups.sort((a,b)=>a.x-b.x || a.y-b.y);
  sequenceGroups.forEach((group,i)=>{
    const delay = sequence === 'stagger' ? Math.min(5000,i*staggerMs) : 0;
    const path = animation === 'trace' ? visitPath(group,view,settings) : undefined;
    group.parts.forEach((item,j)=>{
      const start = j ? 'with' : !i || sequence === 'click' ? undefined : sequence === 'after' ? 'after' : 'with';
      let motion = animation;
      if (animation === 'focus') motion = !i ? 'pop' : 'fade';
      if (animation === 'cascade') motion = ['arrow','line','drawing'].includes(item.type) ? 'wipe' : 'rise';
      if (animation === 'trace') motion = path ? 'path' : 'wipe';
      next.effects.push(newEffect(item.id,'fade-in',{start,motion,path,duration:revealMs,delay}));
    });
  });
  return next;
}
