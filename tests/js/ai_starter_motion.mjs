import test from 'node:test';
import assert from 'node:assert/strict';
import { animationStops } from '../../web/ai/ai-animate.js';
import { animateVisit, visitBuilds } from '../../web/ai/ai-animation.js';
import { motionStyles, offlineVisit } from '../../web/ai/ai-motion-styles.js';
import { timelineForStop } from '../../web/core/animation.js';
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

test('Step by step preserves the four separate Lesson answers when the quiz is framed',()=>{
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
  const next = applyOffline(deck,item,'explain','both');
  assert.deepEqual(timelineForStop(deck,next).cues,before.cues);
});
