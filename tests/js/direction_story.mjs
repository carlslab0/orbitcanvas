import test from 'node:test';
import assert from 'node:assert/strict';
import { localContext, storyPrompt } from '../../web/ai/ai-storyboard.js';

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
