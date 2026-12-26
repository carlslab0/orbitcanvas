import assert from 'node:assert/strict';
import test from 'node:test';
import { buildPrompt } from '../../web/ai/ai-drafts.js';
import { stylePrompt } from '../../web/ai/ai-presentation-style.js';
import { localContext } from '../../web/ai/ai-storyboard.js';
import { localPlan } from '../../web/ai/ai-structured.js';

const draft = {task:'draft',text:'Friction',count:5,style:'Professional',language:'en'};

function prompts(request) {
  const chrome = [stylePrompt(request.presentationStyle),localContext(request),buildPrompt(request)]
    .filter(Boolean).join('\n');
  return [chrome,localPlan(request,chrome).prompt];
}

test('a professional workshop for students keeps its self-check and a single Minimal word budget', () => {
  const request = {...draft,audience:'students',narrative:'workshop',density:'minimal',presentationStyle:'slides'};
  for (const prompt of prompts(request)) {
    assert.match(prompt,/professional tone/i);
    assert.match(prompt,/Students/);
    assert.match(prompt,/check their work/);
    assert.doesNotMatch(prompt,/professional audience|takeaway/i);
    assert.deepEqual(prompt.match(/under \w+ words/g),['under five words','under ten words']);
  }
});

test('persuasive wording applies equally to both sides of selected and inferred debates', () => {
  for (const choice of [{narrative:'debate'},{text:'Compare rail and road',variation:0}]) {
    for (const prompt of prompts({...draft,...choice,style:'Persuasive'})) {
      assert.match(prompt,/Story \(debate\)/);
      assert.match(prompt,/persuasive case for each side/);
      assert.doesNotMatch(prompt,/specific next step|takeaway|persuasive presentation/i);
    }
  }
});

test('directed local prompts keep the brief separate, preserve language and request only supported fields', () => {
  const request = {...draft,style:'Conversational',text:'Friction "lab"\nTwo surfaces',language:'fr',
    count:8,variation:1,density:'detailed',notes:'UNRELATED',planImages:true};
  const [chrome,gpu] = prompts(request);
  for (const prompt of [chrome,gpu]) {
    assert.match(prompt,/conversational/);
    assert.match(prompt,/Write in French/);
    assert.equal(prompt.split(JSON.stringify(request.text)).length,2);
    assert.doesNotMatch(prompt,/UNRELATED|motionPlan|imagePrompt|speaker cue/);
  }
  assert.match(chrome,/exactly 8 slides.*3 chapters/);
  assert.match(chrome,/under 8 words.*under 25 words/);
  assert.match(gpu,/8 distinct slides in JSON.*under 7 words.*under 20 words/);
  const {schema} = localPlan(request);
  assert.equal(schema.required.length,8);
  assert.deepEqual(schema.properties.slide1.required,['title','detail','visual']);
});

test('legacy drafts and rewrites retain their original instructions', () => {
  const [chrome,gpu] = prompts(draft);
  assert.match(chrome,/professional audience/);
  assert.match(chrome,/Build toward a takeaway/);
  assert.match(gpu,/Create a professional presentation/);
  assert.match(gpu,/End with a takeaway/);
  const rewrite = {task:'rewrite',style:'Polish',text:'A line'};
  assert.equal(buildPrompt({...rewrite,density:'minimal',variation:0}),buildPrompt(rewrite));
});
