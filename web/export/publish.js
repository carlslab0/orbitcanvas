import { t } from '../i18n/index.js';
import { filmTimeline } from './film.js';
import { audienceSlide, audienceOptions } from './sanitized.js';
import { staticSlides } from '../present/playback.js';

const formats = {
  sanitized: { label: 'Sanitized audience', ext: 'HTML', help: 'Step through pictures of selected views and reveals offline. Review every view, including wide shots. No links, camera motion or original files.' },
  html: { label: 'Offline presentation', ext: 'HTML', help: 'Play the complete story with zoom, animation and embedded media. Open the file in a browser.' },
  reading: { label: 'Reading view', ext: 'HTML', help: 'Read offline with a keyboard outline, text, image descriptions and chart tables. No motion or media files.' },
  webm: { label: 'Video', ext: 'WebM', help: 'HD video with camera moves and reveals. Clips appear as stills. Add an optional soundtrack from your device.' },
  pdf: { label: 'PDF document', ext: 'PDF', help: 'Keep the layout with tagged text, bookmarks and links. Text inside pictures stays in the image.' },
  'pptx-editable': { label: 'Editable PowerPoint', ext: 'PPTX', help: 'Edit supported text, pictures and shapes in PowerPoint. Complex artwork stays in a picture. Text may wrap differently.' },
  pptx: { label: 'PowerPoint slides', ext: 'PPTX', help: 'Keep the original layout by using one full-slide picture per view.' },
  png: { label: 'PNG image', ext: 'PNG', help: 'Save the previewed view as a picture. Choose a reveal to capture a specific moment.' },
  deck: { label: 'Orbit project', ext: '.orbit', help: 'Back up the entire editable project. Open it in Orbit on another device.' },
};

// Preserve a custom presentation order without duplicates. Repeated visits
// to one frame are distinct stops and can both appear in a selection.
export function stopRange(text, length) {
  const values = new Set();
  for (const part of text.split(',')) {
    const match = part.trim().match(/^(\d+)(?:\s*[-–]\s*(\d+))?$/);
    if (!match) return [];
    const start = Number(match[1]), end = Number(match[2] ?? start);
    if (start < 1 || start > length || end < 1 || end > length) return [];
    for (let n = start; ; n += end < start ? -1 : 1) {
      values.add(n - 1);
      if (n === end) break;
    }
  }
  return [...values];
}

export function printPlan(steps, indices, build = false) {
  return indices.flatMap(index => build && steps[index].effects.length
    ? Array.from({ length: steps[index].effects.length + 1 }, (_, cursor) => ({ index, cursor }))
    : [{ index }]);
}

export function openExport({ snapshot, labels, index, exportPresentation, exportDeck, icon, initialFormat = 'pdf', mediaWarning, hosted, routeName }) {
  if (document.getElementById('export-dialog')) return;
  const dialog = document.createElement('dialog');
  dialog.className = 'utility-dialog';
  dialog.id = 'export-dialog';
  dialog.setAttribute('aria-labelledby', 'export-heading');
  dialog.innerHTML = `
    <div class="dialog-heading">
      <h2 id="export-heading">${icon('download')} ${t('Export presentation')}</h2>
      <button id="export-close" aria-label="${t('Close export options')}" class="icon-button">${icon('close')}</button>
    </div>
    <div class="out-body">
      <div class="out-film">
        <div id="export-preview" inert aria-hidden="true"></div>
        <div class="out-nav">
          <button id="export-prev" aria-label="${t('Previous preview')}">${icon('arrow-left')}</button>
          <div><strong id="export-position"></strong><small id="export-caption"></small></div>
          <button id="export-next" aria-label="${t('Next preview')}">${icon('arrow-right')}</button>
        </div>
      </div>
      <div class="out-options">
        <label>${t('File type')}<select id="export-format"></select></label>
        <p id="export-hint"></p>
        <div id="export-scope">
          <label>${t('Include')}<select id="export-inclusion"><option value="all">${t('All stops')}</option>
            <option value="one">${t('Current stop')}</option><option value="custom">${t('Choose stops…')}</option></select></label>
          <label id="export-range-group" hidden>${t('Stop numbers')}<input id="export-range" placeholder="1, 3-5, 2" autocomplete="off"></label>
          <label class="out-check"><input id="export-build" type="checkbox"> ${t('Add a slide for each reveal')}</label>
        </div>
        <label class="out-check" hidden><input id="export-fixed" type="checkbox"> ${t('Save this preview as a fixed picture')}</label>
        <div id="export-video" hidden>
          <label>${t('Hold each view')}<select id="export-seconds">
            <option value="1">${t('1 second')}</option><option value="2">${t('2 seconds')}</option>
            <option value="3" selected>${t('3 seconds')}</option><option value="5">${t('5 seconds')}</option>
            <option value="8">${t('8 seconds')}</option><option value="10">${t('10 seconds')}</option>
          </select></label>
          <label>${t('Soundtrack (optional)')}<input id="export-audio" type="file" accept="audio/*"></label>
          <button type="button" id="export-silence" hidden>${t('Remove soundtrack')}</button>
          <small id="export-audio-info" hidden>${t('Plays from the start. Extra audio is trimmed to fit.')}</small>
        </div>
        <div id="export-image">
          <label>${t('Resolution')}<select id="export-scale"><option value="1">${t('HD · 1280 × 720')}</option>
            <option value="1.5" selected>${t('Full HD · 1920 × 1080')}</option><option value="3">4K · 3840 × 2160</option></select></label>
          <label>${t('Moment')}<select id="export-moment"></select></label>
        </div>
        <label class="out-check" id="export-path-row"><input id="export-path" type="checkbox" checked> ${t('Show story path')}</label>
        <div id="export-audience" hidden>
          <fieldset id="export-clip-options" hidden><legend>${t('Include re-encoded clips')}</legend>
            <p>${t('Separate controls below the artwork. Video is silent. Review each range before including it.')}</p>
            <div id="export-clips"></div>
          </fieldset>
          <div id="export-repair" hidden>
            <p id="export-failure" role="alert"></p>
            <button type="button" id="export-omit">${t('Omit this asset')}</button>
            <label>${t('Replace with a local file')}<input type="file" id="export-replace"></label>
          </div>
          <span id="export-changes"></span>
        </div>
        <div id="export-notes"></div>
      </div>
    </div>
    <p id="export-originals" role="status" hidden></p>
    <div class="out-footer">
      <div id="export-message" role="status" aria-live="polite"></div>
      <button id="export-dismiss" hidden>${t('Cancel')}</button>
      <button id="export-cancel" hidden>${t('Cancel video')}</button>
      <button id="export-save">${icon('download')} <span>${t('Download')}</span></button>
    </div>`;
  const el = key => dialog.querySelector('#export-' + key);
  const steps = snapshot.steps;
  const sanitized = () => el('format').value === 'sanitized';
  const audience = audienceOptions(el, snapshot, refresh);
  const all = steps.map((step, i) => i);
  const format = el('format'), inclusion = el('inclusion'), range = el('range');
  const build = el('build'), moment = el('moment'), path = el('path');
  const preview = el('preview'), save = el('save'), message = el('message');
  let pages = [], position = 0, busy = false;
  const fixed = el('fixed'), pictures = new Set();
  const keyOf = page => page.index + '/' + (page.cursor ?? 'all');
  fixed.onchange = () => {
    const key = keyOf(pages[position]);
    if (fixed.checked) pictures.add(key);
    else pictures.delete(key);
  };
  const current = index;
  const seconds = () => Number(el('seconds').value);
  let recording, capability = null;
  const stop = el('cancel');
  const sound = el('audio');
  const videoFile = () => format.value === 'webm';
  let checkId = 0;
  async function checkCodec() {
    const ticket = ++checkId;
    capability = null;
    const withAudio = Boolean(sound.files[0]);
    try {
      const {supportsWebM} = await import('./webm.js');
      const ok = await supportsWebM(withAudio);
      if (ticket !== checkId) return;
      capability = ok;
    } catch {
      if (ticket !== checkId) return;
      capability = false;
    }
    if (videoFile() && dialog.open) show();
  }
  for (const [key, info] of Object.entries(formats)) {
    const option = new Option(t(info.label) + '  ·  ' + info.ext, key);
    option.disabled = !steps.length && key !== 'deck';
    format.add(option);
  }
  format.value = steps.length ? initialFormat : 'deck';
  el('originals').textContent = mediaWarning || '';
  el('dismiss').onclick = () => dialog.close();
  inclusion.options[0].text = t('All stops (') + steps.length + ')';
  inclusion.options[1].text = t('Current stop (') + (current + 1) + ')';
  const fit = () => {
    if (preview.firstElementChild?.matches('.presentation')) preview.firstElementChild.style.transform = 'scale(' + preview.clientWidth / 1280 + ')';
  };
  const observer = new ResizeObserver(fit);
  observer.observe(preview);

  function imageOptions() {
    const count = steps[index]?.effects.length || 0;
    moment.replaceChildren(new Option(t('All objects'), ''));
    if (count) {
      moment.add(new Option(t('Before the first reveal'), '0'));
      for (let n = 1; n <= count; n++) moment.add(new Option((t('After reveal') + ' ') + n, String(n)));
    }
    moment.parentElement.hidden = !count;
  }

  function show() {
    const chosen = pages[position];
    fixed.parentElement.hidden = format.value !== 'pptx-editable' || !chosen;
    fixed.checked = !!chosen && pictures.has(keyOf(chosen));
    const isPng = format.value === 'png';
    if (chosen) index = chosen.index;
    const cursor = chosen?.cursor;
    const page = isPng && moment.value !== '' ? { index, cursor: Number(moment.value) } : chosen;
    const total = pages.length;
    el('prev').disabled = position <= 0;
    el('next').disabled = position + 1 >= total;
    el('caption').textContent = chosen ? labels[index] : '';
    el('position').textContent = chosen ? (t('Stop') + ' ') + t('{0} of {1}', index + 1, steps.length) +
      (cursor == null ? '' : cursor ? (' ' + t('· Reveal') + ' ') + cursor : (' ' + t('· Start'))) : t('No preview');
    preview.replaceChildren();
    if (chosen) {
      const [slide] = sanitized() ? [audienceSlide(snapshot, page, audience.edits)] :
        staticSlides(snapshot, [page], !el('path-row').hidden && !path.checked);
      const stage = document.createElement('div');
      stage.className = slide.className;
      stage.innerHTML = '<div class="viewport">' + slide.html + '</div>';
      preview.append(stage);
      fit();
    }
    message.classList.toggle('out-error', !total && format.value !== 'deck');
    message.textContent = format.value === 'deck' ? t('Editable .orbit') :
      !total ? 'Enter valid stop numbers from 1 to ' + steps.length + '.' :
      format.value === 'html' ? (t('Interactive ·') + ' ') + t(total === 1 ? '{0} stop' : '{0} stops', total) :
      sanitized() ? total + (total === 1 ? ' view' : ' views') + (' ' + t('· Offline')) :
      format.value === 'reading' ? total + (total === 1 ? ' section' : ' sections') :
      isPng ? (t('One image · stop') + ' ') + (index + 1) :
      total + (format.value === 'pdf' ? (total === 1 ? ' page' : ' pages') : (total === 1 ? ' slide' : ' slides'));
    save.disabled = !total && format.value !== 'deck' || sanitized() && audience.blocked;
    if (videoFile() && total) {
      const {total: ms, frames} = filmTimeline(steps, pages, seconds());
      const caution = frames > 850;
      el('notes').textContent = caution
        ? t('Long videos can use several GB of memory. For smaller devices, export a few stops at a time.')
        : t('Presenter notes stay private.');
      el('notes').classList.toggle('out-warning', caution);
      const duration = Math.ceil(ms / 1000);
      message.textContent = (t('HD ·') + ' ') + Math.floor(duration/60) + ':' + String(duration%60).padStart(2,'0');
      if (!capability) {
        save.disabled = true;
        message.classList.toggle('out-error', capability === false);
        message.textContent = capability == null ? t('Checking video support…') :
          sound.files.length ? t('Audio encoding unavailable. Remove the soundtrack or try Chromium.') :
          t('Video export needs WebCodecs. Try the offline editor in Chromium.');
      }
    }
  }

  function refresh() {
    const key = format.value;
    const image = key === 'png', full = key === 'deck' || key === 'html';
    const scope = !routeName ? '' : key === 'deck' ? (t('All routes ·') + ' ') : (t('Route ·') + ' ') + routeName + ' · ';
    el('hint').textContent = scope + t(formats[key].help);
    el('image').hidden = !image;
    el('video').hidden = !videoFile();
    if (videoFile()) checkCodec();
    el('scope').hidden = full || image;
    el('range-group').hidden = inclusion.value !== 'custom';
    el('path-row').hidden = full || key === 'reading' || sanitized();
    el('notes').textContent = key === 'deck' ? t('Includes private presenter notes.')
      : sanitized() ? t('Only rendered pixels and checked clips. No speaker notes, comments, source images or old video posters.')
      : key === 'html' ? (hosted ? t('Hosted copy') : t('Local deck')) +
        (' ' + t('· Recipients get the whole canvas and original media. Speaker notes and comments stay private.'))
      : t('Presenter notes stay private.');
    el('dismiss').hidden = key !== 'html' && !sanitized();
    el('originals').hidden = key !== 'html' || !mediaWarning;
    save.setAttribute('aria-describedby', el('originals').hidden ? 'export-notes' : 'export-notes export-originals');
    el('notes').classList.toggle('out-warning', key === 'deck');
    const indices = full || image || inclusion.value === 'all' ? all :
      inclusion.value === 'one' ? [current] : stopRange(range.value, steps.length);
    build.parentElement.hidden = sanitized() || videoFile() || !indices.some(i => steps[i].effects.length);
    pages = printPlan(steps, indices, sanitized() || videoFile() || (!full && !image && build.checked));
    audience.update(sanitized() ? pages : null);
    position = Math.max(0, pages.findIndex(page => page.index === index));
    range.setAttribute('aria-invalid', String(!indices.length && !full && !image));
    save.querySelector('span').textContent = (t('Download') + ' ') + formats[key].ext;
    if (image) {
      index = pages[position]?.index ?? current;
      imageOptions();
    }
    show();
  }

  function step(delta) {
    position = Math.max(0, Math.min(pages.length - 1, position + delta));
    index = pages[position]?.index ?? 0;
    if (format.value === 'png') imageOptions();
    show();
  }
  el('prev').onclick = () => step(-1);
  el('next').onclick = () => step(1);
  el('close').onclick = () => dialog.close();
  format.onchange = inclusion.onchange = build.onchange = refresh;
  range.oninput = () => { index = -1; refresh(); };
  moment.onchange = path.onchange = show;
  el('seconds').onchange = show;
  sound.onchange = () => {
    el('silence').hidden = el('audio-info').hidden = !sound.files.length;
    refresh();
  };
  el('silence').onclick = () => { sound.value = ''; sound.onchange(); };
  stop.onclick = () => {
    recording?.abort();
    stop.disabled = true;
    message.textContent = sanitized() ? t('Cancelling export…') : t('Cancelling video…');
  };
  dialog.oncancel = event => {
    if (busy) {
      event.preventDefault();
      if (recording) stop.click();
    }
  };
  dialog.onclose = () => { observer.disconnect(); dialog.remove(); };
  save.onclick = async () => {
    if (busy) return;
    if (format.value === 'deck') {
      exportDeck();
      dialog.close();
      return;
    }
    busy = true;
    dialog.setAttribute('aria-busy', 'true');
    const enabled = Array.from(dialog.querySelectorAll('button:enabled,input:enabled,select:enabled'));
    enabled.forEach(node => { node.disabled = true; });
    message.classList.remove('out-error');
    message.textContent = t('Preparing file…');
    let videoOptions, blocked;
    stop.textContent = sanitized() ? t('Cancel export') : t('Cancel video');
    if (sanitized()) {
      recording = new AbortController();
      stop.hidden = stop.disabled = false;
      save.hidden = true;
      stop.focus();
      videoOptions = {
        edits: audience.edits, approved: audience.approved, signal: recording.signal,
        progress(done, total) { message.textContent = (t('Preparing view') + ' ') + t('{0} of {1}', done, total) + '…'; },
      };
    }
    if (videoFile()) {
      recording = new AbortController();
      stop.hidden = stop.disabled = false;
      save.hidden = true;
      stop.focus();
      const monitor = document.createElement('canvas');
      monitor.width = 640;
      monitor.height = 360;
      videoOptions = {
        seconds: seconds(), audio: sound.files[0], signal: recording.signal,
        progress(done, total, frame) {
          if (recording.signal.aborted) return;
          if (!monitor.isConnected) preview.replaceChildren(monitor);
          monitor.getContext('2d').drawImage(frame, 0, 0, monitor.width, monitor.height);
          const percent = Math.floor(done * 100 / total);
          message.textContent = done === total ? t('Finishing video…') : (t('Rendering video ·') + ' ') + percent + '%';
        },
      };
    }
    try {
      const image = format.value === 'png';
      const plan = image ? [{ index, cursor: moment.value === '' ? undefined : Number(moment.value) }] : pages;
      const success = await exportPresentation(format.value, {
        fixedSlides: plan.map(page => pictures.has(keyOf(page))),
        ...videoOptions, snapshot: { ...snapshot }, plan, hidePath: !path.checked, scale: Number(el('scale').value),
      });
      if (success) dialog.close();
      else message.textContent = t('Export cancelled.');
    } catch (error) {
      if (recording?.signal.aborted) message.textContent = sanitized() ? t('Export cancelled.') : t('Video cancelled.');
      else {
        if (error.asset && sanitized()) blocked = error;
        message.classList.add('out-error');
        message.textContent = (t('Could not export.') + ' ') + error.message;
      }
    } finally {
      busy = false;
      dialog.removeAttribute('aria-busy');
      enabled.forEach(node => { node.disabled = false; });
      if (recording && dialog.open) {
        const text = message.textContent, failed = message.classList.contains('out-error');
        recording = undefined;
        stop.hidden = true;
        save.hidden = false;
        show();
        message.classList.toggle('out-error', failed);
        message.textContent = text;
        if (blocked) audience.block(blocked);
        else save.focus();
      }
    }
  };
  document.body.append(dialog);
  dialog.showModal();
  refresh();
  format.focus();
}
