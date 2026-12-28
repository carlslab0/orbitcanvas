import { t } from '../i18n/index.js';
import { storySteps, viewForStop, visualBox } from '../core/story.js';
import { objectsInStop } from '../core/animation.js';
import { paintView, stageCamera } from '../present/playback.js';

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
      groups[0].push({ ...target, problem:t('Skipped stop'), advice:t('Choose a camera target that still exists.') });
      return;
    }
    playable.add(stop.id);
    // A user who explicitly chose Context has already opted into neighbors.
    // Review legacy visits where another slide intrudes on the HD picture.
    if (stop.target.type === 'frame' && !stop.stage && !view.rect.free) {
      const {x, y, scale} = stageCamera(view, 1280, 720);
      const neighbor = deck.frames.some(frame => !frame.free && frame.id !== stop.target.frameId &&
        frame.x * scale + x < 1280 && (frame.x + frame.w) * scale + x > 0 &&
        frame.y * scale + y < 720 && (frame.y + frame.h) * scale + y > 0);
      if (neighbor) groups[1].push({ ...target, problem:t('Neighboring frame visible'), field:'stop-stage',
        advice:t('In a 16∶9 preview another frame is visible. Choose Clean to hide it or Context to keep it.') });
    }
    if (stop.target.type === 'wide' && view.frameIds.length < stop.target.frameIds.length) {
      groups[1].push({ ...target, problem:t('Incomplete zoom-out'), advice:t('Select the frames to include in this view again.') });
    }
    if (!view.frameIds.length) groups[1].push({ ...target, problem:t('Empty view'), advice:t('Check where the camera lands.') });
    if (stop.effects.length) {
      const visible = new Set(objectsInStop(deck, stop).map(({item})=>item.id));
      if (stop.effects.some(effect => !visible.has(effect.itemId))) {
        groups[1].push({ ...target, tab:'animations', problem:t('Unused effect'), advice:t('Choose another object or remove the effect.') });
      }
    }
  });
  if (!playable.size) groups[0].unshift({ problem:t('No playable stops'), advice:t('Add a frame or draw a view for your first stop.') });
  for (const frame of deck.frames) {
    const element = frames.get(frame.id);
    const name = frame.free ? t('Free canvas') : (frame.title || t('Untitled frame'));
    if (!frame.free) {
      for (const part of ['title','subtitle','kicker']) {
        const node = element?.querySelector('.frame-' + part);
        if (!node?.textContent.trim()) continue;
        if (overflows(node) || node.offsetTop + node.offsetHeight > frame.h + 2 ||
            node.offsetLeft + node.offsetWidth > frame.w + 2) {
          groups[1].push({ frame, name, field:part==='kicker' ? 'edit-headings' : 'frame-'+part,
            problem:(t('Clipped') + ' ') + (part==='kicker'?t('small heading'):part),
            advice:t('Try fewer words, a smaller size or a new position.') });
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
        flag(0,t('Broken jump'),t('Choose a playable destination for this object.'),'item-jump');
      } else if (item.href) {
        flag(2,t('Website link'),t('Opening this link may require internet access.'),'item-url');
      }
      const {x,y,w,h} = visualBox(item);
      const hidden = !frame.free && (x+w <= 0 || y+h <= 0 || x >= frame.w || y >= frame.h);
      if (hidden) flag(1,t('Outside the frame'),t('Move the object into the frame or detach it.'));
      else if (['text','audio','video'].includes(item.type) && !item.rotation && !frame.free &&
          (x < -2 || y < -2 || x+w > frame.w + 2 || y+h > frame.h + 2)) {
        flag(1,t('Partly outside the frame'),t('Move the object inward or enlarge the frame.'));
      }
      if (['image','audio','video'].includes(item.type)) {
        if (!item.src) flag(0,t('Missing media'),t('Insert the picture or clip again.'));
        else if (!item.src.startsWith('data:')) flag(1,t('External media'),t('Insert a local copy for offline playback.'));
        if (!item.text.trim()) {
          if (item.type === 'image') flag(2,t('No alt text'),t('Describe the image if it conveys information.'),'item-text');
          else flag(2,t('Unlabeled clip'),t('Add a descriptive media label.'),'item-text');
        }
      }
      if (!hidden && item.type === 'text' && item.opacity !== 0 && item.text.trim() && overflows(items.get(item.id))) {
        flag(1,t('Clipped text'),t('Increase the box size or shorten the text.'),'item-text');
      }
    }
  }
  return { groups, stops:steps.length, playable:playable.size };
}

// Build only on request. The public snapshot excludes presenter notes.
// Inert artwork and a fixed 1280 × 720 stage reproduce the audience crop
// without executing media or connecting to a second window.
function audiencePreview({ steps, html, surface }, active, icon) {
  const dialog = document.createElement('dialog');
  dialog.className = 'utility-dialog';
  dialog.id = 'checks-preview';
  dialog.setAttribute('aria-labelledby', 'preview-heading');
  dialog.innerHTML = `<div class="dialog-heading">
    <h2 id="preview-heading">${t('Audience preview')}</h2>
    <button class="icon-button" aria-label="${t('Close preview')}">${icon('close')}</button></div>
    <div class="checks-screen" inert aria-hidden="true">
      <div class="presentation"><div class="viewport"><div class="world"></div></div></div>
    </div>
    <div class="checks-nav">
      <button class="secondary-button" aria-label="${t('Previous moment')}">${icon('arrow-left')}</button>
      <span role="status"></span>
      <button class="secondary-button" aria-label="${t('Next moment')}">${icon('arrow-right')}</button>
    </div>
    <p>${t('16∶9 · Step through each reveal. Rehearse in Present to test motion, sound and links.')}</p>`;
  const screen = dialog.querySelector('.checks-screen');
  const stage = screen.firstElementChild;
  const content = document.createElement('template');
  content.innerHTML = html;
  content.content.querySelectorAll('audio,video,source,button').forEach(n => n.remove());
  content.content.querySelectorAll('[id]').forEach(n => n.removeAttribute('id'));
  stage.querySelector('.world').append(content.content);
  if (surface) stage.querySelector('.viewport').insertAdjacentHTML('afterbegin', surface);
  const [close, prev, next] = dialog.querySelectorAll('button');
  let i = Math.max(0, steps.findIndex(step => step.id === active)), cursor = 0;
  function show(delta = 0) {
    if (delta < 0 && !prev.disabled) {
      if (cursor) cursor--;
      else cursor = steps[--i].effects.length;
    } else if (delta > 0 && !next.disabled) {
      if (cursor < steps[i].effects.length) cursor++;
      else { i++; cursor = 0; }
    }
    const step = steps[i];
    prev.disabled = i === 0 && cursor === 0;
    next.disabled = i + 1 === steps.length && cursor === step.effects.length;
    dialog.querySelector('[role=status]').textContent = (i+1) + ' / ' + steps.length + ' · ' + step.label +
      (step.effects.length ? (' ' + t('· Reveal') + ' ') + cursor + ' / ' + step.effects.length : '');
    paintView(stage, step, cursor, 1280, 720);
  }
  prev.onclick = () => show(-1);
  next.onclick = () => show(1);
  close.onclick = () => dialog.close();
  dialog.onkeydown = event => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      show(event.key === 'ArrowLeft' ? -1 : 1);
    }
  };
  const observer = new ResizeObserver(() => {
    stage.style.transform = 'scale(' + screen.clientWidth / 1280 + ')';
  });
  dialog.onclose = () => { observer.disconnect(); dialog.remove(); };
  document.body.append(dialog);
  dialog.showModal();
  observer.observe(screen);
  show();
}

// Probe embedded sources only. A successful metadata read alone cannot establish
// that a video frame decodes. Avoid starting playback or issuing remote requests.
function decodeLocal(kind, src, signal) {
  return new Promise(resolve => {
    const node = document.createElement(kind === 'image' ? 'img' : kind);
    const timeout = setTimeout(() => finish(false), 6000);
    const abort = () => finish(false);
    function finish(ok) {
      clearTimeout(timeout);
      signal.removeEventListener('abort', abort);
      node.onerror = node.onload = node.onloadeddata = null;
      node.removeAttribute('src');
      if (kind !== 'image') node.load();
      resolve(ok);
    }
    if (signal.aborted) return finish(false);
    signal.addEventListener('abort', abort, {once:true});
    node.onerror = () => finish(false);
    if (kind === 'image') node.onload = () => finish(node.naturalWidth > 0);
    else {
      node.preload = 'auto';
      node.muted = true;
      node.onloadeddata = () => finish(kind !== 'video' || node.videoWidth > 0);
    }
    node.src = src;
  });
}

async function localResources(deck, signal) {
  const media = new Map(), fonts = new Map(), failures = [];
  let external = 0, missing = 0;
  const addFont = (name, where) => {
    if (name && name !== 'system-ui' && !fonts.has(name)) fonts.set(name, where);
  };
  function addMedia(kind, src, where) {
    if (!src) missing++;
    else if (!src.startsWith('data:')) external++;
    else if (!media.has(src)) media.set(src, {kind, where});
  }
  if (deck.backdrop?.src) addMedia('image', deck.backdrop.src, {name:t('Canvas background')});
  for (const frame of deck.frames) {
    const where = {frame, name:frame.free ? t('Free canvas') : frame.title || t('Untitled frame')};
    if (frame.backdrop?.src) addMedia('image', frame.backdrop.src, where);
    addFont(frame.layout?.fontFamily, where);
    for (const heading of Object.values(frame.headings || {})) addFont(heading.fontFamily, where);
    for (const item of frame.items) {
      const target = {...where, item};
      addFont(item.fontFamily, target);
      if (['image','audio','video'].includes(item.type)) addMedia(item.type, item.src, target);
    }
  }
  // Only test families explicitly requested by the author. Never enumerate
  // installed fonts, register the probe with the document or store results.
  for (const [family, where] of fonts) {
    if (signal.aborted) return;
    try { await new FontFace('OrbitCheck', 'local(' + JSON.stringify(family) + ')').load(); }
    catch {
      failures.push({...where, problem:(t('Check font ·') + ' ') + family,
        advice:t('This browser could not confirm the local font. Review line breaks or use System.')});
    }
  }
  const queue = media.entries();
  async function next() {
    for (const [src, {kind, where}] of queue) {
      if (signal.aborted) return;
      if (!await decodeLocal(kind, src, signal)) failures.push({...where,
        problem:(t('Check embedded') + ' ') + kind,
        advice:t('This browser could not decode the start of this file. Test it here or replace it before presenting.')});
    }
  }
  await Promise.all([next(),next()]);
  return {failures, external, missing, count:media.size};
}

export function openChecks({deck, world, title, inspect, icon, snapshot, active}) {
  const { groups, stops, playable } = checkPresentation(deck, world, title);
  const dialog = document.createElement('dialog');
  dialog.id = 'deck-checks';
  dialog.className = 'utility-dialog';
  dialog.setAttribute('aria-labelledby','checks-heading');
  dialog.innerHTML = `<div class="dialog-heading">
    <h2 id="checks-heading">${icon('check')} ${t('Check presentation')}</h2>
    <button class="icon-button" aria-label="${t('Close')}">${icon('close')}</button></div>
    <div class="checks-summary"></div>
    <div class="checks-resources" role="status">${t('Checking local fonts and media…')}</div>
    <div class="checks-filter" role="group" aria-label="${t('Filter results')}"></div>
    <div class="checks-list" tabindex="0" aria-label="${t('Results')}"></div>
    <div class="checks-foot"><span>${t('Checks run on this device. Reopen after editing to check again.')}</span>
      <button class="secondary-button" id="preview-audience">${t('Audience preview')}</button></div>`;
  const summary = dialog.querySelector('.checks-summary');
  summary.textContent = t('{0} of {1} stops playable ·', playable, stops) + ' ' +
    (groups[0].length ? t('Fix playback issues before presenting.') : t('No blocking issues found.'));
  const filters = dialog.querySelector('.checks-filter');
  const list = dialog.querySelector('.checks-list');
  const rowsByTile = new WeakMap();
  let all = groups.flat(), selected = 0;
  function filter(index) {
    selected = index;
    for (const [i, button] of Array.from(filters.children).entries()) button.setAttribute('aria-pressed',String(i===index));
    list.replaceChildren();
    list.scrollTop = 0;
    const rows = index ? groups[index-1] : all;
    if (!rows.length) {
      const empty = document.createElement('p');
      empty.className = 'checks-empty';
      empty.textContent = t('No issues found in these checks. Rehearse once to confirm timing and playback.');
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
        rowsByTile.set(tile, row);
        tile.className = 'checks-row';
        tile.dataset.level = level;
        tile.innerHTML = '<span class="checks-level"></span><span class="checks-detail"><strong></strong><span></span><small></small></span>';
        tile.firstElementChild.textContent = level === 2 ? t('Tip') : t(labels[level]);
        tile.querySelector('strong').textContent = row.problem;
        tile.querySelector('.checks-detail span').textContent = row.advice;
        tile.querySelector('small').textContent = (row.name || '').slice(0,100);
        if (canOpen) {
          const label = document.createElement('span');
          label.textContent = t('Open');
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
        load.textContent = t('Show more');
        load.onclick = () => { load.remove(); more(); };
        list.append(load);
      }
    }
    more();
  }
  [t('All'), ...labels.map(label => t(label))].forEach((label,i)=>{
    const button = document.createElement('button');
    const count = (i?groups[i-1]:all).length;
    button.textContent = label + ' ' + count;
    button.disabled = !!i && !count;
    button.onclick = () => filter(i);
    filters.append(button);
  });
  filter(0);
  const preview = dialog.querySelector('#preview-audience');
  preview.disabled = !playable || !snapshot;
  preview.onclick = () => audiencePreview(snapshot(), active, icon);
  document.body.append(dialog);
  dialog.querySelector('.icon-button').onclick = () => dialog.close();
  const controller = new AbortController();
  dialog.onclose = () => { controller.abort(); dialog.remove(); };
  dialog.showModal();
  const resources = dialog.querySelector('.checks-resources');
  localResources(deck, controller.signal).then(result => {
    if (!dialog.open || !result) return;
    const { failures, external, missing, count } = result;
    const problems = failures.length + external + missing;
    resources.textContent = problems
      ? (t('Offline playback needs review ·') + ' ') + problems + (problems === 1 ? ' issue' : ' issues')
      : t('Local fonts and media checked') + (count ? ' · ' + count + ' embedded' : '') + (' ' + t('· Rehearse on this device'));
    if (!failures.length) return;
    groups[1].push(...failures);
    all = groups.flat();
    for (const i of [0,2]) {
      const button = filters.children[i];
      button.disabled = false;
      button.textContent = (i ? t(labels[1]) : t('All')) + ' ' + (i ? groups[1] : all).length;
    }
    // Keep keyboard focus, scroll and any already expanded result pages.
    if (selected === 0 || selected === 2) {
      const focused = rowsByTile.get(document.activeElement);
      const index = (selected ? groups[1] : all).indexOf(focused);
      const scroll = list.scrollTop, length = list.children.length;
      filter(selected);
      while (list.children.length < Math.max(length, index + 2) && list.lastElementChild?.matches('.secondary-button')) {
        list.lastElementChild.click();
      }
      if (index >= 0) list.children[index]?.focus({preventScroll:true});
      list.scrollTop = scroll;
    }
  }).catch(() => { resources.textContent = t('Local playback unconfirmed · Rehearse on this device'); });
}
