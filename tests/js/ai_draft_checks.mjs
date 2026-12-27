import test from 'node:test';
import assert from 'node:assert/strict';
import { draftHints, speechSeconds } from '../../web/ai/ai-draft-checks.js';

test('advice compares normalized titles in the same authored chapter only', () => {
  const rows = [
    {chapter:'Berlin', title:'Résumé  1', detail:''},
    {title:'RE\u0301SUMÉ １',detail:''},
    {chapter:'Hamburg',title:'Résumé 1',detail:''},
  ];
  const before = structuredClone(rows);
  assert.deepEqual(draftHints(rows), [{index:1,kind:'repeat',first:0}]);
  assert.deepEqual(rows,before);
});

test('length advice counts Unicode code points and ignores speaker notes', () => {
  const row = {title:'🚋'.repeat(70), detail:'a'.repeat(300), notes:'x'.repeat(1200)};
  assert.deepEqual(draftHints([row]),[]);
  assert.deepEqual(draftHints([{...row,title:row.title+'!',detail:row.detail+'!'}]),
    [{index:0,kind:'title'},{index:0,kind:'detail'}]);
});

test('time planning counts notes or the slide text once and floors short slides', () => {
  const row = {title:'One',detail:'two '.repeat(118),points:['three']};
  assert.equal(speechSeconds(row),60);
  assert.equal(speechSeconds({...row,notes:'  '}),60);
  assert.equal(speechSeconds({...row,notes:'Pause'}),5);
  assert.equal(speechSeconds({...row,notes:'Wort '.repeat(121)}),60.5);
});

test('generic bookends with body copy get optional advice without flagging dividers or specific titles',()=>{
  const row = title=>({title,detail:'One useful clue.'});
  for (const [first,last] of [['ÜBERBLICK…','Vielen Dank!'],['Introduction','Summary.']]) {
    const rows = [row(first),row('A plant'),row(last)];
    const original = structuredClone(rows);
    assert.deepEqual(draftHints(rows),[{index:0,kind:'opening'},{index:2,kind:'ending'}]);
    assert.deepEqual(rows,original);
    assert.deepEqual(draftHints(rows.map(r=>({...r,detail:''}))),[]);
    assert.deepEqual(draftHints(rows.map(r=>({...r,title:r.title+' in Berlin'}))),[]);
    assert.deepEqual(draftHints(rows.slice(1)),[]);
  }
});
