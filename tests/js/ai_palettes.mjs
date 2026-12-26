import test from 'node:test';
import assert from 'node:assert/strict';
import { FONT_FAMILIES } from '../../web/core/model.js';
import { designPalette, palettes } from '../../web/ai/ai-palettes.js';

function luminance(hex) {
  assert.match(hex, /^#[0-9a-f]{6}$/i);
  const [r,g,b] = [1,3,5].map(i => parseInt(hex.slice(i,i+2),16)/255)
    .map(x => x <= .04045 ? x/12.92 : ((x+.055)/1.055)**2.4);
  return .2126*r + .7152*g + .0722*b;
}

function checkText(background, ...colors) {
  for (const color of colors) {
    const a = luminance(background), b = luminance(color);
    const ratio = (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
    assert.ok(ratio >= 4.5, color + ' on ' + background + ' has contrast ' + ratio.toFixed(2));
  }
}

test('palette lookup returns independent copies and falls back to Studio', () => {
  for (const key of [undefined,'unknown','constructor','__proto__']) {
    assert.deepEqual(designPalette(key), palettes.Studio);
  }
  for (const key of ['Studio','Editorial','Botanical','Midnight','Harbor','Graphite','Sienna','Plum']) {
    assert.ok(Object.hasOwn(palettes,key));
    assert.deepEqual(designPalette(key), palettes[key]);
    assert.notEqual(designPalette(key), palettes[key]);
  }
});

for (const name of Object.keys(palettes)) {
  test(name + ' supports native headings and readable slide and chapter text', () => {
    const p = designPalette(name);
    assert.ok(FONT_FAMILIES.includes(p.font));
    checkText(p.paper,p.ink,p.muted);
    if (name === 'Midnight') checkText(p.paper,p.light,p.pop);
    else {
      checkText(p.paper,p.accent);
      checkText(p.tint,p.ink);
    }
    checkText(p.accent,'#ffffff');
    checkText(p.tint,p.dark);
    // Hero and gallery gradients, including the reversed kinetic title.
    for (const background of [p.dark,p.deep]) {
      checkText(background,'#ffffff','#eef2ff','#f0f3ff',p.light,p.pop);
    }
    // Chapter numbers and titles use fixed inks on alternating cards.
    for (const card of [p.tint,p.light]) checkText(card,'#363158','#201c44');
  });
}
