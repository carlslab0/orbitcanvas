import test from 'node:test';
import assert from 'node:assert/strict';
import { slideCounts } from '../../web/ai/ai-creative-settings.js';
import { creativeDirection, narratives, storyBeats } from '../../web/ai/ai-direction.js';
import { storyPrompt, localContext, storyboard, designInput } from '../../web/ai/ai-storyboard.js';
import { designSlides } from '../../web/ai/ai-design.js';
import { styleDesign } from '../../web/ai/ai-presentation-style.js';
import { createBlankDeck } from '../../web/core/model.js';
import { prepareChapters, layoutChapters } from '../../web/story/chapters.js';

const brief = {task:'draft',text:'Explain the planting process',style:'Professional',language:'en',count:5};
const variations = [0,1,2,3];

test('the preview gives the exact story and focus used by cloud and local prompts', () => {
  for (const narrative of narratives) {
    const angles = new Set(), openings = new Set(), endings = new Set();
    for (const variation of variations) {
      const request = {...brief,narrative,variation};
      const plan = creativeDirection(request);
      assert.equal(plan.narrative,narrative === 'auto' ? 'explain' : narrative);
      const full = storyBeats(plan,8);
      for (const count of slideCounts) {
        const {beats,angle} = storyBeats(plan,count);
        assert.equal(beats.length,count);
        assert.equal(new Set(beats).size,count);
        assert.equal(beats[0],full.beats[0]);
        assert.equal(beats.at(-1),full.beats.at(-1));
        assert.equal(angle,full.angle);
        assert.ok(angle && beats.every(Boolean));
        for (const prompt of [storyPrompt,localContext]) {
          const text = prompt({...request,count});
          const story = text.match(/^Story \((\w+)\), one idea per slide in order: (.+?)\./m);
          assert.equal(story?.[1],plan.narrative);
          assert.deepEqual(story[2].split(' → '),beats);
          assert.ok(text.includes('focus on ' + angle + '.'));
        }
      }
      angles.add(full.angle);
      openings.add(full.beats[0]);
      endings.add(full.beats.at(-1));
    }
    for (const choices of [angles,openings,endings]) assert.equal(choices.size,3,narrative);
  }
});

test('a short pilot proposal keeps its success criterion and a decision before the ask',()=>{
  const plan = creativeDirection({...brief,narrative:'pitch',angleIndex:2});
  for (const count of [4,5,6,7,8]) {
    const {beats} = storyBeats(plan,count);
    assert.equal(beats.at(-2),'define when to stop or expand');
    if (count === 5) assert.ok(beats.includes('choose one observable sign of success'));
  }
});

const points = ['Prepare the bed','Sow seeds','Water gently'];
const slides = Array.from({length:brief.count},(_,i)=>({
  title:'Planting bed ' + (i+1),detail:'Start with loose soil.',layout:'process',points
}));

test('explicit canvas choices override a conflicting proposal across reruns', () => {
  for (const [cue,arrangement] of [
    ['hub-and-spoke','radial'],['timeline','timeline'],['row layout','row'],['zoom map','map']
  ]) {
    const proposal = {
      arrangement:arrangement === 'map' ? 'row' : 'map',
      slides:[{...slides[0],layout:'hero'},...slides.slice(1)]
    };
    assert.equal(creativeDirection(brief,proposal).arrangement,proposal.arrangement);
    for (const variation of variations) {
      const request = {...brief,variation,text:brief.text + ' using a ' + cue};
      assert.equal(creativeDirection(request,proposal).arrangement,arrangement);
      assert.ok(storyPrompt(request).includes('arrangement ' + arrangement + '.'));
      assert.equal(storyboard(JSON.stringify(proposal),request).arrangement,arrangement);
    }
  }
});

function geometry(plan) {
  const design = {...plan,...styleDesign('auto',plan),presentationStyle:'auto'};
  const input = designInput(plan.outline,plan);
  const rows = designSlides(input,design).map(({frame,stop,chapter})=>({frame,stop,chapter,title:frame.title,nodes:[stop]}));
  prepareChapters(rows,design.presentationStyle);
  const {frames} = layoutChapters(createBlankDeck(),rows,design.arrangement,design);
  const box = ({x,y,w,h})=>[x,y,w,h];
  const steps = frames.map(frame=>points.map(point=>{
    const item = frame.items.find(item=>item.text === point);
    assert.ok(item,frame.title + ' is missing ' + point);
    return box(item);
  }));
  return {canvas:frames.map(box),steps};
}

test('repeated process replies vary chapter and step placement while each review stays fixed', () => {
  const reply = JSON.stringify({arrangement:'map',theme:'Studio',slides});
  const reviews = variations.map(variation=>{
    const request = {...brief,variation};
    const plan = storyboard(reply,request);
    assert.equal(plan.arrangement,creativeDirection(request).arrangement);
    assert.equal(plan.specs.length,slides.length);
    for (const spec of plan.specs) {
      assert.equal(spec.layout,'process');
      assert.deepEqual(spec.points,points);
    }
    return {plan,positions:geometry(plan)};
  });
  const distinct = select=>new Set(reviews.map(({positions})=>JSON.stringify(select(positions)))).size;
  assert.ok(distinct(p=>p.canvas) >= 3);
  assert.ok(distinct(p=>p.steps) > 1);
  assert.equal(distinct(p=>p),variations.length);
  for (const {plan,positions} of reviews) assert.deepEqual(geometry(plan),positions);
});
