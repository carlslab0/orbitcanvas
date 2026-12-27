import test from 'node:test';
import assert from 'node:assert/strict';
import { createSampleDeck, parseDeck } from '../../web/core/model.js';
import { planRoute } from '../../web/story/routes.js';
import { routeSource, routePrompt, readRoute, routePatch } from '../../web/ai/ai-route.js';

function setup() {
  const deck = createSampleDeck();
  deck.story[0].notes = 'Private notes';
  deck.frames[0].title = 'Excluded title';
  const frames = routeSource(deck).slice(1);
  const request = { frames, text: 'Brief a new team', minutes: 3 };
  return { deck, request };
}

test('only visible, nonempty frame titles are available for approval, in deck order', () => {
  const frames = [
    { id: 'hidden', free: true, title: 'Loose text' }, { id: 'blank', title: ' ' },
    { id: 'a', title: '   Morning\n  meetings ' }, { id: 'b', title: '🌍'.repeat(65) },
    ...Array.from({ length: 60 }, (_, i) => ({ id: 'extra' + i, title: 'Frame ' + i }))
  ];
  const source = routeSource({ frames });
  assert.equal(source.length, 60);
  assert.deepEqual(source[0], { id: 'a', title: 'Morning meetings' });
  assert.equal(source[1].title, '🌍'.repeat(59) + '…');
  assert.equal(source[59].id, 'extra57');
});

test('sends only numbered approved titles, the brief and the time budget', () => {
  const { request } = setup();
  request.frames[1].notes = 'Private notes';
  const prompt = routePrompt({ ...request, language: 'ja' });
  assert.match(prompt, /3-minute talk/);
  assert.match(prompt, /Write in Japanese/);
  assert.match(prompt, /Brief a new team/);
  assert.match(prompt, /1 \| "The big picture"\n2 \| "Follow the signal"\n3 \| "Make it real"/);
  assert.doesNotMatch(prompt, /Excluded title|Private notes|Step back/);
  assert.ok(request.frames.every(frame => !prompt.includes(frame.id)));
  assert.throws(() => routePrompt({ ...request, minutes: 4 }), /minutes/);
  assert.throws(() => routePrompt({ ...request, frames: [] }), /1 to 60/);
  assert.throws(() => routePrompt({ ...request, frames: [request.frames[0], request.frames[0]] }), /1 to 60/);
  assert.throws(() => routePrompt({ ...request, text: 'a'.repeat(2001) }), /2,000/);
});

test('one-minute talks keep one or two speaker cues within a minute', () => {
  const { deck, request } = setup();
  request.minutes = 1;
  assert.match(routePrompt(request), /1-minute talk. Choose one frame/);
  const stops = readRoute('1 | State the problem.\n2 | Give the result.', request);
  assert.deepEqual(stops.map(stop => stop.seconds), [30, 30]);
  assert.equal(routePatch(deck, 'Summary', stops).story[1].notes, '[30s] Give the result.');
  assert.throws(() => readRoute('1 | One\n2 | Two\n3 | Three', request), /one or two stops/);
});

test('retains the suggested order and language and assigns exact whole seconds', () => {
  const frames = Array.from({ length: 7 }, (_, i) => ({ id: 'frame' + i, title: 'Station ' + i }));
  const response = '```text\n| Frame | Speaker cue |\n| --- | --- |\n| 2 | **次の駅** |\n| 1 | Salida |\n' +
    'Frame 3: Start the trip.\n4 — Explain the fare.\n- 5 | Name the stop.\n6. Check the exit.\n7｜到着\n```';
  const stops = readRoute(response, { frames, minutes: '5' });
  assert.deepEqual(stops[0], { ...frames[1], cue: '次の駅', seconds: 43 });
  assert.equal(stops[1].id, frames[0].id);
  assert.equal(stops.at(-1).seconds, 42);
  assert.equal(stops.reduce((seconds, stop) => seconds + stop.seconds, 0), 300);
});

test('creates an independent route and restores the original story and internal links', () => {
  const { deck, request } = setup();
  deck.frames[0].items.push({ id: 'jump', type: 'text', text: 'Jump', jumpId: deck.story[1].id });
  const original = structuredClone(deck);
  const stops = readRoute('3 | Ask for a decision.\n1 | Revisit the main point.', request);
  const patch = routePatch(deck, 'Team briefing', stops);
  assert.deepEqual(deck, original);
  const next = parseDeck(JSON.stringify({ ...deck, ...patch }));
  assert.equal(next.story[0].notes, '[90s] Ask for a decision.');
  assert.equal(next.story[0].target.frameId, deck.frames[3].id);
  assert.equal(next.frames[0].items[0].jumpId, undefined);
  const restored = planRoute(next, 'switch', next.routes[0].id);
  assert.deepEqual(restored.story, original.story);
  assert.equal(restored.frames[0].items[0].jumpId, deck.story[1].id);
});

test('invalid references, repeats, extra fields, markup and missing cues fail closed', () => {
  const { request } = setup();
  for (const response of ['4 | Other', '0 | None', '1.5 | Wrong', '1 | One\n1 | Again', '1 |', 'No route',
    '2 | <script>', '2 | Normal | Extra', '2 | A\u202eB', '1 | ' + 'A'.repeat(321), 'A'.repeat(12001)]) {
    assert.throws(() => readRoute(response, request), response.slice(0, 40));
  }
});

test('rechecks route names, time budget, current targets and edited cues at application', () => {
  const { deck, request } = setup();
  const stops = readRoute('1 | Show the big picture.', request);
  const patch = edit => routePatch(deck, 'Short', [{ ...stops[0], ...edit }]);
  assert.throws(() => routePatch(deck, 'Briefing', stops), /different name/);
  assert.throws(() => patch({ seconds: 179 }), /add up/);
  assert.throws(() => patch({ seconds: 180.5 }), /each stop/);
  assert.throws(() => patch({ cue: '   ' }), /plain text/);
  assert.throws(() => patch({ id: 'bogus' }), /changed/);
  deck.frames[1].title = 'Different title';
  assert.throws(() => patch({}), /changed/);
  assert.equal(deck.routes, undefined);
});
