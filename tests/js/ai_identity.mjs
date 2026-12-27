import test from 'node:test';
import assert from 'node:assert/strict';
import { alignSpecs, designInput } from '../../web/ai/ai-storyboard.js';
import { outlinePlan } from '../../web/ai/ai-outline.js';

test('swapping chapters keeps duplicate headings, photos and cues with each city', () => {
  const berlin = '# Berlin\nFazit\n  Bericht\nAusblick';
  const hamburg = '# Hamburg\nFazit\n  Bericht\nAusblick';
  const plan = outlinePlan(berlin+'\n'+hamburg);
  plan.specs.forEach((spec,i) => {
    spec.notes = ['BE 1','BE 2','HH 1','HH 2'][i];
    spec.image = {src:spec.notes};
  });
  const shifted = alignSpecs(hamburg+'\n'+berlin,plan);
  const input = designInput(shifted.outline,shifted);
  assert.deepEqual(input.map(row=>row.notes),['HH 1','HH 2','BE 1','BE 2']);
  for (const [i,old] of [2,3,0,1].entries()) assert.equal(shifted.specs[i],plan.specs[old]);
  const cut = alignSpecs(berlin,shifted);
  assert.equal(cut.specs[1],plan.specs[1]);
  const restored = alignSpecs(berlin+'\n'+hamburg,cut);
  plan.specs.forEach((spec,i)=>assert.equal(restored.specs[i],spec));
});

test('a newly inserted duplicate cannot take another chapter’s speaker notes', () => {
  const plan = outlinePlan('# Berlin\nIntro\n# Hamburg\nFazit');
  plan.specs[1].notes = 'Hamburger Zahlen';
  const inserted = alignSpecs('# Berlin\nIntro\nFazit\n# Hamburg\nFazit',plan);
  assert.equal(inserted.specs[1].notes,undefined);
  assert.equal(inserted.specs[2],plan.specs[1]);
});

test('chapter context breaks ties when only the title or the detail survives', () => {
  const plan = outlinePlan('# One\nIntro\n  First\nEnd\n  Shared\n# Two\nIntro\n  Second\nEnd\n  Shared');
  const moved = alignSpecs('# Two\nIntro\n  Changed\nBye\n  Shared\n# One\nIntro\n  New\nFinish\n  Shared',plan);
  for (const [i,old] of [2,3,0,1].entries()) assert.equal(moved.specs[i],plan.specs[old]);
});
