import { language } from '../i18n/index.js';
import { illustration } from '../ai/ai-design-art.js';
import { newItem, createBlankDeck } from '../core/model.js';
import { sampleOutline } from '../ai/ai-examples.js';
import { outlinePlan } from '../ai/ai-outline.js';
import { designInput } from '../ai/ai-storyboard.js';
import { designSlides, designPalette } from '../ai/ai-design.js';
import { closeupCandidate } from '../ai/ai-closeups.js';
import { draftRows, prepareChapters, layoutChapters, assembleChapters } from '../story/chapters.js';

const cues = {
  de:[
    'Wo habt ihr nach dem letzten Regen eine Pfütze gesehen? Lasst zwei Vermutungen zu, wohin das Wasser verschwunden ist.',
    'Die Pfeile stehen für unsichtbaren Wasserdampf. Vergleicht einen nassen Lappen in der Sonne mit einem im Schatten.',
    'Was seht ihr am kalten Fenster nach dem Duschen? Erklärt den Übergang von Wasserdampf zu flüssigem Wasser.',
    'Verfolgt einen Tropfen. Wodurch wächst er, bevor er zu Boden fällt?',
    'Vergleicht eine Wiese mit einer asphaltierten Straße. Wohin fließt der Regen jeweils?',
    'Kehrt zu den Vermutungen vom Anfang zurück. Markiert beim nächsten Schauer den Rand einer Pfütze und beobachtet ihn später noch einmal.'
  ],
  en:[
    'Where did you see a puddle after the last rain? Collect two guesses about where the water went.',
    'The arrows stand for invisible water vapour. Compare a wet cloth in sunlight with one in the shade.',
    'What do you see on a cold window after a shower? Explain the change from water vapour to liquid water.',
    'Follow a single drop. What makes it grow before it falls?',
    'Compare a meadow with a paved street. Where does the rain go in each case?',
    'Return to the opening guesses. After the next shower, mark the edge of a puddle and check it again later.'
  ]
};

// Use the same editable objects and camera geometry as a reviewed local draft.
export function waterCycle() {
  const outline = sampleOutline(language,'water');
  const plan = outlinePlan(outline,{theme:'Harbor',direction:'gallery',variation:1});
  const rows = designInput(outline,plan);
  rows.forEach((row,i)=>{ row.notes = cues[language][i]; });
  // Center the small diagram above the copy. A zoom into a full-height
  // sidebar would leave a clipped strip of the paragraph in view.
  rows[1].variation = 0;
  rows[1].animation = 'rise';
  rows[3].animation = 'glide';
  rows[3].motionPlan = {direction:'top',distance:12};
  rows[4].visual = 'landscape';
  const options = {direction:plan.direction,theme:plan.theme,variation:plan.variation,
    presentationStyle:'zoom',motion:'Subtle',pace:'slow'};
  const slides = designSlides(rows,options);
  const details = new Map();
  for (const i of [1,3]) {
    const {frame} = slides[i];
    const shot = closeupCandidate({...rows[i],frame});
    if (shot) details.set(frame.id,shot);
  }
  const deck = {...createBlankDeck(),title:rows[0].title,
    backdrop:{kind:'solid',color:designPalette(plan.theme).dark,ink:'auto'}};
  const chapters = prepareChapters(draftRows(slides),'zoom');
  const layout = layoutChapters(deck,chapters,'map',{...options,palette:designPalette(plan.theme),
    tour:{details,chapters:false,pace:options.pace}});
  const lesson = assembleChapters(deck,layout);
  // Upper card links start a chapter. The illustrated shortcuts below them
  // revisit the two details or the field exercise during questions.
  const hub = layout.hubs[0];
  const cards = hub.items.filter(item=>item.type === 'shape' && item.jumpId);
  const names = language === 'de' ? ['Verdunstung','Regen','Beobachtung'] : ['Evaporation','Rain','Observation'];
  const colors = {...designPalette(plan.theme),light:'#438f9e'};
  cards.forEach((card,i)=>{
    const target = lesson.story[i+1].children.at(-1);
    const heading = hub.items.find(item=>item.groupId === card.groupId && item.y > card.y+40);
    heading.h = 92;
    const art = illustration(['evaporation','rain','landscape'][i],
      card.x+(card.w-92)/2,card.y+148,92,colors);
    const link = {jumpId:target.id,groupId:art[0].groupId};
    hub.items.push(...art.map(item=>({...item,...link})),
      newItem('text',{x:card.x+12,y:card.y+244,w:card.w-24,h:30,text:names[i],
        color:colors.dark,fontSize:19,weight:650,align:'center',...link}));
  });
  return lesson;
}
