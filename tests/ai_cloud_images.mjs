// Offline only. Instantiate the real module with a synthetic session setter
// confined to this test, then intercept every fetch, including key checks.
import { beforeEach, afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../ai-cloud.js', import.meta.url), 'utf8');
const fixture = '\nexport function connect(key) { session = {key, expires:Date.now() + 60000}; }';
const cloud = await import('data:text/javascript;base64,' + Buffer.from(source + fixture).toString('base64'));
const { cloudImage, customRouterImage, CLOUD_IMAGE_MODEL } = cloud;
const baseURL = 'https://openrouter.ai/api/v1', chat = baseURL + '/chat/completions';
const oauth = 'synthetic-temporary', custom = { baseURL, key:'synthetic-custom' };
const prompt = 'Draw a square illustration of a mint leaf.';
const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
const image = url => ({type:'image_url', image_url:{url}});
const reply = (url = png, extra = {}, reason = 'stop') => Response.json({
  choices:[{finish_reason:reason, message:{content:null, images:[image(url)], ...extra}}],
});
const credit = fields => Response.json({data:{
  limit:1, limit_remaining:0.99, limit_reset:null, expires_at:new Date(Date.now() + 60000).toISOString(), ...fields,
}});
const originalFetch = globalThis.fetch, originalWindow = globalThis.window;
let calls, respond;
beforeEach(() => {
  calls = [];
  globalThis.window = {isSecureContext:true};
  respond = url => url === baseURL + '/key' ? credit() : reply();
  globalThis.fetch = async (url, opts) => {
    calls.push({url, opts});
    return respond(url, opts);
  };
});
afterEach(() => {
  cloud.cloudDisconnect();
  globalThis.fetch = originalFetch;
  if (originalWindow === undefined) delete globalThis.window;
  else globalThis.window = originalWindow;
});

test('OAuth checks the credit limit before every image and only sends the approved prompt', async () => {
  await assert.rejects(cloudImage(prompt), /Connect/);
  cloud.connect(oauth);
  await assert.rejects(cloudImage(' '), /prompt/);
  await assert.rejects(cloudImage(prompt, {model:'openrouter/auto'}), /model/);
  assert.equal(calls.length, 0);
  const statuses = [];
  for (let i=0; i<2; i++) {
    assert.equal(await cloudImage(prompt, {onStatus:m=>statuses.push(m), notes:'private'}), png);
  }
  assert.deepEqual(calls.map(c=>c.url), [baseURL+'/key',chat,baseURL+'/key',chat]);
  for (const {url,opts} of calls) {
    assert.equal(opts.headers.Authorization, 'Bearer ' + oauth);
    assert.equal(opts.credentials, 'omit');
    assert.equal(opts.cache, 'no-store');
    assert.equal(opts.referrerPolicy, 'no-referrer');
    assert.equal(opts.redirect, 'error');
    if (url !== chat) {
      assert.equal(opts.body, undefined);
      continue;
    }
    assert.equal(opts.method, 'POST');
    assert.deepEqual(JSON.parse(opts.body), {
      model:CLOUD_IMAGE_MODEL, messages:[{role:'user', content:prompt}],
      modalities:['image','text'], image_config:{aspect_ratio:'1:1'},
      provider:{data_collection:'deny', allow_fallbacks:false}, plugins:[{id:'web', enabled:false}],
      stream:false, max_tokens:4096,
    });
  }
  assert.ok(!statuses.join(' ').includes(oauth) && !statuses.join(' ').includes(prompt));
});

test('invalid, revoked or spent OAuth keys never reach generation', async () => {
  for (const bad of [credit({limit_remaining:0}), credit({limit:5}), credit({limit_reset:'daily'}),
    credit({expires_at:'2000-01-01'}), credit({is_management_key:true}), new Response('', {status:401})]) {
    cloud.connect(oauth);
    respond = () => bad;
    await assert.rejects(cloudImage(prompt));
    assert.equal(cloud.cloudConnected(), false);
  }
  assert.ok(calls.every(c=>c.url === baseURL + '/key'));
});

test('custom credentials are restricted to the exact confirmed OpenRouter API, independent of OAuth', async () => {
  cloud.connect(oauth);
  for (const invalid of [null, '', 'http://openrouter.ai/api/v1', baseURL+'/', baseURL+'?test', baseURL+'#test',
    'https://openrouter.ai.example.test/api/v1', 'https://user@openrouter.ai/api/v1', 'https://example.test/']) {
    await assert.rejects(customRouterImage(prompt, {...custom, baseURL:invalid}), /address/);
  }
  for (const key of [undefined, '', '  ', 'a\r\nb', 'Bearer invalid']) {
    await assert.rejects(customRouterImage(prompt, {baseURL,key}), /key/);
  }
  await assert.rejects(customRouterImage(prompt + custom.key, custom), /key/);
  await assert.rejects(customRouterImage(prompt, {...custom, model:'test/image:online'}), /model/);
  assert.equal(calls.length, 0);
  assert.equal(await customRouterImage(prompt, custom), png);
  respond = () => new Response('',{status:401});
  await assert.rejects(customRouterImage(prompt, custom), /revoked/);
  assert.equal(cloud.cloudConnected(), true);
  assert.deepEqual(calls.map(c=>c.url), [chat,chat]);
  for (const {opts} of calls) assert.equal(opts.headers.Authorization, 'Bearer ' + custom.key);
});

test('only inline PNG, JPEG or WebP data with the corresponding signature reaches the decoder', async () => {
  // The adapter checks headers. The browser decodes and resizes the full image.
  const jpeg = 'data:image/jpeg;base64,' + btoa('\xff\xd8\xff\xe0\x00\x10JFIF\0' + 'x'.repeat(20));
  const webp = 'data:image/webp;base64,' + btoa('RIFF\x18\0\0\0WEBPVP8L' + 'x'.repeat(16));
  for (const url of [png,jpeg,webp]) {
    respond = () => reply(url);
    assert.equal(await customRouterImage(prompt,custom), url);
  }
  for (const url of [null, 'https://example.test/artwork.png', '//example.test/a', 'blob:test', 'data:image/svg+xml;base64,QQ==',
    'data:image/png;base64,' + btoa('<svg onload="alert(1)"/>'), jpeg.replace('jpeg','png'), webp.replace('webp','jpeg'),
    png + '#', png + 'A', png.replace('base64','text'), png.replace('png','gif')]) {
    respond = () => reply(url);
    await assert.rejects(customRouterImage(prompt, custom), /no usable image/);
  }
  assert.ok(calls.every(c=>c.url === chat));
});

test('refusals, tools, ambiguous images, redirects and errors never surface raw server data', async () => {
  const secret = custom.key + prompt;
  for (const bad of [reply(png,{refusal:secret}), reply(png,{tool_calls:[{}]}), reply(png,{function_call:{}}),
    reply(png,{},'length'), reply(png,{images:[]}), reply(png,{images:[image(png),image(png)]}),
    Response.redirect('https://example.test/'), Object.defineProperty(reply(), 'redirected', {value:true}),
    new Response(secret), new Response(secret,{status:402}), Response.json({error:{code:429,message:secret}}), null]) {
    respond = () => { if (!bad) throw Error(secret); return bad; };
    await assert.rejects(customRouterImage(prompt, custom), e => !e.message.includes(custom.key) && !e.message.includes(prompt));
  }
  assert.ok(calls.every(c=>c.url === chat));
});

test('oversized streams are cancelled even when Content-Length understates the body', async () => {
  let cancelled = false;
  const chunk = new Uint8Array(1024 * 1024);
  respond = () => new Response(new ReadableStream({
    pull(controller) { controller.enqueue(chunk); },
    cancel() { cancelled = true; },
  }), {headers:{'Content-Length':'10'}});
  await assert.rejects(customRouterImage(prompt, custom), /read/);
  assert.equal(cancelled, true);
  assert.equal(calls.length, 1);
});

test('abort before send, during generation, and timeout do not retry or leave the session busy', async t => {
  const abortError = {name:'AbortError'};
  cloud.connect(oauth);
  const first = new AbortController();
  await assert.rejects(cloudImage(prompt,{signal:first.signal,onStatus:()=>first.abort()}), abortError);
  await assert.rejects(customRouterImage(prompt,{...custom,signal:AbortSignal.abort()}), abortError);
  assert.equal(calls.length, 0);
  respond = (url,{signal}) => new Promise((resolve,reject) => signal.addEventListener('abort', ()=>reject(signal.reason)));
  const second = new AbortController();
  const waiting = customRouterImage(prompt,{...custom,signal:second.signal});
  await assert.rejects(cloudImage(prompt), /Cancel/);
  second.abort();
  await assert.rejects(waiting, abortError);
  t.mock.timers.enable({apis:['setTimeout']});
  const stalled = customRouterImage(prompt, custom);
  t.mock.timers.tick(120000);
  await assert.rejects(stalled, /timed out/);
  respond = () => reply();
  assert.equal(await customRouterImage(prompt, custom), png);
  assert.equal(calls.length, 3);
});
