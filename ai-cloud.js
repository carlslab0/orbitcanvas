// User-funded inference. No provider SDK runs in Orbit, and no credentials
// belong in a deck, browser storage, logs, the callback or the service worker.
export const CLOUD_PROVIDER = 'OpenRouter';
export const CLOUD_MODEL = 'GPT-4.1 mini';
export const CLOUD_MODEL_ID = 'openai/gpt-4.1-mini';
export const CLOUD_LIMIT = 1;

let session = null;
let expiryTimer;
let pending = null;

export function cloudConnected() {
  if (session?.expires <= Date.now()) session = null;
  return !!session;
}

export function cloudDisconnect() {
  clearTimeout(expiryTimer);
  session = null;
  pending?.abort();
}

if (typeof window !== 'undefined') window.addEventListener('pagehide', cloudDisconnect);

async function run(signal, timeout, work) {
  signal?.throwIfAborted();
  if (pending) throw new Error('Cancel the current OpenRouter request first.');
  if (!window.isSecureContext || !crypto.subtle) throw new Error('Open Orbit over HTTPS or localhost to connect securely.');
  const controller = new AbortController();
  pending = controller;
  const abort = () => controller.abort();
  signal?.addEventListener('abort', abort);
  const timer = setTimeout(() => controller.abort(new Error('OpenRouter timed out. Check your connection and try again.')), timeout);
  try {
    return await work(controller.signal);
  } catch (error) {
    controller.signal.throwIfAborted();
    throw error;
  } finally {
    pending = null;
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}

function base64url(bytes) {
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

function channelFor(state) {
  return new BroadcastChannel('orbit-openrouter-' + state);
}

// Only the one-time authorization code crosses windows. Neither the verifier
// nor the resulting key ever leaves the original tab except in HTTPS requests.
function receiveCode() {
  const params = new URLSearchParams(location.search);
  history.replaceState(null, '', location.pathname);
  const state = params.get('state');
  if (/^[A-Za-z0-9_-]{43}$/.test(state || '')) {
    const channel = channelFor(state);
    channel.postMessage(params.get('error') ? null : params.get('code'));
    channel.close();
  }
  window.close();
}

if (typeof document !== 'undefined' && document.body?.hasAttribute('data-orbit-auth-callback')) receiveCode();

function popupCode(popup, url, state, signal) {
  const channel = channelFor(state);
  let poll;
  return new Promise((resolve, reject) => {
    channel.onmessage = event => resolve(event.data);
    signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    poll = setInterval(() => {
      // An identity provider can detach the window with COOP while signing in.
      if (popup.closed && document.hasFocus()) reject(new Error('Sign-in closed. Connect again when ready.'));
    }, 750);
    const link = popup.document.createElement('a');
    link.href = url;
    link.rel = 'noreferrer noopener';
    link.referrerPolicy = 'no-referrer';
    popup.document.body.append(link);
    link.click();
  }).finally(() => {
    clearInterval(poll);
    channel.close();
  });
}

// The documented headless flow also works in portable copies without an
// address for an OAuth callback, or when the browser blocks a popup.
function manualCode(url, signal) {
  const dialog = document.createElement('dialog');
  dialog.className = 'utility-dialog stop-dialog';
  dialog.setAttribute('aria-labelledby', 'orbit-auth-title');
  dialog.innerHTML = `
    <div class="dialog-heading"><h2 id="orbit-auth-title">Connect OpenRouter</h2></div>
    <form method="dialog" style="padding:16px 18px">
      <div><a target="_blank" rel="noopener noreferrer" autofocus>Open OpenRouter in a new tab</a>.
      Approve the one-hour key with a credit limit of $${CLOUD_LIMIT} or less. Return here with the single-use code.</div>
      <label>Authorization code<input type="text" autocomplete="off" autocapitalize="off"
        spellcheck="false" maxlength="1024" required placeholder="Never paste an API key"></label>
      <div class="stop-dialog-actions">
        <button class="secondary-button" type="button">Cancel</button>
        <button class="primary-button" value="connect">Connect</button>
      </div>
    </form>`;
  dialog.querySelector('a').href = url;
  dialog.querySelector('button').onclick = () => dialog.close();
  document.body.append(dialog);
  return new Promise(resolve => {
    dialog.onclose = () => resolve(dialog.returnValue === 'connect' ? dialog.querySelector('input').value.trim() : null);
    signal.addEventListener('abort', () => dialog.close(), { once: true });
    dialog.showModal();
  }).finally(() => dialog.remove());
}

async function authorize(verifier, signal) {
  const state = base64url(crypto.getRandomValues(new Uint8Array(32)));
  // Open synchronously from Connect, before the asynchronous Web Crypto call.
  let popup;
  // A standalone Orbit.html may itself be hosted over HTTPS. Its inline data:
  // modules have no sibling callback page. Use the same code flow as file:.
  const moduleURL = new URL(import.meta.url);
  if (/^https?:$/.test(moduleURL.protocol) && moduleURL.origin === location.origin &&
      window.BroadcastChannel && window.top === window) {
    try { popup = window.open('about:blank', '_blank', 'popup,width=600,height=740'); }
    catch { /* Use manual authorization below. */ }
  }
  try {
    if (popup) popup.opener = null;
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
    signal.throwIfAborted();
    const url = new URL('https://openrouter.ai/auth');
    url.search = new URLSearchParams({
      code_challenge_method: 'S256', code_challenge: base64url(new Uint8Array(digest)),
      key_label: 'Orbit', limit: String(CLOUD_LIMIT), expiration: '1-hour',
    });
    if (!popup) return await manualCode(url, signal);
    const callback = new URL('./ai-cloud.html', moduleURL);
    callback.username = callback.password = '';
    url.searchParams.set('callback_url', callback.href);
    url.searchParams.set('state', state);
    return await popupCode(popup, url, state, signal);
  } finally {
    if (popup && !popup.closed) popup.close();
  }
}

async function request(path, signal, key, payload) {
  signal.throwIfAborted();
  const headers = {};
  if (key) headers.Authorization = 'Bearer ' + key;
  if (payload) headers['Content-Type'] = 'application/json';
  let response, result;
  try {
    response = await fetch('https://openrouter.ai/api/v1/' + path, {
      method: payload ? 'POST' : 'GET', headers, body: JSON.stringify(payload),
      signal, cache: 'no-store', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer',
    });
    if (response.ok) result = await response.json();
  } catch {
    signal.throwIfAborted();
    throw new Error('Could not read the OpenRouter response. Check your connection.');
  }
  signal.throwIfAborted();
  // Never forward remote error bodies, which can include prompts or identifiers.
  if (!response.ok || result?.error) {
    const status = response.ok ? Number(result.error.code) : response.status;
    if (path === 'models') throw new Error('Could not load the OpenRouter catalog. Try again later.');
    if (status === 401) {
      session = null;
      throw new Error('OpenRouter authorization expired or was revoked. Connect again.');
    }
    if (status === 402) throw new Error('Check your OpenRouter credits and key limit before trying again.');
    if (status === 403) throw new Error('OpenRouter denied the request. Check the key limit and account permissions.');
    if (status === 429) throw new Error('OpenRouter is rate limiting requests. Wait a moment and try again.');
    if (path === 'chat/completions' && [404, 503].includes(status)) {
      throw new Error('This model has no available provider that meets your settings. Choose another model or try later.');
    }
    if (path === 'auth/keys') throw new Error('OpenRouter could not verify the code. Connect again for a new code.');
    throw new Error('OpenRouter could not complete this request. Try again later.');
  }
  return result;
}

async function checkKey(key, signal) {
  // OAuth parameters are editable suggestions. Verify the actual key before
  // sending any content, including if its owner has since changed the limit.
  const data = (await request('key', signal, key))?.data;
  const expires = Date.parse(data?.expires_at);
  if (!Number.isFinite(data?.limit) || data.limit <= 0 || data.limit > CLOUD_LIMIT ||
      data.limit_reset !== null || !Number.isFinite(data.limit_remaining) || data.is_management_key ||
      !(expires > Date.now() && expires <= Date.now() + 65 * 60000)) {
    session = null;
    throw new Error(`Connect with a one-hour key and a nonrenewing limit of $${CLOUD_LIMIT} or less. Remove unused keys in OpenRouter settings.`);
  }
  if (data.limit_remaining <= 0) {
    session = null;
    throw new Error('This OpenRouter key has reached its credit limit.');
  }
  return expires;
}

export async function cloudConnect({ signal, onStatus } = {}) {
  if (cloudConnected()) return;
  await run(signal, 10 * 60000, async active => {
    const verifier = base64url(crypto.getRandomValues(new Uint8Array(32)));
    onStatus?.('Approve the one-hour key in OpenRouter. No prompt has been sent.');
    const code = await authorize(verifier, active);
    active.throwIfAborted();
    if (typeof code !== 'string' || !code || code.length > 1024 || /^sk-/i.test(code)) {
      throw new Error('OpenRouter sign-in was not completed. Connect again to continue.');
    }
    onStatus?.('Checking the OpenRouter credit limit…');
    const result = await request('auth/keys', active, null, { code, code_verifier: verifier, code_challenge_method: 'S256' });
    if (!/^sk-or-v1-[0-9a-f]{64}$/.test(result?.key || '')) throw new Error('OpenRouter returned an invalid key. Connect again.');
    const expires = await checkKey(result.key, active);
    active.throwIfAborted();
    clearTimeout(expiryTimer);
    session = { key: result.key, expires };
    expiryTimer = setTimeout(() => { session = null; }, expires - Date.now());
  });
}

// Exclude routers, presets, batch jobs and search models. Text-capable
// multimodal models (including our default) receive just the text prompt.
function chatModel(id) {
  return typeof id === 'string' && id.length <= 180 &&
    /^[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._-]*(?::free|:tee)?$/i.test(id) &&
    !/^(?:openrouter|perplexity)\/|[-/]\w*search(?:[-.:]|$)/i.test(id);
}

function priceLabel(pricing) {
  const valid = value => (typeof value === 'string' && value.trim() || typeof value === 'number') &&
    Number.isFinite(Number(value)) && Number(value) >= 0;
  if (!valid(pricing?.prompt) || !valid(pricing?.completion)) return 'Check provider pricing';
  const dollars = value => '$' + Number(value.toPrecision(6));
  const price = dollars(pricing.prompt * 1e6) + ' in / ' + dollars(pricing.completion * 1e6) + ' out per 1M tokens';
  return pricing.request > 0 && valid(pricing.request) ? price + ' + ' + dollars(Number(pricing.request)) + ' per request' : price;
}

export async function cloudModels({ signal } = {}) {
  // Loading public metadata never authenticates, even in a connected tab.
  // Keep the catalog independent of the current sign-in or generation.
  signal?.throwIfAborted();
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal?.addEventListener('abort', abort);
  const timeout = setTimeout(() => controller.abort(new Error('The OpenRouter model list timed out. Try again.')), 20000);
  try {
    const data = (await request('models', controller.signal))?.data;
    const models = new Map();
    for (const entry of Array.isArray(data) ? data : []) {
      const {id, name, architecture, endpoints, pricing} = entry || {};
      if (!chatModel(id) || models.has(id)) continue;
      if (![architecture?.input_modalities, architecture?.output_modalities]
        .every(list => Array.isArray(list) && list.includes('text'))) continue;
      if (endpoints && (!Array.isArray(endpoints) || !endpoints.includes('/api/v1/chat/completions'))) continue;
      const title = typeof name === 'string' && !/[<>\p{Cc}\p{Cf}]/u.test(name) ? name.trim().slice(0, 160) : '';
      models.set(id, { id, name:title || id, price:priceLabel(pricing) });
    }
    if (!models.size) throw new Error('OpenRouter returned no compatible text models. Try again later.');
    return [...models.values()].sort((a, b) => a.name.localeCompare(b.name, 'en') || a.id.localeCompare(b.id));
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', abort);
  }
}

async function chat(prompt, model, key, signal, maxTokens = 4096) {
  if (!chatModel(model)) throw new Error('Choose a text chat model from the OpenRouter list.');
  const provider = { data_collection: 'deny', allow_fallbacks: false };
  if (model === CLOUD_MODEL_ID) provider.only = ['openai', 'azure'];
  const result = await request('chat/completions', signal, key, {
    model, messages: [{ role: 'user', content: prompt }],
    provider, plugins: [{ id: 'web', enabled: false }],
    max_tokens: maxTokens, stream: false,
  });
  const answer = result?.choices?.[0];
  const text = answer?.message?.content;
  if (answer?.finish_reason === 'length') throw new Error('The reply was cut short. Try a shorter request.');
  if (answer?.finish_reason !== 'stop' || answer.message?.tool_calls?.length || answer.message?.function_call || answer.message?.refusal ||
      typeof text !== 'string' || !text.trim() || text.includes(key)) {
    throw new Error('OpenRouter returned no usable text. Try rephrasing the request.');
  }
  return text.trim();
}

export async function cloudGenerate(prompt, { signal, onStatus, model = CLOUD_MODEL_ID } = {}) {
  if (!cloudConnected()) throw new Error('Connect OpenRouter first.');
  if (!chatModel(model)) throw new Error('Choose a text chat model from the OpenRouter list.');
  if (typeof prompt !== 'string' || !prompt.trim()) throw new Error('Enter a prompt first.');
  return run(signal, 90000, async active => {
    const { key } = session;
    onStatus?.('Checking your OpenRouter credit limit…');
    await checkKey(key, active);
    onStatus?.('Generating with ' + (model === CLOUD_MODEL_ID ? CLOUD_MODEL : model) + ' via OpenRouter…');
    return chat(prompt, model, key, active);
  });
}
