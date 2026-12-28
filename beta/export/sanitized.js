import { t } from '../i18n/index.js';
import { paintView } from '../present/playback.js';
import { slideCanvas, slideStyles } from './exports.js';
import { encodeClip } from '../present/audience-clips.js';

const raster = /^data:image\/(png|jpeg|webp|gif);base64,/i;
const assetKey = node => 'item/' + node.dataset.itemId;
const templates = new WeakMap();

// Work in a template so loading a remote resource is never part of export.
function artwork(snapshot) {
  if (templates.has(snapshot)) return templates.get(snapshot);
  const template = document.createElement('template');
  template.innerHTML = '<div class="presentation">' + (snapshot.surface || '') +
    '<div class="world" style="transition:none">' + snapshot.html + '</div></div>';
  const stage = template.content.firstElementChild;
  templates.set(snapshot, stage);
  return stage;
}

// A region can intersect a frame without including any part of a clip on it.
// Only offer clips wholly inside the selected area. Playback uses a separate
// player, so a partially visible clip could expose pixels outside that area.
function withinRegion(node, rect) {
  const frame = node.closest('.frame').style;
  const {left, top, width, height, transform} = node.style;
  const w = parseFloat(width) / 2, h = parseFloat(height) / 2;
  const cx = parseFloat(frame.left) + parseFloat(left) + w;
  const cy = parseFloat(frame.top) + parseFloat(top) + h;
  const matrix = new DOMMatrixReadOnly(transform || undefined);
  return [[-w,-h],[-w,h],[w,-h],[w,h]].every(([x,y]) => {
    const p = matrix.transformPoint({x,y});
    return p.x + cx >= rect.x && p.x + cx <= rect.x + rect.w &&
      p.y + cy >= rect.y && p.y + cy <= rect.y + rect.h;
  });
}

// The selected camera, even in Context, cannot include neighboring frames.
export function audienceSlide(snapshot, {index, cursor}, edits, clipsOnly = false) {
  const view = snapshot.steps[index];
  const stage = artwork(snapshot).cloneNode(true);
  paintView(stage, view, cursor, 1280, 720);
  const remove = selector => stage.querySelectorAll(selector).forEach(node => node.remove());
  remove('.route-lines,.frame:not(.is-current),.outside-step,.effect-hidden');
  if (view.target?.type === 'object') {
    remove('.frame-art,.connection-layer');
    for (const node of stage.querySelectorAll('.frame-item,[data-heading-id]')) {
      if ((node.dataset.itemId ?? node.dataset.headingId) !== view.target.itemId) node.remove();
    }
  }
  if (view.target?.type === 'region') {
    const {x,y,w,h} = view.rect;
    stage.querySelector('.world').style.clipPath =
      `polygon(${x}px ${y}px,${x+w}px ${y}px,${x+w}px ${y+h}px,${x}px ${y+h}px)`;
  }
  for (const node of stage.querySelectorAll('.frame-item')) {
    if (node.style.getPropertyValue('--item-opacity').trim() === '0') node.remove();
  }
  // The entire media card, including the hidden poster, filename and fallback
  // image, goes away. A clip can only return as a separately authorized asset.
  const media = [], images = [];
  for (const node of stage.querySelectorAll('.item-video,.item-audio')) {
    const eligible = view.target?.type !== 'region' || withinRegion(node, view.rect);
    node.remove();
    const player = node.querySelector('audio,video');
    if (!player || !eligible) continue;
    const key = assetKey(node);
    if (edits.get(key) === null) continue;
    media.push({key, player, kind:player.localName, src:edits.get(key) ?? player.getAttribute('src')});
  }
  if (clipsOnly) return {media};
  for (const node of stage.querySelectorAll('.item-image')) {
    const key = assetKey(node);
    if (edits.get(key) === null) { node.remove(); continue; }
    const image = node.querySelector('img');
    const src = edits.get(key) ?? image?.getAttribute('src') ?? '';
    images.push({key, kind:'image', src});
    if (image && raster.test(src)) image.src = src;
    else if (!image && raster.test(src)) {
      const replacement = document.createElement('img');
      replacement.src = src;
      node.replaceChildren(replacement);
    } else node.remove();
  }
  for (const node of stage.querySelectorAll('.frame,.canvas-surface')) {
    const css = node.style.backgroundImage;
    const photo = css.match(/url\(["']?([^"')]+)["']?\)/);
    if (!photo) continue;
    const key = 'background/' + (node.dataset.frameId ?? '');
    const src = edits.has(key) ? edits.get(key) : photo[1];
    if (src !== null) images.push({key, kind:'background', src});
    node.style.backgroundImage = src && raster.test(src) ? css.replace(photo[1], src) : 'none';
  }
  return { className:stage.className, html:stage.innerHTML, width:1280, height:720, images, media };
}

function assetFailure(asset, page) {
  return Object.assign(Error((t('Stop') + ' ') + (page.index + 1) + (' ' + t('· Could not process') + ' ') + asset.kind + '.'), {
    asset: { key:asset.key, kind:asset.kind },
  });
}

// No spread of project, snapshot or HTML into the serialized payload. All text
// (including chart artwork) is rendered, so even clipped glyphs stay clipped.
export async function audienceFile(snapshot, {plan, edits, approved, signal, progress}) {
  const css = slideStyles();
  const valid = new Set(), encoded = new Map(), clips = [], pages = [];
  let stop = 0, bytes = 0;
  for (const page of plan) {
    signal.throwIfAborted();
    if (!page.cursor) stop++;
    progress(pages.length + 1, plan.length);
    const slide = audienceSlide(snapshot, page, edits);
    for (const asset of slide.images) {
      if (valid.has(asset.key)) continue;
      const image = new Image();
      try {
        if (!raster.test(asset.src)) throw Error();
        image.src = asset.src;
        await image.decode();
        valid.add(asset.key);
      } catch { throw assetFailure(asset, page); }
    }
    const media = [];
    for (const asset of slide.media) {
      if (!approved.has(asset.key)) continue;
      if (!encoded.has(asset.key)) {
        let data;
        try { data = await encodeClip(asset.player, asset.src, signal); }
        catch { throw assetFailure(asset, page); }
        encoded.set(asset.key, clips.push(data) - 1);
        bytes += data.length;
      }
      media.push(encoded.get(asset.key));
    }
    const canvas = await slideCanvas(slide, css);
    const image = canvas.toDataURL('image/png');
    if (!image.startsWith('data:image/png;base64,')) throw Error(t('Could not render the artwork.'));
    bytes += image.length;
    if (bytes > 180 * 1024 * 1024) throw Error(t('Choose fewer stops or shorter clips.'));
    pages.push({stop, image, media});
  }
  signal.throwIfAborted();
  if (!pages.length) throw Error(t('Select at least one stop.'));
  return packageHTML({pages, clips});
}

function audiencePlayer() {
  const {pages, clips} = JSON.parse(document.querySelector('#artwork').textContent);
  const image = document.querySelector('img'), media = document.querySelector('#media');
  const stops = document.querySelector('select'), prev = document.querySelector('#prev'), next = document.querySelector('#next');
  let current = 0;
  pages.forEach(({stop}, index) => {
    if (pages[index - 1]?.stop !== stop) stops.add(new Option('Stop ' + stop, index));
  });
  function go(index) {
    if (!pages[index]) return;
    current = index;
    const page = pages[index];
    image.src = page.image;
    prev.disabled = index === 0;
    next.disabled = index === pages.length - 1;
    stops.selectedIndex = page.stop - 1;
    image.alt = 'Stop ' + page.stop + ', view ' + (index + 1);
    document.querySelector('output').textContent = (index + 1) + ' / ' + pages.length;
    media.querySelectorAll('audio,video').forEach(player => player.pause());
    media.replaceChildren();
    for (const number of page.media) {
      const player = document.createElement(clips[number].startsWith('data:audio/') ? 'audio' : 'video');
      player.controls = true;
      player.playsInline = true;
      player.src = clips[number];
      player.setAttribute('aria-label', 'Clip ' + (number + 1));
      media.append(player);
    }
  }
  prev.onclick = () => go(current - 1);
  next.onclick = image.onclick = () => go(current + 1);
  stops.onchange = () => go(Number(stops.value));
  document.onkeydown = event => {
    if (event.target.closest('audio,video,select') || event.altKey || event.metaKey || event.ctrlKey) return;
    if (event.key === 'Home') go(0);
    else if (event.key === 'End') go(pages.length - 1);
    else if (['ArrowLeft','PageUp'].includes(event.key)) go(current - 1);
    else if (['ArrowRight','PageDown'].includes(event.key) || event.key === ' ' && !event.target.closest('button')) go(current + 1);
    else return;
    event.preventDefault();
  };
  go(0);
}

function packageHTML(data) {
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; media-src data:; img-src data:">
<title>Orbit · Audience</title><style>
body{margin:0;background:#131228;color:#fafaff;font:15px system-ui;display:flex;flex-direction:column;height:100dvh}
img{width:100%;min-height:0;object-fit:contain;flex:1;cursor:pointer}
nav,#media{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:8px}
nav{padding:10px}#media{max-height:34vh;overflow:auto}video,audio{max-width:95vw;max-height:32vh}
button,select{font:inherit;background:#36345b;color:white;border:1px solid #736fa0;border-radius:8px;padding:8px 13px}
button:disabled{opacity:.55}:focus-visible{outline:3px solid #69eacb}
</style><body><img alt=""><div id="media"></div><nav aria-label="Presentation">
<button id="prev" aria-label="Previous">←</button><select aria-label="Jump to stop"></select><output aria-live="polite"></output><button id="next" aria-label="Next">→</button></nav>
<script type="application/json" id="artwork">${JSON.stringify(data).replaceAll('<','\\u003c')}</script>
<script>(${audiencePlayer})();</script></body></html>`;
}

// Choices live only for this dialog. No edit, omission or replacement writes
// to the project. Original filenames are never included in the download.
export function audienceOptions(el, snapshot, refresh) {
  const panel = el('audience'), list = el('clips'), repair = el('repair'), replace = el('replace');
  const edits = new Map(), approved = new Set();
  let failed;
  function change(src) {
    edits.set(failed.key, src);
    failed = undefined;
    refresh();
    el('save').focus();
  }
  el('omit').onclick = () => change(null);
  replace.onchange = () => {
    const file = replace.files[0], asset = failed;
    replace.value = '';
    if (!file) return;
    if (file.size > 24 * 1024 * 1024) {
      el('failure').textContent = t('Choose a file under 24 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => { if (asset === failed) change(reader.result); };
    reader.onerror = () => { el('failure').textContent = t('Could not open this file.'); };
    reader.readAsDataURL(file);
  };
  function update(pages) {
    panel.hidden = !pages;
    failed = undefined;
    repair.hidden = true;
    if (!pages) return;
    list.replaceChildren();
    const seen = new Set();
    if (/class="frame-item item-(audio|video)/.test(snapshot.html)) {
      for (const page of pages) {
        for (const {key, player, kind} of audienceSlide(snapshot, page, edits, true).media) {
          if (seen.has(key)) continue;
          seen.add(key);
          const input = document.createElement('input');
          input.type = 'checkbox';
          input.checked = approved.has(key);
          input.onchange = () => input.checked ? approved.add(key) : approved.delete(key);
          const label = document.createElement('label');
          label.className = 'out-check';
          const range = (player.dataset.clipStart || '0') + 's – ' +
            (player.dataset.clipEnd ? player.dataset.clipEnd + 's' : 'end');
          const name = edits.has(key) ? t('Replacement') : player.getAttribute('aria-label') || kind;
          label.append(input, (t('Stop') + ' ') + (page.index + 1) + ' · ' + name + ' · ' + range +
            (kind === 'video' ? ' · silent video' : ' · audio'));
          list.append(label);
        }
      }
    }
    el('clip-options').hidden = !seen.size;
    el('changes').textContent = edits.size ? edits.size + ' asset(s) omitted or replaced for this file only.' : '';
    panel.hidden = !seen.size && !edits.size;
  }
  function block(error) {
    failed = error.asset;
    panel.hidden = repair.hidden = false;
    el('failure').textContent = error.message + (' ' + t('Omit it or replace it for this download. Existing crops and time ranges apply.'));
    replace.accept = ['audio','video'].includes(failed.kind) ? failed.kind + '/*' : 'image/png,image/jpeg,image/gif,image/webp';
    el('save').disabled = true;
    el('omit').focus();
  }
  return { edits, approved, update, block, get blocked() { return !!failed; } };
}
