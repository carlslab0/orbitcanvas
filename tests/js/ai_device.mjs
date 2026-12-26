import assert from 'node:assert/strict';
import { beforeEach, afterEach, test } from 'node:test';
import { deviceAvailability, deviceGenerate } from '../../web/ai/ai-device.js';

beforeEach(() => {
  globalThis.isSecureContext = true;
  navigator.userActivation = { isActive: true };
  globalThis.LanguageModel = {
    availability: async () => 'available',
    create: async () => ({ prompt: async () => 'Draft', destroy() {} }),
  };
});

afterEach(() => {
  delete globalThis.isSecureContext;
  delete navigator.userActivation;
  delete globalThis.LanguageModel;
});

test('requires a secure context and a complete browser API', async () => {
  globalThis.isSecureContext = false;
  assert.match((await deviceAvailability()).message, /HTTPS/);
  await assert.rejects(deviceGenerate('Topic'), /localhost/);
  globalThis.isSecureContext = true;
  for (const api of [undefined, { create() {} }, { availability() {} }]) {
    globalThis.LanguageModel = api;
    assert.equal((await deviceAvailability()).state, 'unavailable');
    await assert.rejects(deviceGenerate('Topic'), /Chrome/);
  }
});

test('availability never downloads, handles every documented state, and fails closed', async () => {
  let created = false;
  LanguageModel.create = () => { created = true; };
  for (const [status, state] of Object.entries({
    available: 'ready', downloadable: 'download', downloading: 'downloading',
    unavailable: 'unavailable', unknown: 'unavailable',
  })) {
    LanguageModel.availability = async () => status;
    const result = await deviceAvailability();
    assert.equal(result.state, state);
    assert.ok(result.message);
  }
  LanguageModel.availability = async () => { throw new DOMException('private', 'SecurityError'); };
  assert.match((await deviceAvailability()).message, /permissions/);
  assert.equal(created, false);
});

test('starts in the click, reuses language options, forwards progress and cleans up', async () => {
  const { signal } = new AbortController();
  const monitor = new EventTarget();
  const emit = loaded => monitor.dispatchEvent(Object.assign(new Event('downloadprogress'), { loaded }));
  const progress = [];
  let probe, options, destroyed = 0;
  LanguageModel.availability = async config => { probe = config; return 'downloadable'; };
  await deviceAvailability('ja');
  assert.deepEqual(probe.expectedInputs, [{ type: 'text', languages: ['en', 'ja'] }]);
  assert.deepEqual(probe.expectedOutputs, [{ type: 'text', languages: ['ja'] }]);
  LanguageModel.create = async config => {
    options = config;
    config.monitor(monitor);
    for (const loaded of [0, NaN, 0.6, 1]) emit(loaded);
    return {
      prompt(text, opts) {
        assert.equal(text, 'Topic');
        assert.equal(opts.signal, signal);
        return '下書き';
      },
      destroy() { destroyed++; },
    };
  };
  const result = deviceGenerate('Topic', { language: 'ja', signal, onProgress: v => progress.push(v) });
  assert.ok(options, 'create was called before the first await');
  assert.deepEqual(options.expectedInputs, probe.expectedInputs);
  assert.deepEqual(options.expectedOutputs, probe.expectedOutputs);
  assert.equal(options.signal, signal);
  assert.equal(await result, '下書き');
  emit(0.9);
  assert.deepEqual(progress, [0, 0.6, 1]);
  assert.equal(destroyed, 1);
});

test('without activation only an already available model may start', async () => {
  navigator.userActivation.isActive = false;
  for (const state of ['downloadable', 'downloading']) {
    LanguageModel.availability = async () => state;
    await assert.rejects(deviceGenerate('Topic'), /Click/);
  }
  LanguageModel.availability = async options => {
    assert.deepEqual(options.expectedOutputs[0].languages, ['en']);
    return 'available';
  };
  assert.equal(await deviceGenerate('Topic'), 'Draft');
});

test('abort before, during and immediately after session creation never prompts', async () => {
  let created = 0, prompted = 0, destroyed = 0;
  for (const stage of ['before', 'during', 'after']) {
    const controller = new AbortController();
    if (stage === 'before') controller.abort();
    LanguageModel.create = async ({ signal }) => {
      created++;
      controller.abort();
      if (stage === 'during') signal.throwIfAborted();
      return { prompt() { prompted++; }, destroy() { destroyed++; } };
    };
    await assert.rejects(deviceGenerate('Topic', { signal: controller.signal }), { name: 'AbortError' });
  }
  assert.deepEqual([created, prompted, destroyed], [2, 0, 1]);
});

test('a late response after cancellation is discarded even if the session ignores its signal', async () => {
  const controller = new AbortController();
  let destroyed = false;
  LanguageModel.create = async () => ({
    prompt() { controller.abort(); return 'Late reply'; },
    destroy() { destroyed = true; },
  });
  await assert.rejects(deviceGenerate('Topic', { signal: controller.signal }), { name: 'AbortError' });
  assert.ok(destroyed);
});

test('each failed attempt releases its own session and explains recovery without exposing input', async () => {
  let destroyed = 0;
  for (const [name, pattern] of [
    ['QuotaExceededError', /shorter/], ['NotReadableError', /filtered/],
    ['NotAllowedError', /permissions/], ['UnknownError', /restart/], [null, /no text/],
  ]) {
    LanguageModel.create = async () => ({
      prompt() { if (name) throw new DOMException('private', name); return ' '; },
      destroy() { destroyed++; },
    });
    await assert.rejects(deviceGenerate('private'), error =>
      pattern.test(error.message) && !error.message.includes('private'));
  }
  assert.equal(destroyed, 5);
});
