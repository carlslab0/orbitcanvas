import test from 'node:test';
import assert from 'node:assert/strict';
import { storyboard, sourceTable, designInput } from '../../web/ai/ai-storyboard.js';
import { designSlides } from '../../web/ai/ai-design.js';
import { chartSpec } from '../../web/canvas/charts.js';

const quarters = sourceTable('Quarter,Profit\nQ1,5\nQ2,-10.25\nQ3,0');
function draft(metric,table=quarters) {
  const slides = [
    {layout:'metric',title:'Profit',detail:'Review results.',...metric},
    {layout:'table',title:'All quarters',detail:'Compare results.'}
  ];
  return storyboard(JSON.stringify({slides}),{text:'Profit by quarter',table,variation:0});
}

test('a label in the title or detail selects the source value shown in the metric frame',()=>{
  for (const [claim,index] of [
    [{title:'Profit in Q2',notes:'Explain Q1.'},1],
    [{detail:'Look at q3.'},2],
    [{notes:'Explain Q2.'},0]
  ]) {
    const plan = draft(claim);
    const rows = designInput(plan.outline,plan);
    const selected = quarters.rows[index];
    assert.equal(rows[0].layout,'metric');
    assert.deepEqual(rows[0].data,[selected]);
    assert.deepEqual(rows[1].data,quarters.rows);
    const {items} = designSlides(rows,plan)[0].frame;
    assert.ok(items.some(item=>item.text === selected.label));
    assert.ok(items.some(item=>item.text === String(selected.value)));
  }
});

test('comparisons and duplicate labels produce an editable bar chart with the entire source',()=>{
  const duplicate = sourceTable('Quarter,Profit\nQ2,5\nQ2,-10.25');
  for (const plan of [draft({title:'Q2 profit',detail:'Compare with Q3.'}),draft({title:'Q2 profit'},duplicate)]) {
    const rows = designInput(plan.outline,plan);
    assert.equal(rows[0].layout,'bar');
    assert.deepEqual(rows[0].data,plan.table.rows);
    const {items} = designSlides(rows,plan)[0].frame;
    assert.equal(chartSpec(items.filter(item=>item.groupId?.startsWith('chart-'))).type,'bar');
    const {chartData} = items.find(item=>item.chartData);
    assert.deepEqual(chartData.head,['Quarter','Profit']);
    assert.deepEqual(chartData.cells,plan.table.rows.map(({label,value})=>[label,String(value)]));
  }
});

test('only an in-range review choice resolves a comparison and follows the slide when moved',()=>{
  const plan = draft({title:'Q1 versus Q2'});
  const metric = plan.specs[0];
  for (const invalid of ['1',1.5,-1,quarters.rows.length]) {
    metric.metricIndex = invalid;
    assert.equal(designInput(plan.outline,plan)[0].layout,'bar');
  }
  metric.metricIndex = 0;
  assert.deepEqual(designInput(plan.outline,plan)[0].data,[quarters.rows[0]]);
  metric.metricIndex = 1;
  const moved = designInput('All quarters\n  Compare results.\nQ1 versus Q2\n  Review results.',plan);
  assert.deepEqual(moved.map(row=>row.layout),['table','metric']);
  assert.deepEqual(moved.map(row=>row.data),[quarters.rows,[quarters.rows[1]]]);
});

test('model fields cannot override a metric row or supply its value',()=>{
  const plan = draft({title:'Q2 profit',metricIndex:2,data:[{label:'Q2',value:999}]});
  assert.equal(plan.specs[0].metricIndex,undefined);
  assert.deepEqual(designInput(plan.outline,plan)[0].data,[quarters.rows[1]]);
});
