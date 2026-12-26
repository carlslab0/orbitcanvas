import test from 'node:test';
import assert from 'node:assert/strict';
import { designSlides } from '../../web/ai/ai-design.js';
import { chartSpec } from '../../web/canvas/charts.js';
import { visualBox } from '../../web/core/story.js';

const directions = ['editorial','gallery','blueprint','kinetic'];
const data = [{label:'April',value:22},{label:'May',value:34}];
const title = 'How the community garden transformed our formerly empty playground into a growing space for the neighborhood';
const detail = 'Plant a seed and you have a reason to come back tomorrow.';
const points = ['Prepare the beds','Choose the seeds','Water gently','Watch for shoots'];

function position({x,y,w,h}) { return [x,y,w,h]; }

function positions({layout,points,detail},frame) {
  const {x,y,align} = frame.headings.title;
  const items = frame.items.filter(item=>item.chartData ||
    item.type === 'text' && (layout === 'quote' ? item.text === detail : points?.includes(item.text)));
  return JSON.stringify([x,y,align,...items.map(position)]);
}

function variations(slide) {
  for (const variation of [0,1,2,3,65535]) {
    const layouts = new Set();
    for (const direction of directions) {
      const [{frame}] = designSlides([slide],{direction,variation});
      if (slide.detail) assert.equal(frame.items[0].text,slide.detail);
      layouts.add(positions(slide,frame));
      for (const item of frame.items) {
        const {x,y,w,h} = visualBox(item);
        assert.ok(x>=0 && y>=0 && x+w<=1200 && y+h<=675,slide.layout);
      }
    }
    assert.equal(layouts.size,4,slide.layout);
  }
}

test('remixes give charts four placements, including a long title with no caption', () => {
  for (const layout of ['bar','line','donut','table']) {
    const slide = {title,layout,data};
    variations(slide);
    variations({...slide,detail});
    const boxes = new Set();
    for (const variation of [0,1,2,3]) {
      const [{frame}] = designSlides([slide],{direction:'gallery',variation});
      const parts = frame.items.filter(item=>item.groupId?.startsWith('chart-'));
      assert.equal(chartSpec(parts).type,layout);
      assert.deepEqual(parts[0].chartData.cells,data.map(({label,value})=>[label,String(value)]));
      boxes.add(JSON.stringify(position(parts[0])));
    }
    assert.equal(boxes.size,4);
  }
});

test('each look starts quotes, comparisons, diagrams and processes in a different arrangement', () => {
  const sample = {title:'The garden club',detail};
  variations({...sample,layout:'quote'});
  variations({...sample,layout:'comparison',points:points.slice(0,2)});
  for (const layout of ['diagram','process']) for (const n of [2,3,4])
    variations({...sample,layout,points:points.slice(0,n)});
});

test('each process arrow builds with the step it points to, including the stepped layout', () => {
  const slide = {title:'The garden club',detail,layout:'process',points,animation:'cascade'};
  const directionsSeen = new Set();
  for (const direction of directions) {
    const [{frame,stop}] = designSlides([slide],{direction,reducedMotion:false});
    const delay = item => stop.effects.find(effect=>effect.itemId===item.id).delay;
    const steps = points.map(value=>frame.items.find(item=>item.text===value));
    const arrows = frame.items.filter(item=>item.type==='arrow');
    assert.equal(arrows.length,steps.length-1);
    arrows.forEach((arrow,i)=>{
      directionsSeen.add(arrow.rotation ? 'diagonal' : arrow.direction);
      assert.equal(delay(arrow),delay(steps[i+1]));
      assert.ok(delay(steps[i])<delay(steps[i+1]));
    });
  }
  assert.deepEqual(directionsSeen,new Set(['down','right','diagonal']));
});
