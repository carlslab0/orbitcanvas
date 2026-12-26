import test from 'node:test';
import assert from 'node:assert/strict';
// Initialize the same module graph as the editor in a German browser.
const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { languages: ['de-CH'] } });
const { languages, language, resolveLanguage, t } = await import('../../web/i18n/index.js');
if (descriptor) Object.defineProperty(globalThis, 'navigator', descriptor);
else delete globalThis.navigator;

test('interface locale follows browser preference order and accepts a stored override', () => {
  for (const tag of ['de', 'DE-at', 'de-Latn-DE', 'de_CH']) {
    assert.equal(resolveLanguage('auto', [tag, 'en']), 'de');
    assert.equal(resolveLanguage('en', [tag]), 'en');
  }
  assert.equal(resolveLanguage('auto', ['ja', 'en-AU', 'de']), 'en');
  assert.equal(resolveLanguage('unavailable', ['fr-CH', 'de-CH']), 'de');
  assert.equal(resolveLanguage('de', ['en']), 'de');
  assert.equal(resolveLanguage('auto', ['fr']), 'en');
  assert.equal(resolveLanguage(null), 'en');
});

test('missing keys fall back to source text and arguments stay literal', () => {
  assert.equal(t('Unknown message {1}, {0}', '$&', '{0}'), 'Unknown message {0}, $&');
  assert.equal(t('constructor'), 'constructor');
});

test('localized strings keep all placeholders and contain no executable markup', () => {
  const placeholders = value => (value.match(/\{\d+\}/g) || []).sort();
  for (const {messages} of languages) {
    for (const [source, translated] of Object.entries(messages)) {
      assert.ok(translated.trim(), source);
      assert.deepEqual(placeholders(translated), placeholders(source), source);
      assert.doesNotMatch(translated, /[<>"]/, source);
    }
  }
});

test('German UI keeps publication field names, story targets, and literal author text intact', async () => {
  assert.equal(language, 'de');
  assert.equal(t('File'), 'Datei');
  const { publication } = await import('../../web/files/sharing.js');
  const { createSampleDeck, newItem } = await import('../../web/core/model.js');
  const deck = createSampleDeck();
  deck.frames[0].title = 'Title';
  deck.frames[0].items.push(newItem('text', {text:'File', layerName:'private'}));
  deck.story[0].notes = 'private notes';
  const result = publication(deck);
  assert.equal(result.frames[0].title, 'Title');
  assert.equal(result.frames[0].items.at(-1).text, 'File');
  assert.deepEqual(result.story[0].target, deck.story[0].target);
  assert.ok(!JSON.stringify(result).includes('private'));
});
