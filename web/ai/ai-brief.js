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
