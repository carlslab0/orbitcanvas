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
    .replace('const totalBytes = 296639939', 'const totalBytes = ' + 13 * fixture.length)).toString('base64'));

let store, downloads, prompts, terminated, workerURL, workerType, finish, format;
const originalFetch = globalThis.fetch;

beforeEach(() => {
  store = new Map();
  downloads = [];
  prompts = [];
  terminated = 0;
  finish = 'stop';
  globalThis.isSecureContext = true;
  navigator.gpu = { requestAdapter: async () => ({
    features: new Set(['shader-f16']),
    limits: { maxComputeWorkgroupStorageSize: 32768, maxStorageBuffersPerShaderStage: 10 }
  }) };
  globalThis.caches = {
    async match(url, { cacheName }) { return store.get(cacheName + url)?.clone(); },
    async open(name) {
      return {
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
});

test('probe is entirely local and screens unsupported adapters', async () => {
  assert.equal((await gpuAvailability()).state, 'download');
  navigator.gpu.requestAdapter = async () => ({ features: new Set() });
  assert.equal((await gpuAvailability()).state, 'unavailable');
  globalThis.isSecureContext = false;
  await assert.rejects(gpuGenerate('Topic'), /HTTPS/);
  assert.equal(downloads.length, 0);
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
