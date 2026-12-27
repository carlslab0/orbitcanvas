import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolveObjectURL } from 'node:buffer';
import { runInNewContext } from 'node:vm';
import { cpuDownload } from '../../web/ai/ai-cpu.js';

// Exercise the real digest checks, Blob worker setup and message handler with
// a tiny deterministic stand-in. The opt-in browser test runs real Wllama.
const fixture = 'class Wllama { constructor() { return engine; } }\nexport {\nWllama\n};';
const hash = createHash('sha256').update(fixture).digest('hex');
const source = await readFile(new URL('../../web/ai/ai-cpu.js',import.meta.url),'utf8');
const cpu = await import('data:text/javascript;base64,' + Buffer.from(
  source.replaceAll(/[a-f0-9]{64}/g,hash).replace(/const cpuBytes = .*;/,'const cpuBytes = ' + 2*fixture.length + ';')
).toString('base64'));
const model = new Blob(['GGUF',new Uint8Array(24)]);
const originalFetch = globalThis.fetch;
let downloads, files, messages, starts, stops, options, engine;

beforeEach(() => {
  downloads = [];
  files = new Map();
  messages = [];
  starts = stops = 0;
  globalThis.isSecureContext = true;
  globalThis.fetch = async (url,init) => {
    downloads.push({url,init});
    return new Response(fixture);
  };
  const cache = {
    async match(url) { return files.get(url)?.clone(); },
    async put(url,value) { files.set(url,value); },
    async delete(url) { files.delete(url); }
  };
  globalThis.caches = {
    match:cache.match,
    async open(name) { assert.equal(name,'orbit-wllama-v1'); return cache; }
  };
  engine = {
    async loadModel([file],params) {
      options = params;
      assert.equal(file,model);
    },
    async createChatCompletion(message) {
      messages.push(message);
      message.onData({choices:[{delta:{content:'Off'}}]});
      message.onData({choices:[{delta:{content:'line'},finish_reason:'stop'}]});
    }
  };
  globalThis.Worker = class {
    constructor(url) {
      starts++;
      const scope = {engine,Blob,Worker:class {},URL:class extends URL {
        static createObjectURL() { return 'blob:runtime'; }
      },fetch:globalThis.fetch, postMessage: data => this.onmessage({data})};
      scope.self = scope;
      this.initialized = resolveObjectURL(url).text().then(code=>runInNewContext(code,scope));
      this.scope = scope;
    }
    postMessage(data) {
      this.initialized.then(()=>this.scope.onmessage({data})).catch(()=>this.onerror());
    }
    terminate() { stops++; }
  };
});

afterEach(() => {
  cpu.clearCpuMemory();
  globalThis.fetch = originalFetch;
  delete globalThis.Worker;
  delete globalThis.isSecureContext;
  delete globalThis.caches;
});

test('probing and generation never start a runtime download',async()=>{
  assert.equal(cpu.cpuSupported(),true);
  assert.equal(await cpu.cpuCached(),false);
  await assert.rejects(cpu.cpuRun(model).send('private'),/Download the CPU runtime/);
  await assert.rejects(cpu.cpuRun(new Blob(['bad file'])).send('private'),/single GGUF/);
  globalThis.isSecureContext = false;
  assert.equal(cpu.cpuSupported(),false);
  await assert.rejects(cpu.cpuDownload(),/HTTPS/);
  assert.equal(downloads.length,0);
  assert.equal(starts,0);
});

test('download, verify, then run isolated structured requests on one CPU thread offline',async()=>{
  const values = [];
  assert.deepEqual(await cpu.cpuDownload({onProgress:n=>values.push(n)}),{temporary:false});
  assert.equal(await cpu.cpuCached(),true);
  assert.equal(values.at(-1),1);
  assert.ok(values.every((n,i)=>n>=0 && n<=1 && (!i || n>=values[i-1])));
  assert.deepEqual(downloads.map(d=>d.url),cpu.cpuAssets.map(a=>a[1]));
  assert.ok(downloads.every(({url,init})=>url.startsWith('https://cdn.jsdelivr.net/npm/@wllama/') &&
    !init.body && init.credentials === 'omit' && init.referrerPolicy === 'no-referrer' && init.cache === 'no-store'));
  const run = cpu.cpuRun(model), schema = {type:'object'};
  assert.equal(await run.send('first'), 'Offline');
  assert.equal(await run.send('second',{schema}), 'Offline');
  run.close();
  assert.equal(messages[0].response_format,undefined);
  assert.equal(messages[1].response_format.json_schema.schema,schema);
  assert.deepEqual(messages.map(x=>x.messages[0].content),['first','second']);
  assert.ok(messages.every(x=>x.messages.length===1 && x.cache_prompt===false));
  assert.equal(options.n_threads,1);
  assert.equal(options.n_gpu_layers,0);
  assert.equal(options.rpc_workers,0);
  assert.equal(starts,1);
  assert.equal(stops,1);
  assert.equal(downloads.length,2);
});

test('reject corrupt downloads and remove corrupt cached runtime bytes before execution',async()=>{
  await assert.rejects(cpuDownload(),/integrity/);
  assert.equal(files.size,0);
  await cpu.cpuDownload();
  files.set(cpu.cpuAssets[1][1],new Response('damaged'));
  await assert.rejects(cpu.cpuRun(model).send('private'),/integrity/);
  assert.equal(await cpu.cpuCached(),false);
  assert.equal(starts,0);
});

test('a failed model download does not leave a new runtime behind',async()=>{
  await assert.rejects(cpu.cpuDownload({install:async()=>{throw Error('Model unavailable');}}),/Model unavailable/);
  assert.equal(downloads.length,2);
  assert.equal(files.size,0);
  assert.equal(cpu.cpuTemporary(),false);
});

test('a failed cache write rolls back partial storage, then RAM-only use and removal work',async()=>{
  const cache = await caches.open('orbit-wllama-v1');
  const put = cache.put;
  cache.put = async (url,value) => {
    if (files.size) throw new DOMException('Full','QuotaExceededError');
    await put(url,value);
  };
  assert.deepEqual(await cpu.cpuDownload(),{temporary:true});
  assert.equal(files.size,0);
  delete globalThis.caches;
  assert.equal(await cpu.cpuCached(),true);
  assert.equal(cpu.cpuTemporary(),true);
  const run = cpu.cpuRun(model);
  assert.equal(await run.send('private'),'Offline');
  run.close();
  cpu.clearCpuMemory();
  assert.equal(await cpu.cpuCached(),false);
  assert.equal(downloads.length,2);
});

test('abort a partial install, and terminate a worker before releasing any prompt',async()=>{
  const controller = new AbortController();
  await assert.rejects(cpu.cpuDownload({signal:controller.signal,onProgress:n=>{ if (n>0) controller.abort(); }}),
    {name:'AbortError'});
  assert.equal(files.size,0);
  assert.equal(cpu.cpuTemporary(),false);
  await cpu.cpuDownload();
  const next = new AbortController(), run = cpu.cpuRun(model);
  await assert.rejects(run.send('private',{signal:next.signal,onProgress:n=>{if(n===1)next.abort();}}),
    {name:'AbortError'});
  assert.equal(starts,1);
  assert.equal(stops,1);
  assert.equal(messages.length,0);
});

test('a model error never includes prompt or library exception text',async()=>{
  await cpu.cpuDownload();
  engine.createChatCompletion = async () => { throw Error('private data'); };
  await assert.rejects(cpu.cpuRun(model).send('private'),e=>/Local generation failed/.test(e.message) && !/private/.test(e.message));
  assert.equal(stops,1);
});

test('short rewrites report progress without partial text and reject truncated answers',async()=>{
  await cpu.cpuDownload();
  const updates = [], run = cpu.cpuRun(model);
  const controls = {rewriteLength:24,onWrite:value=>updates.push(value)};
  assert.equal(await run.send('private',controls),'Offline');
  assert.equal(messages[0].max_tokens,96);
  assert.equal(messages[0].temperature,0);
  assert.deepEqual(updates,[3]);
  engine.createChatCompletion = async message => {
    message.onData({choices:[{delta:{content:'unfinished'}}]});
    message.onData({choices:[{finish_reason:'length'}]});
    message.onData({choices:[]});
  };
  await assert.rejects(run.send('private',controls),/cut short/);
  assert.equal(stops,1);
});
