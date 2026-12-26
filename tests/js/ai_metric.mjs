import test from 'node:test';
import assert from 'node:assert/strict';
import { metricIndex } from '../../web/ai/ai-metric.js';

const rows = (...labels) => labels.map((label,i)=>({label,value:i-1}));
const quarters = rows('Q1','Q2','Q10');

test('only a whole label in the current title or detail selects a source row',()=>{
  assert.equal(metricIndex(quarters,'Profit in q10'),2);
  assert.equal(metricIndex(quarters,'Profit','Q2’s change was small.'),1);
  assert.equal(metricIndex(quarters,'Q2','Again, Q2.'),1);
  assert.equal(metricIndex(quarters,'No time period','Q20, xQ2 and Q2a'),0);
  assert.equal(metricIndex(quarters,'Total','Inspect the pattern.'),0);
  assert.equal(metricIndex(rows('West','New York'),'New','York'),0);
  assert.equal(metricIndex([],'Profit'),null);
});

test('labels retain punctuation and accents across international text',()=>{
  const data = rows('Other','São Paulo','東京','C++','A.B','R&D','2025');
  assert.equal(metricIndex(data,'Growth','«SÃO   PAULO» — up.'),1);
  assert.equal(metricIndex(data,'東京の売上'),2);
  assert.equal(metricIndex(data,'Growth in C++'),3);
  assert.equal(metricIndex(data,'A.B: results'),4);
  assert.equal(metricIndex(data,'AxB and Sao Paulo'),0);
  assert.equal(metricIndex(data,'（Ｒ＆Ｄ）'),5);
  assert.equal(metricIndex(data,'２０２５年'),6);
});

test('ordinary words in prose do not introduce a second category',()=>{
  assert.equal(metricIndex(rows('A','B'),'A closer look at B'),1);
  assert.equal(metricIndex(rows('June','May'),'Demand may grow in June'),0);
  assert.equal(metricIndex(rows('EU','US'),'Tell us about the EU'),0);
  assert.equal(metricIndex(rows('EU','US'),'US demand'),1);
  assert.equal(metricIndex(rows('June','May'),'may'),1);
  assert.equal(metricIndex(rows('June','May'),'In may sales grew'),1);
  assert.equal(metricIndex(rows('B','A'),'Group A grew'),1);
  assert.equal(metricIndex(rows('A','B'),'A versus B'),null);
});

test('multiple labels and duplicates require a choice, including conflicting details',()=>{
  assert.equal(metricIndex(quarters,'Q2 versus Q10'),null);
  assert.equal(metricIndex(quarters,'Q1','Q10 came later.'),null);
  assert.equal(metricIndex(rows('West','WEST'),'West'),null);
  assert.equal(metricIndex(rows('West','WEST'),'West','',1),1);
});

test('only in-range integer review choices can override the text',()=>{
  assert.equal(metricIndex(quarters,'Q10','',0),0);
  assert.equal(metricIndex(quarters,'Q2','Q10',2),2);
  for (const invalid of [-1,3,1.5,NaN,Infinity,'0',true,null,{}]) {
    assert.equal(metricIndex(quarters,'Q2','',invalid),1);
    assert.equal(metricIndex(quarters,'Q1','Q10',invalid),null);
  }
});
