import assert from 'node:assert/strict';
import { parseDeck } from '../../web/core/model.js';
import { planRoute } from '../../web/story/routes.js';
import { mergeDecks } from '../../web/files/sharing.js';

const base = parseDeck(JSON.stringify({
  version:8, title:'Deck', frames:[{id:'one',title:'Intro',items:[{id:'label',type:'text',text:'Hi',jumpId:'start'}]}],
  story:[{type:'stop',id:'start',target:{type:'frame',frameId:'one'},notes:'briefing'}],
}));
const left = {...base, ...planRoute(base,'copy','Workshop')};
const right = {...base, ...planRoute(base,'copy','Classroom')};
left.frames[0].title = 'My slide';
right.title = 'New title';
for (const other of [right, {...base, story:[{...base.story[0],notes:'Changed'}]}]) {
  const match = mergeDecks(base, left, other);
  assert.equal(match.conflicts, 1);
  assert.deepEqual(match.deck.story, other.story);
  assert.equal(match.deck.activeRouteId, other.activeRouteId);
  assert.equal(match.deck.frames[0].items[0].jumpId, other.story[0].id);
  assert.equal(match.deck.frames[0].title, 'My slide');
  const resolved = mergeDecks(base, left, other, new Map([[match.fields[0].key,'local']]));
  assert.equal(resolved.deck.activeRouteId, left.activeRouteId);
  assert.equal(resolved.deck.frames[0].items[0].jumpId, left.story[0].id);
  assert.equal(resolved.deck.title, other.title);
}
const deleted = structuredClone(base);
deleted.frames[0].items = [];
const changed = structuredClone(base);
changed.frames[0].items[0].text = 'Changed item';
const problem = mergeDecks(base,changed,deleted);
assert.equal(problem.conflicts,1);
assert.deepEqual(problem.deck.frames[0].items,[]);
const resolved = mergeDecks(base, changed, deleted, new Map([[problem.fields[0].key,'local']]));
assert.equal(resolved.deck.frames[0].items[0].text,'Changed item');
console.log('PASS Resolve simultaneous routes, visit changes and edit versus removal');
