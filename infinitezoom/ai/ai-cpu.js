// Wllama 4.1.0 (MIT). Only these pinned jsDelivr assets may be fetched, and
// only by cpuDownload. The GGUF and prompt are used entirely inside workers.
const store = 'orbit-wllama-v1';
const base = 'https://cdn.jsdelivr.net/npm/@wllama/';
const runtime = [store, base + 'wllama@4.1.0/esm/index.js', '39fe66c525981b00933f01f2d974cca051fd408cac27cf00720f8daf0421ac39'];
const fast = [store, base + 'wllama@4.1.0/esm/wasm/wllama.wasm', '4479bbad00e1d88b434c846313ceac3e47b4fb96107e691546e78ea3d99f62f5'];
const fallback = [store, base + 'wllama-compat@4.1.0/wasm/wllama.wasm', '2e2607e958db4acb1938fdda61bced292eefbde8d79bb6e3293db2392be8cd3d'];
const unsupported = 'This browser needs WebAssembly SIMD, exception handling and workers to run GGUF models.';
const missing = 'Download the CPU runtime first.';
const invalid = 'The CPU runtime failed integrity verification. Download it again.';
const badModel = 'Choose a single GGUF chat model up to 2 GiB.';
const loadError = 'Could not load this GGUF model. Try a smaller, compatible chat model.';
const generationError = 'Local generation failed. Try a shorter prompt or another GGUF model.';
const tooLong = 'The local response was cut short. Try a shorter prompt or fewer slides.';

// Tiny binary probes: relaxed swizzle, i8x16.splat + popcnt, try/catch_all.
// The compatibility build uses Asyncify and ordinary SIMD instead of JSPI.
const supports = bytes => globalThis.WebAssembly?.validate?.(new Uint8Array([0,97,115,109,1,0,0,0,...bytes]));
const relaxed = [1,5,1,96,0,1,123,3,2,1,0,10,15,1,13,0,65,0,253,15,65,0,253,15,253,128,2,11];
const compat = !globalThis.WebAssembly?.Suspending || !supports(relaxed);
export const cpuAllAssets = [runtime,fast,fallback];
export const cpuAssets = [runtime,compat ? fallback : fast];
export const cpuBytes = 195370 + (compat ? 16841276 : 10126184);

export function cpuSupported() {
  return !!(globalThis.isSecureContext && globalThis.Worker && globalThis.crypto?.subtle?.digest &&
    globalThis.URL?.createObjectURL && supports([1,5,1,96,0,1,123,3,2,1,0,10,10,1,8,0,65,0,253,15,253,98,11]) &&
    supports([1,4,1,96,0,0,3,2,1,0,10,8,1,6,0,6,64,25,11,11]));
}

let temporary, revision = 0;
export function cpuTemporary() { return !!temporary; }
export function clearCpuMemory() { temporary = undefined; revision++; }

// Presence is enough when opening the model picker. Always check actual bytes
// before execution, even when reusing the browser's persistent cache.
async function cached(url) {
  try { return await caches.match(url,{cacheName:store}); } catch { return undefined; }
}
export async function cpuCached() {
  if (temporary) return true;
  for (const [,url] of cpuAssets) if (!await cached(url)) return false;
  return true;
}

async function verifiedRuntime({signal,onProgress}, download) {
  signal?.throwIfAborted();
  if (!globalThis.isSecureContext) throw Error('Open Orbit over HTTPS or on localhost to use on-device AI.');
  if (!cpuSupported()) throw Error(unsupported);
  if (temporary) return temporary;
  const files = [];
  let loaded = 0;
  const advance = n => {
    loaded += n;
    if (loaded > cpuBytes) throw Error(invalid);
    onProgress?.(loaded / cpuBytes);
    signal?.throwIfAborted();
  };
  onProgress?.(0);
  for (const [,url,expected] of cpuAssets) {
    let response = await cached(url);
    signal?.throwIfAborted();
    const stored = !!response;
    if (!stored && !download) throw Error(missing);
    let bytes;
    try {
      response ??= await fetch(url, {signal,credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',redirect:'error'});
      if (!response.ok) throw Error();
      if (response.body && globalThis.TransformStream) {
        const progress = new TransformStream({
          transform(chunk,stream) { advance(chunk.byteLength); stream.enqueue(chunk); }
        });
        bytes = await new Response(response.body.pipeThrough(progress)).arrayBuffer();
      } else {
        bytes = await response.arrayBuffer();
        advance(bytes.byteLength);
      }
      const hash = new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
      if (Array.from(hash,n => n.toString(16).padStart(2,'0')).join('') !== expected) throw Error(invalid);
    } catch (error) {
      signal?.throwIfAborted();
      if (stored) await caches.open(store).then(cache => cache.delete(url)).catch(() => {});
      if (stored || error.message === invalid) throw Error(invalid);
      throw Error('Could not download the CPU runtime. Check your connection to jsDelivr.');
    }
    files.push(bytes);
    signal?.throwIfAborted();
  }
  return files;
}

// Verify the whole runtime before persisting anything. Opaque file origins,
// private windows and full storage can still use a tab-only runtime.
export async function cpuDownload(controls = {}) {
  const started = revision, {signal,install} = controls;
  signal?.throwIfAborted();
  if (temporary) {
    await install?.();
    return {temporary:true};
  }
  const files = await verifiedRuntime(controls,true);
  // When installing a model and its runtime together, do not persist a
  // runtime for a download that failed or was cancelled.
  await install?.();
  signal?.throwIfAborted();
  const added = [];
  let cache;
  try {
    cache = await caches.open(store);
    for (const [i,[,url]] of cpuAssets.entries()) {
      if (await cache.match(url)) continue;
      signal?.throwIfAborted();
      if (revision !== started) throw new DOMException('Canceled','AbortError');
      await cache.put(url,new Response(files[i],{headers:{'Content-Length':String(files[i].byteLength)}}));
      added.push(url);
    }
    signal?.throwIfAborted();
    if (revision !== started) throw new DOMException('Canceled','AbortError');
  } catch {
    await Promise.allSettled(added.map(url => cache.delete(url)));
    signal?.throwIfAborted();
    if (revision !== started) throw new DOMException('Canceled','AbortError');
    temporary = files;
  }
  return {temporary:!!temporary};
}

// This function is appended to the verified standalone Wllama script. Give
// Wllama a private WASM blob, never a remote URL or access to a model store.
function cpuWorker() {
  const offline = () => Promise.reject(new Error('Offline'));
  let engine;
  self.onmessage = async ({data}) => {
    try {
      if (data.model) {
        // Answer the loader directly in memory. WebKit may deny a fetch of
        // a blob URL in a worker even though the bytes are already local.
        const wasm = 'wllama.wasm';
        self.fetch = url => url === wasm ?
          Promise.resolve(new Response(data.wasm,{headers:{'Content-Type':'application/wasm'}})) : offline();
        // The inner worker receives an already compiled module. No imports
        // or network access are needed, including on a file: origin.
        const objectURL = URL.createObjectURL.bind(URL);
        URL.createObjectURL = blob => objectURL(new Blob(['self.fetch=() => Promise.reject(new Error("Offline"));\n',blob],
          {type:'text/javascript'}));
        // The pinned inner worker has no module imports either. Keep it
        // classic for browsers which reject module workers on file: URLs.
        self.Worker = class extends self.Worker {
          constructor(url) { super(url); }
        };
        const quiet = () => {};
        const logger = {log:quiet,debug:quiet,info:quiet,warn:quiet,error:quiet};
        engine = new Wllama({default:wasm},{suppressNativeLog:true,logger,cacheManager:{},modelManager:{}});
        engine.getWorkerResources = () => ({wasmPath:wasm,compat:data.compat});
        await engine.loadModel([data.model],{
          n_threads:1,n_gpu_layers:0,rpc_workers:0,n_parallel:1,n_ctx:4096,n_batch:256,
          cache_idle_slots:false,reasoning:false,ctx_shift:false
        });
        self.postMessage({ready:true});
        return;
      }
      // Bound short rewrites on slow CPUs. Keep partial text inside the
      // worker so only a completed answer can enter the editor or preview.
      const limit = data.rewriteLength ? Math.max(96,Math.min(650,data.rewriteLength * 2)) : 650;
      let text = '', truncated = false, reported = 0;
      await engine.createChatCompletion({
        messages:[{role:'user',content:data.prompt}],temperature:data.rewriteLength ? 0 : 0.25,cache_prompt:false,
        chat_template_kwargs:{enable_thinking:false},max_tokens:data.schema ? 1200 : limit,
        stream:true,
        onData(chunk) {
          const choice = chunk.choices?.[0];
          if (choice?.finish_reason === 'length') truncated = true;
          text += choice?.delta?.content || '';
          if (text.length && (!reported || text.length >= reported + 32)) {
            reported = text.length;
            self.postMessage({characters:reported});
          }
        },
        ...(data.schema ? {response_format:{type:'json_schema',json_schema:{name:'orbit',strict:true,schema:data.schema}}} : {})
      });
      self.postMessage(truncated ? {tooLong:true} : {text});
    } catch { self.postMessage({failed:true}); }
  };
}

function createWorker(script) {
  // The pinned ESM bundle has no imports and one trailing named export list.
  // Use a classic worker so the portable HTML can start it from an opaque URL.
  const source = new TextDecoder().decode(script).replace(/\nexport \{[^}]*\};\s*$/,'');
  const url = URL.createObjectURL(new Blob(['"use strict";\n',source,'\n;(',cpuWorker.toString(),')();'],{type:'text/javascript'}));
  try { return {worker:new Worker(url),url}; }
  catch { URL.revokeObjectURL(url); throw Error(loadError); }
}

export function cpuRun(file) {
  let worker, url, pending, closed = false;
  function close() {
    closed = true;
    worker?.terminate();
    if (url) URL.revokeObjectURL(url);
    worker = url = undefined;
    pending?.(new DOMException('Canceled','AbortError'));
  }
  return {
    close,
    async send(prompt,{signal,onProgress,onWrite,schema,rewriteLength} = {}) {
      signal?.throwIfAborted();
      if (closed) throw new DOMException('Canceled','AbortError');
      if (typeof prompt !== 'string' || !prompt.trim()) throw Error('Enter a request before drafting.');
      if (!(file instanceof Blob) || file.size < 24 || file.size > 2**31 || await file.slice(0,4).text() !== 'GGUF')
        throw Error(badModel);
      const ready = !!worker;
      const assets = ready ? null : await verifiedRuntime({signal,onProgress:v=>onProgress?.(0.35*v)},false);
      signal?.throwIfAborted();
      if (closed) throw new DOMException('Canceled','AbortError');
      if (!worker) ({worker,url} = createWorker(assets[0]));
      let writing = ready;
      const abort = () => { pending?.(signal.reason); close(); };
      try {
        return await new Promise((resolve,reject) => {
          pending = reject;
          signal?.addEventListener('abort',abort,{once:true});
          const write = () => {
            writing = true;
            onProgress?.(1);
            worker?.postMessage({prompt,schema,rewriteLength});
          };
          worker.onerror = worker.onmessageerror = () => reject(Error(writing ? generationError : loadError));
          worker.onmessage = ({data}) => {
            if (data.ready && !writing) write();
            else if (writing && data.characters) onWrite?.(data.characters);
            else if (data.tooLong) reject(Error(tooLong));
            else if (writing && typeof data.text === 'string' && data.text.trim()) resolve(data.text);
            else reject(Error(writing ? generationError : loadError));
          };
          if (ready) write();
          else worker.postMessage({model:file,wasm:assets[1],compat});
        });
      } catch (error) {
        close();
        throw error;
      } finally {
        pending = undefined;
        signal?.removeEventListener('abort',abort);
      }
    },
  };
}
