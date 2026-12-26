import test from 'node:test';
import assert from 'node:assert/strict';
import { animations, animateDraft, animateVisit, draftMotion, visitBuilds, visitSettings } from '../../web/ai/ai-animation.js';
import { motionPlan } from '../../web/ai/ai-animate.js';
import { designSlides } from '../../web/ai/ai-design.js';
import { createBlankDeck, newFrame, newItem, newStop, parseDeck } from '../../web/core/model.js';
import { timelineForStop } from '../../web/core/animation.js';
import { viewForStop, visualBox } from '../../web/core/story.js';
import { trailKeyframes } from '../../web/present/playback.js';

const directions = ['editorial','gallery','blueprint','kinetic'];
const plan = (row,options,index=0) => draftMotion(row,index,'Subtle','auto',false,options);

function pair(vertical=false) {
  const frame = newFrame({w:1000,h:650,title:'Two viewpoints'});
  const builds = [0,1].map(i=>{
    const x = 70 + (!vertical && i ? 560 : 0), y = 55 + (vertical && i ? 350 : 0);
    const groupId = 'side'+i;
    return [
      newItem('circle',{x,y,w:55,h:55,groupId}),
      newItem('text',{x:x+68,y:y+4,w:176,h:45,text:i ? 'After' : 'Before',groupId,rotation:6})
    ];
  });
  frame.items = builds.flat();
  const visit = newStop({type:'frame',frameId:frame.id});
  return {visit,composition:{frame,builds,content:frame.items}};
}

function checkPaths(frame,stop) {
  const deck = {...createBlankDeck(),frames:[frame],story:[stop]};
  assert.deepEqual(parseDeck(JSON.stringify(deck)),deck);
  const timeline = timelineForStop(deck,stop);
  assert.deepEqual(timeline.effects,stop.effects);
  assert.equal(timeline.initial.size,frame.items.length);
  for (const effect of stop.effects) {
    const {x,y,w,h} = visualBox(frame.items.find(i=>i.id===effect.itemId));
    assert.equal(effect.motion,'path');
    for (const [dx,dy] of effect.path) {
      assert.ok(x+dx >= 0 && x+w+dx <= frame.w && y+dy >= 0 && y+h+dy <= frame.h);
    }
    const keys = trailKeyframes(effect.path,false,1);
    assert.deepEqual(keys.at(-1),{translate:'0px 0px',offset:1,opacity:1});
  }
  return timeline.cues;
}

test('creative directions give repeated layouts a reproducible rhythm that a slide can vary independently',()=>{
  const row = {layout:'hero'};
  assert.deepEqual(directions.map(direction=>plan(row,{direction}).animation),['fade','glide','wipe','pulse']);
  for (const direction of directions) {
    const options = {direction,variation:2903};
    const phrase = Array.from({length:8},(_,i)=>plan(row,options,i));
    assert.deepEqual(phrase,Array.from({length:8},(_,i)=>plan(row,options,i)));
    assert.equal(new Set(phrase.map(p=>p.animation)).size,3);
    assert.ok(new Set(phrase.map(p=>p.bend)).size >= 4);
    assert.ok(new Set(phrase.map(p=>p.duration)).size >= 4);
    for (let i=1;i<phrase.length;i++) assert.notEqual(phrase[i].animation,phrase[i-1].animation);
    for (const variation of [0,1,65535])
      assert.deepEqual(plan({...row,variation},options),plan(row,{direction,variation}));
    for (const variation of [-1,65536,1.5,'1',{}])
      assert.deepEqual(plan({...row,variation},options),phrase[0]);
    assert.equal(plan({layout:'quote'},options).animation,'none');
    assert.equal(plan({layout:'editorial',detail:'x'.repeat(261)},options).animation,'none');
  }
  for (const direction of ['constructor','__proto__','invalid'])
    assert.deepEqual(plan(row,{direction}),plan(row,{}));
});

test('motion pace changes local durations, keeps edits exact and leaves classic and still modes in charge',()=>{
  const row = {layout:'process',chapter:'Next',animation:'glide'};
  const manual = {duration:949,bend:0,easing:'linear',pullback:21,revealMs:445,sequence:'click',
    order:'reverse',distance:30,direction:'left',staggerMs:88};
  for (const direction of directions) {
    const [brisk,normal,slow] = ['brisk','auto','slow'].map(pace=>plan(row,{direction,pace},1));
    for (const key of ['duration','revealMs','staggerMs']) assert.ok(brisk[key]<normal[key] && normal[key]<slow[key]);
    assert.equal(slow.camera,'wide');
    const model = {...row,motionPlan:{...manual,path:[[54,77]],itemId:'injected',camera:'keep'}};
    assert.deepEqual(plan(model,{direction,pace:'auto'},1),{animation:'glide',camera:'wide',...manual});
    for (const pace of ['brisk','slow']) {
      const options = {direction,pace};
      const duration = Math.round(manual.duration*(pace === 'brisk' ? .76 : 1.28));
      const custom = {...model,timingOverrides:{revealMs:518,staggerMs:323,camera:'cut',path:[[1,2]]}};
      assert.deepEqual(plan(custom,options,1),{animation:'glide',camera:'wide',...manual,duration,revealMs:518,staggerMs:323});
      assert.equal(draftMotion(custom,1,'Cinematic','slides',false,options).camera,'cut');
      for (const [motion,reduced] of [['Cinematic',true],['None',false],[false,false]]) {
        const {animation,camera} = draftMotion(custom,1,motion,'zoom',reduced,options);
        assert.deepEqual([animation,camera],['none','cut']);
      }
    }
  }
});

test('Split reads the panel positions including rotated labels and keeps opposite travel in reverse order',()=>{
  for (const vertical of [false,true]) {
    const {visit,composition} = pair(vertical);
    const {frame,builds} = composition;
    const axis = vertical ? 1 : 0;
    const row = {layout:'comparison',motionPlan:{order:'reverse',distance:100}};
    const {stop,motionSettings} = animateDraft(visit,row,composition,{direction:'kinetic',motion:'Cinematic'});
    assert.equal(motionSettings.animation,'split');
    assert.equal(motionSettings.sequence,'together');
    assert.equal(checkPaths(frame,stop).length,1);
    assert.deepEqual(stop.effects.map(e=>e.itemId),[...builds].reverse().flat().map(i=>i.id));
    const [a,b,c,d] = stop.effects;
    assert.deepEqual(a.path,b.path);
    assert.deepEqual(c.path,d.path);
    assert.ok(a.path.at(-1)[axis]>0 && c.path.at(-1)[axis]<0);
    assert.ok(stop.effects.every(e=>e.delay===0 && e.path.every(p=>!p[1-axis])));
    assert.doesNotMatch(JSON.stringify(stop),/kinetic|motionSettings|split/);
  }
});

test('Glide makes an S curve within available room and uses a wipe at a flush edge',()=>{
  const {visit,composition:{frame}} = pair();
  const deck = {...createBlankDeck(),frames:[frame],story:[visit]};
  const view = viewForStop(deck,visit);
  const glide = direction=>animateVisit(visit,view,visitBuilds(deck,visit),
    visitSettings({animation:'glide',camera:'smooth',distance:100,direction,sequence:'click'},0));
  for (const direction of ['left','right','top','bottom','auto']) {
    const stop = glide(direction);
    assert.equal(checkPaths(frame,stop).length,2);
    const [a,b,c,d] = stop.effects;
    assert.deepEqual(a.path,b.path);
    assert.deepEqual(c.path,d.path);
    for (const {path} of [a,c]) {
      const cross = path.at(-1)[0]===0 ? 0 : 1;
      assert.ok(path.some(p=>p[cross]>0) && path.some(p=>p[cross]<0));
    }
  }
  frame.items[0].x = 0;
  assert.deepEqual(glide('left').effects.map(e=>e.motion),['wipe','wipe','path','path']);
});

test('Pulse draws connectors and highlights marks in a single cue with legible captions',()=>{
  const {visit,composition} = pair();
  const {frame,builds} = composition;
  const arrow = newItem('arrow',{x:360,y:95,w:200,h:12});
  builds[1].unshift(arrow);
  frame.items.push(arrow);
  const {stop} = animateDraft(visit,{layout:'process',animation:'pulse',motionPlan:{sequence:'click'}},
    composition,{direction:'gallery',motion:'Subtle'});
  const deck = {...createBlankDeck(),frames:[frame],story:[stop]};
  const {cues} = timelineForStop(deck,stop);
  assert.deepEqual(cues.map(c=>c.map(e=>e.motion)),[['pop','fade'],['wipe','pop','fade']]);
  assert.deepEqual(parseDeck(JSON.stringify(deck)),deck);
});

test('all additional presets are available to both modes of Animate, with locally generated paths only',()=>{
  const {visit,composition:{frame}} = pair();
  for (const gpu of [true,false]) {
    const {prompt,schema,decode} = motionPlan([{frame,stop:visit}],'Show both sides',gpu);
    for (const animation of ['glide','split','pulse','wipe','pop','fade']) {
      const row = {animation,camera:'cut'};
      assert.ok(animations.includes(animation));
      assert.ok(prompt.includes(animation));
      if (gpu) assert.ok(schema.properties.stop1.properties.animation.enum.includes(animation));
      assert.deepEqual(decode(JSON.stringify({stop1:row})),[row]);
      assert.throws(()=>decode(JSON.stringify({stop1:{...row,path:[[1,2]]}})),/animation plan/);
    }
  }
});

test('pace clamps generated durations without mutating suggestions or accepting out-of-range edits',()=>{
  const row = {layout:'metric',motionPlan:{duration:3950,revealMs:4950,staggerMs:4700},
    timingOverrides:{duration:5001,revealMs:-1,staggerMs:'480'}};
  const source = structuredClone(row);
  const fields = ({duration,revealMs,staggerMs})=>[duration,revealMs,staggerMs];
  assert.deepEqual(fields(plan(row,{pace:'slow'})),[4000,5000,5000]);
  assert.deepEqual(row,source);
  const short = {...row,motionPlan:{duration:101,revealMs:52,staggerMs:0}};
  assert.deepEqual(fields(plan(short,{pace:'brisk'})),[100,50,0]);
  assert.deepEqual(fields(plan({...row,timingOverrides:{duration:1245}},{pace:'slow'})),[1245,5000,5000]);
});

test('standalone timing and camera edits activate draft controls without a style or model plan',()=>{
  const row = {layout:'hero',title:'Opening',detail:'A fresh perspective.'};
  const timingOverrides = {duration:899,revealMs:1749,sequence:'click'};
  const [timed,cut] = designSlides([{...row,timingOverrides},{...row,cameraOverride:'cut'}],{direction:'auto'});
  assert.equal(timed.stop.transition.duration,899);
  assert.equal(timed.motionSettings.revealMs,1749);
  assert.equal(timelineForStop({frames:[timed.frame]},timed.stop).cues.length,2);
  assert.ok(timed.stop.effects.every(effect=>effect.duration===1749));
  assert.equal(cut.stop.transition.travel,'cut');
});

test('long model reveals fit one eight-second cue while clicks and review edits keep their timing',()=>{
  const data = Array.from({length:10},(_,i)=>({label:'Row '+i,value:i+1}));
  function chart(sequence,timingOverrides,revealMs=5000) {
    const motionPlan = {sequence,revealMs,staggerMs:5000};
    const row = {title:'Ten values',layout:'bar',data,motionPlan,timingOverrides};
    const [{frame,stop,motionSettings}] = designSlides([row],{direction:'gallery',pace:'slow'});
    const {cues} = timelineForStop({frames:[frame]},stop);
    const {groupCount,revealMs:duration,staggerMs} = motionSettings;
    assert.equal(groupCount,10);
    assert.equal(cues.length,sequence==='click' ? 10 : 1);
    assert.ok(cues.flat().every(e=>e.duration===duration));
    const starts = [...new Set(cues[0].map(e=>e.wait))];
    if (sequence !== 'click') assert.deepEqual(starts,data.map((_,i)=>i*(sequence==='after' ? duration : staggerMs)));
    return {duration,staggerMs,end:starts.at(-1)+duration};
  }
  assert.equal(chart('after').end,8000);
  assert.equal(chart('stagger').end,7997);
  assert.equal(chart('stagger',undefined,300).staggerMs,555);
  assert.equal(chart('click').duration,5000);
  assert.equal(chart('after',{revealMs:1800}).end,18000);
  assert.equal(chart('stagger',{staggerMs:500}).end,8000);
  assert.equal(chart('stagger',{staggerMs:500,revealMs:4950}).end,9450);
});
