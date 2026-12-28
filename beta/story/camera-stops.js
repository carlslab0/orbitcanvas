import { newStop } from '../core/model.js';
import { t } from '../i18n/index.js';

export function chapterCameraDuration(motion,pace,wide=false) {
  const speed = pace === 'brisk' ? .76 : pace === 'slow' ? 1.28 : 1;
  return Math.round((wide ? 980 : 730) * speed * (motion === 'Cinematic' ? 1.25 : 1));
}

// Create extra visits only after the chapter layout has placed the frames.
// The sketch, draft playback and final insert all use this same plan.
export function chapterCameraStops(groups,frames,design) {
  const tour = design?.tour;
  if (!tour || design.motion === 'None' || design.presentationStyle === 'slides') return;
  const placed = new Map(frames.map(frame=>[frame.id,frame]));
  const after = new Map();
  const move = wide => ({travel:'custom',easing:'smooth',bend:0,pullback:0,
    duration:chapterCameraDuration(design.motion,tour.pace,wide)});
  function append(row,target,title,wide=false) {
    const stops = after.get(row.stop.id) || [];
    stops.push(newStop(target,{title,automatic:true,transition:move(wide)}));
    after.set(row.stop.id,stops);
  }
  for (const {title,rows} of groups) {
    for (const row of rows) {
      const frame = placed.get(row.frame.id);
      const detail = frame && tour.details?.get(frame.id);
      if (!detail) continue;
      const name = t('Close-up · {0}',detail.title);
      if (detail.itemId && frame.items.some(item=>item.id === detail.itemId)) {
        append(row,{type:'object',frameId:frame.id,itemId:detail.itemId},name);
      } else if (detail.rect) {
        const {x,y,w,h} = detail.rect;
        if (x>=0 && y>=0 && w>0 && h>0 && x+w<=frame.w && y+h<=frame.h)
          append(row,{type:'region',rect:{x:frame.x+x,y:frame.y+y,w,h}},name);
      }
    }
    if (!tour.chapters || rows.length < 2) continue;
    const frameIds = [...new Set(rows.map(row=>row.frame.id))];
    // Pull back after the last build so a wide shot never gives away
    // the chapter's final answers in advance.
    if (frameIds.length >= 2) append(rows.at(-1),{type:'wide',frameIds},t('Recap · {0}',title),true);
  }
  return after;
}
