import test from 'node:test';
import assert from 'node:assert/strict';
import { storyboard, sourceTable, designInput } from '../../web/ai/ai-storyboard.js';

const sales = sourceTable('Region,Sales\nWest,20.5\nEast,5\nSouth,0');
const repeated = ['bar','bar','bar'];
function draft(text, layouts=repeated, table=sales, options={}) {
  const slides = layouts.map((layout,i)=>({layout,title:'Topic '+i,detail:'Detail '+i,notes:'Cue '+i,
    data:[{label:'Invented',value:999}],imagePrompt:'A shop window',motionPlan:{revealMs:300+i}}));
  return storyboard(JSON.stringify({slides}),{text,table,variation:0,...options});
}
const rows = plan=>designInput(plan.outline,plan);
const layouts = plan=>rows(plan).map(row=>row.layout);

test('one requested chart replaces a uniform draft layout and keeps the supplied cells and cues',()=>{
  for (const [text,layout] of [
    ['Show sales as a line chart','line'],
    ['Keep every slide short. Include a line chart.','line'],
    ['Zeige den Verlauf als Linie.','line'],
    ['Zeige die Daten aus der Tabelle als Liniendiagramm.','line'],
    ['Show the figures in a table.','table'],
    ['Bitte die Zahlen tabellarisch zeigen.','table'],
    ['Verwende eine Tabelle.','table'],
    ['Use a doughnut chart.','donut'],
    ['Show sales as a donut.','donut'],
    ['Zeige die Anteile im Ringdiagramm.','donut'],
    ['Verwende ein Kreisdiagramm.','donut']
  ]) {
    const plan = draft(text,repeated,sales,{planImages:true});
    const slides = rows(plan);
    assert.deepEqual(layouts(plan),['hero',layout,'closing'],text);
    assert.deepEqual(slides.map(row=>row.data),[undefined,sales.rows,undefined]);
    assert.deepEqual(slides.map(row=>row.notes),['Cue 0','Cue 1','Cue 2']);
    assert.deepEqual(slides.map(row=>row.motionPlan.revealMs),[300,301,302]);
    assert.doesNotMatch(JSON.stringify(plan),/Invented|shop window/);
  }
});

test('one explicit layout can correct a single model chart without relocating it',()=>{
  for (const text of ['Draw a bar graph','Zeige ein Balkendiagramm','Als Säulendiagramm darstellen.',
    'Use a bar chart instead of a line chart','Kein Liniendiagramm, sondern ein Balkendiagramm.']) {
    assert.deepEqual(layouts(draft(text,['hero','line','editorial','closing'])),['hero','bar','editorial','closing'],text);
  }
});

test('repeated charts yield one data slide unless the brief or plan calls for multiple views',()=>{
  for (const layout of ['bar','line','table','donut']) {
    const slides = rows(draft('Sales by region',Array(5).fill(layout)));
    assert.deepEqual(slides.filter(s=>s.data).map(s=>s.layout),[layout]);
    assert.equal(slides[2].layout,layout);
  }
  for (const text of ['Use a chart on every slide','Use three bar charts','Auf jeder Folie ein Balkendiagramm.',
    'Zeige drei Balkendiagramme.', 'Drei Säulendiagramme.', 'Repeat the chart.']) assert.deepEqual(layouts(draft(text)),repeated,text);
  assert.deepEqual(layouts(draft('Zeige pro Folie ein Liniendiagramm.')),['line','line','line']);
  assert.deepEqual(layouts(draft('Sales by region',['hero','editorial','bar','bar'])),['hero','editorial','bar','closing']);
  const varied = ['hero','bar','line','table','closing'];
  assert.deepEqual(layouts(draft('Compare the regions',varied)),varied);
  assert.deepEqual(layouts(draft('Use a line chart and a table.',varied)),varied);
});

test('incidental references and negative instructions do not override a valid chart',()=>{
  for (const text of ['Include a table of contents','Compare donut sales','Explain the supplied table','Read the numbers from the table',
    'Vergleiche die Werte aus der Tabelle.','No line chart.', 'Kein Kreisdiagramm.', 'Show the trend over time.']) {
    assert.deepEqual(layouts(draft(text,['hero','bar','closing'])),['hero','bar','closing'],text);
  }
});

test('invalid parts stay signed, missing data stays absent and review edits stay editable',()=>{
  const signed = sourceTable('Year,Profit\n2024,-8\n2025,5');
  const plan = draft('Bitte ein Tortendiagramm.',repeated,signed);
  assert.deepEqual(layouts(plan),['hero','bar','closing']);
  assert.deepEqual(rows(plan)[1].data,signed.rows);
  plan.specs.forEach(spec=>spec.layout='line');
  assert.deepEqual(layouts(plan),['line','line','line']);
  assert.ok(rows(draft('Use a line graph',repeated,null)).every(row=>!row.data));
  assert.deepEqual(layouts(draft('Use a line graph',repeated,sales,{variation:undefined})),repeated);
});
