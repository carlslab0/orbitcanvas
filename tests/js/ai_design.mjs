import test from 'node:test';
import assert from 'node:assert/strict';
import { designSlides, designPalette } from '../../web/ai/ai-design.js';
import { chartItems, chartSpec } from '../../web/canvas/charts.js';
import { createBlankDeck, parseDeck } from '../../web/core/model.js';
import { effectCues, objectsInStop } from '../../web/core/animation.js';
import { visualBox } from '../../web/core/story.js';

const layouts = ['hero','section','editorial','comparison','process','diagram','metric',
  'bar','line','donut','table','quote','closing'];
const data = [{ label:'April',value:36 }, { label:'May',value:29 }, { label:'June',value:46 }];
const sample = { title:'A garden for everyone', detail:'Ask a neighbor to help plant the first seeds.' };
const slides = layouts.map((layout,i) => ({
  ...sample, layout, chapter:i === 0 ? 'Starting out' : i === 6 ? 'A shared harvest' : undefined,
  data:layout === 'metric' ? data.slice(0,1) : data,
  points:layout === 'comparison' ? ['Pots','Beds'] : ['diagram','process'].includes(layout) ?
    ['Find sunlight','Pick seeds','Water daily','Share the harvest'] : [],
}));

function roundTrip(rows) {
  const deck = {...createBlankDeck(),frames:rows.map(r => r.frame),story:rows.map(r => r.stop)};
  assert.deepEqual(parseDeck(JSON.stringify(deck)),deck);
  return deck;
}

function checkBounds(frame) {
  assert.equal(frame.w/frame.h,16/9);
  const title = frame.headings.title;
  assert.ok(title.x + title.width <= 100 && title.size >= 10);
  const boxes = [];
  for (const item of frame.items) {
    const {x,y,w,h} = visualBox(item);
    assert.ok(x>=0 && y>=0 && w>0 && h>0 && x+w<=frame.w && y+h<=frame.h, item.id);
    if (item.type !== 'text') continue;
    assert.ok(item.fontSize >= 6 && item.text.trim());
    for (const rect of boxes) {
      const area = Math.max(0,Math.min(x+w,rect.x+rect.w)-Math.max(x,rect.x)) *
        Math.max(0,Math.min(y+h,rect.y+rect.h)-Math.max(y,rect.y));
      assert.ok(area < .01, 'Text overlap: ' + item.text + ' / ' + rect.text);
    }
    boxes.push(item);
  }
}

for (const theme of ['Studio','Editorial','Botanical','Midnight']) {
  test(theme + ' uses editable frame content and preserves all 13 layouts across save/load', () => {
    const original = structuredClone(slides);
    const rows = designSlides(slides,{theme});
    assert.deepEqual(slides, original);
    assert.equal(rows.length,layouts.length);
    roundTrip(rows);
    rows.forEach(({frame,stop,chapter},i) => {
      checkBounds(frame);
      assert.equal(frame.title, slides[i].title);
      assert.equal(frame.eyebrow,i < 6 ? 'Starting out' : 'A shared harvest');
      assert.equal(chapter, slides[i].chapter);
      assert.equal(stop.target.frameId,frame.id);
      assert.equal(stop.stage,'clean');
      assert.ok(frame.items.some(item => item.text === sample.detail));
      for (const point of slides[i].points) assert.ok(frame.items.some(item => item.text === point));
      if (['hero','section','editorial','closing'].includes(layouts[i])) {
        assert.equal(frame.items[0].text, sample.detail);
        assert.ok(frame.items.some(item => item.type === 'drawing' && item.groupId));
      }
    });
    assert.equal(rows[0].frame.backdrop.color, designPalette(theme).dark);
    assert.equal(rows[2].frame.backdrop.color, designPalette(theme).paper);
  });
}

test('repeated previews preserve styling and geometry but never share editable object IDs', () => {
  const make = () => designSlides([sample],{theme:'Studio'})[0].frame;
  const a = make(), b = make();
  assert.notEqual(a.id,b.id);
  const omitIds = frame => JSON.stringify(frame,(k,v) => ['groupId','id'].includes(k) ? undefined : v);
  assert.equal(omitIds(a),omitIds(b));
  const palette = designPalette('Botanical');
  palette.pop = '#000000';
  assert.notEqual(designPalette('Botanical').pop,palette.pop);
  assert.deepEqual(designPalette('constructor'),designPalette('Studio'));
});

test('native illustrations are grouped shapes and drawings with no external media or links', () => {
  const visuals = ['orbit','growth','globe','target','spark','layers','leaf'];
  const rows = designSlides(visuals.map(visual => ({...sample,visual,layout:'hero'})));
  roundTrip(rows);
  const groups = new Set();
  for (const {frame} of rows) {
    checkBounds(frame);
    const art = frame.items.filter(item => item.groupId);
    assert.ok(art.length >= 5);
    assert.equal(new Set(art.map(item => item.groupId)).size,1);
    groups.add(art[0].groupId);
    for (const part of art) {
      assert.ok(['shape','circle','drawing'].includes(part.type));
      assert.ok(!part.href && !part.src && !part.locked);
      if (part.variant === 'pen') assert.ok(part.ink.split(' ').length > 1);
    }
  }
  assert.equal(groups.size,visuals.length);
});

test('chart groups retain source values and can be edited with the native chart editor', () => {
  for (const layout of ['bar','line','donut','table']) {
    const [row] = designSlides([{...sample,layout,data,labelHeader:'Month',valueHeader:'Visitors'}]);
    const items = row.frame.items.filter(item => item.groupId?.startsWith('chart-'));
    const spec = chartSpec(items);
    assert.equal(spec.type,layout);
    assert.equal(spec.title,'Visitors');
    assert.deepEqual(spec.rows.map(r => [r.label, Number(r.value)]),data.map(r => [r.label,r.value]));
    const edited = chartItems({...spec,rows:data.map(r => ({...r,value:r.value+1}))},items);
    assert.equal(edited[0].groupId,items[0].groupId);
    assert.equal(Number(chartSpec(edited).rows[0].value),37);
    assert.equal(edited[0].w,items[0].w);
    assert.equal(edited[0].x,items[0].x);
  }
});

test('missing data never generates illustrative numbers and invalid donut totals use a bar chart', () => {
  const rows = designSlides(['metric','table','line','bar','donut'].map(layout => ({...sample,layout})));
  assert.ok(rows.every(row => row.frame.items.every(item => !item.chartData)));
  assert.ok(rows.every(row => row.frame.items[0].text === sample.detail));
  const [metric] = designSlides([{...sample,layout:'metric',data:[{label:'Refunds',value:-1.25}]}]);
  assert.ok(metric.frame.items.some(item => item.text === '-1.25'));
  assert.ok(metric.frame.items.some(item => item.text === 'Refunds'));
  const [bar] = designSlides([{...sample,layout:'donut',data:data.map(r => ({...r,value:-r.value}))}]);
  assert.equal(chartSpec(bar.frame.items.filter(i => i.groupId)).type,'bar');
  assert.throws(() => designSlides([{...sample,layout:'metric',data:[{label:'July',value:null}]}]), /numeric/);
});

test('speaker notes, explicit blank notes, one reveal cue and camera movement survive serialization', () => {
  const source = [{...slides[0],notes:'Ask a question.',transition:'cut'},
    {...slides[4],notes:'',transition:'wide'}, {...slides[12],transition:'smooth'}];
  const result = designSlides(source,{motion:'Cinematic'});
  const deck = roundTrip(result);
  assert.deepEqual(deck.story.map(stop => stop.notes),['Ask a question.','',sample.detail]);
  assert.deepEqual(deck.story.map(stop => stop.transition.travel),['cut','wide','custom']);
  for (const stop of deck.story) {
    const available = new Set(objectsInStop(deck,stop).map(pair => pair.item.id));
    assert.equal(effectCues(stop.effects).length,1);
    assert.ok(stop.effects.every(e => e.motion === 'rise' && available.has(e.itemId)));
  }
  assert.equal(deck.story[1].effects.length,4);
  const subtle = designSlides(source,{motion:'Subtle'});
  assert.ok(subtle[2].stop.transition.pullback < result[2].stop.transition.pullback);
  assert.ok(subtle[2].stop.effects.every(e => e.kind === 'fade-in' && !e.motion));
  const still = designSlides(source,{motion:'None'});
  assert.ok(still.every(({stop}) => !stop.effects.length && stop.transition.travel === 'cut'));
});

test('long, multilingual and manually edited outlines retain text without clipping boxes', () => {
  const detail = '朝の水やりを交代しましょう。'.repeat(12) + '\nمن سيسقي النباتات؟';
  const rows = designSlides(slides.map(slide => ({...slide,title:'みんなで育てる屋上菜園'.repeat(7),detail})));
  roundTrip(rows);
  for (const {frame} of rows) {
    checkBounds(frame);
    assert.ok(frame.items.some(item => item.text === detail));
  }
  const [row] = designSlides([{...sample,layout:'comparison',points:['Single option']}]);
  assert.equal(row.frame.items[0].text,sample.detail+'\nSingle option');
  assert.throws(() => designSlides([]),/1 to 100/);
  assert.throws(() => designSlides([{title:'  '}]),/title/);
  assert.throws(() => designSlides([{...sample,detail:'x'.repeat(601)}]),/Shorten/);
});

const directions = ['editorial','gallery','blueprint','kinetic'];
const appearance = frame => JSON.stringify(frame,(key,value) => ['groupId','id'].includes(key) ? undefined : value);

test('direction and local remixes change geometry deterministically and leave adjacent slides alone', () => {
  const input = Array.from({length:5},()=>({...sample,layout:'editorial',visual:'globe'}));
  const original = structuredClone(input);
  const looks = new Set();
  for (const direction of directions) {
    const options = {direction,variation:7};
    const render = rows => designSlides(rows,options).map(({frame})=>appearance(frame));
    const a = render(input);
    assert.deepEqual(render(input),a);
    const change = render(input.map((row,i)=>i===1 ? {...row,variation:8} : row));
    assert.deepEqual(change.map((frame,i)=>frame===a[i]),[true,false,true,true,true]);
    const frames = designSlides(input,options).map(({frame})=>frame);
    const positions = frames.map(({headings:{title},items:[copy]}) =>
      [title.x,title.y,title.width,title.align,copy.x,copy.y,copy.w].join(','));
    assert.equal(new Set(positions).size,5);
    looks.add(positions.join('/'));
    assert.deepEqual(render(input.map(row=>({...row,variation:65536}))),a);
  }
  assert.equal(looks.size,4);
  assert.deepEqual(input,original);
});

test('directed layouts round-trip as editable slides with chapters, details and exact chart data', () => {
  for (const direction of directions) {
    let previous;
    for (let variation=0;variation<5;variation++) {
      const rows = designSlides(slides,{direction,variation,theme:'Botanical'});
      roundTrip(rows);
      rows.forEach(({frame,stop},i) => {
        checkBounds(frame);
        assert.equal(frame.eyebrow,i<6 ? 'Starting out' : 'A shared harvest');
        assert.equal(frame.items[0].text,sample.detail);
        assert.equal(stop.target.frameId,frame.id);
        for (const point of slides[i].points) assert.ok(frame.items.some(item=>item.text === point));
        if (previous) assert.notEqual(appearance(frame),appearance(previous[i].frame),direction+' / '+layouts[i]);
        if (['bar','line','donut','table'].includes(layouts[i])) {
          const parts = frame.items.filter(item=>item.groupId?.startsWith('chart-'));
          assert.equal(chartSpec(parts).type,layouts[i]);
          assert.deepEqual(parts[0].chartData.cells,data.map(({label,value})=>[label,String(value)]));
        }
      });
      previous = rows;
    }
  }
});

test('directed artwork is local, grouped and replaceable across image orientations and remixes', () => {
  const visuals = ['architecture','network','bloom','signal','landscape','leaf','globe','orbit','target','spark','layers','growth'];
  const image = {w:1200,h:400,text:'Garden',src:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M/wHwAF/gL+X2NDWQAAAABJRU5ErkJggg=='};
  for (const direction of directions) for (const variation of [0,1]) {
    const source = visuals.map((visual,i)=>({...sample,visual,layout:['hero','editorial','section','closing'][i%4]}));
    const rows = designSlides(source,{direction,variation});
    roundTrip(rows);
    for (const {frame} of rows) {
      checkBounds(frame);
      const parts = frame.items.filter(item=>item.groupId);
      assert.equal(new Set(parts.map(item=>item.groupId)).size,1);
      assert.ok(parts.length >= 5 && parts.every(item=>!item.locked && !item.src && !item.href));
    }
    const replaced = designSlides(source.map((row,i)=>({...row,image:{...image,h:i%2 ? 2000 : 400},
      animation:'focus',motionPlan:{sequence:'click'}})),{direction,variation});
    roundTrip(replaced);
    replaced.forEach(({frame,stop},i)=>{
      checkBounds(frame);
      const pictures = frame.items.filter(item=>item.src);
      assert.equal(pictures.length,1);
      assert.equal(pictures[0].src,image.src);
      assert.ok(Math.abs(pictures[0].w/pictures[0].h - (i%2 ? .6 : 3)) < 1e-8);
      assert.equal(stop.effects[0].itemId,pictures[0].id);
      assert.ok(!frame.items.some(item=>item.groupId));
    });
  }
});

test('dense German text stays editable and repeated process labels retain separate motion targets', () => {
  const title = 'Energieversorgungskonzept der Stadtentwicklung und Klimawandel im internationalen Feld der Entwicklungszusammenarbeit';
  const detail = 'Überall in der Stadt entstehen Orte, an denen sich Menschen begegnen und austauschen können. '.repeat(5).trim();
  const point = 'Neue Rahmenbedingungen für die gemeinsame Planung und Durchführung der nächsten Schritte';
  for (const direction of directions) {
    const rows = designSlides(slides.map(slide=>({...slide,title,detail,points:slide.points.map(()=>point),
      animation:'cascade',motionPlan:{sequence:'click'}})),{direction,variation:65535,theme:'Midnight'});
    roundTrip(rows);
    rows.forEach(({frame,stop},i)=>{
      checkBounds(frame);
      assert.equal(frame.title,title);
      assert.equal(frame.items[0].text,detail);
      const labels = frame.items.filter(item=>item.text===point);
      assert.equal(labels.length,slides[i].points.length);
      for (const label of labels) assert.equal(stop.effects.filter(effect=>effect.itemId===label.id).length,1);
    });
  }
});
