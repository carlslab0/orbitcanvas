import test from 'node:test';
import assert from 'node:assert/strict';
import { collectFields, applyFields } from '../../web/ai/ai-fields.js';
import { createSampleDeck, newConnection, newFrame, newItem, newSection, newStop, parseDeck } from '../../web/core/model.js';
import { planRoute } from '../../web/story/routes.js';

function setup() {
  const deck = createSampleDeck();
  const [first, second] = deck.frames;
  first.items.push(
    newItem('text', {text:'Hello world', runs:[{start:0,end:5,bold:true},{start:6,end:11,color:'#112233'}],
      href:'https://example.org/', rotation:8, groupId:'group-1'}),
    newItem('image', {text:'A river at dusk', src:'data:image/png;base64,QQ==', jumpId:deck.story[1].id}),
    newItem('audio', {text:'Bells ringing', src:'data:audio/wav;base64,QQ=='}),
    newItem('video', {text:'Rising sun', src:'data:video/mp4;base64,QQ=='})
  );
  deck.connections.push(newConnection(first.id, second.id, 'Next topic'));
  const section = newSection('Chapter one');
  deck.story[0].notes = 'Private notes';
  deck.story[0].title = 'First visit';
  section.children.push(deck.story.shift(),
    newStop({type:'object', frameId:first.id, itemId:first.items[0].id}, {title:'Detail', notes:'Repeat'}),
    newStop({type:'wide', frameIds:[first.id, second.id]}, {title:'Overview', notes:'Across frames'}));
  deck.story.unshift(section);
  return deck;
}

test('a visit retargeted while revising cannot receive stale notes', () => {
  const deck = setup();
  const fields = collectFields(deck,{notes:true});
  const field = fields.find(f=>f.text === 'Across frames');
  deck.story[0].children[2].target = {type:'canvas'};
  assert.throws(() => applyFields(deck,fields,new Map([[field.id,'New note']])), /changed/);
});

test('collects only meaningful editable fields and does not expose links, media or notes by default', () => {
  const deck = setup();
  const frame = deck.frames[0];
  for (const props of [
    {text:'   '}, {text:'02 • 45%'}, {text:'🌳'}, {text:'١٢'}, {text:'https://example.com/a?b=c'},
    {text:'mail@example.com'}, {text:'www.example.org'}, {text:'example.net/path'},
    {text:'Do not edit', locked:true}, {text:'Q1', groupId:'chart-quarter'},
    {text:'ABC', layoutRole:'number'}, {text:'Add your text'}
  ]) frame.items.push(newItem('text', props));
  const free = newFrame({free:true, title:'Free canvas'});
  free.items.push(newItem('text', {text:'新しいアイデア'}));
  deck.frames.push(free);
  const fields = collectFields(deck);
  assert.deepEqual(fields.map(f => f.id), fields.map((_,i) => String(i+1)));
  assert.deepEqual(fields.filter(f => f.frameId === frame.id).map(f => f.text),
    [frame.title, frame.subtitle, frame.eyebrow, 'Hello world', 'A river at dusk', 'Bells ringing',
      'Rising sun', 'First visit', 'Detail']);
  assert.deepEqual(fields.filter(f => !f.frameId).map(f => f.text),
    [deck.title, 'Next topic', 'Chapter one', 'Overview']);
  assert.deepEqual(fields.filter(f => f.frameId === free.id).map(f => f.text), ['新しいアイデア']);
  assert.doesNotMatch(JSON.stringify(fields), /Private notes|data:image|example.org|data:audio|data:video/);
});

test('scopes frames and their own visits, with independent opt-ins for structure and notes', () => {
  const deck = setup(), frameIds = [deck.frames[0].id];
  assert.deepEqual(collectFields(deck,{frameIds:[]}), []);
  const fields = collectFields(deck,{frameIds,notes:true});
  assert.ok(fields.every(f => f.frameId === frameIds[0]));
  assert.deepEqual(fields.filter(f => f.kind === 'notes').map(f => f.text), ['Private notes', 'Repeat']);
  assert.deepEqual(collectFields(deck,{frameIds,structure:false,notes:true}).map(f => f.kind),
    ['title','subtitle','eyebrow','text','description','description','description','notes','notes']);
});

test('applies only checked fields in a deep copy, preserving links, route data, styles and geometry', () => {
  const deck = setup();
  Object.assign(deck, planRoute(deck, 'copy', 'New story'));
  const original = structuredClone(deck);
  const fields = collectFields(deck, {notes:true});
  const changes = new Map([['Hello world','Bonjour monde'], ['Private notes','Notes privées'],
    ['Next topic','Suite'], ['A river at dusk','Un fleuve au crépuscule'], ['Chapter one','Chapitre un']]);
  const edits = new Map(fields.filter(f => changes.has(f.text)).map(f => [f.id, changes.get(f.text)]));
  const next = applyFields(deck, fields, edits);
  const expected = structuredClone(deck);
  const [text, image] = expected.frames[0].items;
  text.text = 'Bonjour monde';
  text.runs = [{start:0,end:7,bold:true}, {start:8,end:13,color:'#112233'}];
  image.text = 'Un fleuve au crépuscule';
  expected.story[0].title = 'Chapitre un';
  expected.story[0].children[0].notes = 'Notes privées';
  expected.connections[0].label = 'Suite';
  assert.deepEqual(next, expected);
  assert.deepEqual(parseDeck(JSON.stringify(next)), expected);
  assert.notEqual(next.routes[0].story, deck.routes[0].story);
  assert.deepEqual(deck, original);
});

test('keeps moved emphasis on unchanged words and avoids splitting emoji in translations', () => {
  const deck = setup(), item = deck.frames[0].items[0];
  const replace = text => {
    const fields = collectFields(deck);
    return applyFields(deck, fields, new Map([[fields.find(f => f.kind === 'text').id,text]])).frames[0].items[0];
  };
  assert.deepEqual(replace('world • Hello').runs, [{start:0,end:5,color:'#112233'},{start:8,end:13,bold:true}]);
  const [first, last] = replace('こんにちは世界').runs;
  assert.ok(first.bold && first.start === 0 && first.end <= last.start);
  assert.ok(last.color === '#112233' && last.end === 'こんにちは世界'.length);
  item.text = 'ABCDE';
  item.runs = [{start:1,end:3,italic:true}];
  const result = replace('🌍🌍🌍');
  const [{start,end}] = result.runs;
  assert.ok(end > start && start % 2 === 0 && end % 2 === 0);
});

test('rejects invalid and stale edits atomically, including locked or reclassified targets', () => {
  const deck = setup(), fields = collectFields(deck);
  const field = fields.find(f => f.kind === 'text');
  const before = structuredClone(deck);
  for (const value of [' ', 42, null, '<b>markup</b>', '<!DOCTYPE html>', 'text\u0000', 'A\u202eB', 'a'.repeat(field.limit+1)]) {
    assert.throws(() => applyFields(deck, fields, new Map([['1','New name'],[field.id,value]])), /plain text/);
  }
  assert.throws(() => applyFields(deck, fields, new Map([['999','New name']])));
  assert.throws(() => applyFields(deck, fields.concat(field), new Map([[field.id,'New name']])));
  assert.deepEqual(deck,before);
  for (const patch of [{text:'Other'}, {locked:true}, {groupId:'chart-1'}, {id:'replacement'}, {runs:[]}]) {
    const stale = structuredClone(deck);
    Object.assign(stale.frames[0].items[0], patch);
    assert.throws(() => applyFields(stale, fields, new Map([[field.id,'Updated']])), /changed/);
  }
});
