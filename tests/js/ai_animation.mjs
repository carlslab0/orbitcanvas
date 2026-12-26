import assert from 'node:assert/strict';
import test from 'node:test';
import { animations, animateStop, animateVisit, visitBuilds, visitSettings } from '../../web/ai/ai-animation.js';
import { animationStops, motionPlan } from '../../web/ai/ai-animate.js';
import { visualArtwork } from '../../web/ai/ai-visual.js';
import { designSlides } from '../../web/ai/ai-design.js';
import { timelineForStop, visibilityAt } from '../../web/core/animation.js';
import { createBlankDeck, headingId, newEffect, newFrame, newItem, newStop, parseDeck } from '../../web/core/model.js';
import { cameraFlight, viewForStop, visualBox } from '../../web/core/story.js';
import { offlineFile, stageCamera, trailKeyframes } from '../../web/present/playback.js';
import { planRoute } from '../../web/story/routes.js';
import { filmTimeline } from '../../web/export/film.js';
import { printPlan } from '../../web/export/publish.js';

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

function mixedPath() {
  const page = newFrame({x:200,y:40,w:800,h:500,title:'First idea'});
  const one = newItem('text',{x:85,y:110,w:150,h:60,text:'Confidential text'});
  const two = newItem('shape',{x:310,y:220,w:72,h:68,rotation:30});
  const label = newItem('text',{x:410,y:220,w:160,h:66,text:'Sensitive label'});
  two.groupId = label.groupId = 'team';
  page.items.push(one,two,label,newItem('text',{locked:true,text:'Protected'}));
  const other = newFrame({x:1300,y:20,title:'Second idea'});
  const layer = newFrame({free:true});
  layer.items.push(newItem('shape',{x:155,y:120,w:35,h:35}));
  const single = frame=>newStop({type:'frame',frameId:frame.id});
  const close = newStop({type:'object',frameId:page.id,itemId:one.id},{title:'Private visit',notes:'Not shared'});
  const wide = newStop({type:'wide',frameIds:[page.id,other.id]});
  const region = newStop({type:'region',rect:{x:140,y:90,w:380,h:140}});
  const stop = single(page);
  stop.poses = [{itemId:one.id,dx:14,dy:8,scale:95}];
  const story = [stop, {type:'section',id:'chapter',title:'Private section',children:[
    close,single(other),wide,region,newStop({type:'canvas'}),single(page)]}];
  const deck = {...createBlankDeck(),frames:[page,other,layer],story};
  Object.assign(deck,planRoute(deck,'copy','Active route'));
  return parseDeck(JSON.stringify(deck));
}

test('motion plans follow active route positions, exclude nearby titles and never expose object, route or visit data',()=>{
  const deck = mixedPath();
  const items = animationStops(deck);
  assert.deepEqual(items.map(row=>row.stop.target.type),['frame','object','frame','wide','region','canvas','frame']);
  assert.deepEqual(items.map(row=>row.position),[1,2,3,4,5,6,7]);
  const chosen = [items[0],items[1],items[3],items[4],items[5]];
  const {prompt} = motionPlan(chosen,'Enter from left',false);
  assert.match(prompt,/First idea/);
  assert.match(prompt,/Enter from left/);
  assert.doesNotMatch(prompt,/Second idea|Confidential|Sensitive|Active route|Private|Protected|Not shared|frame-|item-|stop-/);
  const fields = prompt.split('\n').filter(line=>line.startsWith('stop')).map(line=>JSON.parse(line.slice(line.indexOf(':')+1)));
  assert.deepEqual(fields.map(row=>row.position),[1,2,4,5,6]);
  assert.match(fields[1].incoming,/zoom in/);
  assert.match(fields[2].incoming,/zoom out/);
  assert.equal(items[3].from.stop,items[2].stop);
  assert.equal(items[1].objects,1);
  assert.equal(items[4].objects,3); // Includes a protected object that will not animate.
  assert.equal(motionPlan(chosen,'',true).schema.properties.stop1.additionalProperties,false);
  deck.frames[1].locked = true;
  const locked = animationStops(deck);
  assert.deepEqual(locked.map(row=>row.position),[1,2,4,5,6,7]);
  assert.equal(locked[2].from.stop,items[2].stop);
});

test('motion decoder keeps legacy answers and bounds every optional parameter, never trusting model IDs or paths',()=>{
  const rows = animationStops(mixedPath());
  const {decode} = motionPlan(rows.slice(0,2),'',false);
  const basic = {animation:'cascade',camera:'wide'};
  const custom = {animation:'trace',direction:'left',distance:100,order:'across',sequence:'after',
    camera:'smooth',duration:1300,bend:-140,pullback:28,easing:'linear',revealMs:680,staggerMs:90};
  assert.deepEqual(decode(JSON.stringify({stop2:basic,stop1:custom})),[custom,basic]);
  for (const bad of [{camera:'eval'},{animation:'invalid'},{itemId:'user-target'},{path:[[1,2]]},
    {duration:4001},{duration:99},{duration:10.1},{duration:'600'},{bend:2001},{pullback:-1},
    {revealMs:5001},{staggerMs:5001},{direction:'up'},{sequence:'after()'},{order:null},
    {distance:0},{easing:'constructor'},{constructor:'invalid'}]) {
    assert.throws(()=>decode(JSON.stringify({stop1:{...custom,...bad},stop2:basic})),/animation plan/);
  }
  assert.throws(()=>decode(JSON.stringify({stop1:basic})),/animation plan/);
  assert.throws(()=>decode('{"stop1":{"animation":"rise","camera":"cut","__proto__":{}},"stop2":{}}'),/animation plan/);
  assert.throws(()=>motionPlan([...rows,...rows],'',false),/1–12/);
});

test('custom camera and local paths round-trip on frame, object, region, wide and canvas stops with real playback timing',()=>{
  const deck = mixedPath(), original = structuredClone(deck), rows = animationStops(deck);
  const settings = visitSettings({animation:'trace',camera:'smooth',direction:'left',distance:55,
    duration:1250,easing:'linear',pullback:38,bend:-200,revealMs:760,staggerMs:150},0);
  const results = rows.map(({stop,view})=>animateVisit(stop,view,visitBuilds(deck,stop),settings));
  assert.deepEqual(deck,original);
  for (const [i,row] of rows.entries()) {
    const next = results[i], {stop,from,view} = row;
    assert.equal(next.id,stop.id);
    assert.deepEqual(next.target,stop.target);
    assert.deepEqual(next.poses,stop.poses);
    assert.deepEqual(next.transition,{travel:'custom',duration:1250,easing:'linear',pullback:38,bend:-200});
    const timeline = timelineForStop(deck,next);
    assert.equal(timeline.cues.length,1);
    assert.ok(timeline.cues[0].length);
    assert.deepEqual(timeline.effects,next.effects);
    assert.ok(timeline.effects.every(e=>e.duration===760 && ['path','wipe'].includes(e.motion)));
    if (from) {
      const start = stageCamera(from.view,1280,720), end = stageCamera(view,1280,720);
      const [keys,options] = cameraFlight(from.view.rect,view.rect,
        {a:start.scale,e:start.x,f:start.y},end.scale,1280,720,next.transition,false);
      assert.equal(options.duration,1250);
      assert.equal(options.easing,'linear');
      assert.equal(keys.length,49);
      assert.ok(keys.every(k=>!k.transform.includes('NaN')));
    }
    Object.assign(stop,next);
  }
  const [one,two,three] = results[0].effects;
  assert.equal(one.delay,0);
  assert.equal(two.delay,150);
  assert.deepEqual(two.path,three.path);
  assert.ok(two.path.at(-1)[0] < -100);
  assert.equal(two.path.at(-1)[1],0);
  for (const item of deck.frames[0].items.slice(1,3)) {
    const box = visualBox(item);
    for (const [dx,dy] of two.path) {
      assert.ok(box.x+dx>=0 && box.x+box.w+dx<=800);
      assert.ok(box.y+dy>=0 && box.y+box.h+dy<=500);
    }
  }
  assert.deepEqual(results[1].effects.map(e=>e.itemId),[one.itemId]);
  assert.equal(results[4].effects.length,2);
  assert.ok(results[5].effects.some(e=>e.itemId===deck.frames[2].items[0].id));
  assert.deepEqual(deck.routes,original.routes);
  assert.deepEqual(deck.frames,original.frames);
  assert.deepEqual(parseDeck(JSON.stringify(deck)),deck);
});

test('each group can build together, after, on separate clicks or in reverse, while protected effects and Keep survive',()=>{
  const deck = mixedPath();
  const [{stop,view}] = animationStops(deck);
  const groups = visitBuilds(deck,stop);
  const make = options=>animateVisit(stop,view,groups,visitSettings({animation:'wipe',camera:'direct',...options},0));
  const clicks = timelineForStop(deck,make({sequence:'click',order:'reverse'})).cues;
  assert.deepEqual(clicks.map(c=>c.length),[2,1]);
  assert.ok(clicks.flat().every(e=>e.wait===0 && e.motion==='wipe'));
  const [serial] = timelineForStop(deck,make({sequence:'after',revealMs:470})).cues;
  assert.deepEqual(serial.map(e=>e.wait),[0,470,470]);
  assert.ok(make({sequence:'together'}).effects.every(e=>e.delay===0));
  assert.equal(make({}).transition.travel,undefined);
  const one = deck.frames[0].items[0], locked = deck.frames[0].items.at(-1);
  stop.effects = [newEffect(one.id,'fade-out'),newEffect(locked.id,'appear')];
  stop.visibility = stop.effects.map(({itemId})=>({itemId,visible:true}));
  assert.deepEqual(make({animation:'keep',camera:'keep'}),stop);
  assert.deepEqual(make({camera:'keep'}).transition,stop.transition);
  const none = make({animation:'none',camera:'cut'});
  assert.equal(none.transition.travel,'cut');
  assert.deepEqual(none.effects,[stop.effects[1]]);
  assert.deepEqual(none.visibility,[stop.visibility[1]]);
  const skipFirst = animateVisit(stop,view,groups.slice(1),visitSettings({animation:'pop',camera:'wide'},0));
  assert.deepEqual(skipFirst.effects.slice(0,2),stop.effects);
  assert.deepEqual(skipFirst.visibility,stop.visibility);
  assert.equal(skipFirst.effects.at(-1).motion,'pop');
});

test('Visual flowcharts and maps retain a stable title and build each incoming connector with its step',()=>{
  const labels = ['Plan','Gather','Plant','Water','Harvest'];
  for (const type of ['process','diagram']) {
    const art = visualArtwork({type,title:'Garden',labels});
    const frame = {...newFrame({title:'',w:art.w,h:art.h}),items:art.items};
    const stop = newStop({type:'frame',frameId:frame.id},{title:'Private visual title'});
    const deck = {...createBlankDeck(),frames:[frame],story:[stop]};
    const [row] = animationStops(deck);
    assert.match(row.title,/Private visual title/);
    assert.doesNotMatch(motionPlan([row],'Move',false).prompt,/Private visual title|Garden|Harvest/);
    const builds = visitBuilds(deck,stop);
    assert.equal(builds.length,labels.length);
    const settings = visitSettings({animation:'cascade',camera:'wide',sequence:'click'},0);
    const next = animateVisit(stop,row.view,builds,settings);
    const {initial,cues} = timelineForStop(deck,next);
    assert.equal(cues.length,labels.length);
    assert.ok(!initial.has(frame.items[0].id));
    assert.ok(!initial.has(frame.items.find(i=>i.text==='Garden').id));
    for (const [i,cue] of cues.entries()) {
      const members = cue.map(e=>frame.items.find(item=>item.id===e.itemId));
      assert.ok(members.some(m=>m.text===labels[i]));
      assert.equal(cue.filter(e=>e.motion==='wipe').length,type==='diagram' || i>0 ? 1 : 0);
      assert.ok(cue.every(e=>e.wait===0));
    }
    deck.story[0] = next;
    assert.deepEqual(parseDeck(JSON.stringify(deck)),deck);
  }
});

test('replacing a cue leader never merges protected or unchecked effects into an earlier click',()=>{
  const frame = newFrame({title:''});
  const first = newItem('text',{locked:true}), edit = newItem('shape');
  const protectedItem = newItem('text',{locked:true}), unchecked = newItem('circle');
  frame.items.push(first,edit,protectedItem,unchecked);
  const stop = newStop({type:'frame',frameId:frame.id});
  const deck = {...createBlankDeck(),frames:[frame],story:[stop]};
  const view = viewForStop(deck,stop);
  const groups = visitBuilds(deck,stop).filter(group=>group.parts.includes(edit));
  assert.equal(groups.length,1);
  const clicks = timeline=>timeline.cues.map(cue=>cue.map(e=>e.itemId));
  for (const repeated of [false,true]) {
    for (const start of ['with','after']) {
      stop.effects = [newEffect(first.id,'fade-in')];
      // The second action on 'edit' creates an implicit new click.
      if (repeated) stop.effects.push(newEffect(edit.id,'fade-in',{start:'with'}));
      stop.effects.push(newEffect(edit.id,'fade-out',{start:repeated ? 'with' : undefined}),
        newEffect(protectedItem.id,'fade-in',{start,duration:450,delay:35,motion:'rise'}),
        newEffect(unchecked.id,'fade-in',{start:'after'}),
        newEffect(unchecked.id,'fade-out',{start:'with'}));
      stop.visibility = [{itemId:protectedItem.id,visible:false}];
      const before = structuredClone(stop);
      const old = timelineForStop(deck,stop);
      assert.equal(old.cues.length,3);
      for (const animation of ['none','pop']) {
        const settings = visitSettings({animation,camera:'keep'},0);
        const next = animateVisit(stop,view,groups,settings,old);
        const preserved = [[first.id],[protectedItem.id,unchecked.id],[unchecked.id]];
        if (animation === 'pop') preserved.push([edit.id]);
        assert.deepEqual(clicks(timelineForStop(deck,next)),preserved);
        assert.equal(next.effects[1].start,undefined);
        assert.deepEqual({...next.effects[1],start},stop.effects.at(-3));
        assert.deepEqual(next.effects.slice(2,4),stop.effects.slice(-2));
        assert.deepEqual(next.visibility,stop.visibility);
        assert.deepEqual(stop,before);
        assert.deepEqual(parseDeck(JSON.stringify({...deck,story:[next]})).story[0],next);
      }
    }
  }
});

test('unavailable effects are retained without taking the next playable object’s click',()=>{
  const frame = newFrame({title:''});
  const a = newItem('text',{locked:true}), b = newItem('shape'), c = newItem('shape',{locked:true});
  frame.items.push(a,b,c);
  const stop = newStop({type:'frame',frameId:frame.id});
  stop.effects = [newEffect(a.id,'appear'),newEffect(b.id,'appear'),
    newEffect('unavailable','appear',{start:'with'}),newEffect(c.id,'fade-in',{start:'with'})];
  const deck = {...createBlankDeck(),frames:[frame],story:[stop]};
  const next = animateVisit(stop,viewForStop(deck,stop),visitBuilds(deck,stop),
    visitSettings({animation:'none',camera:'keep'},0),timelineForStop(deck,stop));
  assert.deepEqual(next.effects[1],stop.effects[2]);
  assert.deepEqual(timelineForStop(deck,next).cues.map(cue=>cue.map(e=>e.itemId)),[[a.id],[c.id]]);
});
