import test from 'node:test';
import assert from 'node:assert/strict';
import { starterDeck } from '../../web/ui/templates.js';
import { parseDeck } from '../../web/core/model.js';
import { storySteps, viewForStop } from '../../web/core/story.js';

test('the editable water cycle lesson has a linked map, six cues and two deliberate detail stops',()=>{
  const deck = starterDeck('water-cycle');
  const stops = storySteps(deck);
  assert.deepEqual(parseDeck(JSON.stringify(deck)),deck);
  assert.equal(deck.frames.length,7);
  assert.deepEqual(stops.map(stop=>stop.target.type),
    ['frame','frame','frame','region','frame','frame','region','frame','frame']);
  assert.ok(stops.every(stop=>viewForStop(deck,stop)));
  assert.equal(stops.filter(stop=>stop.notes?.trim()).length,6);
  assert.deepEqual(new Set(deck.frames[0].items.map(item=>item.jumpId).filter(Boolean)),
    new Set([1,3,4,6,7,8].map(i=>stops[i].id)));
  assert.ok(deck.frames.every(frame=>frame.items.every(item=>!item.src)));
  assert.notEqual(starterDeck('water-cycle').frames[0].id,deck.frames[0].id);
});
