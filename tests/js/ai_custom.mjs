import { test, afterEach, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { validateCustom, customGenerate } from '../../web/ai/ai-custom.js';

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
