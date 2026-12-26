import test from 'node:test';
import assert from 'node:assert/strict';
import { askPrompt, localContext, storyPrompt, storyboard, sourceTable, designInput, alignSpecs } from '../../web/ai/ai-storyboard.js';
import { designSlides } from '../../web/ai/ai-design.js';
import { localPlan } from '../../web/ai/ai-structured.js';

const request = {task:'draft', text:'Plan a herb garden', language:'en', count:5, style:'Professional'};
const table = sourceTable('Month,Plants\nApril,36\nMay,70');
const slides = [
  {chapter:'A garden', title:'Make a plan',detail:'Ask the class.',layout:'hero',visual:'leaf'},
  {title:'Tools', detail:'Start small.', layout:'process', points:['Get a pot','Add soil'],notes:'Bring a pot.'},
  {title:'Growth',detail:'Count the plants.',layout:'line',data:[{label:'fake',value:999}]},
  {title:'Place',detail:'Choose a sunny spot.',layout:'comparison',points:['Window','Garden']},
  {title:'Grow',detail:'Water regularly.',layout:'closing',transition:'wide'}
];
const json = JSON.stringify({theme:'Botanical',arrangement:'timeline',slides});

test('native planner uses source data, presenter cues and a second chapter when the model omits one', () => {
  const plan = storyboard('```json\n' + json + '\n```',{...request,table});
  assert.equal(plan.theme,'Botanical');
  assert.equal(plan.arrangement,'timeline');
  const rows = designInput(plan.outline,plan);
  assert.deepEqual(rows.filter(row => row.chapter).map(row=>row.chapter), ['A garden','Growth']);
  assert.deepEqual(rows[1].points,['Get a pot','Add soil']);
  assert.equal(rows[1].notes,'Bring a pot.');
  assert.equal(rows[4].transition,'wide');
  assert.equal(rows[0].visual,'leaf');
  assert.equal(rows[2].layout,'line');
  assert.deepEqual(rows[2].data, table.rows);
  const design = designSlides(rows,{theme:plan.theme});
  const data = design[2].frame.items.find(item => item.chartData).chartData;
  assert.deepEqual(data.cells,[['April','36'],['May','70']]);
  assert.deepEqual(data.head,['Month','Plants']);
  assert.equal(design[1].stop.notes,rows[1].notes);
  assert.ok(design[1].stop.effects.length);
});

test('unknown output cannot create objects, navigation, networking, data or false quotations', () => {
  const invalid = {title:'Start',detail:'Stay safe.',visual:'image',layout:'quote',transition:'execute',
    notes:{html:'no'},points:[{},true,'x'.repeat(71)],image:'https://example.com/',jumpId:'foreign',target:{id:'foreign'}};
  const plan = storyboard(JSON.stringify({theme:'constructor',arrangement:'__proto__',slides:[invalid,slides[2]]}),request);
  assert.equal(plan.theme,'Studio');
  assert.equal(plan.arrangement,'map');
  const rows = designInput(plan.outline,plan);
  assert.equal(rows[0].layout,'editorial');
  assert.deepEqual(rows[0].points,[]);
  assert.equal(rows[0].visual,'auto');
  assert.equal(rows[0].transition,'smooth');
  assert.equal(rows[1].layout,'closing');
  assert.doesNotMatch(JSON.stringify(designSlides(rows)),/example.com|foreign|fake|execute/);
  const ok = storyboard(JSON.stringify([invalid]),{...request,text:'Quote “Stay safe.”'});
  assert.equal(ok.specs[0].layout,'quote');
  assert.throws(()=>storyboard(JSON.stringify([{...invalid,title:'<script>bad</script>'}]),request));
  assert.throws(()=>storyboard('{"slides":',request));
  assert.throws(()=>storyboard('x'.repeat(12001),request));
});

test('moved and inserted slides keep their own visual settings and cues', () => {
  const plan = storyboard(json,{...request,table});
  const changed = '# Growth\nGrowth\n  Count the plants.\nNew\n  New detail.\nGet tools\n  Start small.';
  const edited = alignSpecs(changed,plan);
  edited.specs[1].visual = 'globe';
  const rows = designInput(changed,edited);
  assert.equal(rows[0].layout,'line');
  assert.equal(rows[1].visual,'globe');
  assert.equal(rows[1].notes,undefined);
  assert.equal(rows[2].notes,'Bring a pot.');
  assert.equal(rows[2].layout,'process');
  assert.throws(()=>designInput('Too many\n'.repeat(13),plan),/12 slides/);
});

test('cut and paste within one review keeps a generated picture only on an exact match', () => {
  const plan = storyboard(json,{...request,table});
  const first = plan.specs[0];
  first.image = {src:'generated',text:'Approved image'};
  first.notes = 'Discuss the class plan.';
  const cut = alignSpecs('Growth\n  Count the plants.',plan);
  assert.ok(cut.specs.every(spec=>!spec.image));
  const replaced = alignSpecs(cut.outline+'\nMake a plan\n  Unrelated detail.',cut);
  assert.equal(replaced.specs[1].image,undefined);
  assert.equal(replaced.specs[1].notes,undefined);
  const pasted = alignSpecs(cut.outline+'\nMake a plan\n  Ask the class.',cut);
  assert.equal(pasted.specs[1],first);
  assert.equal(pasted.specs[1].image.src,'generated');
  assert.equal(pasted.specs[1].notes,'Discuss the class plan.');
});

test('typing in a title-only slide preserves its photo, notes and look identity', () => {
  const first = {notes:'Launch cue',image:{src:'local',text:'Crew',framing:'circle'},variation:7};
  const last = {notes:'Wrap up'};
  let plan = {outline:'Launch\nClosing',specs:[first,last]};
  for (const title of ['Launch!','Launch day!','Our Launch day!','Our launch day!','Launch day!','Launch']) {
    plan = alignSpecs(title+'\nClosing',plan);
    assert.equal(plan.specs[0],first);
    assert.equal(plan.specs[1],last);
    assert.equal(plan.removed.length,0);
  }
});

test('replacements and moves never inherit a similar title’s photo by position', () => {
  const coffee = {notes:'Grind beans',image:{src:'local'}};
  const plan = {outline:'Coffee\nClosing',specs:[coffee,{}]};
  for (const outline of ['Rockets\nClosing','Coffee!\nIntroduction','Coffee!\nCoffee\nClosing','Closing\nCoffee!']) {
    const changed = alignSpecs(outline,plan);
    assert.deepEqual(changed.specs,outline.split('\n').map(title=>title === 'Coffee' ? coffee : {}));
  }
  assert.deepEqual(alignSpecs('C\nClosing',plan).specs[0],{});
});

test('empty intermediate edits cannot evict a removed photo before Undo', () => {
  const coffee = {notes:'Grind beans',image:{src:'local'}};
  let plan = {outline:'Coffee\nClosing',specs:[coffee,{}]};
  for (let i=0; i<15; i++) plan = alignSpecs((i%2 ? 'Rockets' : 'Trains')+i+'\nClosing',plan);
  assert.equal(plan.removed.length,1);
  assert.equal(alignSpecs('Coffee\nClosing',plan).specs[0],coffee);
});

test('plain responses, signed values and invalid chart requests have safe defaults', () => {
  assert.equal(sourceTable(' '),null);
  assert.throws(()=>sourceTable('Month,A,B\nApr,1,2\nMay,3,4'));
  assert.throws(()=>sourceTable('One,2'));
  assert.throws(()=>sourceTable('One,2\nTwo,NaN'));
  const signed = sourceTable('April,-1\nMay,3');
  for (const layout of ['donut','metric']) {
    const plan = storyboard(JSON.stringify([slides[0],{...slides[2],layout},slides[4]]),{...request,table:signed});
    const rows = designInput(plan.outline,plan);
    assert.equal(rows[1].layout,'bar');
    assert.deepEqual(rows[1].data,signed.rows);
  }
  const plan = storyboard('A | Open\nB | Inspect\nC | Close',{...request,text:'Use Midnight and a timeline',table});
  assert.equal(plan.theme,'Midnight');
  assert.equal(plan.arrangement,'timeline');
  assert.equal(designInput(plan.outline,plan)[1].layout,'bar');
});

test('brief, source data and guide reach only their selected task', () => {
  const data = {...request,table,privateText:'UNRELATED DECK NOTE'};
  const prompt = storyPrompt(data);
  assert.match(prompt,/linked chapter/);
  assert.match(prompt,/exactly 5 slides/);
  assert.match(prompt,/April/);
  assert.match(prompt,/Botanical/);
  assert.doesNotMatch(prompt,/UNRELATED/);
  assert.match(localContext(data),/April/);
  assert.doesNotMatch(storyPrompt(request),/April/);
  const query = {...data,text:'How do I create a linked chart?'};
  assert.match(askPrompt(query,false),/Create linked chart/);
  assert.doesNotMatch(askPrompt(query,false),/UNRELATED|April/);
  assert.ok(askPrompt(query,true).length < 4000);
  for (const count of [2,4.5,9,NaN,'6']) {
    assert.throws(()=>storyPrompt({...request,count}),{message:'Enter a topic and choose 3 to 8 slides.'});
  }
  assert.throws(()=>askPrompt({text:' '}));
});

test('small on-device models can only select existing help instructions and artwork', () => {
  const plan = localPlan({...request,task:'ask',text:'How do I create a linked chart?'});
  assert.ok(plan.schema.properties.topic.enum.includes('Create linked chart'));
  const answer = plan.decode(JSON.stringify({topic:'Create linked chart',detail:'Fake instruction'}));
  assert.match(answer,/Inspector → Create linked chart/);
  assert.doesNotMatch(answer,/Fake instruction/);
  assert.throws(()=>plan.decode('{"topic":"Export all credentials"}'));
  const local = localPlan({...request,table});
  assert.match(local.prompt,/April/);
  const reply = local.decode(JSON.stringify(Object.fromEntries(slides.map((row,i)=>['slide'+(i+1),{...row,visual:'spark'}]))));
  assert.equal(storyboard(reply,request).specs[1].visual,'spark');
});
