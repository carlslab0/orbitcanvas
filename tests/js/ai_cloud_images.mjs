// Offline only. Instantiate the real module with a synthetic session setter
// confined to this test, then intercept every fetch, including key checks.
import { beforeEach, afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../../web/ai/ai-cloud.js', import.meta.url), 'utf8');
const fixture = '\nexport function connect(key) { session = {key, expires:Date.now() + 60000}; }';
const cloud = await import('data:text/javascript;base64,' + Buffer.from(source + fixture).toString('base64'));
const { cloudImage, customRouterImage, CLOUD_IMAGE_MODEL, CLOUD_IMAGE_MODELS } = cloud;
const baseURL = 'https://openrouter.ai/api/v1', images = baseURL + '/images';
const oauth = 'synthetic-temporary', custom = { baseURL, key:'synthetic-custom' };
const prompt = 'Draw a square illustration of a mint leaf.';
const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
const image = url => {
  const inline = /^data:([^;]+);base64,(.*)$/.exec(url);
  return inline ? {media_type:inline[1], b64_json:inline[2]} : {url};
};
const reply = (url = png, extra = {}) => Response.json({data:[image(url)], ...extra});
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
  assert.deepEqual(calls.map(c=>c.url), [baseURL+'/key',images,baseURL+'/key',images]);
  for (const {url,opts} of calls) {
    assert.equal(opts.headers.Authorization, 'Bearer ' + oauth);
    assert.equal(opts.credentials, 'omit');
    assert.equal(opts.cache, 'no-store');
    assert.equal(opts.referrerPolicy, 'no-referrer');
    assert.equal(opts.redirect, 'error');
    if (url !== images) {
      assert.equal(opts.body, undefined);
      continue;
    }
    assert.equal(opts.method, 'POST');
    assert.deepEqual(JSON.parse(opts.body), {
      model:CLOUD_IMAGE_MODEL, prompt, n:1, aspect_ratio:'1:1', response_format:'b64_json',
      provider:{data_collection:'deny', allow_fallbacks:false},
    });
  }
  assert.ok(!statuses.join(' ').includes(oauth) && !statuses.join(' ').includes(prompt));
});

test('only curated image models are sent and selecting another model never falls back', async () => {
  cloud.connect(oauth);
  assert.equal(CLOUD_IMAGE_MODEL, 'microsoft/mai-image-2.7-flash');
  assert.deepEqual(CLOUD_IMAGE_MODELS.map(m=>m.id), [CLOUD_IMAGE_MODEL, 'google/gemini-3.1-flash-lite-image']);
  for (const {id, name} of CLOUD_IMAGE_MODELS) {
    await assert.rejects(cloud.cloudGenerate(prompt, {model:id}), /text chat model/);
    await assert.rejects(cloudImage(prompt, {model:id + ':online'}), /image model/);
    const statuses = [];
    assert.equal(await customRouterImage(prompt, {...custom, model:id, onStatus:m=>statuses.push(m)}), png);
    assert.ok(statuses.some(s=>s.includes(name)));
    const {url,opts} = calls.at(-1);
    assert.equal(url, images);
    assert.deepEqual(JSON.parse(opts.body), {
      model:id, prompt, n:1, aspect_ratio:'1:1', response_format:'b64_json',
      provider:{data_collection:'deny', allow_fallbacks:false},
    });
  }
  assert.equal(calls.length, CLOUD_IMAGE_MODELS.length);
  for (const status of [404, 503]) {
    const before = calls.length;
    respond = () => Response.json({error:{code:status, message:custom.key}}, {status});
    await assert.rejects(customRouterImage(prompt, custom), error =>
      /privacy and account settings/.test(error.message) && !error.message.includes(custom.key));
    assert.equal(calls.length, before + 1);
  }
});

test('key snapshot includes only the last checked budget and never extends a tab session', async () => {
  cloud.connect(oauth);
  const { expires } = cloud.cloudKeyBudget();
  respond = url => url === images ? reply() : credit({limit:0.5, limit_remaining:0.25,
    expires_at:new Date(Date.now() + 3600000).toISOString()});
  await cloudImage(prompt);
  assert.deepEqual(cloud.cloudKeyBudget(), {limit:0.5, remaining:0.25, expires});
  cloud.cloudDisconnect();
  assert.equal(cloud.cloudKeyBudget(), null);
});

test('spending errors report known sources without relaying private content or retrying', async () => {
  for (const [source, status, message] of [
    ['openrouter_credits', 402, /available credits/],
    ['openrouter_in_flight_budget', 402, /settle/],
    ['openrouter_key_limit', 402, /key’s spending limit/],
    ['openrouter_workspace_budget', 403, /workspace budget/],
    ['openrouter_guardrail_budget', 403, /guardrail budget/],
    ['private source', 402, /OpenRouter credits/],
  ]) {
    const before = calls.length;
    respond = () => Response.json({error:{code:status,message:'private text',
      metadata:{limit_source:source,remedy_hint:'private hint'}}}, {status});
    await assert.rejects(customRouterImage(prompt, custom), error =>
      message.test(error.message) && !error.message.includes('private'));
    assert.equal(calls.length, before + 1);
  }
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
  assert.deepEqual(calls.map(c=>c.url), [images,images]);
  for (const {opts} of calls) assert.equal(opts.headers.Authorization, 'Bearer ' + custom.key);
});

test('only inline PNG, JPEG or WebP data with the corresponding signature reaches the decoder', async () => {
  // The adapter checks headers. The browser decodes and resizes the full image.
  const jpeg = 'data:image/jpeg;base64,' + btoa('\xff\xd8\xff\xe0\x00\x10JFIF\0' + 'x'.repeat(20));
  const webp = 'data:image/webp;base64,' + btoa('RIFF\x18\0\0\0WEBPVP8L' + 'x'.repeat(16));
  for (const url of [png,jpeg,webp]) {
    respond = () => reply(url);
    assert.equal(await customRouterImage(prompt,custom), url);
    respond = () => Response.json({data:[{b64_json:image(url).b64_json}]});
    assert.equal(await customRouterImage(prompt,custom), url);
  }
  for (const url of [null, 'https://example.test/artwork.png', '//example.test/a', 'blob:test', 'data:image/svg+xml;base64,QQ==',
    'data:image/png;base64,' + btoa('<svg onload="alert(1)"/>'), jpeg.replace('jpeg','png'), webp.replace('webp','jpeg'),
    png + '#', png + 'A', png.replace('base64','text'), png.replace('png','gif')]) {
    respond = () => reply(url);
    await assert.rejects(customRouterImage(prompt, custom), /no usable image/);
  }
  assert.ok(calls.every(c=>c.url === images));
});

test('refusals, unexpected formats, ambiguous images, redirects and errors never surface raw server data', async () => {
  const secret = custom.key + prompt;
  for (const bad of [reply(png,{refusal:secret}), reply(png,{data:[{...image(png), error:secret}]}),
    reply(png,{data:[{...image(png), url:'https://example.test/'}]}),
    reply(png,{data:[{b64_json:png}]}), reply(png,{data:[{b64_json:secret}]}),
    reply(png,{data:[]}), reply(png,{data:[image(png),image(png)]}),
    Response.json({choices:[{message:{images:[{type:'image_url', image_url:{url:png}}]}}]}),
    Response.redirect('https://example.test/'), Object.defineProperty(reply(), 'redirected', {value:true}),
    new Response(secret), new Response(secret,{status:402}), Response.json({error:{code:429,message:secret}}), null]) {
    respond = () => { if (!bad) throw Error(secret); return bad; };
    await assert.rejects(customRouterImage(prompt, custom), e => !e.message.includes(custom.key) && !e.message.includes(prompt));
  }
  assert.ok(calls.every(c=>c.url === images));
});

test('multi-megabyte image responses have a separate limit from text replies', async () => {
  const url = png.slice(0, -4) + 'AAAA'.repeat(600000);
  respond = () => reply(url);
  assert.equal(await customRouterImage(prompt, custom), url);
  assert.equal(calls.length, 1);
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
