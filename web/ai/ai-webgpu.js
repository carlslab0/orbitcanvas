// Fixed WebLLM release and model revisions. No provider SDK runs on the editor
// thread. Cache names below match the artifact stores used by WebLLM 0.2.82.
const runtime = 'https://cdn.jsdelivr.net/npm/@mlc-ai/web-llm@0.2.82/lib/index.js';
const modelId = 'Qwen2.5-0.5B-Instruct-q4f16_1-MLC';
const model = 'https://huggingface.co/mlc-ai/' + modelId + '/resolve/32ff081fe7e4dfe4ffb167b94c66fdf11e02b8ad/';
const wasm = 'https://raw.githubusercontent.com/mlc-ai/binary-mlc-llm-libs/031aa891fe09882276f106a580f29161fc1968e2/web-llm-models/v0_2_80/Qwen2-0.5B-Instruct-q4f16_1-ctx4k_cs1k-webgpu.wasm';
const assets = [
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
const totalBytes = 296639939; // Combined decoded size of the pinned files.
const unsupported = 'Use a current desktop browser with WebGPU and hardware acceleration enabled.';
const storageError = 'Allow browser storage and free at least 300 MB for Qwen. Try opening Orbit on localhost or HTTPS.';
const loadError = 'Qwen could not start. Close other GPU-intensive tabs and try again in desktop Chrome.';

export async function gpuAvailability() {
  const unavailable = message => ({ state: 'unavailable', message });
  if (!globalThis.isSecureContext) return unavailable('Open Orbit on localhost or HTTPS to use WebGPU.');
  if (!globalThis.navigator?.gpu || !globalThis.crypto?.subtle || !globalThis.Worker) return unavailable(unsupported);
  try {
    const gpu = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
    if (!gpu?.features.has('shader-f16') || gpu.limits.maxComputeWorkgroupStorageSize < 32768 ||
        gpu.limits.maxStorageBuffersPerShaderStage < 10) return unavailable(unsupported);
  } catch { return unavailable(unsupported); }
  try {
    for (const [store, url] of assets) {
      if (!(await caches.match(url, { cacheName: store }))) {
        return { state: 'download', message: 'First use downloads about 297 MB from jsDelivr, GitHub and Hugging Face. Qwen runs on your device.' };
      }
    }
    return { state: 'ready', message: 'Qwen is cached on this device and can draft offline.' };
  } catch { return unavailable(storageError); }
}

async function verifiedFile([store, url, expected], signal, advance) {
  const cache = await caches.open(store);
  const cached = await cache.match(url);
  signal?.throwIfAborted();
  let bytes;
  try {
    const response = cached || await fetch(url, { signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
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
    try { await cache.put(url, new Response(bytes)); } catch { throw new Error(storageError); }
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

async function loadWorker({signal,onProgress}) {
  const status = await gpuAvailability();
  signal?.throwIfAborted();
  if (status.state === 'unavailable') throw new Error(status.message);
  let script, loaded = 0, percent = 0;
  const advance = size => {
    loaded += size;
    const next = Math.min(80, Math.floor(80 * loaded / totalBytes));
    if (next > percent && !signal?.aborted) onProgress?.(next / 100);
    percent = next;
  };
  onProgress?.(0);
  for (const asset of assets) {
    const bytes = await verifiedFile(asset, signal, advance);
    signal?.throwIfAborted();
    if (asset[1] === runtime) script = bytes;
  }
  signal?.throwIfAborted();
  return createWorker(script);
}

// Verify assets once per run and send one isolated message per field.
export function gpuRun() {
  let worker;
  return {
    async send(prompt, controls = {}) {
      controls.signal?.throwIfAborted();
      if (typeof prompt !== 'string' || !prompt.trim()) throw new Error('Enter a request before drafting.');
      worker ??= await loadWorker(controls);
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
