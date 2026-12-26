import test from 'node:test';
import assert from 'node:assert/strict';
import { storyboard, sourceTable, designInput, imageSuggestions } from '../../web/ai/ai-storyboard.js';
import { designSlides } from '../../web/ai/ai-design.js';

const quarters = sourceTable('Quarter,Profit\nQ1,-4\nQ2,10\nQ3,8');
const parts = sourceTable('Region,Sales\nWest,20\nEast,5\nSouth,0');
const outline = 'Starting point | Look closely.\nResults | Inspect the differences.\nAction | Choose a focus.';
const rows = plan=>designInput(plan.outline,plan);
const draft = (text,table,reply=outline,options={})=>storyboard(reply,{text,table,variation:0,...options});

test('sparse drafts use requested charts first, then time labels or categorical bars', () => {
  for (const [text,table,layout] of [
    ['A line graph by region',parts,'line'],
    ['Use a table to show the trend',quarters,'table'],
    ['Show a bar chart over time',quarters,'bar'],
    ['Compare parts of a whole',parts,'donut'],
    ['Market share',parts,'donut'],
    ['A doughnut chart',parts,'donut'],
    ['Investigate the time series',parts,'line'],
    ['Show the trend in the supplied table',quarters,'line'],
    ['Report profit',quarters,'line'],
    ['Report profit',sourceTable('2024,-5\n2025,2'),'line'],
    ['Report profit',sourceTable('April,-5\nMay,2'),'line'],
    ['Report sales',parts,'bar']
  ]) {
    const slides = rows(draft(text,table));
    assert.deepEqual(slides.map(row=>row.layout),['hero',layout,'closing'],text);
    assert.deepEqual(slides[1].data,table.rows);
    const card = designSlides(slides)[1].frame.items.find(item=>item.chartData);
    assert.deepEqual(card.chartData.cells,table.rows.map(({label,value})=>[label,String(value)]));
    assert.deepEqual(card.chartData.head,[table.labelHeader,table.valueHeader]);
  }
});

test('invalid donuts never discard signs or invent a positive total', () => {
  for (const table of [quarters,sourceTable('West,0\nEast,0')]) {
    const plan = draft('Show a pie chart',table);
    assert.equal(plan.specs[1].layout,'bar');
    assert.deepEqual(rows(plan)[1].data,table.rows);
  }
  const reply = JSON.stringify([{layout:'donut',title:'Changes',detail:'See profit.',notes:'Discuss costs.'}]);
  const [slide] = rows(draft('Show a line graph',quarters,reply));
  assert.equal(slide.layout,'line');
  assert.equal(slide.notes,'Discuss costs.');
  assert.deepEqual(slide.data,quarters.rows);
});

test('a valid model chart stays in place and only the author can supply data', () => {
  for (const layout of ['line','bar','table','donut']) {
    const reply = JSON.stringify([{title:'Sales',detail:'Review results.',layout,data:[{label:'Fake',value:999}]},
      {title:'Action',detail:'Choose a focus.'}]);
    const slides = rows(draft('Show a time series',parts,reply));
    assert.deepEqual(slides.map(row=>row.layout),[layout,'closing']);
    assert.deepEqual(slides[0].data,parts.rows);
    const empty = draft('Show a line graph',null,reply);
    assert.ok(rows(empty).every(row=>!row.data));
    assert.doesNotMatch(JSON.stringify(empty),/Fake|999/);
  }
});

test('fallback preserves a verified quote, planned artwork and a single-value metric when space allows', () => {
  const reply = JSON.stringify([
    {title:'Approach',detail:'Review results.',layout:'hero'},
    {title:'Highlight',detail:'Look west.',layout:'metric'},
    {title:'A new store',detail:'Meet the staff.',layout:'editorial',imagePrompt:'People in a shop'},
    {title:'Voice',detail:'This is home.',layout:'quote'},
    {title:'Results',detail:'Inspect the differences.',notes:'Compare regions.'},
    {title:'Action',detail:'Make a plan.',layout:'closing'}
  ]);
  const plan = draft('Use a table. Quote “This is home.”',parts,reply,{planImages:true});
  const slides = rows(plan);
  assert.deepEqual(slides.map(row=>row.layout),['hero','metric','editorial','quote','table','closing']);
  assert.deepEqual(slides[1].data,parts.rows.slice(0,1));
  assert.deepEqual(imageSuggestions(slides,plan.specs),[2]);
  assert.equal(slides[4].notes,'Compare regions.');
  assert.equal(plan.specs[4].imagePrompt,undefined);
  assert.equal(plan.specs[4].imageAlt,undefined);
});

test('the legacy planner still supplies a bar in the middle without creative controls', () => {
  const plan = storyboard(outline,{text:'Show a line graph',table:quarters});
  assert.deepEqual(rows(plan).map(row=>row.layout),['hero','bar','closing']);
});

const mixed = [
  {layout:'hero',title:'Store visit',detail:'Meet the staff.',imagePrompt:'People in a shop'},
  {layout:'line',title:'Regional sales',detail:'Trace the pattern.'},
  {layout:'metric',title:'West',detail:'Look closely.'},
  {layout:'table',title:'All regions',detail:'Inspect the differences.'},
  {layout:'bar',title:'Next steps',detail:'Compare sales.',notes:'Discuss regions.',imagePrompt:'A second shop'},
  {layout:'closing',title:'Action',detail:'Choose a focus.'}
];
const mixedReply = JSON.stringify(mixed);

test('explicit single chart requests keep the matching view and a distinct metric', () => {
  for (const [text,index,layout] of [
    ['Show monthly sales with exactly one line chart. No bar charts or tables.',1,'line'],
    ['Use a single line graph.',1,'line'],
    ['Zeige genau ein Liniendiagramm.',1,'line'],
    ['Zeige genau 1 Liniendiagramm. Keine Balkendiagramme oder Tabellen.',1,'line'],
    ['Nur ein Säulendiagramm.',4,'bar'],
    ['Eine einzige Tabelle.',3,'table'],
    ['Include only one pie chart.',3,'donut'],
    ['Include one chart.',4,'bar'],
    ['Zeige ein einziges Diagramm.',4,'bar']
  ]) {
    const plan = draft(text,parts,mixedReply,{planImages:true});
    const slides = rows(plan);
    assert.deepEqual(slides.filter(s=>s.data && s.layout !== 'metric'),[slides[index]],text);
    assert.equal(slides[index].layout,layout,text);
    assert.deepEqual(slides[index].data,parts.rows);
    assert.deepEqual(slides[2].data,parts.rows.slice(0,1));
    assert.deepEqual(slides.map(s=>[s.title,s.detail,s.notes]),mixed.map(s=>[s.title,s.detail,s.notes]));
    assert.deepEqual(imageSuggestions(slides,plan.specs),[0]);
    assert.equal(plan.specs[4].imagePrompt,undefined);
  }
});

test('a metric comparing two regions cannot add a second chart to a single-chart brief', () => {
  const reply = JSON.stringify(mixed.map(s=>s.layout === 'metric' ? {...s,title:'West versus East'} : s));
  const slides = rows(draft('Show only one line chart.',parts,reply));
  assert.deepEqual(slides.filter(s=>s.data).map(s=>s.layout),['line']);
  assert.equal(slides[2].title,'West versus East');
});

test('numbers, incidental words and requests for multiple views preserve mixed charts', () => {
  for (const text of [
    'Show a line chart.', 'Review the Q1 chart for 2025.', 'Show one metric and a chart.',
    'On slide 1 chart sales for 2025.', 'Show one table of contents.', 'Use one chart per slide.',
    'Show one line chart and a table.', 'Zeige ein Liniendiagramm.', 'Nur ein Wert pro Diagramm.',
    'Zeige genau ein Liniendiagramm und eine Tabelle.'
  ]) {
    const slides = rows(draft(text,parts,mixedReply));
    assert.deepEqual(slides.map(s=>s.layout),mixed.map(s=>s.layout),text);
  }
});

test('a short draft can keep a planned scene in the middle without trusting raw image fields', () => {
  const reply = imagePrompt=>JSON.stringify([
    {title:'Plans',detail:'Consider sales.',layout:'hero'},
    {title:'Shop',detail:'Meet the staff.',imagePrompt,image:{src:'fake'}},
    {title:'Next steps',detail:'Make a plan.',layout:'closing'}
  ]);
  const plan = draft('Show a line graph',parts,reply('Workers in a shop'),{planImages:true});
  assert.deepEqual(rows(plan).map(row=>row.layout),['hero','editorial','line']);
  assert.deepEqual(imageSuggestions(rows(plan),plan.specs),[1]);
  const unsafe = draft('Show a line graph',parts,reply('https://invalid.test'),{planImages:true});
  assert.deepEqual(rows(unsafe).map(row=>row.layout),['hero','line','closing']);
  assert.deepEqual(imageSuggestions(rows(unsafe),unsafe.specs),[]);
  assert.doesNotMatch(JSON.stringify(unsafe),/fake|invalid.test/);
});
