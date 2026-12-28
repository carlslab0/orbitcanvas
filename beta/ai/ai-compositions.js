import { newFrame, newItem } from '../core/model.js';
import { illustration } from './ai-design-art.js';

// Order each sequence for the direction's opening spread. Advance across
// illustrated pages, so consecutive paragraphs from a plain outline also get a rhythm.
const spreads = {
  editorial:['masthead','recto','index','verso','invitation'],
  gallery:['verso','invitation','recto','masthead','index'],
  blueprint:['index','recto','verso','invitation','masthead'],
  kinetic:['recto','masthead','invitation','index','verso']
};
const number = n => String(n).padStart(2,'0');
const white = '#ffffff';

// Size the two alternatives as a pair. The longer argument sets the size
// for both, and each letter travels with its own editable text on reveal.
export function comparisonPair({frame,points,builds,reveal,fit}, {x=72,y,vertical=false,fill,ink,accent}) {
  const width = vertical ? 540 : 516, height = vertical ? 243 : 600-y;
  const inset = fill ? 26 : 0;
  const w = vertical ? width-84 : width-2*inset;
  const h = vertical ? height-30 : height-84-inset;
  const weight = 620, lineHeight = 1.2;
  const size = Math.min(...points.map(point=>fit(point,w,h,vertical ? 38 : 44,
    {weight,leading:lineHeight,wordFloor:22}).size));
  points.forEach((point,i)=>{
    const left = x + (vertical ? 0 : i*540), top = y + (vertical ? i*height : 0);
    const field = fill ? newItem('shape',{x:left,y:top,w:width,h:height,color:fill}) :
      newItem('line',{x:vertical ? left : left+68,y:vertical ? top : top+37,
        w:vertical ? width : width-68,h:3,color:accent});
    const key = newItem('text',{text:i ? 'B' : 'A',x:left+inset,y:top+(vertical ? (height-76)/2 : fill ? 8 : 0),
      w:58,h:76,fontSize:54,fontFamily:'system-ui',weight:750,color:accent,valign:'middle'});
    const copy = newItem('text',{text:point,x:left+(vertical ? 84 : inset),y:top+(vertical ? 15 : 84),
      w,h,fontSize:size,fontFamily:'system-ui',weight,lineHeight,color:ink,valign:vertical ? 'middle' : 'top'});
    frame.items.push(field,key,copy);
    reveal.push(copy);
    builds.push(fill ? [field,key,copy] : [key,copy]);
  });
}

export function composeDirected({slide,index,count,chapter,theme,direction,variant,palette,visual,fit,photo,chart}) {
  const {title,layout,points,detail} = slide;
  const combined = [detail,...points].filter(Boolean).join('\n');
  const press = direction === 'editorial', gallery = direction === 'gallery';
  const technical = direction === 'blueprint', loud = direction === 'kinetic';
  const feature = ['hero','section','closing'].includes(layout);
  const phase = variant + (gallery ? 1 : technical ? 2 : loud ? 3 : 0);
  // A single statement is an accent page. For an entire text-only deck,
  // alternate light and dark spreads in the same palette.
  const typePage = layout === 'statement' && slide.textOnly ? phase%4 : -1;
  const night = typePage === 1 || layout === 'hero' || layout === 'quote' && !press ||
    layout === 'closing' && !loud || gallery && layout === 'section';
  const flash = layout === 'statement' && typePage <= 0 ||
    loud && !night && (feature || layout === 'metric' || layout === 'comparison' && phase%2);
  const pale = !flash && !night && theme !== 'Midnight' && (typePage === 3 || layout === 'section' || layout === 'editorial' && phase%3===2);
  const reverse = !flash && (night || theme === 'Midnight');
  const paper = flash ? palette.pop : night ? palette.dark : pale ? palette.tint : palette.paper;
  const ink = flash ? palette.dark : night ? white : palette.ink;
  const muted = flash || pale ? ink : night ? '#eef2ff' : palette.muted;
  const accent = flash ? palette.dark : reverse ? palette.light : pale ? ink : palette.accent;
  const spot = reverse ? palette.pop : accent;
  const backdrop = night && gallery
    ? {kind:'gradient',color:paper,color2:palette.deep,angle:phase%2 ? 136 : 38}
    : {kind:'solid',color:paper};
  const frame = newFrame({w:1200,h:675,x:index*1330,title,eyebrow:chapter,backdrop});
  const builds = [], reveal = [];
  const face = press ? 'Georgia' : loud ? 'Arial' : technical ? 'system-ui' : palette.font;
  const display = loud ? 115 : press ? 100 : gallery ? 86 : 76;
  const book = face === 'Georgia';
  const labelFace = technical ? 'Courier New' : 'system-ui';
  function add(type,x,y,w,h,color,props) {
    const item = newItem(type,{x,y,w,h,color,...props});
    frame.items.push(item);
    return item;
  }
  function line(x,y,w,h=2,color=accent,opacity=100) {
    return add('line',x,y,w,h,color,{opacity});
  }
  function text(value,x,y,w,h,max,color=ink,weight=480,align='left',font='system-ui',valign='top') {
    const caption = align === 'center' && (feature || layout === 'editorial');
    const {size,width=w} = fit(value,w,h,max,{font,weight,caption});
    return add('text',x+(w-width)/2,y,width,h,color,{text:value,fontSize:size,fontFamily:font,lineHeight:1.24,weight,align,valign});
  }
  function body(...args) {
    const item = text(...args);
    reveal.push(item);
    return item;
  }
  // Heading coordinates are whole percentages in Orbit. Keep them native for
  // the agenda, inline editing, accessibility and full-text search.
  function measure(width,height,max) {
    return fit(title,width*12,height,max,{font:face,weight:book ? 400 : 750,leading:1.15,limit:3,
      balance:true,wordFloor:layout === 'comparison' ? 24 : undefined});
  }
  function heading(x,y,width,style,align='left') {
    if (style.width) {
      const narrow = style.width/12;
      if (align === 'center') x += Math.round((width-narrow)/2);
      width = narrow;
    }
    frame.headings = { title:{x,y:Math.round(y/6.75),width,size:style.size,fontFamily:face,
      align,color:loud && reverse ? spot : ink,bold:!book} };
  }
  function stack(x,y,width,h,value,max,bodyMax=32,align='left') {
    const style = measure(width,value ? Math.round(h*.58) : h,max);
    const gap = value ? 25 : 0;
    const copy = value && fit(value,width*12,h-style.height-gap,bodyMax,{weight:480});
    const top = y + (h-style.height-gap-(copy?.height || 0))/2;
    heading(x,top,width,style,align);
    if (value) body(value,x*12,top+style.height+gap,width*12,copy.height,copy.size,muted,480,align);
  }
  function art(x,y,w,h) {
    const picture = photo(x,y,w,h);
    const size = Math.min(w,h);
    const colors = {...palette,ink,light:reverse || pale ? palette.light : palette.tint,
      pop:flash ? palette.light : palette.pop};
    const capped = visual === 'fox' && /\b(?:cap|mütze|uniform)\b/iu.test(title + ' ' + combined);
    const parts = picture ? [picture] :
      illustration(visual,x+(w-size)/2,y+(h-size)/2,size,colors,capped ? 1 : 1+phase);
    frame.items.push(...parts);
    builds.push(parts);
  }

  function statement() {
    const columns = typePage === 2 && combined && title.length <= 78 && combined.length <= 420;
    const raised = typePage === 3 || typePage === 2 && !columns;
    const centered = typePage < 0 ? phase%2 === 0 : typePage === 0;
    const align = centered ? 'center' : typePage === 2 && !columns ? 'right' : 'left';
    const margin = centered || columns ? 6 : 8, width = 100-2*margin;
    const w = columns ? 472 : combined.length > 200 ? width*12 : centered ? 816 : 744;
    const x = centered ? (1200-w)/2 : columns || raised ? (100-margin)*12-w : margin*12;
    // Size all supporting lines together, then give each its own editable
    // box and cue. Reserve the actual wrapped height before sizing the title.
    const values = [detail,...points].filter(Boolean);
    const copy = combined && fit(combined,w,320,34,{weight:480,limit:26});
    const lines = values.map(value=>fit(value,w,copy.height,copy.size,{weight:480}));
    const tail = lines.reduce((h,line,i)=>h+line.height+(i ? 8 : 28),0);
    const style = columns ? measure(42,448,116) : measure(width,480-tail,132);
    const height = style.height + tail;
    const top = columns ? 352-style.height/2 : raised ? 114 :
      centered ? (chapter ? 360 : 337.5)-height/2 : 590-height;
    const offset = align === 'right' && style.width ? width-style.width/12 : 0;
    heading(margin+offset,top,columns ? 42 : width,style,align);
    if (chapter) {
      const kicker = fit(chapter.toUpperCase(),width*12,40,18,{font:labelFace,weight:750,limit:2,leading:1.15});
      frame.headings.eyebrow = {x:margin,y:8,width,size:kicker.size,bold:true,fontFamily:labelFace,color:ink,align};
    }
    let y = columns ? 352-(tail-28)/2 : raised ? 622-tail : top + style.height + 28;
    lines.forEach(({height,size},i)=>{
      builds.push([body(values[i],x,y,w,height,size,ink,480,align)]);
      y += height + 8;
    });
    return {frame,content:frame.items,builds,reveal};
  }

  function spread() {
    const order = spreads[direction];
    let choice = order[variant%order.length];
    if (combined.length > 360 || title.length > 80) choice = phase%2 ? 'masthead' : 'index';
    if (!combined) choice = ['masthead','verso','invitation','recto'][phase%4];
    if (slide.image && slide.image.h > slide.image.w && combined.length <= 360 && title.length <= 80)
      choice = phase%2 ? 'verso' : 'recto';
    if (choice === 'invitation') {
      // Small frontispiece above a centered invitation or chapter break.
      art(259,89,682,182);
      stack(8,284,84,310,combined,feature ? display : 70,32,'center');
    } else if (choice === 'masthead') {
      const style = measure(88,239,feature ? display+7 : 84);
      heading(6,103,88,style);
      const y = 134 + style.height;
      line(72,y,1056,loud ? 8 : 2);
      if (!combined) {
        art(72,y+20,1056,580-y);
        return;
      }
      const left = phase%2 === 1;
      art(left ? 72 : 704,y+20,424,580-y);
      body(combined,left ? 550 : 72,y+24,578,576-y,press ? 39 : 36,muted,480,'left',
        press ? 'Georgia' : 'system-ui','middle');
    } else if (choice === 'index') {
      // Tall outer title column, with the caption and illustration stacked
      // in the opposite column. The gutter remains clear for long compounds.
      const left = phase%2 === 0;
      const col = left ? 648 : 72;
      stack(left ? 6 : 54,104,40,488,'',feature ? display : 74);
      line(599,108,2,476,accent,50);
      const dense = combined.length > 300;
      art(col,102,480,dense ? 155 : 260);
      const top = dense ? 282 : 389;
      body(combined,col,top,480,594-top,32,muted,480,'center');
    } else {
      const left = choice === 'verso';
      const width = gallery ? 40 : technical ? 46 : 47;
      const w = 1056 - width*12 - 44;
      const x = left ? 72 : 1128-w;
      if (technical) {
        for (const dx of [x,x+w]) for (const dy of [106,582])
          add('drawing',dx-8,dy-8,16,16,accent,{variant:'plus',opacity:65});
      }
      stack(left ? 94-width : 6,99,width,494,combined,feature ? display : 70);
      art(x,94,w,504);
    }
    builds.push(...reveal.map(item=>[item]));
  }

  function quote() {
    const mode = phase%4;
    if (mode === 1 || mode === 2) {
      // The title and quotation occupy opposite columns. Keep the mark
      // with the quotation so both appear on the same cue.
      const left = mode === 1;
      const width = title.length > 78 ? 40 : 30;
      const x = left ? 72 : 72+width*12+80;
      const w = 1056-width*12-80;
      stack(left ? 94-width : 6,104,width,488,'',56);
      line(left ? x+w+40 : x-40,126,2,438,accent,48);
      const copy = fit(combined,w,394,60,{font:'Georgia',weight:400});
      const top = 391-copy.height/2;
      const mark = text('“',x,top-97,105,97,88,spot,400,'left','Georgia');
      const words = body(combined,x,top,w,copy.height,copy.size,ink,400,'left','Georgia');
      builds.push([mark,words]);
      return;
    }
    const centered = mode === 0;
    const style = measure(88,103,40);
    const y = 156+style.height;
    const width = centered ? 998 : 860;
    const copy = fit(combined,width,centered ? 512-y : 595-y,64,{font:'Georgia',weight:400});
    const top = y+((centered ? 692 : 595)-y-copy.height)/2;
    const mark = text('“',centered ? 521 : 61,centered ? top-112 : top-25,158,centered ? 111 : 201,
      centered ? 82 : 140,spot,400,'center','Georgia');
    const words = body(combined,centered ? 101 : 232,top,width,copy.height,copy.size,ink,400,
      centered ? 'center' : 'left','Georgia');
    heading(6,102,88,style,centered ? 'center' : 'left');
    builds.push([mark,words]);
  }

  function metric() {
    const {value,label} = slide.data[0];
    const horizontal = phase%3 === 0 || title.length > 67 || combined.length > 260;
    const left = horizontal ? phase%2 === 0 : phase%3 === 1;
    const x = left ? 72 : 608;
    const top = horizontal ? 255 : 152;
    if (horizontal) {
      heading(6,110,88,measure(88,124,64));
      if (combined) body(combined,left ? 663 : 72,268,465,284,34,muted,480,'left','system-ui','middle');
    } else {
      stack(left ? 55 : 6,102,39,480,combined,69);
    }
    line(left ? 613 : 571,top+22,2,522-top,accent,45);
    const amount = text(String(value),x,top,520,235,184,spot,book ? 400 : 800,'center',face,'middle');
    const unit = text(label.trim(),x,top+237,520,106,38,ink,580,'center');
    builds.push([amount,unit],...reveal.map(item=>[item]));
  }

  function plot() {
    // Scale and move the native chart as a single unit. A title alone
    // can sit below the plot, giving a captionless slide a fourth option.
    const mode = phase%4;
    const left = mode === 1 || mode === 3;
    let box;
    if (mode === 0 || mode === 3) {
      const style = measure(88,111,59);
      const below = !combined && left;
      heading(6,below ? 595-style.height : 98,88,style,combined ? 'left' : 'center');
      if (combined) body(combined,left ? 768 : 72,231,360,360,30,muted,480,'left','system-ui','middle');
      box = combined ? {x:left ? 72 : 488,y:231,width:640} :
        {x:264,y:below ? 94 : 219,width:672};
    } else {
      const width = title.length > 78 || combined.length > 300 ? 40 : title.length > 44 ? 34 : 27;
      const plotWidth = 1056-width*12-44;
      stack(left ? 94-width : 6,102,width,488,combined,59,28);
      box = {x:left ? 72 : 1128-plotWidth,y:346-plotWidth*9/32,width:plotWidth};
    }
    frame.items.push(...chart(box));
  }

  function stages() {
    const n = points.length, ordered = layout === 'process', map = layout === 'diagram';
    const dense = detail.length > 310 || points.some(point=>point.length > 78);
    const mode = phase%4;
    const vertical = dense || mode === 1 || mode === 2;
    const mirror = dense ? phase%2===1 : mode === 2;
    const paired = map && mode === 3 && !vertical;
    const step = vertical ? 486/n : 1056/n;
    const center = i => 72+step*(i+.5);
    let top = 108, pairHeight;
    if (vertical) {
      stack(mirror ? 60 : 6,105,34,487,detail,67,30);
      if (map) {
        line(mirror ? 651 : 507,347,42,2);
        line(mirror ? 650 : 548,top+step/2,2,486-step);
        add('drawing',mirror ? 676 : 490,331,34,34,spot,{variant:'diamond'});
      }
    } else {
      const style = measure(88,119,67);
      heading(6,98,88,style);
      const y = 116+style.height;
      const intro = detail && fit(detail,1056,Math.max(92,330-y),29,{weight:480});
      if (detail) text(detail,72,y,1056,intro.height,intro.size,muted);
      top = Math.max(292,y+(intro?.height || 0)+32);
      if (paired) {
        pairHeight = (596-top)/Math.ceil(n/2);
        line(599,top,2,596-top-pairHeight/2);
        add('drawing',582,top-18,36,36,spot,{variant:'diamond'});
      } else if (map) {
        line(center(0),top,step*(n-1),2);
        add('drawing',582,top-18,36,36,spot,{variant:'diamond'});
        top += 32;
      }
    }
    if (layout === 'comparison') {
      const panels = !vertical && mode === 3;
      comparisonPair({frame,points,builds,reveal,fit},{
        x:vertical && !mirror ? 588 : 72,y:top,vertical,
        fill:panels && (flash ? palette.dark : palette.tint),
        ink:panels ? (flash ? white : palette.dark) : ink,
        accent:panels ? (flash ? palette.pop : palette.accent) : accent
      });
      return;
    }
    // Keep room for the last label even with a long introduction.
    const rise = ordered && !vertical && mode === 3 ? Math.min(84,410-top)/(n-1) : 0;
    const signs = ['ring','hexagon','plus','triangle'];
    points.forEach((point,i) => {
      const start = frame.items.length;
      const x = vertical ? (mirror ? 72 : 588) : 72+step*i;
      const y = vertical ? top+step*i : top+rise*i;
      if (paired) {
        const right = i%2 === 1;
        const h = pairHeight;
        const cy = top+h*(Math.floor(i/2)+.5);
        line(right ? 600 : 538,cy,62);
        add('drawing',right ? 662 : 484,cy-27,54,54,accent,{variant:signs[i]});
        body(point,right ? 740 : 72,cy-h/2+10,388,h-20,34,ink,610,
          right ? 'left' : 'right','system-ui','middle');
      } else if (vertical) {
        const cy = y+step/2;
        if (ordered && i) add('arrow',x+26,y-15,21,30,accent,{direction:'down'});
        if (map) line(mirror ? 595 : 548,cy,57,2);
        if (ordered) text(number(i+1),x,cy-41,74,82,57,spot,book ? 400 : 750,'center',face,'middle');
        else add('drawing',map && mirror ? 551 : x+13,cy-24,48,48,accent,{variant:signs[i]});
        body(point,map && mirror ? x : x+100,y+12,440,step-24,n===2 ? 41 : 31,ink,610,
          map && mirror ? 'right' : 'left','system-ui','middle');
      } else {
        const cx = center(i);
        if (map) line(cx-1,top-32,2,48);
        if (ordered && i) {
          const rotation = Math.atan2(rise,step)*180/Math.PI;
          add('arrow',cx-step+63,y+32-rise/2,step-126,22,accent,{rotation});
        }
        if (ordered) text(number(i+1),cx-61,y,122,87,64,spot,book ? 400 : 760,'center',face,'middle');
        else add('drawing',cx-31,y+16,62,62,accent,{variant:signs[i]});
        body(point,x+9,y+100,step-18,501-y,n===2 ? 45 : 32,ink,610,'center');
      }
      builds.push(frame.items.slice(start));
    });
  }

  if (layout === 'statement') return statement();
  if (layout === 'quote') quote();
  else if (layout === 'metric') metric();
  else if (['bar','line','donut','table'].includes(layout)) plot();
  else if (['comparison','process','diagram'].includes(layout)) stages();
  else spread();

  // Keep the main copy first in the layer list for text editing and reading
  // order. The animation uses its own explicit groups (e.g. photo first).
  if (combined) {
    const lead = frame.items.findIndex(item => item.type === 'text' && (item.text === combined || item.text === detail));
    if (lead > 0) frame.items.unshift(...frame.items.splice(lead,1));
  }

  // The colophon and chapter remain visible throughout a reveal.
  const content = frame.items.slice();
  const page = number(index+1) + ' / ' + number(count);
  if (chapter) {
    const kicker = fit(chapter.toUpperCase(),840,37,17,{font:labelFace,weight:750,limit:2,leading:1.15});
    frame.headings.eyebrow = {x:press ? 6 : 10,y:6,width:71,size:kicker.size,bold:true,fontFamily:labelFace,color:accent};
  }
  if (press) {
    line(72,78,1056,2,ink);
    line(72,617,1056,1,ink,60);
    add('drawing',591,609,18,18,spot,{variant:'diamond'});
  } else if (technical) {
    add('drawing',72,39,23,23,spot,{variant:'plus'});
    line(72,616,1056,2,accent,38);
    line(72,615,1056*(index+1)/count,4,spot);
  } else if (gallery) {
    add('circle',72,39,21,21,spot);
    line(72,626,84,2,spot);
    line(161,626,26,2,spot,48);
  } else {
    for (let i=0; i<3; i++)
      add('drawing',68+12*i,39,16,24,spot,{variant:'parallelogram'});
  }
  text(page,966,37,162,28,18,muted,620,'right',labelFace);
  return {frame,content,builds,reveal};
}
