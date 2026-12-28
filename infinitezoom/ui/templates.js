import { t } from '../i18n/index.js';
import { zoomRecipes } from '../zoom/recipes.js';
import { timelineForStop } from '../core/animation.js';
import { paintPoses } from '../present/playback.js';
import { waterCycle } from './water-cycle.js';
import { bloom } from './bloom.js';
import { firstFlight } from '../story/flightpath.js';
import { backdropFill, createBlankDeck, makeId, newConnection, newEffect, newFrame, newItem, newSection, newStop } from '../core/model.js';
import { cameraFlight, storySteps, viewForStop } from '../core/story.js';

// Recipes generate ordinary, independent Orbit objects each time a deck is created.
// Nothing in a saved deck depends on the gallery or on a remote image or typeface.
const white = '#ffffff';
const ink = '#232039';
const center = { align: 'center' };

function tools(frame) {
  function add(type, properties) {
    const item = newItem(type, properties);
    frame.items.push(item);
    return item;
  }
  function text(value, x, y, w, size, color, options = {}) {
    const lines = value.split('\n').length;
    return add('text', { text: value, x, y, w, h: Math.ceil(size * 1.16 * lines + 3),
      fontSize: size, weight: 750, color, ...options });
  }
  // Keep the text separate so it can be rewritten without ungrouping the illustration.
  function motif(draw) {
    const start = frame.items.length;
    draw();
    const parts = frame.items.slice(start);
    if (parts.length > 1) {
      const id = makeId('group');
      for (const part of parts) part.groupId = id;
    }
  }
  return {
    text, motif,
    dot: (x, y, radius, color) => add('circle', {
      x: x - radius, y: y - radius, w: 2 * radius, h: 2 * radius, color,
    }),
    box: (x, y, w, h, color, options) => add('shape', { x, y, w, h, color, ...options }),
    line: (x, y, w, h, color, options) => add('line', { x, y, w, h, color, ...options }),
    label: (value, x, y, w, color, options) => text(value, x, y, w, 16, color, {
      spacing: 2, weight: 700, ...options,
    }),
  };
}

function composition(title, paper) {
  const deck = createBlankDeck();
  deck.title = title;
  const layer = newFrame({ free: true, title: 'Free canvas' });
  deck.frames.push(layer);
  const art = tools(layer);
  if (paper) art.box(0, 0, 960, 540, paper, { locked: true });
  const canvas = title => stop(title, { type: 'canvas' });
  const object = (title, item, bend) => stop(title, { type: 'object', frameId: layer.id, itemId: item.id }, bend);
  const area = (title, x, y, w, h, bend) => stop(title, { type: 'region', rect: { x, y, w, h } }, bend);
  return { ...art, deck, canvas, object, area };
}

function stop(title, target, bend = 0) {
  return newStop(target, { title, transition: { duration: bend ? 810 : 680, bend } });
}

function reveal(step, ...items) {
  step.effects = items.map(item => newEffect(item.id, 'fade-in'));
  return step;
}

function section(title, steps) {
  const group = newSection(title);
  group.children.push(...steps);
  return group;
}

function neighborhood() {
  const night = '#10383d';
  const lemon = '#ffe58c';
  const { deck, canvas, object, area, dot, line, box, text, label, motif } = composition('The 15-minute city', night);
  const places = [
    { x: 157, y: 138, name: 'Park', detail: '4 min on foot', color: '#b0eeab' },
    { x: 803, y: 138, name: 'Library', detail: '12 min by bike', color: '#b7daff' },
    { x: 803, y: 402, name: 'Market', detail: '7 min on foot', color: '#ffac90' },
    { x: 157, y: 402, name: 'Station', detail: '9 min on foot', color: '#d8bfff' },
  ];
  const steps = [];
  for (const { x, y, name, detail, color } of places) {
    motif(() => {
      for (let i = 0; i < 6; i++) {
        const t = .31 + i * .047;
        dot(x + (480 - x) * t, y + (270 - y) * t, 3.5, color);
      }
    });
    const first = deck.frames[0].items.length;
    dot(x, y, 103, color);
    const top = y - 46;
    motif(() => {
      if (name === 'Park') {
        line(x - 3, top, 6, 30, night);
        dot(x - 14, top + 2, 15, night);
        dot(x + 14, top + 2, 15, night);
        dot(x, top - 12, 18, night);
      } else if (name === 'Library') {
        for (const offset of [-21, -6, 12]) {
          line(x + offset, top - 22, 11, 48, night, { rotation: offset > 0 ? -15 : 0 });
        }
      } else if (name === 'Market') {
        box(x - 25, top - 5, 50, 34, night);
        dot(x, top - 5, 16, night);
        dot(x, top - 5, 10, color);
        box(x - 25, top - 5, 50, 23, night);
      } else {
        box(x - 24, top - 23, 48, 47, night);
        box(x - 19, top - 16, 38, 17, color);
        for (const side of [-1, 1]) {
          dot(x + 13 * side, top + 12, 4, color);
          dot(x + 13 * side, top + 23, 6, night);
        }
      }
    });
    text(name, x - 90, y - 4, 180, 34, night, { ...center, spacing: -1 });
    const caption = text(detail, x - 92, y + 41, 184, 17, night, { ...center, weight: 550 });
    const step = reveal(area(name, x - 119, y - 116, 238, 232, 60), caption);
    for (const item of deck.frames[0].items.slice(first)) item.jumpId = step.id;
    steps.push(step);
  }
  const first = deck.frames[0].items.length;
  const hub = dot(480, 270, 162, lemon);
  text('15', 337, 128, 286, 151, night, { ...center, spacing: -9, weight: 850 });
  label('MINUTE CITY', 345, 307, 270, night, { ...center, fontSize: 24, h: 35, spacing: 3 });
  line(436, 352, 88, 3, night);
  text('A local map', 365, 369, 230, 18, night, { ...center, weight: 500 });
  deck.story.push(canvas('Around the neighborhood'), object('The central idea', hub), section('Four destinations', steps),
    canvas('How close is everything?'));
  for (const item of deck.frames[0].items.slice(first)) item.jumpId = deck.story.at(-1).id;
  deck.story[0].notes = 'Ask the audience which place they would visit first. The route follows the map clockwise.';
  return deck;
}

function portfolio() {
  const paper = '#251622';
  const cream = '#fff6e3';
  const { deck, canvas, area, dot, line, box, text, label, motif } = composition('Selected work', paper);
  text('Selected work', 40, 35, 662, 77, cream, { spacing: -3, fontFamily: 'Georgia', weight: 500 });
  label('STUDIO   /   03', 674, 76, 238, cream, { align: 'right' });
  const projects = [
    ['Sol', 'IDENTITY', '#ffad36', '#6b1629'],
    ['Bloom', 'PRINT', '#ffbad3', '#de303d'],
    ['Pulse', 'SOUND', '#2946ed', '#c5fbde'],
  ];
  const steps = projects.map(([name, field, color, mark], i) => {
    const x = 44 + i * 299;
    const cx = x + 137;
    const cy = 293;
    box(x, 149, 274, 347, color);
    const print = i === 2 ? cream : paper;
    label('0' + (i + 1), x + 22, 169, 60, print);
    label(field, x + 68, 169, 184, print, { align: 'right' });
    motif(() => {
      if (i === 0) {
        for (let n = 0; n < 7; n++) dot(cx, cy + 14, 90 - n * 12, n % 2 ? color : mark);
      } else if (i === 1) {
        for (let n = 0; n < 8; n++) {
          const a = n * Math.PI / 4;
          dot(cx + Math.sin(a) * 55, cy + 14 + Math.cos(a) * 55, 35, mark);
        }
        dot(cx, cy + 14, 37, paper);
        dot(cx, cy + 14, 18, color);
      } else {
        for (let n = 0; n < 13; n++) {
          const wave = Math.sin(n * .76);
          const height = 88 + 63 * wave;
          line(cx - 101 + n * 16, cy + 15 - height / 2, 10, height, mark);
        }
      }
    });
    const title = text(name, x + 18, 409, 240, 56, print, { ...center, spacing: -2, weight: 800 });
    const view = area(name + ' · ' + field.toLowerCase(), x - 8, 139, 290, 367, i ? -52 : 20);
    view.notes = 'Explain the brief, the key design choice and the result for this project.';
    return reveal(view, title);
  });
  deck.story.push(canvas('Studio portfolio'), ...steps, canvas('Selected work'));
  return deck;
}

function launch() {
  const { deck, canvas, box, text, label, dot, motif } = composition('Launch plan');
  const violet = '#4527a5';
  box(0, 0, 960, 168, violet, { locked: true });
  label('PRODUCT TEAM    /    6 WEEKS', 35, 27, 540, '#ccbbff');
  text('Launch plan', 31, 48, 620, 85, white, { spacing: -4 });
  motif(() => {
    for (let i = 0; i < 4; i++) {
      dot(696 + i * 59, 85, 50, ['#8966e5', '#c6b3ff', '#e7dcff', '#caff87'][i]);
    }
    dot(873, 85, 18, violet);
  });
  const stages = [
    ['Listen', '01–02', '#d2c4ff', 'Talk to five\nearly customers.'],
    ['Build', '03–04', '#ffbba4', 'Test one small\nprototype.'],
    ['Ship', '05–06', '#d2fe92', 'Open the pilot.\nMeasure usage.'],
  ];
  const frames = [];
  const steps = stages.map(([title, weeks, fill, task], i) => {
    const frame = newFrame({ title: '', x: i * 336, y: 199, w: 288, h: 341 });
    const item = tools(frame);
    item.box(0, 0, 288, 341, fill, { locked: true });
    item.text('0' + (i + 1), 18, 5, 220, 91, ink, { spacing: -5, weight: 790 });
    item.label('WEEKS ' + weeks, 23, 119, 252, ink);
    item.line(23, 157, 238, 2, ink);
    item.text(title, 20, 173, 250, 51, ink, { spacing: -2 });
    const description = item.text(task, 23, 246, 245, 23, ink, { weight: 490 });
    if (i) deck.connections.push(newConnection(frames[i - 1].id, frame.id));
    deck.frames.push(frame);
    frames.push(frame);
    return reveal(stop(title, { type: 'frame', frameId: frame.id }, i === 1 ? 60 : -40), description);
  });
  deck.story.push(canvas('Launch plan'), section('Six-week schedule', steps),
    stop('Check dependencies', { type: 'wide', frameIds: frames.map(frame => frame.id) }));
  deck.story[0].notes = 'Name the audience for the pilot and the one signal that would make it a success.';
  return deck;
}

function moon() {
  const night = '#151735';
  const glow = '#ffefc3';
  const haze = '#b3bafd';
  const { deck, canvas, area, box, text, label, dot, line, motif } = composition('Moon phases', night);
  motif(() => {
    for (const [x, y, r] of [[92, 54, 4], [239, 51, 2], [366, 88, 3], [432, 35, 2], [514, 169, 4],
      [433, 221, 3], [555, 286, 2], [543, 56, 4], [856, 69, 3], [902, 217, 2], [889, 297, 4]]) dot(x, y, r, haze);
    for (const [x, y] of [[370, 153], [848, 246], [470, 292]]) {
      line(x - 8, y, 18, 2, glow);
      line(x, y - 8, 2, 18, glow);
    }
  });
  text('Moon', 49, 64, 460, 103, white, { fontFamily: 'Georgia', weight: 500, spacing: -3 });
  text('phases', 49, 154, 460, 103, white, { fontFamily: 'Georgia', weight: 500, spacing: -3 });
  label('AN ASTRONOMY LESSON', 54, 295, 430, haze);
  motif(() => {
    for (let n = 0; n < 4; n++) dot(697, 176, 150 - n * 11, ['#1e2149', '#292d60', '#343774', glow][n]);
    for (const [x, y, r] of [[755, 116, 18], [772, 162, 8], [751, 228, 22], [706, 245, 8]]) dot(x, y, r, '#edd9a6');
    dot(639, 151, 108, '#343774');
  });
  line(54, 357, 850, 1.5, '#46487a');
  const phases = ['New moon', 'First quarter', 'Full moon', 'Last quarter'];
  const names = phases.map((name, i) => {
    const cx = 126 + i * 235;
    motif(() => {
      dot(cx, 429, 40, '#7b80bf');
      dot(cx, 429, 38, i === 0 ? '#343774' : glow);
      if (i === 1 || i === 3) {
        box(i === 1 ? cx - 49 : cx, 378, 49, 102, night);
        line(cx - 1, 389, 2, 80, '#7b80bf');
      }
    });
    return text(name, cx - 108, 485, 216, 21, glow, { ...center, weight: 600 });
  });
  const quarters = area('The repeating cycle', 14, 370, 932, 160, -52);
  quarters.notes = 'Invite learners to name each phase before you reveal its label.';
  const crescent = area('Waxing crescent', 529, 15, 344, 326, 35);
  crescent.notes = 'Sunlight illuminates half the Moon. The part we can see changes as the Moon orbits Earth.';
  deck.story.push(canvas('Moon phases'), crescent, reveal(quarters, ...names),
    area('From new to full', 12, 371, 694, 155), area('The waning half', 512, 369, 437, 162),
    canvas('What happens next?'));
  return deck;
}

function harvest() {
  const pine = '#104838';
  const lime = '#d7fa84';
  const { deck, canvas, area, box, text, label, dot, line, motif } = composition('Harvest report', '#fdf6e3');
  label('RIVER GARDEN     /     YEAR IN REVIEW', 45, 37, 710, pine);
  text('Harvest report', 39, 61, 765, 76, pine, { spacing: -3 });
  motif(() => {
    for (const dx of [-20, 20]) {
      for (const dy of [-20, 20]) dot(863 + dx, 90 + dy, 24, pine);
    }
    dot(863, 90, 13, lime);
  });
  box(41, 176, 361, 322, pine);
  label('GROWN TOGETHER', 66, 202, 319, lime);
  const total = text('428', 57, 224, 335, 130, white, { spacing: -6, weight: 800 });
  text('kg harvested', 68, 377, 292, 34, white, { weight: 500 });
  const delta = text('18% more than last year', 69, 450, 318, 20, lime, { weight: 600 });
  box(423, 176, 496, 322, lime);
  label('MONTHLY YIELD    /    KG', 450, 202, 455, pine);
  line(450, 440, 441, 2, pine);
  const values = [35, 72, 128, 112, 81];
  const bars = values.map((value, i) => {
    const x = 460 + i * 89;
    const h = Math.round(value * 1.28);
    const bar = box(x, 440 - h, 65, h, i === 2 ? '#f77845' : pine);
    text(String(value), x - 4, 410 - h, 73, 21, pine, center);
    text(['May', 'Jun', 'Jul', 'Aug', 'Sep'][i], x - 4, 454, 73, 17, pine, { ...center, weight: 560 });
    return bar;
  });
  const trend = reveal(area('Monthly yield', 416, 170, 508, 337, -39), ...bars);
  trend.notes = 'Ask what changed in July. Replace the sample quantities and resize the bars to match your own data.';
  deck.story.push(canvas('A season in numbers'), reveal(area('The harvest', 34, 171, 375, 331), total, delta),
    trend, area('Peak season', 633, 237, 193, 258, 27), canvas('What should we plant next year?'));
  return deck;
}

function retro() {
  const paper = '#fff2db';
  const plum = '#421d45';
  const { deck, canvas, area, box, text, label, dot, line, motif } = composition('Team retro', paper);
  text('Team retro', 44, 37, 710, 84, plum, { spacing: -4 });
  box(700, 54, 211, 59, plum);
  label('30 MINUTES', 706, 74, 199, paper, center);
  const notes = [
    ['Keep', 'Pair up for\nclient demos.', '#ffb9cf', -3, 0],
    ['Change', 'Write shorter\nmeeting notes.', '#ffda69', 2, 17],
    ['Try', 'Save a quiet\nhour each day.', '#cabcff', -2, -3],
  ];
  const votes = [];
  const cards = notes.map(([title, prompt, color, tilt, offset], i) => {
    const x = 48 + i * 297, y = 169 + offset;
    box(x, y, 264, 242, color, { rotation: tilt });
    line(x + 84, y - 5, 95, 16, '#ebbb92', { rotation: -tilt });
    text(title, x + 22, y + 39, 225, 39, plum, { weight: 800, spacing: -1 });
    text(prompt, x + 22, y + 106, 225, 25, plum, { weight: 520 });
    motif(() => {
      for (let n = 0; n < i + 1; n++) votes.push(dot(x + 36 + n * 27, y + 204, 10, plum));
    });
    const step = area(title, x - 14, y - 19, 292, 278, i === 1 ? 38 : -35);
    step.notes = ['Which habit should we keep?', 'What slowed us down?', 'Pick one new experiment.'][i];
    return step;
  });
  text('Choose one experiment for next week.', 40, 464, 880, 27, plum, { ...center, weight: 550 });
  deck.story.push(canvas('Look back together'), section('Discussion', cards), reveal(canvas('Vote on a next step'), ...votes));
  return deck;
}

function coastlines() {
  const deck = { ...createBlankDeck(), title:'Coastlines · A Pencil exercise' };
  const paper = '#fff9ec', navy = '#193b4a', sea = '#097c82', sun = '#fa723f';
  const frame = { ...newFrame({x:0,y:0,w:1280,h:800,title:'',theme:'white'}), id:'coastlines' };
  deck.frames.push(frame);
  deck.story.push({ ...newStop({type:'frame',frameId:frame.id},{title:'Coastlines'}), id:'sketch' });
  deck.story.push({ ...newStop({type:'region', rect:{x:52,y:252,w:575,h:438},fit:true},
    {title:'Notice the changing line width'}), id:'reference' });
  deck.story.push({ ...newStop({type:'frame',frameId:frame.id},{title:'Compare your waves'}), id:'compare' });
  function add(type,x,y,w,h,color,props={}) {
    const item = newItem(type,{x,y,w,h,color,...props});
    frame.items.push({...item,id:'coast-'+frame.items.length});
  }
  function label(text,x,y,w,size,props={}) {
    add('text',x,y,w,size*1.35,navy,{text,fontSize:size,fontFamily:'system-ui',weight:600,...props});
  }
  function brush(points,width,color,name) {
    const xs=points.map(p=>p[0]), ys=points.map(p=>p[1]);
    const x=Math.min(...xs), y=Math.min(...ys), w=Math.max(...xs)-x, h=Math.max(...ys)-y;
    const unit=(p,range)=>range ? Math.round(100000*p/range)/1000 : 50;
    const ink=points.map(([u,v])=>unit(u-x,w)+','+unit(v-y,h)).join(' ');
    const pressure=points.map(p=>Math.round(p[2]*255).toString(16).padStart(2,'0')).join('');
    add('drawing',x-width/2,y-width/2,w+width,h+width,color,
      {variant:'pen',ink,pressure,strokeWidth:width,layerName:name});
  }
  add('shape',0,0,1280,800,paper,{locked:true,layerName:'Paper'});
  label('ORBIT    /    SKETCHBOOK',60,44,620,17,{spacing:3,color:sea,weight:700});
  label('01     —     INK',960,44,260,17,{align:'right',spacing:2,color:sea});
  add('line',60,87,1160,2,'#cedccc');
  label('Coastlines',55,115,600,88,{fontFamily:'Georgia',weight:500,italic:true,spacing:-3});
  label('Draw another stretch of sea.',680,140,540,30);
  label('Press gently, then lean into each wave.',680,186,550,22,{weight:400});
  add('shape',60,262,558,374,'#dbefe5',{locked:true,layerName:'Sky'});
  add('shape',662,262,558,374,'#f3eddf',{locked:true,layerName:'Practice area'});
  add('circle',344,308,148,148,sun,{layerName:'Sun'});
  for (let i=0;i<5;i++) {
    const wave = Array.from({length:96},(_,j)=>{
      const t=j/95;
      const a=2*Math.PI*t;
      const z=a*(1.15+.12*i)+.94*i;
      return [101+474*t,462+31*i+12*Math.sin(z)+7*Math.cos(z*2.7),
        .04+.92*Math.sin(t*Math.PI)*(.6+.4*Math.sin(z+.1))];
    });
    brush(wave,17,i%2?navy:sea,'Wave '+(i+1));
  }
  for (const [x,y,k] of [[152,371,1.3],[252,320,.82],[259,400,.56]]) {
    const wing=[[0,2,.08],[14,0,.68],[29,7,1],[37,18,.62],[44,6,.83],[59,0,.61],[76,0,.02]];
    brush(wing.map(([u,v,p])=>[x+u*k,y+v*k,p]),7*k,navy,'Gull');
  }
  label('REFERENCE',60,659,360,16,{spacing:3,color:sea,weight:700});
  label('YOUR TURN',662,659,350,16,{spacing:3,color:sea,weight:700});
  label('Try the pen at 10 px. Use two fingers to zoom, then circle your waves with the lasso.',60,723,1170,23,{weight:400});
  return deck;
}

const designs = [
  { recipe: neighborhood, category: 'Mind map', description: 'Move between a central idea and four connected destinations.' },
  { recipe: portfolio, category: 'Portfolio', description: 'Spotlight three pieces, then pull back to see the collection.' },
  { recipe: launch, category: 'Roadmap', description: 'Reveal tasks in three linked frames and compare them side by side.' },
  { recipe: moon, category: 'Lesson', description: 'Explore a close-up and quiz the audience with four reveals.' },
  { recipe: harvest, category: 'Report', description: 'Zoom from a headline number into the bars of a chart.' },
  { recipe: retro, category: 'Workshop', description: 'Lead a discussion and reveal the votes on each idea.' },
  { recipe: firstFlight, category: 'First flight', description: 'Follow a night patrol in this fictional island story. Use Present to reveal the lights and compare the two roads.' },
  { recipe: bloom, category: 'Bloom', description: 'Bring in a bee on a curved path, zoom in on a strawberry and return to the whole map.' },
  { recipe: coastlines, category: 'Coastlines', description: 'Try Apple Pencil, a finger or a mouse. Choose Use this template to open Draw. Add waves on the right, then try the lasso.' },
  { recipe: waterCycle, category: 'Water cycle', description: 'Follow a puddle from evaporation to rainfall. Pause on the arrows and raindrops, then return to the opening question.' },
];

// Keep the original public template names and button indices stable.
const originalCount = designs.length;
const subjects = ['Universe', 'Internet', 'Consciousness', 'Desert', 'Ecosystems',
  'Space station', 'City life', 'Global economy', 'Rainfall'];
for (const [index, { id, make, title }] of zoomRecipes.entries()) {
  designs.push({ recipe: make, category: subjects[index], slug: 'infinitezoom-' + id, title });
}

function templateIndex(name) {
  return designs.findIndex(entry => (entry.slug ?? entry.category.toLowerCase().replaceAll(' ', '-')) === name);
}

// Return a fresh editable deck for the requested template.
export function starterDeck(name) {
  const design = designs[templateIndex(name)];
  if (!design) throw new Error('Unknown template.');
  return design.recipe();
}

function icon(name) {
  return `<svg class="icon" aria-hidden="true"><use href="#i-${name}"/></svg>`;
}

// The preview uses the same item renderer and camera targets as the editor.
// It stays inert, including jump links, and never modifies the open project.
export function preview(container, deck, itemMarkup, renderConnections, renderFrame, cover = false) {
  const steps = storySteps(deck);
  const posed = steps.some(step => step.poses?.length);
  // Only decode images visible on the first stop of a gallery card. The
  // detailed tour uses all objects and the same pose transitions as Present.
  const first = cover ? new Map(steps[0].poses.map(pose => [pose.itemId, pose.opacity])) : null;
  const onCover = item => !first || (first.get(item.id) ?? item.opacity ?? 100) > 0;

  const stage = document.createElement('span');
  stage.className = 'tpl-stage';
  stage.inert = true;
  stage.setAttribute('aria-hidden', 'true');
  for (const frame of deck.frames) {
    const layer = document.createElement('span');
    layer.className = frame.free ? 'tpl-layer' : 'tpl-layer tpl-card-frame';
    if (posed && frame.free) {
      layer.classList.add('frame', 'free-layer', 'is-current');
      layer.dataset.frameId = frame.id;
    }
    Object.assign(layer.style, { left: frame.x + 'px', top: frame.y + 'px',
      width: frame.w + 'px', height: frame.h + 'px' });
    layer.innerHTML = frame.backdrop && renderFrame ? renderFrame(frame) :
      frame.items.filter(onCover).map(item => itemMarkup(item, false)).join('');
    stage.append(layer);
  }
  if (deck.backdrop) container.style.background = backdropFill(deck.backdrop);
  if (deck.connections.length) stage.insertAdjacentHTML('afterbegin',renderConnections(false,deck));
  container.append(stage);
  let current = 0, flight;
  function show(index, animate = true) {
    if (!steps[index]) return;
    const previous = current;
    current = index;
    const width = container.clientWidth;
    const height = container.clientHeight;
    if (!width || !height) return;
    const target = viewForStop(deck, steps[index]).rect;
    // Scale Orbit's usual presentation margin with the small preview, so
    // lettering near the camera boundary remains inside the composition.
    const fit = rect => Math.min(width / rect.w, height / rect.h) * (posed ? .88 : 1);
    const transform = (x, y, scale) =>
      `translate(${width / 2 - x * scale}px,${height / 2 - y * scale}px) scale(${scale})`;
    const destination = fit(target);
    const initial = new DOMMatrixReadOnly(getComputedStyle(stage).transform);
    flight?.cancel();
    stage.style.transform = transform(target.x + target.w / 2, target.y + target.h / 2, destination);
    let timing;
    const source = viewForStop(deck, steps[previous]);
    const reverse = previous > index;
    const transition = steps[reverse ? previous : index].transition;
    if (animate && index !== previous && transition.travel !== 'cut' &&
        !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const [path, options] = cameraFlight(source.rect, target, initial, destination, width, height, transition, reverse);
      timing = options;
      flight = stage.animate(path, timing);
    }
    if (posed) {
      const { poses, initial } = timelineForStop(deck, steps[index]);
      paintPoses(stage, poses, initial, source.frameIds, timing);
    }
  }
  const resize = new ResizeObserver(() => show(current, false));
  resize.observe(container);
  show(0, false);
  return { show, close() {
    resize.disconnect();
    for (const animation of stage.getAnimations({ subtree: true })) animation.cancel();
    stage.remove();
  } };
}

export function setupTemplates({ createProject, notify, itemMarkup, renderConnections, renderFrame, startDrawing, startZoom }) {
  const dialog = document.createElement('dialog');
  dialog.className = 'utility-dialog';
  dialog.id = 'template-dialog';
  dialog.setAttribute('aria-labelledby', 'template-title');
  document.body.append(dialog);
  const find = id => dialog.querySelector('#' + id);
  const previews = [];
  let navigate, busy = false;

  function reset() {
    navigate = undefined;
    while (previews.length) previews.pop().close();
    dialog.replaceChildren();
    dialog.scrollTop = 0;
  }
  function header(title, back) {
    const row = document.createElement('div');
    row.className = 'tpl-heading';
    row.innerHTML = `${back ? `<button id="template-back" aria-label="${t('All templates')}">${icon('arrow-left')}</button>` : ''}
      <h2 id="template-title"></h2>
      <button id="template-close" aria-label="${t('Close templates')}">${icon('close')}</button>`;
    dialog.append(row);
    find('template-title').textContent = title;
    find('template-close').onclick = () => dialog.close();
    if (back) find('template-back').onclick = back;
  }

  async function create(index) {
    if (busy) return;
    busy = true;
    dialog.setAttribute('aria-busy', 'true');
    try {
      const deck = designs[index].recipe();
      const result = await createProject(deck);
      dialog.close();
      if (result !== false) {
        if (designs[index].recipe === coastlines) startDrawing();
        notify((t('Created') + ' ') + deck.title);
      }
    } catch (error) {
      dialog.close();
      notify((t('Could not create this deck.') + ' ') + error.message);
    } finally {
      busy = false;
      dialog.removeAttribute('aria-busy');
    }
  }

  function gallery(focusIndex = 0) {
    reset();
    header(t('Choose a template'));
    const zoom = focusIndex >= originalCount;
    const collections = document.createElement('div');
    collections.className = 'tpl-collections';
    collections.innerHTML = `<div role="group" aria-label="${t('Template collections')}">
      <button id="template-originals" aria-pressed="${!zoom}">${icon('template')} ${t('Originals')}</button>
      <button id="template-infinitezoom" aria-pressed="${zoom}">${icon('fit')} ${t('Infinite Zoom')}</button>
    </div>`;
    dialog.append(collections);
    find('template-originals').onclick = () => { if (zoom) gallery(); };
    find('template-infinitezoom').onclick = () => { if (!zoom) gallery(originalCount); };
    if (startZoom && zoom) {
      const button = document.createElement('button');
      button.id = 'template-start-zoom';
      button.innerHTML = icon('plus') + t('Create a zoom story');
      button.onclick = () => { dialog.close(); startZoom(); };
      collections.append(button);
    }
    const intro = document.createElement('p');
    intro.className = 'tpl-intro';
    intro.textContent = zoom
      ? t('See how a detail becomes a whole scene in eight steps. Each example includes German text and notes.')
      : t('Preview a story path, then customize the text, artwork and camera moves.');
    const grid = document.createElement('div');
    grid.className = 'tpl-grid';
    dialog.append(intro, grid);
    // Draw the nine detailed covers incrementally; buttons already work
    // while the vector illustrations are being prepared.
    const pending = [];
    designs.forEach(({ recipe, category, title }, i) => {
      if ((i >= originalCount) !== zoom) return;
      const deck = zoom ? null : recipe();
      const label = title ?? deck.title;
      const card = document.createElement('article');
      card.className = 'tpl-card';
      card.innerHTML = `<button class="tpl-preview" data-preview-template="${i}">
          <span class="tpl-screen"></span>
          <span class="tpl-hover">${icon('play')} ${t('Preview')}</span>
        </button>
        <div class="tpl-caption"><div><h3></h3><span></span></div>
          <button class="tpl-use" data-use-template="${i}">${t('Use')}</button>
        </div>`;
      const button = card.querySelector('.tpl-preview');
      button.setAttribute('aria-label', (t('Preview') + ' ') + label);
      button.onclick = () => tour(i, deck ?? recipe());
      card.querySelector('h3').textContent = label;
      const subtitle = card.querySelector('.tpl-caption span');
      subtitle.textContent = t(category);
      const use = card.querySelector('.tpl-use');
      use.setAttribute('aria-label', (t('Use') + ' ') + label);
      use.onclick = () => create(i);
      grid.append(card);
      const draw = project => {
        subtitle.textContent = t(category) + ' · ' + t('{0} stops', storySteps(project).length);
        previews.push(preview(card.querySelector('.tpl-screen'), project, itemMarkup, renderConnections, renderFrame, zoom));
      };
      if (zoom) pending.push(() => draw(recipe()));
      else draw(deck);
    });
    const covers = Array.from(grid.querySelectorAll('.tpl-preview'));
    const index = zoom ? focusIndex - originalCount : focusIndex;
    covers[index].focus();
    if (zoom) {
      // Render the focused card first when returning from the tour.
      pending.unshift(...pending.splice(index, 1));
      let request;
      const drawNext = () => {
        if (!dialog.open || !grid.isConnected) return;
        pending.shift()();
        if (pending.length) request = requestAnimationFrame(drawNext);
      };
      request = requestAnimationFrame(drawNext);
      previews.push({ close: () => cancelAnimationFrame(request) });
    }
    navigate = delta => {
      const card = document.activeElement?.closest('.tpl-card');
      const current = covers.indexOf(card?.querySelector('.tpl-preview'));
      const next = Math.min(covers.length - 1, Math.max(0, current + delta));
      covers[next].focus();
    };
  }

  function tour(i, deck) {
    reset();
    header(deck.title, () => gallery(i));
    const content = document.createElement('div');
    content.className = 'tpl-detail';
    content.innerHTML = `<div class="tpl-screen"></div>
      <div class="tpl-transport">
        <button id="template-prev" aria-label="${t('Previous stop')}">${icon('arrow-left')}</button>
        <div id="template-position" aria-live="polite"></div>
        <button id="template-next" aria-label="${t('Next stop')}">${icon('arrow-right')}</button>
      </div>
      <div class="tpl-footer">
        <p></p><button id="template-use" class="tpl-use">${t('Use this template')} ${icon('arrow-right')}</button>
      </div>`;
    content.querySelector('p').textContent = i >= originalCount
      ? deck.frames[0].title : t(designs[i].description);
    dialog.append(content);
    const player = preview(content.querySelector('.tpl-screen'), deck, itemMarkup, renderConnections, renderFrame);
    previews.push(player);
    const steps = storySteps(deck);
    let cursor = 0;
    const prev = find('template-prev'), next = find('template-next');
    const map = designs[i].recipe === neighborhood;
    const hotspots = [];
    let backToMap, origin;
    if (map) {
      // Keep artwork inert. Accessible targets use the same bounds as the
      // camera, so pointer, keyboard and touch users can choose a branch.
      const bounds = viewForStop(deck, steps[0]).rect;
      const screen = content.querySelector('.tpl-screen');
      // Carry the map's paper color into the margins of edge destinations.
      screen.style.background = deck.frames[0].items[0].color;
      const instruction = document.createElement('p');
      instruction.className = 'tpl-map-instruction';
      instruction.textContent = t('Choose a destination to zoom in. Return to the map to try another.');
      screen.before(instruction);
      content.querySelector('.tpl-footer p').textContent = t('This preview leaves your deck untouched.');
      const percent = n => n * 100 + '%';
      for (const [index, step] of steps.entries()) {
        if (step.target.type === 'canvas') continue;
        const rect = viewForStop(deck, step).rect;
        const button = document.createElement('button');
        button.className = 'tpl-hotspot';
        button.setAttribute('aria-label', (t('Zoom to') + ' ') + step.title);
        Object.assign(button.style, {
          left: percent((rect.x - bounds.x) / bounds.w),
          top: percent((rect.y - bounds.y) / bounds.h),
          width: percent(rect.w / bounds.w),
          height: percent(rect.h / bounds.h),
        });
        button.onclick = () => {
          origin = { cursor, button };
          navigate(index - cursor);
          backToMap.focus({ preventScroll: true });
        };
        screen.append(button);
        hotspots.push(button);
      }
      backToMap = document.createElement('button');
      backToMap.id = 'template-map';
      backToMap.innerHTML = icon('map') + (' ' + t('Return to map'));
      backToMap.onclick = () => {
        navigate((origin?.cursor ?? 0) - cursor);
        (origin?.button ?? hotspots[0]).focus({ preventScroll: true });
      };
      screen.append(backToMap);
    }
    navigate = delta => {
      const index = Math.min(steps.length - 1, Math.max(0, cursor + delta));
      const focused = document.activeElement;
      player.show(index);
      cursor = index;
      if (map) {
        const overview = steps[index].target.type === 'canvas';
        for (const button of hotspots) button.hidden = !overview;
        backToMap.hidden = overview;
      }
      find('template-position').textContent = `${cursor + 1} / ${steps.length}  ·  ${steps[cursor].title}`;
      prev.disabled = cursor === 0;
      next.disabled = cursor === steps.length - 1;
      if (prev.disabled && focused === prev) next.focus();
      if (next.disabled && focused === next) prev.focus();
    };
    next.onclick = () => navigate(1);
    prev.onclick = () => navigate(-1);
    find('template-use').onclick = () => create(i);
    navigate(0);
    next.focus({ preventScroll: true });
  }

  dialog.addEventListener('keydown', event => {
    event.stopPropagation();
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      navigate?.(event.key === 'ArrowRight' ? 1 : -1);
    } else if (event.key === 'Escape' && find('template-back')) {
      event.preventDefault();
      find('template-back').click();
    }
  });
  dialog.addEventListener('close', reset);
  dialog.addEventListener('cancel', event => { if (busy) event.preventDefault(); });
  return function openTemplates(name) {
    if (dialog.open || busy) return;
    dialog.showModal();
    const index = templateIndex(name);
    if (index >= 0) tour(index, designs[index].recipe());
    else gallery(name === 'infinitezoom' ? originalCount : 0);
  };
}
