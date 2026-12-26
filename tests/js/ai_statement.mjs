import test from 'node:test';
import assert from 'node:assert/strict';
import { designPalette, designSlides } from '../../web/ai/ai-design.js';
import { directions, themes } from '../../web/ai/ai-direction.js';
import { createBlankDeck, headingObjects, parseDeck } from '../../web/core/model.js';
import { effectCues } from '../../web/core/animation.js';

const slide = {layout:'statement',title:'Stay.',chapter:'The next visit',detail:'Give the seedlings one more day.'};

function roundTrip(rows) {
  const deck = {...createBlankDeck(),frames:rows.map(r=>r.frame),story:rows.map(r=>r.stop)};
  assert.deepEqual(parseDeck(JSON.stringify(deck)),deck);
}

test('statements keep native headings and dark text on a solid accent across palettes and directions', () => {
  for (const theme of themes) for (const direction of directions) {
    const {pop,dark} = designPalette(theme);
    const rows = designSlides([slide,{...slide,chapter:''}],{theme,direction});
    roundTrip(rows);
    assert.deepEqual(rows.map(row=>row.chapter),[slide.chapter,undefined]);
    for (const {frame} of rows) {
      assert.equal(frame.backdrop.kind,'solid');
      assert.equal(frame.backdrop.color,pop);
      assert.deepEqual(headingObjects(frame).filter(h=>h.text).map(h=>[h.role,h.text]),
        [['kicker',slide.chapter],['title',slide.title]]);
      const {eyebrow,title} = frame.headings;
      assert.equal(title.size,132);
      assert.equal(title.color,dark);
      assert.equal(eyebrow.color,dark);
      assert.equal(eyebrow.align,title.align);
      assert.equal(frame.items.length,1);
      const [copy] = frame.items;
      assert.equal(copy.type,'text');
      assert.equal(copy.text,slide.detail);
      assert.equal(copy.color,dark);
      assert.equal(copy.align,title.align);
      assert.ok(copy.y > title.y*6.75+1.24*title.size);
      assert.ok(copy.y+copy.h <= 600);
    }
    assert.notEqual(rows[0].frame.headings.title.align,rows[1].frame.headings.title.align);
  }
});

test('remixing a title alone switches between centered and lower-left settings without adding furniture', () => {
  const spec = {layout:'statement',title:'Stay.'};
  const [{frame}] = designSlides([spec]);
  const [a,b] = designSlides([{...spec,variation:1},spec],{variation:0});
  assert.equal(frame.headings.title.align,'center');
  assert.equal(a.frame.headings.title.align,'left');
  assert.ok(a.frame.headings.title.y > frame.headings.title.y);
  assert.deepEqual(a.frame.headings,b.frame.headings);
  for (const f of [frame,a.frame,b.frame]) {
    assert.equal(f.headings.eyebrow,undefined);
    assert.deepEqual(f.items,[]);
  }
  roundTrip([a,b]);
});

test('long titles and maximum-length supporting points fit in order in both layouts', () => {
  const dense = {...slide,title:'庭'.repeat(120),chapter:'花'.repeat(60),
    detail:'葉'.repeat(600),points:Array(6).fill('種'.repeat(200))};
  const rows = designSlides([dense,dense],{theme:'Midnight',direction:'gallery'});
  roundTrip(rows);
  for (const {frame,stop} of rows) {
    const {title,eyebrow} = frame.headings;
    assert.equal(frame.title,dense.title);
    assert.ok(title.size < 132 && title.size >= 10);
    assert.ok(title.x+title.width <= 100);
    assert.ok(title.y*6.75 > eyebrow.y*6.75+2*eyebrow.size*1.15);
    const values = [dense.detail,...dense.points];
    assert.deepEqual(frame.items.map(item=>item.text),values);
    assert.equal(stop.notes,values.join('\n'));
    let bottom = title.y*6.75+title.size*(3*1.15+.09);
    for (const item of frame.items) {
      assert.ok(item.x >= 0 && item.x+item.w <= frame.w && item.y > bottom);
      bottom = item.y+item.h;
    }
    assert.ok(bottom < frame.h);
  }
});

test('copy and repeated points get distinct timed cues while the title and chapter stay visible', () => {
  const spec = {...slide,points:['Look closely.','Look closely.'],animation:'fade',
    timingOverrides:{sequence:'click',revealMs:625},notes:'Pause before continuing.'};
  const options = {direction:'kinetic',pace:'brisk',reducedMotion:false};
  const rows = designSlides([spec],options);
  roundTrip(rows);
  const [{frame,stop,motionSettings}] = rows;
  assert.equal(motionSettings.groupCount,3);
  assert.equal(stop.notes,spec.notes);
  assert.deepEqual(stop.effects.map(e=>e.itemId),frame.items.map(item=>item.id));
  assert.equal(effectCues(stop.effects).length,3);
  assert.ok(stop.effects.every(e=>e.duration===625));
  const [still] = designSlides([spec],{...options,reducedMotion:true});
  assert.deepEqual(still.stop.effects,[]);
  assert.equal(still.stop.transition.travel,'cut');
});

test('text-only decks alternate four arrangements with native copy, including a two-column pair',()=>{
  const text = {...slide,textOnly:true,points:['First','Second'],notes:'Pause.'};
  for (const theme of themes) for (const direction of directions) {
    const rows = designSlides(Array(4).fill(text),{theme,direction});
    roundTrip(rows);
    assert.ok(new Set(rows.map(({frame})=>frame.backdrop.color)).size >= 3);
    const positions = rows.map(({frame})=>[frame.headings.title,frame.items[0].x,frame.items[0].y]);
    assert.equal(new Set(positions.map(pos=>JSON.stringify(pos))).size,4);
    for (const {frame,stop} of rows) {
      const title = frame.headings.title;
      assert.equal(stop.notes,text.notes);
      assert.equal(frame.title,text.title);
      assert.deepEqual(frame.items.map(item=>item.text),[text.detail,...text.points]);
      for (const item of frame.items) {
        assert.equal(item.type,'text');
        assert.ok(item.x >= 0 && item.w+item.x <= frame.w && item.y+item.h <= frame.h);
        assert.ok(item.x >= (title.x+title.width)*12 || item.y > title.y*6.75+title.size*1.15);
      }
    }
  }
});
