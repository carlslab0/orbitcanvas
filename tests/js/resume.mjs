import test from 'node:test';
import { distantJump } from '../../web/present/playback.js';
import assert from 'node:assert/strict';
import { bookmark, locateBookmark, playbackBookmarks } from '../../web/present/resume.js';

function setup() {
  const frame = { id: 'one', x: 0, y: 0, w: 960, h: 540, items: [{ id: 'a' }, { id: 'b' }] };
  const story = ['first', 'repeat', 'third'].map(id => ({
    id, type: 'stop', target: { type: 'frame', frameId: 'one' },
    effects: ['a', 'b'].map(itemId => ({ kind: 'appear', itemId })),
  }));
  const deck = { story, frames: [frame] };
  return { deck, saved: bookmark(deck, story, { index: 1, cursor: 2 }, [{ index: 0, cursor: 1 }]) };
}

test('repeated visits follow identity across reorder, including Return', () => {
  const { deck, saved } = setup();
  deck.story.unshift(deck.story.pop());
  const position = locateBookmark(deck, saved);
  assert.equal(position.label, 'Resume stop 3 · effect 2');
  assert.equal(position.history[0].index, 1);
  assert.equal(position.history[0].cursor, 1);
});

test('a removed visit or changed reveal cannot land on a different build', () => {
  const { deck, saved } = setup();
  deck.story[1].effects.reverse();
  assert.equal(locateBookmark(deck, saved).label, 'Story changed · Resume stop 2');
  deck.story.splice(1, 1);
  const position = locateBookmark(deck, saved);
  assert.equal(position.label, 'Story changed · Resume stop 2');
  assert.equal(position.id, 'third');
  assert.equal(position.cursor, 0);
  deck.story.length = 0;
  assert.equal(locateBookmark(deck, saved), undefined);
});

test('only distant unscripted jumps cut across the map', () => {
  const view = (x, wide = false) => ({ rect: { x, y: 0, w: 600, h: 400 }, wide });
  assert.equal(distantJump(view(0), view(3000), 0, 3), true);
  assert.equal(distantJump(view(3000), view(0), 3, 0), true);
  assert.equal(distantJump(view(0), view(3000), 0, 1), false);
  assert.equal(distantJump(view(0), view(850), 0, 4), false);
  assert.equal(distantJump(view(0, true), view(3000), 0, 3), false);
});

test('forgetting a deck clears every cached route and leaves other projects alone', () => {
  const bookmarks = playbackBookmarks();
  const { saved } = setup();
  bookmarks.write('local/1', '', saved);
  bookmarks.write('local/1', 'briefing', saved);
  bookmarks.write('local/10', 'briefing', saved);
  bookmarks.forget('local/1');
  assert.equal(bookmarks.read('local/1'), undefined);
  assert.equal(bookmarks.read('local/1', 'briefing'), undefined);
  assert.equal(bookmarks.read('local/10', 'briefing'), saved);
});
