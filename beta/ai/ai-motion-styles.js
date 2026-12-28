import { headingId } from '../core/animation.js';
import { visitSettings } from './ai-animation.js';

export const motionStyles = Object.freeze({tour:'Guided tour', explain:'Step by step', kinetic:'Kinetic'});

// Use the incoming leg already measured on the full route. Unchecking a stop
// in review should never change the move into its neighbour.
function flight({leg = '',view,frame},style,position,overview,detail) {
  const quick = style === 'kinetic';
  const far = leg.startsWith('far ');
  const zoom = leg.includes('zoom ');
  const centered = leg.includes('centered');
  // Fit both ends of a long crossing. For an overview or a close-up the
  // destination itself supplies the change in scale, so avoid a second zoom.
  if (far) return {camera:'wide',duration:quick ? 820 : 1100,bend:0};
  if (overview || detail || zoom || centered || style === 'explain') {
    const duration = centered && !zoom ? 300 : overview || zoom ? 760 : 520;
    return {camera:'direct',duration:quick ? Math.round(duration*.8) : duration,bend:0};
  }
  const rect = view?.rect || frame;
  const span = Math.min(rect?.w || 560,rect?.h || 320);
  const arc = Math.min(60,Math.round(span*(quick ? .05 : .08)));
  const opening = leg === 'from overview' || position === 1;
  return {camera:'smooth',duration:(quick ? 440 : 680)+(opening ? 100 : 0),
    pullback:quick ? 5 : 10,bend:opening || !arc ? 0 : position%2 ? -arc : arc,
    easing:quick ? 'classic' : 'smooth'};
}

function entrance({objects,frame},style,position,overview,detail) {
  const count = objects ?? frame?.items?.length ?? 0;
  const quick = style === 'kinetic';
  if (overview || detail) return {animation:quick && detail ? 'focus' : 'fade',
    sequence:'together',revealMs:quick ? 240 : 380};
  if (style === 'explain' && count >= 2 && count <= 6)
    return {animation:'cascade',sequence:'click',revealMs:320};
  if (quick && count === 2)
    return {animation:'split',sequence:'together',distance:18,revealMs:380};
  if (count < 2) {
    if (style === 'explain') return {animation:position%2 ? 'fade' : 'wipe',revealMs:300};
    if (quick) return {animation:position%2 ? 'glide' : 'pop',distance:14,revealMs:position%2 ? 360 : 240};
    return {animation:position%2 ? 'rise' : 'fade',revealMs:380};
  }
  // Objects can outnumber editable groups. Cap the total lead-in even
  // for a complex chart, and avoid moving dozens of marks independently.
  const dense = count > 12;
  const animation = dense ? 'fade' : quick ? 'pulse' : style === 'explain' ? 'cascade' :
    ['rise','cascade','fade'][(position-1)%3];
  const budget = quick ? 580 : style === 'explain' ? 1400 : 930;
  return {animation,revealMs:quick ? 250 : 340,
    staggerMs:Math.min(quick ? 100 : 160,Math.floor(budget/(count-1)))};
}

function plan(item,style,scope) {
  const type = item.stop?.target?.type;
  const overview = type === 'wide' || type === 'canvas';
  const detail = type === 'object' || type === 'region';
  const position = item.position ?? 1;
  const camera = scope === 'objects' ? {camera:'keep'} : flight(item,style,position,overview,detail);
  const objects = scope === 'camera' ? {animation:'keep'} : entrance(item,style,position,overview,detail);
  return {...camera,...objects};
}

export function localMotion(items,style='tour',scope='both') {
  return items.map(item=>visitSettings(plan(item,style,scope),(item.position ?? 1)-1));
}

// The constrained provider schema accepts only these two preset names.
export function motionSketch(item,style='tour',scope='both') {
  const {animation,camera} = plan(item,style,scope);
  return {animation,camera};
}

// An entrance hides its target until the first click. Leave a readable
// anchor on stage during arrival. Keep this choice local to the preview.
function arrivalAnchor(frame,groups,timeline) {
  const title = headingId(frame,'title');
  const animated = new Set(timeline.effects.map(effect=>effect.itemId));
  if (frame.title?.trim() && !animated.has(title) &&
      !groups.some(group=>group.parts.some(item=>item.id === title))) return -1;
  let best, score = 0;
  groups.forEach(({parts,bounds},i)=>{
    if (parts.some(item=>animated.has(item.id) || timeline.initial.get(item.id) === false)) return;
    let size = 0;
    for (const item of parts) {
      if (item.text?.trim()) size = Math.max(size,item.field === 'title' ? 510 : item.fontSize || 18);
    }
    const rank = size || Math.min(.99,bounds.w*bounds.h/(frame.w*frame.h));
    if (rank > score) { score = rank; best = i; }
  });
  return best;
}

export function offlineVisit(item,groups,timeline,style,scope) {
  const skip = new Set();
  // Keep shared views, authored sequences and exits intact. A replacement
  // entrance would erase their click boundaries or reverse their meaning.
  const frame = item.stop.target.type === 'frame';
  let keep = !frame || !groups.length || timeline.cues.length > 1 ||
    timeline.effects.some(effect=>effect.kind !== 'fade-in');
  if (scope !== 'camera' && !keep) {
    const anchor = arrivalAnchor(item.frame,groups,timeline);
    if (anchor >= 0 && groups.length > 1) skip.add(anchor);
    else if (anchor !== -1) keep = true;
    // On a composed slide, the existing build identifies the content. Leave
    // static labels, page numbers and other context unchecked in review.
    // If a target is protected or only part of a group, replacing the rest
    // would split one cue into two, so keep the original build together.
    if (item.stop.automatic && timeline.effects.length) {
      let matched = 0;
      groups.forEach(({parts},i)=>{
        if (parts.every(part=>timeline.initial.get(part.id) === false)) matched += parts.length;
        else skip.add(i);
      });
      if (matched !== timeline.effects.length) keep = true;
    }
  }
  const [settings] = localMotion([{...item,objects:groups.length-skip.size}],style,scope);
  if (keep) settings.animation = 'keep';
  return {settings,skip};
}
