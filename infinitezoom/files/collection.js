import { bindMarkup, t } from '../i18n/index.js';
import { createBlankDeck, makeId, newFrame, parseDeck } from '../core/model.js';
import { duplicateItems } from '../canvas/creative.js';
import { boundsForFrames } from '../core/story.js';

// The collection belongs to the browser. Keep it separate from project
// storage and load only one design's embedded pictures or media at a time.
function openStore() {
  return new Promise((resolve, reject) => {
    const opening = indexedDB.open('orbitcanvas.infinitezoom.orbit.collection', 1);
    opening.onupgradeneeded = () => {
      opening.result.createObjectStore('entries', { keyPath: 'id' });
      opening.result.createObjectStore('designs');
    };
    opening.onerror = opening.onblocked = () => reject(new Error(t('Collection storage unavailable.')));
    opening.onsuccess = () => {
      const db = opening.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
  });
}

function databaseAction(db, action, entry, payload) {
  return new Promise((resolve, reject) => {
    const reading = action === 'list' || action === 'read';
    const tx = db.transaction(['entries', 'designs'], reading ? 'readonly' : 'readwrite');
    const entries = tx.objectStore('entries');
    const designs = tx.objectStore('designs');
    let request, conflict;
    if (action === 'list') request = entries.getAll();
    else if (action === 'read') request = designs.get(entry.id);
    else if (action === 'add') {
      entries.add(entry);
      designs.add(payload, entry.id);
    } else {
      const check = entries.get(entry.id);
      check.onsuccess = () => {
        if (check.result?.revision !== entry.revision) {
          conflict = true;
          tx.abort();
        } else if (action === 'rename') {
          entries.put({ ...entry, name: payload, revision: entry.revision + 1 });
        } else if (action === 'delete') {
          entries.delete(entry.id);
          designs.delete(entry.id);
        }
      };
    }
    tx.oncomplete = () => resolve(request?.result);
    tx.onabort = () => reject(conflict ? new Error(t('This design changed in another tab. Reopen My collection.'))
      : tx.error || new Error(t('Could not update My collection.')));
  });
}

function temporaryStore() {
  const values = new Map();
  return (action, entry, payload) => {
    if (action === 'list') return Array.from(values.values(), row => row.entry);
    if (action === 'read') return values.get(entry.id)?.payload;
    if (action === 'add') values.set(entry.id, { entry, payload });
    if (action === 'rename') values.get(entry.id).entry = { ...entry, name: payload };
    if (action === 'delete') values.delete(entry.id);
  };
}

function checkPictures(items) {
  if (items.some(item => item.type === 'image' && item.src && !/^data:image\//i.test(item.src))) {
    throw new Error(t('This design includes a linked picture. Insert the picture from a local file before saving.'));
  }
}

// Save only the layer contents. Every copy gets independent object and group
// IDs, including the role prefixes used by the chart editor.
function cloneDesign(layer, items, layout) {
  checkPictures(items);
  const box = layout ? { x: 0, y: 0 } : boundsForFrames(items);
  const frame = layout ? newFrame({ ...layer, x: 0, y: 0, free: false })
    : newFrame({ title: '', w: box.w, h: box.h, theme: layer.theme });
  frame.items = duplicateItems(items, -box.x, -box.y);
  for (const item of frame.items) {
    delete item.jumpId;
    delete item.href;
    delete item.layerName;
    // Keep the text size when moving a free selection to a different layer.
    if (!layout && item.type === 'text' && !item.fontSize) {
      item.fontSize = Math.max(12, Math.min(36, layer.w * .042));
    }
  }
  return frame;
}

function readDesign(payload) {
  if (!payload) throw new Error(t('This design is no longer available. Reopen My collection.'));
  const frame = parseDeck(payload).frames[0];
  if (!frame) throw new Error(t('This design is empty.'));
  checkPictures(frame.items);
  return frame;
}

function createDialog() {
  const dialog = document.createElement('dialog');
  dialog.className = 'utility-dialog';
  dialog.id = 'collection-dialog';
  dialog.setAttribute('aria-labelledby', 'collection-title');
  dialog.innerHTML = `
    <div class="dialog-heading">
      <h2 id="collection-title"><svg class="icon" aria-hidden="true"><use href="#i-layers"/></svg>My collection</h2>
      <button id="collection-close" class="icon-button" aria-label="Close collection"><svg class="icon"><use href="#i-close"/></svg></button>
    </div>
    <div class="collection-body">
      <div class="collection-tools">
        <input id="collection-search" type="search" autocomplete="off" placeholder="Search" aria-label="Find a saved design">
        <button id="collection-save" class="collection-primary">Save selection</button>
      </div>
      <div class="collection-split">
        <div id="collection-list" role="group" aria-label="Saved designs"></div>
        <div class="collection-detail">
          <div id="collection-empty" hidden>
            <svg class="icon" aria-hidden="true"><use href="#i-layers"/></svg>
            <strong id="collection-empty-title"></strong>
            <p id="collection-empty-help"></p>
          </div>
          <div id="collection-preview" inert aria-hidden="true"></div>
          <div id="collection-meta">
            <h3 id="collection-heading"></h3>
            <p id="collection-description"></p>
          </div>
          <div id="collection-actions">
            <button id="collection-rename">Rename</button>
            <button id="collection-delete">Delete</button>
            <button id="collection-use" class="collection-primary">Insert</button>
          </div>
          <form id="collection-edit" hidden>
            <label id="collection-name-label">Design name
              <input id="collection-name" required maxlength="80" autocomplete="off">
            </label>
            <p id="collection-question" hidden>Delete the saved design? Copies in your decks stay in place.</p>
            <div class="collection-controls">
              <button type="button" id="collection-cancel">Cancel</button>
              <button type="submit" id="collection-confirm" class="collection-primary">Save</button>
            </div>
          </form>
        </div>
      </div>
    </div>
    <p id="collection-message" role="status"></p>
    <p id="collection-storage">Saved in this browser. Story stops, links and presenter notes stay with the original deck.</p>`;
  document.body.append(dialog);
  bindMarkup(dialog, { live: true });
  return dialog;
}

function preview(container, layer, layout, itemMarkup, artMarkup) {
  const stage = document.createElement('div');
  stage.className = 'frame theme-' + layer.theme + (layer.illustration ? ' illustrated' : '') +
    (layout ? '' : ' collection-objects');
  stage.style.width = layer.w + 'px';
  stage.style.height = layer.h + 'px';
  const content = document.createElement('div');
  content.className = 'frame-content';
  content.innerHTML = artMarkup(layer.illustration);
  for (const [type, text] of [['kicker', layer.eyebrow], ['title', layer.title], ['subtitle', layer.subtitle]]) {
    if (!text) continue;
    const label = document.createElement('span');
    label.className = 'frame-' + type;
    label.textContent = text;
    content.append(label);
  }
  // Inert editor markup gives clips a still cover without loading players.
  content.insertAdjacentHTML('beforeend', layer.items.map(item => itemMarkup(item, true)).join(''));
  stage.append(content);
  container.replaceChildren(stage);
  function fit() {
    const width = container.clientWidth - 28, height = container.clientHeight - 28;
    const scale = Math.min(width / layer.w, height / layer.h, layout ? 2 : 1.5);
    stage.style.transform = 'translate(-50%, -50%) scale(' + scale + ')';
  }
  const observer = new ResizeObserver(fit);
  observer.observe(container);
  fit();
  return () => observer.disconnect();
}

export function setupCollection({ getFrame, selection, notify, itemMarkup, artMarkup, insertLayout, insertItems }) {
  const dialog = createDialog();
  const el = key => dialog.querySelector('#collection-' + key);
  const list = el('list'), search = el('search'), name = el('name');
  let store, busy = false, repeatSearch = false, rows = [], selected, layer, pending, stopPreview;
  function message(text = '', error = false) {
    el('message').textContent = text;
    el('message').classList.toggle('collection-error', error);
  }
  async function run(task) {
    if (busy) return;
    busy = true;
    dialog.setAttribute('aria-busy', 'true');
    message();
    try {
      if (!store) {
        try {
          const db = await openStore();
          store = (...args) => databaseAction(db, ...args);
        } catch {
          store = temporaryStore();
          el('storage').textContent = t('Browser storage unavailable. Your temporary collection lasts only for this tab.');
          el('storage').className = 'collection-error';
        }
      }
      await task();
    } catch (error) {
      message(error.name === 'QuotaExceededError' ? t('Browser storage is full. Free up some space before saving.')
        : error.message || t('This design could not be saved.'), true);
    } finally {
      busy = false;
      dialog.removeAttribute('aria-busy');
      if (repeatSearch) {
        repeatSearch = false;
        if (dialog.open && !pending) search.oninput();
      }
    }
  }

  function source(kind) {
    const frame = getFrame();
    const items = kind === 'frame' ? [] : selection();
    if (!frame || (frame.free && !items.length)) return;
    return { frame, items: items.length ? items : frame.items, layout: !items.length };
  }

  function updateList() {
    const query = search.value.toLowerCase().trim();
    const filtered = rows.filter(row => row.name.toLowerCase().includes(query));
    list.replaceChildren(...filtered.map(row => {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.design = row.id;
      button.setAttribute('aria-pressed', String(row.id === selected?.id));
      const label = document.createElement('strong');
      label.textContent = row.name;
      const meta = document.createElement('small');
      meta.textContent = row.layout ? t('Frame layout') : row.count === 1 ? t('One object') : row.count + ' objects';
      button.append(label, meta);
      button.onclick = () => run(() => show(row));
      return button;
    }));
    if (!filtered.length) list.textContent = query ? t('No matching designs.') : t('Your saved designs will appear here.');
    return filtered;
  }

  function showEditor(action) {
    pending = action;
    message();
    const removing = action === 'delete';
    el('edit').hidden = !action;
    el('actions').hidden = !selected || !!action;
    el('name-label').hidden = removing;
    name.disabled = removing;
    el('question').hidden = !removing;
    el('confirm').textContent = removing ? 'Delete design' : action === 'add' ? t('Save design') : t('Save name');
    el('confirm').classList.toggle('collection-danger', removing);
    el('save').disabled = !!action || !source();
    search.disabled = !!action;
    list.inert = !!action;
    if (removing) el('cancel').focus();
    else if (action) {
      name.value = selected.name;
      name.focus();
      name.select();
    }
  }

  async function show(row, fresh) {
    stopPreview?.();
    selected = row;
    layer = undefined;
    el('preview').replaceChildren();
    el('preview').hidden = !row;
    el('meta').hidden = !row;
    el('empty').hidden = !!row;
    showEditor(fresh ? 'add' : undefined);
    for (const button of list.children) {
      button.setAttribute('aria-pressed', String(button.dataset.design === row?.id));
    }
    if (!row) {
      const finding = !!search.value.trim();
      el('empty-title').textContent = finding ? t('Try another name') : rows.length ? t('Choose a saved design') : t('Keep a design for next time');
      el('empty-help').textContent = finding ? t('Clear the search to see your full collection.')
        : rows.length ? t('Select a design to preview it or add a copy to this deck.')
          : t('Select a frame or a few objects on your canvas and choose Save to collection. Reuse them in any local deck.');
      return;
    }
    el('heading').textContent = row.name;
    el('description').textContent = (row.layout ? t('Frame layout') : t('Selection')) +
      (row.count ? ' · ' + row.count + (row.count === 1 ? ' object' : ' objects') : '');
    el('use').textContent = row.layout ? t('Insert frame') : t('Insert selection');
    el('use').disabled = true;
    el('rename').disabled = el('delete').disabled = true;
    try {
      layer = fresh ?? readDesign(await store('read', row));
      stopPreview = preview(el('preview'), layer, row.layout, itemMarkup, artMarkup);
      el('use').disabled = false;
    } finally {
      el('rename').disabled = el('delete').disabled = false;
    }
  }

  async function refreshList() {
    search.disabled = true;
    search.value = '';
    rows = (await store('list')).sort((a, b) => b.created - a.created);
    updateList();
  }

  async function reload(id) {
    await refreshList();
    await show(rows.find(row => row.id === id) || rows[0]);
  }

  function beginSave(kind) {
    const current = source(kind);
    if (!current) throw new Error(t('First select a frame or objects on the canvas.'));
    const { frame, items, layout } = current;
    const design = cloneDesign(frame, items, layout);
    const label = (layout && frame.title.trim()) || items.find(item => item.id.startsWith('plot-title-'))?.text.trim() ||
      items.find(item => item.type === 'text')?.text.trim() || (layout ? t('My frame') : t('My selection'));
    return show({ name: label.slice(0, 80), layout, count: items.length }, design);
  }

  function launch(saving, kind) {
    if (dialog.open) return;
    search.disabled = true;
    el('save').disabled = true;
    for (const key of ['edit', 'actions', 'preview', 'empty', 'meta']) el(key).hidden = true;
    list.replaceChildren();
    dialog.showModal();
    const current = source(kind);
    el('save').textContent = current?.layout ? t('+ Save frame') : t('+ Save selection');
    run(async () => {
      if (!saving) return reload();
      // Saving a new item should not require loading any earlier designs.
      await refreshList();
      try {
        await beginSave(kind);
      } catch (error) {
        await show();
        throw error;
      }
    });
  }

  el('save').onclick = () => run(() => beginSave());
  el('rename').onclick = () => run(() => showEditor('rename'));
  el('delete').onclick = () => run(() => showEditor('delete'));
  el('cancel').onclick = () => run(() => reload(selected?.id));
  el('close').onclick = () => { if (!busy) dialog.close(); };
  el('edit').onsubmit = event => {
    event.preventDefault();
    run(async () => {
      const label = name.value.trim();
      if (!label && pending !== 'delete') throw new Error(t('Give the design a name.'));
      if (pending === 'add') {
        const entry = { ...selected, name: label, created: Date.now(), revision: 1, id: makeId('design') };
        const payload = JSON.stringify({ ...createBlankDeck(), frames: [layer] });
        await store('add', entry, payload);
        await reload(entry.id);
        message(t('Saved to My collection.'));
      } else {
        const removing = pending === 'delete';
        await store(pending, selected, label);
        await reload(selected.id);
        message(removing ? t('Saved design deleted.') : t('Design renamed.'));
      }
    });
  };
  // Keystrokes can arrive during an IndexedDB read. Apply the latest query
  // when that read completes, without fetching the same preview again.
  search.oninput = () => {
    if (busy) {
      repeatSearch = true;
      return;
    }
    const first = updateList()[0];
    if (first === selected && layer) return message();
    run(() => show(first));
  };
  el('use').onclick = () => run(async () => {
    if (!selected || !layer) return;
    const fresh = cloneDesign(layer, layer.items, selected.layout);
    const ok = selected.layout ? await insertLayout(fresh) : await insertItems(fresh.items);
    if (ok === false) return;
    dialog.close();
    notify((t('Inserted') + ' ') + selected.name);
  });
  dialog.oncancel = event => {
    if (busy || pending) event.preventDefault();
    if (pending && !busy) el('cancel').click();
  };
  dialog.onclose = () => {
    stopPreview?.();
    selected = layer = pending = undefined;
    el('preview').replaceChildren();
  };
  return { open: () => launch(false), save: kind => launch(true, kind) };
}
