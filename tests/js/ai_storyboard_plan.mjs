import test from 'node:test';
import assert from 'node:assert/strict';
import { alignSpecs, designInput, imageIdea, imageLimit, imageSuggestions, sourceTable,
  storyPrompt, storyboard } from '../../web/ai/ai-storyboard.js';

const request = {task:'draft', text:'Plan a herb garden', language:'en', count:5, style:'Professional'};
const cover = {layout:'hero', title:'A windowsill garden', detail:'Start with one pot.',
  imagePrompt:'A basil sprig in a terracotta pot, drawn in green ink.',
  imageAlt:'A basil plant grows in a terracotta pot.'};
const draft = (slides,options={}) =>
  storyboard(JSON.stringify({theme:'Botanical',slides}),{...request, planImages:true, ...options});
const rows = plan => designInput(plan.outline,plan);
const picks = plan => imageSuggestions(rows(plan),plan.specs);

test('one storyboard prompt directs Animate, with optional illustration planning', () => {
  const prompt = storyPrompt(request);
  for (const key of ['motionPlan','duration','bend','pullback','easing','sequence','staggerMs',
    'order','direction','distance','revealMs']) assert.ok(prompt.includes(key),key);
  for (const planImages of [undefined,false,1,'true']) {
    assert.doesNotMatch(storyPrompt({...request,planImages}),/imagePrompt|imageAlt/);
    const plan = draft([cover],{planImages});
    assert.ok(!('imagePrompt' in plan.specs[0]) && !('imageAlt' in plan.specs[0]));
    assert.deepEqual(picks(plan),[]);
  }
  const illustrated = storyPrompt({...request,planImages:true});
  assert.match(illustrated,/imagePrompt.*imageAlt/);
  assert.match(illustrated,/palette/);
});

test('only bounded Animate fields follow their slide when the outline changes', () => {
  const valid = {duration:890, bend:-105, pullback:12, easing:'linear', sequence:'stagger',
    staggerMs:0, revealMs:390, order:'across', direction:'left', distance:20};
  const unsafe = {camera:'keep',animation:'none',effects:[{itemId:'foreign'}],path:[[1,2]],constructor:'x'};
  const plan = draft([
    {...cover, animation:'trace', transition:'smooth', motionPlan:{...valid,...unsafe}},
    {title:'Water', detail:'Check the soil.', motionPlan:{duration:'900',bend:2001,pullback:96,
      easing:'random',sequence:'automatic',staggerMs:-1,revealMs:0,order:[],direction:'up',distance:1.2,...unsafe}},
    {title:'Harvest', detail:'Pick fresh leaves.', motionPlan:[valid]}
  ]);
  assert.deepEqual(plan.specs[0].motionPlan,valid);
  assert.equal(plan.specs[1].motionPlan,undefined);
  assert.equal(plan.specs[2].motionPlan,undefined);
  const edited = alignSpecs('Water\n  Check the soil.\nNew\n  New detail.\nA windowsill garden\n  Start with one pot.', plan);
  const result = rows(edited);
  assert.equal(result[1].motionPlan,undefined);
  assert.equal(result[2].animation,'trace');
  assert.equal(result[2].transition,'smooth');
  assert.deepEqual(result[2].motionPlan,valid);
  assert.equal(edited.specs[2].imagePrompt,cover.imagePrompt);
  assert.equal(edited.specs[1].imagePrompt,undefined);
});

test('illustration suggestions stay in review and never supply image pixels or navigation', () => {
  const fake = {image:{src:'data:image/png;base64,AAAA'}, href:'https://invalid.test', imageProposed:true};
  const plan = draft([{...cover,...fake}, {...cover,...fake,title:'Tools',layout:'process'}]);
  const [first,second] = plan.specs;
  assert.equal(first.imagePrompt,cover.imagePrompt);
  assert.equal(first.imageAlt,cover.imageAlt);
  assert.equal(second.imagePrompt,undefined);
  assert.equal(second.imageProposed,undefined);
  assert.doesNotMatch(JSON.stringify(plan),/base64|invalid.test/);
  assert.doesNotMatch(JSON.stringify(rows(plan)),/imagePrompt|imageAlt|imageProposed|terracotta/);
  assert.deepEqual(picks(plan),[0]);
});

test('plain outlines get a consistent palette and images at the opening and topic changes', () => {
  for (const [count,expected] of [[3,[0]],[5,[0,3]],[8,[0,3,6]]]) {
    const outline = Array.from({length:count},(_,i)=>'Herb ' + i + ' | Private detail ' + i).join('\n');
    const plan = storyboard(outline,{...request,count,planImages:true,text:'A Botanical deck'});
    assert.equal(imageLimit(count),expected.length);
    assert.deepEqual(picks(plan),expected);
    for (const [i,spec] of plan.specs.entries()) {
      assert.match(spec.imagePrompt,/watercolor/);
      assert.ok(spec.imagePrompt.includes('Herb ' + i));
      assert.doesNotMatch(spec.imagePrompt,/Private|Botanical deck/);
    }
  }
});

test('repeated scenes, existing images and non-artwork layouts yield to distinct proposals', () => {
  const plan = draft([cover,
    {...cover,title:'Steps',layout:'diagram'},
    {...cover,title:'Soil',layout:'section',imagePrompt:cover.imagePrompt.toUpperCase()},
    {...cover,title:'Growth',layout:'editorial',imagePrompt:'A gardener waters a sprout.'},
    {...cover,title:'Harvest',layout:'closing',imagePrompt:undefined}
  ]);
  assert.deepEqual(picks(plan),[0,3]);
  plan.specs[3].image = {text:'Generated'};
  assert.deepEqual(picks(plan),[0]);
});

test('a sparse, declined or unsafe image plan cannot silently spend the full allowance', () => {
  const rest = ['Equipment','Light','Water','Harvest'].map(title=>({title,detail:'Visit the garden.'}));
  assert.deepEqual(picks(draft([cover,...rest])),[0]);
  for (const imagePrompt of [null,'','https://invalid.test/image.jpg']) {
    const plan = draft([{...cover,imagePrompt},...rest]);
    assert.deepEqual(picks(plan),[]);
    assert.ok(plan.specs[0].imagePrompt.includes(cover.title));
  }
});

test('normalized JSON replies retain declined images and custom timing', () => {
  const motionPlan = {sequence:'click',revealMs:425};
  const json = JSON.stringify({theme:'Botanical',slides:[
    {...cover,imagePrompt:null,motionPlan},{title:'Harvest',detail:'Cut fresh leaves.'}
  ]});
  for (const reply of ['\u200b' + json,'```json\r' + json + '\r```','<think>draft</think>\n```json\n\u200b' + json + '\n```']) {
    const plan = storyboard(reply,{...request,planImages:true});
    assert.equal(plan.theme,'Botanical');
    assert.deepEqual(picks(plan),[]);
    assert.deepEqual(rows(plan)[0].motionPlan,motionPlan);
  }
});

test('unsafe image metadata, speaker cues and data never become an illustration prompt', () => {
  const table = sourceTable('Name,Plants\nPrivate client,7921\nWest,3');
  const notes = 'Ask the client privately.';
  const fallback = imageIdea(cover.title,'Botanical');
  for (const value of ['https://invalid.test','invalid.test','javascript:alert(1)','data:image/png;base64,AAA',
    'Bearer withheld','sk-or-test-fake','api_key: withheld','a\u202eb','x'.repeat(301),{},
    'Show a private client','Draw 7921 pots','Ask the client privately!']) {
    const plan = draft([{...cover,imagePrompt:value,imageAlt:value},
      {title:'Results',detail:'Compare rows.',layout:'table',notes}],{table});
    assert.equal(plan.specs[0].imagePrompt,fallback.imagePrompt);
    assert.equal(plan.specs[0].imageAlt,fallback.imageAlt);
    assert.equal(plan.specs[1].imagePrompt,undefined);
  }
  assert.deepEqual(imageIdea('https://invalid.test','Studio'),{});
  const badTitle = draft([{...cover,title:'Private client',imagePrompt:null},
    {title:'Results',detail:'Compare rows.',layout:'table'}],{table});
  assert.deepEqual(picks(badTitle),[]);
});
