import test from 'node:test';
import assert from 'node:assert/strict';
import { linkedPictureMenu, pictureSource, resetLinkedPictures } from '../../web/canvas/linked-pictures.js';
import { mediaDisclosure } from '../../web/export/disclosure.js';
import { photoMarkup } from '../../web/canvas/photo.js';

const src = 'https://example.test/only-this.png?private=yes';
const deck = {frames:[{items:[{type:'image', src, mask:'oval'}]}]};

test('a blocked source has no image tag, URL or original bytes to disclose', () => {
  assert.equal(pictureSource(src), undefined);
  const html = photoMarkup(deck.frames[0].items[0], text => text);
  assert.doesNotMatch(html, /<img|example\.test|private/);
  assert.equal(mediaDisclosure(deck), '');
  const local = {type:'image', src:'data:image/png;base64,AAAA', mask:'oval'};
  assert.match(mediaDisclosure({frames:[{items:[local]}]}), /1 cropped or masked image/);
});

function control(t, request) {
  const confirm = globalThis.confirm;
  const fetch = globalThis.fetch;
  t.after(() => {
    resetLinkedPictures();
    globalThis.fetch = fetch;
    if (confirm) globalThis.confirm = confirm;
    else delete globalThis.confirm;
  });
  const button = {querySelector: () => ({})};
  globalThis.confirm = () => true;
  globalThis.fetch = request;
  const messages = [];
  linkedPictureMenu(button, deck, {close() {}, repaint() {}, notify: message => messages.push(message)});
  return {button, messages};
}

test('the byte limit applies to the actual stream regardless of advertised size', async t => {
  let cancelled = false, options;
  const {button, messages} = control(t, (url, init) => {
    options = init;
    const body = new ReadableStream({
      start(controller) { controller.enqueue(new Uint8Array(2 * 1024 ** 2 + 1)); },
      cancel() { cancelled = true; },
    });
    return new Response(body, {headers:{'Content-Type':'image/png', 'Content-Length':'10'}});
  });
  await button.onclick();
  assert.equal(options.credentials, 'omit');
  assert.equal(options.redirect, 'error');
  assert.equal(options.cache, 'no-store');
  assert.equal(options.referrerPolicy, 'no-referrer');
  assert.ok(cancelled);
  assert.equal(pictureSource(src), undefined);
  assert.match(messages.at(-1), /could not be loaded/);
});

test('a project switch cancels in-flight requests and suppresses late status changes', async t => {
  let signal;
  const {button, messages} = control(t, (url, init) => new Promise((resolve, reject) => {
    signal = init.signal;
    signal.addEventListener('abort', () => reject(signal.reason));
  }));
  const pending = button.onclick();
  resetLinkedPictures();
  await pending;
  assert.ok(signal.aborted);
  assert.equal(messages.length, 1);
  assert.equal(pictureSource(src), undefined);
});
