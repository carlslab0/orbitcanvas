import test from 'node:test';
import assert from 'node:assert/strict';
import { sampleOutline } from '../../web/ai/ai-examples.js';
import { outlinePlan } from '../../web/ai/ai-outline.js';
import { creativeDirection } from '../../web/ai/ai-direction.js';
import { illustration } from '../../web/ai/ai-design-art.js';
import { palettes } from '../../web/ai/ai-palettes.js';

function editions(visual,theme) {
  const versions = [0,1].map(variation=>illustration(visual,0,0,400,palettes[theme],variation));
  for (const parts of versions) {
    assert.ok(parts.length > 6);
    assert.equal(new Set(parts.map(p=>p.groupId)).size,1);
    assert.ok(parts.every(p=>p.x>=0 && p.y>=0 && p.x+p.w<=400 && p.y+p.h<=400));
    assert.ok(parts.every(p=>['drawing','circle','shape'].includes(p.type)));
  }
  const shapes = parts => parts.map(({x,y,w,h,ink})=>[x,y,w,h,ink]);
  assert.notDeepEqual(...versions.map(shapes));
}

test('rain is editable, can be requested and does not displace unrelated topics',()=>{
  for (const title of ['Wasserkreislauf','Water cycle','Rainfall','Niederschlag']) {
    const plan = outlinePlan(title+'\n  Clouds and rivers\nNext\nLast');
    assert.equal(plan.specs[0].visual,'rain');
    assert.equal(plan.theme,'Harbor');
  }
  assert.equal(creativeDirection({text:'Auf jeder Folie denselben Regen.'}).fixedVisual,'rain');
  assert.notEqual(outlinePlan('Rainbow trout').specs[0].visual,'rain');
  assert.equal(outlinePlan('Regen',{theme:'Plum'}).theme,'Plum');
  editions('rain','Harbor');
});

test('the water lesson distinguishes falling rain from invisible vapour even after a quiet slide',()=>{
  editions('evaporation','Harbor');
  for (const language of ['de','en']) for (const variation of [0,1,2,3,7,17]) {
    const {specs} = outlinePlan(sampleOutline(language,'water'),{variation});
    assert.deepEqual([0,1,3,5].map(i=>specs[i].visual),['rain','evaporation','rain','evaporation']);
    assert.equal(specs[2].layout,'statement');
  }
  assert.equal(creativeDirection({text:'Keep the same rain on every slide.'}).fixedVisual,'rain');
});
