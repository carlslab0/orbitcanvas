import test from 'node:test';
import assert from 'node:assert/strict';
import { pictureExclusion } from '../../web/ai/ai-brief.js';
import { designInput, imageSuggestions, storyboard, storyPrompt } from '../../web/ai/ai-storyboard.js';
import { designSlides } from '../../web/ai/ai-design.js';

const request = {task:'draft',language:'en',count:3,style:'Professional',planImages:true,variation:1};
const slides = ['hero','editorial','closing'].map((layout,i)=>({
  title:'Platform '+(i+1),detail:'Board the tram.',layout,visual:'tram',
  imagePrompt:'A tram at sunset',notes:'Explain the timetable.'
}));

test('an author’s image exclusion applies even if the reply contains explicit image proposals',()=>{
  for (const text of ['Text only', 'A text-only deck', 'No images anywhere', 'Do not include any pictures',
    'Keine Bilder', 'Bitte ohne Illustrationen', 'Eine reine Textpräsentation', 'Nur Text', 'Sans images', '画像なし']) {
    assert.ok(pictureExclusion(text),text);
    const brief = {...request,text};
    const prompt = storyPrompt(brief);
    assert.doesNotMatch(prompt,/imagePrompt|Choose a native illustration/);
    const plan = storyboard(JSON.stringify({slides}),brief);
    const rows = designInput(plan.outline,plan);
    assert.deepEqual(imageSuggestions(rows,plan.specs),[]);
    assert.ok(plan.specs.every(row=>!row.imagePrompt));
    assert.deepEqual(rows.map(row=>row.layout),slides.map(()=>'statement'));
    for (const {frame} of designSlides(rows,plan))
      assert.ok(frame.items.every(item=>item.type==='text'));
  }
});

test('declining generated pictures still allows native illustration and preserves copy',()=>{
  for (const text of ['No photos','Without AI-generated images','Keine KI-Bilder','Ohne Bildgenerierung']) {
    const plan = storyboard(JSON.stringify({slides}),{...request,text});
    assert.equal(pictureExclusion(text),'generation',text);
    const rows = designInput(plan.outline,plan);
    assert.deepEqual(imageSuggestions(rows,plan.specs),[]);
    assert.deepEqual(rows.map(row=>row.notes),slides.map(row=>row.notes));
    assert.equal(rows[0].layout,'hero');
  }
  for (const text of ['Avoid text-only slides','Not only text','Kein reiner Text','No numbers in pictures','Photo credits'])
    assert.equal(pictureExclusion(text),'',text);
});
