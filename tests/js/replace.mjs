import test from 'node:test';
import assert from 'node:assert/strict';
import { createBlankDeck, createHistory, newFrame, newItem, newSection, newStop, parseDeck } from '../../web/core/model.js';
import { chartItems } from '../../web/canvas/charts.js';
import { planRoute } from '../../web/story/routes.js';
import { phrasePattern, phraseMatches, projectFields, projectMatches, planReplacements } from '../../web/core/replace.js';

const find = (deck, query) => [...projectMatches(projectFields(deck), query)];
const hits = (text, query) => [...phraseMatches(text, phrasePattern(query))].map(({start, end}) => text.slice(start, end));
const restore = deck => parseDeck(JSON.stringify(deck));

function project() {
  const deck = createBlankDeck();
  const frame = newFrame({title:'12 400', subtitle:'10 000'});
  const section = newSection('Chapter');
  section.children.push(newStop({type:'frame', frameId:frame.id}, {notes:'Private 12\u00a0000'}));
  deck.story.push(section);
  deck.frames.push(frame);
  return deck;
}

function linkedDeck() {
  const deck = project();
  const rows = [{label:'A', value:10000}, {label:'B', value:12000}];
  for (const type of ['bar', 'table']) {
    const frame = newFrame();
    frame.items = chartItems({type, title:'Series ' + type, color:'#345699', rows, header:type === 'bar'});
    deck.frames.push(frame);
  }
  deck.frames[2].items[0].dataId = deck.frames[1].items[0].id;
  return deck;
}

test('whole numbers, thousands spaces, decimal delimiters and literal phrases', () => {
  const forms = ['12 000','12000','12\u00a0000','12\u202f000','12\u2009000'];
  const sample = '🔎 ' + forms.join(' and ') + ' 12 400 10 000 112000 120001 12 000,5 12 000 000';
  for (const term of forms) assert.deepEqual(hits(sample, term), forms);
  assert.deepEqual(hits('12 400 and 10 000', '12 000'), []);
  assert.deepEqual(hits('20.5, 2,5 and 2.5 / 2', '2,5'), ['2,5','2.5']);
  assert.deepEqual(hits('9,12 Mio. € und 2 400', '12 400'), []);
  assert.deepEqual(hits('A+B (C) $2', 'a+b (c)'), ['A+B (C)']);
  assert.deepEqual(hits('12 000', '   '), []);
  const deck = project();
  assert.deepEqual(find(deck,'12 000').map(m=>m.field.kind), ['note']);
});

test('each occurrence can be selected independently and rich text follows edits', () => {
  const deck = project(), frame = deck.frames[0];
  const text = '✦ old + old + old';
  frame.items.push(newItem('text',{text, runs:[{start:2,end:5,bold:true},{start:14,end:17,italic:true}]}));
  const results = find(deck, 'old');
  assert.equal(results.length, 3);
  const next = planReplacements(deck,[results[2],results[0]],'$&new');
  assert.equal(frame.items[0].text, text);
  const item = restore(next).frames[0].items[0];
  assert.equal(item.text, '✦ $&new + old + $&new');
  assert.deepEqual(item.runs, [{start:2,end:7,bold:true},{start:16,end:21,italic:true}]);
});

test('protect numbering and generated headings while matching real values in captions', () => {
  const deck = project(), frame = deck.frames[0];
  frame.eyebrow = frame.generatedEyebrow = '42 · AUTOMATIC';
  frame.items.push(newItem('text',{text:'42',layoutRole:'number'}));
  frame.items.push(newItem('text',{text:'42    /    PROJECT'}));
  frame.items.push(newItem('text',{text:'PROJECT    42  ·  50'}));
  frame.items.push(newItem('text',{text:'42 · 42 trees',layoutRole:'number'}));
  frame.items.push(newItem('text',{text:'42. Example\n42) More'}));
  const matches = find(deck, '42');
  assert.equal(matches.length, 1);
  const next = planReplacements(deck, matches, '43');
  assert.equal(next.frames[0].items[3].text,'42 · 43 trees');
  assert.equal(find(deck,'automatic').length,0);
  assert.equal(find(deck,'1').length,0);
});

test('shared artwork and every route use a single undoable replacement plan', () => {
  const deck = project();
  const frame = deck.frames[0];
  frame.title = '12000';
  frame.items.push(newItem('text',{text:'12 000 visitors'}));
  Object.assign(deck, planRoute(deck, 'copy', 'Second'));
  const original = structuredClone(deck);
  const matches = find(deck,'12 000');
  assert.deepEqual(matches.map(m => m.field.kind),['title','text','note','note']);
  const history = createHistory();
  const next = planReplacements(deck,matches,'12 500');
  history.record(deck);
  assert.deepEqual(history.undo(next),original);
  assert.equal(history.canUndo,false);
  const imported = restore(next);
  assert.equal(find(imported,'12 000').length,0);
  assert.equal(find(imported,'12 500').length,4);
  assert.equal(imported.story[0].children[0].notes,'Private 12 500');
});

test('linked table and chart share one source match and preserve links, headings and artwork IDs', () => {
  const deck = linkedDeck();
  const matches = find(deck,'12 000');
  assert.deepEqual(matches.map(m => m.field.kind), ['note','cell']);
  const next = restore(planReplacements(deck, [matches[1]], '12 400'));
  for (const i of [1,2]) {
    const {items} = next.frames[i];
    assert.equal(items[0].chartData.cells[1][1],'12400');
    assert.equal(items[0].chartData.header,i === 1);
    assert.equal(items.find(item => item.id.startsWith('plot-value1-')).text,'12400');
    assert.deepEqual(items.map(item => item.id), deck.frames[i].items.map(item => item.id));
  }
  assert.equal(next.frames[2].items[0].dataId,next.frames[1].items[0].id);
  assert.deepEqual(find(next,'12000').map(m => m.field.kind),['note']);
  assert.deepEqual(find(next,'12400').map(m => m.field.kind),['title','cell']);
});

test('reject invalid, locked, overlong or stale edits before mutating any value', () => {
  const deck = linkedDeck();
  const before = structuredClone(deck);
  assert.throws(() => planReplacements(deck,find(deck,'12000'),'not a number'));
  assert.deepEqual(deck,before);
  deck.frames[2].items[0].locked = true;
  const matches = find(deck,'12000');
  assert.equal(matches[1].field.locked, true);
  assert.throws(() => planReplacements(deck,matches,'13000'));
  assert.equal(deck.story[0].children[0].notes, before.story[0].children[0].notes);
  assert.throws(() => planReplacements(deck,find(deck,'12400'),'x'.repeat(161)));
  const stale = find(deck,'12400');
  deck.frames[0].title = 'Elsewhere';
  assert.throws(() => planReplacements(deck,stale,'13000'));
});
