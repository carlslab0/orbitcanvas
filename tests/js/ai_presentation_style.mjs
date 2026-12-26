import test from 'node:test';
import assert from 'node:assert/strict';
import { styleDesign, stylePrompt } from '../../web/ai/ai-presentation-style.js';
import { designPalette, designSlides } from '../../web/ai/ai-design.js';
import { layoutChapters, assembleChapters } from '../../web/story/chapters.js';
import { createBlankDeck, createSampleDeck, parseDeck } from '../../web/core/model.js';
import { storySteps, viewForStop } from '../../web/core/story.js';
import { stageCamera } from '../../web/present/playback.js';

const source = {arrangement:'timeline', motion:'None', theme:'Botanical'};

test('automatic preserves the model plan and current motion, including a reduced-motion choice', () => {
  for (const style of ['auto', undefined, 'constructor', 'unrecognized']) {
    assert.equal(stylePrompt(style), '');
    assert.deepEqual(styleDesign(style, source), source);
  }
  assert.deepEqual(styleDesign('auto'), {arrangement:'map', motion:'Subtle', theme:'Studio'});
});

test('the chosen presentation style sets layout and camera defaults independently of theme', () => {
  const plan = Object.freeze({arrangement:'timeline',theme:'Editorial'});
  assert.deepEqual(styleDesign('zoom',plan), {arrangement:'map',motion:'Cinematic',theme:'Editorial'});
  assert.deepEqual(styleDesign('slides',plan), {arrangement:'row',motion:'Subtle',theme:'Editorial'});
  assert.match(stylePrompt('zoom'), /map.*topics.*agenda.*zoom/i);
  assert.match(stylePrompt('slides'), /linear.*slides.*skip the agenda.*cuts/i);
});

function generate(presentationStyle, {deck = createBlankDeck(), count = 4, still = false} = {}) {
  const settings = styleDesign(presentationStyle,source);
  if (still) settings.motion = 'None';
  const slides = designSlides(Array.from({length:count}, (_,i) => ({
    title:'Slide ' + (i+1), notes:'Cue ' + (i+1), detail:'A short explanation.',
    chapter:i % 2 && count < 7 ? undefined : 'Topic ' + (i+1),
    transition:presentationStyle === 'slides' ? 'cut' : i % 2 ? 'smooth' : 'wide',
  })), settings);
  const original = structuredClone({deck, slides});
  const rows = slides.map(({frame, stop, chapter}) => ({frame, stop, chapter, nodes:[stop]}));
  const design = {...settings, presentationStyle, palette:designPalette(settings.theme)};
  const plan = layoutChapters(deck, rows, settings.arrangement, design);
  const next = assembleChapters(deck, plan);
  assert.deepEqual({deck,slides}, original);
  assert.deepEqual(parseDeck(JSON.stringify(next)),next);
  return {next, plan, slides};
}

test('full-screen slides start on slide one, preserve reveals and notes, and add no agenda', () => {
  const {next,plan,slides} = generate('slides');
  const stops = storySteps(next);
  assert.equal(plan.hubs.length,0);
  assert.deepEqual(next.connections,[]);
  assert.deepEqual(stops,slides.map(s => s.stop));
  assert.equal(next.frames.length,4);
  assert.equal(next.story.length,2);
  next.frames.forEach((frame,i) => {
    assert.equal(frame.y,next.frames[0].y);
    if (i) assert.ok(frame.x > next.frames[i-1].x + next.frames[i-1].w);
    const stop = stops[i];
    assert.equal(stop.transition.travel,'cut');
    assert.ok(stop.effects.length);
    assert.equal(stop.notes,'Cue ' + (i+1));
    const camera = stageCamera(viewForStop(next,stop),1920,1080);
    assert.equal(camera.scale * frame.w,1920);
    assert.equal(camera.scale * frame.h,1080);
  });
});

test('the zoom map links the agenda to each chapter and connects each topic’s slides', () => {
  const {next,plan,slides} = generate('zoom');
  const [agenda] = plan.hubs;
  assert.equal(plan.hubs.length,1);
  assert.equal(next.story[0].target.frameId,agenda.id);
  const links = new Set(agenda.items.map(item => item.jumpId).filter(Boolean));
  assert.deepEqual(links, new Set([slides[0].stop.id,slides[2].stop.id]));
  const [a,b,c,d] = slides.map(s=>s.frame.id);
  assert.deepEqual(next.connections.map(e=>[e.from,e.to]),[[agenda.id,a],[a,b],[agenda.id,c],[c,d]]);
  assert.deepEqual(storySteps(next).slice(1).map(s=>s.transition.travel),['wide','custom','wide','custom']);
  assert.ok(slides.every(s=>s.stop.transition.duration >= 1000));
});

test('a second map page stays connected and respects motion off, even during insertion', () => {
  const deck = createSampleDeck();
  const {next,plan} = generate('zoom',{count:7,still:true,deck});
  assert.equal(plan.hubs.length,2);
  assert.ok(next.connections.some(e=>e.from === plan.hubs[0].id && e.to === plan.hubs[1].id));
  assert.deepEqual(next.frames.slice(0,deck.frames.length),deck.frames);
  assert.deepEqual(next.story.slice(0,deck.story.length),deck.story);
  const added = storySteps(next).slice(storySteps(deck).length);
  assert.equal(added.length,9);
  assert.ok(added.every(s=>s.transition.travel === 'cut' && !s.effects.length));
});

test('automatic retains the original planner layout, including linked overviews in row mode', () => {
  const {plan,slides} = generate('auto');
  assert.equal(plan.mode,'timeline');
  assert.equal(plan.hubs.length,1);
  const rows = slides.map(s=>({...s, nodes:[s.stop]}));
  const row = layoutChapters(createBlankDeck(),rows,'row');
  assert.equal(row.hubs.length,1);
  assert.equal(row.edges.length,0);
});
