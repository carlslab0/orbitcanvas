import test from 'node:test';
import assert from 'node:assert/strict';
import { CLOUD_IMAGE_MODEL } from '../../web/ai/ai-cloud.js';
import { setupPictureOptions, setupPictureReview } from '../../web/ai/ai-pictures.js';
import { alignSpecs, designInput, imageLimit, storyboard } from '../../web/ai/ai-storyboard.js';

function element() {
  return {
    children:[], value:'', setAttribute() {},
    append(...items) { this.children.push(...items); },
    replaceChildren() { this.children = []; }
  };
}

function review(t) {
  const previous = globalThis.document;
  globalThis.document = {createElement:element};
  t.after(() => {
    if (previous === undefined) delete globalThis.document;
    else globalThis.document = previous;
  });
  const fields = new Map(), batches = [];
  function el(name) {
    if (!fields.has(name)) fields.set(name,element());
    return fields.get(name);
  }
  el('auto-model').value = CLOUD_IMAGE_MODEL;
  el('picture-model').options = [{value:CLOUD_IMAGE_MODEL}];
  const options = setupPictureOptions(el);
  const pictures = setupPictureReview(el,{render:()=>true,generate:jobs=>batches.push(jobs)});
  function update(plan) { pictures.update(designInput(plan.outline,plan),plan,0); }
  function start(count,returned,mode='auto',layout='editorial') {
    el('count').value = String(count);
    el('picture-mode').value = mode;
    const request = {count,text:'Growing herbs',...options.take(true)};
    const slides = Array.from({length:returned},(_,i)=>({
      title:'Herb ' + i,detail:'Water the plant.',layout,imagePrompt:'Herb ' + i + ' in a pot.'
    }));
    const plan = storyboard(JSON.stringify({slides}),request);
    const mismatch = pictures.start(request,plan);
    update(plan);
    return {mismatch,plan,request};
  }
  return {el,batches,pictures,update,start};
}

test('short and long replies keep editable suggestions but require explicit generation', t => {
  const {el,batches,pictures,start} = review(t);
  for (const returned of [4,6]) {
    const {mismatch,request} = start(5,returned);
    assert.deepEqual(mismatch,{requested:5,returned});
    assert.equal(el('picture-mode').value,'review');
    assert.deepEqual(pictures.automatic(request.autoImages),[]);
    assert.equal(batches.length,0);
    assert.equal(el('picture-bar').hidden,false);
    const [label,prompt] = el('picture-list').children[0].children;
    assert.equal(label.children[0].checked,true);
    assert.equal(prompt.value,'Herb 0 in a pot.');
    prompt.value = 'Green basil in a blue pot.';
    prompt.oninput();
    assert.equal(el('picture-generate').disabled,false);
    el('picture-generate').onclick();
    assert.equal(batches.pop()[0].prompt,prompt.value);
  }
});

test('editing a short reply to the requested length cannot recover automatic consent', t => {
  const {pictures,start,update} = review(t);
  const {plan,request} = start(5,4);
  update(alignSpecs(plan.outline + '\nHarvest\n  Pick the leaves.',plan));
  assert.deepEqual(pictures.automatic(request.autoImages),[]);
});

test('a count warning is available even without picture slots or automatic consent', t => {
  const {el,start} = review(t);
  for (const mode of ['auto','review','off']) {
    assert.deepEqual(start(5,3,mode,'process').mismatch,{requested:5,returned:3});
    assert.equal(el('picture-bar').hidden,true);
  }
});

test('matching replies use only the current draft’s one-time allowance', t => {
  const {pictures,start} = review(t);
  start(5,4);
  for (const [count,limit] of [[3,1],[4,2],[5,2],[6,3],[7,3],[8,3]]) {
    assert.equal(imageLimit(count),limit);
    const {mismatch,request} = start(count,count);
    assert.equal(mismatch,null);
    assert.equal(request.autoImages,limit);
    assert.equal(pictures.automatic(request.autoImages).length,limit);
    assert.deepEqual(pictures.automatic(request.autoImages),[]);
  }
  start(5,5,'review');
  assert.deepEqual(pictures.automatic(2),[]);
});
