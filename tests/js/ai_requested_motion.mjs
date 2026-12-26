import test from 'node:test';
import assert from 'node:assert/strict';
import { animations } from '../../web/ai/ai-animation.js';
import { designSlides } from '../../web/ai/ai-design.js';
import { outlinePlan } from '../../web/ai/ai-outline.js';
import { styleDesign } from '../../web/ai/ai-presentation-style.js';
import { designInput, storyboard, storyPrompt } from '../../web/ai/ai-storyboard.js';

const brief = {count:3,language:'en',style:'Professional',direction:'gallery',variation:1};
const plain = 'The gate | Open it.\nThe reeds | Listen.\nThe sky | Look up.';
const reply = JSON.stringify({slides:['Gate','Reeds','Sky'].map((title,i)=>({
  title,detail:'Point '+(i+1),animation:'glide',motionPlan:{revealMs:880},transition:'wide'
}))});

test('a request for a still deck silences the camera and entrances, including in Zoom map',()=>{
  for (const text of ['No motion.','A garden, no animations please.','Ohne Animationen.','Keine Bewegung.']) {
    for (const presentationStyle of ['auto','slides','zoom']) {
      const request = {...brief,text,presentationStyle};
      const plan = storyboard(reply,request);
      const prompt = storyPrompt(request);
      assert.match(prompt,/Set animation to none/);
      assert.doesNotMatch(prompt,/revealMs|Zoom out between/);
      const options = {...request,...styleDesign(presentationStyle,plan)};
      const slides = designSlides(designInput(plan.outline,plan),options);
      assert.ok(slides.every(({stop})=>stop.transition.travel === 'cut' && !stop.effects.length),text);
    }
  }
});

test('a named entrance overrides a missing or conflicting suggestion and remains editable',()=>{
  for (const animation of animations.slice(2)) {
    for (const source of [plain,reply]) {
      const request = {...brief,text:'Use '+animation+' on every slide.'};
      const plan = storyboard(source,request);
      assert.ok(plan.specs.every(spec=>spec.animation === animation),animation);
      assert.ok(storyPrompt(request).includes('Use animation '+animation+' on every slide.'));
      plan.specs[1].animation = 'none';
      assert.equal(designInput(plan.outline,plan)[1].animation,'none');
    }
  }
  for (const text of ['Nutze Überblenden auf jeder Folie.','Verwende „Überblenden“ auf allen Folien.'])
    assert.ok(storyboard(plain,{...brief,text}).specs.every(spec=>spec.animation === 'fade'),text);
});

test('negations, slide-specific requests, reference text and competing instructions stay local',()=>{
  for (const text of ['No animations on slide 2.', 'Use fade on the last slide.',
    'Do not use fade on every slide.', 'Do not use wipe on all slides.',
    'Use fade on every slide. Use rise on every slide.', 'Focus on every slide.']) {
    const plan = storyboard(reply,{...brief,text});
    assert.equal(plan.still,undefined);
    assert.ok(plan.specs.every(spec=>spec.animation === 'glide'),text);
  }
  const plan = outlinePlan('No animations\nUse fade on every slide\nGo',{...brief});
  assert.equal(plan.still,undefined);
  assert.ok(plan.specs.every(spec=>!spec.animation));
});
