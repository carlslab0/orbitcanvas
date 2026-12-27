import { cityArt } from './ai-city-art.js';
import { makeId, newItem } from '../core/model.js';

// A 400-unit drawing surface. Every stroke, disk and symbol remains a native
// Orbit object. One group makes the entire illustration easy to move or resize.
export function illustration(visual, x, y, size, colors, variation = 0) {
  const { accent, pop, light, ink, dark } = colors;
  const items = [], groupId = makeId('art'), k = size / 400;
  function add(type, left, top, w, h, color, options = {}) {
    items.push(newItem(type, { x:x + k*left, y:y + k*top, w:k*w, h:k*h, color, groupId, ...options }));
  }
  function disk(cx, cy, r, color, opacity = 100) {
    add('circle', cx-r, cy-r, 2*r, 2*r, color, {opacity});
  }
  function symbol(variant, cx, cy, w, h, color, rotation = 0) {
    add('drawing', cx-w/2, cy-h/2, w, h, color, {variant, rotation});
  }
  function stroke(points, color, width = 2, opacity = 100) {
    const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
    const l = Math.min(...xs), t = Math.min(...ys);
    const w = Math.max(...xs) - l, h = Math.max(...ys) - t;
    const percent = (delta, range) => range ? +(100*delta/range).toFixed(2) : 50;
    const ink = points.map(([u, v]) => percent(u-l, w) + ',' + percent(v-t, h)).join(' ');
    add('drawing', l-width/2, t-width/2, w+width, h+width, color,
      {variant:'pen', strokeWidth:k*width, ink, opacity});
  }
  function ellipse(rx, ry, angle, color, width, opacity, half = false) {
    const a = angle * Math.PI / 180;
    const points = Array.from({length:half ? 33 : 65}, (_, i) => {
      const u = rx * Math.cos(i*Math.PI/32), v = ry * Math.sin(i*Math.PI/32);
      return [200 + u*Math.cos(a) - v*Math.sin(a), 200 + v*Math.cos(a) + u*Math.sin(a)];
    });
    stroke(points, color, width, opacity);
  }
  function spark(cx, cy, w, color) { symbol('spark', cx, cy, w, w, color); }

  // A second edition changes the actual drawing even when the subject is
  // fixed by the author. All coordinates stay inside the same artboard.
  const second = variation % 2;
  switch (visual) {
    case 'tram':
    case 'skyline':
    case 'fox':
      cityArt(visual,{add,disk,symbol,stroke,spark},colors,second);
      break;
    case 'evaporation': {
      // Arrows are a diagram of the invisible vapour rising from the water.
      const sun = second ? 111 : 289;
      disk(sun,105,82,pop);
      disk(sun,105,58,accent,16);
      for (let i=0; i<3; i++) {
        const x = 89+i*111;
        const y = i === 1 ? 64 : 116;
        const flow = Array.from({length:41},(_,j)=>[
          x+17*Math.sin(j*Math.PI/20)*(second ? -1 : 1),278-j*(278-y)/40]);
        const color = Math.abs(x-sun)<45 ? accent : ink;
        stroke(flow,color,7);
        stroke([[x-22,y+26],[x,y],[x+22,y+26]],color,7);
      }
      for (let i=0; i<4; i++) {
        stroke([[25+i*18,305+i*20],[375-i*18,305+i*20]],i%2 ? light : accent,10);
      }
      break;
    }
    case 'rain': {
      // The cloud, shower and ripples are individually editable.
      const sun = second ? 111 : 285;
      disk(sun,101,80,pop);
      for (const [cx,cy,r] of [[121,157,60],[200,123,88],[277,157,60]]) disk(cx,cy,r,accent);
      add('shape',121,156,156,61,accent);
      disk(128,158,36,light);
      disk(181,141,52,light);
      disk(235,163,30,light);
      add('shape',128,157,107,36,light);
      for (let i=0; i<6; i++) {
        const x = (second ? 126 : 99)+i*35, y = 237+(second ? i%3 : i%2)*12;
        stroke([[x,y],[x+(second ? 15 : -15),y+34]],i%2 ? accent : ink,7);
      }
      for (let j=0; j<3; j++) {
        const wave = Array.from({length:61},(_,i)=>[
          20+i*6,318+j*23+7*Math.sin(i*Math.PI/10+(second ? Math.PI : 0))]);
        stroke(wave,j === 1 ? light : accent,7);
      }
      break;
    }
    case 'landscape': {
      const sun = second ? 131 : 267;
      disk(sun,119,97,pop);
      for (let i=0; i<5; i++) {
        const half = Math.sqrt(97**2-(i*12)**2);
        stroke([[sun-half,119+i*12],[sun+half,119+i*12]],accent,2+i,65);
      }
      const peak = second ? 251 : 149;
      symbol('triangle',400-peak,215,262,151,light);
      symbol('triangle',peak,185,246,211,accent);
      stroke([[peak-27,128],[peak,81],[peak+25,124]],ink,5);
      stroke([[peak,81],[peak+64,291]],ink,3,68);
      symbol('triangle',224,244,227,94,dark);
      stroke([[15,292],[385,292]],ink,4);
      for (let i=0; i<6; i++) {
        const cx = sun + (i%2 ? -14 : 9), half = 89-i*12;
        stroke([[cx-half,307+i*12],[cx+half,307+i*12]],i%2 ? accent : light,6);
      }
      break;
    }
    case 'architecture': {
      const left = second ? 197 : 37;
      disk(400-left-80,97,72,pop);
      // A sequence of nested arches and a pair of receding doorways.
      for (const [i,r] of [144,108,72].entries()) {
        const cx = 200 + (second ? -1 : 1)*i*20;
        const arc = Array.from({length:49},(_,j) => {
          const a = j*Math.PI/48;
          return [cx-r*Math.cos(a),200-r*Math.sin(a)];
        });
        stroke([[cx-r,322],...arc,[cx+r,322]],[accent,light,ink][i],26);
      }
      for (let i=0; i<4; i++) {
        stroke([[30+i*19,342+i*11],[370-i*19,342+i*11]],i ? accent : ink,6);
      }
      break;
    }
    case 'signal':
      disk(200,200,162,accent,35);
      for (let j=0; j<14; j++) {
        const phase = j/13;
        const points = Array.from({length:85},(_,i) => {
          const t = i/84;
          const envelope = Math.sin(t*Math.PI);
          const wave = Math.sin(Math.PI*((second ? 5 : 3)*t - phase*1.25));
          return [14+372*t, 200+(phase-.5)*68 + wave*131*envelope];
        });
        stroke(points, j===6 ? pop : j<6 ? light : ink, j===6 ? 9 : 3.1,95);
      }
      disk(200,200,10,pop);
      break;
    case 'network': {
      const nodes = [[82,110],[223,46],[341,100],[369,250],[266,340],[125,354],[39,242]];
      const hub = second ? [250,209] : [159,202];
      for (const [i,node] of nodes.entries()) {
        stroke([node,nodes[(i+1)%nodes.length]],light,2,70);
        stroke([node,hub],i%3 ? ink : accent,4);
      }
      for (const [i,[x,y]] of nodes.entries()) {
        disk(x,y,i%3 ? 17 : 28,i%3 ? light : accent);
        if (!(i%3)) disk(x,y,11,pop);
      }
      disk(...hub,57,pop);
      disk(...hub,34,dark);
      spark(...hub,44,pop);
      break;
    }
    case 'bloom': {
      const count = second ? 9 : 14;
      for (let i=0; i<count; i++) {
        const a = 2*Math.PI*i/count;
        add('circle',200+88*Math.cos(a)-98,200+88*Math.sin(a)-33,196,66,
          i%2 ? light : accent,{rotation:360*i/count+(second ? 32 : 9),opacity:92});
      }
      disk(200,200,60,dark);
      disk(200,200,46,pop);
      symbol(second ? 'spark' : 'star',200,200,54,54,dark);
      break;
    }
    case 'globe':
      disk(200, 200, 151, accent);
      for (const radius of [48, 96, 132, 151]) ellipse(radius, 151, 19, light, 2.4, 85);
      for (const radius of [50, 105]) ellipse(151, radius, 19, light, 2.4, 85);
      ellipse(192, 52, -26, pop, 5, 100, true);
      disk(363, 115, 13, pop);
      spark(80, 68, 46, ink);
      break;
    case 'growth':
      if (variation) {
        disk(second ? 269 : 129,126,104,pop);
        // Keep factual plots distinct from an illustrative upward movement.
        for (let i=0; i<4; i++) {
          const x = 70+i*59, y = 316-i*58;
          symbol('chevron',x+33,y-30,111,125,[light,accent,ink,dark][i],-45);
        }
        stroke([[44,352],[353,352]],ink,5);
        break;
      }
      disk(249, 119, 89, pop);
      for (let i = 0; i < 5; i++) {
        const h = 61 + i*42, left = 44 + 61*i;
        add('shape', left, 350-h, 53, h, i === 4 ? accent : light);
        add('shape', left, 350-h, 53, h, accent, {opacity:i*16 + 12});
      }
      stroke([[29,219],[127,121],[132,117],[138,119],[182,148],[188,149],[194,146],[328,38]], ink, 8);
      stroke([[267,43],[328,38],[333,38],[332,43],[328,97]], ink, 8);
      break;
    case 'layers':
      for (const [cy, color] of [[288, accent], [229, light], [170, pop]]) {
        symbol('diamond', 200, cy, 356, 169, color);
        symbol('diamond', 200, cy+4, 200, 92, dark);
      }
      spark(200, 95, 137, ink);
      break;
    case 'target':
      [166, 132, 100, 66, 33].forEach((radius, i) =>
        disk(190, 213, radius, i === 4 ? pop : i % 2 ? light : accent));
      stroke([[190,213],[343,60]], dark, 9);
      symbol('parallelogram', 325, 78, 118, 49, pop, -45);
      spark(69, 75, 58, ink);
      break;
    case 'leaf':
      if (second) {
        disk(250,109,91,pop);
        stroke([[164,373],[173,292],[201,193],[237,86]],ink,7);
        for (let i=0; i<6; i++) {
          const right = i%2, x = 166+i*12, y = 330-i*44;
          const color = [accent,ink,light][i%3];
          if (i<2) symbol('drop',x+(right ? 57 : -45),y-44,90,142,color,right ? 54 : -51);
          else add('circle',x+(right ? 17 : -78),y-103,62,132,color,{rotation:right ? 54 : -51});
          stroke([[x,y],[x+(right ? 81 : -70),y-63]],dark,3,70);
        }
        break;
      }
      disk(285, 96, 72, pop);
      symbol('drop', 128, 170, 144, 257, accent, -39);
      symbol('drop', 275, 228, 129, 217, ink, 47);
      stroke([[211,367],[211,284],[186,229],[144,182],[93,123]], light, 6);
      stroke([[211,314],[226,282],[258,248],[312,201]], light, 6);
      stroke([[72,364],[334,364]], ink, 4);
      spark(278, 82, 61, dark);
      break;
    case 'spark':
      for (let i = 0; i < 16; i++) {
        const a = i*Math.PI/8, r = i%2 ? 150 : 185;
        stroke([85, r].map(d => [200+d*Math.cos(a),200+d*Math.sin(a)]), i%2 ? pop : ink, i%2 ? 6 : 14);
      }
      disk(200, 200, 110, accent);
      spark(200, 200, 189, light);
      disk(200, 200, 15, pop);
      break;
    default:
      if (second) {
        disk(200,200,119,accent);
        disk(200,200,75,pop);
        for (let i=0; i<6; i++) ellipse(187,79,30*i,i%2 ? ink : light,3,90);
        disk(200,13,12,pop);
        disk(387,200,10,ink);
        disk(107,362,14,light);
        break;
      }
      ellipse(180, 180, 0, ink, 1.5, 35);
      ellipse(146, 146, 0, ink, 1.5, 55);
      ellipse(206, 67, -29, ink, 3, 95);
      disk(200, 200, 113, accent);
      symbol('crescent', 177, 200, 171, 224, light, -40);
      ellipse(206, 67, -29, ink, 3, 100, true);
      disk(346, 74, 22, pop);
      disk(61, 313, 15, pop);
      spark(253, 157, 84, pop);
      spark(58, 99, 40, ink);
  }
  return items;
}
