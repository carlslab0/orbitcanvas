import { imageLayouts, validVariation, visuals } from './ai-direction.js';
import { t } from '../i18n/index.js';
import { creativeChoices } from './ai-creative-settings.js';
import { previewFrame } from './ai-design.js';

export const comparisonPanel = `
  <div id="ai-alternatives" hidden>
    <fieldset id="ai-compare-mode" aria-label="Compare looks">
      <label><input type="radio" name="ai-compare" value="direction" checked><span>Visual style</span></label>
      <label><input type="radio" name="ai-compare" value="theme"><span>Color theme</span></label>
      <label><input type="radio" name="ai-compare" value="slide"><span>This slide</span></label>
      <label><input type="radio" name="ai-compare" value="visual"><span>Artwork</span></label>
    </fieldset>
    <p id="ai-compare-hint"></p>
    <div id="ai-alternative-list"></div>
  </div>`;

// A picture and its caption can limit how many spreads actually fit. Use
// visible geometry, never auto-generated IDs, to discard redundant cards.
function geometry(frame) {
  return JSON.stringify([frame.headings.title,frame.items.map(item=>
    [item.type,item.variant,item.x,item.y,item.w,item.h,item.rotation,item.fontSize])]);
}

export function canCompareArtwork(row) {
  return imageLayouts.includes(row.layout) && !row.image;
}

export function previewAlternatives(mode,{rows,index,options,slides}) {
  const active = slides[index].frame;
  if (mode === 'visual') {
    const row = rows[index];
    if (!canCompareArtwork(row)) return [];
    return visuals.map(value=>{
      const chosen = value === (row.visual || 'auto');
      const source = rows.slice();
      source[index] = {...row,visual:value};
      return {value,chosen,name:t(value[0].toUpperCase()+value.slice(1)),
        frame:chosen ? active : previewFrame(source,index,options)};
    });
  }
  const local = mode === 'slide';
  const seed = [rows[index].variation,options.variation].find(validVariation) ?? 0;
  const selected = local ? seed : options[mode];
  // Keep the same set of options in the same order after a selection.
  const start = local ? Math.floor(selected/4)*4 : 0;
  const candidates = local ? [start,start+1,start+2,start+3] :
    Object.keys(creativeChoices[mode]).filter(value=>value !== 'auto');
  const results = new Map();
  for (const value of candidates) {
    const chosen = value === selected;
    let frame = active;
    if (!chosen) {
      const source = local ? rows.slice() : rows;
      if (local) source[index] = {...rows[index],variation:value};
      try { frame = previewFrame(source,index,local ? options : {...options,[mode]:value}); }
      catch { continue; } // A long title may only fit some treatments.
    }
    const key = local ? geometry(frame) : value;
    // Prefer the deck's version of the same layout so returning to that
    // card restores its original palette treatment, too.
    const existing = results.get(key);
    if (!chosen && existing && (existing.chosen || value !== options.variation)) continue;
    results.set(key,{frame,chosen,value});
  }
  return [...results.values()].map((item,i)=>({
    ...item, name:local ? t('Option {0}',i+1) : t(creativeChoices[mode][item.value])
  }));
}
