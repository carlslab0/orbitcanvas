import { bindMarkup, t, language } from '../i18n/index.js';
import { listVersions, reclaimAutomatic, versionData, removeProjectVersions, removeVersion, versionStore } from './revisions.js';
import { createBlankDeck, parseDeck, STORAGE_KEY } from '../core/model.js';

function request(operation) {
  return new Promise((resolve, reject) => {
    operation.onsuccess = () => resolve(operation.result);
    operation.onerror = () => reject(operation.error);
  });
}

async function database() {
  const opening = indexedDB.open('orbitcanvas.infinitezoom.orbit.library', 1);
  opening.onupgradeneeded = () => {
    const db = opening.result;
    // The list reads only summaries. Embedded image data stays in the deck payload.
    db.createObjectStore('projects', { keyPath: 'id', autoIncrement: true });
    db.createObjectStore('decks');
    db.createObjectStore('settings');
  };
  const db = await request(opening);
  db.onversionchange = () => db.close();
  return db;
}

async function transaction(db, work, mode = 'readwrite') {
  const tx = db.transaction(['projects', 'decks', 'settings'], mode);
  const completed = new Promise((resolve, reject) => {
    tx.oncomplete = resolve;
    tx.onabort = () => reject(tx.error ?? new Error(t('Library transaction cancelled.')));
  });
  const projects = tx.objectStore('projects');
  const decks = tx.objectStore('decks');
  const settings = tx.objectStore('settings');

  async function write(deck, row) {
    return writeSnapshot(JSON.stringify(deck), deck.title, deck.frames.length, row);
  }

  async function writeSnapshot(json, title, count, row, writeId) {
    const revision = (row?.revision ?? 0) + 1;
    const id = await request(projects.put({
      ...row, revision, title, count, modified: Date.now(), trashed: false, writeId,
    }));
    await request(decks.put(json, id));
    return { id, revision, json };
  }

  async function read(id) {
    const row = await request(projects.get(id));
    if (!row || row.trashed) throw new Error(t('This deck is in Trash. Restore it to continue.'));
    const deck = parseDeck(await request(decks.get(id)));
    return { id, revision: row.revision, json: JSON.stringify(deck) };
  }

  async function activate(entry) {
    await request(settings.put(entry.id, 'active'));
    return entry;
  }

  try {
    const result = await work({ projects, settings, decks, request, read, write, writeSnapshot, activate });
    await completed;
    return result;
  } catch (error) {
    try { tx.abort(); } catch { /* The failed request may already have aborted it. */ }
    await completed.catch(() => {});
    throw error;
  }
}

function describe(error) {
  if (error.name === 'QuotaExceededError') return t('Browser storage is full. Export your deck to keep your changes.');
  return error.message || t('Storage unavailable. Export your deck to keep your changes.');
}

const star = '<svg aria-hidden="true" class="icon" viewBox="0 0 24 24"><path d="m12 2.7 2.9 5.94 6.56.96-4.74 4.62 1.12 6.54L12 17.68l-5.84 3.08 1.12-6.54L2.54 9.6l6.56-.96z"/></svg>';
const folderIcon = '<svg aria-hidden="true" class="icon"><use href="#i-folder"/></svg>';
const byTitle = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
const displayDate = () => new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' });
const deckName = row => row.title || t('Untitled presentation');
const normalized = text => text.trim().normalize().toLocaleLowerCase();
const folderValue = name => name ? 'folder:' + name : '';
const folderName = value => value.startsWith('folder:') ? value.slice('folder:'.length) : '';
const sorts = {
  recent: (a, b) => b.modified - a.modified || b.id - a.id,
  oldest: (a, b) => a.modified - b.modified || a.id - b.id,
  title: (a, b) => byTitle.compare(deckName(a), deckName(b)),
  reverse: (a, b) => byTitle.compare(deckName(b), deckName(a)),
  frames: (a, b) => b.count - a.count || b.modified - a.modified,
};

function libraryDialog() {
  const dialog = document.createElement('dialog');
  dialog.className = 'utility-dialog';
  dialog.id = 'library-dialog';
  dialog.setAttribute('aria-labelledby', 'library-title');
  dialog.innerHTML = `
    <div class="dialog-heading">
      <h2 id="library-title">${folderIcon}Your library</h2>
      <button id="library-new" class="lib-primary">+ New deck</button>
      <button class="icon-button" aria-label="Close library"><svg class="icon"><use href="#i-close"/></svg></button>
    </div>
    <div class="library-filters">
      <label class="library-search-field">
        <svg aria-hidden="true" class="icon" viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6.8"/><path d="m16 16 5 5"/></svg>
        <input id="library-search" type="search" aria-label="Search deck titles" placeholder="Search deck titles" autocomplete="off" enterkeyhint="search"
          title="Search deck titles. Press Enter to open the first matching deck.">
      </label>
      <select id="library-folder" aria-label="Filter by folder"><option value="all">All folders</option></select>
      <select id="library-sort" aria-label="Sort decks">
        <option value="recent">Last edited</option><option value="oldest">Oldest first</option>
        <option value="title">Title A–Z</option><option value="reverse">Title Z–A</option>
        <option value="frames">Most frames</option>
      </select>
    </div>
    <div class="library-bar" role="group" aria-label="Library views">
      <button id="library-decks" data-view="decks" aria-pressed="true">Decks</button>
      <button id="library-favorites" data-view="favorites" aria-pressed="false">${star}Favorites</button>
      <button id="library-trash" data-view="trash" aria-pressed="false">Trash</button>
      <span id="library-count" role="status"></span>
    </div>
    <p class="library-message" role="status"></p>
    <div class="library-recovery" hidden>
      <button id="library-recover" class="lib-primary">Save as copy</button>
      <button id="library-download">Download unsaved deck</button>
    </div>
    <div id="library-fallback" hidden>
      <p class="library-recovery">Saved while the library was unavailable: <strong></strong></p>
      <div class="library-recovery">
        <button id="fallback-recover" class="lib-primary">Save as separate deck</button>
        <button id="fallback-download">Download backup</button>
      </div>
    </div>
    <div id="library-list"></div>
    <p class="library-note"><span id="library-space"></span>Decks and versions stay in this browser. Save a copy (.orbit) before changing devices. Backups include private notes.</p>`;
  dialog.querySelector('.icon-button').onclick = () => dialog.close();
  document.body.append(dialog);
  bindMarkup(dialog, { live: true });
  return dialog;
}

export async function setupLibrary({ initialDeck, fallbackId, replaceLocal, notify, onError, onDelete, download }) {
  const db = await database();
  // A refresh can interrupt the final asynchronous transaction. Only journal
  // in-flight work, in this tab, and never overwrite a newer revision.
  const journal = 'orbitcanvas.infinitezoom.orbit.library.pending';
  let interrupted, hasJournal = false;
  try {
    const stored = sessionStorage.getItem(journal);
    hasJournal = stored !== null;
    const record = JSON.parse(stored);
    if (Number.isSafeInteger(record?.id) && Number.isSafeInteger(record.revision)) {
      interrupted = { ...record, deck: parseDeck(record.json) };
    }
  } catch { /* The library also works with session storage disabled. */ }
  function clearJournal() {
    if (!hasJournal) return;
    try {
      sessionStorage.removeItem(journal);
      hasJournal = false;
    } catch { /* Unavailable storage */ }
  }
  let unsaved, saveFailure, recoveryTarget;
  let recovered = false, firstProject = false, hasFallback = false, libraryId;
  // Scope bookmarks and interrupted edits to the database, outside deck JSON.
  // A new library can reuse the same numeric row IDs and revision numbers.
  const projectKey = id => libraryId + '/' + id;
  // Read and seed under the same lock so opening two tabs imports the old deck only once.
  let active = await transaction(db, async ({ settings, projects, decks, read, write, activate }) => {
    libraryId = await request(settings.get('libraryId'));
    if (!libraryId) {
      libraryId = [...crypto.getRandomValues(new Uint32Array(4))].join('-');
      await request(settings.put(libraryId, 'libraryId'));
    }
    const id = await request(settings.get('active'));
    if (id === undefined) {
      firstProject = true;
      if (fallbackId) await request(settings.put(fallbackId, 'restoredFallback'));
      return activate(await write(initialDeck));
    }
    hasFallback = fallbackId && fallbackId !== await request(settings.get('restoredFallback'));
    const current = await read(id);
    if (!interrupted || (interrupted.libraryId && interrupted.libraryId !== libraryId)) return current;
    const row = await request(projects.get(interrupted.id));
    if (!row) return current;
    if (row.trashed) {
      // Only a draft from this library can outlive a move to Trash. Keep
      // offering recovery until the user saves a copy, even after a reload.
      if (interrupted.libraryId !== libraryId) return current;
      const json = await request(decks.get(row.id));
      if (json === interrupted.json) return current;
      unsaved = JSON.stringify(interrupted.deck);
      return { id: row.id, revision: row.revision, json, copyOnly: true };
    }
    const source = row.id === id ? current : await read(row.id);
    if (source.json === interrupted.json) return current;
    // IndexedDB may commit a write just as a reload interrupts its completion
    // callback. Only continue across that revision when this exact tab's
    // pending transaction wrote it. Never replay over a different tab's save.
    const ownCommit = interrupted.writeId && row.writeId === interrupted.writeId &&
      row.revision === interrupted.revision + 1;
    // Older, unscoped journals may be rescued as a separate copy only.
    if (row.id === id && !interrupted.copyOnly && interrupted.libraryId === libraryId &&
        (row.revision === interrupted.revision || ownCommit)) {
      recoveryTarget = current;
      return write(interrupted.deck, row);
    }
    recoveryTarget = { ...source, copyOnly: true };
    await write({ ...interrupted.deck, title: interrupted.deck.title + ' (recovered)' }, { folder: row.folder });
    recovered = true;
    return current;
  }).catch(error => {
    // A full disk can reject the replay (including at transaction commit).
    // Keep the draft in the editor for the normal autosave retry, download
    // and Save as copy. Never retry a conflicting draft against a newer row.
    if (error.name !== 'QuotaExceededError' || !recoveryTarget) throw error;
    unsaved = JSON.stringify(interrupted.deck);
    return recoveryTarget;
  });
  if (!unsaved) {
    clearJournal();
    if (recovered) notify(t('An interrupted edit was restored as a separate deck in the library.'));
  }
  let inFlight, writing;
  window.addEventListener('pagehide', () => {
    if (!inFlight) return;
    const { target, json } = inFlight;
    try {
      const writeId = writing?.target === target ? writing.writeId : undefined;
      sessionStorage.setItem(journal, JSON.stringify({ libraryId, id: target.id, revision: target.revision,
        json, writeId, copyOnly: target.copyOnly }));
      hasJournal = true;
    } catch { /* Browser storage is limited. The last committed version remains available. */ }
  });
  const current = () => JSON.parse(unsaved ?? active.json);
  const dialog = libraryDialog();
  const list = dialog.querySelector('#library-list');
  const message = dialog.querySelector('.library-message');
  const recover = dialog.querySelector('#library-recover');
  const space = dialog.querySelector('#library-space');
  async function showSpace() {
    space.textContent = '';
    try {
      const { usage, quota } = await navigator.storage.estimate();
      if (!Number.isFinite(usage) || !Number.isFinite(quota) || !quota) return;
      const low = usage / quota >= 0.9;
      space.classList.toggle('low', low);
      space.textContent = (low ? (t('Low browser storage.') + ' ') : '') +
        (t('Estimated site usage:') + ' ') + t('{0} of {1}', Math.ceil(usage / 1048576).toLocaleString(language),
          Math.ceil(quota / 1048576).toLocaleString(language)) + (' ' + t('MB.') + ' ');
    } catch { /* Estimates are optional on file URLs and private browsers. */ }
  }
  const search = dialog.querySelector('#library-search');
  const folder = dialog.querySelector('#library-folder');
  const sort = dialog.querySelector('#library-sort');
  const views = dialog.querySelectorAll('[data-view]');
  let view = 'decks';
  let rows = [], folders = [];
  const archive = versionStore(work => transaction(db, work), notify);
  let pending = Promise.resolve();
  function queue(task, { panelOnly = false } = {}) {
    pending = pending.then(task).catch(error => {
      message.textContent = describe(error);
      if (panelOnly) {
        if (!dialog.open) notify(message.textContent);
        return false;
      }
      if (unsaved) saveFailure = message.textContent;
      onError(message.textContent, error.name);
      return false;
    });
    return pending;
  }

  function save(deck) {
    // Bind both the target and snapshot now, even if a switch is already queued.
    const target = active;
    const json = JSON.stringify(deck);
    const title = deck.title;
    const count = deck.frames.length;
    const ticket = { target, json };
    inFlight = ticket;
    return queue(async () => {
      if (target.json === json && !unsaved) return true;
      if (target === active) unsaved = json;
      ticket.writeId = [...crypto.getRandomValues(new Uint32Array(4))].join('-');
      writing = ticket;
      const commit = reclaim => transaction(db, async tx => {
        const row = await request(tx.projects.get(target.id));
        if (target.copyOnly || !row || row.trashed || row.revision !== target.revision) {
          throw new DOMException(t('Another tab changed this deck. Keep your edits as a separate copy.'), 'TabConflictError');
        }
        if (reclaim) await reclaimAutomatic(tx, target.id);
        return tx.writeSnapshot(json, title, count, row, ticket.writeId);
      });
      let next, reclaimed = false;
      try {
        next = await commit(false);
      } catch (error) {
        if (error.name !== 'QuotaExceededError') throw error;
        next = await commit(true);
        reclaimed = true;
        notify(t('Deck saved. Cleared automatic versions of this deck to free space.'));
      } finally {
        writing = undefined;
      }
      const previous = { ...target };
      Object.assign(target, next);
      if (target === active) unsaved = undefined;
      if (!reclaimed) await archive.beforeEdit(previous);
      return true;
    }).then(ok => {
      if (ok && inFlight === ticket) {
        inFlight = undefined;
        clearJournal();
      }
      return ok;
    });
  }

  function switchTo(entry) {
    if (entry.id === active.id && entry.revision === active.revision && !unsaved) {
      dialog.close();
      return true;
    }
    active = entry;
    inFlight = undefined;
    clearJournal();
    unsaved = undefined;
    replaceLocal(current());
    dialog.close();
    return true;
  }

  function newProject(deck, recovery = false) {
    const snapshot = structuredClone(deck);
    const destination = dialog.open && view !== 'trash' ? folderName(folder.value) : '';
    return queue(async () => {
      if (unsaved && !recovery) throw new Error(t('Open Library and save your changes as a copy first.'));
      return switchTo(await transaction(db, async ({ projects, write, activate }) => {
        const name = recovery ? (await request(projects.get(active.id)))?.folder : destination;
        return activate(await write(snapshot, name ? { folder: name } : undefined));
      }));
    });
  }

  function act(row, operation, title) {
    return queue(async () => {
      if (unsaved) throw new Error(t('Save your changes as a copy first.'));
      const next = await transaction(db, async ({ projects, read, write, activate, settings }) => {
        const latest = await request(projects.get(row.id));
        if (latest?.revision !== row.revision) throw new Error(t('This deck changed. Reopen the library and try again.'));
        if (operation === 'Open') return activate(await read(row.id));
        if (operation === 'Duplicate' || operation === 'Rename') {
          const deck = JSON.parse((await read(row.id)).json);
          if (operation === 'Duplicate') {
            deck.title = deck.title.slice(0, 155) + ' copy';
            return activate(await write(deck, { folder: latest.folder }));
          }
          deck.title = title;
          const renamed = await write(deck, latest);
          if (active.id === row.id) return activate(renamed);
          return;
        }
        const trashed = operation === 'Trash';
        await request(projects.put({ ...latest, trashed, revision: row.revision + 1 }));
        if (trashed) {
          // A different tab may have selected this deck as the startup project.
          const startup = await request(settings.get('active'));
          if (startup === row.id || active.id === row.id) {
            const rows = await request(projects.getAll());
            const other = rows.find(entry => entry.id === startup && !entry.trashed)
              ?? rows.find(entry => !entry.trashed);
            const replacement = await activate(other ? await read(other.id) : await write(createBlankDeck()));
            if (active.id === row.id) return replacement;
          }
        }
      });
      if (next) switchTo(next);
      else await refresh();
      if (operation === 'Trash') notify(t('Moved to Trash. Restore it from the library.'));
      return true;
    });
  }

  // Folder and star changes never change the edit revision or the deck JSON.
  // Read the latest row under the write lock so other tabs' edits are preserved.
  function organize(row, field, value) {
    return queue(async () => {
      const updated = await transaction(db, async ({ projects }) => {
        const latest = await request(projects.get(row.id));
        if (!latest || latest.trashed) return false;
        if (latest[field] === value) return true;
        if (latest[field] !== row[field]) return false;
        await request(projects.put({ ...latest, [field]: value }));
        return true;
      });
      const action = field === 'folder' ? 'move' : 'favorite';
      await refresh();
      if (!updated) message.textContent += (' ' + t('This deck changed in another tab. Check the latest details and try again.'));
      else if (field === 'folder' && !unsaved) message.textContent = (t('Moved to') + ' ') + (value || t('Unfiled')) + '.';
      const card = list.querySelector('[data-deck-id="' + row.id + '"]');
      const target = card?.querySelector('[data-action="' + action + '"]');
      if (dialog.open && !dialog.contains(document.activeElement)) {
        (target || dialog.querySelector('[data-view="' + view + '"]')).focus();
      }
    });
  }

  function folderOptions() {
    // Prefix values to distinguish real names like "all" from filter options.
    return [new Option(t('Unfiled'), ''), ...folders.map(name => {
      const reserved = ['all folders', 'unfiled', '+ new folder…', ...[t('All folders'), t('Unfiled'), t('+ New folder…')].map(normalized)].includes(normalized(name));
      return new Option(reserved ? (t('Folder ·') + ' ') + name : name, folderValue(name));
    })];
  }

  function editCard(card, row, trigger, moving) {
    list.querySelector('form [data-action=cancel]')?.click();
    const form = document.createElement('form');
    form.innerHTML = '<input required autocomplete="off"><button type="submit" class="lib-primary"></button>' +
      '<button type="button" data-action="cancel">' + t('Cancel') + '</button>';
    const input = form.querySelector('input');
    const confirm = form.querySelector('[type=submit]');
    const cancel = form.querySelector('[type=button]');
    const destination = document.createElement('select');
    input.maxLength = moving ? 60 : 160;
    input.placeholder = moving ? t('New folder name') : t('Deck name');
    input.setAttribute('aria-label', input.placeholder);
    input.oninput = () => input.setCustomValidity('');
    confirm.textContent = moving ? t('Move') : t('Save');
    if (moving) {
      destination.setAttribute('aria-label', 'Move to folder');
      destination.append(...folderOptions(), new Option(t('+ New folder…'), 'new'));
      destination.value = folders.length ? folderValue(row.folder) : 'new';
      destination.onchange = () => {
        input.hidden = input.disabled = destination.value !== 'new';
        if (!input.hidden) input.focus();
      };
      form.prepend(destination);
    } else {
      input.value = row.title;
    }
    form.onsubmit = event => {
      event.preventDefault();
      const text = input.value.trim().normalize();
      if (!input.disabled && !text) {
        input.setCustomValidity(moving ? 'Enter a folder name.' : 'Enter a deck name.');
        return input.reportValidity();
      }
      if (!moving) return act(row, 'Rename', text);
      const name = destination.value === 'new'
        ? folders.find(name => normalized(name) === normalized(text)) || text
        : folderName(destination.value);
      organize(row, 'folder', name);
    };
    const controls = card.querySelector('.library-actions');
    cancel.onclick = () => {
      controls.hidden = false;
      form.remove();
      trigger.focus();
    };
    controls.hidden = true;
    card.append(form);
    if (moving) destination.onchange();
    if (input.hidden) destination.focus();
    else {
      input.focus();
      input.select();
    }
  }

  function deleteProject(row) {
    return queue(async () => {
      if (row.id === active.id && unsaved) throw new Error(t('Save your changes as a copy first.'));
      const replacement = await transaction(db, async tx => {
        // Another tab may have restored, edited and trashed this same project
        // since the prompt appeared. Recheck under the write lock.
        const latest = await request(tx.projects.get(row.id));
        const startup = await request(tx.settings.get('active'));
        if (!latest?.trashed || latest.revision !== row.revision || startup === row.id) {
          throw new Error(t('This deck changed. Reopen the library and try again.'));
        }
        await removeProjectVersions(tx, row.id);
        await request(tx.decks.delete(row.id));
        await request(tx.projects.delete(row.id));
        if (row.id === active.id) return tx.read(startup);
      });
      onDelete?.(projectKey(row.id));
      if (replacement) switchTo(replacement);
      notify(t('Deck and versions deleted from this library.'));
      await refresh();
      showSpace();
      if (dialog.open && view === 'trash') dialog.querySelector('#library-trash').focus();
      return true;
    }, { panelOnly: true });
  }

  function confirmDeletion(card, row, trigger) {
    list.querySelector('[data-action=cancel]')?.click();
    const controls = card.querySelector('.library-actions');
    const prompt = document.createElement('div');
    prompt.className = 'library-delete-confirm';
    const warning = document.createElement('strong');
    warning.id = 'library-delete-warning-' + row.id;
    warning.textContent = t('Delete this deck and all its versions from this library? This cannot be undone.');
    const cancel = document.createElement('button');
    cancel.dataset.action = 'cancel';
    cancel.textContent = t('Cancel');
    const confirm = document.createElement('button');
    confirm.dataset.action = 'confirm';
    confirm.textContent = t('Delete permanently');
    for (const button of [cancel, confirm]) {
      button.setAttribute('aria-describedby', card.getAttribute('aria-labelledby') + ' ' + warning.id);
    }
    cancel.onclick = () => {
      prompt.remove();
      controls.hidden = false;
      trigger.focus();
    };
    confirm.onclick = async () => {
      cancel.disabled = confirm.disabled = true;
      if (!await deleteProject(row) && prompt.isConnected) {
        cancel.disabled = confirm.disabled = false;
        cancel.click();
      }
    };
    prompt.append(warning, cancel, confirm);
    controls.hidden = true;
    card.append(prompt);
    cancel.focus();
  }

  function projectCard(row) {
    const card = document.createElement('article');
    card.className = 'library-card';
    card.dataset.deckId = row.id;
    const selected = row.id === active.id && !row.trashed;
    if (selected) card.setAttribute('aria-current', 'true');
    const heading = document.createElement('h3');
    heading.id = 'library-title-' + row.id;
    card.setAttribute('aria-labelledby', heading.id);
    heading.textContent = deckName(row);
    const favorite = document.createElement('button');
    favorite.className = 'icon-button library-star';
    favorite.innerHTML = star;
    favorite.dataset.action = 'favorite';
    favorite.setAttribute('aria-pressed', String(!!row.favorite));
    favorite.title = row.favorite ? t('Remove from favorites') : t('Add to favorites');
    favorite.setAttribute('aria-label', (t('Favorite') + ' ') + deckName(row));
    favorite.disabled = row.trashed;
    favorite.onclick = () => organize(row, 'favorite', !row.favorite);
    const details = document.createElement('div');
    details.className = 'library-details';
    const meta = document.createElement('small');
    meta.textContent = (selected ? (t('Current ·') + ' ') : '') + t(row.count === 1 ? '{0} frame' : '{0} frames', row.count);
    const date = new Date(row.modified);
    if (Number.isFinite(date.getTime())) {
      const modified = document.createElement('time');
      modified.dateTime = date.toISOString();
      modified.textContent = displayDate().format(date);
      meta.append(modified);
    }
    details.append(heading);
    if (row.folder) {
      const tag = document.createElement('span');
      tag.className = 'library-folder-tag';
      tag.innerHTML = folderIcon;
      tag.append(row.folder);
      details.append(tag);
    }
    details.append(meta);
    const controls = document.createElement('div');
    controls.className = 'library-actions';
    for (const label of row.trashed ? ['Restore', 'Delete'] : ['Open', 'Move', 'Rename', 'Duplicate', 'Trash']) {
      const button = document.createElement('button');
      button.dataset.action = label.toLowerCase();
      if (label === 'Trash' || label === 'Duplicate') {
        const icon = label === 'Trash' ? 'trash' : 'copy';
        button.innerHTML = '<svg aria-hidden="true" class="icon"><use href="#i-' + icon + '"/></svg>';
        button.title = label === 'Trash' ? t('Move to Trash') : t('Duplicate deck');
        button.setAttribute('aria-label', t(label));
      } else {
        button.textContent = label === 'Delete' ? t('Delete permanently') : t(label);
      }
      button.onclick = () => {
        if (label === 'Rename' || label === 'Move') editCard(card, row, button, label === 'Move');
        else if (label === 'Delete') confirmDeletion(card, row, button);
        else act(row, label);
      };
      controls.append(button);
    }
    card.append(favorite, details, controls);
    return card;
  }

  function emptyState(filtering) {
    const empty = document.createElement('div');
    empty.className = 'library-empty';
    empty.innerHTML = (!filtering && view === 'favorites' ? star : folderIcon) + '<strong></strong><p></p>';
    const [title, help] = filtering ? [t('No matching decks'), t('Try another title or look in all folders.')]
      : view === 'trash' ? [t('Trash is empty.'), t('Decks you move to Trash can be restored here.')]
        : [t('No favorites yet'), t('Use the star beside a deck to keep it here.')];
    empty.querySelector('strong').textContent = title;
    empty.querySelector('p').textContent = help;
    const button = document.createElement('button');
    button.textContent = filtering ? t('Clear filters') : t('View decks');
    button.onclick = () => {
      if (!filtering) view = 'decks';
      resetFilters();
      render();
      search.focus();
    };
    empty.append(button);
    return empty;
  }

  function render() {
    const query = normalized(search.value);
    const visible = rows.filter(row => {
      if (!!row.trashed !== (view === 'trash') || (view === 'favorites' && !row.favorite)) return false;
      if (folder.value !== 'all' && folder.value !== folderValue(row.folder)) return false;
      return !query || normalized(deckName(row)).includes(query);
    }).sort(sorts[sort.value]);
    for (const tab of views) tab.setAttribute('aria-pressed', String(tab.dataset.view === view));
    dialog.querySelector('#library-count').textContent = t(visible.length === 1 ? '{0} deck' : '{0} decks', visible.length);
    showRecovery();
    if (visible.length) list.replaceChildren(...visible.map(projectCard));
    else list.replaceChildren(emptyState(query || folder.value !== 'all'));
  }

  async function refresh() {
    rows = await transaction(db, ({ projects }) => request(projects.getAll()), 'readonly');
    folders = [...new Set(rows.map(row => row.folder).filter(Boolean))].sort(byTitle.compare);
    const previous = folder.value;
    folder.replaceChildren(new Option(t('All folders'), 'all'), ...folderOptions());
    folder.value = previous;
    if (folder.selectedIndex < 0) folder.value = 'all';
    render();
  }

  function resetFilters() {
    search.value = '';
    folder.value = 'all';
    list.scrollTop = 0;
  }

  recover.onclick = () => {
    if (!unsaved) return;
    const deck = JSON.parse(unsaved);
    deck.title = deck.title.slice(0, 155) + ' copy';
    newProject(deck, true);
  };
  dialog.querySelector('#library-download').onclick = () => {
    if (unsaved) download(unsaved, 'orbit-unsaved.orbit');
  };
  if (hasFallback) {
    const panel = dialog.querySelector('#library-fallback');
    panel.hidden = false;
    const title = panel.querySelector('strong');
    title.textContent = title.title = deckName(initialDeck);
    panel.querySelector('#fallback-download').onclick = () => {
      download(JSON.stringify(initialDeck), 'orbit-recovery.orbit');
    };
    panel.querySelector('#fallback-recover').onclick = () => queue(async () => {
      requireSaved();
      const entry = await transaction(db, async ({ settings, write, activate }) => {
        // Claim and copy in one transaction. Two tabs can offer the same
        // fallback, and a later outage may have replaced it in the meantime.
        if (await request(settings.get('restoredFallback')) === fallbackId) return;
        if (JSON.parse(localStorage.getItem(STORAGE_KEY))?.fallbackId !== fallbackId) {
          throw new Error(t('The backup changed in another tab. Reload to see the latest version.'));
        }
        await request(settings.put(fallbackId, 'restoredFallback'));
        return activate(await write(initialDeck));
      });
      panel.hidden = true;
      if (entry) switchTo(entry);
      else await refresh();
    }, { panelOnly: true });
  }
  for (const tab of views) tab.onclick = () => {
    view = tab.dataset.view;
    resetFilters();
    queue(refresh);
  };
  dialog.querySelector('#library-new').onclick = () => newProject(createBlankDeck());
  search.oninput = folder.onchange = sort.onchange = () => {
    list.scrollTop = 0;
    render();
  };
  dialog.onkeydown = event => {
    if (event.isComposing) return;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'f') {
      event.preventDefault();
      search.focus();
      search.select();
    } else if (event.key === 'Escape') {
      const cancel = list.querySelector('[data-action=cancel]');
      if (cancel) {
        event.preventDefault();
        cancel.click();
      } else if (search.value) {
        event.preventDefault();
        search.value = '';
        render();
        search.focus();
      }
    } else if (event.target === search && ['Enter', 'ArrowDown'].includes(event.key)) {
      event.preventDefault();
      const first = list.querySelector('[data-action=open], [data-action=restore]');
      if (event.key === 'Enter' && view !== 'trash') first?.click();
      else first?.focus();
    }
  };

  function showRecovery() {
    message.textContent = unsaved ? (saveFailure || t('Your latest changes are unsaved.')) : '';
    recover.parentElement.hidden = !unsaved;
  }

  function open() {
    view = 'decks';
    resetFilters();
    list.replaceChildren();
    showRecovery(); // Remain able to download even if the storage read itself fails.
    dialog.showModal();
    showSpace();
    if (matchMedia('(pointer: fine)').matches) search.focus();
    return queue(refresh);
  }
  // Serialize actions with autosaves and deck switches. Keep any panel
  // error local instead of marking an otherwise saved project as unsaved.
  function versionAction(work) {
    const target = active;
    const result = pending.then(async () => {
      if (target !== active) throw new Error(t('You switched decks. Open version history again.'));
      try {
        return await work(target);
      } catch (error) {
        if (error.name === 'QuotaExceededError') {
          throw new Error(t('Storage is full. Download a copy or remove versions to make room.'));
        }
        throw error;
      }
    });
    pending = result.catch(() => {});
    return result;
  }

  function requireSaved() {
    if (unsaved) throw new Error(t('Save your unsaved changes as a copy from the deck library first.'));
  }

  const versions = {
    list: () => versionAction(target => transaction(db, tx => listVersions(tx, target.id), 'readonly')),
    save: label => versionAction(target => {
      requireSaved();
      return archive.save(target, label || '');
    }),
    remove: key => versionAction(target => transaction(db, tx => removeVersion(tx, target.id, key))),
    download: key => versionAction(async target => {
      const { row, json } = await transaction(db, tx => versionData(tx, target.id, key), 'readonly');
      const name = (row.label || row.title).replace(/[^\p{L}\p{N}-]+/gu, '-').slice(0, 100);
      download(json, (name || 'Orbit') + '-v' + row.revision + '.orbit');
    }),
    copy: key => versionAction(async target => {
      requireSaved();
      const entry = await transaction(db, async tx => {
        const owner = await request(tx.projects.get(target.id));
        if (!owner || owner.trashed) throw new Error(t('Restore this deck from Trash before opening a copy.'));
        const { json } = await versionData(tx, target.id, key);
        const snapshot = parseDeck(json);
        snapshot.title = snapshot.title.slice(0, 149) + ' (restored)';
        return tx.activate(await tx.write(snapshot, { folder: owner.folder }));
      });
      switchTo(entry);
    }),
  };
  return { open, save, current, newProject, versions, firstProject, hasFallback, projectId: () => projectKey(active.id) };
}
