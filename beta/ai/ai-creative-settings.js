import { palettes } from './ai-palettes.js';

export const slideCounts = [3, 4, 5, 6, 7, 8];
export const talkMinutes = [1, 3, 5, 10];
export const slideCountError = 'Enter a topic and choose 3 to 8 slides.';

// Only author-selected, enumerated settings can be stored in prompt history.
// Presentation style and writing tone remain independent of these controls.
export const creativeChoices = {
  direction: { auto:'Auto', editorial:'Magazine', gallery:'Gallery', blueprint:'Blueprint', kinetic:'Kinetic' },
  narrative: { auto:'Auto', pitch:'Pitch an idea', explain:'Explain a concept', journey:'Tell a story',
    investigate:'Investigate', workshop:'Run a workshop', debate:'Weigh two sides' },
  creativity: { balanced:'Balanced', restrained:'Restrained', bold:'Inventive' },
  audience: { auto:'Auto', general:'General audience', executives:'Decision makers', specialists:'Specialists', students:'Students' },
  density: { auto:'Auto', minimal:'Minimal', detailed:'Detailed' },
  pace: { auto:'Auto', slow:'Unhurried', brisk:'Brisk' },
  theme: { auto:'Auto', ...Object.fromEntries(Object.keys(palettes).map(name=>[name,name])) },
};
export const creativeKeys = Object.keys(creativeChoices);
export const defaults = Object.fromEntries(creativeKeys.map(key => [key, Object.keys(creativeChoices[key])[0]]));

export function savedSettings(settings) {
  const result = {};
  for (const key of creativeKeys) {
    const value = settings[key];
    if (typeof value === 'string' && value !== defaults[key] && Object.hasOwn(creativeChoices[key],value)) result[key] = value;
  }
  return result;
}

// Start somewhere new on each page. Adjacent runs explore different layouts
// even when a model returns the exact same response. Never send a past brief.
let variation = Math.floor(Math.random() * 65536);
// At the wrap point, skip 0 and 1 so two-, three-, four- and five-way
// alternatives all advance (65535 has the same remainder as 0 or 1).
export const advanceVariation = current => current === 65535 ? 2 : current + 1;
export function nextVariation() {
  variation = advanceVariation(variation);
  return variation;
}
