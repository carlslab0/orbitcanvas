import { newFrame, newItem, newStop } from '../core/model.js';
import { chartItems } from '../canvas/charts.js';
import { directions, validVariation, imageLayouts, visuals } from './ai-direction.js';
import { comparisonPair, composeDirected } from './ai-compositions.js';
import { illustration } from './ai-design-art.js';
import { animateDraft, animateStop } from './ai-animation.js';

import { designPalette } from './ai-palettes.js';
export { designPalette };

const numbers = n => String(n).padStart(2, '0');
const single = value => typeof value === 'string' ? value.trim().replace(/\s+/gu, ' ') : '';
const charts = ['bar','line','donut','table'];
const stages = ['comparison','process','diagram'];
const layouts = ['hero','section','editorial','statement','metric','quote','closing', ...charts, ...stages];

function chooseVisual(slide, index, theme, layout, direction, variation) {
  const visual = single(slide.visual).toLowerCase();
  if (visual !== 'auto' && visuals.includes(visual)) return visual;
  const topic = [visual, slide.title, slide.detail].join(' ').toLowerCase();
  if (direction) {
    if (/flower|bloom|blüte|blume|florist/.test(topic)) return 'bloom';
    if (/architect|building|bauwerk|gebäude|housing|wohn|urban|city|stadt/.test(topic)) return 'architecture';
    if (/forest|mountain|berg|wald|landscap|landschaft|climat|klima|ocean|meer/.test(topic)) return 'landscape';
    if (/network|connect|netz|verbund|collabor|zusammen|team|community/.test(topic)) return 'network';
    if (/audio|sound|frequenz|wave|welle|signal|mus(ic|ik)|radio/.test(topic)) return 'signal';
  }
  if (/garden|plant|forest|green|nature|agricult|sustainab|jard[ií]n|pflanz|garten|gärten|庭|植物/.test(topic)) return 'leaf';
  if (/planet|earth|global|travel|world|mond[eia]|welt|世界|地球/.test(topic)) return 'globe';
  if (/growth|revenue|progress|increase|crecimiento|hausse|wachstum|umsatz|成長/.test(topic)) return 'growth';
  if (direction) {
    const lead = {editorial:'architecture',gallery:'landscape',blueprint:'network',kinetic:'bloom'};
    const options = [lead[direction],'layers','signal','orbit','bloom','globe','spark','target'];
    return options[(index + variation)%options.length];
  }
  if (layout === 'closing') return 'target';
  if (layout === 'hero') return theme === 'Botanical' ? 'leaf' : 'orbit';
  return ['layers','globe','spark','orbit','target'][index%5];
}

// Greedy line measurement with a safety margin for other devices and CSS
// text-wrap:pretty. The fallback keeps the designer usable in Node as well.
let metrics;
function fit(value, w, h, maximum, { font='system-ui', weight=500, limit=20, leading=1.24,
  balance=false, wordFloor, caption=false } = {}) {
  const context = metrics ??= globalThis.document?.createElement('canvas').getContext('2d');
  if (context) context.font = weight + ' 100px ' + font;
  const estimate = c => /[ .,il'!:]/.test(c) ? .34 : /[a-z0-9]/.test(c) ? .62 : /[A-Z]/.test(c) ? .79 : 1.05;
  const measure = s => context ? context.measureText(s).width/100 :
    [...s].reduce((sum,c) => sum + estimate(c), 0);
  const paragraphs = value.split('\n').map(line => line.split(/(\s+|[\u3000-\u9fff\uac00-\ud7af])/u)
    .filter(Boolean).map(token => ({width:measure(token), space:!token.trim()})));
  function wrapped(available) {
    let lines = paragraphs.length;
    for (const paragraph of paragraphs) {
      let used = 0;
      for (const {width,space} of paragraph) {
        if (space) { used += width; continue; }
        if (used && used + width > available) { lines++; used = 0; }
        used += width;
        while (used > available) { lines++; used -= available; }
      }
    }
    return lines;
  }
  const shortCaption = caption && paragraphs.length === 1 && value.length <= 160;
  const longest = balance || wordFloor || shortCaption ? Math.max(...paragraphs.flat().map(part=>part.width)) : 0;
  let fallback;
  for (let size = maximum; size >= 10; size--) {
    const capacity = w*.925/size;
    const lines = wrapped(capacity);
    const height = Math.ceil(size*(lines*leading+.15));
    if (lines > limit || height > h) continue;
    // Prefer intact words. A very long compound can still break across lines
    // if keeping it intact would cost too much of the display size.
    if (balance || wordFloor) {
      fallback ??= {size,height};
      if (size < (wordFloor ?? fallback.size*.77)) return fallback;
      if (longest > capacity) continue;
    }
    // Keep the original line count even if the safety margin alone would
    // have pushed the last word onto another line.
    const narrow = shortCaption && lines >= 2 && lines <= 3 && wrapped(w/size) === lines;
    if (!balance && !narrow) return {size,height};
    // Prefer a sentence boundary when both lines are roughly equal and the
    // next word still starts on line two. No breaks enter the editable text.
    const sentence = narrow && lines === 2 && value.match(/^(.+?[.!?])( +)(\S+)(.*)$/u);
    if (sentence) {
      const [,first,space,word,rest] = sentence;
      const a = measure(first), b = measure(word+rest);
      const width = Math.ceil(Math.max(a,b)*size/.925);
      if (Math.min(a,b) >= .7*Math.max(a,b) && width < w && width < measure(first+space+word)*size)
        return {size,height,width};
    }
    let width = w;
    // Narrow the native text column to avoid a lone word on the last line.
    // Use whole percentages of the 1200px canvas without changing the title.
    while (lines > 1 && width > 36 && longest <= (width-12)*.925/size &&
      wrapped((width-12)*.925/size) === lines) width -= 12;
    return {size,height,width};
  }
  if (fallback) return fallback;
  throw Error('This slide has too much text to fit. Shorten it or split it into two slides.');
}

// Chapter cards have fixed columns. Keep words together down to 16px, then
// allow wrapping so a single compound cannot force tiny type.
export function chapterTitleStyle(title,w,h) {
  const weight = 750, lineHeight = 1.14;
  const {size} = fit(title,w,h,34,{weight,leading:lineHeight,wordFloor:16});
  return {fontFamily:'system-ui',weight,lineHeight,fontSize:size};
}

function prepare(slide, i, count) {
  const title = single(slide?.title);
  const detail = typeof slide?.detail === 'string' ? slide.detail.trim() : '';
  if (!title || title.length > 120) throw Error('Give slide ' + (i+1) + ' a title up to 120 characters.');
  const points = Array.isArray(slide.points) ? slide.points.map(single).filter(Boolean) : [];
  if (detail.length > 600 || points.length > 6 || points.some(point => point.length > 200))
    throw Error('Shorten the detail or points on slide ' + (i+1) + '.');
  const data = Array.isArray(slide.data) ? slide.data : [];
  let layout = single(slide.layout).toLowerCase();
  if (!layouts.includes(layout)) layout = data.length ? 'bar' : !i ? 'hero' : i === count-1 ? 'closing' :
    points.length === 2 ? 'comparison' : points.length > 2 ? 'process' : 'editorial';
  if (charts.includes(layout) && data.length < 2) layout = data.length ? 'metric' : 'editorial';
  if (layout === 'metric' && data.length > 1) layout = 'bar';
  if (layout === 'metric' && !data.length) layout = 'editorial';
  if (stages.includes(layout) && (points.length < 2 || points.length > 4)) layout = 'editorial';
  if (layout === 'comparison' && points.length !== 2) layout = 'editorial';
  if (layout === 'quote' && !detail) layout = 'editorial';
  if ((charts.includes(layout) || layout === 'metric') &&
      data.some(row => !single(row?.label) || !Number.isFinite(row.value)))
    throw Error('Use a name and a numeric value for each row on slide ' + (i+1) + '.');
  return {...slide, title, detail, points, data, layout};
}

function chart(slide, palette, {x,y,width}) {
  let type = slide.layout;
  const rows = slide.data.map(row => ({label:single(row?.label), value:row?.value}));
  if (type === 'donut' && (rows.some(row => row.value < 0) || !rows.some(row => row.value > 0))) type = 'bar';
  const labels = rows.map(row => row.label);
  const heading = single(slide.valueHeader);
  const caption = single(slide.chartTitle) || (heading !== 'Value' && heading) || (labels.length <= 3 ? labels.join('   /   ') :
    labels[0] + '  …  ' + labels.at(-1));
  const title = caption.length <= 48 ? caption : labels[0] + '  …';
  const items = chartItems({type, title, color:palette.accent, rows,
    labelHeader:single(slide.labelHeader) || 'Label', valueHeader:single(slide.valueHeader) || 'Value'});
  const scale = width/800;
  for (const item of items) {
    item.x = x + scale*item.x;
    item.y = y + scale*item.y;
    item.w *= scale;
    item.h *= scale;
    if (item.fontSize) item.fontSize = Math.max(6,item.fontSize*scale);
    if (item.strokeWidth) item.strokeWidth *= scale;
  }
  return items;
}

// A supplied picture fits inside its slot unless the author explicitly
// chose a crop. Preserve native image data so the crop stays editable.
function picture({image,title},x,y,width,height) {
  if (typeof image?.src !== 'string' || !/^data:image\/(?:png|jpeg|webp);base64,/i.test(image.src) ||
      ![image.w,image.h].every(n => Number.isSafeInteger(n) && n > 0)) return;
  const scale = Math.min(width/image.w,height/image.h);
  const fill = ['fill','circle','arch'].includes(image.framing);
  const circle = image.framing === 'circle';
  const w = circle ? Math.min(width,height) : fill ? width : image.w*scale;
  const h = circle ? w : fill ? height : image.h*scale;
  const photo = newItem('image', {x:x+(width-w)/2,y:y+(height-h)/2,w,h,src:image.src,
    ...(fill && {zoom:100}),mask:circle ? 'oval' : image.framing === 'arch' ? 'arch' : undefined,
    text:single(image.text) || title});
  if (photo.src) return photo;
}

function compose(slide, index, count, theme, chapter) {
  const {title, detail, layout, points, data} = slide;
  const palette = designPalette(theme);
  const feature = ['hero','section','closing','quote'].includes(layout);
  const night = feature || theme === 'Midnight';
  const ink = feature ? '#ffffff' : palette.ink;
  const muted = feature ? '#f0f3ff' : palette.muted;
  const accent = night ? palette.light : palette.accent;
  const pop = night ? palette.pop : palette.accent;
  const backdrop = feature ? {kind:'gradient', color:palette.dark, color2:palette.deep, angle:124}
    : {kind:'solid', color:palette.paper};
  const frame = newFrame({w:1200, h:675, x:index*1330, title, backdrop, eyebrow:chapter});
  const reveal = [], builds = [];
  function add(type,x,y,w,h,color,props) {
    const item = newItem(type, {x,y,w,h,color,...props});
    frame.items.push(item);
    return item;
  }
  function text(value,x,y,w,h,max,color=ink,weight=500,align='left',font='system-ui') {
    const caption = layout === 'closing' && align === 'center';
    const {size,width=w} = fit(value,w,h,max,{font,weight,caption});
    return add('text',x+(w-width)/2,y,width,h,color,{text:value,fontSize:size,fontFamily:font,lineHeight:1.24,weight,align});
  }
  function body(...args) { reveal.push(text(...args)); }
  function titleSize(width, height, maximum, font=palette.font) {
    const weight = font === 'Georgia' ? 400 : 750;
    return {font, ...fit(title,width*12,height,maximum,{weight,font,limit:3,leading:1.15})};
  }
  function heading(x,y,width,{size,font}, align='left') {
    frame.headings = { title:{x,y:Math.round(y/6.75),width,size,fontFamily:font,
      align,color:ink,bold:font !== 'Georgia'} };
  }
  const combined = [detail,...points].filter(Boolean).join('\n');
  const visual = chooseVisual(slide,index,theme,layout);
  const art = {...palette, ink, light:night ? palette.light : palette.tint};
  function artwork(x,y,size) {
    const photo = picture(slide,x,y,size,size);
    if (photo) {
      frame.items.push(photo);
      builds.push([photo],...reveal.map(item=>[item]));
      return;
    }
    frame.items.push(...illustration(visual,x,y,size,art));
  }
  if (charts.includes(layout)) {
    const belowTitle = title.length > 35 || combined.length > 150;
    if (belowTitle) {
      heading(6,99,88,titleSize(88,113,52));
      if (combined) body(combined,72,249,380,328,28,muted);
    } else {
      const style = titleSize(23,180,52);
      heading(6,151,23,style);
      if (combined) body(combined,72,185+style.height,270,391-style.height,25,muted);
    }
    frame.items.push(...chart(slide,palette,belowTitle ? {x:488,y:228,width:640} : {x:376,y:147,width:752}));
  } else if (layout === 'metric') {
    const {value,label} = data[0];
    const style = titleSize(88,135,62);
    heading(6,116,88,style);
    const number = String(value);
    if (combined) body(combined,646,298,472,245,32,muted);
    const amount = text(number,72,255,515,204,154,accent,780);
    const unit = text(single(label),76,473,508,94,34,ink,620);
    builds.push([amount,unit],...reveal.map(item=>[item]));
    add('line',601,290,2,248,accent,{opacity:50});
  } else if (stages.includes(layout)) {
    const style = titleSize(88,118,60);
    heading(6,103,88,style);
    if (detail) text(detail,73,125+style.height,1045,167-style.height,29,muted);
    const n = points.length, step = 1056/n;
    if (layout === 'comparison') {
      comparisonPair({frame,points,builds,reveal,fit},{y:308,ink,accent});
    } else {
      const process = layout === 'process';
      const center = i => 72+step*(i+.5);
      const top = process ? 341 : 371;
      if (!process) {
        add('line',center(0),338,step*(n-1),3,accent);
        add('line',599,314,3,26,accent);
        add('drawing',584,303,32,32,pop,{variant:'diamond'});
      }
      points.forEach((point,i) => {
        const cx = center(i);
        const start = frame.items.length;
        if (!process) add('line',cx-1,338,3,37,accent);
        else if (i) add('arrow',cx-step+60,top+24,step-120,24,accent);
        add('circle',cx-36,top,72,72,palette.accent);
        if (process) text(numbers(i+1),cx-36,top+15,72,43,29,'#ffffff',720,'center');
        else add('drawing',cx-18,top+18,36,36,'#ffffff',{variant:['spark','hexagon','plus','ring'][i]});
        body(point,cx-step/2+9,top+94,step-18,491-top,30,ink,610,'center');
        builds.push(frame.items.slice(start));
      });
    }
  } else if (layout === 'quote') {
    const style = titleSize(88,100,42);
    heading(6,113,88,style);
    const top = 172+style.height;
    body(combined,205,top,885,395-style.height,62,ink,400,'left','Georgia');
    const mark = text('“',62,top-32,135,222,162,pop,400,'left','Georgia');
    builds.push([mark,...reveal]);
  } else if (layout === 'closing' && combined.length <= 175 && title.length <= 75) {
    const style = titleSize(84,150,76);
    heading(8,301,84,style,'center');
    if (combined) body(combined,114,329+style.height,972,265-style.height,32,muted,500,'center');
    artwork(502,87,196);
  } else {
    const section = layout === 'section';
    const wide = !slide.image && (combined.length > 350 || title.length > 80);
    const width = wide ? 88 : 51;
    const x = section && !wide ? 43 : 6;
    const style = titleSize(width,combined ? 240 : 329,section ? 89 : feature ? 82 : 69);
    const size = fit(combined, width*12, 439-style.height, feature ? 32 : 34);
    const top = 342 - (style.height + (combined ? size.height+34 : 0))/2;
    heading(x,top,width,style);
    if (combined) body(combined,x*12,top+style.height+34,width*12,size.height+6,size.size,muted);
    if (!wide) artwork(section ? 72 : 717,130,411);
  }

  // Consistent folio and progress line, sized independently of the content.
  const content = frame.items.slice();
  if (chapter) {
    const kicker = fit(chapter.toUpperCase(),855,43,18,{weight:750,limit:2,leading:1.15});
    frame.headings.eyebrow = {x:10,y:8,width:72,size:kicker.size,bold:true,fontFamily:'system-ui',color:accent};
  }
  add('drawing',72,50,27,27,pop,{variant:'spark'});
  text(numbers(index+1) + ' / ' + numbers(count),1000,51,128,28,18,muted,610,'right');
  add('line',72,616,1056,3,accent,{opacity:20});
  add('line',72,616,1056*(index+1)/count,3,pop);
  return {frame,reveal,builds,content};
}

function layoutFamily(layout) {
  // Adjacent covers, dividers and editorial pages share the same spreads.
  return imageLayouts.includes(layout) ? 'art' : layout;
}

function composePage(slide,index,count,chapter,repeat,{theme='Studio',direction,variation}) {
  const directed = direction !== 'auto' && directions.includes(direction);
  const seed = validVariation(slide.variation) ? slide.variation : validVariation(variation) ? variation : 0;
  if (!directed && slide.layout !== 'statement') return compose(slide,index,count,theme,chapter);
  const palette = designPalette(theme);
  return composeDirected({
    slide, index, chapter, count, theme, direction, variant:slide.fixedSpread ? seed : seed + repeat, palette,
    visual:chooseVisual(slide,index,theme,slide.layout,direction,seed),
    fit, photo:(...box) => picture(slide,...box), chart:box => chart(slide,palette,box)
  });
}

// Render just the requested miniature. Preserve chapter labels, page numbers
// and layout rotation without allocating the rest of the deck or its timing.
export function previewFrame(slides,index,options) {
  const slide = prepare(slides[index],index,slides.length);
  const family = layoutFamily(slide.layout);
  let chapter = '', repeat = 0;
  for (let i=0; i<index; i++) {
    const earlier = prepare(slides[i],i,slides.length);
    chapter = single(earlier.chapter) || chapter;
    if (layoutFamily(earlier.layout) === family) repeat++;
  }
  return composePage(slide,index,slides.length,single(slide.chapter) || chapter,repeat,options).frame;
}

export function designSlides(slides, preferences = {}) {
  const {motion,reducedMotion,presentationStyle,direction,variation,pace} = preferences;
  if (!Array.isArray(slides) || !slides.length || slides.length > 100)
    throw Error('Use 1 to 100 slides for a presentation.');
  const directed = direction !== 'auto' && directions.includes(direction);
  const occurrences = new Map();
  let chapter = '';
  return slides.map((source,index) => {
    const slide = prepare(source,index,slides.length);
    const label = single(slide.chapter);
    if (label) chapter = label;
    const family = layoutFamily(slide.layout);
    const repeat = occurrences.get(family) || 0;
    occurrences.set(family, repeat + 1);
    const composition = composePage(slide,index,slides.length,chapter,repeat,preferences);
    const {frame} = composition;
    const notes = typeof slide.notes === 'string' ? slide.notes : [slide.detail,...slide.points].filter(Boolean).join('\n');
    const visit = newStop({type:'frame',frameId:frame.id},{automatic:true,notes});
    if (presentationStyle || slide.motionPlan || slide.timingOverrides || slide.cameraOverride ||
        directed || pace || validVariation(variation) || validVariation(slide.variation)) {
      const options = {index,motion,presentationStyle,reducedMotion,direction,variation,pace};
      return {frame,chapter:label || undefined,...animateDraft(visit,slide,composition,options)};
    }
    const transition = slide.transition || (motion === 'Cinematic' && ['section','closing'].includes(slide.layout) ? 'wide' : 'smooth');
    const stop = animateStop(frame,visit,slide.animation,{motion,reducedMotion,transition,index},composition);
    return {frame,stop,chapter:label || undefined};
  });
}
