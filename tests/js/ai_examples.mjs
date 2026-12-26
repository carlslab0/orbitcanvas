import test from 'node:test';
import assert from 'node:assert/strict';
import { exampleBrief, sampleOutline } from '../../web/ai/ai-examples.js';
import { directions, narratives } from '../../web/ai/ai-direction.js';
import { storyboard, designInput } from '../../web/ai/ai-storyboard.js';
import { designSlides } from '../../web/ai/ai-design.js';
import { outlineSource } from '../../web/story/chapters.js';

test('each narrative has a distinct brief in English and German', () => {
  const examples = new Set();
  for (const language of ['en', 'de']) {
    for (const narrative of narratives.filter(name => name !== 'auto')) {
      const brief = exampleBrief(narrative, language);
      assert.ok(brief.trim() && !examples.has(brief), narrative);
      examples.add(brief);
    }
    for (const name of ['auto', 'unknown', 'constructor', '__proto__']) {
      assert.equal(exampleBrief(name, language), exampleBrief('explain', language));
    }
  }
  assert.equal(exampleBrief('pitch', 'fr'), exampleBrief('pitch', 'en'));
  assert.equal(sampleOutline('fr'), sampleOutline('en'));
});

test('both sample outlines parse as five slides with details in two chapters', () => {
  for (const [language, chapters] of [
    ['en', ['City lights', 'The night shift']],
    ['de', ['Stadtlichter', 'Die Nachtschicht']],
  ]) {
    const rows = outlineSource(sampleOutline(language));
    assert.deepEqual(rows.map(row => row.chapter), [chapters[0], '', chapters[1], '', '']);
    assert.equal(new Set(rows.map(row => row.title)).size, 5);
    assert.ok(rows.every(row => row.frame.items[0]?.text.trim()));
  }
});

test('the sample keeps its text across directions and respects reduced motion', () => {
  for (const language of ['en', 'de']) {
    const text = sampleOutline(language);
    for (const direction of directions) {
      const plan = storyboard(text, {text, direction, language});
      assert.equal(plan.outline, text);
      const rows = designInput(text, plan);
      const slides = designSlides(rows, plan);
      assert.ok(slides.every(slide => slide.stop.effects.length > 0));
      assert.ok(new Set(slides.map(slide => slide.motionSettings.animation)).size > 1);
      const still = designSlides(rows, {...plan, reducedMotion:true});
      assert.ok(still.every(slide => !slide.stop.effects.length && slide.stop.transition.travel === 'cut'));
    }
  }
});
