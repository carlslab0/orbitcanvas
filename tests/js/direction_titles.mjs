import test from 'node:test';
import assert from 'node:assert/strict';
import { designPalette, designSlides } from '../../web/ai/ai-design.js';
import { createBlankDeck, parseDeck } from '../../web/core/model.js';
import { assembleChapters, draftRows, layoutChapters, prepareChapters } from '../../web/story/chapters.js';

const lesson = [
  ['Wasserkreislauf', 'Wie kommt Wasser in den Himmel?'],
  ['Verdunstung und Wolkenbildung', 'Die Sonne erwärmt das Meer'],
  ['Regen', 'Ein Tropfen fällt zu Boden'],
  ['Versickerung', 'Wasser im Boden'],
  ['Grundwasser und Trinkwasserversorgung', 'Woher kommt unser Trinkwasser?'],
  ['Flüsse und Meere', 'Der Weg zurück ins Meer']
];

for (const count of [3, 6]) {
  test('a ' + count + '-chapter lesson keeps German compounds intact and linked', () => {
    const design = {presentationStyle:'zoom', theme:'Midnight', direction:'gallery', palette:designPalette('Midnight')};
    const source = lesson.slice(0,count).map(([chapter,title]) => ({chapter,title}));
    const slides = designSlides(source,design);
    const original = structuredClone(slides);
    const rows = prepareChapters(draftRows(slides),'zoom');
    const deck = createBlankDeck();
    const plan = layoutChapters(deck,rows,'map',design);
    const next = assembleChapters(deck,plan);
    assert.deepEqual(slides,original);
    assert.deepEqual(parseDeck(JSON.stringify(next)),next);
    const titles = source.map(({chapter},i) => {
      const item = plan.hubs[0].items.find(item => item.type === 'text' && item.text === chapter);
      assert.equal(item.jumpId,slides[i].stop.id);
      return item;
    });
    // Conservative widths in em from the system sans bold face in Chromium.
    // Test the longest words independently from the designer's Node estimator.
    for (const [index,em] of [[0,8.1],[1,7.6],[4,12]]) {
      if (index >= count) continue;
      const item = titles[index];
      assert.ok(item.fontSize * em <= item.w,item.text);
      assert.ok(item.fontSize >= 16,item.text);
    }
    assert.equal(titles[2].fontSize,34);
  });
}
