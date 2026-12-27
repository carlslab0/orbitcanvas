import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { checkGguf, checkSpace, cpuCatalog, exclusiveModel, forgetModel, getModel, importModel,
  installModel, modelFiles, resolveGguf, storageEstimate } from '../../web/ai/ai-model-files.js';
import { chooseLocal } from '../../web/ai/ai-models.js';

const MiB = 1024 ** 2, revision = 'a'.repeat(40), sha256 = 'b'.repeat(64);
const [small] = cpuCatalog, originalFetch = globalThis.fetch;
let requests;

beforeEach(() => {
  requests = [];
  globalThis.fetch = async url => { requests.push(url); throw Error('Unexpected request'); };
});
afterEach(() => {
  globalThis.fetch = originalFetch;
  delete globalThis.indexedDB;
  delete navigator.storage;
  delete navigator.locks;
});

function header(version = 3, tensors = 1n, entries = 1n) {
  const b = Buffer.alloc(24);
  b.write('GGUF');
  b.writeUInt32LE(version,4);
  b.writeBigUInt64LE(tensors,8);
  b.writeBigUInt64LE(entries,16);
  return b;
}

function manifest(spec = small, lfs = {size:spec.size,sha256}) {
  return {sha:revision,siblings:[{rfilename:spec.filename,lfs,url:'https://unrelated.invalid/model'}]};
}

// A transaction publishes a write only on completion. Browser tests also use
// actual IndexedDB. This stub lets us force quota failure and late DB opens.
function database({quotaError = false,beforeCommit} = {}) {
  const rows = new Map();
  globalThis.indexedDB = {
    open(name) {
      assert.equal(name,'orbit.ai.models');
      const request = {result:{close() {},transaction(name,mode) {
        assert.equal(name,'files');
        let write, aborted = false;
        const store = {
          get: id => ({result:rows.get(id)}),
          getAll: () => ({result:[...rows.values()]}),
          delete(id) { write = () => rows.delete(id); return {}; },
          put(row) { write = () => rows.set(row.id,row); return {result:row.id}; }
        };
        const tx = {objectStore:() => store,abort() { aborted = true; }};
        queueMicrotask(() => {
          if (write) assert.equal(mode,'readwrite');
          if (write) beforeCommit?.();
          if (aborted) return tx.onabort();
          if (write && quotaError) {
            tx.error = new DOMException('Full','QuotaExceededError');
            return tx.onabort();
          }
          write?.();
          tx.oncomplete();
        });
        return tx;
      }}};
      queueMicrotask(()=>request.onsuccess());
      return request;
    }
  };
  return rows;
}

test('choose the CPU model by language and memory even after installing both models',()=>{
  const choices = {smollm:{state:'ready',file:{}},'qwen-cpu':{state:'ready',file:{}}};
  assert.equal(chooseLocal(choices,undefined,'de'),'qwen-cpu');
  assert.equal(chooseLocal(choices,undefined,'en'),'smollm');
  assert.equal(chooseLocal(choices,undefined,'de',2),'smollm');
  assert.equal(chooseLocal(choices,'smollm','de'),'smollm');
  for (const choice of Object.values(choices)) choice.state = 'download'; // Missing shared runtime.
  assert.equal(chooseLocal(choices,undefined,'de'),'qwen-cpu');
});

test('prefer a ready model over a new download unless the user explicitly chose one',()=>{
  const choices = {gpu:{state:'download'},smollm:{state:'ready',file:{}},'qwen-cpu':{state:'download'}};
  assert.equal(chooseLocal(choices,undefined,'de'),'smollm');
  assert.equal(chooseLocal(choices,'qwen-cpu','de'),'qwen-cpu');
  choices['qwen-cpu'].state = 'unavailable';
  assert.equal(chooseLocal(choices,'qwen-cpu','de'),'smollm');
});

test('bind model downloads to the catalog, exact commit and expected quantization',()=>{
  for (const spec of cpuCatalog) {
    const info = manifest(spec), file = info.siblings[0];
    file.rfilename = spec.filename.toUpperCase();
    assert.deepEqual(resolveGguf(spec.id,info),{
      filename:file.rfilename,revision,size:spec.size,sha256,
      url:'https://huggingface.co/'+spec.repo+'/resolve/'+revision+'/'+file.rfilename
    });
  }
  assert.throws(()=>resolveGguf('unknown',manifest()),/download failed/);
  const bad = info => assert.throws(()=>resolveGguf(small.id,info),/download failed/);
  for (const sha of ['main',revision.slice(1),[revision]]) bad({...manifest(),sha});
  for (const rfilename of [null,42,'../'+small.filename,'https://unrelated.invalid/'+small.filename])
    bad({sha:revision,siblings:[{...manifest().siblings[0],rfilename}]});
  for (const size of [0,16*MiB-1,small.size+1,small.size+0.5,String(small.size)]) bad(manifest(small,{size,sha256}));
  for (const hash of [null,'z'.repeat(64),sha256.slice(1),[sha256]]) bad(manifest(small,{size:small.size,sha256:hash}));
});

test('reject invalid GGUF headers and oversized files without reading the whole model',async()=>{
  for (const version of [2,3]) await checkGguf(new File([header(version)],'Chat.GGUF'));
  for (const bytes of [header().slice(0,23),Buffer.alloc(24),header(1),header(4),header(3,0n),header(3,1n,0n)])
    await assert.rejects(checkGguf(new File([bytes],'invalid.gguf')),/single GGUF/);
  await assert.rejects(checkGguf(new File([header()],'wrong.bin')),/single GGUF/);
  await assert.rejects(checkGguf({name:'large.gguf',size:2**31+1}),/single GGUF/);
});

test('local files remain usable without browser storage and do not duplicate on re-selection',async()=>{
  const f = new File([header()],'private.gguf');
  const id = await importModel(f);
  try {
    assert.equal(await importModel(f),id);
    assert.equal(await getModel(id),f);
    const {rows,persistent} = await modelFiles();
    assert.equal(persistent,false);
    assert.equal(rows.length,1);
    assert.ok(rows[0].temporary && rows[0].size === f.size && !('file' in rows[0]));
    await assert.rejects(importModel(f,{save:true}),/storage is unavailable/);
  } finally { await forgetModel(id); }
  assert.deepEqual((await modelFiles()).rows,[]);
  assert.deepEqual(requests,[]);
});

test('save a tab-only model as one persistent copy, then remove it',async()=>{
  database();
  const file = new File([header()],'offline.gguf');
  const id = await importModel(file);
  assert.equal(await importModel(file,{save:true}),id);
  assert.equal(await importModel(file),id);
  const {rows} = await modelFiles();
  assert.equal(rows.length,1);
  assert.equal(rows[0].temporary,false);
  await forgetModel(id);
  await assert.rejects(getModel(id),/removed/);
});

test('guard the space margin and handle a full disk even without an estimate',async()=>{
  navigator.storage = {estimate:async()=>({quota:10*MiB,usage:MiB})};
  checkSpace(await storageEstimate(),MiB);
  assert.throws(()=>checkSpace({free:9*MiB-1},MiB),/Not enough space/);
  const rows = database({quotaError:true});
  await assert.rejects(installModel(small.id),/Not enough space/);
  assert.deepEqual(requests,[]);
  navigator.storage.estimate = async()=>{ throw Error('Private browsing'); };
  assert.equal(await storageEstimate(),undefined);
  await assert.rejects(importModel(new File([header()],'full.gguf'),{save:true}),/Not enough space/);
  assert.equal(rows.size,0);
});

test('a late success after an IndexedDB block cannot delete a file',async()=>{
  let request, closed = false, started = false;
  globalThis.indexedDB = {open() { return request = {}; }};
  const deletion = forgetModel('saved');
  request.onblocked();
  await assert.rejects(deletion,/storage is unavailable/);
  request.result = {close() {closed = true;},transaction() {started = true;}};
  request.onsuccess?.();
  assert.equal(started,false);
  assert.equal(closed,true);
});

test('aborting a pending save leaves the imported model in memory only',async()=>{
  const controller = new AbortController();
  const rows = database({beforeCommit:()=>controller.abort()});
  const file = new File([header()],'cancel.gguf');
  const id = await importModel(file);
  try {
    await assert.rejects(importModel(file,{save:true,signal:controller.signal}),{name:'AbortError'});
    assert.equal(rows.size,0);
    assert.equal(await getModel(id),file);
    assert.equal((await modelFiles()).rows[0].temporary,true);
  } finally { await forgetModel(id); }
});

test('a second tab cannot interrupt an exclusive model operation',async()=>{
  let allowed = false, runs = 0;
  Object.defineProperty(navigator,'locks',{configurable:true,value:{request(name,opts,fn) {
    assert.equal(name,'orbit.local.models');
    assert.equal(opts.ifAvailable,true);
    return fn(allowed ? {} : null);
  }}});
  const task = () => ++runs;
  await assert.rejects(exclusiveModel(task),/another tab/);
  assert.equal(runs,0);
  allowed = true;
  assert.equal(await exclusiveModel(task),1);
});

test('denied Web Locks still allow local models and never repeat a failed operation',async()=>{
  const denied = new DOMException('Denied','SecurityError');
  let runs = 0;
  const task = () => ++runs;
  Object.defineProperty(navigator,'locks',{configurable:true,get() { throw denied; }});
  assert.equal(await exclusiveModel(task),1);
  const locks = {request:async()=>{ throw denied; }};
  Object.defineProperty(navigator,'locks',{configurable:true,value:locks});
  assert.equal(await exclusiveModel(task),2);
  locks.request = async () => { throw Error('Unexpected lock error'); };
  await assert.rejects(exclusiveModel(task),/Unexpected lock error/);
  locks.request = (name,options,callback) => callback({});
  await assert.rejects(exclusiveModel(async()=>{ runs++; throw denied; }),{name:'SecurityError'});
  assert.equal(runs,3);
});

test('verify streamed weights without rereading the entire File and cancel oversized downloads',async t=>{
  // Safari can read a small slice yet reject the full GGUF as unreadable.
  t.mock.method(File.prototype,'arrayBuffer',async()=>{ throw new DOMException('Denied','NotReadableError'); });
  const original = globalThis.TransformStream;
  t.after(()=>{ globalThis.TransformStream = original; });
  globalThis.TransformStream = undefined;
  database();
  const bytes = new Uint8Array(16*MiB);
  bytes.set(header());
  const info = manifest(small,{size:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')});
  let overflow = false, cancelled = false;
  globalThis.fetch = async url => url.includes('/api/models/') ? Response.json(info) :
    new Response(new ReadableStream({
      start(controller) {
        controller.enqueue(bytes.subarray(0,8*MiB));
        controller.enqueue(bytes.subarray(8*MiB));
        if (overflow) controller.enqueue(new Uint8Array(1));
        else controller.close();
      },
      cancel() { cancelled = true; }
    }));
  const progress = [];
  const id = await installModel(small.id,{onProgress:n=>progress.push(n)});
  assert.deepEqual(progress,[0.45,0.9,1]);
  const saved = await getModel(id);
  overflow = true;
  await assert.rejects(installModel(id),/failed verification/);
  assert.equal(cancelled,true);
  assert.equal(await getModel(id),saved);
});

test('verify downloaded bytes before committing and keep prior versions after cancellation or corruption',async()=>{
  const rows = database(), bytes = new Uint8Array(16*MiB);
  bytes.set(header());
  const digest = createHash('sha256').update(bytes).digest('hex');
  const info = manifest(small,{size:bytes.length,sha256:digest});
  globalThis.fetch = async (url,options) => {
    requests.push({url,options});
    return url.includes('/api/models/') ? Response.json(info) : new Response(bytes);
  };
  const id = await installModel(small.id);
  const saved = await getModel(id);
  assert.equal(saved.size,bytes.length);
  assert.deepEqual(requests.map(r=>r.url),['https://huggingface.co/api/models/'+small.repo+'?blobs=true',
    resolveGguf(small.id,info).url]);
  assert.ok(requests.every(({options:o})=>o.credentials === 'omit' && o.referrerPolicy === 'no-referrer' &&
    o.cache === 'no-store' && !o.body));
  const controller = new AbortController();
  await assert.rejects(installModel(id,{signal:controller.signal,onProgress:()=>controller.abort()}),{name:'AbortError'});
  bytes[bytes.length-1] = 1;
  await assert.rejects(installModel(id),/failed verification/);
  assert.equal(await getModel(id),saved);
  assert.equal(rows.size,1);
});

test('reject truncated and overflowing downloads before saving any model',async()=>{
  const rows = database();
  const info = manifest(small,{size:16*MiB,sha256});
  for (const body of [header(),new Uint8Array(16*MiB+1)]) {
    globalThis.fetch = async url => url.includes('/api/models/') ? Response.json(info) : new Response(body);
    await assert.rejects(installModel(small.id),/failed verification/);
    assert.equal(rows.size,0);
  }
});
