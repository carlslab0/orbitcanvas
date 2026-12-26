import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setupLooks } from '../../web/ai/ai-looks.js';

function controls(t) {
  const globals = {
    document:{activeElement:null},
    localStorage:{getItem:() => null},
    matchMedia:() => new EventTarget(),
    ResizeObserver:class { disconnect() {} },
  };
  for (const [key,value] of Object.entries(globals)) {
    const original = Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value,configurable:true});
    t.after(() => {
      if (original) Object.defineProperty(globalThis,key,original);
      else delete globalThis[key];
    });
  }
  const fields = new Map();
  return name => {
    if (!fields.has(name)) fields.set(name,{
      parentElement:{prepend() {}, after() {}},
      querySelector:() => ({}), querySelectorAll:() => [],
      contains:() => false, replaceChildren() {}, setAttribute() {},
    });
    return fields.get(name);
  };
}

test('Undo uses the latest plan through failed previews and preserves later edits', t => {
  const el = controls(t), undo = el('undo-look'), remix = el('remix-deck');
  const first = {notes:'Draft'}, second = {variation:10};
  let plan = {direction:'gallery',variation:1,specs:[first,second]};
  let failed = false;
  const looks = setupLooks(new EventTarget(),el,null,{render});
  function render() {
    // Outline alignment can replace the plan before preview generation fails.
    plan = {...plan};
    if (failed) looks.invalidate(plan);
    else looks.update({plan,index:0,options:{}});
  }
  const variations = () => [plan.variation,...plan.specs.map(spec => spec.variation)];
  looks.start(plan);
  render();
  assert.equal(undo.disabled,true);
  el('remix-slide').onclick();
  remix.onclick();
  assert.deepEqual(variations(),[2,3,11]);

  failed = true;
  remix.onclick();
  assert.deepEqual(variations(),[3,4,12]);
  assert.equal(remix.disabled,true);
  assert.equal(el('saved-looks').inert,true);
  assert.equal(undo.disabled,false);
  // A stale event must not remix a torn-down preview or add a history entry.
  remix.onclick();
  assert.deepEqual(variations(),[3,4,12]);

  first.notes = 'Edited after failure';
  const added = {variation:42};
  plan = {...plan,specs:[second,added,first]};
  looks.invalidate(plan);
  undo.onclick();
  assert.deepEqual(variations(),[2,11,42,3]);
  assert.equal(remix.disabled,true);
  assert.equal(undo.disabled,false);

  failed = false;
  undo.onclick();
  assert.deepEqual(variations(),[1,10,42,2]);
  assert.equal(remix.disabled,false);
  assert.equal(el('saved-looks').inert,false);
  assert.equal(undo.disabled,false);
  undo.onclick();
  assert.deepEqual(variations(),[1,10,42,undefined]);
  assert.equal(plan.specs[2].notes,'Edited after failure');
  assert.equal(undo.disabled,true);
  looks.invalidate(plan);
  assert.equal(undo.disabled,true);
});

test('teardown and a new review cannot undo changes from the previous draft', t => {
  const el = controls(t), undo = el('undo-look');
  const plan = {direction:'gallery',variation:1,specs:[{}]};
  const looks = setupLooks(new EventTarget(),el,null,{render:() => looks.invalidate(plan)});
  looks.start(plan);
  looks.update({plan,index:0,options:{}});
  el('remix-deck').onclick();
  assert.equal(undo.disabled,false);
  looks.invalidate();
  assert.equal(undo.disabled,true);
  undo.onclick();
  assert.equal(plan.variation,2);

  const next = {direction:'editorial',variation:7,specs:[{}]};
  looks.start(next);
  looks.invalidate(next);
  assert.equal(undo.disabled,true);
  undo.onclick();
  assert.equal(next.variation,7);
});
