import test from 'node:test';
import assert from 'node:assert/strict';
import { designSlides } from '../../web/ai/ai-design.js';
import { tourTargets } from '../../web/ai/ai-tour.js';
import { createSampleDeck, parseDeck } from '../../web/core/model.js';
import { storySteps, viewForStop } from '../../web/core/story.js';
import { layoutChapters, assembleChapters } from '../../web/story/chapters.js';

const data = [{label:'May',value:8},{label:'June',value:13}];
const metric = {title:'First harvest',layout:'metric',data:data.slice(0,1)};
const chart = {title:'Growth',layout:'bar',data,chartTitle:'Baskets per month'};
const comparison = {title:'Protection',layout:'comparison',points:['Use the shade','Build a shelter']};
const options = {presentationStyle:'auto',motion:'Cinematic'};

function draft() {
  const deck = createSampleDeck();
  deck.frames[0].y = -320;
  const source = [
    {...metric,chapter:'Results'}, chart,
    {...comparison,chapter:'Risks'},
    {title:'Choose a bed',chapter:'Next steps'}, {title:'Sow again'}
  ].map((row,i)=>({...row,notes:'Cue ' + (i+1)}));
  const slides = designSlides(source,options);
  const rows = slides.map(({frame,stop,chapter})=>({frame,stop,chapter,nodes:[stop]}));
  const {candidates} = tourTargets(slides,source);
  // The chosen details need not be in story order.
  const details = new Map([2,1,0].map(i=>[rows[i].frame.id,candidates[i]]));
  return {deck,rows,design:{...options,tour:{details,chapters:true,pace:'slow'}}};
}

function insert({deck,rows,design},mode='map') {
  const before = structuredClone({deck,rows,design});
  const plan = layoutChapters(deck,rows,mode,design);
  const next = assembleChapters(deck,plan);
  assert.deepEqual({deck,rows,design},before);
  assert.deepEqual(next.frames.slice(0,deck.frames.length),deck.frames);
  assert.deepEqual(next.story.slice(0,deck.story.length),deck.story);
  assert.deepEqual(parseDeck(JSON.stringify(next)),next);
  return next;
}

for (const mode of ['map','row','timeline']) {
  test(mode + ' inserts camera stops in their chapters using final canvas positions',()=>{
    const input = draft();
    const {rows,design} = input;
    const next = insert(input,mode);
    const [a,b,c,d,e] = rows.map(row=>row.frame.id);
    const frame = next.frames.find(frame=>frame.id === a);
    const {details} = design.tour;
    const {rect} = details.get(a);
    const [results,risks,steps] = next.story.slice(-3).map(section=>section.children);
    assert.deepEqual(results.map(stop=>stop.target),[
      rows[0].stop.target,
      {type:'region',rect:{...rect,x:frame.x+rect.x,y:frame.y+rect.y}},
      rows[1].stop.target,
      {type:'object',frameId:b,itemId:details.get(b).itemId},
      {type:'wide',frameIds:[a,b]}
    ]);
    assert.deepEqual(risks.map(stop=>stop.target),[
      rows[2].stop.target,{type:'object',frameId:c,itemId:details.get(c).itemId}
    ]);
    assert.deepEqual(steps.map(stop=>stop.target),[
      rows[3].stop.target,rows[4].stop.target,{type:'wide',frameIds:[d,e]}
    ]);
    const visits = [...results,...risks,...steps];
    assert.deepEqual(visits.filter(s=>s.target.type === 'frame'),rows.map(row=>row.stop));
    const extras = visits.filter(s=>s.target.type !== 'frame');
    assert.deepEqual(extras.map(s=>viewForStop(next,s).frameIds),[[a],[b],[a,b],[c],[d,e]]);
    for (const stop of extras) {
      assert.equal(stop.automatic,true);
      assert.equal(stop.notes,'');
      assert.deepEqual(stop.effects,[]);
      assert.equal(stop.transition.travel,'custom');
    }
  });
}

test('ordinary drafts, classic slides and motion off retain only their original visits and any agenda',()=>{
  for (const overrides of [{tour:undefined},{presentationStyle:'slides'},{motion:'None'}]) {
    const input = draft();
    Object.assign(input.design,overrides);
    const next = insert(input);
    const start = storySteps(input.deck).length + (overrides.presentationStyle === 'slides' ? 0 : 1);
    assert.deepEqual(storySteps(next).slice(start),input.rows.map(row=>row.stop));
  }
});

test('close-ups and chapter pullbacks work independently and respect the selected pace',()=>{
  const input = draft();
  input.design.presentationStyle = 'zoom';
  const {tour} = input.design;
  function extra(pace,chapters,details) {
    input.design.tour = {pace,chapters,details};
    return storySteps(insert(input)).filter(s=>s.target.type !== 'frame');
  }
  for (const chapters of [false,true]) {
    const details = chapters ? new Map() : tour.details;
    const brisk = extra('brisk',chapters,details);
    const slow = extra('slow',chapters,details);
    assert.deepEqual(brisk.map(s=>s.target.type),chapters ? ['wide','wide'] : ['region','object','object']);
    assert.deepEqual(slow.map(s=>s.target),brisk.map(s=>s.target));
    assert.ok(slow.every((s,i)=>s.transition.duration > brisk[i].transition.duration));
  }
});

test('stale objects and clipped regions are skipped without losing valid stops',()=>{
  const input = draft();
  const {details} = input.design.tour;
  const [a,b,c] = input.rows.map(row=>row.frame.id);
  details.get(a).rect.x = -1;
  details.set(b,details.get(c));
  const extras = storySteps(insert(input)).filter(s=>s.target.type !== 'frame');
  assert.deepEqual(extras.map(s=>s.target.type),['wide','object','wide']);
  assert.equal(extras[1].target.frameId,c);
});

test('suggest one focus per chapter, preferring charts, photos, metrics and then points, up to three',()=>{
  const photo = {title:'Seed trays',layout:'hero',image:{w:500,h:300,text:'Trays',
    src:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M/wHwAF/gL+X2NDWQAAAABJRU5ErkJggg=='}};
  const source = [
    {...photo,chapter:'Growth'},chart,chart,
    {...metric,chapter:'Planting'},photo,
    {...comparison,chapter:'Protection'},metric,
    {...chart,chapter:'Harvest'}
  ];
  const slides = designSlides(source,options);
  const {candidates,suggested} = tourTargets(slides,source);
  assert.ok(candidates.every(Boolean));
  assert.deepEqual(suggested,new Set([1,4,6]));
  const empty = slides.map(()=>({frame:{items:[]}}));
  assert.deepEqual(tourTargets(empty,source).suggested,new Set());
});
