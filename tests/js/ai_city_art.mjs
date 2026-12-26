import test from 'node:test';
import assert from 'node:assert/strict';
import { designPalette, designSlides } from '../../web/ai/ai-design.js';
import { directions, imageLayouts } from '../../web/ai/ai-direction.js';
import { sampleOutline } from '../../web/ai/ai-examples.js';
import { outlinePlan } from '../../web/ai/ai-outline.js';
import { designInput } from '../../web/ai/ai-storyboard.js';
import { createBlankDeck, parseDeck } from '../../web/core/model.js';
import { visualBox } from '../../web/core/story.js';

const subjects = ['fox','tram','skyline'];
const fixtures = subjects.flatMap(visual => imageLayouts.map(layout => ({
  visual, layout, title:'The night shift', detail:'One last stop before sunrise.'
})));

function reopen(input,options) {
  const rows = designSlides(input,options);
  const deck = {...createBlankDeck(),frames:rows.map(r=>r.frame),story:rows.map(r=>r.stop)};
  const saved = parseDeck(JSON.stringify(deck));
  assert.deepEqual(saved,deck);
  return saved;
}

function checkArt(frame,palette) {
  const parts = frame.items.filter(item=>item.groupId);
  assert.ok(parts.length >= 20);
  assert.equal(new Set(parts.map(item=>item.groupId)).size,1);
  assert.ok(parts.some(item=>item.color===palette.accent));
  assert.ok(parts.some(item=>item.color===palette.dark));
  for (const part of parts) {
    assert.ok(['shape','circle','drawing'].includes(part.type));
    assert.ok(!part.locked && !part.href && !part.jumpId && !part.src && !part.chartData);
    const {x,y,w,h} = visualBox(part);
    assert.ok(w>0 && h>0 && x>=0 && y>=0 && x+w<=frame.w && y+h<=frame.h,part.id);
    if (part.variant === 'pen') assert.ok(part.strokeWidth>0 && part.ink.split(' ').length>=2);
  }
  return parts;
}

// Identify editions by their content, independent of placement, scale and IDs.
function edition(visual,parts) {
  const count = name => parts.filter(item=>item.variant===name).length;
  if (visual === 'fox') {
    assert.equal(count('trapezoid'),1);
    assert.equal(count('triangle'),7);
    assert.equal(count('star')+count('spark'),1);
    return count('star') === 1;
  }
  if (visual === 'tram') {
    assert.equal(count('diamond')+count('bolt'),1);
    assert.equal(count('parallelogram'),count('bolt') ? 3 : 2);
    return count('bolt') === 1;
  }
  assert.equal(count('spark'),2);
  const [moon,beacon] = parts.filter(item=>item.type==='circle').sort((a,b)=>b.w-a.w);
  return moon.x+moon.w/2 < beacon.x+beacon.w/2;
}

for (const direction of directions) {
  test(direction + ' keeps each city illustration editable in all four art layouts',()=>{
    for (const theme of ['Midnight','Graphite','Sienna']) {
      const palette = designPalette(theme);
      const groups = new Set(), ids = new Set();
      const versions = [0,1].map(variation=>{
        const {frames} = reopen(fixtures,{direction,theme,variation});
        return frames.map((frame,i)=>{
          const parts = checkArt(frame,palette);
          groups.add(parts[0].groupId);
          for (const {id} of parts) {
            assert.ok(!ids.has(id));
            ids.add(id);
          }
          return edition(fixtures[i].visual,parts);
        });
      });
      assert.equal(groups.size,fixtures.length*2);
      if (direction !== 'auto') assert.deepEqual(versions[1],versions[0].map(value=>!value));
    }
  });
}

test('the fox wears the driver’s cap in both sample languages even with reduced motion',()=>{
  for (const language of ['en','de']) for (const variation of [0,1]) {
    const text = sampleOutline(language);
    const plan = outlinePlan(text,{theme:'Midnight',direction:'gallery',variation});
    const rows = designInput(text,plan);
    const {frames,story} = reopen(rows,{...plan,reducedMotion:true});
    assert.ok(story.every(stop=>!stop.effects.length && stop.transition.travel==='cut'));
    const i = rows.findIndex(row=>row.visual==='fox');
    assert.ok(i>=0);
    assert.equal(edition('fox',checkArt(frames[i],designPalette('Midnight'))),true);
  }
});

test('a slide remix changes only its own illustration and respects the chosen subject',()=>{
  const rows = subjects.map(visual=>({title:'Last tram',layout:'hero',visual}));
  const options = {direction:'gallery',theme:'Midnight',variation:0};
  const versions = input => reopen(input,options).frames.map((frame,i)=>
    edition(input[i].visual,frame.items.filter(item=>item.groupId)));
  const original = versions(rows);
  for (const index of rows.keys()) {
    const changed = rows.map((row,i)=>i===index ? {...row,variation:1} : row);
    assert.deepEqual(versions(changed),original.map((value,i)=>i===index ? !value : value));
  }
});
