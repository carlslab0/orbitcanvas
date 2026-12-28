// One explicit request to the API base approved in the editor. Credentials
// never enter URLs, status messages, persistent storage or provider errors.
import { customRouterChat, routerBase } from './ai-cloud.js';

const badAddress = 'Enter an HTTPS API base URL or a loopback HTTP address, such as http://localhost:11434/v1.';
const badKey = 'Check the API key. Enter only the token, without a Bearer prefix.';
const networkError = 'Could not reach the model server. Check the URL, browser permissions and CORS for this editor’s origin.';
const noText = 'The model server returned no usable text. Check the model and try a shorter request.';
const invalidList = 'Could not read the local model list. Check the server and try again.';
const invalidStatus = 'Could not read the Ollama status. Check the server and try again.';
const deleteFailed = 'Could not confirm deletion. Refresh the model list in Ollama.';
export const localServers = Object.freeze({
  ollama: 'http://localhost:11434/v1',
  lmstudio: 'http://localhost:1234/v1',
});
const ollamaAPI = new URL(localServers.ollama).origin + '/api/';
const ollamaLists = new WeakMap();

function validModelID(model) {
  return typeof model === 'string' && !/[\p{Cc}\p{Cf}]/u.test(model) &&
    /^[a-z0-9~_][a-z0-9+._:/@~-]{0,255}$/i.test(model.trim()) && !model.includes('//');
}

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
  if (!validModelID(model)) {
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
async function readReply(response, allowEmpty = false) {
  if (allowEmpty && !response.body) return null;
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let total = 0, text = '';
  for (;;) {
    const {value, done} = await reader.read();
    if (done) {
      text += decoder.decode();
      return allowEmpty && !text.trim() ? null : JSON.parse(text);
    }
    total += value.byteLength;
    if (total > 1024 * 1024) {
      await reader.cancel();
      throw Error(noText);
    }
    text += decoder.decode(value, {stream:true});
  }
}

// The callers below use only fixed preset URLs. No prompt, project data or
// credentials accompany a management request. Never retry a deletion.
async function localRequest(url, signal, invalid, options = {method:'GET'}) {
  signal?.throwIfAborted();
  if (globalThis.isSecureContext === false) throw Error('Open Orbit over HTTPS or localhost to use a model server.');
  const deleting = options.method === 'DELETE';
  const unreachable = deleting ? deleteFailed : networkError;
  const controller = new AbortController();
  const abort = () => controller.abort(signal.reason);
  signal?.addEventListener('abort', abort);
  const timer = setTimeout(() => controller.abort(Error(unreachable)), 8000);
  let response, result;
  try {
    response = await fetch(url, {
      ...options, signal:controller.signal, mode:'cors', credentials:'omit',
      cache:'no-store', redirect:'error', referrerPolicy:'no-referrer',
    });
    if (response.status !== 200 || response.redirected) throw Error(invalid);
    result = await readReply(response, deleting);
  } catch {
    controller.signal.throwIfAborted();
    throw Error(response ? invalid : unreachable);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
  controller.signal.throwIfAborted();
  if (result?.error) throw Error(invalid);
  return result;
}

export async function listLocalModels(baseURL, { signal } = {}) {
  if (!Object.values(localServers).includes(baseURL)) throw Error(invalidList);
  const result = await localRequest(baseURL + '/models', signal, invalidList);
  if (!Array.isArray(result?.data)) throw Error(invalidList);
  const ids = new Set();
  for (const item of result.data) if (validModelID(item?.id) && item.id === item.id.trim()) ids.add(item.id);
  if (!ids.size) throw Error('No compatible models found. Install a model or enter its ID.');
  const models = [...ids].sort();
  // Keep the original IDs separate from the editable form and its options.
  if (baseURL === localServers.ollama) ollamaLists.set(models, ids);
  return models;
}

// Ollama reports resident memory, not a split of CPU and GPU computation.
export async function ollamaStatus(baseURL, { signal } = {}) {
  if (baseURL !== localServers.ollama) throw Error(invalidStatus);
  const result = await localRequest(ollamaAPI + 'ps', signal, invalidStatus);
  if (!Array.isArray(result?.models)) throw Error(invalidStatus);
  const loaded = new Map();
  const bytes = value => Number.isSafeInteger(value) && value >= 0 ? value : null;
  for (const entry of result.models) {
    const id = entry?.name ?? entry?.model;
    if (!validModelID(id)) throw Error(invalidStatus);
    loaded.set(id.trim(), {size:bytes(entry.size), vram:bytes(entry.size_vram)});
  }
  return loaded;
}

export async function deleteOllamaModel(baseURL, model, { signal, models, confirmedModel } = {}) {
  signal?.throwIfAborted();
  const installed = ollamaLists.get(models);
  if (baseURL !== localServers.ollama || model !== confirmedModel || !installed?.has(model) ||
      model.split('/').some(part => !part || part === '.' || part === '..')) {
    throw Error('Select and confirm one installed Ollama model.');
  }
  // A lost response may follow a successful deletion. Require a new lookup
  // before the same ID can be deleted again, including during this request.
  installed.delete(model);
  const result = await localRequest(ollamaAPI + 'delete', signal, deleteFailed, {
    method:'DELETE', headers:{'Content-Type':'application/json'}, body:JSON.stringify({model}),
  });
  if (result !== null && (typeof result !== 'object' || Array.isArray(result) || Object.keys(result).length)) {
    throw Error(deleteFailed);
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
  // Loading a local model and waiting behind another tab can take minutes.
  const local = Object.values(localServers).includes(baseURL);
  const timer = setTimeout(() => controller.abort(new Error('The model server timed out. Check the server and try again.')),
    local ? 300000 : 120000);
  try {
    onStatus?.(local ? 'Waiting for the local API. Loading a model can take several minutes.' :
      'Waiting for the selected model server…');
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
