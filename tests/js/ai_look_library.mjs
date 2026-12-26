import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lookLibrary } from '../../web/ai/ai-look-library.js';

const key = 'orbit.ai.looks';
const look = {direction:'gallery', theme:'Midnight', pace:'auto', presentationStyle:'auto', motion:'None', variation:0};

function local() {
  const values = new Map();
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key),
  };
}

test('saving stores only look settings and a derived ID, independently of history', () => {
  const storage = local(), library = lookLibrary(storage);
  storage.setItem('orbit.ai.history', 'history');
  assert.deepEqual(library.list(), []);
  assert.equal(storage.getItem(key), null);
  const row = library.save({...look, id:'private', name:'private', text:'private', prompt:'private',
    model:'private', notes:'private', images:['private'], narrative:'pitch', density:'minimal', token:'private'});
  assert.deepEqual(row, {id:row.id, ...look});
  assert.equal(typeof row.id, 'string');
  assert.doesNotMatch(storage.getItem(key), /private/);
  assert.deepEqual(JSON.parse(storage.getItem(key)), [row]);
  library.list()[0].theme = 'Studio';
  assert.deepEqual(lookLibrary(storage).list(), [row]);
  library.clear();
  assert.equal(storage.getItem(key), null);
  assert.equal(storage.getItem('orbit.ai.history'), 'history');
});

test('each setting distinguishes looks and a repeat save promotes the same ID across tabs', () => {
  const storage = local(), first = lookLibrary(storage), second = lookLibrary(storage);
  const row = first.save(look);
  for (const change of [{direction:'blueprint'}, {theme:'Studio'}, {pace:'brisk'}, {presentationStyle:'zoom'},
    {motion:'Cinematic'}, {variation:65535}]) second.save({...look, ...change});
  assert.equal(first.list().length, 7);
  assert.deepEqual(first.save({...look, text:'different'}), row);
  assert.deepEqual(second.list()[0], row);
  assert.equal(second.list().length, 7);
  assert.equal(second.remove(row.id), true);
  assert.equal(first.remove(row.id), false);
  assert.equal(first.list().length, 6);
  second.clear();
  assert.deepEqual(first.list(), []);
  first.save(look);
  assert.equal(second.remove(row.id), true);
  assert.equal(storage.getItem(key), null);
});

test('only the twelve most recently saved looks survive both writes and reloads', () => {
  const storage = local(), library = lookLibrary(storage);
  const rows = Array.from({length:15}, (_,variation) =>
    library.save({...look, variation, pace:'slow', presentationStyle:'slides', motion:'Subtle'})).reverse();
  assert.deepEqual(JSON.parse(storage.getItem(key)), rows.slice(0,12));
  storage.setItem(key, JSON.stringify(rows));
  assert.deepEqual(library.list(), rows.slice(0,12));
});

test('rejects unknown, unresolved, missing and incorrectly typed settings', () => {
  const storage = local(), library = lookLibrary(storage);
  for (const field of Object.keys(look)) {
    for (const value of [undefined, null, [look[field]], 'constructor', '__proto__', 'private']) {
      assert.throws(() => library.save({...look, [field]:value}), TypeError);
    }
  }
  for (const change of [{direction:'auto'}, {theme:'auto'}, {motion:'auto'}, {pace:'fast'},
    {presentationStyle:'map'}, ...[-1,65536,1.5,NaN,Infinity,'0'].map(variation => ({variation}))]) {
    assert.throws(() => library.save({...look, ...change}), TypeError);
  }
  assert.equal(storage.getItem(key), null);
});

test('rechecks stored values, ignores corrupt data and never rewrites extras', () => {
  const storage = local(), library = lookLibrary(storage);
  for (const raw of ['{','null','{}','[null,1,{}]']) {
    storage.setItem(key, raw);
    assert.deepEqual(library.list(), []);
    assert.equal(storage.getItem(key), raw);
  }
  const row = library.save(look);
  storage.setItem(key, JSON.stringify([{...row, id:'private'}, {...row, theme:'private'},
    {...row, model:'private'}, row, {...row, variation:1}]));
  assert.deepEqual(library.list(), [row]);
  library.save({...look, theme:'Plum'});
  assert.doesNotMatch(storage.getItem(key), /private/);
});

test('blocked reads and quota failures surface without reporting unsaved changes', () => {
  const storage = local(), library = lookLibrary(storage);
  const row = library.save(look);
  library.save({...look, variation:1});
  const before = library.list();
  const denied = new DOMException('Denied', 'SecurityError');
  const quota = new DOMException('Full', 'QuotaExceededError');
  const blocked = lookLibrary({...storage, getItem() { throw denied; }});
  assert.throws(() => blocked.list(), denied);
  assert.throws(() => blocked.save(look), denied);
  assert.throws(() => blocked.remove(row.id), denied);
  const full = lookLibrary({...storage, setItem() { throw quota; }, removeItem() { throw denied; }});
  assert.throws(() => full.save(look), quota);
  assert.throws(() => full.remove(row.id), quota);
  assert.throws(() => full.clear(), denied);
  assert.deepEqual(full.list(), before);
});

test('opening the library does not touch localStorage if the browser blocks access', () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const denied = new DOMException('Denied', 'SecurityError');
  Object.defineProperty(globalThis, 'localStorage', {configurable:true, get() { throw denied; }});
  try {
    const library = lookLibrary();
    assert.throws(() => library.list(), denied);
    assert.throws(() => library.save(look), denied);
    assert.throws(() => library.clear(), denied);
  } finally {
    if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor);
    else delete globalThis.localStorage;
  }
});
