import test from 'node:test';
import assert from 'node:assert/strict';
import { slideCounts } from '../../web/ai/ai-creative-settings.js';
import { creativeDirection, narratives, directions, themes } from '../../web/ai/ai-direction.js';
import { storyPrompt, storyboard, imageSuggestions, alignSpecs, designInput, sourceTable } from '../../web/ai/ai-storyboard.js';
import { localPlan } from '../../web/ai/ai-structured.js';

const brief = {task:'draft', text:'Plan a herb garden', language:'en', count:5, style:'Professional', variation:0};
const slides = Array.from({length:5},(_,i)=>({title:'Topic ' + i,detail:'Detail ' + i,notes:'Cue ' + i}));
const plain = slides.map(({title,detail})=>title+' | '+detail).join('\n');
const rows = plan=>designInput(plan.outline,plan);

test('automatic direction follows subject, task and language without exposing the brief in settings', () => {
  for (const [text,narrative,direction,theme,visual] of [
    ['Workshop on growing a garden','workshop','gallery','Botanical','leaf'],
    ['Compare city transport options','debate','blueprint','Editorial','architecture'],
    ['Pitch a music festival','pitch','kinetic','Midnight','signal'],
    ['A history of the theatre','journey','editorial','Editorial','layers'],
    ['Investigate sales growth','investigate','editorial','Studio','growth'],
    ['人工知能の説明','explain','blueprint','Midnight','network'],
    ['Explicar los planetas','explain','gallery','Midnight','orbit']
  ]) {
    const settings = creativeDirection({...brief,text});
    assert.deepEqual([settings.narrative,settings.direction,settings.theme],[narrative,direction,theme],text);
    assert.ok(!JSON.stringify(settings).includes(text));
    assert.equal(rows(storyboard(plain,{...brief,text}))[0].visual,visual);
  }
  assert.equal(creativeDirection({...brief,text:'Recording studio and music'}).theme,'Midnight');
});

test('the same story and audience reach cloud, manual and compact on-device prompts', () => {
  for (const count of slideCounts) {
    const prompts = new Set();
    for (const narrative of narratives.slice(1)) {
      const request = {...brief,count,narrative,audience:'specialists',creativity:'bold',density:'minimal',
        direction:'blueprint',theme:'Botanical',presentationStyle:'slides',pace:'slow',privateNote:'UNRELATED'};
      const cloud = storyPrompt(request);
      assert.ok(cloud.includes('Build exactly ' + count + ' slides'));
      assert.match(cloud,/theme Botanical and arrangement row/);
      assert.match(cloud,/auto.*blueprint.*slow pace/);
      assert.match(cloud,/skip the agenda/);
      for (const prompt of [cloud,localPlan(request).prompt]) {
        const story = prompt.split('\n').find(line=>line.startsWith('Story ('));
        assert.ok(story.includes('('+narrative+')'));
        assert.equal(story.split(' → ').length,count);
        assert.match(prompt,/Specialists.*precise/);
        assert.match(prompt,/bold.*under ten words/);
        assert.doesNotMatch(prompt,/UNRELATED|imagePrompt|imageAlt/);
        prompts.add(story);
      }
    }
    assert.equal(prompts.size,narratives.length-1);
  }
});

test('fresh drafts vary even when the response repeats, while each review is stable', () => {
  const reply = JSON.stringify({slides:slides.map(row=>({...row,layout:'editorial',visual:'orbit'}))});
  const looks = new Set(), prompts = new Set();
  for (let variation=0;variation<12;variation++) {
    const request = {...brief,variation,creativity:'bold'};
    const plan = storyboard(reply,request);
    assert.deepEqual(storyboard(reply,request),plan);
    assert.deepEqual(rows(plan).map(({title,detail,notes})=>({title,detail,notes})),slides);
    assert.ok(new Set(rows(plan).map(row=>row.layout)).size >= 3);
    assert.ok(new Set(rows(plan).map(row=>row.visual)).size >= 3);
    assert.ok(rows(plan).every(row=>!row.data && !row.points.length));
    looks.add(plan.direction);
    prompts.add(storyPrompt({...request,direction:'kinetic',narrative:'pitch'}));
  }
  assert.deepEqual(looks,new Set(directions.slice(1)));
  assert.equal(prompts.size,12);
  const fixed = storyboard(reply,{...brief,text:'Use orbit artwork and editorial layout on every slide'});
  assert.ok(rows(fixed).every(row=>row.layout === 'editorial' && row.visual === 'orbit'));
});

test('explicit choices beat conflicting proposals and only bounded review variations travel with a slide', () => {
  const request = {...brief,theme:'Midnight',direction:'gallery',narrative:'debate',pace:'brisk',variation:65535};
  const source = JSON.stringify({theme:'Studio',direction:'kinetic',variation:70,narrative:'pitch',pace:'slow',
    slides:slides.map(row=>({...row,variation:400,notes:row.notes}))});
  const plan = storyboard(source,request);
  for (const key of ['theme','direction','narrative','pace','variation']) assert.equal(plan[key],request[key]);
  assert.ok(rows(plan).every(row=>!Object.hasOwn(row,'variation')));
  plan.specs[4].variation = 0;
  plan.specs[0].variation = 65536;
  const edited = alignSpecs('Topic 4\n  Detail 4\nTopic 0\n  Detail 0',plan);
  assert.equal(rows(edited)[0].variation,0);
  assert.equal(rows(edited)[1].variation,undefined);
  assert.equal(storyboard(source,brief).theme,'Studio');
  assert.equal(storyboard(source,{...brief,text:'Use Midnight and a timeline'}).theme,'Midnight');
  const unsafe = {...brief,direction:'__proto__',theme:'constructor',variation:-1,audience:'BAD_INPUT',pace:'BAD_INPUT'};
  assert.doesNotMatch(storyPrompt(unsafe),/BAD_INPUT|constructor|__proto__/);
  assert.ok(themes.includes(storyboard(source,unsafe).theme));
});

test('under-specified layouts use validated points and supplied data without fabricating a quote or picture', () => {
  const data = sourceTable('Region,Volume\nWest,-3\nEast,18');
  const plan = storyboard(JSON.stringify([
    {...slides[0],layout:'quote',imagePrompt:null},
    {...slides[1],title:'Compare two options',points:['West','East'],animation:'glide',motionPlan:{revealMs:580}},
    {...slides[2],layout:'donut',data:[{label:'Fake row',value:1234}]},
    {...slides[3],title:'Three steps',layout:'comparison',points:['Wash','Slice','Serve']},
    {...slides[4],layout:'diagram',points:['One'],imagePrompt:'https://invalid.test'}
  ]),{...brief,table:data,planImages:true});
  const output = rows(plan);
  assert.deepEqual(output.map(row=>row.layout),['editorial','comparison','bar','process','closing']);
  assert.deepEqual(output[2].data,data.rows);
  assert.deepEqual(output[1].motionPlan,{revealMs:580});
  assert.equal(output[1].animation,'glide');
  assert.deepEqual(output[4].points,['One']);
  assert.deepEqual(imageSuggestions(output,plan.specs),[]);
  assert.doesNotMatch(JSON.stringify(plan),/Fake row|1234|invalid.test/);
});

test('art direction uses a fixed framing cue and a safe title, preserving accepted model scenes', () => {
  const plan = storyboard(JSON.stringify([
    {...slides[0],title:'Winter leaves',layout:'hero',imagePrompt:'A leaf in snow'},
    {...slides[1],title:'Pine cones',layout:'section'},
    {...slides[2],title:'Seed dispersal',layout:'closing'}
  ]),{...brief,direction:'blueprint',planImages:true});
  assert.equal(plan.specs[0].imagePrompt,'A leaf in snow');
  assert.match(plan.specs[1].imagePrompt,/Pine cones.*isometric/);
  assert.doesNotMatch(plan.specs[1].imagePrompt,/Detail|Cue|herb garden/);
  assert.deepEqual(imageSuggestions(rows(plan),plan.specs),[0]);
});

test('layout repair cannot silently authorize a picture, or discard a selected scene', () => {
  const request = {...brief,planImages:true};
  const plan = storyboard(JSON.stringify([
    {...slides[0],layout:'process',points:['Missing a step'],imagePrompt:'A garden path'},
    {...slides[1],points:['Red','Blue'],imagePrompt:'Two planters by a door'},
    {...slides[2],layout:'closing'}
  ]),request);
  assert.equal(plan.specs[0].imagePrompt,undefined);
  assert.equal(plan.specs[1].imagePrompt,'Two planters by a door');
  assert.deepEqual(imageSuggestions(rows(plan),plan.specs),[1]);
});

test('only an omitted layout allows sparse artwork fallback after layout validation', () => {
  const request = {...brief,planImages:true};
  for (const layout of ['quote','comparison','process','diagram','metric','bar','line','donut','table','unknown','',null]) {
    for (const imagePrompt of [undefined,'A garden path']) {
      const plan = storyboard(JSON.stringify([
        {...slides[0],layout,detail:brief.text,points:['Basil'],imagePrompt},
        {...slides[1],layout:'quote'},
        slides[2]
      ]),request);
      assert.equal(plan.specs[0].imagePrompt,undefined,String(layout));
      assert.equal(plan.specs[1].imagePrompt,undefined);
      assert.match(plan.specs[2].imagePrompt,/Topic 2/);
      assert.deepEqual(imageSuggestions(rows(plan),plan.specs),imagePrompt ? [] : [2]);
    }
  }
});
