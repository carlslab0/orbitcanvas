import { t } from '../i18n/index.js';
import { readPhotoPixels } from '../canvas/photo-source.js';
import { makeId } from '../core/model.js';
import { importArtwork } from './art-editor.js';
import { inkBounds } from './catalog.js';
import { tracePixels } from './trace.js';

export function acceptDrop(element, load) {
  element.ondragover = event => {
    if (!event.dataTransfer.types.includes('Files')) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
    element.classList.add('iz-dragging');
  };
  element.ondragleave = event => {
    if (!element.contains(event.relatedTarget)) element.classList.remove('iz-dragging');
  };
  element.ondrop = event => {
    event.preventDefault();
    element.classList.remove('iz-dragging');
    if (event.dataTransfer.files.length) load(event.dataTransfer.files);
  };
}

// Only the rebuilt drawing is ever previewed, saved or passed to the picker.
export function importMotif({store, mode, icon, done}, files) {
  const panel = document.createElement('dialog');
  panel.className = 'iz-library iz-import';
  panel.id = 'art-import';
  panel.setAttribute('aria-labelledby','iz-import-title');
  const use = mode === 'replace' ? t('Save and replace') : mode === 'pick' ? t('Save and use') : t('Save and insert');
  panel.innerHTML = `
    <header>
      <div><h2 id="iz-import-title">${t('Import illustration')}</h2>
      <p>${t('Turn a local image into an editable Orbit illustration.')}</p></div>
      <button class="iz-close" aria-label="${t('Close')}">${icon('close')}</button>
    </header>
    <input id="iz-import-file" type="file" accept=".jpg,.jpeg,.png,.webp,.svg,image/jpeg,image/png,image/webp,image/svg+xml" hidden>
    <button class="iz-drop" autofocus>
      ${icon('upload')}<strong>${t('Choose a file or drop it here')}</strong>
      <span>JPG · PNG · WebP · SVG</span>
    </button>
    <form hidden>
      <div class="iz-import-layout">
        <div class="iz-import-preview">
          <img alt="${t('Preview')}">
          <button type="button" class="iz-preview-bg" title="${t('Switch preview background')}"
            aria-label="${t('Switch preview background')}">${icon('palette')}</button>
        </div>
        <div class="iz-import-settings">
          <label>${t('Illustration name')}<input id="iz-import-name" required maxlength="80" autocomplete="off"></label>
          <div class="iz-raster">
            <label>${t('Maximum colors')}
              <select id="iz-colors"><option>2</option><option>4</option><option selected>8</option><option>16</option></select>
            </label>
            <label><input id="iz-cutout" type="checkbox">${t('Remove solid background')}</label>
          </div>
          <p class="iz-import-tip"></p>
          <button type="button" class="iz-change">${icon('folder')}${t('Change file')}</button>
        </div>
      </div>
      <footer>
        <button type="submit" class="iz-save">${t('Save to library')}</button>
        <button type="submit" class="iz-use">${use}</button>
      </footer>
    </form>
    <p class="iz-import-message" role="status"></p>
    <p class="iz-storage"></p>`;
  const el = selector => panel.querySelector(selector);
  const input = el('#iz-import-file'), name = el('#iz-import-name'), colors = el('#iz-colors');
  const cutout = el('#iz-cutout'), preview = el('img'), message = el('[role=status]');
  const drop = el('.iz-drop'), form = el('form');
  let pixels, image, loading = false, saving = false;
  el('.iz-storage').textContent = store.temporary
    ? t('Storage unavailable. Imported illustrations last only in this tab.')
    : t('Saved under My illustrations in this browser. Your file stays on this device.');
  el('.iz-preview-bg').onclick = () => el('.iz-import-preview').classList.toggle('iz-dark');
  el('.iz-close').onclick = () => { if (!saving) panel.close(); };
  panel.oncancel = event => { if (saving) event.preventDefault(); };
  panel.onkeydown = event => event.stopPropagation();
  panel.onclose = () => panel.remove();
  drop.onclick = el('.iz-change').onclick = () => input.click();
  input.onchange = () => {
    if (input.files.length) load(input.files);
    input.value = '';
  };
  function render(art, error = '') {
    image = art;
    if (art) preview.src = art.src;
    preview.hidden = !art;
    message.textContent = error;
    el('.iz-use').disabled = el('.iz-save').disabled = !art;
  }
  function trace() {
    try {
      render(importArtwork(tracePixels(pixels, {colors:Number(colors.value), removeBackground:cutout.checked})));
    } catch {
      render(null, t('No usable shapes found. Try a different background setting or image.'));
    }
  }
  colors.onchange = cutout.onchange = trace;
  async function load(files) {
    if (loading || saving) return;
    const file = files[0];
    if (files.length !== 1) {
      message.textContent = t('Choose one file at a time.');
      return;
    }
    loading = drop.disabled = true;
    panel.setAttribute('aria-busy','true');
    form.hidden = true;
    drop.hidden = false;
    pixels = null;
    render(null, t('Preparing illustration…'));
    try {
      const vector = file.type === 'image/svg+xml' || /\.svg$/i.test(file.name);
      if (vector) {
        if (file.size > 2100000) throw Error(t('Choose an SVG up to 2 MB.'));
        const xml = await file.text();
        if (!panel.open) return;
        let art;
        try { art = importArtwork(xml); }
        catch { throw Error(t('Unsupported SVG. Use simple shapes and paths without scripts, linked files or text.')); }
        if (!await inkBounds(art)) throw Error(t('This SVG has no visible shapes.'));
        if (!panel.open) return;
        render(art);
      } else {
        if (!/\.(jpe?g|png|webp)$/i.test(file.name) && !['image/png','image/jpeg','image/webp'].includes(file.type))
          throw Error(t('Choose a JPG, PNG, WebP or SVG file.'));
        pixels = await readPhotoPixels(file, 320);
        if (!panel.open) return;
        colors.value = '8';
        cutout.checked = false;
        trace();
      }
      el('.iz-raster').hidden = vector;
      el('.iz-import-tip').textContent = vector
        ? t('You can edit the shapes and colors after insertion.')
        : t('Orbit traces areas of similar color. Fewer colors give you simpler shapes.');
      name.value = file.name.replace(/\.[^.]+$/, '').trim().slice(0,80);
      form.hidden = false;
      drop.hidden = true;
      if (matchMedia('(pointer: fine)').matches) {
        name.focus();
        name.select();
      }
    } catch (error) {
      render(null, error.message);
    } finally {
      loading = drop.disabled = false;
      panel.removeAttribute('aria-busy');
    }
  }
  form.onsubmit = async event => {
    event.preventDefault();
    if (saving || loading || !image) return;
    if (!name.value.trim()) {
      name.focus();
      message.textContent = t('Give the illustration a name.');
      return;
    }
    saving = form.inert = true;
    const card = {id:makeId('import'), name:name.value.trim(), created:Date.now()};
    try {
      await store.add(card,image);
      panel.close();
      done(card,image,event.submitter === el('.iz-use'));
    } catch {
      message.textContent = t('Could not save your illustration. Check the available browser storage.');
    } finally { saving = form.inert = false; }
  };
  document.body.append(panel);
  acceptDrop(panel,load);
  panel.showModal();
  if (files) load(files);
}
