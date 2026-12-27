import test from 'node:test';
import assert from 'node:assert/strict';
import { designSlides } from '../../web/ai/ai-design.js';
import { setupTour, tourTargets } from '../../web/ai/ai-tour.js';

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
  globalThis.document = {createElement:()=>({append(){}})};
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
