import test from 'node:test';
import assert from 'node:assert/strict';
import { animationStops } from '../../web/ai/ai-animate.js';
import { animateVisit, visitBuilds } from '../../web/ai/ai-animation.js';
import { designSlides } from '../../web/ai/ai-design.js';
import { motionStyles, offlineVisit } from '../../web/ai/ai-motion-styles.js';
import { timelineForStop } from '../../web/core/animation.js';
import { createBlankDeck, newEffect, newItem, parseDeck } from '../../web/core/model.js';
import { starterDeck } from '../../web/ui/templates.js';

function applyOffline(deck,item,style,scope) {
  const {stop,view} = item;
  const groups = visitBuilds(deck,stop);
  const timeline = timelineForStop(deck,stop);
  const {settings,skip} = offlineVisit(item,groups,timeline,style,scope);
  return animateVisit(stop,view,groups.filter((_,i)=>!skip.has(i)),settings,timeline);
}

test('offline styles preserve starter artwork and authored reveals on canvas and region visits',()=>{
  for (const name of ['portfolio','lesson']) {
    const deck = starterDeck(name);
    const items = animationStops(deck);
    assert.ok(items.some(({stop})=>stop.effects.length));
    for (const item of items) {
      const before = structuredClone(item.stop);
      for (const style of Object.keys(motionStyles)) {
        for (const scope of ['objects','both']) {
          const next = applyOffline(deck,item,style,scope);
          const label = `${item.title} / ${style} / ${scope}`;
          assert.deepEqual(next.effects,before.effects,label);
          assert.deepEqual(next.visibility,before.visibility,label);
          if (scope === 'objects') assert.deepEqual(next.transition,before.transition,label);
        }
      }
    }
  }
});

test('all motion styles preserve the four separate Lesson answers when the quiz is framed',()=>{
  const deck = starterDeck('lesson');
  const quiz = deck.story.find(stop=>stop.effects.length === 4);
  // The starter uses a free canvas. Reuse its artwork and quiz cues in a frame.
  const [frame] = deck.frames;
  Object.assign(frame,{free:false,w:960,h:540});
  quiz.target = {type:'frame',frameId:frame.id};
  deck.story = [quiz];
  const [item] = animationStops(deck);
  const before = timelineForStop(deck,quiz);
  assert.equal(before.cues.length,4);
  for (const style of Object.keys(motionStyles)) {
    const next = applyOffline(deck,item,style,'both');
    assert.deepEqual(timelineForStop(deck,next).cues,before.cues);
  }
});

function generated(direction,count=1) {
  const rows = Array.from({length:count},(_,i)=>({title:'Chapter '+i,detail:'Body',layout:'editorial'}));
  const slides = designSlides(rows,{direction,presentationStyle:'slides'});
  const deck = {...createBlankDeck(),frames:slides.map(s=>s.frame),story:slides.map(s=>s.stop)};
  return parseDeck(JSON.stringify(deck));
}

test('offline styles animate just the original content of saved slides, without extra clicks for decoration',()=>{
  for (const direction of ['auto','kinetic','gallery','editorial','blueprint']) {
    const deck = generated(direction,12);
    for (const item of animationStops(deck)) {
      const before = timelineForStop(deck,item.stop);
      for (const style of Object.keys(motionStyles)) {
        const next = applyOffline(deck,item,style,'objects');
        const after = timelineForStop(deck,next);
        assert.deepEqual(after.initial,before.initial);
        assert.deepEqual(next.transition,item.stop.transition);
        assert.equal(after.cues.length,style === 'explain' ? 2 : 1,direction+' / '+style);
      }
    }
  }
});

test('a static group stays visible unless explicitly checked in review',()=>{
  const deck = generated('kinetic');
  const [item] = animationStops(deck);
  const caption = newItem('text',{text:'Always available'});
  item.frame.items.push(caption);
  const groups = visitBuilds(deck,item.stop);
  const timeline = timelineForStop(deck,item.stop);
  const {settings,skip} = offlineVisit(item,groups,timeline,'explain','both');
  const index = groups.findIndex(g=>g.parts.includes(caption));
  assert.ok(skip.delete(index));
  const next = animateVisit(item.stop,item.view,groups.filter((_,i)=>!skip.has(i)),settings,timeline);
  const after = timelineForStop(deck,next);
  assert.equal(after.cues.length,3);
  assert.equal(after.initial.get(caption.id),false);
  assert.equal(after.initial.size,timeline.initial.size+1);
});

test('preserve exits, explicit visibility and builds spanning protected or partially animated groups',()=>{
  for (const change of ['exit','visible','locked','partial']) {
    const deck = generated('kinetic');
    const [item] = animationStops(deck);
    const {stop,frame} = item;
    const art = frame.items.find(part=>part.groupId);
    if (change === 'exit') stop.effects = [newEffect(art.id,'fade-out')];
    if (change === 'visible') stop.visibility = [{itemId:art.id,visible:true}];
    if (change === 'locked') art.locked = true;
    if (change === 'partial') stop.effects = stop.effects.filter(effect=>effect.itemId!==art.id);
    for (const style of Object.keys(motionStyles)) {
      assert.deepEqual(applyOffline(deck,item,style,'objects'),stop);
    }
  }
});
