import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHistory } from '../../web/ai/ai-history.js';
import { defaults, creativeKeys, savedSettings, nextVariation, advanceVariation } from '../../web/ai/ai-creative-settings.js';
import { storyPrompt, storyboard, designInput } from '../../web/ai/ai-storyboard.js';
import { designSlides } from '../../web/ai/ai-design.js';

const brief = {task:'draft',text:'Show how a city can protect its rivers',style:'Professional',count:3,language:'en'};
const choices = {direction:'gallery',narrative:'investigate',creativity:'bold',audience:'students',
  theme:'Midnight',pace:'slow',density:'minimal'};

test('creative history restores authored settings only and deduplicates automatic runs', () => {
  const values = new Map();
  const storage = {
    getItem:key=>values.get(key) ?? null,
    setItem:(key,value)=>values.set(key,value),
  };
  // A wall-clock timestamp or ID can itself contain the excluded variation digits.
  const prompts = createHistory({storage,now:()=>1700000000000});
  prompts.setEnabled(true);
  prompts.save({...brief, ...choices, variation:1111, autoImages:3, planImages:true, imagePrompt:'private'});
  prompts.save({...brief, ...choices, variation:2222, pictureModel:'private', motionPlan:{timing:50}});
  assert.equal(prompts.list().length,1);
  assert.doesNotMatch(storage.getItem('orbit.ai.history'),/1111|2222|private|[iI]mages|motionPlan/);
  assert.deepEqual(savedSettings(createHistory({storage}).list()[0]), choices);
  prompts.save({...brief,...defaults});
  assert.equal(prompts.list().length,2);
  assert.equal(prompts.list('investigate').length,1);
  prompts.save({...brief, ...choices, direction:'blueprint'});
  assert.equal(prompts.list().length,3);
  assert.equal(prompts.list('gallery').length,1);
  assert.deepEqual(savedSettings(Object.fromEntries(creativeKeys.map(k=>[k,'constructor']))),{});
  assert.deepEqual(savedSettings({direction:['gallery'],theme:'__proto__',pace:'fast',count:10}),{});
  assert.deepEqual(savedSettings(defaults),{});
});

test('successive drafts vary, and review and commit render the same scene independent of further generations', () => {
  const reply=JSON.stringify(['Headwaters','A shared river','Community action'].map(title=>({title,detail:'Follow the water downstream.'})));
  const job = {...brief,...defaults,variation:nextVariation()};
  const plan=storyboard(reply,job);
  const design=()=>designSlides(designInput(plan.outline,plan),{...plan,presentationStyle:'auto',motion:'Cinematic'});
  const describe=()=>design().map(({frame,stop})=>({
    headings:frame.headings, backdrop:frame.backdrop,
    items:frame.items.map(({x,y,w,h,type,text,color})=>[x,y,w,h,type,text,color]),
    path:stop.transition, effects:stop.effects.map(({motion,duration,delay})=>[motion,duration,delay])
  }));
  const initial=describe();
  const next={...job,variation:nextVariation()};
  assert.notEqual(storyPrompt(job),storyPrompt(next));
  assert.deepEqual(describe(),initial);
  plan.specs[1].variation=advanceVariation(plan.variation);
  const changed=describe();
  assert.deepEqual(initial[0],changed[0]);
  assert.notDeepEqual(initial[1],changed[1]);
  assert.deepEqual(initial[2],changed[2]);
});
