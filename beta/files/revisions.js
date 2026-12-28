import { makeId } from '../core/model.js';
import { storySteps } from '../core/story.js';
import { t } from '../i18n/index.js';

// The current project uses a numeric deck key. String keys keep its versions
// separate in the same stores, without an IndexedDB schema upgrade that would
// block older editor tabs. Reading the catalog never loads embedded media.
const interval = 5 * 60 * 1000;
const maxCopies = 12;
const maxBytes = 48 * 1024 * 1024;
const catalogKey = id => 'versions:' + id;
const contentsKey = (id, key) => 'version:' + id + ':' + key;

async function entries(tx, owner) {
  return await tx.request(tx.settings.get(catalogKey(owner))) ?? [];
}

function locate(rows, key) {
  const match = rows.find(row => row.id === key);
  if (!match) throw new Error(t('This version is no longer available. Reopen version history.'));
  return match;
}

// Only automatic copies are reclaimable when the active edit needs space.
// This runs under the same lock as its retry, so another failure rolls back
// the deletions as well. Named versions are never discarded automatically.
export async function reclaimAutomatic(tx, owner) {
  const versions = await entries(tx, owner);
  for (const row of versions) {
    if (row.automatic) await tx.request(tx.decks.delete(contentsKey(owner, row.id)));
  }
  await tx.request(tx.settings.put(versions.filter(row => !row.automatic), catalogKey(owner)));
}

// Delete by exact owner prefix in the project's transaction. This also covers
// orphaned snapshots if a damaged or missing catalog cannot list them.
export async function removeProjectVersions(tx, owner) {
  const keys = IDBKeyRange.bound(contentsKey(owner, ''), contentsKey(owner, '\uffff'));
  await tx.request(tx.decks.delete(keys));
  await tx.request(tx.settings.delete(catalogKey(owner)));
}

export async function versionData(tx, owner, key) {
  const row = locate(await entries(tx, owner), key);
  const json = await tx.request(tx.decks.get(contentsKey(owner, key)));
  if (typeof json !== 'string') throw new Error(t('This version cannot be read. The current deck is unchanged.'));
  return { row, json };
}

export async function removeVersion(tx, owner, key) {
  const rows = await entries(tx, owner);
  locate(rows, key);
  await tx.request(tx.decks.delete(contentsKey(owner, key)));
  await tx.request(tx.settings.put(rows.filter(row => row.id !== key), catalogKey(owner)));
}

export async function listVersions(tx, owner) {
  const row = await tx.request(tx.projects.get(owner));
  if (!row || row.trashed) throw new Error(t('Restore this deck from Trash before opening version history.'));
  return { title: row.title, revision: row.revision, versions: await entries(tx, owner) };
}

async function remember(tx, target, label, automatic) {
  const now = Date.now();
  const { title, revision, versions } = await listVersions(tx, target.id);
  if (!automatic && revision !== target.revision) {
    throw new Error(t('Another tab changed the deck. Reopen it from the library before saving a version.'));
  }
  if (automatic) {
    const newest = versions[0];
    const elapsed = now - (newest?.created ?? 0);
    if (newest && elapsed >= 0 && elapsed < interval) return newest.created + interval;
    if (versions.some(row => row.revision === target.revision)) return now + interval;
  }
  const bytes = new Blob([target.json]).size;
  if (automatic && bytes > maxBytes) return now + interval;
  const snapshot = JSON.parse(target.json);
  const row = {
    id: makeId('snapshot'), created: now, title: automatic ? snapshot.title : title,
    label: label.trim().slice(0, 80), revision: target.revision, automatic, bytes,
    frames: snapshot.frames.filter(frame => !frame.free).length, stops: storySteps(snapshot).length,
  };
  const keep = [row];
  let total = automatic ? bytes : 0;
  let count = automatic ? 1 : 0;
  for (const previous of versions) {
    if (previous.automatic) {
      count++;
      total += previous.bytes;
      if (count > maxCopies || total > maxBytes) {
        await tx.request(tx.decks.delete(contentsKey(target.id, previous.id)));
        continue;
      }
    }
    keep.push(previous);
  }
  await tx.request(tx.decks.put(target.json, contentsKey(target.id, row.id)));
  await tx.request(tx.settings.put(keep, catalogKey(target.id)));
  return now + interval;
}

export function versionStore(transact, notify) {
  const due = new Map();
  let warned = false;
  return {
    async beforeEdit(previous) {
      const now = Date.now();
      const next = due.get(previous.id) ?? 0;
      if (now < next && next - now <= interval) return;
      try {
        due.set(previous.id, await transact(tx => remember(tx, previous, '', true)));
        warned = false;
      } catch {
        // History is best effort. This transaction runs after the main autosave
        // has committed, so storage limits cannot roll an edit back.
        due.set(previous.id, now + interval);
        if (!warned) notify(t('Deck saved. Automatic history is unavailable. Download a local copy.'));
        warned = true;
      }
    },
    async save(target, label) {
      due.set(target.id, await transact(tx => remember(tx, target, label, false)));
    },
  };
}
