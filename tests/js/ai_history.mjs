import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHistory } from '../../web/ai/ai-history.js';

function local() {
  const values = new Map();
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key),
    contents: () => [...values.values()].join(''),
  };
}
const draft = { task:'draft', text:'  A rooftop garden  ', language:'fr', count:8, style:'Persuasive',
  provider:'cloud', model:'openai/gpt-4.1-mini' };
const ask = { task:'ask', text:'How do I add an image?' };

test('saving requires explicit opt-in even when earlier versions saved prompts', () => {
  const storage = local(), history = createHistory({ storage });
  assert.equal(history.enabled, false);
  assert.equal(history.save(draft), false);
  assert.equal(storage.contents(), '');
  const old = [{ ...ask, id:'1-0', at:1, pinned:true }, { ...draft, id:'2-0', at:2 }];
  storage.setItem('orbit.ai.history', JSON.stringify(old));
  for (const paused of ['0', '1']) {
    storage.setItem('orbit.ai.history.paused', paused);
    assert.equal(history.enabled, false);
    assert.equal(history.save(ask), false);
    assert.equal(storage.getItem('orbit.ai.history'), JSON.stringify(old));
  }
  assert.equal(history.list().length, 2);
  assert.ok(history.remove('2-0'));
  assert.equal(createHistory({ storage }).list()[0].text, ask.text);
  history.clear();
  assert.equal(storage.getItem('orbit.ai.history'), null);
  assert.equal(history.enabled, false);
});

test('only author text and allowlisted settings survive reload and search', () => {
  const storage = local(), history = createHistory({ storage, now:() => 100 });
  history.setEnabled(true);
  assert.equal(history.persistent, true);
  assert.equal(history.enabled, true);
  assert.ok(history.save({ ...draft, id:'private', pinned:true, at:1, key:'private', endpoint:'private',
    baseURL:'private', frames:['private'], deck:{ title:'private' }, table:['private'], answer:'private', prompt:'private' }));
  assert.ok(!storage.contents().includes('private'));
  const [row] = createHistory({ storage }).list('  ROOFtop ');
  assert.deepEqual(row, { ...draft, text:draft.text.trim(), id:row.id, at:100, pinned:false, minutes:5, action:'', target:'' });
  row.text = 'changed';
  assert.equal(history.list('changed').length, 0);
  assert.equal(history.list('openai').length, 1);
});

test('distinct draft lengths survive reload and invalid counts fall back to five', () => {
  const storage = local(), history = createHistory({ storage });
  history.setEnabled(true);
  const counts = [3, 4, 5, 6, 7, 8];
  for (const count of counts) history.save({ ...draft, count });
  assert.deepEqual(createHistory({ storage }).list().map(row => row.count).sort(), counts);
  for (const count of [2, 4.5, 9, '6']) {
    history.save({ ...draft, text:'Invalid count', count });
    assert.equal(createHistory({ storage }).list('Invalid count')[0].count, 5);
  }
});

test('pinned items lead, repeat runs retain their pin and distinct settings survive', () => {
  let time = 0;
  const history = createHistory({ storage:local(), now:() => ++time });
  history.setEnabled(true);
  history.save(draft);
  const id = history.list()[0].id;
  history.save(ask);
  assert.equal(history.list()[0].task, 'ask');
  assert.ok(history.pin(id));
  assert.equal(history.list()[0].id, id);
  history.save({ ...draft, model:'llama3.2:3b', provider:'custom' });
  assert.equal(history.list().length, 2);
  assert.equal(history.list()[0].pinned, true);
  assert.equal(history.list()[0].model, 'llama3.2:3b');
  history.save({ ...draft, count:3 });
  assert.ok(history.pin(id));
  assert.equal(history.list()[0].count, 3);
  assert.ok(history.remove(id));
  assert.equal(history.remove(id), false);
  assert.equal(history.pin(id), false);
});

test('40 total including up to ten pins, even for simultaneous timestamps', () => {
  const storage = local(), history = createHistory({ storage, now:() => 1 });
  history.setEnabled(true);
  for (let i = 0; i < 50; i++) {
    history.save({ task:'ask', text:'Question ' + i });
    if (i <= 10) assert.equal(history.pin(history.list('Question ' + i)[0].id), i < 10);
  }
  const rows = createHistory({ storage }).list();
  assert.equal(rows.length, 40);
  assert.equal(new Set(rows.map(row => row.id)).size, 40);
  assert.equal(rows.filter(row => row.pinned).length, 10);
  assert.equal(rows[10].text, 'Question 49');
  assert.equal(rows.at(-1).text, 'Question 20');
});

test('other tabs see additions, pin changes, pause, clear including pins and resume', () => {
  const storage = local(), first = createHistory({ storage }), second = createHistory({ storage });
  first.setEnabled(true);
  first.save(draft);
  second.save(ask);
  first.pin(first.list()[0].id);
  assert.equal(second.list()[0].pinned, true);
  second.setEnabled(false);
  assert.equal(first.enabled, false);
  assert.equal(first.save(ask), false);
  assert.equal(first.list().length, 2);
  first.clear();
  assert.deepEqual(second.list(), []);
  assert.equal(createHistory({ storage }).enabled, false);
  second.setEnabled(true);
  assert.equal(storage.getItem('orbit.ai.history'), null);
  assert.equal(createHistory({ storage }).enabled, true);
  assert.ok(first.save(ask));
});

test('preserves task-specific options and rejects invalid instructions and suspicious text', () => {
  const storage = local(), history = createHistory({ storage });
  history.setEnabled(true);
  for (const data of [
    { task:'route', minutes:1 }, { task:'route', minutes:10 }, { task:'rewrite', style:'Expand' },
    { task:'revise', action:'translate', target:'Português (Brasil)' },
    ...['improve','shorten','custom'].map(action => ({ task:'revise', action })),
  ]) {
    assert.ok(history.save({ ...draft, ...data }));
    for (const [k,v] of Object.entries(data)) assert.equal(history.list()[0][k], v);
  }
  for (const text of ['', ' ', null, {}, 'x'.repeat(2001), 'sk-or-v1-hidden', 'Bearer sample', 'key=hidden',
    'API_KEY: hidden', 'OPENAI_API_KEY=hidden', 'https://hidden.net/api', '-----BEGIN PRIVATE KEY-----', 'ghp_hidden']) {
    assert.equal(history.save({ ...draft, text }), false);
  }
  for (const entry of [null, { task:'unknown' }, { ...draft, task:'revise', action:'bad' },
    { ...draft, task:'revise', action:'translate', target:'https://hidden.net' }]) assert.equal(history.save(entry), false);
  history.save({ ...ask, provider:'hidden', model:'sk-hidden' });
  assert.equal(history.list()[0].model, '');
  assert.ok(!storage.contents().includes('hidden'));
});

test('corrupt data is ignored and stored fields are checked again', () => {
  const storage = local(), history = createHistory({ storage });
  history.setEnabled(true);
  for (const raw of ['{', '{}', 'null', '[null, 1, {}, ""]']) {
    storage.setItem('orbit.ai.history', raw);
    assert.deepEqual(history.list(), []);
  }
  history.save(draft);
  const [row] = history.list();
  storage.setItem('orbit.ai.history', JSON.stringify([{ ...row, secret:'private' }, row,
    { ...row, id:'1-0', text:'sk-private' }, { ...row, id:'2-0', at:'private' }]));
  assert.deepEqual(history.list(), [row]);
  history.save(ask);
  assert.ok(!storage.contents().includes('private'));
});

test('storage unavailable or full leaves a usable in-memory history', () => {
  const fail = () => { throw Error('unavailable'); };
  for (const storage of [null, { getItem:fail, setItem:fail, removeItem:fail }, { ...local(), setItem:fail }]) {
    const history = createHistory({ storage });
    assert.equal(history.enabled, false);
    assert.equal(history.save(draft), false);
    history.setEnabled(true);
    assert.ok(history.save(draft));
    assert.equal(history.persistent, false);
    assert.equal(history.list().length, 1);
    history.setEnabled(false);
    assert.equal(history.save(ask), false);
    history.clear();
    assert.deepEqual(history.list(), []);
  }
});

test('denied reads cannot overwrite another tab’s history or pause setting', () => {
  const storage = local(), first = createHistory({ storage });
  first.setEnabled(true);
  first.save(draft);
  first.setEnabled(false);
  const before = storage.contents();
  const blocked = createHistory({ storage:{ ...storage, getItem() { throw Error('denied'); } } });
  blocked.setEnabled(true);
  blocked.save(ask);
  blocked.clear();
  assert.equal(blocked.persistent, false);
  assert.equal(storage.contents(), before);
});
