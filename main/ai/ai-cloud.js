// User-funded inference. No provider SDK runs in Orbit, and no credentials
// belong in a deck, browser storage, logs, the callback or the service worker.
export const CLOUD_PROVIDER = 'OpenRouter';
export const CLOUD_MODEL = 'GPT-4.1 mini';
export const CLOUD_MODEL_ID = 'openai/gpt-4.1-mini';
// Both models support one square raster via POST /images. Estimates are
// approximate for short prompts. Providers charge by token.
export const CLOUD_IMAGE_MODELS = [
  {id:'microsoft/mai-image-2.7-flash', name:'MAI Image 2.7 Flash', estimate:0.01},
  {id:'google/gemini-3.1-flash-lite-image', name:'Gemini 3.1 Flash Lite Image', estimate:0.034},
];
export const CLOUD_IMAGE_MODEL = CLOUD_IMAGE_MODELS[0].id;
export const CLOUD_LIMIT = 1;
export const routerBase = 'https://openrouter.ai/api/v1';
const imageTimeout = 120000;

let session = null;
let expiryTimer;
let pending = null;

export function cloudConnected() {
  if (session?.expires <= Date.now()) session = null;
  return !!session;
}

// Never expose credentials to the UI. The snapshot describes this key only.
export function cloudKeyBudget() {
  if (!cloudConnected()) return null;
  const { limit, remaining, expires } = session;
  return { limit, remaining, expires };
}

function setSession(key, { limit, remaining, expires }) {
  clearTimeout(expiryTimer);
  session = { key, limit, remaining, expires };
  expiryTimer = setTimeout(() => {
    session = null;
    window.dispatchEvent(new Event('orbit-openrouter-expired'));
  }, Math.max(0, expires - Date.now()));
}

export function cloudDisconnect() {
  clearTimeout(expiryTimer);
  session = null;
  pending?.abort();
}

if (typeof window !== 'undefined') window.addEventListener('pagehide', cloudDisconnect);

async function run(signal, timeout, work) {
  signal?.throwIfAborted();
  if (pending && !pending.signal.aborted) throw new Error('Cancel the current OpenRouter request first.');
  if (!window.isSecureContext || !crypto.subtle) throw new Error('Open Orbit over HTTPS or localhost to connect securely.');
  const controller = new AbortController();
  pending = controller;
  const abort = () => controller.abort();
  signal?.addEventListener('abort', abort);
  const timer = setTimeout(() => controller.abort(new Error('OpenRouter timed out. Check your connection and try again.')), timeout);
  try {
    const result = await work(controller.signal);
    controller.signal.throwIfAborted();
    return result;
  } catch (error) {
    controller.signal.throwIfAborted();
    throw error;
  } finally {
    if (pending === controller) pending = null;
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
function manualCode(url, signal, bindMarkup) {
  const dialog = document.createElement('dialog');
  dialog.className = 'utility-dialog stop-dialog router-signin';
  dialog.setAttribute('aria-labelledby', 'orbit-auth-title');
  dialog.innerHTML = `
    <div class="dialog-heading"><h2 id="orbit-auth-title">Connect OpenRouter</h2></div>
    <form method="dialog">
      <div><a target="_blank" rel="noopener noreferrer" autofocus>Continue to OpenRouter ↗</a>
        <p>Choose the account and workspace with credits. Approve a one-hour key with a limit of $${CLOUD_LIMIT} or less.</p>
        <p>Return to this tab and paste the single-use code below. Wrong account? Cancel and choose <strong>Switch account</strong> in Orbit.</p></div>
      <label>Authorization code<input type="password" autocomplete="off" autocapitalize="off"
        data-1p-ignore data-lpignore="true" spellcheck="false" maxlength="1024" required placeholder="Single-use code only"></label>
      <div class="stop-dialog-actions">
        <button class="secondary-button" type="button">Cancel</button>
        <button class="primary-button" value="connect">Connect</button>
      </div>
    </form>`;
  bindMarkup?.(dialog);
  dialog.querySelector('a').href = url;
  dialog.querySelector('button').onclick = () => dialog.close();
  document.body.append(dialog);
  return new Promise(resolve => {
    dialog.onclose = () => resolve(dialog.returnValue === 'connect' ? dialog.querySelector('input').value.trim() : null);
    signal.addEventListener('abort', () => dialog.close(), { once: true });
    dialog.showModal();
  }).finally(() => dialog.remove());
}

async function authorize(verifier, signal, bindMarkup) {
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
    if (!popup) return await manualCode(url, signal, bindMarkup);
    const callback = new URL('./ai-cloud.html', location.href);
    callback.username = callback.password = '';
    url.searchParams.set('callback_url', callback.href);
    url.searchParams.set('state', state);
    return await popupCode(popup, url, state, signal);
  } finally {
    if (popup && !popup.closed) popup.close();
  }
}

// Limit decoded bytes as they arrive. Content-Length may be missing or reflect
// the compressed transfer size, especially for inline images.
async function readJSON(response, signal, limit) {
  const reader = response.body.getReader(), decoder = new TextDecoder();
  let bytes = 0, text = '';
  for (;;) {
    const {value, done} = await reader.read();
    signal.throwIfAborted();
    if (done) return JSON.parse(text + decoder.decode());
    bytes += value.byteLength;
    if (bytes > limit) {
      reader.cancel().catch(() => {});
      throw new Error();
    }
    text += decoder.decode(value, {stream:true});
  }
}

// Only map documented identifiers to local copy. Error bodies, including
// provider hints, can contain private text and must never reach the UI.
function limitMessage(path, status, metadata) {
  const generating = path === 'chat/completions' || path === 'images';
  switch (metadata?.limit_source) {
    case 'openrouter_key_limit':
      return 'This request exceeds the API key’s spending limit. Check the key in OpenRouter settings.';
    case 'openrouter_workspace_budget':
      return 'The OpenRouter workspace budget is blocking this request. Check the selected workspace and its budget.';
    case 'openrouter_guardrail_budget':
      return 'An OpenRouter guardrail budget is blocking this request. Check your organization’s limits.';
    case 'openrouter_in_flight_budget':
      return 'OpenRouter has reserved funds for recent requests. Wait for them to settle before trying again.';
    case 'openrouter_credits':
      if (path === 'images') return 'OpenRouter declined the image request (402). Check the selected account’s available credits and spending limits.';
      return generating
        ? 'OpenRouter declined the estimated cost (402). Check which account has credits, then try a shorter prompt or a less expensive model.'
        : 'OpenRouter reported a spending restriction. Check the account and workspace you chose when signing in.';
  }
  if (status === 402) return generating
    ? 'OpenRouter declined this request (402). Check your OpenRouter credits and the key’s separate spending limit.'
    : 'OpenRouter didn’t specify which limit applied. Check the selected account, workspace and key limit.';
}

async function request(path, signal, key, payload) {
  signal.throwIfAborted();
  const headers = {};
  if (key) headers.Authorization = 'Bearer ' + key;
  if (payload) headers['Content-Type'] = 'application/json';
  let response, result;
  try {
    response = await fetch(routerBase + '/' + path, {
      method: payload ? 'POST' : 'GET', headers, body: JSON.stringify(payload),
      signal, cache: 'no-store', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer',
    });
    if (response.redirected) throw new Error();
    if (response.ok) {
      const megabytes = path === 'models' ? 16 : path === 'images' ? 8 : 1;
      result = await readJSON(response, signal, megabytes * 1024 ** 2);
    } else if (response.status === 402 || response.status === 403) {
      // Preserve the HTTP status even when a proxy returned HTML or no body.
      try { result = await readJSON(response, signal, 16 * 1024); } catch { signal.throwIfAborted(); }
    }
  } catch {
    signal.throwIfAborted();
    throw new Error('Could not read the OpenRouter response. Check your internet connection and browser permissions.');
  }
  signal.throwIfAborted();
  // Never forward remote error bodies, which can include prompts or identifiers.
  if (!response.ok || result?.error) {
    const status = response.ok ? Number(result.error.code) : response.status;
    if (path === 'models') throw new Error('Could not load the OpenRouter catalog. Try again later.');
    if (status === 402 || status === 403) {
      const message = limitMessage(path, status, result?.error?.metadata);
      if (message) {
        if (key && key === session?.key && result?.error?.metadata?.limit_source === 'openrouter_key_limit') {
          clearTimeout(expiryTimer);
          session = null;
        }
        throw Object.assign(new Error(message), { status });
      }
    }
    if (path === 'auth/keys' && [400, 401, 403].includes(status)) {
      throw new Error('The authorization code was rejected or expired. Use a fresh code in the tab where you started.');
    }
    if (status === 401) {
      // A rejected custom provider key must not clear an unrelated OAuth session.
      if (key && key === session?.key) {
        clearTimeout(expiryTimer);
        session = null;
      }
      throw new Error('OpenRouter authorization expired or was revoked. Connect again.');
    }
    if (status === 403) throw new Error('OpenRouter denied the request. Check the key limit and account permissions.');
    if (status === 429) throw new Error('OpenRouter is rate limiting requests. Wait a moment and try again.');
    if (path === 'images' && [404, 503].includes(status)) {
      throw new Error('No provider is available for this image model under your privacy and account settings. Choose another image model or try again later.');
    }
    if (path === 'chat/completions' && [404, 503].includes(status)) {
      throw new Error('This model has no available provider that meets your settings. Choose another model or try later.');
    }
    if (path === 'images' && [400, 422].includes(status)) {
      throw new Error('OpenRouter rejected this image request. Try rephrasing the prompt or choose another image model.');
    }
    if (path === 'auth/keys') throw new Error('OpenRouter could not verify the code. Connect again for a new code.');
    throw new Error('OpenRouter could not complete this request. Try again later.');
  }
  return result;
}

// The user can spend minutes approving access, but neither network step
// should hang for that long. Never replay a single-use code or a paid call.
async function authRequest(path, signal, key, payload) {
  signal.throwIfAborted();
  const stage = path === 'auth/keys' ? 'code exchange' : 'key verification';
  const controller = new AbortController();
  const abort = () => controller.abort(signal.reason);
  signal.addEventListener('abort', abort);
  const timer = setTimeout(() => controller.abort(new Error('Timed out. Check your internet connection.')), 15000);
  try {
    return await request(path, controller.signal, key, payload);
  } catch (reason) {
    signal.throwIfAborted();
    const code = [402, 403].includes(reason.status) ? ' (' + reason.status + ')' : '';
    throw new Error('OpenRouter ' + stage + ' failed' + code + '. ' + reason.message);
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', abort);
  }
}

async function checkKey(key, signal) {
  // OAuth parameters are editable suggestions. Verify the actual key before
  // sending any content, including if its owner has since changed the limit.
  const data = (await authRequest('key', signal, key))?.data;
  const expires = Date.parse(data?.expires_at);
  const now = Date.now();
  let issue;
  if (expires <= now) issue = 'This temporary key has expired. Connect again with a fresh code.';
  else if (!Number.isFinite(data?.limit) || data.limit <= 0 || data.limit > CLOUD_LIMIT ||
      data.limit_reset !== null || !Number.isFinite(data.limit_remaining) || data.is_management_key ||
      !Number.isFinite(expires) || expires > now + 65 * 60000) {
    issue = `Orbit could not verify the key’s safeguards. Connect with a one-hour key and a nonrenewing limit of $${CLOUD_LIMIT} or less.`;
  } else if (data.limit_remaining <= 0) {
    issue = 'This OpenRouter key has reached its credit limit. Your account may still have credits. Connect again for a new key.';
  }
  if (issue) {
    clearTimeout(expiryTimer);
    session = null;
    throw new Error(issue);
  }
  // Allow clock skew when reading the provider timestamp, but never extend
  // the original tab session during preflight checks.
  return { limit:data.limit, remaining:Math.min(data.limit, data.limit_remaining),
    expires:Math.min(expires, session?.expires ?? now + 60 * 60000) };
}

export async function cloudConnect({ signal, onStatus, bindMarkup } = {}) {
  if (cloudConnected()) return;
  await run(signal, 10 * 60000, async active => {
    const verifier = base64url(crypto.getRandomValues(new Uint8Array(32)));
    onStatus?.('Approve the one-hour key in OpenRouter. No prompt has been sent.');
    const code = await authorize(verifier, active, bindMarkup);
    active.throwIfAborted();
    if (typeof code === 'string' && /^sk-/i.test(code)) {
      throw new Error('That looks like an API key. Use Custom provider → OpenRouter for a key, or reconnect for a single-use code.');
    }
    if (typeof code !== 'string' || !code || code.length > 1024) {
      throw new Error('OpenRouter sign-in was not completed. Connect again to continue.');
    }
    onStatus?.('Exchanging the single-use code with OpenRouter…');
    const result = await authRequest('auth/keys', active, null, { code, code_verifier: verifier, code_challenge_method: 'S256' });
    if (!/^sk-or-v1-[0-9a-f]{64}$/.test(result?.key || '')) throw new Error('OpenRouter returned an invalid key. Connect again.');
    onStatus?.('Verifying the one-hour key and its spending limit…');
    const budget = await checkKey(result.key, active);
    active.throwIfAborted();
    setSession(result.key, budget);
  });
}

// Exclude routers, presets, batch jobs and search models. Text-capable
// multimodal models (including our default) receive just the text prompt.
function chatModel(id) {
  return typeof id === 'string' && id.length <= 180 &&
    !CLOUD_IMAGE_MODELS.some(model => model.id === id) &&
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

// The Images API may omit media_type. Infer it only from known signatures,
// never from a URL, and reject a mismatch before invoking the browser decoder.
function rasterURL(image) {
  const bytes = image?.b64_json;
  if (typeof bytes !== 'string' || bytes.length < 24 || bytes.length % 4 ||
      !/^[A-Za-z0-9+/]+={0,2}$/.test(bytes) || image.url || image.error || image.refusal) return;
  const header = atob(bytes.slice(0, 24));
  let type;
  if (header.startsWith('\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR')) type = 'image/png';
  else if (header.startsWith('\xff\xd8\xff')) type = 'image/jpeg';
  else if (header.startsWith('RIFF') && /^WEBPVP8[ LX]/.test(header.slice(8))) type = 'image/webp';
  if (!type || (image.media_type != null && image.media_type !== type)) return;
  return 'data:' + type + ';base64,' + bytes;
}

function checkPromptKey(prompt, key) {
  if (typeof key !== 'string' || !/^[!-~]{1,4096}$/.test(key) || (key.length >= 8 && prompt.includes(key)))
    throw new Error('Check the OpenRouter API key. Enter it only in the key field.');
}

function checkImageRequest(prompt, model, key) {
  const choice = CLOUD_IMAGE_MODELS.find(item => item.id === model);
  if (!choice) throw new Error('Choose a supported OpenRouter image model.');
  if (typeof prompt !== 'string' || !prompt.trim()) throw new Error('Enter an image prompt first.');
  checkPromptKey(prompt, key);
  return choice;
}

async function generateImage(prompt, choice, key, signal) {
  const result = await request('images', signal, key, {
    model:choice.id, prompt, n:1, aspect_ratio:'1:1',
    response_format:'b64_json', provider:{data_collection:'deny', allow_fallbacks:false},
  });
  const data = result?.data;
  const url = Array.isArray(data) && data.length === 1 && rasterURL(data[0]);
  if (!url || result.refusal || (key.length >= 8 && url.includes(key))) {
    throw new Error('OpenRouter returned no usable image. Try rephrasing the request.');
  }
  return url;
}

async function connectedGeneration(prompt, model, signal, onStatus, image) {
  if (!cloudConnected()) throw new Error('Connect OpenRouter first.');
  const choice = image && checkImageRequest(prompt, model, session.key);
  if (!image && !chatModel(model)) throw new Error('Choose a text chat model from the OpenRouter list.');
  if (typeof prompt !== 'string' || !prompt.trim()) throw new Error('Enter a prompt first.');
  return run(signal, image ? imageTimeout : 90000, async active => {
    const { key } = session;
    onStatus?.('Checking the temporary key’s spending limit…');
    const budget = await checkKey(key, active);
    active.throwIfAborted();
    if (!cloudConnected() || session.key !== key) throw new Error('The temporary key expired. Connect again.');
    setSession(key, budget);
    onStatus?.('Generating with ' + (image ? choice.name : model === CLOUD_MODEL_ID ? CLOUD_MODEL : model) + ' via OpenRouter…');
    return image ? generateImage(prompt, choice, key, active) : chat(prompt, model, key, active);
  });
}

export async function cloudGenerate(prompt, { signal, onStatus, model = CLOUD_MODEL_ID } = {}) {
  return connectedGeneration(prompt, model, signal, onStatus, false);
}

export async function cloudImage(prompt, { signal, onStatus, model = CLOUD_IMAGE_MODEL } = {}) {
  return connectedGeneration(prompt, model, signal, onStatus, true);
}

// A custom key belongs to its confirmed endpoint and never becomes the OAuth
// session. Only the built-in connection has a verified one-hour credit limit.
export async function customRouterChat(prompt, { signal, onStatus, model, key, baseURL } = {}) {
  if (baseURL !== routerBase) throw new Error('Confirm the OpenRouter API address before generating.');
  if (typeof prompt !== 'string' || !prompt.trim()) throw new Error('Enter a prompt first.');
  checkPromptKey(prompt, key);
  return run(signal, 90000, active => {
    onStatus?.('Generating with ' + model + ' via OpenRouter…');
    return chat(prompt, model, key, active);
  });
}

export async function customRouterImage(prompt, { signal, onStatus, model = CLOUD_IMAGE_MODEL, key, baseURL } = {}) {
  if (baseURL !== routerBase) throw new Error('Confirm the OpenRouter API address before generating an image.');
  const choice = checkImageRequest(prompt, model, key);
  return run(signal, imageTimeout, active => {
    onStatus?.('Generating with ' + choice.name + ' via OpenRouter…');
    return generateImage(prompt, choice, key, active);
  });
}
