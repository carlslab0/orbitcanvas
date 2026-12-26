import test from 'node:test';
import assert from 'node:assert/strict';
import { localContext, sourceTable, storyboard, storyPrompt } from '../../web/ai/ai-storyboard.js';
import { localPlan } from '../../web/ai/ai-structured.js';

const brief = {task:'draft',text:'Explain the change',count:5,style:'Professional',variation:0};

test('storyboard and local prompts distinguish identical figures by their column headings', () => {
  for (const measure of ['Revenue','Costs']) {
    const table = sourceTable('Quarter,' + measure + '\nQ1,-3.5\nQ2,0');
    const source = JSON.stringify({labelHeader:'Quarter',valueHeader:measure,
      rows:[{label:'Q1',value:-3.5},{label:'Q2',value:0}]});
    table.privateNote = table.rows[0].annotation = 'UNRELATED';
    const request = {...brief,table};
    for (const prompt of [storyPrompt(request),localContext(request),localPlan(request).prompt]) {
      assert.equal(prompt.split(source).length,2);
      assert.doesNotMatch(prompt,/UNRELATED|donut/);
    }
    assert.match(localContext(request),/Slide 3 will chart/);
    assert.doesNotMatch(localPlan(request).prompt,/motionPlan|imagePrompt|speaker cue/);
  }
});

test('classic slides specify cuts while preserving requested entrances and timing', () => {
  const request = {...brief,presentationStyle:'slides',text:'Glide from the left over 750 ms.'};
  const prompt = storyPrompt(request);
  assert.match(prompt,/arrangement row/);
  assert.match(prompt,/transition to cut/);
  assert.doesNotMatch(prompt,/smooth transition|wide for a chapter change/);
  assert.equal(prompt.match(/speaker cue/g).length,1);
  assert.match(prompt,/notes \(max 220 characters\)/);
  assert.match(prompt,/requested animation effects .*glide.*Otherwise use animation auto/);
  const motionPlan = {direction:'left',revealMs:750};
  const slide = {title:'First steps',detail:'Begin here.',animation:'glide',motionPlan};
  const {specs} = storyboard(JSON.stringify({slides:[slide]}),request);
  assert.equal(specs[0].animation,'glide');
  assert.deepEqual(specs[0].motionPlan,motionPlan);
});

test('chart headings and labels cannot be forwarded as artwork', () => {
  const table = sourceTable('Region,Revenue\nEast,17\nWest,24');
  const request = {...brief,table,planImages:true};
  for (const field of ['Region','Revenue','East','17']) {
    const slide = {layout:'hero',title:field,detail:'Read the chart.',imagePrompt:'Draw ' + field};
    const chart = {layout:'bar',title:'Comparison',detail:'Check each value.'};
    const {specs} = storyboard(JSON.stringify({slides:[slide,chart]}),request);
    assert.equal(specs[0].imagePrompt,undefined);
    assert.equal(specs[0].imageProposed,false);
  }
});
