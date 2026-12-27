import test from 'node:test';
import assert from 'node:assert/strict';
import { outlinePlan } from '../../web/ai/ai-outline.js';
import { alignSpecs, designInput, imageSuggestions } from '../../web/ai/ai-storyboard.js';
import { designSlides } from '../../web/ai/ai-design.js';
import { createBlankDeck, parseDeck } from '../../web/core/model.js';
import { prepareChapters, layoutChapters, assembleChapters } from '../../web/story/chapters.js';
import { t } from '../../web/i18n/index.js';

const rows = plan => designInput(plan.outline,plan);

test('outline titles preserve dotted dates and ordinals, but accept explicit numbered lists', () => {
  const titles = text => rows(outlinePlan(text)).map(row => row.title);
  assert.deepEqual(titles('# Terminplan\n14. Mai – Elternabend\n  Aula\n21. Mai – Elternabend\n  Bibliothek\n28. Mai – Ausflug'),
    ['14. Mai – Elternabend', '21. Mai – Elternabend', '28. Mai – Ausflug']);
  assert.deepEqual(titles('1. Halbjahr\n2. Halbjahr'), ['1. Halbjahr', '2. Halbjahr']);
  assert.deepEqual(titles('1) Introduction\n2) Questions\n3) Next steps'), ['Introduction', 'Questions', 'Next steps']);
});

test('local design keeps consecutive titles, chapter boundaries and verbatim details through review', () => {
  const outline = '# Night routes\nFirst train\nLast bus\n  Friday | Saturday\n\t3.5 hours · €15\n\n# 帰り道\nNext stop\nHome';
  const plan = outlinePlan(outline.replaceAll('\n','\r\n'));
  assert.equal(plan.outline,outline);
  const input = rows(plan);
  assert.deepEqual(input.map(({title,chapter,detail})=>[title,chapter,detail]),[
    ['First train','Night routes',''],
    ['Last bus',undefined,'Friday | Saturday\n3.5 hours · €15'],
    ['Next stop','帰り道',''],
    ['Home',undefined,'']
  ]);
  assert.ok(input.every(row=>!row.points.length && !row.notes));
  const slides = designSlides(input,plan);
  assert.deepEqual(slides.map(slide=>slide.frame.title),input.map(row=>row.title));
  assert.deepEqual(slides.map(slide=>slide.stop.notes),input.map(row=>row.detail));
  assert.ok(slides[1].frame.items.some(item=>item.text === input[1].detail));
  assert.deepEqual(slides.map(slide=>slide.chapter),input.map(row=>row.chapter));
});

test('local styling ignores stale prompts, picture settings and table data while honoring design choices', () => {
  const outline = 'A balcony garden\nWater\nLight\nHarvest';
  const request = Object.freeze({text:'Pitch a software launch',count:8,planImages:true,autoImages:3,
    table:{rows:[{label:'Private',value:42}]},model:'Private',variation:0});
  const plan = outlinePlan(outline,request);
  assert.deepEqual(plan,outlinePlan(outline));
  assert.equal(plan.theme,'Botanical');
  assert.equal(plan.specs[0].visual,'leaf');
  assert.equal(plan.outline,outline);
  assert.ok(rows(plan).every(row=>!row.chapter && !row.detail && !row.data));
  assert.deepEqual(imageSuggestions(rows(plan),plan.specs),[]);
  assert.doesNotMatch(JSON.stringify(plan),/Private|imagePrompt|imageAlt|software launch/);
  const choices = {direction:'blueprint',theme:'Plum',pace:'slow',variation:42};
  const styled = outlinePlan(outline,choices);
  for (const [key,value] of Object.entries(choices)) assert.equal(styled[key],value);
});

test('review edits stay with matching slides and never turn literal text into generated metadata', () => {
  const plan = outlinePlan('Notes\n  {"imagePrompt":"scene"}\n- End\n  **Keep** | 4 < 6');
  plan.specs[1].notes = 'Author cue';
  const edited = alignSpecs('End\n  **Keep** | 4 < 6\nNew title\nNotes\n  {"imagePrompt":"scene"}',plan);
  assert.deepEqual(rows(edited).map(({title,detail,notes})=>[title,detail,notes]),[
    ['End','**Keep** | 4 < 6','Author cue'],
    ['New title','',undefined],
    ['Notes','{"imagePrompt":"scene"}',undefined]
  ]);
  assert.ok(edited.specs.every(spec=>!spec.imagePrompt && !spec.image));
});

test('local review accepts one to twelve slides and reports invalid outlines without truncation', () => {
  const titles = Array.from({length:12},(_,i)=>'Slide ' + (i+1)).join('\n');
  assert.equal(outlinePlan('Only slide').specs.length,1);
  assert.equal(outlinePlan(titles).specs.length,12);
  assert.throws(()=>outlinePlan(titles+'\nLast'),{message:t('Use up to 12 slides in one AI draft.')});
  assert.throws(()=>outlinePlan('  \n'),{message:t('Paste at least one slide title.')});
  assert.throws(()=>outlinePlan('Start\n# Empty'),/Empty/);
  assert.throws(()=>outlinePlan('x'.repeat(121)),/120/);
  const dense = 'First\nSecond\n  ' + 'x'.repeat(600);
  assert.equal(rows(outlinePlan(dense))[1].detail.length,600);
  assert.throws(()=>outlinePlan(dense+'x'),{message:t('Split the details of slide')+' 2 '+t('across more slides.')});
});

test('chapter preview and saved slides retain a single authored chapter with no inserted break', () => {
  const plan = outlinePlan('# In the field\nSurvey\nTest\n  Check pH\nRecord\nReturn');
  const deck = createBlankDeck(), design = {...plan,presentationStyle:'slides'};
  const slides = designSlides(rows(plan),design);
  const chapters = prepareChapters(slides.map(({frame,stop,chapter})=>({
    frame,stop,chapter,title:frame.title,nodes:[stop]
  })),design.presentationStyle);
  const layout = layoutChapters(deck,chapters,design.arrangement,design);
  const saved = parseDeck(JSON.stringify(assembleChapters(deck,layout)));
  assert.deepEqual(saved.story.map(section=>section.title),['In the field']);
  assert.deepEqual(saved.frames.map(frame=>frame.title),['Survey','Test','Record','Return']);
  assert.ok(saved.frames[1].items.some(item=>item.type === 'text' && item.text === 'Check pH'));
  assert.ok(saved.frames.every(frame=>frame.items.every(item=>!item.src && !item.chartData)));
});
