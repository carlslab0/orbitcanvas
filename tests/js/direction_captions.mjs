import test from 'node:test';
import assert from 'node:assert/strict';
import { designSlides, previewFrame } from '../../web/ai/ai-design.js';
import { sampleOutline } from '../../web/ai/ai-examples.js';
import { outlinePlan } from '../../web/ai/ai-outline.js';
import { designInput } from '../../web/ai/ai-storyboard.js';
import { createBlankDeck, parseDeck } from '../../web/core/model.js';

const options = {direction:'gallery',theme:'Harbor',variation:1};
const caption = (frame,detail) => frame.items.find(item=>item.type==='text' && item.text===detail);

for (const language of ['de','en']) {
  test(language + ' water cover balances both sentences in one editable caption',()=>{
    const outline = sampleOutline(language,'water');
    const rows = designInput(outline,outlinePlan(outline,options));
    const [{frame,stop}] = designSlides(rows,options);
    const {detail} = rows[0], item = caption(frame,detail);
    assert.equal(item.align,'center');
    assert.equal(item.x + item.w/2,frame.w/2);
    assert.equal(item.fontSize,32);
    assert.ok(item.w >= 600 && item.w <= 780);
    assert.equal(caption(previewFrame(rows,0,options),detail).w,item.w);
    assert.ok(stop.effects.some(effect=>effect.itemId===item.id));
    const saved = parseDeck(JSON.stringify({...createBlankDeck(),frames:[frame],story:[stop]}));
    assert.deepEqual(caption(saved.frames[0],detail),item);
  });
}

test('a centered caption keeps deliberate breaks, single lines and the original column center',()=>{
  const render = (detail,variation=1)=>{
    const [{frame}] = designSlides([{title:'Rain',layout:'hero',detail}],{...options,variation});
    return caption(frame,detail);
  };
  for (const detail of ['Where does it go?', 'One day it rains.\nThe next day the pavement is dry.']) {
    assert.equal(render(detail).w,1008);
  }
  const detail = 'Wasser fließt bergab oder versickert auf seinem langen Weg ins Tal im Boden.';
  const item = render(detail);
  assert.ok(item.w < 1008);
  assert.equal(item.x+item.w/2,600);
  const column = render('Heute ist der Gehweg wieder trocken.',4);
  assert.ok(column.w < 480);
  assert.equal(column.x+column.w/2,312);
  const left = render(detail,0);
  assert.equal(left.align,'left');
  assert.equal(left.w,480);
});
