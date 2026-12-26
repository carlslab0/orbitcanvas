import test from 'node:test';
import assert from 'node:assert/strict';
import { designSlides } from '../../web/ai/ai-design.js';
import { draftMotion } from '../../web/ai/ai-animation.js';
import { playBuilds } from '../../web/ai/ai-animate.js';
import { createBlankDeck, parseDeck } from '../../web/core/model.js';
import { timelineForStop } from '../../web/core/animation.js';
import { cameraFlight, storySteps, viewForStop, visualBox } from '../../web/core/story.js';
import { prepareChapters, layoutChapters, assembleChapters } from '../../web/story/chapters.js';
import { stageCamera } from '../../web/present/playback.js';

const sample = {title:'Balcony garden',detail:'Keep herbs close to the kitchen.'};
const process = {...sample,layout:'process',points:['Fill','Sow','Water']};
const data = ['April','May','June'].map((label,i)=>({label,value:i+3}));
const photo = {src:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M/wHwAF/gL+X2NDWQAAAABJRU5ErkJggg==',
  w:500,h:300,text:'Pots of herbs'};

function create(source,options={}) {
  const before = structuredClone(source);
  const slides = designSlides(source,{presentationStyle:'auto',...options});
  assert.deepEqual(source,before);
  const deck = {...createBlankDeck(),frames:slides.map(s=>s.frame),story:slides.map(s=>s.stop)};
  const saved = parseDeck(JSON.stringify(deck));
  assert.deepEqual(saved,deck);
  return saved.story.map((stop,i)=>{
    const frame = saved.frames[i], timeline = timelineForStop(saved,stop);
    const items = new Map(frame.items.map(item=>[item.id,item]));
    assert.deepEqual(timeline.effects,stop.effects);
    assert.ok(frame.items.slice(-4).every(item=>!timeline.initial.has(item.id)));
    return {frame,stop,...timeline,part:e=>items.get(e.itemId)};
  });
}

test('Create plans entrances by layout and camera travel by chapter even without model metadata',()=>{
  const [hero,compare,stage,diagram,metric,quote,long,closing] = create([
    {...sample,layout:'hero',image:photo},
    {...sample,layout:'comparison',points:['Mint','Basil']},
    process,{...process,layout:'diagram',chapter:'Harvest'},
    {...sample,layout:'metric',data:data.slice(0,1)},
    {...sample,layout:'quote'},{...sample,layout:'editorial',detail:'Read the detailed instructions. '.repeat(10)},
    {...sample,layout:'closing'}
  ]);
  assert.ok(hero.effects.some(e=>hero.part(e).type==='image' && e.motion==='path'));
  assert.ok(compare.cues[0].length===4 && compare.cues[0].every(e=>e.wait===0));
  assert.equal(stage.cues.length,1);
  const arrows = stage.cues[0].filter(e=>stage.part(e).type==='arrow');
  assert.ok(arrows.length===2 && arrows.every(e=>e.motion==='wipe'));
  assert.ok(arrows[1].wait > arrows[0].wait && arrows[0].wait > 0);
  assert.equal(diagram.stop.transition.travel,'wide');
  assert.ok(diagram.stop.transition.duration > stage.stop.transition.duration);
  assert.ok(hero.stop.transition.pullback > metric.stop.transition.pullback);
  assert.ok(Math.abs(hero.stop.transition.bend) > Math.abs(metric.stop.transition.bend));
  assert.deepEqual(metric.effects.filter(e=>e.motion==='pop').map(e=>metric.part(e).text),['3','April']);
  assert.equal(quote.effects.length+long.effects.length,0);
  assert.ok(closing.cues[0].every(e=>e.motion==='fade'));
});

test('review reports effective layout timing and group counts without saving private planner fields',()=>{
  const rows = designSlides([
    {...sample,layout:'comparison',points:['one']},
    {...sample,layout:'line',data:data.slice(0,1)},
    {...sample,layout:'quote',animation:'rise'},
    {...sample,layout:'quote'}
  ],{presentationStyle:'auto'});
  const [text,metric,quote,still] = rows.map(row=>row.motionSettings);
  assert.equal(text.sequence,'stagger'); // An incomplete comparison became editorial.
  assert.equal(metric.animation,'focus'); // A single value became a metric.
  assert.equal(metric.groupCount,2);
  assert.equal(quote.groupCount,1);
  assert.equal(still.animation,'none');
  for (const {motionSettings,stop,frame} of rows) {
    assert.equal(stop.transition.duration,motionSettings.duration);
    assert.equal(stop.transition.bend,motionSettings.bend);
    assert.ok(stop.effects.every(e=>e.duration===motionSettings.revealMs));
    assert.doesNotMatch(JSON.stringify({frame,stop}),/motionSettings|motionPlan|groupCount/);
  }
});

test('generated pictures get the requested entrance on every artwork layout and crop',()=>{
  for (const layout of ['hero','section','editorial','closing']) {
    for (const h of [90,1200]) {
      const row = {...sample,layout,image:{...photo,h},motionPlan:{sequence:'click',direction:'left',distance:35}};
      const [focus,trace,none] = create(['focus','trace','none'].map(animation=>({...row,animation})));
      const image = focus.cues[0][0];
      assert.equal(focus.part(image).type,'image');
      assert.equal(image.motion,'pop');
      const move = trace.cues[0][0], picture = trace.part(move);
      assert.equal(picture.type,'image');
      assert.equal(move.motion,'path');
      assert.deepEqual(move.path.at(-1),[-Math.floor(picture.x*.35),0]);
      assert.equal(trace.part(trace.cues[1][0]).text,row.detail);
      assert.equal(none.effects.length,0);
    }
  }
});

test('click, after and stagger use native group boundaries, ordered paths and precise camera settings',()=>{
  const motionPlan = {duration:1055,bend:-125,pullback:14,easing:'linear',sequence:'click',
    order:'reverse',direction:'left',distance:35,revealMs:580,staggerMs:135};
  const slides = ['click','after','stagger','together'].map(sequence=>({
    ...process,animation:'trace',transition:'smooth',motionPlan:{...motionPlan,sequence}
  }));
  const [click,after,stagger,together] = create(slides);
  assert.deepEqual(click.stop.transition,{travel:'custom',duration:1055,bend:-125,pullback:14,easing:'linear'});
  assert.deepEqual(click.cues.map(cue=>click.part(cue.at(-1)).text),['Water','Sow','Fill']);
  assert.deepEqual(click.cues.map(cue=>cue.length),[4,4,3]);
  for (const cue of click.cues) {
    const path = cue[0].path;
    assert.ok(path.at(-1)[0] < 0 && path.at(-1)[1] === 0);
    for (const effect of cue) {
      assert.deepEqual(effect.path,path);
      assert.equal(effect.wait,0);
      assert.equal(effect.duration,580);
      const {x,y,w,h} = visualBox(click.part(effect));
      for (const [dx,dy] of path) {
        assert.ok(x+dx>=0 && x+w+dx<=click.frame.w && y+dy>=0 && y+h+dy<=click.frame.h);
      }
    }
  }
  const waits = row=>[...new Set(row.cues[0].map(e=>e.wait))];
  assert.deepEqual(waits(after),[0,580,1160]);
  assert.deepEqual(waits(stagger),[0,135,270]);
  assert.deepEqual(waits(together),[0]);
});

test('each chart click reveals precisely one source row while axes, context and titles stay visible',()=>{
  const slides = ['bar','line','donut','table'].map(layout=>({...sample,layout,data,motionPlan:{sequence:'click'}}));
  for (const {cues,part} of create(slides)) {
    assert.equal(cues.length,data.length);
    cues.forEach((cue,i)=>{
      const items = cue.map(part);
      assert.ok(items.some(item=>item.text===data[i].label));
      assert.ok(items.some(item=>item.text===String(data[i].value)));
      assert.ok(items.every(item=>new RegExp('^plot-(mark|value|segment|label)'+i+'-').test(item.id)));
    });
  }
  const many = Array.from({length:10},(_,i)=>({label:'Month '+(i+1),value:i}));
  const [dense] = create([{...sample,layout:'bar',data:many}]);
  assert.ok(dense.effects.at(-1).delay<=850);
});

test('Classic cuts, Zoom chapters, explicit overrides and reduced motion take precedence over suggestions',t=>{
  const row = {...process,animation:'trace',transition:'wide',
    motionPlan:{animation:'none',camera:'keep',itemId:'injected',path:[[123,123]],duration:900,bend:0,easing:'classic'}};
  const [classic,override] = create([row,{...row,animation:'none',cameraOverride:'smooth'}],
    {presentationStyle:'slides'});
  assert.equal(classic.stop.transition.travel,'cut');
  assert.ok(classic.effects.length && classic.effects.every(e=>e.motion==='path'));
  assert.equal(override.effects.length,0);
  assert.equal(override.stop.transition.travel,'custom');
  assert.equal(override.stop.transition.duration,900);
  assert.equal(override.stop.transition.bend,0);
  assert.ok(!Object.hasOwn(override.stop.transition,'easing'));
  assert.doesNotMatch(JSON.stringify(classic.stop),/injected/);
  const zoom = create([row,{...row,transition:'cut',chapter:'Harvest'}],{presentationStyle:'zoom'});
  assert.deepEqual(zoom.map(r=>r.stop.transition.travel),['custom','wide']);
  assert.ok(draftMotion(process,0,'Cinematic').revealMs > draftMotion(process,0,'Subtle').revealMs);
  const original = globalThis.matchMedia;
  t.after(()=>{ if (original) globalThis.matchMedia = original; else delete globalThis.matchMedia; });
  globalThis.matchMedia = ()=>({matches:true});
  for (const opts of [{},{motion:'None'},{motion:false},{motion:'Cinematic',reducedMotion:true}]) {
    const [still] = create([row],opts);
    assert.equal(still.stop.transition.travel,'cut');
    assert.equal(still.effects.length,0);
  }
});

test('preview reveals only the requested click, replays cleanly and honors reduced motion',()=>{
  const [{frame,stop,cues}] = create([{...process,motionPlan:{sequence:'click'}}]);
  const hidden = new Set();
  const nodes = frame.items.map(({id})=>({
    dataset:{itemId:id},classList:{contains:()=>hidden.has(id),toggle:(_,hide)=>hide ? hidden.add(id) : hidden.delete(id)},
    setAttribute(){},removeAttribute(){},querySelectorAll:()=>[],closest:()=>true,
    animate(){ throw Error('Preview should honor reduced motion'); }
  }));
  const panel = {orbitReduced:true,querySelectorAll:()=>nodes};
  let state = {cursor:0};
  for (const cursor of [1,2,3,1]) {
    state = playBuilds(panel,frame,stop,state.cursor);
    assert.deepEqual(state,{cursor,total:3});
    assert.deepEqual(hidden,new Set(cues.slice(cursor).flat().map(e=>e.itemId)));
  }
  assert.deepEqual(playBuilds(panel,frame,{...stop,effects:[]}),{cursor:0,total:0});
});

test('Auto directs artwork and captions independently without inventing extra clicks or changing timing edits',()=>{
  const cover = {...sample,layout:'hero',visual:'globe'};
  for (const direction of ['kinetic','blueprint']) {
    const options = {direction,variation:0,presentationStyle:'zoom'};
    const [{frame,stop,motionSettings}] = designSlides([cover],options);
    const deck = {...createBlankDeck(),frames:[frame],story:[stop]};
    const {initial,cues} = timelineForStop(deck,stop);
    const artwork = frame.items.filter(item=>item.groupId?.startsWith('art-'));
    assert.equal(cues.length,1);
    assert.equal(motionSettings.groupCount,2);
    const layers = cues[0].filter(effect=>artwork.some(item=>item.id===effect.itemId));
    assert.equal(layers.length,artwork.length);
    assert.ok(layers.length>1 && layers[0].wait===0 && layers.at(-1).wait>0);
    assert.ok(layers.every(effect=>effect.wait+effect.duration===motionSettings.revealMs));
    assert.equal(cues[0].at(-1).motion,'fade');
    assert.ok(frame.items.slice(-4).every(item=>!initial.has(item.id)));
    assert.deepEqual(parseDeck(JSON.stringify(deck)),deck);
    const motionPlan = {revealMs:491,sequence:'click'};
    const [{stop:edited}] = designSlides([{...cover,motionPlan}],options);
    assert.ok(edited.effects.every(effect=>effect.duration===491 && effect.delay===0));
  }
  for (const h of [88,1150]) {
    const input = {...cover,image:{...photo,h}};
    const options = {direction:'gallery',variation:0,presentationStyle:'zoom',pace:'slow'};
    const [{stop,frame},{stop:manual}] = designSlides([input,{...input,animation:'glide'}],options);
    const [picture,caption] = stop.effects;
    assert.equal(frame.items.find(i=>i.id===picture.itemId).type,'image');
    assert.equal(picture.motion,'path');
    assert.equal(caption.motion,undefined);
    assert.ok(caption.duration < picture.duration);
    assert.ok(manual.effects.every(e=>e.motion==='path' && e.duration===manual.effects[0].duration));
  }
});

test('directed slides retain native cues through chapter assembly and real zoom flights',()=>{
  const source = [{...sample,layout:'hero',chapter:'Prepare'},process,
    {...sample,layout:'line',data,chapter:'Observe',motionPlan:{sequence:'click'}},
    {...sample,layout:'comparison',points:['A','B']},{...sample,layout:'closing'}];
  for (const direction of ['editorial','gallery','kinetic','blueprint']) {
    const options = {direction,variation:23,presentationStyle:'zoom',motion:'Cinematic'};
    const rows = designSlides(source,options).map(({frame,stop,chapter})=>({frame,stop,chapter,title:frame.title,nodes:[stop]}));
    const deck = createBlankDeck();
    prepareChapters(rows,options.presentationStyle);
    Object.assign(deck,assembleChapters(deck,layoutChapters(deck,rows,'map',options)));
    const saved = parseDeck(JSON.stringify(deck));
    const steps = storySteps(saved);
    assert.equal(steps.length,source.length+1);
    assert.equal(steps[3].transition.travel,'wide');
    let previous = viewForStop(saved,steps[0]);
    for (const [i,stop] of steps.slice(1).entries()) {
      const current = viewForStop(saved,stop);
      const {effects,cues} = timelineForStop(saved,stop);
      assert.deepEqual(effects,rows[i].stop.effects);
      assert.equal(cues.length,i===2 ? data.length : 1);
      const a = stageCamera(previous,1280,720), b = stageCamera(current,1280,720);
      const [keys,flight] = cameraFlight(previous.rect,current.rect,{a:a.scale,e:a.x,f:a.y},b.scale,1280,720,stop.transition,false);
      assert.equal(flight.duration,rows[i].stop.transition.duration);
      assert.ok(keys.every(key=>!/NaN|Infinity/.test(key.transform)));
      previous = current;
    }
  }
});
