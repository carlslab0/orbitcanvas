import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newSection, parseDeck } from '../../web/core/model.js';
import { storySteps } from '../../web/core/story.js';
import { timelineForStop } from '../../web/core/animation.js';
import { assemble, categories, layers } from '../../web/zoom/catalog.js';
import { zoomScenes } from '../../web/zoom/actions.js';
import { extendScene } from '../../web/zoom/scene.js';
import { starterDeck } from '../../web/ui/templates.js';

test('Each catalog entry has a stable key, valid vector layers and scoped references', () => {
  const cards = categories.flatMap(group => group.cards);
  assert.ok(cards.length >= 163);
  assert.equal(new Set(cards.map(card => card.id)).size, cards.length);
  assert.ok(cards.filter(card => card.parts.length > 1).length >= 42);
  for (const card of cards) {
    assert.ok(card.de && card.en);
    const images = layers(card);
    assert.ok(images.every(image => image.type === 'image' && image.src.startsWith('data:image/svg+xml;base64,')));
    const {w,h,body} = assemble(images);
    assert.ok(w > 0 && h > 0);
    assert.doesNotMatch(body,/NaN|undefined|<script|<foreignObject|\shref=/i);
    const ids = [...body.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
    assert.equal(new Set(ids).size, ids.length, card.id);
    for (const [,id] of body.matchAll(/url\(#([^)]+)\)/g)) assert.ok(ids.includes(id), card.id + ' ' + id);
  }
});

test('Extend a visit inside a chapter, preserving the original camera path and earlier visibility', () => {
  const deck = starterDeck('infinitezoom-01');
  assert.ok(zoomScenes(deck));
  const section = newSection('Chapter');
  section.children.push(...deck.story.splice(0,3));
  deck.story.unshift(section);
  const old = structuredClone(storySteps(deck));
  const stop = section.children[1];
  const art = layers(categories[0].cards[2])[0];
  const next = extendScene(deck,stop,{type:'image',src:art.src,w:320,h:300,layerName:'Earth',text:'Earth'});
  assert.equal(section.children[2],next);
  assert.deepEqual(storySteps(deck).filter(s => s !== next), old);
  const a = stop.target.rect, b = next.target.rect;
  assert.ok(b.x <= a.x && b.y <= a.y && b.x+b.w >= a.x+a.w && b.y+b.h >= a.y+a.h);
  const restored = parseDeck(JSON.stringify(deck));
  assert.equal(storySteps(restored).length,9);
  const additions = restored.frames[0].items.slice(-2);
  assert.deepEqual(additions.map(i => i.type),['image','text']);
  for (const item of additions) {
    assert.equal(item.opacity,0);
    for (const visit of storySteps(restored)) {
      const pose = timelineForStop(restored,visit).poses?.find(p => p.itemId === item.id);
      assert.equal(pose?.opacity ?? 0,visit.id === next.id ? 100 : 0);
    }
  }
});

test('View limits do not corrupt an existing scene or create stray art', () => {
  const deck = starterDeck('infinitezoom-08');
  const stop = deck.story.at(-1);
  stop.target.rect.w = 51000;
  const snapshot = JSON.stringify(deck);
  assert.equal(extendScene(deck,stop,{}),undefined);
  assert.equal(JSON.stringify(deck),snapshot);
});
