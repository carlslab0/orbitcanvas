import { boundsForFrames, visualBox } from '../core/story.js';
import { stageCamera } from '../present/playback.js';

function contains(box, {x,y,w,h}) {
  return w > 0 && h > 0 && x >= box.x && y >= box.y && x+w <= box.x+box.w && y+h <= box.y+box.h;
}

// Use a typical projector to check the actual gain after the player's margins.
// A full-width quote or tall illustration may already fill the screen.
function closer(frame, rect, wide) {
  const scale = view => stageCamera(view,1280,720).scale;
  return scale({rect,wide,maxScale:6}) >= 1.05 * scale({rect:frame,clean:true});
}

function caption(value) {
  const chars = Array.from(value.trim().replace(/\s+/gu,' '));
  return chars.length > 80 ? chars.slice(0,79).join('') + '…' : chars.join('');
}

// Prefer a live object reference. For multi-object artwork the caller places
// the local rectangle on the canvas once the chapter layout is known.
export function closeupCandidate({frame,layout,points=[],detail=''}) {
  if (!frame?.items?.length || frame.free) return null;
  const {items,w,h} = frame;
  const page = {x:0,y:0,w,h};
  const group = id => items.filter(item=>item.groupId === id);
  function object(item, name) {
    const box = visualBox(item);
    if (!contains(page,box) || !closer(frame,box,false)) return null;
    return {itemId:item.id,title:caption(name || frame.title)};
  }
  function region(box, name) {
    if (!contains(page,box)) return null;
    const x = Math.max(0,Math.floor(box.x)-8), y = Math.max(0,Math.floor(box.y)-8);
    const right = Math.min(w,Math.ceil(box.x+box.w)+8);
    const bottom = Math.min(h,Math.ceil(box.y+box.h)+8);
    const rect = {x,y,w:right-x,h:bottom-y};
    return closer(frame,rect,true) ? {rect,title:caption(name || frame.title)} : null;
  }

  // The donut ring is itself an image. Target the card including its legend.
  const card = items.find(item=>item.chartData && item.groupId?.startsWith('chart-'));
  if (card) {
    const parts = group(card.groupId);
    const name = parts.find(item=>item.id.startsWith('plot-title-'))?.text;
    const box = visualBox(card);
    return parts.every(item=>contains(box,visualBox(item))) ?
      object(card,name) : region(boundsForFrames(parts),name);
  }
  const photo = items.find(item=>item.type === 'image' && item.src && !item.groupId &&
    item.opacity !== 0 && Math.min(item.w,item.h) >= 96);
  if (photo) return object(photo,photo.text);
  const art = items.find(item=>item.groupId?.startsWith('art-'));
  if (art) {
    const parts = group(art.groupId);
    const box = boundsForFrames(parts);
    if (parts.length > 1 && Math.min(box.w,box.h) >= 120) {
      const shot = region(box,frame.title);
      if (shot) return shot;
    }
  }

  const text = items.filter(item=>item.type === 'text' && !item.groupId && item.opacity !== 0 &&
    item.text.trim() && item.w >= 220);
  if (layout === 'metric') {
    // Keep the unit directly beneath the amount, even on mirrored spreads.
    const amount = text.find(item=>item.fontSize >= 44 && Number.isFinite(Number(item.text)));
    if (!amount) return null;
    const unit = text.find(item=>Math.abs(item.x-amount.x) < 10 &&
      item.y >= amount.y+amount.h && item.y <= amount.y+amount.h+24);
    return unit ? region(boundsForFrames([amount,unit]),amount.text + ' ' + unit.text) : null;
  }
  if (layout === 'quote') {
    const words = text.find(item=>item.fontSize >= 24);
    const mark = items.find(item=>item.type === 'text' && item.text === '“' && item.w < 220);
    return words && mark ? region(boundsForFrames([mark,words]),words.text) : null;
  }

  // Prefer the concluding point in a sequence. Only consider copy that came
  // from the slide, so a step number or an ornamental label cannot qualify.
  for (const value of [...points].reverse().concat(detail)) {
    if ((value.match(/\p{L}/gu)?.length || 0) < 3) continue;
    const item = text.find(item=>item.text === value && item.fontSize >= 24 && item.h >= 64);
    if (item) return object(item,value);
  }
  return null;
}
