import { createBlankDeck, parseDeck } from './model.js';

function request(operation) {
  return new Promise((resolve, reject) => {
    operation.onsuccess = () => resolve(operation.result);
    operation.onerror = () => reject(operation.error);
  });
}

async function database() {
  const opening = indexedDB.open('orbit.library', 1);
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
    tx.onabort = () => reject(tx.error ?? new Error('Library transaction cancelled.'));
  });
  const projects = tx.objectStore('projects');
  const decks = tx.objectStore('decks');
  const settings = tx.objectStore('settings');

  async function write(deck, row) {
    return writeSnapshot(JSON.stringify(deck), deck.title, deck.frames.length, row);
  }

  async function writeSnapshot(json, title, count, row) {
    const revision = (row?.revision ?? 0) + 1;
    const id = await request(projects.put({
      ...row, revision, title, count, modified: Date.now(), trashed: false,
    }));
    await request(decks.put(json, id));
    return { id, revision, json };
  }

  async function read(id) {
    const row = await request(projects.get(id));
    if (!row || row.trashed) throw new Error('This deck is in Trash. Restore it to continue.');
    const deck = parseDeck(await request(decks.get(id)));
    return { id, revision: row.revision, json: JSON.stringify(deck) };
  }

  async function activate(entry) {
    await request(settings.put(entry.id, 'active'));
    return entry;
  }

  try {
    const result = await work({ projects, settings, read, write, writeSnapshot, activate });
    await completed;
    return result;
  } catch (error) {
    try { tx.abort(); } catch { /* The failed request may already have aborted it. */ }
    await completed.catch(() => {});
    throw error;
  }
}

function describe(error) {
  if (error.name === 'QuotaExceededError') return 'Browser storage is full. Export your deck to keep your changes.';
  return error.message || 'Storage unavailable. Export your deck to keep your changes.';
}

function libraryDialog() {
  const dialog = document.createElement('dialog');
  dialog.className = 'utility-dialog';
  dialog.id = 'library-dialog';
  dialog.setAttribute('aria-labelledby', 'library-title');
  dialog.innerHTML = `
    <div class="dialog-heading">
      <h2 id="library-title">Your library</h2>
      <button class="icon-button" aria-label="Close library"><svg class="icon"><use href="#i-close"/></svg></button>
    </div>
    <div class="library-bar">
      <button id="library-decks" aria-pressed="true">Decks</button>
      <button id="library-trash" aria-pressed="false">Trash</button>
      <button id="library-new" class="lib-primary">+ New deck</button>
    </div>
    <p class="library-message" role="status"></p>
    <button id="library-recover" hidden>Save as copy</button>
    <div id="library-list"></div>
    <p class="library-note">Saved in this browser. Export a JSON file to keep a backup.</p>`;
  dialog.querySelector('.icon-button').onclick = () => dialog.close();
  document.body.append(dialog);
  return dialog;
}

export async function setupLibrary({ initialDeck, replaceLocal, notify, onError }) {
  const db = await database();
  // A refresh can interrupt the final asynchronous transaction. Only journal
  // in-flight work, in this tab, and never overwrite a newer revision.
  const journal = 'orbit.library.pending';
  let interrupted;
  try {
    const record = JSON.parse(sessionStorage.getItem(journal));
    if (record) interrupted = { ...record, deck: parseDeck(record.json) };
  } catch { /* The library also works with session storage disabled. */ }
  let recovered = false;
  // Read and seed under the same lock so opening two tabs imports the old deck only once.
  let active = await transaction(db, async ({ settings, projects, read, write, activate }) => {
    const id = await request(settings.get('active'));
    if (id === undefined) return activate(await write(initialDeck));
    const current = await read(id);
    if (!interrupted || current.json === interrupted.json) return current;
    const row = await request(projects.get(interrupted.id));
    if (!row || row.trashed) return current;
    if (row.id === id && row.revision === interrupted.revision) {
      return write(interrupted.deck, row);
    }
    if ((await read(row.id)).json !== interrupted.json) {
      await write({ ...interrupted.deck, title: interrupted.deck.title + ' (recovered)' });
      recovered = true;
    }
    return current;
  });
  if (interrupted) {
    try { sessionStorage.removeItem(journal); } catch { /* Unavailable storage */ }
    if (recovered) notify('An interrupted edit was restored as a separate deck in the library.');
  }
  let inFlight;
  window.addEventListener('pagehide', () => {
    if (!inFlight) return;
    const { target, json } = inFlight;
    try {
      sessionStorage.setItem(journal, JSON.stringify({ id: target.id, revision: target.revision, json }));
    } catch { /* Browser storage is limited. The last committed version remains available. */ }
  });
  const current = () => JSON.parse(active.json);
  const dialog = libraryDialog();
  const list = dialog.querySelector('#library-list');
  const message = dialog.querySelector('.library-message');
  const recover = dialog.querySelector('#library-recover');
  let trash = false;
  let unsaved;
  let pending = Promise.resolve();
  function queue(task) {
    pending = pending.then(task).catch(error => {
      message.textContent = describe(error);
      onError(message.textContent);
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
      const next = await transaction(db, async ({ projects, writeSnapshot }) => {
        const row = await request(projects.get(target.id));
        if (!row || row.trashed || row.revision !== target.revision) {
          throw new Error('Another tab changed this deck. Open Library to save your copy.');
        }
        return writeSnapshot(json, title, count, row);
      });
      Object.assign(target, next);
      if (target === active) unsaved = undefined;
      return true;
    }).then(ok => {
      if (ok && inFlight === ticket) inFlight = undefined;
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
    unsaved = undefined;
    replaceLocal(current());
    dialog.close();
    return true;
  }

  function newProject(deck, recovery = false) {
    const snapshot = structuredClone(deck);
    return queue(async () => {
      if (unsaved && !recovery) throw new Error('Open Library and save your changes as a copy first.');
      return switchTo(await transaction(db, async ({ write, activate }) => activate(await write(snapshot))));
    });
  }

  function act(row, operation, title) {
    return queue(async () => {
      if (unsaved) throw new Error('Save your changes as a copy first.');
      const next = await transaction(db, async ({ projects, read, write, activate, settings }) => {
        const latest = await request(projects.get(row.id));
        if (latest?.revision !== row.revision) throw new Error('This deck changed. Reopen the library and try again.');
        if (operation === 'Open') return activate(await read(row.id));
        if (operation === 'Duplicate' || operation === 'Rename') {
          const deck = JSON.parse((await read(row.id)).json);
          if (operation === 'Duplicate') {
            deck.title = deck.title.slice(0, 155) + ' copy';
            return activate(await write(deck));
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
      if (operation === 'Trash') notify('Moved to Trash. Restore it from the library.');
      return true;
    });
  }

  function projectCard(row) {
    const card = document.createElement('article');
    card.className = 'library-card';
    const selected = row.id === active.id && !row.trashed;
    if (selected) card.setAttribute('aria-current', 'true');
    const heading = document.createElement('h3');
    heading.id = 'library-title-' + row.id;
    card.setAttribute('aria-labelledby', heading.id);
    heading.textContent = row.title || 'Untitled presentation';
    const meta = document.createElement('small');
    meta.textContent = [
      selected ? 'Current' : '', row.count + (row.count === 1 ? ' frame' : ' frames'),
      new Date(row.modified).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }),
    ].filter(Boolean).join(' · ');
    const controls = document.createElement('div');
    controls.className = 'library-actions';
    for (const label of trash ? ['Restore'] : ['Open', 'Rename', 'Duplicate', 'Trash']) {
      const button = document.createElement('button');
      button.textContent = label;
      button.dataset.action = label.toLowerCase();
      button.onclick = () => {
        if (label !== 'Rename') return act(row, label);
        const form = document.createElement('form');
        form.innerHTML = '<input aria-label="Deck name" required maxlength="160"><button class="lib-primary">Save</button><button type="button">Cancel</button>';
        const input = form.querySelector('input');
        input.value = row.title;
        form.onsubmit = event => {
          event.preventDefault();
          if (input.value.trim()) act(row, 'Rename', input.value.trim());
        };
        form.lastElementChild.onclick = () => { card.replaceChildren(heading, meta, controls); button.focus(); };
        card.replaceChildren(heading, form);
        input.select();
      };
      controls.append(button);
    }
    card.append(heading, meta, controls);
    return card;
  }

  async function refresh() {
    const rows = await transaction(db, ({ projects }) => request(projects.getAll()), 'readonly');
    const visible = rows.filter(row => row.trashed === trash).sort((a, b) => b.modified - a.modified);
    dialog.querySelector('#library-decks').setAttribute('aria-pressed', !trash);
    dialog.querySelector('#library-trash').setAttribute('aria-pressed', trash);
    message.textContent = unsaved ? 'Your latest changes are unsaved. Save a separate copy before switching decks.'
      : visible.length ? '' : 'Trash is empty.';
    recover.hidden = !unsaved;
    list.replaceChildren(...visible.map(projectCard));
  }

  recover.onclick = () => {
    if (!unsaved) return;
    const deck = JSON.parse(unsaved);
    deck.title = deck.title.slice(0, 155) + ' copy';
    newProject(deck, true);
  };
  dialog.querySelector('#library-decks').onclick = () => { trash = false; queue(refresh); };
  dialog.querySelector('#library-trash').onclick = () => { trash = true; queue(refresh); };
  dialog.querySelector('#library-new').onclick = () => newProject(createBlankDeck());

  function open() {
    trash = false;
    list.replaceChildren();
    dialog.showModal();
    return queue(refresh);
  }
  return { open, save, current, newProject };
}
