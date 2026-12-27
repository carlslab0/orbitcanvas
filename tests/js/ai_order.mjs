import test from 'node:test';
import assert from 'node:assert/strict';
import { outlineRanges, canMove, moveSlide } from '../../web/ai/ai-order.js';
import { outlineSource } from '../../web/story/chapters.js';

test('move titles with detail lines and retain authored separators and chapter headings', () => {
  const intro = '1. Start\r\n  Before\r\n\r\n  After', end = 'End\r\n\tNext', first = '# Summary\r\n';
  const rest = '\r\n# Next\r\nLast\r\n';
  const outline = first+intro+'\r\n\r\n'+end+rest;
  const ranges = outlineRanges(outline);
  assert.deepEqual(ranges.map(({start,end})=>outline.slice(start,end)),[intro,end,'Last']);
  const plan = {outline,specs:[{notes:'First'},{notes:'Second'},{}]};
  const down = moveSlide(plan,0,1);
  assert.equal(down.outline,first+end+'\r\n\r\n'+intro+rest);
  assert.deepEqual(moveSlide(down,1,-1),plan);
  assert.equal(moveSlide(down,1,1),down);
  assert.equal(moveSlide(down,2,-1),down);
  assert.equal(canMove(ranges,0,-1),false);
  assert.equal(canMove(ranges,2,1),false);
});

test('explicit order disambiguates even identical slides and preserves look undo references', () => {
  const plan = {outline:'Fazit\nFazit',specs:[{notes:'A',image:{src:'local'}},{notes:'B',variation:8}]};
  const moved = moveSlide(plan,1,-1);
  assert.equal(moved.outline,plan.outline);
  assert.equal(moved.specs[0],plan.specs[1]);
  assert.equal(moved.specs[1],plan.specs[0]);
  assert.equal(plan.specs[0].notes,'A');
});

test('the first title can be indented after a heading without becoming a detail after a move', () => {
  for (const title of ['  Hello','  # This is a title','\t- Bullet']) {
    const plan = {outline:'# Section\n'+title+'\n  Detail\nLast',specs:[{},{}]};
    const moved = moveSlide(plan,0,1);
    const [first,second] = outlineSource(moved.outline);
    assert.equal(first.title,'Last');
    assert.equal(second.title,outlineSource(plan.outline)[0].title);
    assert.equal(second.frame.items[0].text,'Detail');
  }
});
