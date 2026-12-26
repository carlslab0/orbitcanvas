import { t } from '../i18n/index.js';
import { backdropInk, backdropStyle } from '../core/model.js';

const palettes = [
  ['Iris', '#34208a', '#9165ee', 125],
  ['Lagoon', '#123751', '#008c83', 145],
  ['Orchard', '#b9edbc', '#fcf2ac', 65],
  ['Sorbet', '#ffafa4', '#ffe49b', 35],
  ['Rose quartz', '#e4d4ff', '#ffbad6', 140],
  ['Ice', '#f4f8ff', '#a6daff', 165],
];

// Sniff the actual bytes and assign a raster MIME before handing the blob to
// the image decoder. The original bytes and metadata never enter a deck.
async function photoSource(file) {
  if (file.size > 25 * 1024 * 1024) throw Error(t('Choose a photo under 25 MB.'));
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const starts = (...signature) => signature.every((n, i) => bytes[i] === n);
  const mime = starts(255, 216, 255) ? 'image/jpeg'
    : starts(137, 80, 78, 71, 13, 10, 26, 10) ? 'image/png'
    : starts(82, 73, 70, 70) && String.fromCharCode(...bytes.slice(8)) === 'WEBP' ? 'image/webp' : '';
  if (!mime) throw Error(t('Choose a JPEG, PNG or WebP photo.'));
  const url = URL.createObjectURL(file.slice(0, file.size, mime));
  const image = new Image();
  const canvas = document.createElement('canvas');
  try {
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = () => reject(Error(t('Could not read that photo. Try a different file.')));
      image.src = url;
    });
    const w = image.naturalWidth, h = image.naturalHeight;
    if (!w || !h || w * h > 50000000) throw Error(t('Choose a photo up to 50 megapixels.'));
    const ratio = Math.min(1, 2048 / Math.max(w, h));
    canvas.width = Math.max(1, Math.round(w * ratio));
    canvas.height = Math.max(1, Math.round(h * ratio));
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw Error(t('Could not resize the photo. Try a smaller file.'));
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    for (const quality of [.86, .7, .52]) {
      const data = canvas.toDataURL('image/jpeg', quality);
      if (data.startsWith('data:image/jpeg;base64,') && data.length < 4200000) return data;
    }
    throw Error(t('Could not fit that photo in the deck. Try a smaller image.'));
  } finally {
    URL.revokeObjectURL(url);
    image.removeAttribute('src');
    canvas.width = canvas.height = 0;
  }
}

function draft(value) {
  const [, color, color2, angle] = palettes[0];
  return { kind: 'gradient', color, color2, angle, ink: 'auto', x: 50, y: 50, shade: 25, ...value };
}

function valueOf({ kind, color, color2, angle, ink, src, x, y, shade, reset }) {
  if (reset) return;
  if (kind === 'photo') return src ? { kind, src, x, y, shade, ink } : undefined;
  if (kind === 'gradient') return { kind, color, color2, angle, ink };
  return { kind, color, ink };
}

function colorInput(key, label) {
  return `<div class="backdrop-swatch">
    <input type="color" id="backdrop-${key}" aria-label="${label}">
    <input type="text" id="backdrop-${key}-hex" aria-label="${label} hex code" maxlength="7"
      pattern="#?[0-9A-Fa-f]{6}" spellcheck="false" autocomplete="off">
  </div>`;
}

function slider(key, label, max = 100) {
  return `<label class="backdrop-range">
    <span>${label}</span><input id="backdrop-${key}" type="range" min="0" max="${max}">
    <output for="backdrop-${key}"></output></label>`;
}

export function openBackdrop({ deck, frames, scope, apply, icon }) {
  const frame = frames[0];
  const drafts = { frames: draft(frame?.backdrop), canvas: draft(deck.backdrop) };
  if (!frame) scope = 'canvas';
  let current = drafts[scope];
  let loading = false;
  const dialog = document.createElement('dialog');
  dialog.className = 'utility-dialog';
  dialog.id = 'backdrop-dialog';
  dialog.setAttribute('aria-labelledby', 'backdrop-title');
  dialog.innerHTML = `
    <header class="dialog-heading">
      <h2 id="backdrop-title">${t('Background')}</h2>
      <button class="icon-button" id="backdrop-close" aria-label="${t('Close')}">${icon('close')}</button>
    </header>
    <div class="backdrop-body">
      <section class="backdrop-sample" aria-label="${t('Live preview')}">
        <div class="backdrop-stage">
          <div id="backdrop-preview">
            <div class="backdrop-picture"></div>
            <div class="backdrop-copy" aria-hidden="true">
              <small></small><strong></strong><span></span>
            </div>
            <div class="backdrop-miniatures" aria-hidden="true"></div>
          </div>
        </div>
        <div class="backdrop-caption">
          <span id="backdrop-caption"></span>
          <label><input id="backdrop-show" type="checkbox" checked> ${t('Show frames')}</label>
        </div>
      </section>
      <section class="backdrop-options" aria-label="${t('Customize background')}">
        <label class="backdrop-select">${t('Apply to')}
          <select id="backdrop-scope" autofocus>
            <option value="canvas">${t('Canvas')}</option>
            <option value="frames" ${frame ? '' : 'disabled'}>${frames.length > 1 ? frames.length + (' ' + t('selected frames')) : t('Selected frame')}</option>
          </select>
        </label>
        <div class="backdrop-kinds" role="group" aria-label="${t('Background type')}">
          <button data-backdrop-kind="solid">${t('Solid')}</button>
          <button data-backdrop-kind="gradient">${t('Gradient')}</button>
          <button data-backdrop-kind="photo">${t('Photo')}</button>
        </div>
        <div id="backdrop-colors">
          <div class="backdrop-palettes" role="group" aria-label="${t('Color palettes')}">
            ${palettes.map(([name], i) => `<button data-backdrop-preset="${i}" aria-label="${name}" title="${name}">${icon('check')}</button>`).join('')}
          </div>
          <div class="backdrop-stops">${colorInput('color', t('First color'))}${colorInput('color2', t('Second color'))}</div>
          ${slider('angle', t('Angle'), 360)}
        </div>
        <div id="backdrop-photo">
          <input id="backdrop-file" type="file" accept="image/jpeg,image/png,image/webp" hidden>
          <button id="backdrop-upload">${icon('upload')}<span>${t('Choose a photo')}</span></button>
          <p>${t('Drop a JPEG, PNG or WebP here. Focus moves the photo where it extends past the edges.')}</p>
          ${slider('x', t('Focus X'))}${slider('y', t('Focus Y'))}${slider('shade', t('Darken'))}
        </div>
        <div id="backdrop-text">
          <label class="backdrop-select">${t('Heading color')}
            <select id="backdrop-ink">
              <option value="auto">${t('Auto')}</option><option value="light">${t('White')}</option><option value="dark">${t('Dark')}</option>
            </select>
          </label>
          <label><input id="backdrop-adapt" type="checkbox"> ${t('Also recolor plain text')}</label>
        </div>
        <p id="backdrop-status" role="status"></p>
      </section>
    </div>
    <footer>
      <button id="backdrop-reset">${icon('undo')} ${t('Reset')}</button>
      <button id="backdrop-cancel">${t('Cancel')}</button>
      <button id="backdrop-apply">${t('Apply')}</button>
    </footer>`;
  document.body.append(dialog);
  const field = key => dialog.querySelector('#backdrop-' + key);
  const preview = field('preview');
  const picture = preview.querySelector('.backdrop-picture');
  let pictured;
  const copy = preview.querySelector('.backdrop-copy');
  copy.querySelector('small').textContent = frame?.eyebrow ?? '';
  copy.querySelector('strong').textContent = frame?.title || t('Your heading');
  copy.querySelector('span').textContent = frame?.subtitle ?? '';
  const miniatures = preview.querySelector('.backdrop-miniatures');
  function showCards() {
    if (miniatures.children.length) return;
    for (const entry of deck.frames.filter(f => !f.free).slice(0, 3)) {
      const card = document.createElement('div');
      card.className = 'theme-' + entry.theme;
      if (entry.backdrop) card.style.cssText = backdropStyle(entry.backdrop);
      card.textContent = entry.title || t('Untitled frame');
      miniatures.append(card);
    }
  }
  const kinds = dialog.querySelectorAll('[data-backdrop-kind]');
  const choices = dialog.querySelectorAll('[data-backdrop-preset]');
  const status = field('status');
  const scopeSelect = field('scope');
  scopeSelect.value = scope;

  function paint() {
    const value = valueOf(current);
    const canvas = scope === 'canvas';
    const photo = value?.kind === 'photo';
    if (canvas) showCards();
    preview.className = canvas ? 'backdrop-canvas' : 'theme-' + frame.theme;
    preview.style.cssText = value && !photo ? backdropStyle(value) : '';
    if (!canvas) preview.style.setProperty('--sample-aspect', frame.w / frame.h);
    // Keep megabytes of image data out of the hot path when dragging a slider.
    // Only the focal point, shade and ink change between preview frames.
    picture.hidden = !photo;
    if (photo) {
      if (pictured !== value.src) {
        picture.style.cssText = backdropStyle({ ...value, shade: 0 });
        picture.style.backgroundPosition = '0% 0%, var(--sample-position)';
        pictured = value.src;
      }
      preview.style.color = backdropInk(value);
      preview.style.setProperty('--sample-position', value.x + '% ' + value.y + '%');
      preview.style.setProperty('--sample-shade', value.shade / 100);
    }
    copy.hidden = canvas;
    field('show').parentElement.hidden = !canvas || !miniatures.children.length;
    miniatures.hidden = !canvas || !field('show').checked;
    field('caption').textContent = canvas ? t('Canvas preview')
      : frames.length > 1 ? t('Heading preview · First selected frame') : t('Heading preview');
    field('text').hidden = canvas;
    field('apply').disabled = loading || (!value && !current.reset);
    for (const button of kinds) {
      button.setAttribute('aria-pressed', String(current.kind === button.dataset.backdropKind && !current.reset));
    }
    for (const button of choices) {
      const [, color, color2, angle] = palettes[button.dataset.backdropPreset];
      const solid = current.kind === 'solid';
      button.style.background = solid ? color : `linear-gradient(${angle}deg,${color},${color2})`;
      const match = current.color === color && (solid || current.color2 === color2 && current.angle === angle);
      button.setAttribute('aria-pressed', String(match && !current.reset));
    }
    status.textContent = loading ? t('Preparing photo…') : current.reset
      ? t('Apply to restore the default background.') : '';
  }

  function sync() {
    const photo = current.kind === 'photo';
    const gradient = current.kind === 'gradient';
    field('photo').hidden = !photo;
    field('colors').hidden = photo;
    field('angle').parentElement.hidden = !gradient;
    field('color2').parentElement.hidden = !gradient;
    field('upload').querySelector('span').textContent = current.src ? t('Replace photo') : t('Choose a photo');
    field('upload').disabled = scopeSelect.disabled = field('reset').disabled = loading;
    for (const button of kinds) button.disabled = loading;
    for (const key of ['color', 'color2']) {
      field(key).value = current[key];
      field(key + '-hex').value = current[key].toUpperCase();
    }
    field('ink').value = current.ink;
    for (const key of ['angle', 'x', 'y', 'shade']) {
      const range = field(key);
      range.value = current[key];
      range.disabled = photo && !current.src;
      range.nextElementSibling.value = current[key] + (key === 'angle' ? '°' : '%');
    }
    paint();
  }

  function change(properties) {
    Object.assign(current, properties, { reset: false });
    sync();
  }
  scopeSelect.onchange = () => {
    scope = scopeSelect.value;
    current = drafts[scope];
    sync();
  };
  field('show').onchange = paint;
  for (const button of kinds) button.onclick = () => change({ kind: button.dataset.backdropKind });
  for (const button of choices) button.onclick = () => {
    const [, color, color2, angle] = palettes[button.dataset.backdropPreset];
    change({ color, color2, angle });
  };
  for (const key of ['color', 'color2']) {
    const hex = field(key + '-hex');
    field(key).oninput = () => change({ [key]: field(key).value });
    hex.oninput = () => {
      if (/^#?[a-f0-9]{6}$/i.test(hex.value)) {
        const color = '#' + hex.value.slice(-6).toLowerCase();
        current[key] = field(key).value = color;
        current.reset = false;
        paint();
      }
    };
    hex.onblur = () => { hex.value = current[key].toUpperCase(); };
  }
  for (const key of ['angle', 'x', 'y', 'shade']) {
    field(key).oninput = () => change({ [key]: field(key).valueAsNumber });
  }
  field('ink').onchange = () => change({ ink: field('ink').value });

  async function loadPhoto(file) {
    if (!file || loading) return;
    loading = true;
    sync();
    try {
      const src = await photoSource(file);
      if (!dialog.open) return;
      loading = false;
      change({ kind: 'photo', src, x: 50, y: 50 });
    } catch (error) {
      if (!dialog.open) return;
      loading = false;
      sync();
      status.textContent = error.message;
    }
  }
  const file = field('file');
  field('upload').onclick = () => file.click();
  file.onchange = () => {
    loadPhoto(file.files[0]);
    file.value = '';
  };
  dialog.ondragover = event => event.preventDefault();
  dialog.ondrop = event => {
    event.preventDefault();
    loadPhoto(event.dataTransfer.files[0]);
  };
  field('reset').onclick = () => {
    current.reset = true;
    sync();
  };
  field('close').onclick = field('cancel').onclick = () => dialog.close();
  field('apply').onclick = () => {
    dialog.close();
    apply(scope, valueOf(current), scope === 'frames' && field('adapt').checked);
  };
  dialog.onclose = () => dialog.remove();
  sync();
  dialog.showModal();
}
