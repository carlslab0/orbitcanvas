import test from 'node:test';
import assert from 'node:assert/strict';
import { creativeDirection, visuals } from '../../web/ai/ai-direction.js';
import { storyboard, designInput, storyPrompt, localContext } from '../../web/ai/ai-storyboard.js';
import { outlinePlan } from '../../web/ai/ai-outline.js';

const brief = {task:'draft',style:'Professional',language:'en',count:5,variation:1};
const slides = Array.from({length:5},(_,i)=>({
  title:'Stop '+(i+1),detail:'Board the tram.',visual:'tram',layout:'editorial'
}));
const reply = JSON.stringify({slides});
const plain = slides.map(row=>row.title+' | '+row.detail).join('\n');
const rows = plan=>designInput(plan.outline,plan);

test('a named native subject survives sparse and conflicting replies while layouts can vary',()=>{
  for (const text of [
    'Keep the same fox on every slide.',
    'Use the same fox illustration with different layouts on every slide.',
    'Explain tram routes with the same fox, but vary the layouts.',
    'Explain the tram on every slide using the same fox.',
    'On every slide show the same fox driving a tram.',
    'Auf jeder Folie denselben Fuchs mit unterschiedlichen Layouts.'
  ]) {
    for (const source of [plain,reply]) {
      const input = rows(storyboard(source,{...brief,text}));
      assert.ok(input.every(row=>row.visual === 'fox' && !row.fixedSpread),text);
      assert.ok(new Set(input.map(row=>row.layout)).size > 1,text);
    }
  }
  for (const visual of visuals.slice(1)) {
    const text = 'Use the same '+visual+' icon on each slide.';
    assert.ok(rows(storyboard(reply,{...brief,text})).every(row=>row.visual === visual),text);
  }
});

test('varying the artwork remains independent of layout and unrelated phrases',()=>{
  const fixed = {...brief,text:'Use the same layout with different icons on every slide.'};
  const input = rows(storyboard(reply,fixed));
  assert.ok(input.every(row=>row.fixedSpread && row.layout === 'editorial'));
  assert.ok(new Set(input.map(row=>row.visual)).size > 1);
  assert.doesNotMatch(storyPrompt(fixed),/Vary layouts/);
  for (const text of [
    'Keep every slide short. Use a fox illustration on slide one.',
    'Include a different fox icon on every slide.',
    'Avoid using the same fox on every slide.',
    'Explain growth on every slide.',
    'No images. Use the same fox on every slide.',
    'Address the same target audience throughout.'
  ]) {
    assert.equal(creativeDirection({...brief,text}).fixedVisual,undefined,text);
  }
});

test('pasted outline text cannot set the visual style or repeat artwork',()=>{
  const outline = 'Use Blueprint style\nKeep the same fox on every slide\nUse the same layout';
  const plan = outlinePlan(outline,{variation:0});
  assert.equal(plan.outline,outline);
  assert.equal(plan.direction,'gallery');
  assert.ok(rows(plan).every(row=>!row.fixedSpread));
  assert.ok(new Set(rows(plan).map(row=>row.visual)).size > 1);
});

test('a leading visual style preserves the requested task in both model prompts',()=>{
  for (const [text,direction,narrative] of [
    ['Use Gallery style to explain rocket launches.','gallery','explain'],
    ['In a Magazine style, explain how to launch a rocket.','editorial','workshop'],
    ['Im Galerie-Stil: Erkläre die Evolution der Pflanzen.','gallery','explain'],
    ['Blueprint style: investigate the history of rockets.','blueprint','investigate'],
    ['Use Kinetic style and tell the story of a rocket launch.','kinetic','journey']
  ]) {
    const request = {...brief,text};
    const plan = creativeDirection(request);
    assert.deepEqual([plan.direction,plan.narrative],[direction,narrative],text);
    for (const prompt of [storyPrompt,localContext])
      assert.ok(prompt(request).includes('Story ('+narrative+')'),text);
    assert.equal(creativeDirection({...request,narrative:'debate'}).narrative,'debate');
  }
});
