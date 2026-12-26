import test from 'node:test';
import assert from 'node:assert/strict';
import { animateVisit, maxStagger, visitBuilds, visitSettings } from '../../web/ai/ai-animation.js';
import { designSlides } from '../../web/ai/ai-design.js';
import { timelineForStop } from '../../web/core/animation.js';

const data = Array.from({length:10},(_,i)=>({label:'Row '+i,value:i+1}));
const chart = {title:'Ten values',layout:'bar',data};

function starts(frame,stop) {
  const {cues} = timelineForStop({frames:[frame]},stop);
  assert.equal(cues.length,1);
  return [...new Set(cues[0].map(effect=>effect.wait))];
}

test('manual stagger fits all ten chart rows, with or without a generated plan',()=>{
  assert.deepEqual([0,1,2,3,10].map(maxStagger),[5000,5000,5000,2500,555]);
  const timingOverrides = {staggerMs:1000,order:'reverse',duration:815};
  for (const motionPlan of [undefined,{sequence:'stagger',revealMs:5000}]) {
    const [{frame,stop,motionSettings}] = designSlides([{...chart,motionPlan,timingOverrides}]);
    assert.equal(motionSettings.groupCount,10);
    assert.equal(motionSettings.staggerMs,555);
    assert.deepEqual(starts(frame,stop),data.map((_,i)=>i*555));
    assert.match(stop.effects[0].itemId,/^plot-\w+9-/);
    assert.equal(stop.transition.duration,815);
    if (motionPlan) assert.equal(motionSettings.revealMs,3005);
    assert.equal(timingOverrides.staggerMs,1000);
  }
  const [shorter] = designSlides([{...chart,data:data.slice(0,6),timingOverrides}]);
  assert.equal(shorter.motionSettings.staggerMs,1000);
  assert.equal(shorter.stop.effects.at(-1).delay,5000);
});

test('manual entrance lengths and valid steps survive the generated cue budget and deck pace',()=>{
  const motionPlan = {sequence:'stagger',staggerMs:5000,revealMs:300};
  for (const [staggerMs,revealMs] of [[0,50],[55,410],[500,5000],[5000,5000]]) {
    const timingOverrides = {staggerMs,revealMs};
    const [{frame,stop,motionSettings}] = designSlides([{...chart,motionPlan,timingOverrides}],{pace:'slow'});
    const step = Math.min(555,staggerMs);
    assert.equal(motionSettings.staggerMs,step);
    assert.equal(motionSettings.revealMs,revealMs);
    assert.ok(stop.effects.every(e=>e.duration===revealMs));
    assert.deepEqual(starts(frame,stop),step ? data.map((_,i)=>i*step) : [0]);
  }
});

test('Animate spaces an existing stop by the selected group count without overwriting the request',()=>{
  const [{frame,stop}] = designSlides([{...chart,animation:'none'}]);
  const groups = visitBuilds({frames:[frame]},stop);
  const settings = visitSettings({animation:'fade',camera:'keep',staggerMs:1000},0);
  const play = selected=>starts(frame,animateVisit(stop,{rect:frame},selected,settings));
  const step = Math.floor(5000/(groups.length-1));
  assert.deepEqual(play(groups),groups.map((_,i)=>i*step));
  assert.deepEqual(play(groups.slice(0,3)),[0,1000,2000]);
  assert.equal(settings.staggerMs,1000);
});
