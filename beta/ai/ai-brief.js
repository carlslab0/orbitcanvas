// Read explicit exclusions from the author's brief, never from the model,
// outline, chart or speaker notes. The form also enforces the image limit
// independently of these hints.
export function pictureExclusion(text='') {
  if (typeof text !== 'string') return '';
  const brief = text.normalize('NFKC').toLowerCase().replace(/\s+/g,' ')
    .replace(/\b(?:avoid|not|never|no|kein\w*|nicht|vermeide) (?:a |an |eine? )?(?:text[- ]only|only text|nur text|reine\w* text(?:folien?|präsentation)?)\b/g,'');
  if (/\b(?:text[- ]only|only text|just text|nur text|ausschließlich text|reine\w* text(?:folien?|präsentation)?|solo texto|texte uniquement)\b|テキストのみ/.test(brief))
    return 'text';
  if (/\b(?:no|without|avoid|skip|omit|don['’]t (?:include|use|add)|do not (?:include|use|add)) (?:any )?(?:images?|pictures?|illustrations?|artwork|graphics?)\b/.test(brief) ||
      /\b(?:ohne|kein(?:e|en|em|er|es)?|vermeide) (?:jegliche\w* )?(?:bild(?:ern?)?|illustration(?:en)?|grafik(?:en)?|abbildung(?:en)?)\b/.test(brief) ||
      /\b(?:sans images?|sin im[aá]genes)\b|画像なし/.test(brief)) return 'art';
  if (/\b(?:no|without|avoid|skip|omit) (?:any )?(?:photos?|photographs?|(?:ai[- ]?)?generated (?:images?|pictures?|art)|ai (?:art|images?|pictures?)|image generation)\b/.test(brief) ||
      /\b(?:do not|don['’]t|never) generate (?:any )?(?:images?|pictures?|photos?)\b/.test(brief) ||
      /\b(?:kein(?:e|en|em|er|es)?|ohne) (?:fotos?|bildgenerierung|ki[- ]?(?:bild(?:ern?)?|fotos?|generierte\w* bilder?))\b/.test(brief)) return 'generation';
  return '';
}

// A recurring subject can have a different layout on each slide, and vice versa.
const all = /\b(?:(?:every|each|all) (?:\w+ )?slides?|throughout|across the deck|jede[rn]? folie|allen? folien|durchgehend|überall)\b|全スライド/;
const same = /\b(?:same|uniform|consistent|identical|repeat|dasselbe|dieselbe|denselben|gleich\w*|einheitlich\w*|wiederhol\w*) (?:[\p{L}-]+ )?$/u;
const mixed = /\b(?:different|distinct|new|varied|vary|abwechsel\w*|andere\w*|unterschiedlich\w*|verschieden\w*|(?:avoid|not|don['’]t)(?: us(?:e|ing))?(?: the)? same) (?:[\p{L}-]+ )?$/u;
const art = /\b(?:artwork|motifs?|illustrations?|icons?|motive?|illustrationen|grafik|bilder?)\b|イラスト/;
const layout = /\b(?:layouts?|anordnung|folienlayout)\b|レイアウト/;
const aliases = {verdunstung:'evaporation',regen:'rain',fuchs:'fox',straßenbahn:'tram',strassenbahn:'tram',blatt:'leaf',globus:'globe'};
export function repeatedDesign(text,visuals=[]) {
  const native = new RegExp('\\b('+[...visuals,...Object.keys(aliases)].join('|')+')\\b','g');
  let fixedSpread = false, fixedVisual, varyArt = false, varyLayout = false;
  for (const sentence of text.normalize('NFKC').toLowerCase().split(/[.!?;\n]/)) {
    const line = sentence.trim().replace(/\s+/g,' ');
    const every = all.test(line);
    const spread = line.match(layout), illustration = line.match(art);
    if (spread) {
      const before = line.slice(0,spread.index);
      varyLayout ||= mixed.test(before);
      fixedSpread ||= every || same.test(before);
    }
    if (illustration) {
      const before = line.slice(0,illustration.index);
      varyArt ||= mixed.test(before);
      if (every || same.test(before)) fixedVisual ||= 'auto';
    }
    for (const match of line.matchAll(native)) {
      const before = line.slice(0,match.index), after = line.slice(match.index+match[0].length).trimStart();
      // Avoid interpreting subject matter like "same target audience" as artwork.
      const illustrated = after.search(art) === 0;
      if (after && !illustrated && !/^(?:,|(?:on|for|as|across|throughout|auf|überall|and|with|but|mit|als|\w+ing)\b)/.test(after)) continue;
      if (mixed.test(before)) continue;
      const drawing = /(?:^|\b(?:use|show|draw|include|keep|zeig[et]?|nutze) )(?:a |the |ein\w* )?$/.test(before);
      if (same.test(before) || every && (illustrated || drawing)) {
        fixedVisual = aliases[match[0]] || match[0];
        break;
      }
    }
  }
  const pinned = fixedVisual && !varyArt && !['text','art'].includes(pictureExclusion(text));
  return {...fixedSpread && !varyLayout && {fixedSpread:true}, ...pinned && {fixedVisual}};
}

// Interpret style names only with a design cue. A gallery or a recording
// studio mentioned as a subject is not a request to change styles.
const styleNames = {
  editorial:'magazine|magazin',gallery:'gallery|galerie',
  blueprint:'blueprint|bauplan',kinetic:'kinetic|dynamisch'
};
function styleCue(aliases) {
  const term = '(?:'+aliases+')';
  return '\\b(?:(?:style|stil|bildstil)[: ]+'+term+'|'+term+'[ -](?:style|look|stil))\\b';
}
const leadingStyle = new RegExp('^(?:(?:please|bitte) )?(?:(?:use|in|with|choose|im|nutze) )?(?:(?:the|a|den) )?'+
  styleCue(Object.values(styleNames).join('|'))+'[.,: -]*(?:(?:to|and|und) )?');
export function requestedDesign(text,themes) {
  const source = text.normalize('NFKC').toLowerCase().trim().replace(/\s+/g,' ');
  const direction = Object.entries(styleNames).find(([,aliases])=>new RegExp(styleCue(aliases)).test(source))?.[0];
  const theme = themes.find(name=>new RegExp('\\b(?:(?:use|in|choose|with) (?:the )?'+name+
    '|(?:theme|palette|farbschema|farbpalette|design)[: ]+'+name+
    '|'+name+'[ -](?:theme|palette|deck|farbschema|farbpalette))\\b','i').test(source));
  return {direction,theme,lead:source.replace(leadingStyle,'')};
}

// Apply only deck-wide instructions in the author's brief. A slide title,
// pasted outline or model response never opts the rest of the deck into motion.
const localizedEntrances = {
  aufsteigen:'rise', hervorheben:'focus', kaskade:'cascade', bogen:'trace',
  gleiten:'glide', 'von beiden seiten':'split', pulsieren:'pulse',
  überblenden:'fade', einblenden:'fade', wischen:'wipe', aufspringen:'pop'
};
export function requestedMotion(text,entrances) {
  const effects = new Set();
  for (const phrase of text.normalize('NFKC').toLowerCase().split(/[.!?;,\n]/)) {
    const line = phrase.trim().replace(/\s+/g,' ');
    // Keep instructions for individual slides available to the model.
    if (/\b(?:slide|folie) \d|\b(?:first|last|opening|closing|erste\w*|letzte\w*) (?:slide|folie)|\b(?:except|außer)\b/.test(line)) continue;
    if (/\b(?:without|no|skip|avoid) (?:any )?(?:motion|animations?)(?! on | for )\b|\b(?:ohne|keine?) (?:animation(?:en)?|bewegung)(?! auf | für )\b/.test(line))
      return {still:true};
    if (!all.test(line) || /\b(?:avoid|never|not|don['’]t|ohne|kein\w*|nicht|vermeide)\b/.test(line)) continue;
    const match = line.match(/\b(?:use|apply|choose|nutze|verwende|wähle) (?:the |die )?(?:animation[: ]+)?[„“"']?([\p{L}]+|von beiden seiten)[“”"']?(?= (?:entrance|animation|on|for|throughout|across|auf|für|durchgehend|überall)|$)/u);
    if (!match) continue;
    const name = localizedEntrances[match[1]] || match[1];
    if (entrances.includes(name)) effects.add(name);
  }
  return effects.size === 1 ? {animation:[...effects][0]} : {};
}
