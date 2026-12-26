import test from 'node:test';
import assert from 'node:assert/strict';
import { designPalette, designSlides } from '../../web/ai/ai-design.js';
import { styleDesign } from '../../web/ai/ai-presentation-style.js';
import { createBlankDeck, createHistory, createSampleDeck, newStop, parseDeck } from '../../web/core/model.js';
import { storySteps, viewForStop } from '../../web/core/story.js';
import { assembleChapters, layoutChapters, outlineSource, prepareChapters } from '../../web/story/chapters.js';

function chapters(count) {
  const outline = Array.from({length:count}, (_,i) => '# Topic ' + i + '\nSlide ' + i).join('\n');
  return prepareChapters(outlineSource(outline));
}

function assertSeparate(frames) {
  for (const [i,a] of frames.entries()) {
    for (const b of frames.slice(i+1)) {
      assert.ok(a.x+a.w <= b.x || b.x+b.w <= a.x || a.y+a.h <= b.y || b.y+b.h <= a.y,
        a.title + ' overlaps ' + b.title);
    }
  }
}

function jumps(hub) {
  return new Set(hub.items.map(item => item.jumpId).filter(Boolean));
}

test('zoom retains a radial arrangement and full-screen slides still use a row', () => {
  assert.deepEqual(styleDesign('zoom',{arrangement:'radial'}),
    {arrangement:'radial',motion:'Cinematic',theme:'Studio'});
  const rows = chapters(3);
  const plan = layoutChapters(createBlankDeck(),rows,'radial',{presentationStyle:'slides'});
  assert.equal(plan.mode,'row');
  assert.deepEqual(plan.hubs,[]);
  assert.deepEqual(plan.edges,[]);
  plan.frames.forEach((frame,i) => {
    assert.equal(frame.y,plan.frames[0].y);
    if (i) assert.ok(frame.x > plan.frames[i-1].x);
  });
});

for (const presentationStyle of ['auto','zoom']) {
  test(presentationStyle + ' places chapters around the agenda and connects successive pages', () => {
    for (const count of [2,3,4,5,6,7,8]) {
      const deck = createBlankDeck(), rows = chapters(count);
      const plan = layoutChapters(deck,rows,'radial',{presentationStyle});
      const {hubs,frames,edges} = plan;
      assert.equal(plan.mode,'radial');
      assert.equal(hubs.length,Math.ceil(count/6));
      assertSeparate([...hubs,...frames]);
      const visits = [], links = [];
      hubs.forEach((hub,page) => {
        const topics = rows.slice(page*6,page*6+6);
        const placed = frames.slice(page*6,page*6+6);
        if (topics.length > 1) {
          const x = hub.x + hub.w/2, y = hub.y + hub.h/2;
          assert.ok(placed.some(f => f.y+f.h/2 < y));
          assert.ok(placed.some(f => f.y+f.h/2 > y));
          assert.ok(placed.some(f => f.x+f.w/2 < x));
          assert.ok(placed.some(f => f.x+f.w/2 > x));
        }
        assert.deepEqual(jumps(hub),new Set(topics.map(row => row.stop.id)));
        visits.push(hub.id,...topics.map(row => row.frame.id));
        if (page) links.push([hubs[page-1].id,hub.id]);
        for (const row of topics) links.push([hub.id,row.frame.id]);
      });
      assert.deepEqual(edges.map(edge => [edge.from,edge.to]),links);
      const next = assembleChapters(deck,plan);
      assert.deepEqual(storySteps(next).map(stop => stop.target.frameId),visits);
      assert.deepEqual(parseDeck(JSON.stringify(next)),next);
    }
  });

  test(presentationStyle + ' links slides within each spoke and frames camera visits at their final positions', () => {
    const deck = createBlankDeck();
    const design = {presentationStyle,motion:'Cinematic',palette:designPalette('Studio')};
    const slides = designSlides([
      {chapter:'Start',title:'First'}, {title:'Second',notes:'Explain the detail'},
      {chapter:'Finish',title:'Third'}, {title:'Fourth'}
    ],design);
    const rows = slides.map(({frame,stop,chapter}) => ({frame,stop,chapter,nodes:[stop]}));
    const [a,b,c,d] = rows.map(row => row.frame.id);
    const rect = {x:30,y:50,w:300,h:200};
    design.tour = {chapters:true,details:new Map([[b,{title:'Detail',rect}]])};
    const before = structuredClone({deck,rows,design});
    const plan = layoutChapters(deck,rows,'radial',design);
    const next = assembleChapters(deck,plan);
    assert.deepEqual({deck,rows,design},before);
    const [hub] = plan.hubs;
    assert.deepEqual(jumps(hub),new Set([rows[0].stop.id,rows[2].stop.id]));
    assert.deepEqual(next.connections.map(edge => [edge.from,edge.to]),[[hub.id,a],[a,b],[hub.id,c],[c,d]]);
    assertSeparate(next.frames);
    const second = next.frames.find(frame => frame.id === b);
    const visits = storySteps(next);
    assert.deepEqual(visits.slice(1).filter(stop => stop.target.type === 'frame'),rows.map(row => row.stop));
    assert.deepEqual(visits.map(stop => stop.target),[
      {type:'frame',frameId:hub.id},rows[0].stop.target,rows[1].stop.target,
      {type:'region',rect:{...rect,x:second.x+rect.x,y:second.y+rect.y}},
      {type:'wide',frameIds:[a,b]},rows[2].stop.target,rows[3].stop.target,
      {type:'wide',frameIds:[c,d]}
    ]);
    assert.deepEqual(viewForStop(next,visits[3]).frameIds,[b]);
    assert.deepEqual(parseDeck(JSON.stringify(next)),next);
  });
}

test('radial reflow preserves pinned and unselected frames, avoids camera regions and can be undone', () => {
  const deck = createSampleDeck();
  const region = newStop({type:'region',rect:{x:1400,y:-6000,w:8000,h:12000}});
  deck.story.unshift(region);
  const rows = deck.frames.slice(0,3).map((frame,i) => {
    const stop = deck.story[i+1];
    return {frame,stop,nodes:[stop],chapter:frame.title,pinned:i===0,fixed:i===0};
  });
  const original = structuredClone(deck);
  const history = createHistory();
  history.record(deck);
  const plan = layoutChapters(deck,rows,'radial');
  const next = assembleChapters(deck,plan,[region,deck.story.at(-1)],true);
  assert.deepEqual(deck,original);
  assert.deepEqual(next.frames[0],original.frames[0]);
  assert.deepEqual(next.frames[3],original.frames[3]);
  assert.equal(next.frames.length,original.frames.length+1);
  assertSeparate(next.frames);
  assert.deepEqual(viewForStop(next,next.story[0]).frameIds,[]);
  assert.deepEqual(parseDeck(JSON.stringify(next)),next);
  const restored = history.undo(next);
  assert.deepEqual(restored,original);
  assert.deepEqual(history.redo(restored),next);
});
