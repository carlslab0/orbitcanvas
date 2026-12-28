import { parseDeck } from '../core/model.js';
import { objectsInStop } from '../core/animation.js';

// SVG markup is assembled only from the fixed drawing recipes below.
// Keep all artwork as independent Orbit image objects. An exported .orbit
// carries its own vector data and does not consult the template catalogue.
const N = (x) => +x.toFixed(3);
const seq = (n, cb) => Array.from({ length: n }, (_, i) => cb(i)).join('');
const rad = (x) => (x * Math.PI) / 180;
const g = (c, t = '', a = 1, extra = '') => '<g transform="' + t + '" opacity="' + a + '" ' + extra + '>' + c + '</g>';
const tr = (x, y, r = 0, s = 1) => 'translate(' + N(x) + ' ' + N(y) + ') rotate(' + N(r) + ') scale(' + N(s) + ')';
function p(d, f = 'none', s = '', w = 1, a = 1, e = '') {
  return (
    '<path d="' +
    d +
    '" fill="' +
    f +
    '" ' +
    (s ? 'stroke="' + s + '" stroke-width="' + w + '"' : '') +
    ' opacity="' +
    a +
    '" ' +
    e +
    '/>'
  );
}
const l = (d, s, w = 1, a = 1, e = '') => p(d, 'none', s, w, a, e);
function el(x, y, rx, ry, f, s = '', w = 1, a = 1, t = '') {
  return (
    '<ellipse cx="' +
    N(x) +
    '" cy="' +
    N(y) +
    '" rx="' +
    N(rx) +
    '" ry="' +
    N(ry) +
    '" fill="' +
    f +
    '" ' +
    (s ? 'stroke="' + s + '" stroke-width="' + w + '"' : '') +
    ' opacity="' +
    a +
    '" transform="' +
    t +
    '"/>'
  );
}
const c = (x, y, r, f, s = '', w = 1, a = 1) => el(x, y, r, r, f, s, w, a);
const star = (x, y, r, col = '#ffd07e') =>
  g(p('M0 -12 Q1 0 8 0 Q1 1 0 12 Q-1 1 -8 0 Q-1 0 0 -12Z', col), tr(x, y, 0, r / 12));
const defs = (id, colors, type = 'v') => {
  let stops = colors
    .map(
      (k, i) =>
        '<stop offset="' +
        i / (colors.length - 1) +
        '" stop-color="' +
        k.split(':')[0] +
        '" stop-opacity="' +
        (k.split(':')[1] || 1) +
        '"/>',
    )
    .join('');
  return (
    '<defs>' +
    (type === 'r'
      ? '<radialGradient id="' + id + '">' + stops + '</radialGradient>'
      : '<linearGradient id="' +
        id +
        '" ' +
        (type === 'h' ? 'x2="100%" y2="0%"' : type === 'd' ? 'x2="92%" y2="77%"' : 'x2="0%" y2="100%"') +
        '>' +
        stops +
        '</linearGradient>') +
    '</defs>'
  );
};
const grad = (id) => 'url(#' + id + ')';
const clip = (id, d, b) =>
  '<defs><clipPath id="' + id + '">' + p(d, 'white') + '</clipPath></defs>' + g(b, '', 1, 'clip-path="url(#' + id + ')"');
const svg = ([x, y, w, h], body) =>
  '<svg xmlns="http://www.w3.org/2000/svg" width="' +
  w +
  '" height="' +
  h +
  '" viewBox="' +
  [x, y, w, h].join(' ') +
  '" stroke-linecap="round" stroke-linejoin="round">' +
  body.replace(/-?\d+\.\d{4,}/g, (v) => String(+Number(v).toFixed(2))) +
  '</svg>';
const rect = (x, y, w, h, fill, stroke = '', sw = 1, rx = 0, opacity = 1) =>
  '<rect x="' +
  x +
  '" y="' +
  y +
  '" width="' +
  w +
  '" height="' +
  h +
  '" rx="' +
  rx +
  '" fill="' +
  fill +
  '" ' +
  (stroke ? 'stroke="' + stroke + '" stroke-width="' + sw + '"' : '') +
  ' opacity="' +
  opacity +
  '"/>';

// Stable star fields, foliage and grain without touching the global RNG.
export function texture(seed) {
  function rnd(a = 0, b = 1) {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return a + ((b - a) * seed) / 4294967296;
  }
  const pick = (A) => A[Math.floor(rnd(0, A.length))];
  const dust = (n, x, y, w, h, cols = ['#ffd07e', '#e5ffec'], min = 0.6, max = 2.3) =>
    seq(n, () => c(rnd(x, x + w), rnd(y, y + h), rnd(min, max), pick(cols), '', 0, N(rnd(0.18, 0.83))));

  return { rnd, pick, dust };
}
export { g, tr, p, l, el, c, star, defs, grad, clip, seq, rad, N, rect, svg };

// Every composition is drawn in a local 1600 × 900 coordinate system.
// Each place entry positions the previous viewport inside the next one.
export function create({
  id,
  title,
  name,
  deep = '#101837',
  gold = '#ffd470',
  ivory = '#fff9df',
  body = '#e3f1ef',
  place,
  glow = '#384b74',
  seed: noise = 404,
}) {
  const { rnd, pick, dust } = texture(noise);
  const W = [0, 1, 1.8, 3, 5, 8, 13, 21, 34],
    sx = [0],
    sy = [0],
    K = W.map((w) => w * 0.158 * (id === '05' ? 0.79 : 1));
  sx[8] = sy[8] = 0;
  for (let i = 7; i > 0; i--) {
    sx[i] = sx[i + 1] + place[i - 1][0] * K[i + 1];
    sy[i] = sy[i + 1] + place[i - 1][1] * K[i + 1];
  }
  const wh = (i, x, y, w, h) => ({ x: N(sx[i] + x * K[i]), y: N(sy[i] + y * K[i]), w: N(w * K[i]), h: N(h * K[i]) });
  const at = (a, b, x, y) => [N((sx[a] + x * K[a] - sx[b]) / K[b]), N((sy[a] + y * K[a] - sy[b]) / K[b])];
  const prev = (i, x, y) => at(i - 1, i, x, y);
  const parts = [];
  function add(i, z, box, ob, { end = 8, opacity = 100, cap = false } = {}) {
    const it = { id: 'a' + id + '-' + (parts.length + 1), ...wh(i, ...box), ...ob, opacity: end < 8 || cap ? 0 : opacity };
    parts.push({ i, z, end, opacity, it });
    return it;
  }
  function art(i, z, title, box, content, opt = {}) {
    let [x, y, w, h] = box;
    if (![x, y, w, h].every(Number.isFinite) || w <= 0 || h <= 0 || /NaN|undefined|Infinity/.test(content))
      throw new Error('Bad SVG ' + title);
    // Include artwork peeking in from the camera padding in earlier opacity poses.
    if (i >= 2 && !opt.cap && (opt.end ?? 8) === 8) {
      let pad = 0;
      for (let j = 1; j < i; j++) {
        let [a, b] = at(i, j, x, y),
          width = (w * W[i]) / W[j],
          height = (h * W[i]) / W[j];
        if (
          a < 1870 &&
          a + width > -270 &&
          b < 1075 &&
          b + height > -175 &&
          (a > 1516 || a + width < 84 || b > 851 || b + height < 49)
        ) {
          pad = Math.max(pad, Math.ceil((375 * W[j]) / W[i]));
        }
      }
      if (pad) {
        box = [x - pad, y - pad, w + 2 * pad, h + 2 * pad];
        content =
          '<defs><clipPath id="zzkit"><rect x="' +
          x +
          '" y="' +
          y +
          '" width="' +
          w +
          '" height="' +
          h +
          '"/></clipPath></defs><g clip-path="url(#zzkit)">' +
          content +
          '</g>';
      }
    }
    const src = 'data:image/svg+xml;base64,' + btoa(svg(box, content));
    return add(
      i,
      z,
      box,
      { type: 'image', text: title, layerName: title, src, ...(opt.locked ? { locked: true } : {}) },
      opt,
    );
  }
  add(8, -200, [-280, -300, 2160, 1500], { type: 'shape', color: deep, locked: true, layerName: 'Grundfarbe' });
  // Solid backdrop across the complete free canvas
  parts[0].i = 1;
  const air = defs('amb', [glow + ':0.55', glow + ':0.17', glow + ':0'], 'r') + el(800, 450, 1320, 864, grad('amb'));
  art(8, -190, 'Schimmer', [-540, -430, 2680, 1760], air, { locked: true });
  parts.at(-1).i = 1;
  for (let i = 1; i < 8; i++) {
    let bg =
      defs('gl', [glow + ':0.3', glow + ':0'], 'r') +
      el(800, 450, 1060, 743, grad('gl')) +
      dust(84, -85, -100, 1770, 1100, [gold, ivory, body], 0.42, 1.6);
    art(i, -180, 'Feine Lichtpunkte ' + i, [-275, -308, 2150, 1516], bg, { end: i, locked: true, opacity: 65 });
  }
  function finish(slides) {
    if (slides.length !== 8) throw new Error('8 stops required');
    for (const [j, [label, a, b, t, side, notes, opt = {}]] of slides.entries()) {
      const i = j + 1,
        x = opt.x ?? (side === 'L' ? 112 : 838),
        w = opt.w ?? 670;

      // Typography and line breaks stay fixed across platforms and exports.
      const size = opt.size,
        f = opt.bodySize ?? 34,
        text = t;
      const hh = 2.38 * size,
        h = t ? hh + text.split('\n').length * f * 1.32 : 2.1 * size;
      const y = opt.y ?? Math.round(449 - h / 2);
      const cx = x + w * 0.46,
        cy = y + h * 0.5,
        rx = w * 0.98 + 26,
        ry = Math.max(370, h * 0.59 + 170);
      const shade =
        defs('sh', [deep + ':0.97', deep + ':0.95', deep + ':0.86', deep + ':0.47', deep + ':0'], 'r') +
        el(cx, cy, rx, ry, grad('sh'));
      art(i, 101, 'Leselicht · ' + label, [cx - rx - 5, cy - ry - 5, rx * 2 + 10, ry * 2 + 10], shade, {
        cap: true,
        end: i,
        locked: true,
        opacity: opt.shade ?? 94,
      });
      let tx = (line, sub, yy, sz, col, italic = false, copy = false) => {
        const h = sz * (copy ? 1.34 * line.split('\n').length + 0.24 : 1.32);
        add(
          i,
          120,
          [x, yy, w, h],
          {
            type: 'text',
            id: 't' + i + '-' + sub,
            layerName: label + ' · ' + line.split('\n')[0],
            text: line,
            fontFamily: copy ? 'Arial' : 'Georgia',
            weight: 400,
            align: 'left',
            italic,
            color: col,
            fontSize: N(sz * K[i]),
            lineHeight: copy ? 1.32 : 1.12,
          },
          { cap: true, end: i },
        );
      };
      tx(a, 'a', y, size, ivory);
      tx(b, 'b', y + size * 1.007, size, gold, true);
      if (t) tx(text, 'c', y + hh, f, body, false, true);
      const ly = y - 32,
        deco =
          l('M' + x + ' ' + ly + 'h59', gold, 2.4) +
          star(x + 75, ly, 10, ivory) +
          l('M' + (x + 91) + ' ' + ly + 'h23', gold, 1.5);
      art(i, 119, 'Akzent · ' + label, [x - 4, ly - 14, 127, 29], deco, { cap: true, end: i });
    }
    parts.sort((a, b) => a.z - b.z);
    let deck = {
      title,
      version: 8,
      omitCanvasOverview: true,
      frames: [{ free: true, id: 'welt' + id, title: name, items: parts.map((j) => j.it) }],
      story: [],
      connections: [],
      backdrop: { kind: 'solid', color: deep, ink: 'light' },
    };
    for (let i = 1; i <= 8; i++) {
      const r = wh(i, 80, 45, 1440, 810);
      // Keep the entire preceding camera region within its successor.
      if (i > 1) {
        const q = deck.story[i - 2].target.rect,
          off = K[i] * 2;
        const minx = Math.min(r.x, q.x - off),
          miny = Math.min(r.y, q.y - off);
        const dx = Math.max(r.x - minx, q.x + q.w + off - r.x - r.w, 0),
          dy = Math.max(r.y - miny, q.y + q.h + off - r.y - r.h, 0);
        r.x -= dx;
        r.y -= dy;
        r.w += 2 * dx;
        r.h += 2 * dy;
      }
      const stop = {
        type: 'stop',
        id: 'halt' + i,
        title: slides[i - 1][0],
        notes: slides[i - 1][5],
        target: { type: 'region', fit: true, rect: r },
        transition: { duration: [0, 1400, 2170, 2050, 2230, 2120, 2190, 2310, 2550][i], easing: 'smooth', bend: 0 },
        poses: [],
        effects: [],
        visibility: [],
      };
      const inclusions = new Set(objectsInStop(deck, stop).map((z) => z.item.id));
      for (const { it, i: k, end, opacity } of parts) {
        if (inclusions.has(it.id)) {
          const a = i >= k && i <= end ? opacity : 0;
          let shift;
          if (i === k + 1 && (it.type === 'text' || it.layerName.startsWith('Akzent ·'))) {
            const move = { '04-6': [0, 495], '05-7': [-470, -86], '06-8': [610, 108], '07-8': [0, 598] }[id + '-' + i];
            if (move) shift = { dx: Math.round(K[i] * move[0]), dy: Math.round(K[i] * move[1]) };
          }
          if (a !== it.opacity || shift) stop.poses.push({ itemId: it.id, opacity: a, ...shift });
        }
      }
      deck.story.push(stop);
    }

    return parseDeck(JSON.stringify(deck));
  }
  return { art, finish, prev, at, rnd, pick, dust };
}
