import { t } from '../i18n/index.js';
import { cloudModels, CLOUD_MODEL_ID, CLOUD_LIMIT, routerBase } from './ai-cloud.js';
import { validateCustom } from './ai-custom.js';

// The key is bound to the exact endpoint and model confirmed by the author.
// Never prefill it into a later form, even when changing only the model.
let connection, selected = CLOUD_MODEL_ID, catalogue;
if (typeof window !== 'undefined') window.addEventListener('pagehide', () => { connection = null; });
const presets = {
  openai: ['https://api.openai.com/v1', 'gpt-4.1-mini'],
  openrouter: [routerBase, CLOUD_MODEL_ID],
  ollama: ['http://localhost:11434/v1', 'llama3.2'],
  lmstudio: ['http://localhost:1234/v1', ''],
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
    <div id="ai-custom-form">
      <div class="ai-provider-row">
        <label>Service<select id="ai-service">
          <option value="openai">OpenAI</option><option value="openrouter">OpenRouter</option>
          <option value="ollama">Ollama</option>
          <option value="lmstudio">LM Studio</option><option value="other">Other compatible API</option>
        </select></label>
        <label>Model ID<input type="text" id="ai-custom-model" placeholder="Installed model ID" maxlength="160" spellcheck="false" autocomplete="off" autocapitalize="off"></label>
      </div>
      <label class="ai-address">API base URL<input type="url" id="ai-url" placeholder="https://example.com/v1" maxlength="512" spellcheck="false" autocomplete="off"></label>
      <label>API key <span id="ai-key-hint"></span><input id="ai-key" type="password" maxlength="4096" autocomplete="new-password" spellcheck="false" aria-describedby="ai-trust" data-1p-ignore data-lpignore="true"></label>
      <p id="ai-trust"></p>
    </div>
    <div id="ai-configured" hidden><div class="ai-line"><strong id="ai-host"></strong>
      <button class="secondary-button" id="ai-forget">Forget connection</button>
    </div><p id="ai-remote-model"></p></div>
    <p>The server must allow requests from this site and support Chat Completions. Provider rates may apply.</p>
  </div>`;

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
  function trust() {
    let endpoint;
    try { endpoint = new URL(url.value); } catch { /* Not yet a valid URL. */ }
    const router = endpoint?.href.replace(/\/$/, '') === routerBase;
    key.required = router || endpoint?.hostname === 'api.openai.com';
    el('key-hint').textContent = key.required ? '(required)' : '(optional)';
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
    url.value = preset[0];
    url.readOnly = service.value !== 'other';
    model.value = preset[1];
    key.value = '';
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
  url.oninput = () => { key.value = ''; trust(); };
  function confirm() {
    if (connection) return;
    try {
      connection = validateCustom({baseURL:url.value.trim(),model:model.value.trim(),key:key.value.trim()});
      if (service.value === 'openrouter') connection.routerPreset = true;
      key.value = '';
      update();
      error('');
      refresh();
      el('text').focus();
    } catch (reason) { error(reason.message); }
  }
  el('forget').onclick = () => {
    connection = null;
    reset();
    update();
    refresh();
    error('');
    service.focus();
  };
  dialog.addEventListener('close', () => { hideList(); key.value = ''; });
  return {
    clearForm() { key.value = ''; hideList(); },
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
