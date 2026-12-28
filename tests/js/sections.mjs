import test from 'node:test';
import assert from 'node:assert/strict';
import { createHistory, createSampleDeck, newEffect, newSection, newStop, parseDeck } from '../../web/core/model.js';
import { storyEntries, storySteps } from '../../web/core/story.js';
import { frameDestination, planSectionMove, sectionCounts } from '../../web/story/sections.js';

function region(n) {
  return newStop({ type: 'region', rect: { x: n * 100, y: 0, w: 200, h: 120 } },
    { title: String(n), notes: 'Note ' + n });
}

test('ten visits move as one undoable command in playback order, preserving all visit data', () => {
  const deck = createSampleDeck();
  const a = newSection('A'), b = newSection('B'), nested = newSection('Nested');
  const more = Array.from({length: 6}, (_, i) => region(i));
  const [first, second, third, fourth] = deck.story;
  first.effects.push(newEffect('label', 'appear', { motion: 'rise', delay: 200 }));
  first.poses = [{ itemId: 'label', dx: 21 }];
  third.notes = 'Personal note';
  nested.children.push(second, third, ...more);
  a.children.push(nested, fourth);
  const existing = region(8);
  b.children.push(existing);
  deck.story = [first, a, b];
  const before = structuredClone(deck);
  const nodes = storySteps(deck).slice(0, 10);
  const plan = planSectionMove(deck, new Set(nodes.map(n => n.id).reverse()), b.id);
  assert.deepEqual(deck, before);
  const history = createHistory();
  history.record(deck);
  plan.apply();
  assert.deepEqual(nested.children, []);
  assert.deepEqual(b.children, [existing, ...nodes]);
  assert.equal(b.children[1], first);
  const restored = history.undo(deck);
  assert.deepEqual(restored, before);
  assert.equal(history.canUndo, false);
  assert.deepEqual(history.redo(restored), deck);
});

test('selection follows the chosen visit, supports repeated additions and allows explicit top level', () => {
  const deck = createSampleDeck();
  const a = newSection('A'), b = newSection('B');
  const first = deck.story[0], second = newStop(first.target);
  a.children.push(first, b);
  b.children.push(second);
  deck.story = [a];
  assert.equal(frameDestination(deck, first.id).section, a);
  assert.equal(frameDestination(deck, second.id).section, b);
  let anchor = b.id;
  for (let i = 0; i < 5; i++) {
    const next = newStop(first.target);
    const dest = frameDestination(deck, anchor);
    assert.deepEqual(dest.expand, [a.id, b.id]);
    dest.siblings.push(next);
    anchor = next.id;
  }
  assert.equal(b.children.length, 6);
  assert.equal(frameDestination(deck, anchor, '').siblings, deck.story);
  assert.equal(frameDestination(deck, anchor, a.id).siblings, a.children);
  assert.equal(frameDestination(deck, 'missing').siblings, deck.story);
  assert.deepEqual([...sectionCounts(storyEntries(deck))], [[a.id, 7], [b.id, 6]]);
});

test('free views form a new section at their original position, including after reimport', () => {
  const deck = createSampleDeck();
  const nodes = Array.from({length: 10}, (_, i) => region(i + 1));
  const [intro, end] = deck.story;
  deck.story = [intro, ...nodes, end];
  const plan = planSectionMove(deck, new Set(nodes.map(n => n.id)), null, '  Test  ');
  plan.apply();
  assert.equal(plan.section.title, 'Test');
  assert.deepEqual(deck.story, [intro, plan.section, end]);
  assert.deepEqual(plan.section.children, nodes);
  assert.deepEqual(parseDeck(JSON.stringify(deck)).story, deck.story);
});

test('moving an interleaved selection to top level preserves existing and selected visit order', () => {
  const deck = createSampleDeck();
  const [a, b, c, d] = deck.story;
  const section = newSection('A');
  section.children.push(b, c);
  deck.story = [a, section, d];
  const plan = planSectionMove(deck, new Set([c.id, a.id]), '');
  plan.apply();
  assert.deepEqual(deck.story, [section, d, a, c]);
  assert.deepEqual(section.children, [b]);
});

test('invalid, stale, empty or redundant assignments make no partial change', () => {
  const deck = createSampleDeck();
  const first = deck.story[0];
  const a = newSection('A');
  deck.story.push(a);
  let leaf = a;
  for (let i = 0; i < 11; i++) {
    const child = newSection(String(i));
    leaf.children.push(child);
    leaf = child;
  }
  const before = structuredClone(deck);
  const ids = new Set([first.id]);
  assert.equal(planSectionMove(deck, ids, 'missing'), undefined);
  assert.equal(planSectionMove(deck, ids, first.id), undefined);
  assert.equal(planSectionMove(deck, ids, leaf.id), undefined);
  assert.equal(planSectionMove(deck, ids, ''), undefined);
  assert.equal(planSectionMove(deck, ids, null, ' '), undefined);
  assert.equal(planSectionMove(deck, new Set(), a.id), undefined);
  assert.equal(planSectionMove(deck, new Set([...ids, 'missing']), a.id), undefined);
  assert.equal(planSectionMove(deck, new Set([...ids, a.id]), ''), undefined);
  assert.deepEqual(deck, before);
});
