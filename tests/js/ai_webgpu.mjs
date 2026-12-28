import assert from 'node:assert/strict';
import { beforeEach, afterEach, test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolveObjectURL } from 'node:buffer';
import { runInNewContext } from 'node:vm';
import { gpuAvailability, gpuGenerate } from '../../web/ai/ai-webgpu.js';

// Test a tiny local fixture with its own known digest. Keep the production
// integrity check, blob assembly, cache handling and worker handler intact.
const fixture = 'async function CreateMLCEngine(id, opts) { return mockEngine(id, opts); }';
const digest = createHash('sha256').update(fixture).digest('hex');
const source = await readFile(new URL('../../web/ai/ai-webgpu.js', import.meta.url), 'utf8');
const mock = await import('data:text/javascript;base64,' + Buffer.from(
  source.replaceAll(/[a-f0-9]{64}/g, digest)
    .replace('const gpuBytes = 296639939', 'const gpuBytes = ' + 13 * fixture.length)).toString('base64'));

let store, downloads, prompts, terminated, workerURL, workerType, finish, format;
const originalFetch = globalThis.fetch;

beforeEach(() => {
  store = new Map();
  downloads = [];
  prompts = [];
  terminated = 0;
  workerURL = undefined;
  finish = 'stop';
  globalThis.isSecureContext = true;
  navigator.gpu = { requestAdapter: async () => ({
    features: new Set(['shader-f16']),
    limits: { maxComputeWorkgroupStorageSize: 32768, maxStorageBuffersPerShaderStage: 10 }
  }) };
  globalThis.caches = {
    async keys() { return [...new Set([...store.keys()].map(k => k.split('https:')[0]))]; },
    async match(url, { cacheName }) { return store.get(cacheName + url)?.clone(); },
    async open(name) {
      return {
        async keys() {
          return [...store.keys()].filter(k => k.startsWith(name + 'https:'))
            .map(k => ({url:k.slice(name.length)}));
        },
        async match(url) { return store.get(name + url)?.clone(); },
        async put(url, response) { store.set(name + url, response); },
        async delete(url) { store.delete(name + url); }
      };
    }
  };
  globalThis.fetch = async (url, opts) => {
    downloads.push({ url, opts });
    return new Response(fixture);
  };
  globalThis.Worker = class {
    constructor(url, options) {
      workerType = options.type;
      workerURL = url;
      this.scope = { postMessage: data => this.onmessage({ data }) };
      const mockEngine = async (id, opts) => {
        assert.match(id, /^Qwen2.5/);
        opts.initProgressCallback({ progress: 0.6 });
        return { chat: { completions: { create: async ({ messages, response_format }) => {
          prompts.push(messages);
          format = response_format;
          return { choices: [{ finish_reason: finish, message: { content: 'Draft' } }] };
        } } } };
      };
      resolveObjectURL(url).text().then(code => runInNewContext(code, {
        self: this.scope, Cache: class {}, mockEngine
      }));
    }
    postMessage(data) { this.scope.onmessage({ data }); }
    terminate() { terminated++; }
  };
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  delete globalThis.isSecureContext;
  delete globalThis.caches;
  delete globalThis.Worker;
  delete globalThis.location;
  delete navigator.gpu;
  delete navigator.storage;
});

test('probe is entirely local and screens unsupported adapters', async () => {
  assert.equal((await gpuAvailability()).state, 'download');
  navigator.gpu.requestAdapter = async () => ({ features: new Set() });
  assert.equal((await gpuAvailability()).state, 'unavailable');
  globalThis.isSecureContext = false;
  await assert.rejects(gpuGenerate('Topic'), /HTTPS/);
  assert.equal(downloads.length, 0);
});

test('diagnostics distinguish missing WebGPU, adapter, precision and runtime limits', async () => {
  const adapter = await navigator.gpu.requestAdapter();
  delete navigator.gpu;
  assert.match((await gpuAvailability()).message, /WebGPU is not available/);
  navigator.gpu = {requestAdapter:async () => null};
  assert.match((await gpuAvailability()).message, /adapter/);
  navigator.gpu.requestAdapter = async () => adapter;
  adapter.features.clear();
  const missingFeature = await gpuAvailability();
  assert.match(missingFeature.message, /shader-f16/);
  assert.equal(missingFeature.diagnostics.shaderF16, false);
  adapter.features.add('shader-f16');
  for (const [limit,key,required,reason] of [
    ['maxComputeWorkgroupStorageSize', 'workgroupBytes', 32768, /32 KiB/],
    ['maxStorageBuffersPerShaderStage', 'storageBuffers', 10, /10 storage buffers/],
    ['maxBufferSize', 'maxBufferSize', 256 * 1024 ** 2, /256 MiB/],
    ['maxStorageBufferBindingSize', 'maxStorageBufferBindingSize', 128 * 1024 ** 2, /128 MiB/],
  ]) {
    adapter.limits[limit] = required - 1;
    const status = await gpuAvailability();
    assert.equal(status.state, 'unavailable');
    assert.equal(status.diagnostics[key], required - 1);
    assert.match(status.message, reason);
    adapter.limits[limit] = required;
  }
  assert.equal((await gpuAvailability()).state, 'download');
  delete globalThis.caches;
  assert.match((await gpuAvailability()).message, /model cache/);
  await assert.rejects(mock.gpuStorage(), /model cache/);
  await assert.rejects(mock.removeGpu(), /could not be removed/);
  assert.equal(downloads.length, 0);
});

test('explicit download verifies a complete set without creating a worker and offline use never fetches', async () => {
  const run = mock.gpuRun({offlineOnly:true});
  await assert.rejects(run.send('private'), /Download Qwen first/);
  assert.equal(downloads.length, 0);
  const progress = [];
  await mock.gpuDownload({onProgress:n => progress.push(n)});
  assert.equal(progress[0], 0);
  assert.equal(progress.at(-1), 1);
  assert.equal(downloads.length, 13);
  assert.ok(downloads.every(({opts}) => opts.cache === 'no-store'));
  assert.equal(workerURL, undefined);
  assert.deepEqual(await mock.gpuStorage(), {
    bytes:mock.gpuBytes, count:13, total:13, partial:false, obsoleteBytes:0, obsoleteCount:0,
  });
  assert.equal(await run.send('private'), 'Draft');
  run.close();
  // Availability sees every file, then the last shard is evicted mid-read.
  const [name,url] = mock.gpuAssets.at(-1);
  await assert.rejects(run.send('private', {onProgress:n => {
    if (n > 0) store.delete(name + url);
  }}), /Download Qwen first/);
  assert.equal(downloads.length, 13);
  assert.deepEqual(structuredClone(prompts), [[{role:'user', content:'private'}]]);
  assert.equal((await mock.gpuStorage()).partial, true);
  await mock.gpuDownload();
  assert.equal(downloads.length, 14);
  assert.equal(downloads.at(-1).url, url);
});

test('remove only known cache entries, including earlier revisions, without depending on GPU availability', async () => {
  const old = mock.gpuAssets.map(([name,url]) =>
    name + url.replace('0.2.82', '0.2.81').replace(/[a-f0-9]{40}/, 'a'.repeat(40)));
  const [name,url] = mock.gpuAssets.at(-1);
  const unrelated = [
    'other' + url, 'webllm/config' + url, name + url + '?foreign',
    name + url.replace('Qwen2.5', 'Other'), name + url.replace('params_shard_7.bin', 'other.bin'),
    name + url.replace('huggingface.co', 'example.com'), 'webllm/wasm' + url,
    'orbit-webllmhttps://example.com/runtime.js',
  ];
  for (const key of [...old,...unrelated]) store.set(key, new Response('123'));
  // Simulate old response bodies with no Content-Length, including UTF-8.
  store.set(name + url,new Response('é'));
  delete navigator.gpu;
  assert.deepEqual(await mock.gpuStorage(), {
    bytes:2, count:1, total:13, partial:true, obsoleteBytes:39, obsoleteCount:13,
  });
  await mock.removeGpu({obsoleteOnly:true});
  assert.deepEqual([...store.keys()], [...unrelated, name + url]);
  await mock.removeGpu();
  assert.deepEqual([...store.keys()], unrelated);
  assert.equal((await mock.gpuStorage()).partial, false);
  assert.equal(downloads.length, 0);
});

test('quota screening accounts for partial installs and leaves fully cached models usable', async () => {
  const [name,url] = mock.gpuAssets[0];
  store.set(name + url, new Response(fixture));
  let free = mock.gpuBytes - fixture.length - 1;
  navigator.storage = {estimate:async () => ({quota:mock.gpuBytes, usage:mock.gpuBytes-free})};
  await assert.rejects(mock.gpuDownload(), /not enough browser storage/);
  assert.equal(downloads.length, 0);
  free++;
  await mock.gpuDownload();
  assert.equal(downloads.length, 12);
  free = 0;
  assert.equal((await mock.gpuAvailability()).state, 'ready');
  assert.equal(await mock.gpuGenerate('private'), 'Draft');
});

test('rollback preserves the existing partial set when the next download stops or fails', async () => {
  const [name,url] = mock.gpuAssets[0];
  store.set(name + url, new Response(fixture));
  const abort = new AbortController();
  await assert.rejects(mock.gpuDownload({
    signal:abort.signal, onProgress:value => { if (value >= 0.3) abort.abort(); }
  }), {name:'AbortError'});
  assert.deepEqual([...store.keys()], [name + url]);
  const original = globalThis.fetch;
  globalThis.fetch = (url, opts) => url.endsWith('params_shard_2.bin')
    ? new Response('untrusted') : original(url, opts);
  await assert.rejects(mock.gpuDownload(), /integrity/);
  assert.deepEqual([...store.keys()], [name + url]);
  assert.equal(prompts.length, 0);
});

test('a late quota failure rolls back verified writes even without a reliable estimate', async () => {
  navigator.storage = {estimate:async () => { throw Error('unavailable'); }};
  const open = caches.open;
  caches.open = async name => {
    const cache = await open(name);
    if (name === 'webllm/model') {
      cache.put = async () => { throw new DOMException('full', 'QuotaExceededError'); };
    }
    return cache;
  };
  await assert.rejects(mock.gpuDownload(), /not enough browser storage/);
  assert.ok(downloads.length > 1);
  assert.equal(store.size, 0);
  assert.equal(workerURL, undefined);
});

test('a tampered WebLLM runtime is never cached or executed', async () => {
  await assert.rejects(gpuGenerate('private'), /integrity/);
  assert.equal(downloads.length, 1);
  assert.equal(store.size, 0);
  assert.equal(prompts.length, 0);
});

test('only static assets are requested, then a second draft works fully offline', async () => {
  const values = [];
  assert.equal(await mock.gpuGenerate('private', { onProgress: v => values.push(v) }), 'Draft');
  assert.equal(workerType, 'module');
  assert.equal(format, undefined);
  assert.equal(downloads.length, 13);
  assert.ok(downloads.every(({ url, opts }) =>
    url.startsWith('https://') && !url.includes('private') && !opts.body &&
    opts.credentials === 'omit' && opts.referrerPolicy === 'no-referrer'));
  assert.ok(values.every((v, i) => v >= 0 && v <= 1 && (!i || v >= values[i - 1])));
  assert.equal(values.at(-1), 1);
  assert.equal((await gpuAvailability()).state, 'ready');
  globalThis.fetch = async () => { throw Error('offline'); };
  assert.equal(await mock.gpuGenerate('second'), 'Draft');
  assert.deepEqual(prompts.map(p => p[0].content), ['private', 'second']);
  assert.ok(prompts.every(p => p.length === 1));
  assert.equal(terminated, 2);
  assert.equal(resolveObjectURL(workerURL), undefined);
  await assert.rejects(gpuGenerate('private'), /integrity/);
  assert.equal((await gpuAvailability()).state, 'download');
});

test('one revision run reuses a worker and never adds previous messages to a prompt', async () => {
  const run = mock.gpuRun();
  try {
    assert.equal(await run.send('first field'), 'Draft');
    assert.equal(await run.send('second field'), 'Draft');
    assert.deepEqual(prompts.map(p=>p[0].content), ['first field','second field']);
    assert.ok(prompts.every(p=>p.length === 1));
    assert.equal(terminated, 0);
  } finally { run.close(); }
  assert.equal(terminated, 1);
  assert.equal(resolveObjectURL(workerURL), undefined);
});

test('portable files use a classic worker and pass an explicit JSON schema to WebLLM', async () => {
  globalThis.location = { protocol: 'file:' };
  const schema = { type: 'object', properties: { text: { type: 'string' } } };
  await mock.gpuGenerate('private', { schema });
  assert.equal(workerType, 'classic');
  assert.equal(format.type, 'json_object');
  assert.deepEqual(JSON.parse(format.schema), schema);
  assert.equal(terminated, 1);
});

test('cancellation stops file requests and releases a loaded worker before prompting', async () => {
  for (const stage of [0, 0.3, 1]) {
    const controller = new AbortController();
    await assert.rejects(mock.gpuGenerate('private', {
      signal: controller.signal,
      onProgress(v) { if (v >= stage) controller.abort(); },
    }), { name: 'AbortError' });
    if (stage === 0) assert.equal(downloads.length, 0);
    if (stage === 0.3) assert.ok(downloads.length < 13);
  }
  assert.equal(terminated, 1);
  assert.equal(prompts.length, 0);
});

test('a truncated draft cannot be used', async () => {
  finish = 'length';
  await assert.rejects(mock.gpuGenerate('private'), /Shorten/);
  assert.equal(terminated, 1);
});
