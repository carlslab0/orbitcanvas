import { requestedDesign, repeatedDesign } from './ai-brief.js';
import { storyBeats } from './ai-story-arcs.js';
export { storyBeats } from './ai-story-arcs.js';
import { creativeChoices, creativeKeys, defaults } from './ai-creative-settings.js';

// These controls belong to the author. A model can propose a palette and
// arrangement, but cannot set the controls or reroll a draft during review.
const controls = Object.fromEntries(creativeKeys.map(key=>[key,Object.keys(creativeChoices[key])]));
export const directions = controls.direction;
export const visuals = ['auto','orbit','growth','globe','target','spark','layers','leaf','landscape',
  'signal','network','architecture','bloom','tram','skyline','fox','rain','evaporation'];
export const narratives = controls.narrative;
export const creativities = controls.creativity;
export const audiences = controls.audience;
export const densities = controls.density;
export const paces = controls.pace;
export const themes = controls.theme.filter(name=>name !== 'auto');

export const validVariation = n => Number.isInteger(n) && n >= 0 && n <= 65535;
export function hasDirection(request) {
  return validVariation(request.variation) || Object.entries(controls).some(([field,values])=>values.includes(request[field]));
}

// Pick families of related motifs. The first is a literal reading of the
// subject, the others offer different scales and angles on the same topic.
const subjects = [
  [/\b(?:water cycle|rain(?:fall|water)?|precipitation|watershed|hydrology|wasserkreislauf|regen(?:wasser|fall)?|niederschl[aä]ge?|wolkenbildung|grundwasser)\b/iu,
    'gallery','Harbor',['rain','landscape','globe','evaporation']],
  [/\b(?:evaporat(?:e[sd]?|ion|ing)|water vapou?r|invisible vapou?r|verdunst\w*|wasserdampf|unsichtbarer dampf)\b/iu,
    'gallery','Harbor',['evaporation','landscape','globe','rain']],
  [/\b(?:trams?|tramways?|streetcars?|straßenbahn\w*|strassenbahn\w*|trolleybus|light rail|tramlinien?)\b|路面電車/i,
    'gallery','Midnight',['tram','skyline','network','architecture','signal']],
  [/\b(?:route map|linienplan|streckennetz|transit map|metro map|netzplan)\b/i,
    'blueprint','Studio',['network','layers','skyline','architecture','signal']],
  [/\b(?:fox(?:es)?|fuchs|füchse|renards?|zorros?)\b|キツネ/iu,
    'gallery','Sienna',['fox','landscape','leaf','bloom','globe']],
  [/\b(?:skyline|stadtlichter|city lights|hochhäuser|skyscrapers?|cityscape|stadtbild)\b/i,
    'gallery','Midnight',['skyline','architecture','network','landscape','signal']],
  [/\b(garden|plant|flower|forest|nature|farm|seed(?![- ](?:fund|round|capital|financ|invest|money))|ecolog|habitat|climat|sustainab|jard[ií]n|pflanz|garten|fleur)|庭|植物|気候/i,
    'gallery','Botanical',['leaf','bloom','landscape','growth','globe']],
  [/\b(space|astronom|cosmos|lunar|moon|rocket|galax|planet|orbit|weltraum|espacio|espace)|宇宙|惑星/i,
    'gallery','Midnight',['orbit','globe','spark','signal','landscape']],
  [/\b(music|sound|radios?\b|dance|concert|sport|rhythm|festival|m[uú]sica|musik|musique)|音楽|スポーツ/i,
    'kinetic','Midnight',['signal','spark','bloom','orbit','layers']],
  [/\b(urban|buildings?\b(?!\s+(?:an?|the)\b)|architect|architektur|city|cities|housing|transport|ciudad|stadt|ville)|都市|建築/i,
    'blueprint','Editorial',['architecture','network','layers','landscape','globe']],
  [/\b(travel|journey|mountain|ocean|river|world|earth|tourism|cruise|viaje|voyage|reise|welt)|旅行|世界|地球/i,
    'gallery','Botanical',['landscape','globe','architecture','signal','leaf']],
  [/\b(revenue|budget|finance|funding|seed[- ](?:round|capital|financ|money)|sales|business|market(?:s\b|ing| share| size| growth| cap| analysis)|invest|profit|growth|econo|ventas|umsatz|gewinn|ventes)|売上|経済/i,
    'editorial','Studio',['growth','target','layers','network','signal']],
  [/\b(software|network|data|ai\b|machine learning|robot|code|computer|technolog|engineer|server|system|datos|donn[ée]es|daten)|技術|人工知能/i,
    'blueprint','Midnight',['network','layers','signal','orbit','architecture']],
  [/\b(art\b|museum|photograph|fotograf|malerei|histor|literatur|poem|poetry|theat|culture|design|kunst|geschichte)|美術|文学|歴史/i,
    'editorial','Editorial',['layers','architecture','bloom','spark','landscape']]
];
const subjectOf = text => subjects.find(([pattern])=>pattern.test(text));
function suggestedArc({text,table,style,audience},variation,lead) {
  // An explicit instruction outweighs a topic word, e.g. "explain rocket launches".
  const task = lead.replace(/^(?:please|bitte) /,'');
  if (/^(?:explain|erklär(?:e|en)?)\b(?! how to\b)/.test(task)) return 'explain';
  if (/^(?:investigate|analy[sz]e|untersuche|analysiere)\b/.test(task)) return 'investigate';
  if (/^(?:tell the story of|erzähle die geschichte)\b/.test(task)) return 'journey';
  if (/^(?:pitch|persuade|convince|überzeuge)\b/.test(task)) return 'pitch';
  if (/\b(debate|versus|vs\b|compar|pros and cons|trade-?offs|vergleich|vor-? und nachteile)|比較/i.test(text)) return 'debate';
  if (/\b(workshop|hands.on|tutorial|how to|step.by.step|practice|taller|atelier|anleitung|schritt[- ]für[- ]schritt)|手順|実習/i.test(text)) return 'workshop';
  if (/\b(pitch|persuad|convince|fundrais|propos|launch|recommend|convaincre|convencer)|(?:^|[^\p{L}])überzeug(?:e|en)?\b|提案/iu.test(text)) return 'pitch';
  if (/\b(timeline|journey|tell the story of|histor|biograph|evolution|roadmap|itinerary|reise|zeitreise|zeitstrahl|geschichte|von\b[^.!?]*\bbis heute\b)|歴史|旅程/i.test(text)) return 'journey';
  if (table || /\b(investigat|analy|report|research|evidence|study|análisis|recherche|forschung|studien?\b|(?:jahres|quartals|monats|geschäfts|forschungs)?bericht\b)|研究|分析/i.test(text)) return 'investigate';
  if (/\b(explain|how |teach|explic|expliqu|erklär)|説明/i.test(text) || audience === 'students') return 'explain';
  if (style === 'Persuasive') return 'pitch';
  // With no stated goal, alternate between showing how it works and
  // examining a question. Neither presumes a sale or a chronology.
  return variation % 2 ? 'investigate' : 'explain';
}

const visualStyles = {
  editorial:['Editorial','Build a magazine essay. Pair precise headlines with observed details.'],
  gallery:['Botanical','Think in scenes. Alternate a wide view with one revealing close-up.'],
  blueprint:['Studio','Show how things fit together. Distinguish sequences from parallel parts.'],
  kinetic:['Midnight','Use active verbs, sharp contrasts and a quiet pause before the payoff.']
};
const byArc = {
  pitch:'kinetic',explain:'blueprint',journey:'gallery',investigate:'editorial',workshop:'blueprint',debate:'editorial'
};
// A model may wrap the same slide in a generic cover and closing. Only
// consider an entire deck a template, never a run of similar local slides.
function templateReply(slides) {
  if (!Array.isArray(slides) || slides.length < 3) return false;
  if (slides.every(row=>row?.layout === slides[0]?.layout)) return true;
  return slides.length >= 4 && slides[0]?.layout === 'hero' && slides.at(-1)?.layout === 'closing' &&
    slides.slice(1,-1).every(row=>row?.layout === 'editorial') &&
    slides.every(row=>row?.visual === slides[0]?.visual);
}

export function creativeDirection(request, proposal = {}) {
  const {text=''} = request;
  const variation = validVariation(request.variation) ? request.variation : 0;
  const pick = (key,fallback) => controls[key].includes(request[key]) && request[key] !== 'auto' ? request[key] : fallback;
  const brief = request.localOutline ? '' : text;
  const named = requestedDesign(brief,themes);
  const narrative = pick('narrative',suggestedArc(request,variation,named.lead));
  const creativity = pick('creativity',defaults.creativity);
  const topic = subjectOf(text);
  const preferred = topic?.[1] || byArc[narrative];
  const alternatives = directions.filter(d=>d !== 'auto' && d !== preferred);
  const secondary = byArc[narrative] === preferred ? alternatives[0] : byArc[narrative];
  const cycle = {
    restrained:[preferred === 'kinetic' ? 'editorial' : preferred],
    balanced:[preferred,secondary,preferred,alternatives.findLast(d=>d !== secondary)],
    bold:[preferred,...alternatives]
  }[creativity];
  const direction = pick('direction',named.direction || cycle[variation % cycle.length]);
  const suggestions = Array.isArray(proposal) ? proposal : proposal?.slides;
  const repeated = templateReply(suggestions);
  const stockArt = repeated && imageLayouts.includes(suggestions[0]?.layout) &&
    suggestions.every(row=>row?.visual === suggestions[0]?.visual);
  const secondaryTheme = {editorial:'Plum',gallery:'Harbor',blueprint:'Graphite',kinetic:'Sienna'};
  const palette = variation % 4 >= 2 ? secondaryTheme[direction] :
    topic && direction === preferred ? topic[2] : visualStyles[direction][0];
  const preserve = creativity === 'restrained' || !stockArt;
  const theme = pick('theme',named.theme || (preserve && themes.includes(proposal?.theme) ? proposal.theme : palette));
  const explicit = /\b(?:radial(?:e[rsnm]?)?|hub[- ]and[- ]spoke|sternförmig\w*)\b/iu.test(brief) ? 'radial' :
    /\b(?:timeline|zeitstrahl)\b/i.test(brief) ? 'timeline' :
    /\b(?:in (?:a |one )?row|in einer reihe|row layout)\b/i.test(brief) ? 'row' :
    /\b(?:zoom map|map layout|topic map|themenkarte)\b/i.test(brief) ? 'map' : null;
  const linear = ['debate','pitch'].includes(narrative);
  const preferredPath = narrative === 'journey' ? 'timeline' : linear ? 'row' : 'map';
  const paths = creativity === 'restrained' ? [preferredPath] :
    [preferredPath,linear ? 'map' : 'radial',preferredPath,narrative === 'journey' ? 'map' : 'timeline'];
  const suggested = paths[variation % paths.length];
  // A uniform reply often carries a stock map. Keep an authored path and
  // let the local treatment arrange a repeated template as prompted.
  const proposalPath = ['row','map','timeline','radial'].includes(proposal?.arrangement) && !repeated && proposal.arrangement;
  const arrangement = explicit || proposalPath || suggested;
  return {direction,variation,theme,arrangement,narrative,creativity,
    ...repeatedDesign(brief,visuals.slice(1)),
    angleIndex:validVariation(request.angleIndex) ? request.angleIndex%3 : variation%3,
    audience:pick('audience','auto'),density:pick('density','auto'),pace:pick('pace','auto')};
}

const readership = {
  auto:'Follow the audience in the brief.',general:'Define unfamiliar terms through everyday examples.',
  executives:'Put the consequence for the decision first. Identify a risk.',
  specialists:'Use precise domain terms. Specify assumptions and limits.',
  students:'Build from a familiar example. Ask a question learners can answer.'
};
const densityGuide = {
  auto:'Use one clear sentence per slide.',minimal:'Use headlines under five words and details under ten words.',
  detailed:'Add a specific example or qualification to each explanation.'
};
const approaches = {
  restrained:['Stick to literal, direct descriptions.','Lead with the practical implication.'],
  balanced:['Follow one concrete example throughout.','Open with an overlooked detail and return to it at the end.',
    'Use a before-and-after contrast where supported.','Trace a question through the eyes of the audience.'],
  bold:['Use one fresh analogy and make its limits explicit.','Connect an unexpected consequence to its cause.',
    'Follow one object from the brief through a change in scale.','Invite a prediction, then test it against the facts.']
};

export const visualThreads = {
  explain:'Start with an observable effect. Isolate the part that explains it, then revisit the effect.',
  journey:'Follow one recognizable object or place. Keep a landmark visible as its surroundings change.',
  investigate:'Show the evidence first. Isolate one clue, then distinguish what remains uncertain.',
  debate:'Show both options at the same scale, in the same context and with equal visual weight.',
  workshop:'Show the result, isolate the critical action and finish with a visible way to check the work.',
  pitch:'Show the obstacle in context. Revisit the same scene with the proposed change clearly hypothetical.'
};

export function directionPrompt(plan,count,compact=false,allowArt=true) {
  const {direction,narrative,variation,creativity,audience,density,theme,arrangement} = plan;
  const choices = approaches[creativity];
  const {beats,angle} = storyBeats(plan,count);
  return [
    (audience === 'auto' ? '' : 'Audience: ' + creativeChoices.audience[audience] + '. ') + readership[audience],
    'Story (' + narrative + '), one idea per slide in order: ' + beats.join(' → ') + '. Adapt to the brief. Never print these labels.',
    allowArt ? 'Visual thread: ' + visualThreads[narrative] : 'Convey the argument through words and typographic hierarchy.',
    'Where supported, focus on ' + angle + '.',
    'Creativity (' + creativity + '): ' + choices[variation % choices.length] + ' ' + densityGuide[density],
    'Avoid generic titles, filler and invented facts. ' + (allowArt ? visualStyles[direction][1] :
      narrative === 'debate' ? 'Assess both options against the same criteria in the same order.' : ''),
    ...plan.fixedVisual && plan.fixedVisual !== 'auto' ? ['Use the '+plan.fixedVisual+' illustration on each illustrated slide.'] : [],
    ...compact ? [] : [
      'Visual direction: ' + direction + '. Use theme ' + theme + ' and arrangement ' + arrangement + '.',
      'Make every title specific to the subject. Notes add a speaker cue or a bridge to the next idea. ' +
        (density === 'minimal' ? 'Keep supporting detail in notes.' : density === 'detailed' ? 'Use notes to explain reasoning and caveats.' : ''),
      plan.fixedSpread ? 'Keep the requested layout consistent.' :
        'Vary layouts by meaning. Use comparisons for two alternatives, processes for ordered actions, diagrams for related parts. Give key turns visual space. Keep the closing specific to the opening.'
    ]
  ].join('\n');
}

const motifs = {
  editorial:['layers','architecture','signal','globe','target'],
  gallery:['landscape','bloom','globe','leaf','orbit'],
  blueprint:['network','layers','architecture','signal','target'],
  kinetic:['spark','signal','orbit','target','growth']
};
export const imageLayouts = ['hero','section','editorial','closing'];
const stages = ['comparison','process','diagram'];
function pointLayout(count,text,narrative) {
  if (count === 2 && (narrative === 'debate' || /\b(vs\b|versus|compar|contrast|alternativ|trade-?off)|比較/i.test(text))) return 'comparison';
  if (/\b(steps?|stages?|process|first|then|sequence|pasos|étapes|schritte)\b|手順/i.test(text)) return 'process';
  return 'diagram';
}

// A brief can request an entrance by name or simply ask for uniform styling.
// In either case leave the model's interpretation available in review.
const motionCues = [
  /\b(?:animat|motion|entrance|reveal|transition|stagger|(?:cross[- ]?)?fad(?:e|ing)|rise\b(?! of\b)|rising\b)/i,
  /\b(?:consistent|uniform|identical|same (?:visual )?(?:style|look|effect|treatment)|style the same)\b/i,
  /überblend|einblend|aufsteig|animier|bewegung|überg[aä]ng|einheitlich|gleich\w* stil|selben stil/i,
  /\b(?:animaci|animar|movimiento|transici|fundid|desvanec|mismo estilo|estilo (?:coherente|uniforme))/i,
  /\b(?:animer|mouvement|fondu|apparition|même style|style (?:cohérent|uniforme))/i,
  /フェード|アニメーション|トランジション|動き|浮き上が|統一|一貫|同じスタイル/
];

// Repair missing or repetitive visual choices once, before review. Work only
// with validated specs. Never turn prose into quotes, statistics or list items.
export function directSlides(rows,specs,plan,text) {
  const {direction,variation,creativity,narrative,fixedSpread,fixedVisual} = plan;
  const family = subjectOf(text)?.[3] || motifs[direction];
  const repeated = templateReply(specs);
  const sameArt = specs.length >= 3 && specs.every(spec=>spec.visual === specs[0].visual);
  const pinned = fixedVisual === 'auto' ? specs.find(spec=>spec.visual && spec.visual !== 'auto')?.visual || family[0] : fixedVisual;
  // Only a deck-wide, untimed default is a candidate. Auto resolves the
  // actual entrance after layout repairs, including any later author edits.
  const repeatedEntrance = specs.length >= 3 && ['fade','rise'].includes(specs[0].animation) &&
    specs.every(spec=>spec.animation === specs[0].animation && !spec.motionPlan) &&
    !motionCues.some(pattern=>pattern.test(text));
  const stockTravel = repeated && specs.every(spec=>spec.transition === 'smooth' && !spec.motionPlan) &&
    !motionCues.some(pattern=>pattern.test(text)) && !/\b(?:camera|kamerafahrt|kamera|smooth|sanft)\b/i.test(text);
  const recent = [];
  let pause = !specs.some(spec=>spec.layout === 'statement') && !fixedSpread && !pinned && rows.length >= 5;
  rows.forEach(({title,chapter,frame},i)=>{
    const spec = specs[i], count = spec.points?.length || 0;
    if (repeatedEntrance) spec.animation = 'auto';
    if (stockTravel) delete spec.transition;
    const detail = frame.items[0]?.text || '';
    const topic = title + ' ' + detail;
    // Leave room for one quiet chapter opening in a sparse draft. Never
    // displace an illustration, structured data or a proposed image.
    if (pause && chapter && i > 0 && i < rows.length - 1 && !count &&
        (!spec.layout || spec.layout === 'section') && (!spec.visual || spec.visual === 'auto') &&
        !spec.image && !spec.imagePrompt && title.length <= 52 && detail.length <= 125) {
      spec.layout = 'statement';
      pause = false;
    }
    const stage = stages.includes(spec.layout);
    const valid = count >= 2 && count <= 4 && (spec.layout !== 'comparison' || count === 2);
    if (stage && !valid) spec.layout = undefined;
    const repeatedArt = repeated && !fixedSpread && imageLayouts.includes(spec.layout);
    if ((!spec.layout || repeatedArt) && count >= 2 && !spec.imageProposed) spec.layout = pointLayout(count,topic,narrative);
    const art = imageLayouts.includes(spec.layout);
    const outOfPlace = spec.layout === 'hero' && i > 0 || spec.layout === 'closing' && i < rows.length-1;
    const run = spec.layout === 'editorial' && chapter && i > 0 && specs[i-1].layout === 'editorial';
    if (!spec.layout || (art && !fixedSpread && (repeated || outOfPlace || run))) {
      if (!i) spec.layout = direction === 'editorial' && variation % 2 ? 'editorial' : 'hero';
      else if (i === rows.length-1) spec.layout = direction === 'gallery' && variation % 2 ? 'section' : 'closing';
      else if (chapter) spec.layout = 'section';
      else {
        const accent = creativity !== 'restrained' && !rows[i+1].chapter && (i + variation) % 4 === 0;
        spec.layout = accent && specs[i-1].layout === 'editorial' ? 'section' : 'editorial';
      }
    }
    if (!imageLayouts.includes(spec.layout)) return;
    const duplicate = recent.length >= 2 && recent.slice(-2).every(v=>v === spec.visual);
    if (pinned) spec.visual = pinned;
    else if (!spec.visual || spec.visual === 'auto' || duplicate || sameArt && (i > 0 || repeated)) {
      const match = subjectOf(topic)?.[3];
      const choices = match || family;
      const start = i ? (variation + i) % choices.length : 0;
      // A literal cue can return after an intervening illustration. Keep
      // variety among generic choices and avoid back-to-back duplicates.
      const literal = match?.[0];
      const ordered = [...choices.slice(start),...choices.slice(0,start)];
      spec.visual = literal && recent.at(-1) !== literal ? literal :
        ordered.find(visual=>!recent.slice(-2).includes(visual));
    }
    recent.push(spec.visual);
  });
}
