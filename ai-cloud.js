// User-funded inference. No provider SDK runs in Orbit, and no credentials
// belong in a deck, browser storage, logs, the callback or the service worker.
export const CLOUD_PROVIDER = 'OpenRouter';
export const CLOUD_MODEL = 'GPT-4.1 mini';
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
  if (location.protocol !== 'file:' && window.BroadcastChannel && window.top === window) {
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
    const callback = new URL('./ai-cloud.html', location.href);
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
    if (status === 401) {
      session = null;
      throw new Error('OpenRouter authorization expired or was revoked. Connect again.');
    }
    if (status === 402) throw new Error('Check your OpenRouter credits and key limit before trying again.');
    if (status === 403) throw new Error('OpenRouter denied the request. Check the key limit and account permissions.');
    if (status === 429) throw new Error('OpenRouter is rate limiting requests. Wait a moment and try again.');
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
      data.limit_reset || data.is_management_key || !(expires > Date.now() && expires <= Date.now() + 65 * 60000)) {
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

export async function cloudGenerate(prompt, { signal, onStatus } = {}) {
  if (!cloudConnected()) throw new Error('Connect OpenRouter first.');
  if (typeof prompt !== 'string' || !prompt.trim()) throw new Error('Enter a prompt first.');
  return run(signal, 90000, async active => {
    const { key } = session;
    onStatus?.('Checking your OpenRouter credit limit…');
    await checkKey(key, active);
    onStatus?.(`Generating with ${CLOUD_MODEL} via OpenRouter…`);
    const result = await request('chat/completions', active, key, {
      model: 'openai/gpt-4.1-mini', messages: [{ role: 'user', content: prompt }],
      provider: { only: ['openai', 'azure'], data_collection: 'deny' },
      max_tokens: 4096, stream: false,
    });
    const answer = result?.choices?.[0];
    const text = answer?.message?.content;
    if (answer?.finish_reason === 'length') throw new Error('The reply was cut short. Try a shorter request.');
    if (answer?.finish_reason !== 'stop' || typeof text !== 'string' || !text.trim()) {
      throw new Error('OpenRouter returned no usable text. Try rephrasing the request.');
    }
    return text.trim();
  });
}
