import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPrompt } from '../../web/ai/ai-drafts.js';
import { storyPrompt, storyboard, localContext, sourceTable } from '../../web/ai/ai-storyboard.js';
import { localPlan } from '../../web/ai/ai-structured.js';

const text = 'Fünf Folien für den Elternabend. Pilotprojekt Schulweg: Im April kamen 18 von 30 Kindern zu Fuß, im Mai 24 von 30. Das sind 6 mehr, eine Ursache ist nicht bekannt. Nenne den Unterschied ohne ihn zu erklären. Keine weiteren Zahlen oder Behauptungen. Schließe mit der Frage „Sollen wir im Juni weiterzählen?“';
const request = {task:'draft', text, sourceOnly:true, count:5, language:'de',
  narrative:'pitch', creativity:'bold', style:'Persuasive'};
const slides = [
  {title:'April',detail:'Im April kamen 18 von 30 Kindern zu Fuß'},
  {title:'Mai',detail:'im Mai 24 von 30.'},
  {title:'Das sind 6 mehr',detail:'eine Ursache ist nicht bekannt.'},
  {title:'Juni',detail:'Sollen wir im Juni weiterzählen?'}
];

test('the same excerpt rules supersede storytelling and fixed counts for cloud, manual and device drafts', () => {
  const prompt = storyPrompt(request);
  assert.equal(prompt,buildPrompt(request));
  assert.equal(localContext(request),'');
  assert.equal(localPlan(request,prompt).prompt,prompt);
  assert.match(prompt,/up to 5 slides/);
  assert.match(prompt,/explicit restrictions/);
  assert.ok(prompt.includes(text));
  assert.doesNotMatch(prompt,/persuasive|takeaway|pitch|exactly 5/i);
  const plan = storyboard(JSON.stringify({slides}),request);
  assert.equal(plan.specs.length,4);
  for (const {title,detail} of slides) assert.ok(plan.outline.includes(title+'\n  '+detail));
  assert.ok(plan.outline.endsWith('Sollen wir im Juni weiterzählen?'));
});

test('reject unsupported claims, partial numbers, invented titles and hidden slide content', () => {
  for (const field of [{detail:'6 Kinder mehr zu Fuß – das führt zu weniger Verkehr vor der Schule'},
    {title:'Weniger Elterntaxis'}, {detail:'Das Projekt ist ein Erfolg.'}, {title:'8'}, {detail:'Mai 24 von 3'}]) {
    assert.throws(()=>storyboard(JSON.stringify([{...slides[0],...field},slides.at(-1)]),request),/does not match your source/);
  }
  const plan = storyboard(JSON.stringify([{...slides[0],chapter:'Erfolg',notes:'Elterntaxis',points:['Verkehr'],imagePrompt:'Verkehr'},slides.at(-1)]),request);
  assert.doesNotMatch(JSON.stringify(plan),/Erfolg|Elterntaxis|Verkehr/);
});

test('preserve verbatim dates and chart evidence without supplying editor metadata', () => {
  const data = {...request,text:'14. Mai – Messung',table:sourceTable('Day,Value\nMontag,18\nDienstag,24')};
  assert.ok(storyPrompt(data).includes('Montag\\t18'));
  const plan = storyboard(JSON.stringify([{title:'14. Mai',detail:'Messung'}]),data);
  assert.ok(plan.outline.includes('\n14. Mai\n'));
  assert.equal(plan.table,data.table);
});

test('keep excerpts together, remove padding and preserve a quoted closing question', () => {
  for (const bad of [{title:'April',detail:'24 von 30.'},{title:'eine Ursache',detail:'bekannt.'}]) {
    assert.throws(() => storyboard(JSON.stringify([bad,slides.at(-1)]),request), /does not match/);
  }
  assert.throws(() => storyboard(JSON.stringify(slides.slice(0,-1)),request), /does not match/);
  assert.equal(storyboard(JSON.stringify([slides[0],...slides]),request).specs.length,4);
  const number = {...request,text:'Quote: 20 %'};
  assert.throws(() => storyboard(JSON.stringify([{title:'Quote',detail:'20'}]),number), /does not match/);
});
