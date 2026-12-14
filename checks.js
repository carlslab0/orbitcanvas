import { storySteps, viewForStop, visualBox } from './story.js';
import { objectsInStop } from './animation.js';

const labels = ['Fix', 'Review', 'Tips'];
// Tight heading line heights leave a few pixels of glyph ink beyond a
// complete line. Look for meaningful clipping, not this font overhang.
export function overflows(node) {
  if (!node) return false;
  const tolerance = Math.max(2, parseFloat(getComputedStyle(node).fontSize)*.35);
  return node.scrollHeight > node.clientHeight + tolerance || node.scrollWidth > node.clientWidth + 2;
}

// Use the painted editor to measure real line breaks. Reading layout coordinates
// avoids introducing extra clipping when the canvas is zoomed out or rotated.
export function checkPresentation(deck, world, title) {
  const groups = labels.map(() => []);
  const frames = new Map(Array.from(world.querySelectorAll('.frame'), n => [n.dataset.frameId, n]));
  const steps = storySteps(deck), playable = new Set();
  steps.forEach((stop, i) => {
    const view = viewForStop(deck, stop);
    const target = { stop, name: (i+1) + ' · ' + title(stop) };
    if (!view) {
      groups[0].push({ ...target, problem:'Skipped stop', advice:'Choose a camera target that still exists.' });
      return;
    }
    playable.add(stop.id);
    if (stop.target.type === 'wide' && view.frameIds.length < stop.target.frameIds.length) {
      groups[1].push({ ...target, problem:'Incomplete zoom-out', advice:'Select the frames to include in this view again.' });
    }
    if (!view.frameIds.length) groups[1].push({ ...target, problem:'Empty view', advice:'Check where the camera lands.' });
    if (stop.effects.length) {
      const visible = new Set(objectsInStop(deck, stop).map(({item})=>item.id));
      if (stop.effects.some(effect => !visible.has(effect.itemId))) {
        groups[1].push({ ...target, tab:'animations', problem:'Unused effect', advice:'Choose another object or remove the effect.' });
      }
    }
  });
  if (!playable.size) groups[0].unshift({ problem:'No playable stops', advice:'Add a frame or draw a view for your first stop.' });
  for (const frame of deck.frames) {
    const element = frames.get(frame.id);
    const name = frame.free ? 'Free canvas' : (frame.title || 'Untitled frame');
    if (!frame.free) {
      for (const part of ['title','subtitle','kicker']) {
        const node = element?.querySelector('.frame-' + part);
        if (!node?.textContent.trim()) continue;
        if (overflows(node) || node.offsetTop + node.offsetHeight > frame.h + 2 ||
            node.offsetLeft + node.offsetWidth > frame.w + 2) {
          groups[1].push({ frame, name, field:part==='kicker' ? 'edit-headings' : 'frame-'+part,
            problem:'Clipped ' + (part==='kicker'?'small heading':part),
            advice:'Try fewer words, a smaller size or a new position.' });
        }
      }
    }
    const items = new Map(Array.from(element?.querySelectorAll('.frame-item') || [], n => [n.dataset.itemId,n]));
    for (const item of frame.items) {
      const where = { name, frame, item };
      function flag(priority, problem, advice, field) {
        groups[priority].push({ ...where, problem, advice, field });
      }
      if (item.jumpId && !playable.has(item.jumpId)) {
        flag(0,'Broken jump','Choose a playable destination for this object.','item-jump');
      } else if (item.href) {
        flag(2,'Website link','Opening this link may require internet access.','item-url');
      }
      const {x,y,w,h} = visualBox(item);
      const hidden = !frame.free && (x+w <= 0 || y+h <= 0 || x >= frame.w || y >= frame.h);
      if (hidden) flag(1,'Outside the frame','Move the object into the frame or detach it.');
      else if (['text','audio','video'].includes(item.type) && !item.rotation && !frame.free &&
          (x < -2 || y < -2 || x+w > frame.w + 2 || y+h > frame.h + 2)) {
        flag(1,'Partly outside the frame','Move the object inward or enlarge the frame.');
      }
      if (['image','audio','video'].includes(item.type)) {
        if (!item.src) flag(0,'Missing media','Insert the picture or clip again.');
        else if (!item.src.startsWith('data:')) flag(1,'External media','Insert a local copy for offline playback.');
        if (!item.text.trim()) {
          if (item.type === 'image') flag(2,'No alt text','Describe the image if it conveys information.','item-text');
          else flag(2,'Unlabeled clip','Add a descriptive media label.','item-text');
        }
      }
      if (!hidden && item.type === 'text' && item.opacity !== 0 && item.text.trim() && overflows(items.get(item.id))) {
        flag(1,'Clipped text','Increase the box size or shorten the text.','item-text');
      }
    }
  }
  return { groups, stops:steps.length, playable:playable.size };
}

export function openChecks({deck, world, title, inspect, icon}) {
  const { groups, stops, playable } = checkPresentation(deck, world, title);
  const dialog = document.createElement('dialog');
  dialog.id = 'deck-checks';
  dialog.className = 'utility-dialog';
  dialog.setAttribute('aria-labelledby','checks-heading');
  dialog.innerHTML = `<div class="dialog-heading">
    <h2 id="checks-heading">${icon('check')} Check presentation</h2>
    <button class="icon-button" aria-label="Close">${icon('close')}</button></div>
    <div class="checks-summary"></div>
    <div class="checks-filter" role="group" aria-label="Filter results"></div>
    <div class="checks-list" tabindex="0" aria-label="Results"></div>
    <div class="checks-foot">Checks run on this device. Reopen after editing to check again.</div>`;
  const summary = dialog.querySelector('.checks-summary');
  summary.textContent = playable + ' of ' + stops + ' stops playable · ' +
    (groups[0].length ? 'Fix playback issues before presenting.' : 'No blocking issues found.');
  const filters = dialog.querySelector('.checks-filter');
  const list = dialog.querySelector('.checks-list');
  const all = groups.flat();
  function filter(index) {
    for (const [i, button] of Array.from(filters.children).entries()) button.setAttribute('aria-pressed',String(i===index));
    list.replaceChildren();
    list.scrollTop = 0;
    const rows = index ? groups[index-1] : all;
    if (!rows.length) {
      const empty = document.createElement('p');
      empty.className = 'checks-empty';
      empty.textContent = 'No issues found in these checks. Rehearse once to confirm timing and playback.';
      list.append(empty);
    }
    let count = 0;
    function more() {
      const start = count;
      for (const row of rows.slice(count, count+50)) {
        count++;
        const level = index ? index-1 : count <= groups[0].length ? 0 : count <= groups[0].length+groups[1].length ? 1 : 2;
        const canOpen = row.stop || row.frame;
        const tile = document.createElement(canOpen?'button':'div');
        tile.className = 'checks-row';
        tile.dataset.level = level;
        tile.innerHTML = '<span class="checks-level"></span><span class="checks-detail"><strong></strong><span></span><small></small></span>';
        tile.firstElementChild.textContent = level === 2 ? 'Tip' : labels[level];
        tile.querySelector('strong').textContent = row.problem;
        tile.querySelector('.checks-detail span').textContent = row.advice;
        tile.querySelector('small').textContent = (row.name || '').slice(0,100);
        if (canOpen) {
          const label = document.createElement('span');
          label.textContent = 'Open';
          label.className = 'checks-open';
          tile.append(label);
          tile.onclick = () => { dialog.close(); inspect(row); };
        }
        list.append(tile);
      }
      if (start) list.children[start]?.focus();
      if (count < rows.length) {
        const load = document.createElement('button');
        load.className = 'secondary-button';
        load.textContent = 'Show more';
        load.onclick = () => { load.remove(); more(); };
        list.append(load);
      }
    }
    more();
  }
  ['All', ...labels].forEach((label,i)=>{
    const button = document.createElement('button');
    const count = (i?groups[i-1]:all).length;
    button.textContent = label + ' ' + count;
    button.disabled = !!i && !count;
    button.onclick = () => filter(i);
    filters.append(button);
  });
  filter(0);
  document.body.append(dialog);
  dialog.querySelector('.icon-button').onclick = () => dialog.close();
  dialog.onclose = () => dialog.remove();
  dialog.showModal();
}
