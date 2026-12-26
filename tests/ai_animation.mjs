import assert from 'node:assert/strict';
import test from 'node:test';
import { animations, animateStop } from '../ai-animation.js';
import { designSlides } from '../ai-design.js';
import { timelineForStop, visibilityAt } from '../animation.js';
import { createBlankDeck, headingId, newEffect, newFrame, newItem, newStop, parseDeck } from '../model.js';
import { cameraFlight, viewForStop, visualBox } from '../story.js';
import { offlineFile, trailKeyframes } from '../playback.js';
import { filmTimeline } from '../film.js';
import { printPlan } from '../publish.js';

const sample = {title:'Plant basil', detail:'Start in a sunny window.', notes:'Private speaker cue'};
const processSlide = {...sample, layout:'process', points:['Add soil','Sow seeds','Water gently']};

function roundTrip(rows) {
  const deck = {...createBlankDeck(),frames:rows.map(r => r.frame),story:rows.map(r => r.stop)};
  const restored = parseDeck(JSON.stringify(deck));
  assert.deepEqual(restored, deck);
  for (const stop of restored.story) {
    const time = timelineForStop(restored,stop);
    assert.deepEqual(time.effects,stop.effects);
    assert.equal(time.initial.size,stop.effects.length);
    assert.equal(time.cues.length,stop.effects.length ? 1 : 0);
    for (const visible of time.initial.values()) assert.equal(visible,false);
    for (const visible of visibilityAt(time,1).values()) assert.equal(visible,true);
  }
  return restored;
}

test('presets author native reveals, keep each step together and leave framing visible', () => {
  const slides = animations.map(animation => ({...processSlide,animation}));
  const rows = designSlides(slides);
  roundTrip(rows);
  const byStyle = Object.fromEntries(rows.map((row,i) => [slides[i].animation,row.stop.effects]));
  assert.equal(byStyle.auto.length,3);
  assert.ok(byStyle.auto.every(e => !e.motion && e.kind === 'fade-in'));
  assert.equal(byStyle.none.length,0);
  assert.ok(byStyle.rise.every(e => e.motion === 'rise'));
  assert.ok(byStyle.focus.some(e => e.motion === 'pop'));
  assert.ok(byStyle.trace.every(e => e.motion === 'path'));
  const {frame} = rows[animations.indexOf('cascade')];
  const animated = new Map(byStyle.cascade.map(e => [e.itemId,e]));
  assert.ok(frame.items.slice(-4).every(item => !animated.has(item.id)));
  const point = label => animated.get(frame.items.find(i => i.text === label).id);
  const delays = processSlide.points.map(label => point(label).delay);
  assert.ok(delays[0] === 0 && delays[1] > 0 && delays[2] > delays[1]);
  assert.equal(point('02').delay,delays[1]);
  const arrows = frame.items.filter(i => i.type === 'arrow').map(i => animated.get(i.id));
  assert.ok(arrows.every(e => e.motion === 'wipe'));
  assert.deepEqual(arrows.map(e => e.delay),delays.slice(1));
});

test('charts reveal values and labels by source row, without hiding axes or modifying data', () => {
  const data = [{label:'April',value:21},{label:'May',value:17},{label:'June',value:25}];
  const rows = designSlides(['bar','line','donut','table'].map(layout =>
    ({...sample,layout,data,animation:'cascade'})));
  roundTrip(rows);
  for (const {frame,stop} of rows) {
    const delays = new Map(stop.effects.map(e => [e.itemId,e.delay]));
    const parts = frame.items.filter(i => i.groupId?.startsWith('chart-'));
    const card = parts.find(i => i.chartData);
    assert.deepEqual(card.chartData.cells,data.map(d => [d.label,String(d.value)]));
    assert.ok(!delays.has(card.id));
    assert.ok(parts.filter(i => /^plot-(axis|title)-/.test(i.id)).every(i => !delays.has(i.id)));
    let before = -1;
    for (let i=0; i<data.length; i++) {
      const members = parts.filter(item => new RegExp('^plot-(mark|value|segment|label)' + i + '-').test(item.id));
      const delay = delays.get(members[0].id);
      assert.ok(delay > before && members.length >= 2 && members.every(item => delays.get(item.id) === delay));
      before = delay;
    }
  }
});

test('existing frames keep visit metadata and exclude locked groups, navigation and playback controls', () => {
  const frame = newFrame({...sample,subtitle:'Tools'});
  const label = newItem('text',{text:'Pot'});
  frame.items.push(label, newItem('shape',{groupId:'frozen',locked:true}),
    newItem('text',{groupId:'frozen'}), newItem('audio'), newItem('video'),
    newItem('text',{href:'https://example.test/'}), newItem('shape',{x:0,y:0,w:frame.w,h:frame.h}));
  const stop = newStop({type:'frame',frameId:frame.id},{title:'Start',notes:sample.notes,stage:'context'});
  stop.effects = [newEffect(label.id,'fade-out')];
  stop.visibility = [{itemId:label.id,visible:true}];
  stop.poses = [{itemId:label.id,dx:8}];
  const before = structuredClone({frame,stop});
  const next = animateStop(frame,stop,'trace',{transition:'wide'});
  assert.deepEqual({frame,stop},before);
  for (const field of ['id','title','target','notes','poses','stage']) assert.deepEqual(next[field],stop[field]);
  assert.notEqual(next.poses,stop.poses);
  assert.equal(next.transition.travel,'wide');
  assert.deepEqual(next.visibility,[]);
  assert.deepEqual(next.effects.map(e => e.itemId),[headingId(frame,'subtitle'),label.id]);
  assert.ok(next.effects.every(e => e.kind === 'fade-in' && e.motion === 'path'));
  roundTrip([{frame,stop:next}]);
  assert.deepEqual(animateStop({...frame,locked:true},stop,'rise'),stop);
  assert.throws(() => animateStop(newFrame(),stop,'rise'),/this frame/);
  assert.throws(() => animateStop(frame,newStop({type:'canvas'}),'rise'),/this frame/);
});

test('reduced motion and None override explicit paths and travel, while a cut can still build', t => {
  const slides = [{...processSlide,animation:'trace',transition:'wide'}];
  const original = globalThis.matchMedia;
  t.after(() => {
    if (original) globalThis.matchMedia = original;
    else delete globalThis.matchMedia;
  });
  globalThis.matchMedia = q => ({matches:q === '(prefers-reduced-motion: reduce)'});
  for (const opts of [{}, {motion:'None'}, {motion:false}, {motion:'Cinematic',reducedMotion:true}]) {
    const [row] = designSlides(slides,opts);
    roundTrip([row]);
    assert.deepEqual(row.stop.effects,[]);
    assert.equal(row.stop.transition.travel,'cut');
  }
  const [cut, wide] = designSlides([{...sample,animation:'rise',transition:'cut'},
    {...sample,animation:'none',transition:'wide'}],{motion:'Cinematic'});
  assert.equal(cut.stop.transition.travel,'cut');
  assert.ok(cut.stop.effects.some(e => e.motion === 'rise'));
  assert.equal(wide.stop.transition.travel,'wide');
  assert.deepEqual(wide.stop.effects,[]);
});

test('unknown animation and camera choices cannot inject target IDs, paths or executable settings', () => {
  const unsafe = {itemId:'injected',motion:'path',path:[[100000,100000]],kind:'fade-out'};
  const rows = designSlides(['constructor','__proto__',unsafe].map(animation =>
    ({...processSlide,animation,transition:unsafe,effects:[unsafe],builds:[[unsafe]]})));
  roundTrip(rows);
  for (const {stop} of rows) {
    assert.equal(stop.transition.travel,'custom');
    assert.equal(stop.effects.length,3);
    assert.ok(stop.effects.every(e => !e.path && !e.motion && e.kind === 'fade-in'));
    assert.doesNotMatch(JSON.stringify(stop),/injected/);
  }
});

test('curved entrances stay in bounds and land on the artwork in offline and film playback', () => {
  const rows = designSlides(['smooth','wide','cut'].map(transition =>
    ({...sample,layout:'hero',visual:'globe',animation:'trace',transition})),{motion:'Cinematic'});
  const deck = roundTrip(rows);
  const steps = deck.story.map(stop => {
    const {initial,cues} = timelineForStop(deck,stop);
    const {rect,frameIds} = viewForStop(deck,stop);
    return {...stop.transition,frameIds,rect,initial:[...initial],effects:cues};
  });
  const [first,second] = steps;
  const art = first.rect.items.filter(i => i.groupId);
  const moves = new Map(first.effects[0].map(e => [e.itemId,e]));
  const {path} = moves.get(art[0].id);
  assert.ok(path.length > 2);
  for (const item of art) {
    assert.deepEqual(moves.get(item.id).path,path);
    const box = visualBox(item);
    for (const [x,y] of path) {
      assert.ok(box.x+x >= 0 && box.x+x+box.w <= first.rect.w);
      assert.ok(box.y+y >= 0 && box.y+y+box.h <= first.rect.h);
    }
  }
  const keys = trailKeyframes(path,false,.75);
  assert.equal(keys[0].opacity,0);
  assert.deepEqual(keys.at(-1),{translate:'0px 0px',offset:1,opacity:.75});
  const [flight,options] = cameraFlight(first.rect,second.rect,{a:1,e:0,f:0},1,1200,675,second,false);
  assert.equal(options.duration,second.duration);
  assert.match(flight[24].transform,/scale\(0\./);
  assert.match(flight.at(-1).transform,/scale\(1\)/);
  const plan = printPlan(steps,[0,1,2],true);
  const {events} = filmTimeline(steps,plan,2);
  assert.equal(events.length,6);
  assert.equal(events[1].duration,Math.max(...first.effects[0].map(e => e.wait+e.duration)));
  assert.equal(events[2].duration,second.duration);
  assert.equal(events[4].duration,0);
  const html = offlineFile({steps,html:''},'');
  assert.ok(html.includes(JSON.stringify(path)) && !html.includes(sample.notes));
});

test('local raster art fits the illustration slot in each orientation and remains editable', () => {
  const src = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M/wHwAF/gL+X2NDWQAAAABJRU5ErkJggg==';
  const inputs = ['hero','section','editorial','closing'].map((layout,i) => ({...sample,layout,animation:'rise',
    image:{src,w:i%2 ? 300 : 600,h:i%2 ? 600 : 300,text:'Basil in a pot',id:'remote',href:'https://example.test/'}}));
  const rows = designSlides(inputs);
  roundTrip(rows);
  rows.forEach(({frame,stop},i) => {
    const pictures = frame.items.filter(item => item.type === 'image');
    assert.equal(pictures.length,1);
    const [photo] = pictures;
    assert.equal(photo.text,inputs[i].image.text);
    assert.equal(photo.src,src);
    assert.equal(photo.w/photo.h,inputs[i].image.w/inputs[i].image.h);
    assert.ok(photo.id !== 'remote' && !photo.locked && !photo.href);
    assert.equal(photo.x + photo.w/2,[922.5,277.5,922.5,600][i]);
    assert.ok(!frame.items.some(item => item.groupId));
    assert.ok(stop.effects.some(e => e.itemId === photo.id));
  });
  for (const bad of [{src:'https://example.test/image.png'}, {src:'data:image/svg+xml;base64,QQ=='},
    {src:'data:image/png;base64,invalid/' + '!'}, {h:0}, {w:Infinity}]) {
    const [{frame}] = designSlides([{...sample,image:{...inputs[0].image,...bad}}]);
    assert.ok(frame.items.some(i => i.groupId && i.type === 'drawing'));
    assert.ok(!frame.items.some(i => i.src));
  }
});
