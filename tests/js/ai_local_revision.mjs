import assert from 'node:assert/strict';
import test from 'node:test';
import { localRevision } from '../../web/ai/ai-local-revision.js';
import { revisionBatches } from '../../web/ai/ai-revision-plan.js';

const fields = [
  {id:'8', frameId:'private-frame', label:'private-label', kind:'title', text:'Orbit in 2026', limit:160},
  {id:'3', ref:'private-ref', kind:'label', text:'Open "A"\nNext', limit:60}
];
const options = {action:'translate', target:'French (Canada)', text:'Keep “Orbit”.', gpu:true, compact:true};
const batches = revisionBatches(fields, options);

test('Qwen receives one plain field per request and no private metadata', () => {
  assert.equal(batches.length,2);
  assert.throws(()=>localRevision({fields},options),/one field/);
  const {prompt} = localRevision(batches[0],options);
  assert.match(prompt,/Translate.*French \(Canada\)/);
  assert.match(prompt,/numbers.*Keep “Orbit”/);
  assert.doesNotMatch(prompt,/private-|JSON|Open "A"/);
  assert.ok(prompt.endsWith('\nOrbit in 2026'));
});

test('each edit carries the chosen instruction', () => {
  for (const [action, expected] of [['improve', /Polish/], ['shorten', /Shorten/], ['custom', /as requested/]]) {
    const {prompt} = localRevision(batches[1],{...options,action});
    assert.match(prompt,expected);
    assert.ok(prompt.includes(options.text));
    assert.doesNotMatch(prompt,/French|Orbit in 2026/);
  }
});

test('plain text maps to the original ID and obeys shared review limits', () => {
  const {decode} = localRevision(batches[1],options);
  assert.deepEqual(decode('  Ouvrir "A"\r\nSuite  '),new Map([['3','Ouvrir "A"\nSuite']]));
  for (const value of [null, 2, {}, [], ' ', '<b>Next</b>', 'A\u0000B', 'a'.repeat(61), '<think>Thoughts</think>', '\x60\x60\x60json'])
    assert.throws(()=>decode(value));
});
