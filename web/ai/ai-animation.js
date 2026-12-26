import { headingObjects, newEffect } from '../core/model.js';
import { effectCues, objectsInStop } from '../core/animation.js';
import { boundsForFrames } from '../core/story.js';
import { validVariation } from './ai-direction.js';

const entrances = ['rise','focus','cascade','trace','glide','split','pulse','fade','wipe','pop'];
export const animations = Object.freeze(['auto','none',...entrances]);
export const pathEntrances = Object.freeze(['trace','glide','split']);

// Existing visits can also keep either track unchanged.
export const visitChoices = {
  animation:[...entrances,'none','keep'],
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

// Each delay is measured from the cue start. Fit every gap into the
// player's delay range before assigning times to individual groups.
export function maxStagger(groupCount) {
  return Math.floor(visitLimits.staggerMs[1]/Math.max(1,groupCount-1));
}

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
  if (['glide','split','pulse','fade','wipe','pop'].includes(style)) {
    const settings = visitSettings({animation:style,camera:'keep'},index);
    if (cinematic) settings.revealMs = Math.round(settings.revealMs*1.5);
    return animateVisit(next,{rect:frame},draftGroups(frame,groups),settings);
  }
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

// The title and subtitle are laid out by CSS. Keep heading travel short.
const headingBounds = frame => ({x:.045*frame.w,y:.05*frame.h,w:.91*frame.w,h:.9*frame.h});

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
      const bounds = parts[0].type === 'heading' ? headingBounds(frame) :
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
  const {animation} = plan;
  return {duration:560, bend:(index%2 ? 26 : -26), pullback:9, easing:'smooth',
    revealMs:pathEntrances.includes(animation) ? 480 : animation === 'focus' ? 340 : 300,
    staggerMs:['pulse','cascade'].includes(animation) ? 155 : animation === 'focus' ? 205 : 70,
    sequence:animation === 'split' ? 'together' : 'stagger', order:'reading', direction:'auto',
    distance:animation === 'split' ? 45 : 20, ...plan};
}

function draftCamera(row,style,chapterStart) {
  const allowed = ['smooth','wide','cut'];
  if (allowed.includes(row.cameraOverride)) return row.cameraOverride;
  if (style === 'slides') return 'cut';
  if (style !== 'zoom' && allowed.includes(row.transition)) return row.transition;
  return chapterStart ? 'wide' : 'smooth';
}

// Reserve long sweeps for artwork. Put repeated effects in the same slot
// across feature and body so a change of layout also changes the entrance.
const directions = {
  editorial: {
    feature:['fade','glide','rise'], body:['fade','wipe','rise'],
    steps:['cascade','wipe'], plot:['fade','wipe'], tempo:1.05, arc:.48, depth:.55
  },
  gallery: {
    feature:['glide','trace','split'], body:['glide','trace','fade'],
    steps:['cascade','pulse'], plot:['cascade','fade'], tempo:1.16, arc:1.2, depth:1.1
  },
  blueprint: {
    feature:['wipe','split','trace'], body:['wipe','split','rise'],
    steps:['wipe','cascade'], plot:['wipe','pulse'], tempo:.96, arc:.25, depth:.65
  },
  kinetic: {
    feature:['pulse','split','glide'], body:['pulse','split','rise'],
    steps:['pulse','cascade'], plot:['pulse','wipe'], tempo:.86, arc:1.05, depth:.92
  }
};

function automaticEntrance(row,profile,pick,cinematic,chart) {
  const {layout} = row;
  if (layout === 'statement') return 'fade';
  if (layout === 'quote' || layout === 'editorial' && row.detail?.length > 260) return 'none';
  const opening = layout === 'hero' || layout === 'section';
  const steps = layout === 'process' || layout === 'diagram';
  if (!profile) {
    if (chart || steps) return 'cascade';
    if (layout === 'metric') return 'focus';
    if (opening) return cinematic || row.image ? 'trace' : 'rise';
    return layout === 'closing' || row.image ? 'fade' : 'rise';
  }
  if (layout === 'comparison') return 'split';
  if (layout === 'metric') return pick(['focus','pulse']);
  if (steps) return pick(profile.steps);
  if (layout === 'table') return pick(['wipe','fade']);
  if (chart) return pick(profile.plot);
  if (layout === 'closing') return pick(['fade',profile.feature[1],'rise']);
  return pick(opening ? profile.feature : profile.body);
}

const autoEntrance = row => !animations.includes(row.animation) || row.animation === 'auto';
const motionProfile = name => typeof name === 'string' && Object.hasOwn(directions,name) && directions[name];

// Pace stretches model suggestions too. A field edited in review is an
// exact author choice and survives later changes to the deck pace.
function timedSuggestions(row,stretch) {
  const suggested = draftMotionPlan(row.motionPlan) || {};
  for (const key of ['duration','revealMs','staggerMs']) {
    if (!Object.hasOwn(suggested,key)) continue;
    const [min,max] = visitLimits[key];
    suggested[key] = Math.min(max,Math.max(min,Math.round(suggested[key]*stretch)));
  }
  return {...suggested,...draftMotionPlan(row.timingOverrides)};
}

// Use the prepared layout (including fallbacks after edits), then layer any
// bounded directions from the model or author over the local pacing.
export function draftMotion(row,index=0,motion,presentationStyle,reducedMotion,options={}) {
  const {layout,chapter} = row;
  const cinematic = motion === 'Cinematic' || motion == null && presentationStyle === 'zoom';
  const chart = ['bar','line','donut','table'].includes(layout);
  const feature = ['hero','section','closing'].includes(layout);
  const chapterStart = index > 0 && !!chapter;
  const camera = draftCamera(row,presentationStyle,chapterStart);
  const automatic = autoEntrance(row);
  const profile = motionProfile(options.direction);
  const variation = validVariation(row.variation) ? row.variation :
    validVariation(options.variation) ? options.variation : 0;
  // A golden-ratio step avoids a repeating two- or three-slide cycle. No
  // random state, object IDs or frame positions enter the preview or save.
  const beat = index * .61803398875;
  const pick = list => list[(variation + (list.length === 2 ? index : Math.floor(beat*list.length))) % list.length];
  const animation = automatic ? automaticEntrance(row,profile,pick,cinematic,chart) : row.animation;

  // Give chapter changes room to travel and settle quickly on data and
  // text. Keep paired comparisons simultaneous and dense charts compact.
  const wide = camera === 'wide';
  const calm = chart || layout === 'quote' || layout === 'metric' || layout === 'statement';
  const expansive = wide || chapterStart || feature;
  const pace = (subtle,film) => cinematic ? film : subtle;
  const stretch = options.pace === 'slow' ? 1.28 : options.pace === 'brisk' ? .76 : 1;
  const tempo = profile ? profile.tempo * pick([1,.92,1.08,.96,1.04]) : 1;
  const ms = n => Math.round(n*tempo*stretch);
  const duration = ms(wide ? pace(820,1350) : expansive ? pace(660,1160) : calm ? pace(450,830) : pace(540,980));
  const arc = expansive ? pace(46,160) : calm ? pace(10,45) : pace(24,95);
  const pullback = expansive ? pace(12,32) : calm ? pace(4,12) : pace(8,23);
  const bend = profile ? Math.round(arc*profile.arc*pick([-.95,.72,1.12,-.63,0])) :
    (index%2 ? 1 : -1)*arc;
  const depth = profile ? Math.round(pullback*profile.depth*pick([1,.82,1.06,.94])) : pullback;
  const revealMs = ms(pathEntrances.includes(animation) ? pace(470,720) : chart ? pace(260,370) : pace(310,490));
  const step = ms(['cascade','pulse'].includes(animation) ? pace(150,220) :
    animation === 'focus' ? pace(190,300) : pace(85,140));
  const count = row.data?.length || 0;
  const staggerMs = chart && count > 1 ? Math.min(step,Math.floor(pace(850,1350)/(count-1))) : step;
  const settings = {
    animation,camera,duration,bend:bend || 0,pullback:depth,
    easing:options.direction === 'kinetic' && !wide && !calm ? 'classic' : 'smooth',revealMs,
    sequence:animation === 'split' || automatic && layout === 'comparison' ? 'together' : 'stagger',
    staggerMs,order:'reading',direction:'auto',distance:animation === 'split' ? pace(30,52) : pace(10,20),
    ...timedSuggestions(row,stretch)
  };
  if (motionOff(motion,reducedMotion)) return {...settings,camera:'cut',animation:'none'};
  return settings;
}

function draftGroups(frame,sets) {
  return sets.map(parts=>{
    const bounds = parts[0].type === 'heading' ? headingBounds(frame) : boundsForFrames(parts);
    return {parts,frame,bounds,x:bounds.x,y:bounds.y};
  });
}

// Only the composed slide knows the actual group count. Apply the player's
// limit to all staggered starts, then shorten only generated timings to fit
// the eight-second budget. Keep the author's original edits on the slide.
function limitDraftCue(settings,count,slide) {
  if (count < 2 || settings.animation === 'none') return;
  if (settings.sequence === 'stagger')
    settings.staggerMs = Math.min(settings.staggerMs,maxStagger(count));
  if (!slide.motionPlan) return;
  const edited = draftMotionPlan(slide.timingOverrides) || {};
  const budget = 8000;
  if (settings.sequence === 'after' && edited.revealMs == null) {
    settings.revealMs = Math.min(settings.revealMs,Math.floor(budget/count));
  } else if (settings.sequence === 'stagger') {
    if (edited.staggerMs == null) {
      const available = budget-settings.revealMs;
      settings.staggerMs = Math.min(settings.staggerMs,Math.floor(available/(count-1)));
    } else if (edited.revealMs == null) {
      const delay = settings.staggerMs*(count-1);
      settings.revealMs = Math.min(settings.revealMs,budget-delay);
    }
  }
}

// Auto can coordinate a picture and its caption. Keep Split synchronized,
// reserve sweeping paths for the picture and let the text settle sooner.
// On layered drawings, reveal the ground before the linework and accents.
// Explicit entrance settings always keep their exact timings.
function directArtwork(groups,slide,settings) {
  const {animation} = settings;
  if (animation === 'split' || animation === 'none') return;
  const artwork = groups.find(({parts})=>parts.some(p=>p.groupId?.startsWith('art-') || p.type === 'image'));
  if (!artwork) return;
  const plan = {...draftMotionPlan(slide.motionPlan),...draftMotionPlan(slide.timingOverrides)};
  const localTiming = !['revealMs','staggerMs','sequence'].some(key=>Object.hasOwn(plan,key));
  if (localTiming && artwork.parts.length > 1 && ['pulse','wipe'].includes(animation))
    artwork.layered = true;
  for (const group of groups) {
    if (group === artwork || !group.parts.every(item=>item.type === 'text')) continue;
    group.caption = animation === 'fade' ? 'rise' : 'fade';
    if (localTiming && pathEntrances.includes(animation)) group.duration = Math.round(settings.revealMs*.68);
  }
}

// Plan once from the composed slide. The review controls use these exact
// settings even when invalid points or missing data changed the layout.
export function animateDraft(visit,slide,{frame,builds,content},options) {
  const {index,motion,presentationStyle,reducedMotion} = options;
  // Axes, chart titles and explanatory captions remain visible. A build is
  // one data row or one complete step including its incoming connector.
  const chart = content.filter(item=>item.groupId?.startsWith('chart-'));
  const sets = builds.length || !content.length ? builds : contentGroups(frame,chart.length ? chart : content);
  const groups = draftGroups(frame,sets);
  const settings = draftMotion(slide,index,motion,presentationStyle,reducedMotion,options);
  limitDraftCue(settings,groups.length,slide);
  if (motionProfile(options.direction) && autoEntrance(slide)) directArtwork(groups,slide,settings);
  const stop = animateVisit(visit,{rect:frame},groups,settings);
  const draft = {stop,motionSettings:{...settings,groupCount:groups.length}};
  // A chapter split or merge changes the camera leg, never its object
  // builds. Derive the alternate move here while author timing is available.
  if (index && !slide.cameraOverride && settings.camera !== 'cut' &&
      (presentationStyle === 'zoom' || !slide.transition)) {
    const alternate = draftMotion({...slide,chapter:!slide.chapter},index,motion,presentationStyle,reducedMotion,options);
    draft.chapterMoves = slide.chapter
      ? {start:stop.transition,inside:cameraMove(alternate)}
      : {start:cameraMove(alternate),inside:stop.transition};
  }
  return draft;
}

// Opposing panels meet on their dominant axis. Use the actual geometry,
// including poses and rotations, so reversing the cue order never swaps sides.
function splitSides(groups) {
  const centers = groups.map(({x,y,bounds})=>({x:x+bounds.w/2,y:y+bounds.h/2,w:0,h:0}));
  const {x,y,w,h} = boundsForFrames(centers);
  if (!w && !h) return centers.map(()=>'auto');
  return centers.map(center=>w >= h ? (center.x < x+w/2 ? 'left' : 'right') :
    (center.y < y+h/2 ? 'top' : 'bottom'));
}

function visitPath({bounds,frame},view,{animation,direction,distance}) {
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
  // Glide traces a shallow S, split travels on a straight rail. Each lobe
  // has its own clearance, even when the object sits on a frame edge.
  const clearance = sideways ? Math.min(room.top,room.bottom) : Math.min(room.left,room.right);
  const wave = Math.min(length*.095,Math.max(0,Math.floor(clearance)));
  const path = [];
  for (let i=1;i<=16;i++) {
    const t = i/16;
    const run = sign(from)*Math.round(length*t) || 0;
    const offset = animation === 'split' ? 0 : animation === 'glide' ?
      wave*Math.sin(2*Math.PI*t) : 4*t*(1-t)*height;
    const arc = sign(cross)*Math.round(offset) || 0;
    const [x,y] = sideways ? [run,arc] : [arc,run];
    if (x !== (path.at(-1)?.[0] ?? 0) || y !== (path.at(-1)?.[1] ?? 0)) path.push([x,y]);
  }
  return path;
}

// Draw links, accent the mark or key figure and let supporting copy dissolve.
// These simultaneous layers stay in one editable cue per group.
function pulseMotion(item) {
  if (['line','arrow'].includes(item.type) || item.variant === 'pen') return 'wipe';
  if (item.type === 'text' || item.type === 'heading') {
    const figure = item.text.length <= 8 && /^[-+]?\d/.test(item.text);
    return item.fontSize >= 64 || figure ? 'pop' : 'fade';
  }
  return 'pop';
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

function cameraMove({camera,duration,bend,pullback,easing}) {
  if (camera === 'cut') return {travel:'cut',bend:0,duration:100};
  return {
    bend,duration,...(easing !== 'classic' && {easing}),
    ...(camera === 'smooth' ? {travel:'custom',pullback} : camera === 'wide' ? {travel:'wide'} : {})
  };
}

// Only the app resolves object IDs and generates offsets. An unchecked group
// keeps its visibility and effects, including any previous entrance or exit.
export function animateVisit(stop,view,groups,settings,timeline) {
  const {animation,camera,order,sequence,revealMs,staggerMs} = settings;
  const next = structuredClone(stop);
  if (camera !== 'keep') next.transition = cameraMove(settings);
  if (animation === 'keep') return next;
  const ids = new Set(groups.flatMap(group=>group.parts.map(item=>item.id)));
  next.visibility = next.visibility.filter(v=>!ids.has(v.itemId));
  next.effects = retainCues(next.effects,ids,timeline);
  if (animation === 'none') return next;
  const sequenceGroups = [...groups];
  if (order === 'reverse') sequenceGroups.reverse();
  if (order === 'across') sequenceGroups.sort((a,b)=>a.x-b.x || a.y-b.y);
  const sides = animation === 'split' && splitSides(sequenceGroups);
  const step = sequence === 'stagger' ? Math.min(staggerMs,maxStagger(groups.length)) : 0;
  sequenceGroups.forEach((group,i)=>{
    const delay = i*step;
    const entrance = group.caption || animation;
    const path = pathEntrances.includes(entrance) ?
      visitPath(group,view,sides ? {...settings,direction:sides[i]} : settings) : undefined;
    group.parts.forEach((item,j)=>{
      const start = j ? 'with' : !i || sequence === 'click' ? undefined : sequence === 'after' ? 'after' : 'with';
      let motion = entrance;
      if (entrance === 'focus') motion = !i ? 'pop' : 'fade';
      if (entrance === 'cascade') motion = ['arrow','line','drawing'].includes(item.type) ? 'wipe' : 'rise';
      if (entrance === 'pulse') motion = pulseMotion(item);
      if (pathEntrances.includes(entrance)) motion = path ? 'path' : 'wipe';
      const offset = group.layered ? Math.round(revealMs*.32*j/(group.parts.length-1)) : 0;
      next.effects.push(newEffect(item.id,'fade-in',{start,motion,path,
        duration:(group.duration ?? revealMs)-offset,delay:delay+offset}));
    });
  });
  return next;
}
