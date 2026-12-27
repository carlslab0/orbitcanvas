import test from 'node:test';
import assert from 'node:assert/strict';
import { designSlides } from '../../web/ai/ai-design.js';
import { sampleOutline } from '../../web/ai/ai-examples.js';
import { outlinePlan } from '../../web/ai/ai-outline.js';
import { designInput } from '../../web/ai/ai-storyboard.js';
import { createBlankDeck, parseDeck } from '../../web/core/model.js';

// Keep the sample's five authored slides intact. Reuse its two proposals
// as explicit points in a separate comparison slide.
const outline = sampleOutline('de','library');
const plan = outlinePlan(outline);
const [,weekday,sunday,decision] = designInput(outline,plan);
const slide = {layout:'comparison',title:weekday.chapter,detail:decision.detail};

for (const points of [[weekday.title,sunday.title],
  [weekday.title,sunday.title + ' · ' + sunday.detail + ' ' + decision.detail]]) {
  test('library proposals share type, space and contrast across layouts (' + points[1].length + ' characters)', () => {
    for (const direction of ['auto','blueprint','gallery','kinetic','editorial']) {
      for (const variation of [0,1,2,3]) {
        const options = {direction,variation,presentationStyle:'slides',theme:variation % 2 ? 'Midnight' : plan.theme};
        const [{frame,stop}] = designSlides([{...slide,points}],options);
        const deck = {...createBlankDeck(),frames:[frame],story:[stop]};
        assert.deepEqual(parseDeck(JSON.stringify(deck)),deck);
        const [left,right] = points.map(value=>frame.items.find(item=>item.text===value));
        for (const key of ['w','h','fontFamily','fontSize','weight','color','lineHeight','valign']) {
          assert.equal(left[key],right[key],direction + ' / ' + variation + ' / ' + key);
        }
        assert.ok(left.x+left.w<=right.x || left.y+left.h<=right.y);
        const markers = frame.items.filter(item=>item.text==='A' || item.text==='B');
        assert.deepEqual(markers.map(item=>item.text),['A','B']);
        const effect = item=>stop.effects.find(e=>e.itemId===item.id);
        [left,right].forEach((item,i)=>{
          assert.ok(item.fontSize>=24);
          assert.deepEqual(effect(markers[i]).path,effect(item).path);
          assert.equal(effect(item).delay,0);
        });
        const panels = frame.items.filter(item=>item.type==='shape');
        if (panels.length) assert.deepEqual(panels.map(item=>item.color),[panels[0].color,panels[0].color]);
      }
    }
  });
}
