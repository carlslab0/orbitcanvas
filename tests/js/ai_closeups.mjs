import test from 'node:test';
import assert from 'node:assert/strict';
import { closeupCandidate } from '../../web/ai/ai-closeups.js';
import { designSlides } from '../../web/ai/ai-design.js';
import { directions } from '../../web/ai/ai-direction.js';
import { visuals } from '../../web/ai/ai-storyboard.js';
import { newStop } from '../../web/core/model.js';
import { viewForStop, visualBox } from '../../web/core/story.js';
import { stageCamera } from '../../web/present/playback.js';

const title = 'The spring planting window';
const detail = 'Plant after the last frost to protect the seedlings.';
const data = [{label:'Tray A',value:38},{label:'Tray B',value:21}];
const image = {w:1200,h:800,text:'Seed trays',src:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M/wHwAF/gL+X2NDWQAAAABJRU5ErkJggg=='};

// Exercise all placements, including both editions of each illustrated spread.
function* designs(spec,period) {
  const row = {title,detail,...spec};
  for (const direction of directions) {
    for (const variation of [...Array(period).keys(),65535]) {
      const [slide] = designSlides([row],{direction,variation,presentationStyle:'zoom'});
      Object.assign(slide.frame,{x:-1480,y:895});
      yield {...row,...slide};
    }
  }
}

function inside(outer,{x,y,w,h}) {
  assert.ok(w > 0 && h > 0 && x >= outer.x-1e-8 && y >= outer.y-1e-8 &&
    x+w <= outer.x+outer.w+1e-8 && y+h <= outer.y+outer.h+1e-8);
}

function check({frame},candidate,parts) {
  const {itemId,rect,title} = candidate;
  assert.ok(title.trim() && title.length <= 160);
  assert.notEqual(Boolean(itemId),Boolean(rect));
  const target = rect ? {type:'region',rect:{...rect,x:rect.x+frame.x,y:rect.y+frame.y}} :
    {type:'object',frameId:frame.id,itemId};
  const view = viewForStop({frames:[frame]},newStop(target));
  assert.deepEqual(view.frameIds,[frame.id]);
  inside(frame,view.rect);
  assert.ok(parts.length);
  for (const part of parts) {
    const box = visualBox(part);
    inside(view.rect,{...box,x:frame.x+box.x,y:frame.y+box.y});
  }
  for (const [w,h] of [[1280,720],[390,844],[3840,2160]]) {
    const {x,y,scale} = stageCamera(view,w,h);
    const box = view.rect;
    inside({x:0,y:0,w,h},{x:x+scale*box.x,y:y+scale*box.y,w:box.w*scale,h:box.h*scale});
    if (w === 1280) assert.ok(scale > w/frame.w);
  }
}

test('chart close-ups follow the entire editable card, including donut legends',()=>{
  for (const layout of ['bar','line','donut','table']) {
    for (const slide of designs({layout,data,chartTitle:'Seedlings'},4)) {
      const parts = slide.frame.items.filter(item=>item.groupId?.startsWith('chart-'));
      const candidate = closeupCandidate(slide);
      assert.deepEqual(candidate,{itemId:parts.find(item=>item.chartData).id,title:'Seedlings'});
      check(slide,candidate,parts);
    }
  }
});

test('photo close-ups track the image across portrait and landscape spreads',()=>{
  for (const h of [800,1800]) {
    for (const slide of designs({layout:'editorial',image:{...image,h}},5)) {
      const photo = slide.frame.items.find(item=>item.type === 'image');
      const candidate = closeupCandidate(slide);
      assert.deepEqual(candidate,{itemId:photo.id,title:image.text});
      check(slide,candidate,[photo]);
    }
  }
});

test('every illustration fits as a whole, including rotated leaves, petals and arrows',()=>{
  for (const visual of visuals) {
    let count = 0;
    for (const slide of designs({layout:'hero',visual},10)) {
      const parts = slide.frame.items.filter(item=>item.groupId?.startsWith('art-'));
      const candidate = closeupCandidate(slide);
      if (candidate.rect) {
        count++;
        check(slide,candidate,parts);
      } else {
        // Already screen-filling art may give way to a substantial caption.
        const body = slide.frame.items.find(item=>item.text === detail);
        assert.equal(candidate.itemId,body.id);
        check(slide,candidate,[body]);
      }
    }
    assert.ok(count > 0,visual);
  }
});

test('metric units and opening quotation marks stay with their content',()=>{
  for (const slide of designs({layout:'metric',data:data.slice(0,1)},6)) {
    const candidate = closeupCandidate(slide);
    assert.equal(candidate.title,'38 Tray A');
    check(slide,candidate,slide.frame.items.filter(item=>['38','Tray A'].includes(item.text)));
  }
  const shots = new Set();
  for (const slide of designs({layout:'quote'},4)) {
    const candidate = closeupCandidate(slide);
    const parts = slide.frame.items.filter(item=>['“',detail].includes(item.text));
    const narrow = parts.find(item=>item.text === detail).w < 700;
    assert.equal(Boolean(candidate),narrow);
    if (!candidate) continue;
    shots.add(candidate.rect.x);
    assert.equal(candidate.title,detail);
    check(slide,candidate,parts);
  }
  assert.equal(shots.size,2);
});

test('stage layouts land on an explanatory point, never a step number or folio',()=>{
  for (const layout of ['comparison','process','diagram']) {
    const points = ['Prepare the beds','Collect the seeds','Water gently','Watch for shoots'];
    if (layout === 'comparison') points.length = 2;
    for (const slide of designs({layout,points},4)) {
      const candidate = closeupCandidate(slide);
      const conclusion = slide.frame.items.find(item=>item.text === points.at(-1));
      assert.equal(candidate.itemId,conclusion.id);
      check(slide,candidate,[conclusion]);
    }
  }
});

test('skip missing, decorative, tiny or clipped subjects',()=>{
  const [labels] = designs({layout:'comparison',points:['A','B'],detail:''},1);
  assert.equal(closeupCandidate(labels),null);
  const [slide] = designs({layout:'hero',image,detail:''},1);
  const photo = slide.frame.items.find(item=>item.type === 'image');
  photo.x = -1;
  assert.equal(closeupCandidate(slide),null);
  Object.assign(photo,{x:200,w:32,h:32});
  assert.equal(closeupCandidate(slide),null);
  slide.frame.items = slide.frame.items.filter(item=>item !== photo);
  assert.equal(closeupCandidate({...slide,detail:'01 / 01'}),null);
  const [art] = designs({layout:'hero',visual:'bloom',detail:''},1);
  art.frame.items.find(item=>item.groupId).y = -50;
  assert.equal(closeupCandidate(art),null);
});

test('a ratio beneath the amount is a real label even when it resembles a folio',()=>{
  const [slide] = designs({layout:'metric',data:[{value:23,label:'1/2'}]},1);
  const candidate = closeupCandidate(slide);
  assert.equal(candidate.title,'23 1/2');
  check(slide,candidate,slide.frame.items.filter(item=>['23','1/2'].includes(item.text)));
});
