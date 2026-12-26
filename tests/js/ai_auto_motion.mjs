import test from 'node:test';
import assert from 'node:assert/strict';
import { storyboard, designInput, alignSpecs } from '../../web/ai/ai-storyboard.js';
import { designSlides } from '../../web/ai/ai-design.js';

const brief = {text:'Compare two ways to grow herbs.',direction:'gallery',variation:0};
const slides = [
  {title:'Herbs at home',detail:'Choose a spot.',layout:'hero',notes:'Ask about sunlight.'},
  {title:'Two locations',detail:'Consider access.',layout:'comparison',points:['Window','Balcony'],transition:'wide'},
  {title:'Plant the seeds',detail:'Start with soil.',layout:'process',points:['Fill','Sow','Water']},
  {title:'Your garden',detail:'Check the light.',layout:'closing'}
];
const repeated = animation=>slides.map(slide=>({...slide,animation}));
const draft = (source,request=brief)=>storyboard(JSON.stringify({slides:source}),request);
const rows = plan=>designInput(plan.outline,plan);
const entrances = plan=>rows(plan).map(row=>row.animation);

test('a repeated generic entrance uses the same layout-aware direction as Auto',()=>{
  for (const animation of ['fade','rise']) {
    const plan = draft(repeated(animation));
    assert.deepEqual(plan,draft(repeated('auto')));
    const result = designSlides(rows(plan),{...brief,presentationStyle:'slides'});
    assert.deepEqual(result.map(s=>s.motionSettings.animation),['glide','split','cascade','rise']);
    assert.ok(result.every(s=>s.stop.transition.travel==='cut'));
    for (const options of [{motion:'None'},{reducedMotion:true}]) {
      const still = designSlides(rows(plan),{...brief,...options});
      assert.ok(still.every(s=>!s.stop.effects.length && s.stop.transition.travel==='cut'));
    }
  }
  const topic = {...brief,text:'The rise of urban gardening.'};
  assert.deepEqual(entrances(draft(repeated('fade').slice(0,3),topic)),['auto','auto','auto']);
});

test('requests for motion or a consistent treatment preserve the proposed entrances',()=>{
  for (const text of [
    'Fade in gently.', 'Use Rise throughout.', 'Use the same style for every slide.',
    'Alle Folien sanft überblenden.', 'Nur Einblendungen.', 'Bitte einheitlich gestalten.',
    'Usa fundidos suaves.', 'Mantén el mismo estilo.', 'Animaciones sutiles.',
    'Utilise un fondu.', 'Un style cohérent.', 'Un mouvement discret.',
    '全スライドをフェードイン。', 'アニメーションは控えめに。', 'スタイルを統一して。'
  ]) {
    const animation = text.includes('Rise') ? 'rise' : 'fade';
    assert.ok(entrances(draft(repeated(animation),{...brief,text})).every(a=>a===animation),text);
  }
});

test('keep specific, mixed, timed, short and undirected proposals intact',()=>{
  const timed = repeated('fade');
  timed[1].motionPlan = {sequence:'click',revealMs:620};
  assert.deepEqual(rows(draft(timed))[1].motionPlan,timed[1].motionPlan);
  for (const source of [timed,repeated('none'),repeated('trace'),repeated('fade').slice(0,2),
    [...repeated('fade').slice(0,3),{...slides[3],animation:'rise'}]]) {
    assert.deepEqual(entrances(draft(source)),source.map(s=>s.animation));
  }
  assert.ok(entrances(draft(repeated('fade'),{text:brief.text})).every(a=>a==='fade'));
});

test('manually choosing the same effect in review survives edits to the outline',()=>{
  const plan = draft(repeated('fade'));
  for (const spec of plan.specs) spec.animation = 'rise';
  const edited = alignSpecs(plan.outline.replace('Choose a spot.', 'Choose a sunny spot.'),plan);
  assert.ok(entrances(edited).every(a=>a==='rise'));
});
