import test from 'node:test';
import assert from 'node:assert/strict';
import { designSlides } from '../../web/ai/ai-design.js';
import { closeupCamera, setupTour, tourTargets, tourTiming } from '../../web/ai/ai-tour.js';
import { viewForStop } from '../../web/core/story.js';
import { stageCamera } from '../../web/present/playback.js';
import { chapterCameraDuration, chapterCameraStops } from '../../web/story/camera-stops.js';

const options = {presentationStyle:'zoom',motion:'Cinematic'};
const metrics = count => Array.from({length:count},(_,i)=>({
  chapter:'Week '+(i+1),title:'Harvest '+(i+1),layout:'metric',data:[{label:'Baskets',value:i+1}]
}));
const chart = {layout:'bar',chartTitle:'Monthly harvest',data:[{label:'May',value:8},{label:'June',value:13}]};

function suggestions(rows) {
  const {candidates,suggested} = tourTargets(designSlides(rows,options),rows);
  assert.ok(candidates.every(Boolean));
  return [...suggested];
}

test('equal details span the beginning, middle and end of long drafts',()=>{
  for (let count=4; count<=12; count++) {
    const rows = metrics(count);
    assert.deepEqual(suggestions(rows),[0,Math.floor((count-1)/2),count-1]);
  }
});

test('each third favours evidence over decoration and a repeated chart gives way to new content',()=>{
  const rows = metrics(6);
  Object.assign(rows[0],{layout:'hero',visual:'bloom'});
  Object.assign(rows[2],chart);
  Object.assign(rows[5],chart);
  assert.deepEqual(suggestions(rows),[1,2,4]);
  rows[5].data = [{label:'July',value:18},{label:'August',value:21}];
  assert.deepEqual(suggestions(rows),[1,2,5]);
});

test('a late chart can win the fourth chapter and empty chapters consume no slots',()=>{
  const rows = metrics(7);
  Object.assign(rows[6],chart);
  const slides = designSlides(rows,options);
  for (const i of [1,3,4]) slides[i].frame.items = [];
  assert.deepEqual([...tourTargets(slides,rows).suggested],[0,2,6]);
  rows[6].chapter = undefined;
  assert.deepEqual([...tourTargets(slides,rows).suggested],[0,2,6]);
  rows[2].chapter = rows[1].chapter = undefined;
  assert.deepEqual([...tourTargets(slides,rows).suggested],[0,6]);
});

test('manual inclusions and exclusions survive motion off and classic slides',t=>{
  const rows = metrics(5), slides = designSlides(rows,options);
  const previous = globalThis.document;
  globalThis.document = {createElement:()=>({append(){},setAttribute(){}})};
  t.after(()=>{
    if (previous === undefined) delete globalThis.document;
    else globalThis.document = previous;
  });
  const fields = {'tour-choices':{querySelectorAll:()=>[],replaceChildren(){},append(){}}};
  const el = key => fields[key] ??= {};
  const tour = setupTour(el,()=>{});
  const plan = {specs:[{closeup:false},{closeup:true},{},{closeup:true},{}]};
  const update = changes => tour.update(slides,rows,plan,{...options,...changes});
  tour.start(plan);
  assert.equal(update(),undefined);
  el('closeups').checked = true;
  const expected = [1,2,3,4].map(i=>slides[i].frame.id);
  assert.deepEqual([...update().details.keys()],expected);
  el('wide-chapters').checked = true;
  for (const changes of [{motion:'None'},{presentationStyle:'slides'}]) {
    assert.equal(update(changes),undefined);
    assert.equal(el('closeups').disabled,true);
    assert.equal(el('wide-chapters').disabled,true);
    assert.deepEqual([...update().details.keys()],expected);
  }
});

test('the static close-up uses the player crop for both regions and objects on displaced slides',()=>{
  const rows = metrics(2);
  Object.assign(rows[1],chart);
  const slides = designSlides(rows,options);
  const {candidates} = tourTargets(slides,rows);
  assert.ok(candidates[0].rect && candidates[1].itemId);
  slides.forEach(({frame},i)=>{
    Object.assign(frame,{x:1900,y:-800});
    const detail = candidates[i], {rect,itemId} = detail;
    const target = rect ? {type:'region',rect:{...rect,x:rect.x+frame.x,y:rect.y+frame.y}} :
      {type:'object',frameId:frame.id,itemId};
    const view = viewForStop({frames:[frame]},{target});
    const {x,y,scale} = stageCamera(view,1280,720);
    const camera = closeupCamera(frame,detail);
    assert.equal(camera.scale,scale);
    assert.ok(Math.abs(camera.x - (x + frame.x*scale)) < 1e-8);
    assert.ok(Math.abs(camera.y - (y + frame.y*scale)) < 1e-8);
    assert.equal(closeupCamera(frame),undefined);
    assert.equal(closeupCamera(frame,{itemId:'missing'}),undefined);
  });
});

test('review timing agrees with both close-up and chapter pullback stops',()=>{
  const rows = metrics(2), slides = designSlides(rows,options);
  const frames = slides.map(slide=>slide.frame);
  const {candidates} = tourTargets(slides,rows);
  const details = new Map([[frames[1].id,candidates[1]]]);
  for (const [motion,pace,close,wide] of [
    ['Subtle','brisk',555,745], ['Cinematic','auto',913,1225], ['Cinematic','slow',1168,1568]
  ]) {
    const design = {...options,motion,tour:{details,chapters:true,pace}};
    const after = chapterCameraStops([{title:'Harvest',rows:slides}],frames,design);
    const [detail,overview] = after.get(slides[1].stop.id);
    assert.equal(detail.transition.duration,chapterCameraDuration(motion,pace));
    assert.equal(detail.transition.duration,close);
    assert.equal(overview.transition.duration,wide);
  }
});

test('only reachable close-ups and multi-slide chapters contribute to travel time',()=>{
  const rows = metrics(5);
  rows[1].chapter = rows[4].chapter = undefined;
  const slides = designSlides(rows,options);
  const {candidates} = tourTargets(slides,rows);
  const details = new Map([
    [slides[0].frame.id,candidates[0]],
    [slides[1].frame.id,{itemId:'deleted'}],
    [slides[2].frame.id,{rect:{x:-1,y:0,w:200,h:180}}],
  ]);
  const design = {...options,tour:{details,chapters:true,pace:'slow'}};
  const original = structuredClone({slides,design});
  assert.deepEqual(tourTiming(slides,design),{closeups:1,pullbacks:2,duration:1168+2*1568});
  for (const disabled of [{motion:'None'},{presentationStyle:'slides'}]) {
    assert.deepEqual(tourTiming(slides,{...design,...disabled}),{closeups:0,pullbacks:0,duration:0});
  }
  assert.deepEqual({slides,design},original);
});

test('pullbacks account for inferred chapter breaks, single slides and one continuous chapter',()=>{
  const rows = metrics(3);
  const slides = designSlides(rows,options);
  const design = {...options,tour:{chapters:true}};
  const none = {closeups:0,pullbacks:0,duration:0};
  assert.deepEqual(tourTiming(slides,design),none);
  assert.deepEqual(tourTiming(slides.slice(0,1),design),none);
  slides[1].chapter = undefined;
  assert.deepEqual(tourTiming(slides.slice(0,2),design),none);
  assert.deepEqual(tourTiming(slides.slice(0,2),{...design,presentationStyle:'auto'}),
    {closeups:0,pullbacks:1,duration:1225});
});
