import { creativeChoices, creativeKeys, defaults } from './ai-creative-settings.js';

// These controls belong to the author. A model can propose a palette and
// arrangement, but cannot set the controls or reroll a draft during review.
const controls = Object.fromEntries(creativeKeys.map(key=>[key,Object.keys(creativeChoices[key])]));
export const directions = controls.direction;
export const visuals = ['auto','orbit','growth','globe','target','spark','layers','leaf','landscape',
  'signal','network','architecture','bloom','tram','skyline','fox'];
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
  [/\b(revenue|budget|finance|funding|seed[- ](?:round|capital|financ|money)|sales|business|market|invest|profit|growth|econo|ventas|umsatz|gewinn|ventes)|売上|経済/i,
    'editorial','Studio',['growth','target','layers','network','signal']],
  [/\b(software|network|data|ai\b|machine learning|robot|code|computer|technolog|engineer|server|system|datos|donn[ée]es|daten)|技術|人工知能/i,
    'blueprint','Midnight',['network','layers','signal','orbit','architecture']],
  [/\b(art\b|museum|photograph|fotograf|malerei|histor|literatur|poem|poetry|theat|culture|design|kunst|geschichte)|美術|文学|歴史/i,
    'editorial','Editorial',['layers','architecture','bloom','spark','landscape']]
];
const subjectOf = text => subjects.find(([pattern])=>pattern.test(text));
const arcs = {
  pitch:['name the opportunity','show who feels it','pinpoint the obstacle','consider an alternative','propose a change','weigh the cost','test the assumption','ask for a decision'],
  explain:['pose a concrete puzzle','invite a prediction','isolate the moving parts','trace one connection','show the mechanism','check a misconception','apply it elsewhere','answer the puzzle'],
  journey:['start in a specific place or moment','set a constraint','follow a change','show what it disrupts','reach a turning point','trace its consequences','revisit the starting point','show what changed'],
  investigate:['ask a testable question','offer a hypothesis','examine a clue','consider a rival explanation','weigh the evidence','test the limits','identify an unknown','give a qualified answer'],
  workshop:['set a hands-on goal','gather what is needed','demonstrate a first move','ask for a prediction','give a short exercise','check for a common error','offer a variation','let learners check their work'],
  debate:['frame a genuine choice','agree on a criterion','make the first case','challenge its premise','compare both options fairly','test the strongest objection','weigh a trade-off','state when each option fits']
};
function suggestedArc({text,table,style,audience},variation) {
  // An explicit instruction outweighs a topic word, e.g. "explain rocket launches".
  if (/^\s*(?:please |bitte )?(?:explain|erklär(?:e|en)?)\b(?!\s+how to\b)/i.test(text)) return 'explain';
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
export function creativeDirection(request, proposal = {}) {
  const {text=''} = request;
  const variation = validVariation(request.variation) ? request.variation : 0;
  const pick = (key,fallback) => controls[key].includes(request[key]) && request[key] !== 'auto' ? request[key] : fallback;
  const narrative = pick('narrative',suggestedArc(request,variation));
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
  const direction = pick('direction',cycle[variation % cycle.length]);
  // Avoid mistaking a subject such as "a recording studio" for a theme request.
  const named = themes.find(name=>new RegExp('\\b(?:(?:use|in|choose|with) (?:the )?'+name+'|'+name+' (?:theme|palette|deck))\\b','i').test(text));
  const secondaryTheme = {editorial:'Plum',gallery:'Harbor',blueprint:'Graphite',kinetic:'Sienna'};
  const palette = variation % 4 >= 2 ? secondaryTheme[direction] :
    topic && direction === preferred ? topic[2] : visualStyles[direction][0];
  const theme = pick('theme',named || (themes.includes(proposal?.theme) ? proposal.theme : palette));
  const explicit = /\b(?:radial(?:e[rsnm]?)?|hub[- ]and[- ]spoke|sternförmig\w*)\b/iu.test(text) ? 'radial' :
    /\b(?:timeline|zeitstrahl)\b/i.test(text) ? 'timeline' :
    /\b(?:in (?:a |one )?row|in einer reihe|row layout)\b/i.test(text) ? 'row' :
    /\b(?:zoom map|map layout|topic map|themenkarte)\b/i.test(text) ? 'map' : null;
  const linear = ['debate','pitch'].includes(narrative);
  const preferredPath = narrative === 'journey' ? 'timeline' : linear ? 'row' : 'map';
  const paths = creativity === 'restrained' ? [preferredPath] :
    [preferredPath,linear ? 'map' : 'radial',preferredPath,narrative === 'journey' ? 'map' : 'timeline'];
  const suggested = paths[variation % paths.length];
  const repeated = proposal?.slides?.length >= 3 && Array.isArray(proposal.slides) &&
    proposal.slides.every(row=>row?.layout === proposal.slides[0]?.layout);
  // A uniform reply often carries a stock map. Keep an authored path and
  // let the local treatment arrange a repeated template as prompted.
  const proposalPath = ['row','map','timeline','radial'].includes(proposal?.arrangement) && !repeated && proposal.arrangement;
  const arrangement = explicit || proposalPath || suggested;
  return {direction,variation,theme,arrangement,narrative,creativity,
    audience:pick('audience','auto'),density:pick('density','auto'),pace:pick('pace','auto')};
}

// Change the question within the same arc independently of its treatment.
// A rerun can explore a different angle even with a fixed look and story.
const focus = {
  pitch:['a recurring friction','the cost of waiting','the smallest useful test'],
  explain:['one surprising property','a common misunderstanding','a practical application'],
  journey:['one place over time','a choice and its consequences','the path of one object'],
  investigate:['a gap in the evidence','an apparent contradiction','the strongest available clue'],
  workshop:['a common mistake','one repeatable technique','a self-check'],
  debate:['a shared goal','a hard constraint','the strongest objection on each side']
};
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

// Preview exactly the same outline that is sent with the brief.
export function storyBeats({narrative,variation},count) {
  const arc = arcs[narrative];
  const beats = Array.from({length:count},(_,i)=>arc[Math.round(i*(arc.length-1)/Math.max(count-1,1))]);
  return {beats,angle:focus[narrative][variation % focus[narrative].length]};
}

export function directionPrompt(plan,count,compact=false) {
  const {direction,narrative,variation,creativity,audience,density,theme,arrangement} = plan;
  const choices = approaches[creativity];
  const {beats,angle} = storyBeats(plan,count);
  return [
    (audience === 'auto' ? '' : 'Audience: ' + creativeChoices.audience[audience] + '. ') + readership[audience],
    'Story (' + narrative + '), one idea per slide in order: ' + beats.join(' → ') + '. Adapt to the brief. Never print these labels.',
    'Where supported, focus on ' + angle + '.',
    'Creativity (' + creativity + '): ' + choices[variation % choices.length] + ' ' + densityGuide[density],
    'Avoid generic titles, filler and invented facts. ' + visualStyles[direction][1],
    ...compact ? [] : [
      'Visual direction: ' + direction + '. Use theme ' + theme + ' and arrangement ' + arrangement + '.',
      'Make every title specific to the subject. Notes add a speaker cue or a bridge to the next idea. ' +
        (density === 'minimal' ? 'Keep supporting detail in notes.' : density === 'detailed' ? 'Use notes to explain reasoning and caveats.' : ''),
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
  const {direction,variation,creativity,narrative} = plan;
  const family = subjectOf(text)?.[3] || motifs[direction];
  const repeated = specs.length >= 3 && specs.every(spec=>spec.layout === specs[0].layout);
  const sameArt = specs.length >= 3 && specs.every(spec=>spec.visual === specs[0].visual);
  const uniform = /\b(every|each|all) (?:\w+ )?slides?\b|全スライド/i.test(text) &&
    /\b(layout|artwork|motif|illustration|icon|same|uniform)\b|レイアウト|イラスト/i.test(text);
  // Only a deck-wide, untimed default is a candidate. Auto resolves the
  // actual entrance after layout repairs, including any later author edits.
  const repeatedEntrance = specs.length >= 3 && ['fade','rise'].includes(specs[0].animation) &&
    specs.every(spec=>spec.animation === specs[0].animation && !spec.motionPlan) &&
    !motionCues.some(pattern=>pattern.test(text));
  const recent = [];
  let pause = !specs.some(spec=>spec.layout === 'statement') && !uniform && rows.length >= 5;
  rows.forEach(({title,chapter,frame},i)=>{
    const spec = specs[i], count = spec.points?.length || 0;
    if (repeatedEntrance) spec.animation = 'auto';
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
    const repeatedArt = repeated && !uniform && imageLayouts.includes(spec.layout);
    if ((!spec.layout || repeatedArt) && count >= 2 && !spec.imageProposed) spec.layout = pointLayout(count,topic,narrative);
    const art = imageLayouts.includes(spec.layout);
    const outOfPlace = spec.layout === 'hero' && i > 0 || spec.layout === 'closing' && i < rows.length-1;
    const run = spec.layout === 'editorial' && chapter && i > 0 && specs[i-1].layout === 'editorial';
    if (!spec.layout || (art && !uniform && (repeated || outOfPlace || run))) {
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
    if (!spec.visual || spec.visual === 'auto' || (!uniform && (duplicate || sameArt && i > 0))) {
      const match = subjectOf(topic)?.[3];
      const choices = match || family;
      const start = i ? (variation + i) % choices.length : 0;
      const ordered = [match?.[0],...choices.slice(start),...choices.slice(0,start)];
      spec.visual = ordered.find(visual=>visual && !recent.slice(-2).includes(visual));
    }
    recent.push(spec.visual);
  });
}
