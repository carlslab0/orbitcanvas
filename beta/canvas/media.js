import { t } from '../i18n/index.js';
import { normalizeClipRange } from '../core/model.js';

// Uploaded media stays inside the deck. Only PDF imports need a decoder.
// PDF.js and its worker ship with the editor, including the portable build.
const MiB = 1024 * 1024;
const pageLimit = 24;
const fileTypes = {
  mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav', oga: 'audio/ogg',
  ogg: 'audio/ogg', flac: 'audio/flac', aac: 'audio/aac', weba: 'audio/webm',
  mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm', ogv: 'video/ogg',
  pdf: 'application/pdf',
};
const escape = text => String(text).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);

function playbackOptions(item = {}) {
  const options = [['playOnEntry', t('Play on entry')], ['loop', t('Loop')], ['muted', t('Start muted')]];
  return `<div class="clip-options">${options.map(([key, label]) =>
    `<label><input type="checkbox" name="${key}"${item[key] === true ? ' checked' : ''}>${label}</label>`
  ).join('')}</div>
  <p class="clip-hint">${t('For automatic playback, put the clip in a frame or add a Zoom stop to it. In wider views, press Play.')}</p>`;
}

const clipDurations = new WeakMap();

function clipDuration(item) {
  if (!item.src) return Promise.resolve(null);
  if (!clipDurations.has(item)) {
    const duration = new Promise(resolve => {
      const probe = document.createElement(item.type);
      probe.preload = 'metadata';
      const finish = value => {
        clearTimeout(timeout);
        probe.onloadedmetadata = probe.onerror = null;
        probe.removeAttribute('src');
        probe.load();
        resolve(Number.isFinite(value) && value > 0 ? value : null);
      };
      const timeout = setTimeout(() => finish(null), 5000);
      probe.onloadedmetadata = () => finish(probe.duration);
      probe.onerror = () => finish(null);
      probe.src = item.src;
    });
    clipDurations.set(item, duration);
  }
  return clipDurations.get(item);
}

function bindRangeInputs(item, section, container, mutate) {
  const form = section.querySelector('.clip-range');
  const start = form.querySelector('#clip-start');
  const end = form.querySelector('#clip-end');
  const status = form.querySelector('#clip-range-status');
  const apply = form.querySelector('#clip-apply-range');
  const clear = form.querySelector('#clip-full-range');
  let fileLength, checking = true;

  function draft() {
    const clipStart = start.value === '' ? 0 : start.valueAsNumber;
    const clipEnd = end.value === '' ? undefined : end.valueAsNumber;
    const range = normalizeClipRange({ clipStart, clipEnd });
    if (start.validity.badInput || !Number.isFinite(clipStart) || clipStart < 0 ||
        (clipStart > 0 && !range.clipStart)) {
      return { input: start, error: 'Enter a start of zero or more seconds, to three decimal places.' };
    }
    if (end.validity.badInput || (clipEnd !== undefined && !range.clipEnd)) {
      return { input: end, error: 'Enter an end after the start, or leave it blank.' };
    }
    if (fileLength && (range.clipStart ?? 0) >= fileLength) {
      return { input: start, error: t('Start must be before the end of the file.') };
    }
    if (fileLength && (range.clipEnd ?? 0) > fileLength + .0005) {
      return { input: end, error: 'End must be within the file.' };
    }
    return { range };
  }
  function preview(showError) {
    const { range, input, error } = draft();
    for (const field of [start, end]) {
      if (showError && field === input) field.setAttribute('aria-invalid', 'true');
      else field.removeAttribute('aria-invalid');
    }
    status.textContent = showError && error ? error : checking ? t('Checking file length…') :
      fileLength ? (t('File length:') + ' ') + Number(fileLength.toFixed(3)) + ' s.' : '';
    status.classList.toggle('clip-range-error', Boolean(showError && error));
    apply.disabled = checking || Boolean(range && range.clipStart === item.clipStart && range.clipEnd === item.clipEnd);
  }
  function save(range) {
    if (range.clipStart !== item.clipStart || range.clipEnd !== item.clipEnd) mutate(() => {
      delete item.clipStart;
      delete item.clipEnd;
      Object.assign(item, range);
    });
    container.querySelector('#clip-start')?.focus({ preventScroll: true });
  }
  form.addEventListener('input', () => preview(true));
  form.onsubmit = event => {
    event.preventDefault();
    if (checking) return;
    const { range, input } = draft();
    if (range) save(range);
    else {
      preview(true);
      input.focus();
    }
  };
  clear.onclick = () => {
    if (item.clipStart || item.clipEnd) save({});
    else { start.value = end.value = ''; preview(false); start.focus(); }
  };
  preview(false);
  clipDuration(item).then(length => {
    if (!form.isConnected) return;
    checking = false;
    fileLength = length;
    preview(true);
  });
}

export function bindMediaInspector(item, container, mutate) {
  const section = document.createElement('div');
  section.className = 'field-group clip-settings';
  const range = normalizeClipRange(item);
  section.innerHTML = '<h3>' + t('Playback') + '</h3>' + playbackOptions(item) + `
    <form class="clip-range" aria-label="${t('Playback range')}" novalidate>
      <h4>${t('Clip range')}</h4>
      <div class="clip-range-fields">
        <label for="clip-start">${t('Start (seconds)')}<input id="clip-start" type="number" inputmode="decimal"
          min="0" step=".001" placeholder="0" value="${range.clipStart ?? ''}" aria-describedby="clip-range-hint clip-range-status"></label>
        <label for="clip-end">${t('End (seconds)')}<input id="clip-end" type="number" inputmode="decimal"
          min="0" step=".001" placeholder="${t('File end')}" value="${range.clipEnd ?? ''}" aria-describedby="clip-range-hint clip-range-status"></label>
      </div>
      <p class="clip-hint" id="clip-range-hint">${t('Blank fields use the file boundaries. The source stays intact.')}</p>
      <p id="clip-range-status" class="clip-hint" role="status"></p>
      <div class="clip-range-actions">
        <button id="clip-apply-range" type="submit">${t('Apply range')}</button>
        <button id="clip-full-range" type="button">${t('Use full clip')}</button>
      </div>
    </form>`;
  container.firstElementChild.after(section);
  section.onchange = event => {
    if (!event.target.matches('.clip-options input')) return;
    const { name, checked } = event.target;
    mutate(() => {
      if (checked) item[name] = true;
      else delete item[name];
    });
    container.querySelector(`.clip-options input[name="${name}"]`)?.focus({ preventScroll: true });
  };
  bindRangeInputs(item, section, container, mutate);
}

// Inline the media card's appearance so the exact same markup can be rendered
// in the editor, standalone player, audience display and static slide exports.
export function mediaMarkup(item, editing) {
  const video = item.type === 'video';
  const label = escape(item.text || (video ? t('Video') : t('Audio')));
  const poster = video && item.poster ? escape(item.poster) : '';
  const fallback = poster ? `<img alt="" src="${poster}" style="object-fit:contain;position:absolute;inset:0;width:100%;height:100%">` : '';
  const play = '<svg aria-hidden="true" width="36" height="36" viewBox="0 0 36 36"><circle cx="18" cy="18" r="17" fill="#17142dcc" stroke="#ffffff99"/><path d="M14 10 26 18 14 26Z" fill="#fff"/></svg>';
  const waveform = '<svg aria-hidden="true" width="44" height="34" viewBox="0 0 44 34" stroke="#90eed3" stroke-width="3" stroke-linecap="round"><path d="M3 15v4m5-9v14m5-19v24m5-17v10m5-21v32m5-27v22m5-15v8m5-11v14m4-8v2"/></svg>';
  const title = `<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0">${label}</span>`;
  const content = video ? fallback + play + (poster ? '' : title) : waveform + title;
  const card = `<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;gap:12px;padding:8px 14px;overflow:hidden;background:${video ? '#17142d' : 'linear-gradient(120deg,#2c245a,#494187)'};color:white;font-size:15px;font-weight:650;line-height:1.2;pointer-events:none">${content}</div>`;
  if (editing || !item.src) return card;
  // Never emit autoplay. A deck can contain many inactive, off-screen clips.
  const { clipStart, clipEnd } = normalizeClipRange(item);
  const trimmed = clipStart !== undefined || clipEnd !== undefined;
  const loopFlag = trimmed ? ' data-clip-loop' : ' loop';
  const flags = (item.playOnEntry === true ? ' data-play-on-entry' : '') +
    (item.loop === true ? loopFlag : '') + (item.muted === true ? ' muted' : '') +
    (clipStart !== undefined ? ' data-clip-start="' + clipStart + '"' : '') +
    (clipEnd !== undefined ? ' data-clip-end="' + clipEnd + '"' : '');
  const attrs = `controls${flags} preload="metadata" aria-label="${label}" src="${escape(item.src)}"`;
  if (video) {
    return card + `<video ${attrs} playsinline ${poster ? 'poster="' + poster + '"' : ''} style="position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:#17142d"></video>`;
  }
  return card + `<div style="position:absolute;inset:0;display:flex;flex-direction:column;justify-content:center;gap:3px;padding:3px 8px;background:#30275e;color:white;font:600 12px/1.3 system-ui">${title}<audio ${attrs} style="width:100%;min-width:0;min-height:0;height:48px"></audio></div>`;
}

// Embedded with syncMedia in exported readers. Source media and its native
// controls remain intact. Timed checks supplement the browser's timeupdate.
export function bindClipRange(player) {
  if (player.orbitRange) return player.orbitRange;
  if (!player.hasAttribute('data-clip-start') && !player.hasAttribute('data-clip-end')) return null;
  const savedStart = Number(player.dataset.clipStart) || 0;
  const savedEnd = Number(player.dataset.clipEnd) || Infinity;
  const loop = player.hasAttribute('data-clip-loop');
  let boundary;
  function bounds() {
    const duration = Number.isFinite(player.duration) && player.duration > 0 ? player.duration : Infinity;
    const start = savedStart < duration ? savedStart : 0;
    const end = Math.min(savedEnd, duration);
    return { start, end: end > start ? end : duration };
  }
  function cancel() { clearTimeout(boundary); }
  function reachEnd(start, end) {
    cancel();
    if (loop) {
      const ended = player.ended;
      player.currentTime = start;
      if (ended && player.isConnected) player.play().catch(() => {});
    } else {
      player.pause();
      if (player.currentTime !== end) player.currentTime = end;
    }
  }
  function check() {
    cancel();
    if (player.paused || player.seeking || !player.isConnected || player.readyState < 2) return;
    const { start, end } = bounds();
    const remaining = end - player.currentTime;
    if (remaining <= 0) reachEnd(start, end);
    else if (Number.isFinite(remaining) && player.playbackRate > 0) {
      boundary = setTimeout(check, Math.min(750, Math.max(12, remaining * 1000 / player.playbackRate)));
    }
  }
  function clampSeek() {
    const { start, end } = bounds();
    if (player.currentTime + 1e-6 < start) player.currentTime = start;
    else if (player.currentTime - 1e-6 > end) {
      player.pause();
      player.currentTime = end;
    }
  }
  function initialize() {
    const { start, end } = bounds();
    if (player.currentTime < start || player.currentTime > end) player.currentTime = start;
    check();
  }
  player.addEventListener('loadedmetadata', initialize);
  player.addEventListener('durationchange', initialize);
  player.addEventListener('play', () => {
    const { start, end } = bounds();
    if (player.currentTime < start || player.currentTime >= end) player.currentTime = start;
    check();
  });
  player.addEventListener('seeking', () => { cancel(); clampSeek(); });
  for (const event of ['playing', 'seeked', 'timeupdate', 'ratechange']) player.addEventListener(event, check);
  player.addEventListener('pause', cancel);
  player.addEventListener('ended', () => {
    if (!loop || !player.ended) return;
    const { start, end } = bounds();
    reachEnd(start, end);
  });
  if (player.readyState >= 1) initialize();
  return player.orbitRange = { start: () => bounds().start };
}

// Embedded verbatim in exported readers. Start once per visit or reveal,
// preserving manual pause, seek and mute across resizes and unrelated cues.
export function syncMedia(stage, stop, live = false, returning = false) {
  const target = stop?.target;
  for (const player of stage.querySelectorAll('audio,video')) {
    const range = bindClipRange(player);
    // The presenter supplies sound for both displays. Show the underlying
    // waveform on the audience screen instead of an idle second audio player.
    if (live && player.hasAttribute('data-play-on-entry')) {
      player.muted = true;
      if (player.tagName === 'AUDIO') {
        player.parentElement.style.display = 'none';
        continue;
      }
    }
    const item = player.closest('.frame-item');
    const frame = item.closest('.frame');
    const hidden = item.classList.contains('effect-hidden') || !frame.classList.contains('is-current');
    const inFocus = target && target.frameId === frame.dataset.frameId &&
      (target.type === 'frame' || (target.type === 'object' && target.itemId === item.dataset.itemId));
    const entry = player.orbitEntry;
    const key = stop?.id ?? target?.frameId;
    if (!inFocus || hidden || !player.hasAttribute('data-play-on-entry') ||
        item.style.getPropertyValue('--item-opacity') === '0') {
      if (entry || !stop || item.inert) player.pause();
      entry?.hint?.remove();
      player.orbitEntry = null;
      continue;
    }
    const effect = item.orbitEffect;
    // Resuming a detour must not restart sound or a delayed entrance.
    // Record a handled visit so that the next resize cannot start it either.
    if (returning) {
      entry?.hint?.remove();
      player.pause();
      player.orbitEntry = { key, started: true };
      continue;
    }
    if (entry && entry.key === key && (entry.started || entry.effect === effect)) continue;
    entry?.hint?.remove();
    const visit = player.orbitEntry = { key, effect };
    const current = () => player.orbitEntry === visit && player.isConnected && !item.inert;
    function start() {
      if (!current()) return;
      visit.started = true;
      player.muted = live || player.defaultMuted;
      player.currentTime = range?.start() ?? 0;
      player.play().catch(error => {
        if (!current() || error.name !== 'NotAllowedError') return;
        const hint = visit.hint = document.createElement('span');
        hint.setAttribute('role', 'status');
        hint.style.cssText = 'position:absolute;top:3px;left:6px;max-width:95%;pointer-events:none;background:#17142d;color:white;border-radius:6px;padding:2px 6px;font:600 12px system-ui;overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
        hint.textContent = t('Press Play to start');
        player.after(hint);
        player.onplay = () => {
          hint.remove();
          player.onplay = null;
        };
      });
    }
    if (effect) effect.finished.then(start, () => {});
    else start();
  }
}

function mediaType(file) {
  return Object.values(fileTypes).includes(file.type) ? file.type : fileTypes[file.name.split('.').pop().toLowerCase()];
}

function readMedia(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener('load', () => resolve(reader.result));
    reader.addEventListener('error', () => reject(new Error(t('Could not read the file. Try another copy.'))));
    reader.readAsDataURL(blob);
  });
}

function videoPoster(video) {
  const canvas = document.createElement('canvas');
  const scale = Math.min(1, 960 / Math.max(video.videoWidth, video.videoHeight));
  canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
  canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
  canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.88);
}

function decodeClip(player, url, signal) {
  return new Promise((resolve, reject) => {
    const fail = () => reject(new Error(t('This browser cannot play the file. Try a different format.')));
    const timer = setTimeout(fail, 15000);
    function done(action) {
      clearTimeout(timer);
      player.onloadeddata = player.onerror = null;
      action();
    }
    player.onloadeddata = () => done(resolve);
    player.onerror = () => done(fail);
    signal.addEventListener('abort', () => done(fail), { once: true });
    player.src = url;
  });
}

let pdfEngine;
function pdfAsset(name) {
  const template = document.getElementById(name);
  if (!template) return new URL('../assets/' + name + '.js', import.meta.url).href;
  const bytes = Uint8Array.from(atob(template.content.textContent.trim()), c => c.charCodeAt(0));
  return URL.createObjectURL(new Blob([bytes], { type: 'text/javascript' }));
}

async function openPdf(file, signal) {
  if (!pdfEngine) {
    try {
      pdfEngine = await import(pdfAsset('media-pdf'));
      pdfEngine.GlobalWorkerOptions.workerSrc = pdfAsset('media-pdf-worker');
    } catch {
      pdfEngine = undefined;
      throw new Error(t('The PDF reader could not start. Use a current browser with the complete Orbit editor.'));
    }
  }
  const bytes = await file.arrayBuffer();
  signal.throwIfAborted();
  const task = pdfEngine.getDocument({
    data: bytes, isEvalSupported: false, useWorkerFetch: false, useWasm: false, useSystemFonts: true,
    enableXfa: false, maxImageSize: 25000000, verbosity: 0,
  });
  signal.addEventListener('abort', () => { task.destroy().catch(() => {}); }, { once: true });
  try {
    return await task.promise;
  } catch (error) {
    if (error.name === 'PasswordException') throw new Error(t('Choose an unlocked PDF. Password-protected files cannot be imported.'));
    throw new Error(t('This PDF could not be opened. Check the file and try again.'));
  }
}

// Keep the requested order, even for "4, 1-3", while ignoring duplicates.
export function selectedPages(input, count) {
  const pages = new Set();
  for (const token of input.split(',')) {
    const match = token.match(/^\s*(\d+)\s*(?:-\s*(\d+))?\s*$/);
    if (!match) throw new Error('Enter page numbers or ranges, for example 1, 3-5.');
    const first = Number(match[1]);
    const last = Number(match[2] ?? match[1]);
    if (first < 1 || last < first || last > count) throw new Error((t('Choose valid pages between 1 and') + ' ') + count + '.');
    for (let i = first; i <= last; i++) {
      pages.add(i);
      if (pages.size > pageLimit) throw new Error((t('Import up to') + ' ') + pageLimit + (' ' + t('pages at once.')));
    }
  }
  return [...pages];
}

async function renderPage(pdf, number, longEdge, signal) {
  const page = await pdf.getPage(number);
  signal.throwIfAborted();
  const natural = page.getViewport({ scale: 1 });
  const scale = longEdge / Math.max(natural.width, natural.height);
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(viewport.width));
  canvas.height = Math.max(1, Math.round(viewport.height));
  const task = page.render({ canvasContext: canvas.getContext('2d'), viewport, background: '#ffffff' });
  const cancel = () => task.cancel();
  signal.addEventListener('abort', cancel, { once: true });
  try {
    await task.promise;
    return canvas;
  } finally {
    signal.removeEventListener('abort', cancel);
    page.cleanup();
  }
}

export function ensureSize(deck, extraBytes) {
  // Leave room for the indenting and metadata added to an editable JSON backup.
  if (new Blob([JSON.stringify(deck)]).size + extraBytes > 23 * MiB) {
    throw new Error(t('The deck would be too large to reopen. Try fewer pages, a smaller file or a new deck.'));
  }
}

export function setupMedia({ addItem, addPages, notify, getDeck }) {
  const dialog = document.createElement('dialog');
  dialog.className = 'utility-dialog';
  dialog.id = 'media-dialog';
  dialog.setAttribute('aria-labelledby', 'media-heading');
  dialog.innerHTML = `
    <div class="dialog-heading">
      <h2 id="media-heading">${t('Insert media')}</h2>
      <button id="media-close" class="icon-button" aria-label="${t('Close media')}">
        <svg aria-hidden="true" class="icon"><use href="#i-close"/></svg>
      </button>
    </div>
    <div class="media-body">
      <input id="media-file" type="file" accept=".mp4,.webm,.m4v,.ogv,.mp3,.wav,.m4a,.weba,.ogg,.oga,.aac,.flac,.pdf" hidden>
      <button id="media-drop" type="button">
        <svg aria-hidden="true" width="100" height="64" viewBox="0 0 100 64">
          <g transform="rotate(-13 27 35)"><rect x="7" y="12" width="42" height="44" rx="8" fill="#b9f1e2"/><path d="M16 32v5m5-11v17m5-22v27m5-20v12m5-16v20m5-13v5" stroke="#216856" stroke-width="3" stroke-linecap="round"/></g>
          <g transform="rotate(12 79 31)"><rect x="57" y="12" width="36" height="44" rx="7" fill="#ffdaaf"/><path d="M66 21h17m-17 6h13m-13 6h17m-17 6h15m-15 6h10" stroke="#8e4a28" stroke-width="2.5" stroke-linecap="round"/></g>
          <rect x="26" y="8" width="49" height="47" rx="10" fill="#6452ef"/><path d="M45 21 61 31.5 45 42Z" fill="white"/>
        </svg>
        <strong>${t('Choose a file or drop it here')}</strong>
        <span>${t('Audio or video up to 10 MB')}<br>${t('PDF up to 25 MB')}</span>
      </button>
      <p id="media-about">${t('Play clips in your presentation and offline HTML. PDF pages become individual image frames.')}</p>
      <div id="media-details" hidden>
        <div class="media-file-line"><strong id="media-name"></strong><button id="media-change">${t('Change file')}</button></div>
        <div id="media-preview"></div>
        <div id="media-video" hidden>
          <img id="media-cover" alt="${t('Poster for editor and static exports')}">
          <button id="media-poster">${t('Use current frame as poster')}</button>
        </div>
        <div id="media-playback" hidden>${playbackOptions()}</div>
        <div id="media-pdf-options" hidden>
          <div class="media-page-bar">
            <button type="button" id="media-prev" aria-label="${t('Preview previous PDF page')}">←</button>
            <span id="media-count" aria-live="polite"></span>
            <button type="button" id="media-next" aria-label="${t('Preview next PDF page')}">→</button>
            <label><input id="media-include" type="checkbox"> ${t('Include')}</label>
          </div>
          <div class="media-page-label"><label for="media-pages">${t('Pages to insert')}</label>
            <button type="button" id="media-clear">${t('Clear selection')}</button>
          </div>
          <input id="media-pages" type="text" autocomplete="off" spellcheck="false" aria-describedby="media-range-tip">
          <small id="media-range-tip">${t('Use commas and ranges, for example 1, 3-5. Up to 24 pages per import.')}</small>
        </div>
      </div>
      <div id="media-status" role="status" aria-live="polite"></div>
      <div class="media-footer"><button id="media-cancel">${t('Cancel')}</button><button id="media-insert" disabled>${t('Insert')}</button></div>
    </div>`;
  document.body.append(dialog);
  const find = id => dialog.querySelector('#media-' + id);
  const picker = find('file');
  const preview = find('preview');
  const insert = find('insert');
  const range = find('pages');
  const drop = find('drop');
  const include = find('include');
  const previous = find('prev');
  const next = find('next');
  const clear = find('clear');
  let session;

  function status(text, error = false) {
    find('status').textContent = text;
    find('status').classList.toggle('media-error', error);
  }
  function reset() {
    if (session) {
      session.controller.abort();
      session.player?.pause();
      if (session.url) URL.revokeObjectURL(session.url);
      session = undefined;
    }
    preview.replaceChildren();
    find('poster').onclick = null;
    picker.value = '';
    insert.disabled = true;
    insert.textContent = t('Insert');
    range.disabled = find('change').disabled = find('poster').disabled = false;
    find('details').hidden = find('video').hidden = find('pdf-options').hidden = true;
    find('playback').hidden = true;
    find('playback').querySelectorAll('input').forEach(input => { input.checked = false; });
    find('cover').removeAttribute('src');
    drop.hidden = find('about').hidden = false;
    status('');
  }
  function stop() {
    reset();
    dialog.close();
  }
  dialog.oncancel = reset;
  dialog.onclose = () => { if (!dialog.open) reset(); };
  find('close').onclick = find('cancel').onclick = stop;
  dialog.addEventListener('keydown', event => event.stopPropagation());
  drop.onclick = find('change').onclick = () => picker.click();
  picker.onchange = () => selectFile(picker.files[0]);
  dialog.ondragover = event => {
    event.preventDefault();
    drop.classList.add('is-over');
  };
  dialog.ondragleave = () => drop.classList.remove('is-over');
  dialog.ondrop = event => {
    event.preventDefault();
    drop.classList.remove('is-over');
    if (!session?.busy) selectFile(event.dataTransfer.files[0]);
  };

  function updatePages() {
    if (!session?.pdf) return;
    const { number, pdf, busy, loading } = session;
    previous.disabled = busy || loading || number <= 1;
    next.disabled = busy || loading || number >= pdf.numPages;
    include.disabled = clear.disabled = busy || loading;
    find('count').textContent = (t('Page') + ' ') + number + ' of ' + pdf.numPages;
    if (busy || loading) {
      insert.disabled = true;
      return;
    }
    try {
      session.pages = range.value.trim() ? selectedPages(range.value, pdf.numPages) : [];
      const count = session.pages.length;
      include.checked = session.pages.includes(number);
      include.disabled = count >= pageLimit && !include.checked;
      clear.textContent = count ? t('Clear selection') : (t('Select first') + ' ') + Math.min(pdf.numPages, pageLimit);
      insert.disabled = !count;
      insert.textContent = count ? (t('Insert') + ' ') + t(count === 1 ? '{0} page' : '{0} pages', count) : t('Insert');
      status(count ? t('Each page adds a frame and a story stop.') : t('Include a page or enter page numbers.'));
    } catch (error) {
      insert.disabled = include.disabled = true;
      clear.textContent = t('Clear selection');
      status(error.message, true);
    }
  }

  async function showPage(number) {
    const current = session;
    const signal = current.controller.signal;
    current.loading = true;
    updatePages();
    status((t('Opening page') + ' ') + number + '…');
    try {
      const canvas = await renderPage(current.pdf, number, 760, signal);
      signal.throwIfAborted();
      canvas.setAttribute('aria-label', (t('Preview of page') + ' ') + number);
      preview.replaceChildren(canvas);
      current.number = number;
      current.loading = false;
      updatePages();
    } catch (error) {
      if (signal.aborted) return;
      if (!current.number) throw error;
      current.loading = false;
      updatePages();
      status(t('This page could not be previewed. Try another PDF.'), true);
    }
  }
  range.oninput = updatePages;
  previous.onclick = () => showPage(session.number - 1);
  next.onclick = () => showPage(session.number + 1);
  include.onchange = () => {
    const { number, pages } = session;
    range.value = (include.checked ? [...pages, number] : pages.filter(page => page !== number)).join(', ');
    updatePages();
  };
  clear.onclick = () => {
    range.value = range.value.trim() ? '' : '1-' + Math.min(session.pdf.numPages, pageLimit);
    updatePages();
  };

  async function selectFile(file) {
    if (!file) return;
    reset();
    const mime = mediaType(file);
    if (!mime) return status(t('Choose an audio file, a video or a PDF.'), true);
    const isPdf = mime === 'application/pdf';
    const limit = isPdf ? 25 : 10;
    if (!file.size || file.size > limit * MiB) return status((t('Choose a nonempty file under') + ' ') + limit + (' ' + t('MB.')), true);
    const current = session = { controller: new AbortController(), deck: getDeck(), file };
    const signal = current.controller.signal;
    drop.hidden = find('about').hidden = true;
    find('details').hidden = false;
    find('name').textContent = file.name;
    status(t('Opening file…'));
    try {
      if (isPdf) {
        current.pdf = await openPdf(file, signal);
        signal.throwIfAborted();
        const count = current.pdf.numPages;
        range.value = count === 1 ? '1' : '1-' + Math.min(count, pageLimit);
        await showPage(1);
        signal.throwIfAborted();
        find('pdf-options').hidden = false;
        return;
      }
      ensureSize(current.deck, Math.ceil(file.size * 4 / 3));
      const kind = mime.split('/')[0];
      current.kind = kind;
      current.blob = file.slice(0, file.size, mime);
      current.url = URL.createObjectURL(current.blob);
      const player = current.player = document.createElement(kind);
      player.controls = true;
      player.playsInline = true;
      player.preload = 'auto';
      preview.append(player);
      await decodeClip(player, current.url, signal);
      signal.throwIfAborted();
      if (kind === 'video') {
        if (!player.videoWidth) throw new Error(t('This file has no video track. Choose an audio file instead.'));
        current.poster = videoPoster(player);
        find('cover').src = current.poster;
        find('video').hidden = false;
        find('poster').onclick = () => {
          player.pause();
          current.poster = videoPoster(player);
          find('cover').src = current.poster;
          status(t('Poster updated for the editor and static exports.'));
        };
      }
      insert.textContent = (t('Insert') + ' ') + kind;
      find('playback').hidden = false;
      insert.disabled = false;
      status(t('Insert to save the clip in your deck. It plays in Present and offline HTML.'));
      insert.focus();
    } catch (error) {
      if (signal.aborted) return;
      reset();
      status(error.message, true);
    }
  }

  insert.onclick = async () => {
    const current = session;
    if (!current || current.busy) return;
    const signal = current.controller.signal;
    current.busy = true;
    insert.disabled = range.disabled = find('change').disabled = find('poster').disabled = true;
    try {
      const sameDeck = () => {
        signal.throwIfAborted();
        if (getDeck() !== current.deck) throw new Error(t('Your deck changed. Please select the file again.'));
      };
      if (current.pdf) {
        updatePages();
        const pages = [];
        const numbers = selectedPages(range.value, current.pdf.numPages);
        const title = current.file.name.replace(/\.pdf$/i, '').slice(0, 135);
        let bytes = 0;
        for (const number of numbers) {
          status((t('Preparing page') + ' ') + (pages.length + 1) + ' of ' + numbers.length + '…');
          const canvas = await renderPage(current.pdf, number, 1600, signal);
          sameDeck();
          const src = canvas.toDataURL('image/jpeg', .9);
          bytes += src.length;
          ensureSize(current.deck, bytes);
          const scale = 700 / Math.max(canvas.width, canvas.height);
          pages.push({
            title: title + ' · ' + number, src,
            w: Math.max(48, Math.round(canvas.width * scale)), h: Math.max(48, Math.round(canvas.height * scale)),
          });
          canvas.width = canvas.height = 0;
        }
        sameDeck();
        addPages(pages);
        stop();
        notify((t('Added') + ' ') + pages.length + (pages.length === 1 ? (' ' + t('PDF page')) : (' ' + t('PDF pages'))));
      } else {
        const { player, kind, poster } = current;
        player.pause();
        const src = await readMedia(current.blob);
        sameDeck();
        ensureSize(current.deck, src.length + (poster?.length || 0));
        const props = { text: current.file.name.slice(0, 160), src };
        for (const input of find('playback').querySelectorAll('input:checked')) props[input.name] = true;
        if (kind === 'video') {
          const scale = Math.min(320 / player.videoWidth, 240 / player.videoHeight);
          Object.assign(props, { poster, w: Math.round(player.videoWidth * scale), h: Math.round(player.videoHeight * scale) });
        }
        addItem(kind, props);
        stop();
        notify((t('Added') + ' ') + kind + t('. Choose Present to play it.'));
      }
    } catch (error) {
      if (signal.aborted) return;
      current.busy = false;
      insert.disabled = range.disabled = find('change').disabled = find('poster').disabled = false;
      updatePages();
      status(error.message, true);
    }
  };
  return () => {
    reset();
    dialog.showModal();
    drop.focus();
  };
}
