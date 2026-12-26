import assert from 'node:assert/strict';
import test from 'node:test';
import { headingObjects, headingId, createSampleDeck, newEffect, newFrame, newStop, parseDeck } from '../../web/core/model.js';
import { duplicateFrames } from '../../web/canvas/frameset.js';
import { timelineForStop } from '../../web/core/animation.js';

test('built-in roles stay separate from ordinary items and retain their cue on refill', () => {
  const deck = createSampleDeck(), frame = deck.frames[0], visit = deck.story[0];
  const headings = headingObjects(frame);
  assert.deepEqual(headings.map(h => h.role), ['kicker', 'title', 'subtitle']);
  assert.equal(new Set(headings.map(h => h.id)).size, 3);
  assert.deepEqual(headingObjects(newFrame({ free:true })), []);
  const id = headingId(frame, 'title');
  visit.effects = [newEffect(id, 'fade-in')];
  visit.visibility = [{itemId:id, visible:false}];
  const repeated = newStop(visit.target);
  deck.story.push(repeated);
  frame.title = '';
  assert.equal(timelineForStop(deck, visit).cues.length, 0);
  frame.title = 'New title';
  assert.equal(timelineForStop(deck, visit).initial.get(id), false);
  assert.equal(timelineForStop(deck, repeated).initial.has(id), false);
  const [copy] = duplicateFrames(deck, [frame]);
  const clone = deck.story.find(stop => stop.target.frameId === copy.id && stop.effects.length);
  const copiedId = headingId(copy, 'title');
  assert.notEqual(copiedId, id);
  assert.equal(clone.effects[0].itemId, copiedId);
  assert.equal(clone.visibility[0].itemId, copiedId);
  assert.deepEqual(parseDeck(JSON.stringify(deck)), deck);
});

test('legacy IDs keep priority, including collisions and maximum-length frame IDs', () => {
  const deck = createSampleDeck();
  const frame = deck.frames[0], collision = headingId(frame, 'title');
  frame.items = [{type:'shape', id:collision}];
  deck.story[0].effects = [newEffect(collision, 'fade-in')];
  deck.frames.push({ id:'f'.repeat(128), title:'Long ID', items:[] });
  const loaded = parseDeck(JSON.stringify(deck));
  assert.equal(loaded.frames[0].items[0].id, collision);
  assert.notEqual(headingId(loaded.frames[0], 'title'), collision);
  assert.equal(timelineForStop(loaded, loaded.story[0]).initial.get(collision), false);
  const ids = loaded.frames.flatMap(frame => headingObjects(frame).map(h => h.id));
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.every(id => /^[a-z\d_-]{1,128}$/i.test(id)));
  assert.deepEqual(parseDeck(JSON.stringify(loaded)), loaded);
});
