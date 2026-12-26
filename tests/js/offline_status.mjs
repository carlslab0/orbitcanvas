import test from 'node:test';
import assert from 'node:assert/strict';
import { offlineDependencies, offlineStatus } from '../../web/files/offline-status.js';

test('offline checks count media and links without returning private content', () => {
  const deck = {frames:[
    {items:[{type:'image', src:'data:image/jpeg;base64,abc'}, {type:'audio'}]},
    {items:[{type:'video', src:'https://example.test/clip'}, {type:'text', href:'https://example.test'}]}
  ]};
  assert.deepEqual(offlineDependencies(deck), {missing:1, remote:1, links:1});
});

test('portable status follows project switches without service workers', async () => {
  let deck = {frames:[{items:[{type:'image'}]}]};
  const status = {classList:{remove(){}}};
  const offline = offlineStatus({status, getDeck:()=>deck, portable:true});
  await offline.start();
  assert.match(status.textContent,/1 missing/);
  deck = {frames:[]};
  await offline.refresh();
  assert.doesNotMatch(status.textContent,/missing/);
  assert.match(status.textContent,/Offline editor/);
});

test('shared pages never inspect local dependencies', async () => {
  const status = {};
  const offline = offlineStatus({status, remotePage:true, getDeck:()=>assert.fail()});
  await offline.start();
  await offline.refresh();
  assert.equal(status.hidden,true);
});
