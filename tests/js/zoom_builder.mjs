import test from 'node:test';
import assert from 'node:assert/strict';
import { buildZoomDeck, zoomStyles } from '../../web/zoom/builder-deck.js';
import { parseDeck } from '../../web/core/model.js';
import { timelineForStop } from '../../web/core/animation.js';
import { storySteps } from '../../web/core/story.js';

const art = {
  type:'image', src:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/w8AAgMBAalFJ4AAAAAASUVORK5CYII=',
  layerName:'Picture', w:100, h:100,
};
const sample = count => Array.from({length:count}, (_, index) => ({
  art, title:'Title ' + index, text:'Caption ' + index, notes:'Presenter ' + index,
}));
const roundTrip = options => parseDeck(JSON.stringify(buildZoomDeck(options)));
const images = deck => deck.frames[0].items.filter(i => i.type === 'image' && !i.locked);
const inside = (a, b) => a.x > b.x && a.y > b.y && a.x + a.w < b.x + b.w && a.y + a.h < b.y + b.h;

test('Zoom builder creates one nested route of native editable objects', () => {
  const stops = sample(4);
  const deck = roundTrip({title:' Project ', stops, style:2, duration:3000});
  assert.equal(deck.title, 'Project');
  assert.equal(deck.backdrop.color, zoomStyles[2].paper);
  assert.equal(deck.frames.length, 1);
  assert.ok(deck.frames[0].free);
  assert.ok(deck.omitCanvasOverview);
  assert.equal(storySteps(deck).length, stops.length);
  const artItems = images(deck);
  assert.equal(artItems.length, stops.length);
  assert.equal(new Set(artItems.map(i => i.id)).size, stops.length);
  assert.ok(artItems.every(i => i.src === art.src));
  const texts = deck.frames[0].items.filter(i => i.type === 'text');
  for (const [i, stop] of deck.story.entries()) {
    assert.equal(stop.target.type, 'region');
    assert.equal(stop.title, stops[i].title);
    assert.equal(stop.notes, stops[i].notes);
    assert.equal(stop.transition.duration, 3000);
    if (i) assert.ok(inside(deck.story[i - 1].target.rect, stop.target.rect));
    const {poses, cues} = timelineForStop(deck, stop);
    assert.equal(cues.length, 0);
    assert.equal(poses.length, stop.poses.length);
    const opacity = item => poses.find(p => p.itemId === item.id)?.opacity ?? item.opacity ?? 100;
    assert.deepEqual(texts.filter(item => opacity(item)).map(item => item.text), [stops[i].title, stops[i].text]);
    assert.ok(artItems.slice(0, i + 1).every(item => opacity(item) > 0));
    assert.equal(opacity(artItems[i]), 100);
    for (const image of artItems.slice(i + 1)) {
      if (inside(image,stop.target.rect)) assert.equal(opacity(image), 0);
    }
  }
  assert.equal(stops[0].art.x, undefined);
});

test('Single detail and a stop without labels work without filler text', () => {
  const deck = roundTrip({stops:[{title:'', art}]});
  assert.equal(deck.title, 'Infinite Zoom');
  assert.equal(deck.story[0].title, art.layerName);
  assert.equal(images(deck).length, 1);
  assert.equal(deck.frames[0].items.filter(i => i.type === 'text').length, 0);
});

test('Side, size and travel settings survive saving', () => {
  const stops = sample(2);
  stops[0] = {...stops[0], side:'left', size:55};
  const deck = roundTrip({stops, factor:2, duration:1200});
  const [detail, wide] = deck.story.map(stop => stop.target.rect);
  const first = images(deck)[0];
  assert.ok(first.x + first.w < detail.x + detail.w / 2);
  assert.ok(first.w < .3 * detail.w);
  assert.equal(wide.w, detail.w * 2);
  assert.equal(deck.story[1].transition.duration, 1200);
});

test('Long routes and repeated sides keep pictures clear of the active text', () => {
  const stops = sample(24).map((s, i) => ({...s, side:i % 3 ? 'left' : 'right', size:115}));
  const deck = roundTrip({stops, factor:1.45});
  const pics = images(deck);
  for (const [i, stop] of deck.story.entries()) {
    const {poses} = timelineForStop(deck, stop);
    assert.equal(poses.length, stop.poses.length);
    if (i) assert.ok(inside(deck.story[i-1].target.rect, stop.target.rect));
    const label = deck.frames[0].items.find(t => t.text === stop.title);
    const {x:ox, y:oy, w, h} = stop.target.rect;
    for (const [j, image] of pics.entries()) {
      const pose = poses.find(p => p.itemId === image.id);
      const opacity = pose?.opacity ?? image.opacity ?? 100;
      if (j > i) {
        if (image.x < ox + 1.15*w && image.y < oy + 1.15*h &&
            image.x + image.w > ox - .15*w && image.y + image.h > oy - .15*h) assert.equal(opacity, 0);
        continue;
      }
      assert.ok(opacity > 0);
      const x = image.x + image.w / 2 + (pose?.dx || 0);
      const radius = image.w * (pose?.scale ?? 100) / 200;
      assert.ok(x + radius < label.x || x - radius > label.x + label.w);
    }
  }
});
