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

// Distinguish a request for consistency from two common counterexamples:
// "keep every slide short" and "a different illustration on every slide".
export function repeatedDesign(text) {
  const request = text.normalize('NFKC').toLowerCase().replace(/\s+/g,' ');
  const all = /\b(?:(?:every|each|all) (?:\w+ )?slides?|throughout|across the deck|jede[rn]? folie|allen? folien|durchgehend|überall)\b|全スライド/.test(request);
  const same = /\b(?:same|uniform|consistent|identical|repeat|dasselbe|dieselbe|das gleiche|gleich\w*|einheitlich\w*|wiederhol\w*)\b/.test(request);
  const mixed = /\b(?:different|distinct|new|varied|vary|abwechsel\w*|andere\w*|unterschiedlich\w*|verschieden\w*) (?:\w+ )?(?:layouts?|illustrations?|motifs?|artwork|icons?|motive?|illustrationen|bilder?)\b/.test(request);
  const layout = /\b(?:layouts?|anordnung|folienlayout)\b|レイアウト/.test(request);
  const art = /\b(?:artwork|motifs?|illustrations?|icons?|motive?|illustrationen|grafik)\b|イラスト/.test(request);
  const lock = (same || all) && !mixed;
  return {layout:lock && layout, art:lock && art};
}

// Interpret style names only with a design cue. A gallery or a recording
// studio mentioned as a subject is not a request to change styles.
const styleNames = {
  editorial:'magazine|magazin',gallery:'gallery|galerie',
  blueprint:'blueprint|bauplan',kinetic:'kinetic|dynamisch'
};
export function requestedDesign(text,themes) {
  const source = text.normalize('NFKC').toLowerCase().replace(/\s+/g,' ');
  const direction = Object.entries(styleNames).find(([,aliases])=>{
    const term = '(?:'+aliases+')';
    return new RegExp('\\b(?:(?:style|stil|bildstil)[: ]+'+term+'|'+term+'[ -](?:style|look|stil))\\b').test(source);
  })?.[0];
  const theme = themes.find(name=>new RegExp('\\b(?:(?:use|in|choose|with) (?:the )?'+name+
    '|(?:theme|palette|farbschema|farbpalette|design)[: ]+'+name+
    '|'+name+'[ -](?:theme|palette|deck|farbschema|farbpalette))\\b','i').test(source));
  return {direction,theme};
}
