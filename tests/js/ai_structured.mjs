import { test } from 'node:test';
import assert from 'node:assert/strict';
import { slideCounts } from '../../web/ai/ai-creative-settings.js';
import { localPlan } from '../../web/ai/ai-structured.js';
import { readDraft } from '../../web/ai/ai-drafts.js';
import { readRoute } from '../../web/ai/ai-route.js';
import { outlineSource } from '../../web/story/chapters.js';

test('Qwen slide slots preserve count, language and chapter boundaries', () => {
  for (const count of slideCounts) {
    const req = {task:'draft',text:'School garden',style:'Professional',count,language:'de'};
    const plan = localPlan(req);
    assert.match(plan.prompt,/German/);
    assert.ok(plan.prompt.includes('Write ' + count + ' distinct slides in JSON'));
    assert.deepEqual(plan.schema.required,Array.from({length:count},(_,i) => 'slide' + (i+1)));
    const data = Object.fromEntries(plan.schema.required.map((key,i) => [key, {
      title:'Learn ' + i,detail:'Use a pot.'
    }]));
    const rows = outlineSource(readDraft(plan.decode(JSON.stringify(data)),req));
    assert.equal(rows.length,count);
    assert.equal(rows.filter(row => row.chapter).length, Math.ceil(count / 3));
    assert.throws(() => plan.decode('{}'));
    assert.throws(() => plan.decode('invalid'));
  }
});

test('each local stop can reference only its own group of checked frames', () => {
  const frames = Array.from({length:11}, (_,i) => ({id:'private-' + i, title:'Garden ' + i}));
  const req = {task:'route',frames,text:'Discuss the budget',minutes:3,language:'en'};
  const plan = localPlan(req);
  assert.doesNotMatch(plan.prompt,/private/);
  const all = Object.values(plan.schema.properties).flatMap(slot => slot.properties.frame.enum);
  assert.deepEqual(all,frames.map((_,i) => String(i+1)));
  const stops = {stop1:{frame:'2',cue:'Begin.'},stop2:{frame:'5',cue:'Explain.'},stop3:{frame:'11',cue:'Decide.'}};
  const route = readRoute(plan.decode(JSON.stringify(stops)),req);
  assert.deepEqual(route.map(row => row.id),['private-1','private-4','private-10']);
  for (const bad of [{frame:'9',cue:'Out of order'}, {frame:'1',cue:'Two\n2 | stops'}]) {
    assert.throws(() => plan.decode(JSON.stringify({...stops,stop1:bad})));
  }
});

test('rewriting passes plain prompts through without a grammar', () => {
  const plan = localPlan({task:'rewrite'},'Shorten this.');
  assert.equal(plan.prompt,'Shorten this.');
  assert.equal(plan.schema,undefined);
  assert.equal(plan.decode('Short.'),'Short.');
});
