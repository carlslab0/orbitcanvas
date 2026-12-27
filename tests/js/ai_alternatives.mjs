import test from 'node:test';
import assert from 'node:assert/strict';
import { previewAlternatives } from '../../web/ai/ai-alternatives.js';
import { designSlides } from '../../web/ai/ai-design.js';
import { directions, themes, validVariation, visuals } from '../../web/ai/ai-direction.js';

const options = {direction:'gallery',theme:'Studio',variation:65535};
const image = {w:400,h:900,text:'The last tram',
  src:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M/wHwAF/gL+X2NDWQAAAABJRU5ErkJggg=='};
const points = ['Board','Ride','Transfer'];
const data = [{label:'Morning',value:8},{label:'Night',value:3}];

function draft(spec) {
  return [
    {title:'Night service',chapter:'Routes',layout:spec.layout,points:spec.points,data:spec.data},
    {title:'After midnight',detail:'The last car leaves at one.',notes:'Pause here.',...spec},
    {title:'Home',layout:'closing'}
  ];
}

// Ignore newly generated IDs while comparing all visible fields and native data.
function appearance(frame) {
  return JSON.parse(JSON.stringify(frame,(key,value)=>key==='id' || key==='groupId' ? undefined : value));
}

function position({frame}) {
  const {x,y,width,size,align} = frame.headings.title;
  return JSON.stringify([x,y,width,size,align,frame.items.map(item=>[item.x,item.y,item.w,item.h])]);
}

function compare(mode,rows,options,selected) {
  const slides = designSlides(rows,options);
  const input = {index:1,rows,options,slides};
  const before = structuredClone(input);
  const cards = previewAlternatives(mode,input);
  assert.deepEqual(input,before);
  assert.deepEqual(cards.filter(card=>card.chosen).map(card=>card.value),[selected]);
  assert.equal(cards.find(card=>card.chosen).frame,slides[1].frame);

  // The keyboard focus is restored by index when the list is rebuilt.
  for (const [index,card] of cards.entries()) {
    const local = mode === 'slide';
    const source = local ? rows.map((row,i)=>i===1 ? {...row,variation:card.value} : row) : rows;
    const settings = local ? options : {...options,[mode]:card.value};
    const applied = designSlides(source,settings);
    assert.deepEqual(appearance(card.frame),appearance(applied[1].frame));
    const next = previewAlternatives(mode,{index:1,rows:source,options:settings,slides:applied});
    assert.deepEqual(next.map(c=>c.name),cards.map(c=>c.name));
    assert.deepEqual(next.map(position),cards.map(position));
    assert.deepEqual(next.map(c=>c.chosen),cards.map((_,i)=>i===index));
    assert.equal(next[index].value,card.value);
  }
  return cards;
}

for (const [spec,count] of [
  [{layout:'hero',visual:'tram'},4],
  [{layout:'statement'},2],
  [{layout:'statement',textOnly:true},4],
  [{layout:'editorial',image},2],
  [{layout:'comparison',points:points.slice(0,2)},4],
  [{layout:'process',points},4],
  [{layout:'diagram',points},4],
  [{layout:'process',points:['A'.repeat(90),'B'.repeat(90)]},2],
  ...['bar','line','donut','table'].map(layout=>[{layout,data},4])
]) {
  test(spec.layout + ' shows ' + count + ' distinct arrangements and keeps the selected position',()=>{
    const cards = compare('slide',draft(spec),options,65535);
    assert.equal(cards.length,count);
    assert.equal(new Set(cards.map(position)).size,count);
    assert.ok(cards.every(card=>validVariation(card.value)));
    if (spec.image) for (const {frame} of cards) {
      const photo = frame.items.find(item=>item.type==='image');
      assert.equal(photo.src,image.src);
      assert.equal(photo.text,image.text);
    }
  });
}

test('deck styles and palettes keep their order and respect a local variation of zero',()=>{
  const rows = draft({layout:'hero',visual:'fox',variation:0});
  for (const [mode,choices] of [['direction',directions.filter(d=>d!=='auto')],['theme',themes]]) {
    const cards = compare(mode,rows,options,options[mode]);
    assert.deepEqual(cards.map(card=>card.value),choices);
  }
});

test('local choices use the same seed precedence and limits as the full slide designer',()=>{
  for (const [local,deck,selected] of [
    [0,65535,0],[65534,0,65534],[undefined,65533,65533],[-1,1,1],
    [65536,65532,65532],[undefined,undefined,0],[undefined,65536,0]
  ]) {
    const rows = draft({layout:'process',points,variation:local});
    const cards = compare('slide',rows,{...options,variation:deck},selected);
    assert.equal(cards.length,4);
    assert.ok(cards.every(card=>validVariation(card.value)));
  }
});

test('returning to a portrait layout restores the original background and caption colors',()=>{
  const rows = [{layout:'editorial',title:'Night service',detail:'The last car leaves at one.',image}];
  const settings = {...options,variation:3};
  function alternatives(rows) {
    return previewAlternatives('slide',{rows,index:0,options:settings,slides:designSlides(rows,settings)});
  }
  const cards = alternatives(rows);
  const original = cards.find(card=>card.chosen);
  const variation = cards.find(card=>!card.chosen).value;
  const next = alternatives([{...rows[0],variation}]);
  const restored = next.find(card=>!card.chosen);
  assert.equal(restored.value,original.value);
  assert.deepEqual(appearance(restored.frame),appearance(original.frame));
  // An explicit choice still takes priority over a matching deck layout.
  const local = alternatives([{...rows[0],variation:1}]);
  assert.equal(local.find(card=>card.chosen).value,1);
});

test('artwork cards match the edited slide and cannot overwrite a photo or diagram',()=>{
  const rows = draft({layout:'editorial',visual:'rain'});
  const show = rows=>previewAlternatives('visual',{index:1,rows,options,slides:designSlides(rows,options)});
  const before = structuredClone(rows);
  const cards = show(rows);
  assert.deepEqual(cards.map(card=>card.value),visuals);
  assert.deepEqual(cards.filter(card=>card.chosen).map(card=>card.value),['rain']);
  for (const {value,frame} of cards) {
    const copy = structuredClone(rows);
    copy[1].visual = value;
    assert.deepEqual(appearance(frame),appearance(designSlides(copy,options)[1].frame));
  }
  assert.deepEqual(rows,before);
  assert.deepEqual(show(draft({layout:'editorial',image})),[]);
  assert.deepEqual(show(draft({layout:'process',points})),[]);
});
