import { t, language } from '../i18n/index.js';
import { cloudModels, CLOUD_MODEL_ID, CLOUD_LIMIT, routerBase } from './ai-cloud.js';
import { validateCustom, localServers, listLocalModels, ollamaStatus, deleteOllamaModel } from './ai-custom.js';

// The key is bound to the exact endpoint and model confirmed by the author.
// Never prefill it into a later form, even when changing only the model.
let connection, selected = CLOUD_MODEL_ID, catalogue;
if (typeof window !== 'undefined') window.addEventListener('pagehide', () => { connection = null; });
const presets = {
  openai: ['https://api.openai.com/v1', 'gpt-4.1-mini'],
  openrouter: [routerBase, CLOUD_MODEL_ID],
  ollama: [localServers.ollama, ''],
  lmstudio: [localServers.lmstudio, ''],
  other: ['', ''],
};
export const modelPicker = `
  <details id="ai-model-options">
    <summary>Text model <span id="ai-model-name" dir="auto"></span></summary>
    <div id="ai-picker">
      <div class="ai-line">
        <label for="ai-router-model">Model ID</label>
        <button id="ai-browse" class="ai-link" aria-expanded="false" aria-controls="ai-catalogue">Browse models</button>
      </div>
      <input id="ai-router-model" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="160" placeholder="provider/model">
      <p id="ai-price"></p>
      <div id="ai-catalogue" hidden>
        <input id="ai-search" type="search" aria-label="Search OpenRouter models" placeholder="Search by model or provider" autocomplete="off">
        <p role="status" id="ai-model-status"></p><div id="ai-model-list"></div>
      </div>
    </div>
  </details>`;
export const customPanel = `
  <div id="ai-custom" hidden>
    <div id="ai-api-runtime">
      <div class="ai-runtime-line">
        <strong id="ai-api-kind"></strong>
        <button type="button" class="ai-link" id="ai-check-hardware" hidden>Check CPU/GPU</button>
      </div>
      <p id="ai-api-hardware" role="status"></p>
    </div>
    <div id="ai-custom-form">
      <div class="ai-provider-row">
        <label>Service<select id="ai-service">
          <option value="openai">OpenAI</option><option value="openrouter">OpenRouter</option>
          <option value="ollama">Ollama</option>
          <option value="lmstudio">LM Studio</option><option value="other">Other compatible API</option>
        </select></label>
        <label id="ai-manual-model">Model ID<input type="text" id="ai-custom-model" placeholder="Installed model ID" maxlength="256" spellcheck="false" autocomplete="off" autocapitalize="off"></label>
        <label id="ai-server-choice" hidden>Server model<select id="ai-server-models"></select></label>
      </div>
      <div id="ai-server-lookup" hidden>
        <div class="ai-runtime-line">
          <button type="button" class="ai-link" id="ai-find-models" aria-controls="ai-server-choice" aria-describedby="ai-server-status">Find models</button>
          <button type="button" class="ai-link" id="ai-delete-ollama" hidden>Delete from Ollama</button>
        </div>
        <p id="ai-server-status" role="status"></p>
      </div>
      <label class="ai-address">API base URL<input type="url" id="ai-url" placeholder="https://example.com/v1" maxlength="512" spellcheck="false" autocomplete="off"></label>
      <label>API key <span id="ai-key-hint"></span><input id="ai-key" type="password" maxlength="4096" autocomplete="new-password" spellcheck="false" aria-describedby="ai-trust" data-1p-ignore data-lpignore="true"></label>
      <p id="ai-trust"></p>
    </div>
    <div id="ai-configured" hidden><div class="ai-line"><strong id="ai-host"></strong>
      <button class="secondary-button" id="ai-forget">Forget connection</button>
    </div><div class="ai-runtime-line">
      <p id="ai-remote-model"></p>
      <button type="button" class="ai-link" id="ai-delete-current" hidden>Delete from Ollama</button>
    </div></div>
    <p id="ai-api-note"></p>
  </div>`;

function memoryStatus(entry) {
  if (!entry) return t('Model not loaded in Ollama. Generate text, then check again.');
  const {size,vram} = entry;
  if (!size || vram === null || vram > size) return t('Model loaded. Ollama did not report CPU or GPU memory.');
  const memory = vram === 0 ? t('CPU memory') : vram === size ? t('GPU memory') : t('CPU and GPU memory');
  const mb = bytes => new Intl.NumberFormat(language,{maximumFractionDigits:1}).format(bytes/1e6) + ' MB';
  return t('Ollama reports {0}. Memory use can differ from processor usage.',memory) + ' ' +
    t('GPU memory · {0} of {1}',mb(vram),mb(size));
}

export function setupProviders(el, dialog, refresh, error) {
  const field = el('router-model'), browse = el('browse');
  field.value = selected;
  let controller;
  function showPrice() {
    el('model-name').textContent = field.value.trim() || t('Choose a model');
    const found = catalogue?.find(item => item.id === field.value.trim());
    el('price').textContent = found ? found.price : t('Enter a model ID or browse the public list. Only text models that allow private routing can respond.');
  }
  field.oninput = () => { error(''); showPrice(); };
  function hideList() {
    controller?.abort();
    controller = null;
    browse.setAttribute('aria-expanded','false');
    browse.textContent = t('Browse models');
    el('catalogue').hidden = true;
    el('model-list').replaceChildren();
  }
  el('model-options').ontoggle = () => {
    if (!el('model-options').open) hideList();
  };
  function showList() {
    const q = el('search').value.toLowerCase().trim();
    const matches = (catalogue || []).filter(item => (item.name + ' ' + item.id).toLowerCase().includes(q));
    const status = el('model-status');
    status.textContent = matches.length > 40 ? (t('Showing 40 of') + ' ') + matches.length + t('. Type to narrow the list.') :
      matches.length ? matches.length + (' ' + t('matching models')) : t('No matches. Try a different name or paste the ID above.');
    el('model-list').replaceChildren(...matches.slice(0,40).map(item => {
      const row = document.createElement('button');
      const detail = document.createElement('small');
      row.textContent = item.name;
      detail.textContent = item.id + (item.price ? ' · ' + item.price : '');
      row.append(detail);
      row.onclick = () => {
        selected = field.value = item.id;
        hideList();
        showPrice();
        field.focus();
      };
      return row;
    }));
  }
  browse.onclick = async () => {
    if (!el('catalogue').hidden) return hideList();
    const job = controller = new AbortController();
    browse.setAttribute('aria-expanded','true');
    browse.textContent = t('Close list');
    el('catalogue').hidden = false;
    el('search').value = '';
    el('search').disabled = true;
    el('model-status').textContent = t('Loading model names from OpenRouter…');
    try {
      const items = catalogue || await cloudModels({signal:job.signal});
      if (job.signal.aborted) return;
      catalogue = items;
      showList();
      showPrice();
      el('search').disabled = false;
      el('search').focus();
    } catch {
      if (!job.signal.aborted) el('model-status').textContent = t('Model list unavailable. Enter an ID above or close and retry.');
    }
  };
  el('search').oninput = showList;
  showPrice();
  const url = el('url'), key = el('key'), service = el('service'), model = el('custom-model');
  const find = el('find-models'), list = el('server-models'), status = el('server-status');
  const hardware = el('api-hardware'), check = el('check-hardware'), remove = el('delete-ollama');
  let lookup, installed, checking, deleting = false;
  const selectedID = () => connection?.model ?? (el('server-choice').hidden ? model.value.trim() : list.value);
  function runtime() {
    checking?.abort();
    checking = null;
    const base = connection?.baseURL ?? url.value;
    const preset = connection ? connection.localPreset : service.value;
    const ollama = preset === 'ollama' && base === localServers.ollama;
    const studio = preset === 'lmstudio' && base === localServers.lmstudio;
    const id = selectedID();
    el('api-kind').textContent = ollama ? t('Ollama · Local API') : studio ? t('LM Studio · Local API') :
      preset === 'openai' || preset === 'openrouter' || connection?.routerPreset || base === presets.openai[0] ?
        t('Cloud API') : t('Custom API');
    hardware.textContent = ollama ? t('Ollama chooses CPU or GPU. Check memory for a loaded model.') :
      studio ? t('LM Studio controls CPU and GPU use. Delete models in LM Studio.') :
      t('The API provider manages CPU, GPU and model storage.');
    el('api-note').textContent = ollama && connection && !connection.listed ?
      t('To delete a model, choose Forget connection, then Find models. Disconnecting alone keeps your model.') : ollama || studio ?
      t('The API is on this computer. Check that the selected model runs locally. The server may also offer cloud models.') :
      t('The server must allow requests from this site and support Chat Completions. Provider rates may apply.');
    check.hidden = !ollama || !id;
    check.disabled = false;
    remove.hidden = !ollama || !!connection || !installed?.includes(id) || el('server-choice').hidden;
    el('delete-current').hidden = !ollama || !connection?.listed;
  }
  check.onclick = async () => {
    if (check.hidden || checking || deleting) return;
    const id = selectedID(), job = checking = new AbortController();
    check.disabled = true;
    hardware.textContent = t('Checking the local server…');
    try {
      const loaded = await ollamaStatus(connection?.baseURL ?? url.value,{signal:job.signal});
      if (!job.signal.aborted) hardware.textContent = memoryStatus(loaded.get(id));
    } catch (reason) {
      if (!job.signal.aborted) hardware.textContent = t(reason.message);
    } finally {
      if (checking === job) { checking = null; check.disabled = false; }
    }
  };
  list.onchange = model.oninput = runtime;
  function manualModel() {
    lookup?.abort();
    lookup = null;
    installed = null;
    find.disabled = false;
    find.textContent = t('Find models');
    status.textContent = t('Checks the local server for model names without sending a prompt or API key.');
    el('server-choice').hidden = true;
    list.replaceChildren();
    el('manual-model').hidden = false;
    runtime();
  }
  remove.onclick = el('delete-current').onclick = async event => {
    const active = connection;
    const id = active?.model ?? list.value;
    const base = active?.baseURL ?? url.value;
    if (deleting || event.currentTarget.hidden || base !== localServers.ollama) return;
    if (active ? active.localPreset !== 'ollama' || !active.listed :
        service.value !== 'ollama' || !installed?.includes(id)) return;
    if (!window.confirm(t('Delete “{0}” from Ollama on this computer? All apps using this installation will lose access. You will need to download or restore the model to use it again.',id))) return;
    deleting = true;
    error('');
    el('status').textContent = t('Deleting model from Ollama…');
    refresh();
    try {
      // Recheck the confirmed connection against the live inventory. Keep
      // only its selected ID across dialogs, never the entire server list.
      const models = active ? await listLocalModels(base) : installed;
      if (connection !== active || selectedID() !== id) return;
      await deleteOllamaModel(base,id,{models,confirmedModel:id});
      connection = null;
      service.value = 'ollama';
      reset();
      update();
      status.textContent = t('Deleted “{0}” from Ollama.',id);
    } catch (reason) {
      if (active) error(t(reason.message));
      else { manualModel(); status.textContent = t(reason.message); }
    } finally {
      deleting = false;
      el('status').textContent = '';
      refresh();
      if (dialog.open) (connection ? el('delete-current') : find).focus();
    }
  };
  find.onclick = async () => {
    if (!el('server-choice').hidden) {
      manualModel();
      model.focus();
      return;
    }
    const base = localServers[service.value];
    if (!base || url.value !== base || connection || lookup) return;
    const job = lookup = new AbortController();
    error('');
    find.disabled = true;
    status.textContent = t('Checking the local server…');
    try {
      const ids = await listLocalModels(base,{signal:job.signal});
      if (job.signal.aborted) return;
      installed = ids;
      const placeholder = new Option(t('Choose a model'),'');
      placeholder.disabled = true;
      list.replaceChildren(placeholder,...ids.map(id=>new Option(id,id)));
      const typed = model.value.trim();
      list.value = ids.includes(typed) ? typed : !typed && ids.length === 1 ? ids[0] : '';
      el('manual-model').hidden = true;
      el('server-choice').hidden = false;
      find.textContent = t('Enter ID manually');
      status.textContent = t('Server reached. Check the model before confirming.');
      runtime();
      list.focus();
    } catch (reason) {
      if (!job.signal.aborted) status.textContent = t(reason.message);
    } finally {
      if (lookup === job) { lookup = null; find.disabled = false; }
    }
  };
  function trust() {
    let endpoint;
    try { endpoint = new URL(url.value); } catch { /* Not yet a valid URL. */ }
    const router = endpoint?.href.replace(/\/$/, '') === routerBase;
    key.required = router || endpoint?.hostname === 'api.openai.com';
    el('key-hint').textContent = t(key.required ? '(required)' : '(optional)');
    if (Object.hasOwn(localServers,service.value)) {
      el('trust').textContent = t('Leave the key blank unless your local server requires one.');
      return;
    }
    if (router) {
      el('trust').textContent = (t('Use a restricted key. Orbit keeps it in this tab only. When you generate, OpenRouter receives your key and routes your prompt to the model provider.') + ' ') +
        t('Your key’s limits apply. Orbit’s $') + CLOUD_LIMIT + (' ' + t('cap and one-hour expiry do not apply.'));
      return;
    }
    el('trust').textContent = (t('Use a temporary, restricted key on a trusted copy of Orbit.') + ' ') +
      (endpoint ? (t('Only') + ' ') + endpoint.origin + (' ' + t('will receive your key and prompt when you generate.')) : t('Enter a trusted endpoint. Use HTTPS or a local server.'));
  }
  function reset() {
    const preset = presets[service.value];
    el('server-lookup').hidden = !Object.hasOwn(localServers,service.value);
    url.value = preset[0];
    url.readOnly = service.value !== 'other';
    model.value = preset[1];
    key.value = '';
    manualModel();
    trust();
  }
  function update() {
    el('configured').hidden = !connection;
    el('custom-form').hidden = !!connection;
    el('host').textContent = connection?.baseURL || '';
    el('remote-model').textContent = connection ? connection.model + (' ' + t('· This tab only')) +
      (connection.baseURL === routerBase ? (' ' + t('· Your key’s limits apply')) : '') : '';
  }
  reset();
  update();
  service.onchange = reset;
  url.oninput = () => { key.value = ''; manualModel(); trust(); };
  function confirm() {
    if (connection || deleting) return;
    try {
      const id = el('server-choice').hidden ? model.value.trim() : list.value;
      connection = validateCustom({baseURL:url.value.trim(),model:id,key:key.value.trim()});
      if (service.value === 'openrouter') connection.routerPreset = true;
      if (Object.hasOwn(localServers,service.value) && connection.baseURL === localServers[service.value]) {
        connection.localPreset = service.value;
        connection.listed = !!installed?.includes(id);
      }
      manualModel();
      model.value = connection.model;
      key.value = '';
      update();
      error('');
      refresh();
      el('text').focus();
    } catch (reason) { error(t(reason.message)); }
  }
  el('forget').onclick = () => {
    if (connection?.localPreset) service.value = connection.localPreset;
    connection = null;
    reset();
    update();
    refresh();
    error('');
    service.focus();
  };
  function clearForm() { key.value = ''; hideList(); manualModel(); }
  dialog.addEventListener('close', clearForm);
  return {
    clearForm,
    deleting: () => deleting,
    connection: () => connection,
    confirm,
    useRouterKey() {
      if (connection) return;
      service.value = 'openrouter';
      reset();
      model.value = field.value.trim() || CLOUD_MODEL_ID;
      key.focus();
    },
    model() {
      const model = field.value.trim();
      if (!model || /\s/.test(model)) {
        el('model-options').open = true;
        throw Error(t('Enter an OpenRouter model ID or choose one from the list.'));
      }
      return selected = model;
    },
  };
}
