import { test, afterEach, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { validateCustom, customGenerate, listLocalModels, ollamaStatus, deleteOllamaModel } from '../../web/ai/ai-custom.js';

const local = { baseURL: 'http://localhost:11434/v1', model: 'llama3.2:3b' };
const fake = 'synthetic-credential';
const api = { baseURL:'https://api.openai.com/v1', model:'gpt-4.1-mini', key:fake };
const topic = 'A synthetic prompt';
const mock = (content = ' Output ', fields = {}) => Response.json({
  choices:[{ finish_reason:'stop', message:{ content, ...fields } }],
});
const realFetch = globalThis.fetch;
let sent;
beforeEach(() => {
  sent = [];
  globalThis.fetch = async (url, opts) => { sent.push({ url, opts }); return mock(); };
});
afterEach(() => { globalThis.fetch = realFetch; });

test('normalizes HTTPS and canonical loopback addresses, including local model tags', () => {
  assert.deepEqual(validateCustom({ ...local, baseURL:' HTTP://LOCALHOST:11434/v1/ ', key:' ' }), { ...local, key:'' });
  for (const baseURL of ['http://127.0.0.1:1234/v1', 'http://[::1]:11434/v1', 'https://proxy.example.net/app/v1']) {
    assert.equal(validateCustom({ ...local, baseURL }).baseURL, baseURL);
  }
  assert.deepEqual(validateCustom({ ...api, model:'  team/Model-7b:q4_K_M ', key:' ' + fake }), {
    ...api, model:'team/Model-7b:q4_K_M',
  });
  assert.equal(sent.length, 0);
});

test('rejects ambiguous hosts, redirects disguised as addresses, secrets in URL and header injection before sending', async () => {
  for (const baseURL of [
    '', '/v1', 'http://example.test/v1', 'http://127.0.0.1.example.org', 'http://localhost.evil.test',
    'http://0.0.0.0/v1', 'http://127.1', 'http://2130706433', 'https://user:pass@api.test',
    'https://@api.test', 'https://api.test/v1?token=unsafe', 'https://api.test/v1#x', 'https://api.test/?',
    'https://api.test/v1/../path', 'https://api.test/%2e%2e/', 'https://api.test/%2Ftest', 'https://api.test\\url',
    'file:///v1', 'javascript:alert(1)', 'https://api.test/v1/chat/completions', 'https://api.test/' + fake,
  ]) await assert.rejects(customGenerate(topic, { ...api, baseURL }), e => !e.message.includes(fake));
  for (const extra of [{ model:'' }, { model:'a b' }, { model:'x\nAuthorization' }, { key:'' }, { key:null },
                       { key:'Bearer unwanted' }, { key:fake + '\r\nX-Leak: true' }]) {
    await assert.rejects(customGenerate(topic, { ...api, ...extra }), e => !e.message.includes(fake));
  }
  await assert.rejects(customGenerate('', api));
  assert.equal(sent.length, 0);
});

test('OpenAI, Ollama, LM Studio and custom requests use only the selected host, key and model', async () => {
  for (const settings of [api, local, {baseURL:'http://127.0.0.1:1234/v1',model:'test'},
                          {baseURL:'https://trusted.example.org/proxy/v1',model:'company/test',key:fake}]) {
    const status = [];
    assert.equal(await customGenerate(topic, { ...settings, onStatus:m => status.push(m) }), 'Output');
    assert.equal(sent.length, 1);
    const {url, opts} = sent.pop();
    assert.equal(url, settings.baseURL + '/chat/completions');
    assert.equal(opts.headers.Authorization, settings.key ? 'Bearer ' + settings.key : undefined);
    assert.equal(opts.method, 'POST');
    assert.equal(opts.redirect, 'error');
    assert.equal(opts.referrerPolicy, 'no-referrer');
    assert.equal(opts.credentials, 'omit');
    assert.equal(opts.cache, 'no-store');
    assert.equal(opts.mode, 'cors');
    assert(!JSON.stringify(status).includes(fake));
    assert.deepEqual(JSON.parse(opts.body), {
      model:settings.model, messages:[{role:'user', content:topic}], stream:false,
      ...(settings === api ? {max_completion_tokens:4096, store:false} : {max_tokens:4096}),
    });
  }
});

test('only local server presets get extra loading time', async t => {
  const timer = t.mock.method(globalThis,'setTimeout');
  for (const [settings,delay] of [[local,300000],[{...local,baseURL:'http://localhost:1234/v1'},300000],[api,120000]]) {
    const status = [];
    await customGenerate(topic, {...settings,onStatus:message=>status.push(message)});
    assert.equal(timer.mock.calls.at(-1).arguments[1],delay);
    assert.equal(status[0].includes('local API'),settings !== api);
  }
});

test('untrusted content, tool requests, excessive size and errors cannot echo keys or prompts', async () => {
  const confidential = fake + topic;
  for (const response of [
    mock(confidential), mock('text', {tool_calls:[{}]}), mock('text', {refusal:'no'}),
    mock('x'.repeat(1024 * 1024)), mock(' '), new Response('<html>' + confidential),
    Response.json({ choices:[{ finish_reason:'length', message:{content:'Partial'} }] }),
    Response.json({error:confidential}), new Response(confidential, {status:403}),
    new Response(confidential, {status:429}), Response.redirect('https://elsewhere.test/'),
    null,
  ]) {
    globalThis.fetch = async () => {
      if (!response) throw Error(confidential);
      return response;
    };
    await assert.rejects(customGenerate(topic, api), e => !e.message.includes(fake) && !e.message.includes(topic));
  }
});

test('preflight cancellation and in-flight abort do not start a second request', async () => {
  const controller = new AbortController();
  await assert.rejects(customGenerate(topic, { ...api, signal:AbortSignal.abort() }), {name:'AbortError'});
  assert.equal(sent.length, 0);
  globalThis.fetch = (url, opts) => new Promise((resolve, reject) => {
    sent.push(url);
    opts.signal.addEventListener('abort', () => reject(new Error('private data')));
  });
  const result = customGenerate(topic, { ...api, signal:controller.signal });
  controller.abort();
  await assert.rejects(result, { name:'AbortError' });
  assert.equal(sent.length, 1);
});

test('model lookup is a credential-free GET limited to the two local presets', async () => {
  for (const baseURL of [api.baseURL, 'http://localhost:3000/v1', 'http://localhost:11434/v1/other',
    'http://127.0.0.1:11434/v1', 'http://localhost.evil.test:11434/v1', local.baseURL + '?' + fake]) {
    await assert.rejects(listLocalModels(baseURL), e => !e.message.includes(fake));
  }
  assert.equal(sent.length, 0);
  globalThis.fetch = async (url, opts) => {
    sent.push({url, opts});
    return Response.json({data:[
      {id:'team/model_7B:Q4_K_M'}, {id:'gemma4:12b-mlx'}, {id:'gemma4:12b-mlx'}, {id:' ambiguous '},
      null, {id:123}, {id:'a//b'}, {id:'invalid model'}, {id:'x'.repeat(257)}, {id:'<html>'}, {id:'a\nb'},
    ]});
  };
  for (const baseURL of [local.baseURL, 'http://localhost:1234/v1']) {
    assert.deepEqual(await listLocalModels(baseURL, {key:fake, prompt:topic}), ['gemma4:12b-mlx', 'team/model_7B:Q4_K_M']);
    assert.equal(sent.length, 1);
    const {url, opts} = sent.pop();
    assert.equal(url, baseURL + '/models');
    assert.equal(opts.method, 'GET');
    assert.equal(opts.headers, undefined);
    assert.equal(opts.body, undefined);
    assert.equal(opts.redirect, 'error');
    assert.equal(opts.referrerPolicy, 'no-referrer');
    assert.equal(opts.credentials, 'omit');
    assert.equal(opts.cache, 'no-store');
    assert.equal(opts.mode, 'cors');
  }
});

test('model lookup distinguishes empty lists and hides malformed or oversized server replies', async () => {
  for (const data of [[], [{id:'bad id'}]]) {
    globalThis.fetch = async () => Response.json({data});
    await assert.rejects(listLocalModels(local.baseURL), /No compatible models found/);
  }
  const valid = {data:[{id:'model'}]};
  const redirected = Object.defineProperty(Response.json(valid), 'redirected', {value:true});
  for (const response of [
    Response.json({data:fake}), Response.json({...valid, error:fake}), new Response(fake, {status:403}),
    Response.redirect('https://elsewhere.test/'), redirected,
    new Response('<html>' + fake), Response.json({...valid, info:'x'.repeat(1024 * 1024)}),
  ]) {
    globalThis.fetch = async () => response;
    await assert.rejects(listLocalModels(local.baseURL), e => e.message.startsWith('Could not read the local model list') && !e.message.includes(fake));
  }
  globalThis.fetch = async () => { throw Error(fake); };
  await assert.rejects(listLocalModels(local.baseURL), e => e.message.startsWith('Could not reach the model server') && !e.message.includes(fake));
});

test('model lookup respects cancellation and times out after eight seconds without retrying', async t => {
  await assert.rejects(listLocalModels(local.baseURL, {signal:AbortSignal.abort()}), {name:'AbortError'});
  assert.equal(sent.length, 0);
  globalThis.fetch = (url, {signal}) => new Promise((resolve, reject) => {
    sent.push(signal);
    signal.addEventListener('abort', () => reject(Error(fake)));
  });
  const controller = new AbortController();
  const lookup = listLocalModels(local.baseURL, {signal:controller.signal});
  controller.abort();
  await assert.rejects(lookup, {name:'AbortError'});
  t.mock.timers.enable({apis:['setTimeout']});
  const timed = listLocalModels(local.baseURL);
  t.mock.timers.tick(7999);
  assert.equal(sent[1].aborted, false);
  t.mock.timers.tick(1);
  await assert.rejects(timed, /Could not reach the model server/);
  assert.equal(sent.length, 2);
});

test('Ollama status returns only resident memory bytes, keeping zero distinct from unknown', async () => {
  for (const base of ['http://localhost:1234/v1', api.baseURL, 'http://localhost:11434', local.baseURL + '/']) {
    await assert.rejects(ollamaStatus(base), /Ollama status/);
  }
  await assert.rejects(ollamaStatus(local.baseURL, {signal:AbortSignal.abort()}), {name:'AbortError'});
  assert.equal(sent.length, 0);
  globalThis.fetch = async (url, opts) => {
    sent.push({url, opts});
    return Response.json({models:[
      {name:'gemma4:12b-mlx', size:9000000000, size_vram:8000000000, digest:fake},
      {model:'other', size:1024, size_vram:0},
      {name:'unknown', size:-1, size_vram:'123'},
    ]});
  };
  const result = await ollamaStatus(local.baseURL, {key:fake});
  assert.deepEqual(result, new Map([
    ['gemma4:12b-mlx', {size:9000000000, vram:8000000000}],
    ['other', {size:1024, vram:0}],
    ['unknown', {size:null, vram:null}],
  ]));
  assert.equal(sent.length, 1);
  const {url, opts} = sent[0];
  assert.equal(url, 'http://localhost:11434/api/ps');
  assert.equal(opts.method, 'GET');
  assert(!opts.headers && !opts.body);
  assert.equal(opts.redirect, 'error');
  assert.equal(opts.credentials, 'omit');
  assert.equal(opts.referrerPolicy, 'no-referrer');
  globalThis.fetch = async () => Response.json({models:[]});
  assert.equal((await ollamaStatus(local.baseURL)).size, 0);
  for (const reply of [{models:[null]}, {models:fake}, {error:fake}]) {
    globalThis.fetch = async () => Response.json(reply);
    await assert.rejects(ollamaStatus(local.baseURL), e => e.message.includes('Ollama status') && !e.message.includes(fake));
  }
});

test('deletion requires an exact confirmed ID from the Ollama picker and cannot be replayed', async () => {
  const lmStudio = 'http://localhost:1234/v1';
  const model = 'team/demonstration:small';
  globalThis.fetch = async () => Response.json({data:[{id:model}, {id:'other'}, {id:'a/../b'}]});
  const models = await listLocalModels(local.baseURL);
  const foreign = await listLocalModels(lmStudio);
  const approved = {models, confirmedModel:model, key:fake};
  globalThis.fetch = async (url, opts) => {
    sent.push({url, opts});
    return new Response(null, {status:200});
  };
  models.push('forged');
  for (const [base, id, options] of [
    [lmStudio, model, approved], [api.baseURL, model, approved], [local.baseURL, model, {models}],
    [local.baseURL, model, {...approved, models:foreign}], [local.baseURL, model, {...approved, models:[model]}],
    [local.baseURL, 'other', approved], [local.baseURL, 'forged', {models, confirmedModel:'forged'}],
    [local.baseURL, 'a/../b', {models, confirmedModel:'a/../b'}],
  ]) await assert.rejects(deleteOllamaModel(base, id, options), /Select and confirm/);
  await assert.rejects(deleteOllamaModel(local.baseURL, model, {...approved, signal:AbortSignal.abort()}), {name:'AbortError'});
  assert.equal(sent.length, 0);
  const deleting = deleteOllamaModel(local.baseURL, model, approved);
  await assert.rejects(deleteOllamaModel(local.baseURL, model, approved), /Select and confirm/);
  await deleting;
  assert.equal(sent.length, 1);
  const {url, opts} = sent[0];
  assert.equal(url, 'http://localhost:11434/api/delete');
  assert.equal(opts.method, 'DELETE');
  assert.deepEqual(opts.headers, {'Content-Type':'application/json'});
  assert.deepEqual(JSON.parse(opts.body), {model});
  assert.equal(opts.redirect, 'error');
  assert.equal(opts.credentials, 'omit');
  assert.equal(opts.referrerPolicy, 'no-referrer');
  assert.equal(opts.cache, 'no-store');
});

test('an uncertain Ollama deletion never echoes a response or repeats a request', async () => {
  const model = 'demo:latest';
  for (const response of [null, new Response(fake, {status:404}), Response.json({error:fake}),
    Response.redirect('https://elsewhere.test/'), new Response('<html>' + fake)]) {
    let attempts = 0;
    globalThis.fetch = async (url, opts) => {
      if (opts.method === 'GET') return Response.json({data:[{id:model}]});
      attempts++;
      if (!response) throw Error(fake);
      return response;
    };
    const models = await listLocalModels(local.baseURL);
    const remove = () => deleteOllamaModel(local.baseURL, model, {models, confirmedModel:model});
    await assert.rejects(remove(), e => e.message.startsWith('Could not confirm deletion') && !e.message.includes(fake));
    await assert.rejects(remove(), /Select and confirm/);
    assert.equal(attempts, 1);
  }
});

test('local model management is blocked in insecure browser contexts', async () => {
  const model = 'demo:latest';
  globalThis.fetch = async () => Response.json({data:[{id:model}]});
  const models = await listLocalModels(local.baseURL);
  globalThis.fetch = async url => { sent.push(url); };
  const previous = globalThis.isSecureContext;
  globalThis.isSecureContext = false;
  try {
    await assert.rejects(listLocalModels(local.baseURL), /HTTPS or localhost/);
    await assert.rejects(ollamaStatus(local.baseURL), /HTTPS or localhost/);
    await assert.rejects(deleteOllamaModel(local.baseURL, model, {models, confirmedModel:model}), /HTTPS or localhost/);
    assert.equal(sent.length, 0);
  } finally {
    if (previous === undefined) delete globalThis.isSecureContext;
    else globalThis.isSecureContext = previous;
  }
});
