// One explicit request to the API base approved in the editor. Credentials
// never enter URLs, status messages, persistent storage or provider errors.
import { customRouterChat, routerBase } from './ai-cloud.js';

const badAddress = 'Enter an HTTPS API base URL or a loopback HTTP address, such as http://localhost:11434/v1.';
const badKey = 'Check the API key. Enter only the token, without a Bearer prefix.';
const networkError = 'Could not reach the model server. Check the URL, browser permissions and CORS for this editor’s origin.';
const noText = 'The model server returned no usable text. Check the model and try a shorter request.';

export function validateCustom({ baseURL, model, key = '' } = {}) {
  // Reject ambiguous URL spellings before URL can silently rewrite them, e.g.
  // embedded tabs, userinfo, backslashes, encoded separators or numeric hosts.
  if (typeof baseURL !== 'string' || baseURL.length > 1024 || /[\p{Cc}\p{Cf}]/u.test(baseURL)) throw Error(badAddress);
  const raw = baseURL.trim();
  const match = raw.match(/^https?:\/\/([a-z0-9.\[\]:-]+)(\/[a-z0-9._~/-]*)?$/i);
  if (!match || /\/(?:\.{1,2})(?:\/|$)|\/\//.test(match[2] || '')) throw Error(badAddress);
  let url;
  try { url = new URL(raw); } catch { throw Error(badAddress); }
  const host = url.hostname;
  const defaultPort = url.protocol === 'https:' ? ':443' : ':80';
  const authority = match[1].toLowerCase();
  if (authority !== url.host && authority !== host + defaultPort) throw Error(badAddress);
  if (!host || host.startsWith('.') || host.endsWith('.') || host.includes('..') || url.port === '0') throw Error(badAddress);
  const loopback = host === 'localhost' || host === '[::1]' || /^127(?:\.\d{1,3}){3}$/.test(host);
  if (url.protocol === 'http:' && !loopback) throw Error(badAddress);
  const normalized = url.href.replace(/\/$/, '');
  if (/\/chat\/completions$/i.test(normalized)) throw Error('Enter the API base URL without /chat/completions.');
  if (typeof model !== 'string' || /[\p{Cc}\p{Cf}]/u.test(model) ||
      !/^[a-z0-9~_][a-z0-9+._:/@~-]{0,255}$/i.test(model.trim()) || model.includes('//')) {
    throw Error('Enter one model ID from your server, such as llama3.2:3b.');
  }
  if (typeof key !== 'string' || /[\p{Cc}\p{Cf}]/u.test(key) || !/^[!-~]{0,4096}$/.test(key.trim())) throw Error(badKey);
  const token = key.trim();
  if (host === 'api.openai.com' && !token) throw Error('OpenAI requires an API key.');
  if (normalized === routerBase && !token) throw Error('OpenRouter requires an API key.');
  if (token.length >= 8 && (raw.includes(token) || model.includes(token))) throw Error('Enter the API key only in the key field.');
  return { baseURL: normalized, model: model.trim(), key: token };
}

function requestError(status) {
  if (status === 401 || status === 403) return 'The server denied access. Check the API key, model permissions and allowed origins.';
  if (status === 402) return 'Check the provider’s available credits and spending limit.';
  if (status === 429) return 'The model server is busy or over quota. Check usage and retry later.';
  if ([400, 404, 405, 422].includes(status)) return 'Check the API base URL and model ID. The server must support Chat Completions.';
  return 'The model server could not complete the request. Check the server and try again later.';
}

// Limit the decoded response as well as requested tokens. A custom host may
// disregard the requested token limit or respond with a large HTML document.
async function readReply(response) {
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let total = 0, text = '';
  for (;;) {
    const {value, done} = await reader.read();
    if (done) return JSON.parse(text + decoder.decode());
    total += value.byteLength;
    if (total > 1024 * 1024) {
      await reader.cancel();
      throw Error(noText);
    }
    text += decoder.decode(value, {stream:true});
  }
}

export async function customGenerate(prompt, { signal, onStatus, ...options } = {}) {
  signal?.throwIfAborted();
  if (globalThis.isSecureContext === false) throw Error('Open Orbit over HTTPS or localhost to use a model server.');
  if (typeof prompt !== 'string' || !prompt.trim()) throw Error('Enter a prompt first.');
  const { baseURL, model, key } = validateCustom(options);
  if (options.routerPreset) return customRouterChat(prompt, { signal, onStatus, baseURL, model, key });
  const openai = new URL(baseURL).hostname === 'api.openai.com';
  const headers = { 'Content-Type': 'application/json' };
  if (key) headers.Authorization = 'Bearer ' + key;
  const payload = {
    model, messages: [{ role:'user', content:prompt }], stream:false,
    ...(openai ? { max_completion_tokens:4096, store:false } : { max_tokens:4096 }),
  };
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal?.addEventListener('abort', abort);
  const timer = setTimeout(() => controller.abort(new Error('The model server timed out. Check the server and try again.')), 120000);
  try {
    onStatus?.('Waiting for the selected model server…');
    const active = controller.signal;
    active.throwIfAborted();
    let response, result;
    try {
      response = await fetch(baseURL + '/chat/completions', {
        method:'POST', headers, body:JSON.stringify(payload), signal:active,
        mode:'cors', credentials:'omit', cache:'no-store', redirect:'error', referrerPolicy:'no-referrer',
      });
      if (response.ok && !response.redirected) result = await readReply(response);
    } catch {
      active.throwIfAborted();
      throw Error(response ? noText : networkError);
    }
    active.throwIfAborted();
    if (!response.ok || response.redirected || result?.error) throw Error(requestError(response.status));
    const choice = result?.choices?.[0], message = choice?.message;
    if (choice?.finish_reason === 'length') throw Error('The reply was cut short. Try a shorter request.');
    if (choice?.finish_reason !== 'stop' || message?.tool_calls?.length || message?.function_call || message?.refusal ||
        typeof message?.content !== 'string' || !message.content.trim() ||
        (key && (message.content.trim() === key || message.content.includes('Bearer ' + key) ||
                 (key.length >= 8 && message.content.includes(key))))) throw Error(noText);
    return message.content.trim();
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}
