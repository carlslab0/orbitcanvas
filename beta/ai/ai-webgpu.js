// Fixed WebLLM release and model revisions. No provider SDK runs on the editor
// thread. Cache names below match the artifact stores used by WebLLM 0.2.82.
const runtime = 'https://cdn.jsdelivr.net/npm/@mlc-ai/web-llm@0.2.82/lib/index.js';
const modelId = 'Qwen2.5-0.5B-Instruct-q4f16_1-MLC';
const modelRoot = 'https://huggingface.co/mlc-ai/' + modelId + '/resolve/';
const model = modelRoot + '32ff081fe7e4dfe4ffb167b94c66fdf11e02b8ad/';
const wasm = 'https://raw.githubusercontent.com/mlc-ai/binary-mlc-llm-libs/031aa891fe09882276f106a580f29161fc1968e2/web-llm-models/v0_2_80/Qwen2-0.5B-Instruct-q4f16_1-ctx4k_cs1k-webgpu.wasm';
export const gpuAssets = [
  ['orbit-webllm', runtime, '4c89beb3ed13946e6f1ca9376f33062b5c64765c26f3ddaba045df6a13dda858'],
  ['webllm/wasm', wasm, '25495a03bf7ac80a1925bc91e236c74c3ad52be89a9ed0d0eeb18e4a9d135234'],
  ['webllm/config', model + 'mlc-chat-config.json', '5439c03bdf4ee7cfe0f8a97a6588018b0144dc1280c71bbaea2853cdbab874b9'],
  ['webllm/model', model + 'tokenizer.json', 'c0382117ea329cdf097041132f6d735924b697924d6f6fc3945713e96ce87539'],
  ['webllm/model', model + 'tensor-cache.json', '23a54b5e9b271204561901b513c5b359498733429ee219ccc907eb1cd0790e3f'],
  ...[
    '9f309954d310dc63adfaf3ef6aa987c681b8aa6d1b9686aa2525b454b0d058d5',
    '6d174758dd299d9ef4222b1ad4283be832ebd43853951da25b50501ab1b75ba7',
    '83e0b530bf5c44cbead1a6c220af81040a975f7c81fb708977a02e3ac8d7ffa7',
    '5ff16197c197d8783d398d0c35fa9641e606e6e2dc1d53b9f26a0c9c17a97921',
    'a7a3d2b02aa9258154f250a714d1743672e423c5c7c8e5c5eefcb9bf337aa0fd',
    '19dfd7a3064b84082915575c0e5a57fc1cd7108828e1ce9fbbbaf9db4b63b9af',
    '192576d43956aa977ec60848b8a7fc8483b5fe38ca9669aa9a3ca2ba795a7a33',
    '1ee25c2a41dad6833e000b7e3ec13a5a1761c32ffbed0ad8a98a6ad313338dc0',
  ].map((sha, i) => ['webllm/model', model + 'params_shard_' + i + '.bin', sha]),
];
export const gpuBytes = 296639939; // Combined decoded size of the pinned files.
const cacheError = 'This browser cannot access the model cache.';
const storageError = 'There is not enough browser storage for Qwen.';
const removeError = 'Some Qwen files could not be removed. Check browser storage and try again.';
const loadError = 'Qwen could not start. Close other GPU-intensive tabs and try again.';
const missingError = 'Download Qwen first.';

// The WebLLM stores are shared across the origin. Only recognize prior versions
// of these exact Orbit packages, pinned model paths and artifact types.
function obsoleteAsset(store, url) {
  if (store === 'orbit-webllm')
    return /^https:\/\/cdn\.jsdelivr\.net\/npm\/@mlc-ai\/web-llm@\d+\.\d+\.\d+\/lib\/index\.js$/.test(url);
  if (store === 'webllm/wasm')
    return /^https:\/\/raw\.githubusercontent\.com\/mlc-ai\/binary-mlc-llm-libs\/[\da-f]{40}\/web-llm-models\/v\d+_\d+_\d+\/Qwen2-0\.5B-Instruct-q4f16_1-ctx4k_cs1k-webgpu\.wasm$/.test(url);
  if (!url.startsWith(modelRoot)) return false;
  const path = url.slice(modelRoot.length);
  if (store === 'webllm/config') return /^[a-f\d]{40}\/mlc-chat-config\.json$/.test(path);
  return store === 'webllm/model' &&
    /^[a-f\d]{40}\/(?:tokenizer\.json|tensor-cache\.json|params_shard_\d+\.bin)$/.test(path);
}

async function cachedFiles() {
  const files = [];
  const existing = new Set(await caches.keys());
  for (const store of new Set(gpuAssets.map(([name]) => name))) {
    if (!existing.has(store)) continue;
    const cache = await caches.open(store);
    for (const {url} of await cache.keys()) {
      const current = gpuAssets.some(([name, path]) => store === name && url === path);
      if (current || obsoleteAsset(store, url)) files.push({cache, url, current});
    }
  }
  return files;
}

async function cachedSize(response) {
  const length = response.headers.get('Content-Length');
  if (length && !response.headers.has('Content-Encoding') && Number.isSafeInteger(+length) && +length >= 0)
    return +length;
  // Older Orbit versions stored decoded responses without a length. Measure
  // one Blob at a time, keeping large shards out of the JavaScript heap.
  return (await response.blob()).size;
}

export async function gpuStorage() {
  const info = {bytes:0, count:0, total:gpuAssets.length, partial:false, obsoleteBytes:0, obsoleteCount:0};
  try {
    for (const {cache, url, current} of await cachedFiles()) {
      const response = await cache.match(url);
      if (!response) continue;
      info[current ? 'count' : 'obsoleteCount']++;
      info[current ? 'bytes' : 'obsoleteBytes'] += await cachedSize(response);
    }
    info.partial = info.count > 0 && info.count < info.total;
    return info;
  } catch { throw new Error(cacheError); }
}

export async function removeGpu({obsoleteOnly = false, currentOnly = false} = {}) {
  try {
    const files = await cachedFiles();
    for (const {cache, url, current} of files) {
      if (current ? !obsoleteOnly : !currentOnly) await cache.delete(url);
    }
  } catch { throw new Error(removeError); }
}

// Cache presence only. Read and verify each digest before creating a worker.
async function installState() {
  const cached = [];
  let free = Infinity;
  try {
    const estimate = await navigator.storage?.estimate();
    if (Number.isFinite(estimate?.quota) && Number.isFinite(estimate.usage))
      free = Math.max(0, estimate.quota - estimate.usage);
  } catch { /* Optional estimate. A write can still report QuotaExceededError. */ }
  for (const [cacheName, url] of gpuAssets) {
    const response = await caches.match(url, {cacheName});
    if (!response && free >= gpuBytes) return 'download';
    if (response) cached.push(response);
  }
  if (cached.length === gpuAssets.length) return 'ready';
  let stored = 0;
  for (const response of cached) stored += await cachedSize(response);
  return free < gpuBytes - stored ? 'full' : 'download';
}

export async function gpuAvailability() {
  let diagnostics;
  const unavailable = message => ({ state:'unavailable', message, diagnostics });
  if (!globalThis.isSecureContext) return unavailable('Open Orbit on localhost or HTTPS to use WebGPU.');
  if (!globalThis.navigator?.gpu?.requestAdapter)
    return unavailable('WebGPU is not available in this browser. Check hardware acceleration.');
  if (!globalThis.Worker || !globalThis.WebAssembly || !globalThis.URL?.createObjectURL)
    return unavailable('This browser cannot run Qwen in a worker.');
  if (!globalThis.crypto?.subtle?.digest) return unavailable('This browser cannot verify Qwen downloads.');
  // These are the limits used by detectGPUDevice in the pinned WebLLM build.
  // Never send adapter identifiers or assume support based on the browser name.
  let gpu;
  try { gpu = await navigator.gpu.requestAdapter({ powerPreference:'high-performance' }); }
  catch { /* Browser policy can reject the request. */ }
  if (!gpu) return unavailable('WebGPU could not find a compatible adapter. Check hardware acceleration.');
  diagnostics = {
    shaderF16: !!gpu.features?.has('shader-f16'),
    workgroupBytes: gpu.limits?.maxComputeWorkgroupStorageSize ?? null,
    storageBuffers: gpu.limits?.maxStorageBuffersPerShaderStage ?? null,
    maxBufferSize: gpu.limits?.maxBufferSize ?? null,
    maxStorageBufferBindingSize: gpu.limits?.maxStorageBufferBindingSize ?? null,
  };
  if (!diagnostics.shaderF16) return unavailable('Qwen needs WebGPU support for shader-f16.');
  if (diagnostics.workgroupBytes < 32768) return unavailable('Qwen needs at least 32 KiB of workgroup storage.');
  if (diagnostics.storageBuffers < 10) return unavailable('Qwen needs at least 10 storage buffers per shader stage.');
  if (diagnostics.maxBufferSize !== null && diagnostics.maxBufferSize < 256 * 1024 ** 2)
    return unavailable('Qwen needs a GPU buffer size of at least 256 MiB.');
  if (diagnostics.maxStorageBufferBindingSize !== null && diagnostics.maxStorageBufferBindingSize < 128 * 1024 ** 2)
    return unavailable('Qwen needs a storage buffer binding size of at least 128 MiB.');
  try {
    const state = await installState();
    if (state === 'full') return unavailable(storageError);
    const message = state === 'ready' ? 'Qwen is cached on this device and can draft offline.'
      : 'First use downloads about 297 MB from jsDelivr, GitHub and Hugging Face. Qwen runs on your device.';
    return {state, message, diagnostics};
  } catch { return unavailable(cacheError); }
}

async function verifiedFile([store, url, expected], signal, advance, added, offlineOnly) {
  let cache, cached;
  try {
    cache = await caches.open(store);
    cached = await cache.match(url);
  } catch { throw new Error(cacheError); }
  signal?.throwIfAborted();
  // Storage may have been evicted between detection and the actual read.
  if (offlineOnly && !cached) throw new Error(missingError);
  let bytes;
  try {
    const response = cached || await fetch(url, { signal, credentials:'omit', referrerPolicy:'no-referrer', cache:'no-store' });
    if (!response.ok) throw new Error();
    if (!cached && response.body && globalThis.TransformStream) {
      const progress = new TransformStream({
        transform(chunk, controller) {
          advance(chunk.byteLength);
          controller.enqueue(chunk);
        },
      });
      bytes = await new Response(response.body.pipeThrough(progress)).arrayBuffer();
    } else {
      bytes = await response.arrayBuffer();
      advance(bytes.byteLength);
    }
  } catch {
    signal?.throwIfAborted();
    throw new Error('Could not load Qwen. Check your connection and allow jsDelivr, GitHub and Hugging Face, then retry.');
  }
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  if (Array.from(digest, n => n.toString(16).padStart(2, '0')).join('') !== expected) {
    if (cached) await cache.delete(url);
    throw new Error('A Qwen file failed integrity verification. Retry with a trusted connection.');
  }
  signal?.throwIfAborted();
  if (!cached) {
    try {
      await cache.put(url, new Response(bytes, {headers:{'Content-Length':String(bytes.byteLength)}}));
      added.push({cache,url});
    } catch (error) {
      throw new Error(error.name === 'QuotaExceededError' ? storageError : cacheError);
    }
  }
  return bytes;
}

// Appended to the verified ES module. The worker reads only the cached assets.
// A fresh worker handles one prompt, then releases the entire inference context.
async function runWorker(record) {
  const offline = () => Promise.reject(new Error('Missing local asset'));
  self.fetch = Cache.prototype.add = Cache.prototype.addAll = offline;
  try {
    const engine = await CreateMLCEngine(record.model_id, {
      appConfig: { model_list: [record] }, logLevel: 'SILENT',
      initProgressCallback: ({ progress }) => self.postMessage({ progress }),
    });
    self.onmessage = async ({ data }) => {
      try {
        const reply = await engine.chat.completions.create({
          messages: [{ role: 'user', content: data.prompt }],
          ...(data.schema ? { response_format: { type: 'json_object', schema: JSON.stringify(data.schema) } } : {}),
          temperature: 0.25, max_tokens: data.schema ? 1200 : 650,
        });
        const choice = reply.choices[0];
        self.postMessage(choice.finish_reason === 'length' ? { tooLong: true } : { result: choice.message.content });
      } catch (error) {
        self.postMessage({ failed: true, tooLong: error.name === 'ContextWindowSizeExceededError' });
      }
    };
    self.postMessage({ ready: true });
  } catch { self.postMessage({ failed: true }); }
}

function createWorker(script) {
  const record = {
    model_id: modelId, model, model_lib: wasm,
    overrides: { context_window_size: 4096 }, required_features: ['shader-f16'],
  };
  // Chrome blocks module workers from file URLs. The verified single-file
  // build has no imports and one trailing export list, unused by our worker.
  const portable = globalThis.location?.protocol === 'file:';
  const body = portable ? new TextDecoder().decode(script).replace(/^export \{[^\n]*\};/m, '') : script;
  const blob = new Blob([portable ? '(() => { "use strict";\n' : '', body,
    '\n;(', runWorker.toString(), ')(', JSON.stringify(record), ');', portable ? '\n})();' : ''],
    { type: 'text/javascript' });
  const url = URL.createObjectURL(blob);
  let worker, ready = false;
  try { worker = new Worker(url, { type: portable ? 'classic' : 'module' }); }
  catch { URL.revokeObjectURL(url); throw new Error(loadError); }
  return {
    send(prompt, {signal,onProgress,schema}) {
      let abort;
      return new Promise((resolve, reject) => {
        abort = () => reject(signal.reason);
        signal?.addEventListener('abort', abort, { once: true });
        worker.onerror = worker.onmessageerror = () => reject(new Error(loadError));
        worker.onmessage = ({ data }) => {
          if (signal?.aborted) return;
          if (data.ready) {
            ready = true;
            onProgress?.(1);
            if (!signal?.aborted) worker.postMessage({ prompt, schema });
          } else if (Number.isFinite(data.progress)) {
            onProgress?.(0.8 + 0.19 * Math.max(0, Math.min(1, data.progress)));
          } else if (data.tooLong) {
            reject(new Error('The request or draft exceeds Qwen’s limit. Shorten your brief or choose fewer frames.'));
          } else if (ready && typeof data.result === 'string' && data.result.trim()) {
            resolve(data.result);
          } else {
            reject(new Error(ready ? 'Qwen could not draft this text. Try a shorter request.' : loadError));
          }
        };
        if (ready) worker.postMessage({prompt,schema});
      }).finally(() => signal?.removeEventListener('abort',abort));
    },
    close() {
      worker.terminate();
      URL.revokeObjectURL(url);
    }
  };
}

// The caller serializes model operations across tabs. On failure roll back
// only writes from this attempt. Older partial sets remain visible for repair.
async function verifiedAssets({signal,onProgress}, offlineOnly = false) {
  signal?.throwIfAborted();
  const status = await gpuAvailability();
  signal?.throwIfAborted();
  if (status.state === 'unavailable') throw new Error(status.message);
  if (offlineOnly && status.state !== 'ready') throw new Error(missingError);
  const added = [];
  let script, loaded = 0, percent = 0;
  const advance = size => {
    loaded += size;
    const next = Math.min(99, Math.floor(100 * loaded / gpuBytes));
    if (next > percent && !signal?.aborted) onProgress?.(next / 100);
    percent = next;
  };
  onProgress?.(0);
  try {
    for (const asset of gpuAssets) {
      signal?.throwIfAborted();
      const bytes = await verifiedFile(asset, signal, advance, added, offlineOnly);
      if (asset[1] === runtime) script = bytes;
    }
    signal?.throwIfAborted();
    onProgress?.(1);
    signal?.throwIfAborted();
    return script;
  } catch (error) {
    const cleanup = await Promise.allSettled(added.map(({cache,url}) => cache.delete(url)));
    if (cleanup.some(result => result.status === 'rejected')) throw new Error(removeError);
    throw error;
  }
}

export async function gpuDownload(options = {}) {
  await verifiedAssets(options);
}

async function loadWorker({signal,onProgress}, offlineOnly) {
  const script = await verifiedAssets({signal, onProgress:value => onProgress?.(0.8 * value)}, offlineOnly);
  signal?.throwIfAborted();
  return createWorker(script);
}

// Verify assets once per run and send one isolated message per field.
export function gpuRun({offlineOnly = false} = {}) {
  let worker;
  return {
    async send(prompt, controls = {}) {
      controls.signal?.throwIfAborted();
      if (typeof prompt !== 'string' || !prompt.trim()) throw new Error('Enter a request before drafting.');
      worker ??= await loadWorker(controls, offlineOnly);
      controls.signal?.throwIfAborted();
      return worker.send(prompt,controls);
    },
    close() { worker?.close(); worker = undefined; }
  };
}

export async function gpuGenerate(prompt, controls) {
  const run = gpuRun();
  try { return await run.send(prompt,controls); }
  finally { run.close(); }
}
