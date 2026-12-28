// Model files are separate from the presentation library, the app's offline
// cache and prompt history. An uploaded file stays in this tab unless saved.
const MiB = 1024 ** 2;
const catalog = [
  {id:'smollm', name:'SmolLM2 135M', repo:'bartowski/SmolLM2-135M-Instruct-GGUF', size:110_000_000,
    filename:'SmolLM2-135M-Instruct-Q4_K_M.gguf'},
  {id:'qwen-cpu', name:'Qwen2.5 0.5B', repo:'Qwen/Qwen2.5-0.5B-Instruct-GGUF', size:500_000_000,
    filename:'qwen2.5-0.5b-instruct-q4_k_m.gguf'}
];
export const cpuCatalog = Object.freeze(catalog.map(model => Object.freeze(model)));
const memory = new Map();
const invalid = 'Choose a single GGUF chat model up to 2 GiB.';
const full = 'Not enough space for this model. Remove unused models or open a GGUF file for this tab.';
const storage = 'Browser storage is unavailable. Open a GGUF file for this tab instead.';
const downloadFailed = 'Model download failed. Check access to Hugging Face or open a local GGUF file.';
const corrupt = 'The model file failed verification. No model was installed.';
const busy = 'A model is in use in another tab. Try again when it finishes.';

export async function exclusiveModel(work) {
  let started = false;
  try {
    const locks = globalThis.navigator?.locks;
    if (locks?.request) return await locks.request('orbit.local.models', {ifAvailable:true}, lock => {
      if (!lock) throw Error(busy);
      started = true;
      return work();
    });
  } catch (error) {
    // Some origins expose Web Locks but deny access. Never retry work.
    if (started || error?.name !== 'SecurityError') throw error;
  }
  return work();
}

export async function storageEstimate() {
  try {
    const {usage,quota} = await navigator.storage.estimate();
    if (Number.isFinite(usage) && quota > 0) return {usage,quota,free:Math.max(0,quota-usage)};
  } catch { /* Estimates are optional, e.g. for file: and private browsing. */ }
}

export function checkSpace(estimate, bytes) {
  if (estimate && estimate.free < bytes + 8 * MiB) throw Error(full);
}

// Keep transactions short. A download never writes a partial model. Reading
// inventory only clones Blob handles, never the contents of model weights.
function files(mode, operation, signal) {
  return new Promise((resolve,reject) => {
    signal?.throwIfAborted();
    if (!globalThis.indexedDB) throw Error(storage);
    let blocked = false;
    const open = indexedDB.open('orbitcanvas.infinitezoom.orbit.ai.models',1);
    open.onupgradeneeded = () => open.result.createObjectStore('files',{keyPath:'id'});
    open.onerror = open.onblocked = () => { blocked = true; reject(Error(storage)); };
    open.onsuccess = () => {
      const db = open.result;
      if (blocked) return db.close();
      let tx, request;
      try {
        signal?.throwIfAborted();
        tx = db.transaction('files',mode);
        request = operation(tx.objectStore('files'));
      } catch (e) {
        db.close();
        reject(signal?.aborted ? signal.reason : Error(storage));
        return;
      }
      const abort = () => {
        try { tx.abort(); } catch { /* The transaction has already committed. */ }
      };
      signal?.addEventListener('abort',abort,{once:true});
      const done = () => {
        signal?.removeEventListener('abort',abort);
        db.close();
      };
      tx.oncomplete = () => { done(); resolve(request.result); };
      tx.onabort = () => {
        done();
        reject(signal?.aborted ? signal.reason : Error(tx.error?.name === 'QuotaExceededError' ? full : storage));
      };
    };
  });
}

export async function modelFiles() {
  let saved = [], persistent = true;
  try { saved = await files('readonly', store => store.getAll()); }
  catch { persistent = false; }
  const rows = [...saved,...memory.values()].map(({file,...metadata}) => ({
    ...metadata, size:file.size, temporary:memory.has(metadata.id)
  }));
  return {rows,persistent};
}

export async function getModel(id) {
  const item = memory.get(id) || await files('readonly', store => store.get(id));
  if (!item) throw Error('This model has been removed. Choose another model.');
  return item.file;
}

export async function forgetModel(id) {
  if (memory.delete(id)) return;
  await files('readwrite', store => store.delete(id));
}

export async function checkGguf(file) {
  if (!file || file.size < 24 || file.size > 2 ** 31 || !/\.gguf$/i.test(file.name)) throw Error(invalid);
  checkHeader(await file.slice(0,24).arrayBuffer());
}

function checkHeader(buffer) {
  const bytes = new DataView(buffer);
  if (bytes.getUint32(0,false) !== 0x47475546 || ![2,3].includes(bytes.getUint32(4,true)) ||
      !bytes.getBigUint64(8,true) || !bytes.getBigUint64(16,true)) throw Error(invalid);
}

async function storeFile(row, signal) {
  signal?.throwIfAborted();
  if (row.temporary) memory.set(row.id,row);
  else {
    await files('readwrite',store => store.put(row),signal);
    memory.delete(row.id);
  }
  return row.id;
}

export async function importModel(file,{save = false,signal} = {}) {
  await checkGguf(file);
  // A second selection of the same file replaces its entry. Never store
  // a local path, model name or user file in the prompt history.
  const id = 'file-' + file.size + '-' + file.lastModified + '-' + file.name;
  const {rows,persistent} = await modelFiles();
  const existing = rows.find(row=>row.id === id);
  if (!save && existing && !existing.temporary) return id;
  if (save && !persistent) throw Error(storage);
  if (save) checkSpace(await storageEstimate(),file.size);
  return storeFile({id,name:file.name,file,temporary:!save},signal);
}

// Resolve only a known repository and quantization. Bind the asset to the
// returned commit and LFS SHA-256. Never execute remote model code or use
// a URL supplied by the manifest. No request until the user picks Download.
export function resolveGguf(id,info) {
  const spec = cpuCatalog.find(item => item.id === id);
  const revision = info?.sha;
  if (!spec || typeof revision !== 'string' || !/^[a-f0-9]{40}$/.test(revision) || !Array.isArray(info.siblings)) throw Error(downloadFailed);
  const model = info.siblings.find(file=>typeof file?.rfilename === 'string' && file.rfilename.toLowerCase() === spec.filename.toLowerCase());
  const {size,sha256} = model?.lfs || {};
  if (!Number.isSafeInteger(size) || size < 16 * MiB || size > spec.size ||
      typeof sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(sha256)) throw Error(downloadFailed);
  return {size,sha256,filename:model.rfilename,revision,
    url:'https://huggingface.co/' + spec.repo + '/resolve/' + revision + '/' + model.rfilename};
}

export async function installModel(id,{signal,onProgress}={}) {
  const spec = cpuCatalog.find(item=>item.id === id);
  if (!spec) throw Error(downloadFailed);
  if (!(await modelFiles()).persistent) throw Error(storage);
  checkSpace(await storageEstimate(),spec.size);
  const options = {signal,credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store'};
  let meta, bytes, reader;
  try {
    const response = await fetch('https://huggingface.co/api/models/' + spec.repo + '?blobs=true',options);
    if (!response.ok) throw Error(downloadFailed);
    meta = resolveGguf(id,await response.json());
    checkSpace(await storageEstimate(),meta.size);
    const result = await fetch(meta.url,options);
    if (!result.ok || !result.body) throw Error(downloadFailed);
    let received = 0;
    // Safari can reject a full File.arrayBuffer() read even when the header
    // is readable. Fill the bounded checksum buffer directly from the stream.
    reader = result.body.getReader();
    bytes = new Uint8Array(meta.size);
    for (;;) {
      signal?.throwIfAborted();
      const {done,value} = await reader.read();
      if (done) break;
      if (received + value.byteLength > meta.size) throw Error(corrupt);
      bytes.set(value,received);
      received += value.byteLength;
      onProgress?.(0.9 * received / meta.size);
    }
    if (received !== meta.size) throw Error(corrupt);
  } catch (e) {
    reader?.cancel().catch(()=>{});
    signal?.throwIfAborted();
    throw Error([full,corrupt].includes(e.message) ? e.message : downloadFailed);
  }
  signal?.throwIfAborted();
  checkHeader(bytes.buffer);
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
  signal?.throwIfAborted();
  if (Array.from(hash,n=>n.toString(16).padStart(2,'0')).join('') !== meta.sha256) throw Error(corrupt);
  const file = new File([bytes],meta.filename,{type:'application/octet-stream'});
  onProgress?.(1);
  return storeFile({id,name:spec.name,file,revision:meta.revision,sha256:meta.sha256},signal);
}
