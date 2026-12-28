import assert from 'node:assert/strict';
import test from 'node:test';
import { createBlankDeck, createHistory, parseDeck } from '../../web/core/model.js';
import { overviewPolicy, planRoute } from '../../web/story/routes.js';

const reopen = deck => parseDeck(JSON.stringify(deck));
function change(deck, action, value) {
  Object.assign(deck, planRoute(deck, action, value));
  if (deck.routes) delete deck.omitCanvasOverview;
}

test('removing the default overview is reversible and local to its route', () => {
  const deck = createBlankDeck();
  const history = createHistory();
  history.record(deck);
  overviewPolicy(deck).omitCanvasOverview = true;
  assert.equal(overviewPolicy(reopen(deck)).omitCanvasOverview, true);
  assert.equal(overviewPolicy(history.undo(deck)).omitCanvasOverview, undefined);
  change(deck, 'empty', 'Questions');
  assert.equal(overviewPolicy(deck).omitCanvasOverview, undefined);
  change(deck, 'switch', deck.routes[0].id);
  assert.equal(overviewPolicy(reopen(deck)).omitCanvasOverview, true);
  change(deck, 'copy', 'Workshop');
  assert.equal(overviewPolicy(reopen(deck)).omitCanvasOverview, true);
  change(deck, 'switch', deck.routes[1].id);
  assert.equal(overviewPolicy(reopen(deck)).omitCanvasOverview, undefined);
});

test('older decks keep their original shape and only a boolean flag suppresses the overview', () => {
  const deck = createBlankDeck();
  assert.deepEqual(reopen(deck), deck);
  assert.deepEqual(reopen({...deck, omitCanvasOverview:'true'}), deck);
  change(deck, 'rename', 'Report');
  assert.deepEqual(reopen(deck), deck);
});
