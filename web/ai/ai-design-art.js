import { makeId, newItem } from '../core/model.js';

// A 400-unit drawing surface. Every stroke, disk and symbol remains a native
// Orbit object. One group makes the entire illustration easy to move or resize.
export function illustration(visual, x, y, size, colors) {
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

  switch (visual) {
    case 'globe':
      disk(200, 200, 151, accent);
      for (const radius of [48, 96, 132, 151]) ellipse(radius, 151, 19, light, 2.4, 85);
      for (const radius of [50, 105]) ellipse(151, radius, 19, light, 2.4, 85);
      ellipse(192, 52, -26, pop, 5, 100, true);
      disk(363, 115, 13, pop);
      spark(80, 68, 46, ink);
      break;
    case 'growth':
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
