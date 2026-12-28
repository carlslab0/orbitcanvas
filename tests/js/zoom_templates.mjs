import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newItem, parseDeck } from '../../web/core/model.js';
import { storySteps } from '../../web/core/story.js';
import { starterDeck } from '../../web/ui/templates.js';
import { diagrams } from '../../web/zoom/diagrams.js';
import { zoomRecipes } from '../../web/zoom/recipes.js';

test('Original template links still open independent decks', () => {
  for (const slug of ['mind-map', 'portfolio', 'roadmap', 'lesson', 'report', 'workshop',
    'first-flight', 'bloom', 'coastlines', 'water-cycle']) {
    const project = starterDeck(slug);
    assert.ok(storySteps(project).length, slug);
    assert.notEqual(starterDeck(slug).frames[0], project.frames[0]);
  }
  assert.throws(() => starterDeck('infinitezoom-00'), /Unknown template/);
});

test('All nine zoom recipes survive a round trip with their expanding views, notes and poses', () => {
  assert.deepEqual(zoomRecipes.map(r => r.id), ['01', '02', '03', '04', '05', '06', '07', '08', '09']);
  for (const recipe of zoomRecipes) {
    const project = starterDeck('infinitezoom-' + recipe.id);
    assert.equal(project.title, recipe.title);
    const deck = parseDeck(JSON.stringify(project));
    assert.equal(deck.frames.length, 1);
    const [frame] = deck.frames;
    assert.ok(frame.free);
    assert.equal(frame.items.length, project.frames[0].items.length);
    const ids = new Set(frame.items.map(item => item.id));
    assert.equal(ids.size, frame.items.length);
    const drawings = frame.items.filter(item => item.type === 'image');
    assert.ok(drawings.length > 0);
    for (const item of drawings) {
      assert.match(item.src, /^data:image\/svg\+xml;base64,/);
      assert.ok(item.layerName);
    }
    const stops = storySteps(deck);
    assert.equal(stops.length, 8);
    let previous;
    for (const [index, stop] of stops.entries()) {
      assert.ok(stop.notes.trim());
      assert.equal(stop.target.type, 'region');
      const rect = stop.target.rect;
      if (previous) {
        assert.ok(rect.w > previous.w && rect.h > previous.h);
        assert.ok(rect.x <= previous.x && rect.y <= previous.y);
        assert.ok(rect.x + rect.w >= previous.x + previous.w);
        assert.ok(rect.y + rect.h >= previous.y + previous.h);
      }
      previous = rect;
      const opacity = new Map(stop.poses.map(pose => [pose.itemId, pose.opacity]));
      for (const id of opacity.keys()) assert.ok(ids.has(id));
      const visible = frame.items.filter(item => (opacity.get(item.id) ?? item.opacity ?? 100) > 0);
      assert.equal(visible.filter(item => item.type === 'text').length, index ? 3 : 2);
      assert.ok(visible.some(item => item.type === 'image'));
    }
    const fresh = recipe.make();
    assert.notEqual(fresh.frames[0].items[0], project.frames[0].items[0]);
    assert.notEqual(storySteps(fresh)[0].poses[0], storySteps(project)[0].poses[0]);
  }
});

test('Reusable diagrams use only editable Orbit items and fit the library stage', () => {
  assert.ok(diagrams.length >= 16);
  assert.equal(new Set(diagrams.map(d => d.id)).size, diagrams.length);
  for (const diagram of diagrams) {
    assert.ok(diagram.en && diagram.de);
    const items = diagram.make();
    assert.notEqual(items[0], diagram.make()[0]);
    assert.ok(items.some(item => item.type === 'text' && item.text));
    assert.ok(items.some(item => item.type !== 'text'));
    for (const props of items) {
      assert.ok(['shape', 'line', 'circle', 'drawing', 'arrow', 'text'].includes(props.type));
      const item = newItem(props.type, props);
      for (const [key, value] of Object.entries(props)) assert.equal(item[key], value, diagram.id + ' ' + key);
      assert.ok(item.w > 0 && item.x >= 0 && item.x + item.w <= 480, diagram.id);
      assert.ok(item.h > 0 && item.y >= 0 && item.y + item.h <= 300, diagram.id);
    }
  }
});
