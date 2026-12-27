import test from 'node:test';
import assert from 'node:assert/strict';
import { directions, themes } from '../../web/ai/ai-direction.js';
import { imageIdea, localContext, storyboard, storyPrompt } from '../../web/ai/ai-storyboard.js';

const brief = {text:'Investigate rooftop gardening',count:5,style:'Professional',variation:0};

test('each narrative directs a distinct visual argument in local and remote drafts', () => {
  for (const prompt of [storyPrompt,localContext]) {
    const cues = ['explain','journey','investigate','debate','workshop','pitch'].map(narrative=>
      prompt({...brief,narrative}).split('\n').find(line=>line.startsWith('Visual thread:')));
    assert.ok(cues.every(Boolean));
    assert.equal(new Set(cues).size,6);
    assert.match(cues[3],/same scale/);
    assert.match(cues[2],/uncertain/);
    assert.doesNotMatch(prompt({...brief,text:'Text only, no images'}),/Visual thread:/);
    const text = prompt({...brief,text:'Vergleiche zwei Gartenentwürfe. Nur Text, keine Bilder.',direction:'gallery'});
    assert.doesNotMatch(text,/Visual thread:|close-up/);
    assert.match(text,/same criteria/);
  }
});

test('sparse artwork varies the shot without forwarding speaker notes or selecting extra jobs',()=>{
  const slides = ['hero','editorial','section','closing'].map((layout,i)=>({
    layout,title:'A city at dusk '+i,detail:'Private thoughts',notes:'Speaker secret',
    ...(i===2 && {imagePrompt:'A lamp in a station'})
  }));
  const plan = storyboard(JSON.stringify({slides}),{...brief,count:4,planImages:true,direction:'gallery'});
  assert.match(plan.specs[0].imagePrompt,/setting/);
  assert.match(plan.specs[1].imagePrompt,/one detail/);
  assert.equal(plan.specs[2].imagePrompt,'A lamp in a station');
  assert.match(plan.specs[3].imagePrompt,/final state/);
  const proposal = storyboard(JSON.stringify({slides}),{...brief,count:4,planImages:true,narrative:'pitch'});
  assert.match(proposal.specs[3].imagePrompt,/concept sketch/);
  assert.deepEqual(plan.specs.map(row=>row.imageProposed),[false,false,true,false]);
  for (const {imagePrompt} of plan.specs) assert.doesNotMatch(imagePrompt,/Speaker|Private|rooftop/);
  for (const theme of themes) for (const direction of directions) for (const {layout} of slides) {
    const {imagePrompt} = imageIdea('A '.repeat(60),theme,direction,layout);
    assert.ok(imagePrompt.length<=300,imagePrompt);
  }
});
