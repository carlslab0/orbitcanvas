import test from 'node:test';
import assert from 'node:assert/strict';
import { animationStops, motionPlan } from '../../web/ai/ai-animate.js';
import { animateVisit, visitBuilds, visitSettings } from '../../web/ai/ai-animation.js';
import { localMotion, motionSketch, motionStyles } from '../../web/ai/ai-motion-styles.js';
import { createBlankDeck, newEffect, newFrame, newItem, newStop, parseDeck } from '../../web/core/model.js';
import { timelineForStop } from '../../web/core/animation.js';

function route() {
  const a = newFrame(), b = newFrame({x:650}), c = newFrame({x:3200});
  for (const frame of [a,b,c]) {
    frame.items.push(newItem('shape',{x:80,y:70,w:100,h:90}),newItem('shape',{x:330,y:70,w:100,h:90}));
  }
  const visit = frame=>newStop({type:'frame',frameId:frame.id});
  const first = visit(a);
  first.effects.push(newEffect(a.items[0].id,'fade-out',{duration:670}));
  first.visibility.push({itemId:a.items[0].id,visible:true});
  first.transition = {travel:'custom',pullback:38,bend:114,duration:950};
  const story = [first,visit(b),visit(c),
    newStop({type:'object',frameId:c.id,itemId:c.items[0].id}),
    newStop({type:'region',rect:{x:3200,y:0,w:400,h:250}}),
    newStop({type:'wide',frameIds:[b.id,c.id]}),newStop({type:'canvas'})];
  return {...createBlankDeck(),frames:[a,b,c],story};
}

test('local plans follow the original route across selections and pass the same decoder as provider plans',()=>{
  const deck = route(), items = animationStops(deck), before = structuredClone(items);
  const {decode} = motionPlan(items,'',false);
  for (const style of Object.keys(motionStyles)) {
    const plans = localMotion(items,style);
    const keyed = Object.fromEntries(plans.map((row,i)=>['stop'+(i+1),row]));
    assert.deepEqual(decode(JSON.stringify(keyed)),plans);
    const copy = structuredClone(deck);
    plans.forEach((row,i)=>{
      const {stop,view,position} = items[i];
      assert.deepEqual(localMotion([items[i]],style),[row]);
      assert.deepEqual(visitSettings(row,position-1),row);
      assert.deepEqual(motionSketch(items[i],style),{animation:row.animation,camera:row.camera});
      copy.story[i] = animateVisit(stop,view,visitBuilds(deck,stop),row);
    });
    assert.deepEqual(parseDeck(JSON.stringify(copy)),copy);
    assert.equal(plans[2].camera,'wide');
    assert.ok(plans[2].duration > plans[1].duration);
    for (const shot of plans.slice(3)) {
      assert.equal(shot.camera,'direct');
      assert.equal(shot.bend,0);
      assert.equal(shot.sequence,'together');
    }
  }
  assert.deepEqual(items,before);
});

test('scoped changes preserve the other track, including custom travel, effects and initial visibility',()=>{
  const deck = route(), [item] = animationStops(deck);
  const {stop,view} = item, groups = visitBuilds(deck,stop);
  for (const style of Object.keys(motionStyles)) {
    const [camera] = localMotion([item],style,'camera');
    assert.equal(camera.animation,'keep');
    const moved = animateVisit(stop,view,groups,camera);
    assert.notDeepEqual(moved.transition,stop.transition);
    assert.deepEqual(moved.effects,stop.effects);
    assert.deepEqual(moved.visibility,stop.visibility);
    const [objects] = localMotion([item],style,'objects');
    assert.equal(objects.camera,'keep');
    const built = animateVisit(stop,view,groups,objects);
    assert.deepEqual(built.transition,stop.transition);
    assert.notDeepEqual(built.effects,stop.effects);
    const {cues} = timelineForStop(deck,built);
    assert.equal(cues.length,style === 'explain' ? 2 : 1);
    if (style === 'kinetic') {
      const [left,right] = built.effects;
      assert.ok(left.path.at(-1)[0] < 0 && right.path.at(-1)[0] > 0);
    }
  }
});

test('geometry bounds the arc and dense scenes keep a short lead-in without reading private content',()=>{
  const privateText = ()=>{throw Error('read private content')};
  const item = {position:2,leg:'near right similar scale',objects:200,
    view:{rect:{w:100,h:50}},frame:{get title(){return privateText()}},
    stop:{target:{type:'frame'},get notes(){return privateText()}}};
  for (const style of Object.keys(motionStyles)) {
    const [plan] = localMotion([item],style);
    assert.ok(Math.abs(plan.bend) <= 4);
    assert.equal(plan.animation,'fade');
    assert.ok(plan.staggerMs*(item.objects-1) <= 1400);
    assert.equal(plan.sequence,'stagger');
  }
  const [normal] = localMotion([{...item,view:{rect:{w:1000,h:650}}}]);
  assert.ok(normal.bend > 4);
});

test('heading-only stops still vary, and the sketch also works with minimal frame data',()=>{
  const frame = newFrame(), stop = newStop({type:'frame',frameId:frame.id});
  const first = {frame,stop,position:1,leg:'from overview',objects:0};
  const second = {...first,position:2,leg:'near right similar scale'};
  for (const style of Object.keys(motionStyles)) {
    const [opening,next] = localMotion([first,second],style);
    assert.deepEqual(motionSketch({frame,stop},style),{animation:opening.animation,camera:opening.camera});
    assert.notEqual(opening.animation,next.animation);
  }
  assert.equal(motionSketch(first,'tour','camera').animation,'keep');
  assert.equal(motionSketch(first,'tour','objects').camera,'keep');
});
