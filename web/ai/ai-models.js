import { t,language } from '../i18n/index.js';
import { deviceAvailability } from './ai-device.js';
import { gpuAvailability,gpuStorage,gpuDownload,removeGpu } from './ai-webgpu.js';
import { cpuAssets,cpuSupported,cpuBytes,cpuCached,cpuDownload,cpuTemporary,clearCpuMemory } from './ai-cpu.js';
import { cpuCatalog,storageEstimate,modelFiles,importModel,forgetModel,installModel } from './ai-model-files.js';

export const localPanel = `
  <div id="ai-device">
    <div id="ai-engine-row">
      <label for="ai-engine">Local model</label>
      <select id="ai-engine" aria-describedby="ai-runtime-kind ai-support" disabled></select>
    </div>
    <div id="ai-runtime-row" hidden>
      <strong id="ai-runtime-kind"></strong>
      <button type="button" class="ai-link" id="ai-remove-model" hidden></button>
    </div>
    <p id="ai-support" role="status">Checking this browser…</p>
    <details id="ai-model-manager">
      <summary>Models &amp; storage</summary>
      <p id="ai-model-space"></p>
      <div id="ai-local-model-list"></div>
      <div id="ai-import-gguf">
        <button type="button" class="secondary-button" id="ai-choose-gguf">Open GGUF file</button>
        <input type="file" id="ai-gguf" accept=".gguf" hidden>
        <label><input type="checkbox" id="ai-store-gguf"> Keep a copy in this browser</label>
        <p>Use a trusted chat model up to 2 GiB. Without a saved copy, reopen the file after reloading.</p>
      </div>
      <div id="ai-local-servers" class="ai-line">
        <strong>Local server</strong>
        <button type="button" class="ai-link" data-server="ollama">Ollama</button>
        <button type="button" class="ai-link" data-server="lmstudio">LM Studio</button>
      </div>
      <details id="ai-local-help">
        <summary>Local model requirements</summary>
        <p id="ai-resources"></p>
        <p><strong>CPU · WebAssembly</strong> <span id="ai-cpu-reason"></span></p>
        <p><strong>Qwen · WebGPU</strong> <span id="ai-gpu-reason"></span></p>
        <p id="ai-gpu-values" dir="ltr"></p>
        <p><strong>Gemini Nano · Chrome</strong> <span id="ai-native-reason"></span></p>
        <p>In Create slides, choose “Paste outline · Offline” to work without an account.</p>
      </details>
      <p>Model downloads contact the listed hosts without your prompt. Your text stays on this device. No automatic cloud fallback.</p>
    </details>
  </div>`;

function size(bytes) {
  const number = new Intl.NumberFormat(language,{maximumFractionDigits:1});
  if (bytes >= 1e9) return number.format(bytes/1e9) + ' GB';
  if (bytes >= 1e6) return number.format(bytes/1e6) + ' MB';
  if (bytes >= 1e3) return number.format(bytes/1e3) + ' kB';
  return bytes + ' B';
}
const usable = choice => choice && choice.state !== 'unavailable';
let preferred; // Tab only. Never persist local file names or hardware details.

export function chooseLocal(choices, wanted, outputLanguage = 'en', ram) {
  if (usable(choices[wanted])) return wanted;
  const cpu = outputLanguage !== 'en' && !(ram && ram <= 2) ? 'qwen-cpu' : 'smollm';
  const ids = [cpu,...Object.keys(choices)];
  return ['native','gpu',...ids].find(id=>choices[id]?.state === 'ready') ||
    ids.find(id=>usable(choices[id]) && choices[id].file) ||
    ['gpu','native',...ids].find(id=>usable(choices[id])) || cpu;
}

async function runtimeFiles() {
  const entries = [];
  if (!globalThis.caches) return entries;
  const live = new Set(cpuAssets.map(([,url])=>url));
  for (const name of await caches.keys()) {
    if (!/^orbit-wllama-v\d+$/.test(name)) continue;
    const cache = await caches.open(name);
    for (const request of await cache.keys()) {
      const response = await cache.match(request);
      if (!response) continue;
      const bytes = Number(response.headers.get('Content-Length')) || (await response.blob()).size;
      entries.push({name,cache,request,bytes,old:name !== cpuAssets[0][0] || !live.has(request.url)});
    }
  }
  return entries;
}

async function clearRuntime(oldOnly = false) {
  if (!oldOnly) clearCpuMemory();
  for (const entry of await runtimeFiles()) {
    if (!oldOnly || entry.old) await entry.cache.delete(entry.request);
  }
}

// Loading the picker is entirely local. Cache inspection is deferred to the
// expanded manager so old, large model shards never delay the first paint.
export function setupModels(el,{refresh,manage,recheck}) {
  const select = el('engine'), manager = el('model-manager'), remove = el('remove-model');
  let serial = 0, scan = 0, choices = {}, files = [], runtimeReady = false, estimate;
  const selected = () => choices[select.value];
  const cpuError = () => !globalThis.isSecureContext ? 'Open Orbit over HTTPS or on localhost to use on-device AI.'
    : 'This browser needs WebAssembly SIMD, exception handling and workers to run GGUF models.';
  const runtimeText = () => t('CPU runtime · {0} from jsDelivr',size(cpuBytes));
  function describe(choice) {
    if (choice.message) return t(choice.message);
    if (!choice.file) return t('About {0} from Hugging Face',size(choice.size)) +
      (runtimeReady ? '' : ' · ' + runtimeText());
    return runtimeReady ? t('Ready offline') + ' · ' + size(choice.size) : runtimeText();
  }
  function showChoice() {
    const choice = selected();
    const support = el('support');
    el('runtime-row').hidden = !usable(choice);
    el('runtime-kind').textContent = !usable(choice) ? '' :
      choice.kind === 'cpu' ? t('Browser · CPU · WebAssembly') :
      choice.kind === 'gpu' ? t('Browser · GPU · WebGPU') :
      t('Chrome · Gemini Nano · Hardware managed by Chrome');
    remove.hidden = !choice?.file && !(choice?.kind === 'gpu' && choice.state === 'ready');
    remove.textContent = t(choice?.file?.temporary ? 'Close file' : 'Delete model');
    const prefix = !usable(choice) ? (choice && cpuSupported() ? '' : t('Local AI is unavailable in this browser on this device.')) :
      choice.kind === 'cpu' && !usable(choices.gpu) && !usable(choices.native) ? t('CPU mode without WebGPU.') : '';
    const scope = choice?.kind === 'native' ? t('Managed by your browser. Orbit cannot measure or remove this model.') :
      choice?.file?.temporary ? '· ' + t('This tab only') : '';
    const ram = navigator.deviceMemory;
    const large = choice?.kind === 'cpu' && (choice.size >= 1024**3 || (ram && choice.size * 3 > ram * 1024**3));
    support.textContent = !choice ? t('Checking this browser…') :
      [prefix,describe(choice),scope,large && t('This model may exceed available memory. Try a smaller model first.')].filter(Boolean).join(' ');
    support.classList.toggle('unavailable',!!choice && !usable(choice));
    for (const button of el('local-model-list').querySelectorAll('[data-select-model]')) {
      const active = button.dataset.selectModel === select.value;
      button.textContent = t(active ? 'Selected' : 'Use');
      button.disabled = active;
    }
  }
  async function check(outputLanguage) {
    const token = ++serial;
    choices = {};
    select.disabled = true;
    showChoice();
    refresh();
    const [native,gpu,inventory,ready,space] = await Promise.all([
      outputLanguage ? deviceAvailability(outputLanguage) : {state:'unavailable',message:'Choose another model for this language.'},
      gpuAvailability(),modelFiles(),cpuCached(),storageEstimate()
    ]);
    if (token !== serial || !select.isConnected) return;
    estimate = space;
    files = inventory.rows;
    runtimeReady = ready;
    const cpu = cpuSupported();
    choices = {
      native:{...native,kind:'native',name:'Gemini Nano',label:'Gemini Nano · Chrome'},
      gpu:{...gpu,kind:'gpu',name:'Qwen',label:'Qwen2.5 0.5B · WebGPU'}
    };
    for (const item of [...cpuCatalog,...files.filter(row=>!cpuCatalog.some(model=>model.id===row.id))]) {
      const file = files.find(row=>row.id === item.id);
      const message = !cpu ? cpuError() :
        !file && !inventory.persistent ? 'Browser storage is unavailable. Open a GGUF file for this tab instead.' :
        !file && estimate && estimate.free < item.size + (ready ? 0 : cpuBytes) + 8*1024**2 ?
          'Not enough space for this model. Remove unused models or open a GGUF file for this tab.' : '';
      choices[item.id] = {kind:'cpu',name:item.name,label:item.name + ' · CPU',message,file,
        size:file?.size || item.size,state:message ? 'unavailable' : file && ready ? 'ready' : 'download'};
    }
    const current = chooseLocal(choices,preferred,outputLanguage,navigator.deviceMemory);
    select.replaceChildren(...Object.entries(choices).map(([id,choice])=>{
      const option = new Option(choice.label + (usable(choice) ? '' : ' · ' + t('Unavailable')),id);
      option.disabled = !usable(choice);
      return option;
    }));
    select.value = current;
    select.disabled = !usable(selected());
    el('choose-gguf').disabled = !cpu;
    el('store-gguf').disabled = !cpu || !inventory.persistent;
    if (!inventory.persistent) el('store-gguf').checked = false;
    el('cpu-reason').textContent = cpu ? t('Choose a small chat model on devices with limited memory. CPU generation can be slow.') : t(cpuError());
    el('gpu-reason').textContent = t(gpu.message);
    el('native-reason').textContent = t(native.message) + ' ' + t('Managed by your browser. Orbit cannot measure or remove this model.');
    const d = gpu.diagnostics;
    el('gpu-values').textContent = d ? [
      'shader-f16 ' + (d.shaderF16 ? '✓' : '×'),
      t('Workgroup') + ' ' + (d.workgroupBytes == null ? '?' : d.workgroupBytes/1024) + ' / 32 KiB',
      t('Storage buffers') + ' ' + (d.storageBuffers ?? '?') + ' / 10',
      t('Buffer') + ' ' + (d.maxBufferSize == null ? '?' : Math.floor(d.maxBufferSize/1024**2)) + ' / 256 MiB',
      t('Binding') + ' ' + (d.maxStorageBufferBindingSize == null ? '?' : Math.floor(d.maxStorageBufferBindingSize/1024**2)) + ' / 128 MiB'
    ].join(' · ') : '';
    el('resources').textContent = [
      navigator.deviceMemory ? t('Reported RAM · about {0} GB',navigator.deviceMemory) : '',
      navigator.hardwareConcurrency ? t('Logical processors · {0}',navigator.hardwareConcurrency) : '',
      t('WebGPU Qwen needs about 945 MB of GPU memory.')
    ].filter(Boolean).join(' · ');
    showChoice();
    refresh();
    if (manager.open) inventoryList();
  }

  function choose(id) {
    if (!usable(choices[id])) return;
    select.value = preferred = id;
    showChoice();
    refresh();
  }
  select.addEventListener('change',()=>choose(select.value));

  function download(id) {
    const model = choices[id];
    if (!usable(model) || model.state !== 'download' || model.kind === 'native') return;
    const source = describe(model);
    if (!confirm(t('Download {0}?',model.file ? t('CPU runtime') : model.label) + '\n\n' + source + '\n' +
        t('No prompt will be sent. Review the model before generating.'))) return;
    manage(async ({signal,onProgress}) => {
      if (id === 'gpu') await gpuDownload({signal,onProgress});
      else {
        const part = runtimeReady ? 0 : model.file ? 1 : cpuBytes / (cpuBytes + model.size);
        const install = model.file ? undefined :
          () => installModel(id,{signal,onProgress:value=>onProgress(part+(1-part)*value)});
        if (runtimeReady) await install?.();
        else await cpuDownload({signal,install,onProgress:value=>onProgress(part*value)});
      }
      preferred = id;
    },'Model ready. Review your input before generating.');
  }
  el('choose-gguf').onclick = () => el('gguf').click();
  el('gguf').onchange = e => {
    e.stopPropagation();
    const file = e.target.files[0], save = el('store-gguf').checked;
    e.target.value = '';
    if (file) manage(async ({signal}) => { preferred = await importModel(file,{save,signal}); },
      save ? 'Model saved in this browser.' : 'Model opened for this tab.');
  };

  function row(title,information) {
    const item = document.createElement('div'), label = document.createElement('div');
    const heading = document.createElement('b'), note = document.createElement('small');
    heading.textContent = title;
    note.textContent = information;
    label.append(heading,note);
    item.append(label);
    el('local-model-list').append(item);
    return item;
  }
  function action(item,label,click) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'ai-link';
    button.textContent = t(label);
    button.onclick = click;
    item.append(button);
    return button;
  }
  function removeModel(key) {
    const model = choices[key];
    if (!model || (!model.file && key !== 'gpu')) return;
    const question = model.file?.temporary ?
      t('Close {0} in this tab? The original file will stay intact.',model.name) :
      t('Delete {0} from this browser? Your presentations and original files will stay intact.',model.label);
    if (!confirm(question)) return;
    manage(async () => {
      if (key === 'gpu') await removeGpu({currentOnly:true});
      else await forgetModel(key);
      if (preferred === key) preferred = undefined;
    },'Model storage updated.');
  }
  remove.onclick = () => removeModel(select.value);

  async function inventoryList() {
    if (!manager.open || !selected()) return;
    const id = ++scan;
    const [gpu,entries] = await Promise.all([gpuStorage().catch(()=>null),runtimeFiles().catch(()=>null)]);
    if (scan !== id || !manager.open || !selected()) return;
    const runtimeSize = entries?.reduce((sum,item)=>sum+item.bytes,0) || 0;
    const used = files.reduce((sum,file)=>sum+(file.temporary ? 0 : file.size),0) +
      (gpu?.bytes || 0) + (gpu?.obsoleteBytes || 0) + runtimeSize;
    el('model-space').textContent = [
      t('Stored by Orbit AI · {0}',size(used)),
      estimate && t('Estimated space available · {0}',size(estimate.free)),
      (!gpu || !entries) && t('Some cache sizes are unavailable.')
    ].filter(Boolean).join(' · ');
    el('local-model-list').replaceChildren();
    for (const [key,model] of Object.entries(choices)) {
      const stored = key === 'gpu' && gpu?.count ? size(gpu.bytes) + (gpu.partial ? ' · ' + t('Incomplete') : '') :
        model.file ? size(model.file.size) + ' · ' + t(model.file.temporary ? 'This tab only' : 'Saved locally') : '';
      const info = key === 'native' ? t('Managed by your browser. Orbit cannot measure or remove this model.') :
        key === 'gpu' ? t('About 297 MB · jsDelivr, GitHub and Hugging Face') :
        key === 'smollm' ? t('Smallest download · Best for short English text') :
        key === 'qwen-cpu' ? t('Larger model · Multilingual text') : '';
      const item = row(model.label,[stored,info,!stored && key !== 'gpu' && key !== 'native' ? describe(model) :
        t(usable(model) ? model.state === 'ready' ? 'Ready offline' : 'Download required' : model.message)].filter(Boolean).join(' · '));
      if (usable(model)) {
        const pick = action(item,'Use',()=>{ choose(key); select.focus(); });
        pick.dataset.selectModel = key;
        if (key !== 'native' && model.state === 'download') action(item,model.file ? 'Download runtime' : 'Download',()=>download(key));
      }
      if (model.file || (key === 'gpu' && gpu?.count)) {
        const temporary = model.file?.temporary;
        const button = action(item,temporary ? 'Close file' : 'Remove',()=>removeModel(key));
        button.setAttribute('aria-label',temporary ? t('Close file') + ' · ' + model.name : t('Remove {0}',model.label));
      }
    }
    if (runtimeSize || cpuTemporary()) {
      const item = row(t('CPU runtime'),[runtimeSize && size(runtimeSize),cpuTemporary() && size(cpuBytes) + ' · ' + t('This tab only'),
        t('Shared by GGUF models. Removing it requires a new download before use.')].filter(Boolean).join(' · '));
      action(item,'Remove',()=>{
        if (confirm(t('Remove {0} from Orbit? Your presentations and original files will stay intact.',t('CPU runtime'))))
          manage(()=>clearRuntime(),'Model storage updated.');
      }).setAttribute('aria-label',t('Remove {0}',t('CPU runtime')));
    }
    const orphaned = entries?.filter(entry=>entry.old || !files.length || !runtimeReady).reduce((sum,e)=>sum+e.bytes,0) || 0;
    if (orphaned || gpu?.obsoleteCount || gpu?.partial) {
      const reclaim = orphaned + (gpu?.obsoleteBytes || 0) + (gpu?.partial ? gpu.bytes : 0);
      const item = row(t('Unused or incomplete files'),size(reclaim));
      action(item,'Clean up',()=>{
        if (confirm(t('Remove incomplete downloads and unused model files?')))
          manage(async ()=>{
            // Re-evaluate the live inventory under the lock in case another
            // tab finished installing a model while this panel was open.
            if (gpu) await removeGpu({obsoleteOnly:!(await gpuStorage()).partial});
            if (entries) {
              const {rows,persistent} = await modelFiles();
              const keep = !persistent || (rows.length > 0 && await cpuCached());
              await clearRuntime(keep);
            }
          },'Model storage updated.');
      });
    }
    showChoice();
  }
  manager.ontoggle = () => { if (manager.open && selected()) recheck(); };
  return {check,selected,download:()=>download(select.value)};
}
