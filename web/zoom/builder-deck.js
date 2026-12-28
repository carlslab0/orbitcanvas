import { createBlankDeck, newFrame, newItem, newStop } from '../core/model.js';
import { objectsInStop } from '../core/animation.js';
import { styleFontStack } from '../canvas/stylesets.js';
import { t } from '../i18n/index.js';
import { c, defs, el, grad, l, seq, star, svg, texture } from './art-kit.js';

export const zoomStyles = [
  { paper:'#221529', accent:'#ffca80', light:'#fff4df', glow:'#a25462' },
  { paper:'#052534', accent:'#91ead4', light:'#fffae9', glow:'#24838b' },
  { paper:'#141836', accent:'#c3aeff', light:'#f6f7ff', glow:'#5655a3' },
  { paper:'#faf5e9', accent:'#ae481f', light:'#2a263a', glow:'#edbb79' },
];

const clamp = (n, low, high) => Math.min(high, Math.max(low, n));
const imageData = (box, art) => 'data:image/svg+xml;base64,' + btoa(svg(box, art));

// Local design space is always 1600 × 900. Express each inner view in the
// coordinate system of its parent, then place the stack on one free canvas.
function layout(stops, widthFactor) {
  // Keep the entire sequence within Orbit's editable type size range, even
  // if the author keeps extending the route.
  const step = Math.min(widthFactor, (15 * widthFactor) ** (1 / Math.max(1, stops.length - 1)));
  const total = step ** (stops.length - 1);
  const base = Math.min(.82, 9 / total);
  const compact = clamp((1.65 - step) / .2, 0, 1);
  const onRight = i => !stops[i].side || stops[i].side === 'auto' ? i % 2 === 0 : stops[i].side === 'right';
  let x = 0, y = 0;
  const views = [];
  for (let i = stops.length - 1; i >= 0; i--) {
    const { size = 100 } = stops[i];
    const right = onRight(i);
    const scale = base * step ** i;
    const box = (ox, oy, w, h) => ({x:x0 + ox * scale, y:y0 + oy * scale, w:w * scale, h:h * scale});
    const x0 = x, y0 = y;
    const center = i === 0 ? 450 + compact * 46 : 395 + compact * 88;
    const cx = right ? 1600 - center : center;
    const cy = i === 0 ? 450 : 538;
    const span = (i === 0 ? 665 - compact * 135 : 545 - compact * 85) * clamp(size, 55, 115) / 100;
    views[i] = {right, scale, box, cx, cy, span, x:x + cx * scale, y:y + cy * scale};
    // Offset toward the text-free side. The earlier picture ends up just
    // above and beside the new one, with room for an illustrated trail.
    const inset = 1 - 1 / step;
    if (i) x += scale * inset * (onRight(i - 1) ? 74 : 1526);
    y += scale * inset * 65;
  }
  return views;
}

// Most pictures stay where the author put them. With a wide photo, repeated
// sides or very short moves, a prior picture can run under the new caption or
// picture. Use a single shared adjustment for the earlier artwork, preserving
// its composition and keeping each original object editable.
function fitHistory(items, art, view) {
  const history = items.map(item => ({x:item.x + item.w / 2, y:item.y + item.h / 2, w:item.w}));
  if (!history.length) return history;
  const {box, right, scale} = view, origin = box(0, 0, 0, 0);
  const low = right ? origin.x + 632 * scale : art.x + art.w + 20 * scale;
  const high = right ? art.x - 20 * scale : origin.x + 968 * scale;
  const min = Math.min(...history.map(p => p.x - p.w / 2));
  const max = Math.max(...history.map(p => p.x + p.w / 2));
  if (min >= low && max <= high) return history;
  const ratio = Math.min(1, (high - low) / (max - min));
  const x = clamp(min, low, high - (max - min) * ratio);
  const y = origin.y + 238 * scale;
  for (const p of history) {
    p.x = x + (p.x - min) * ratio;
    p.y = y + (p.y - y) * ratio;
    p.w *= ratio;
  }
  return history;
}

function position(item, p, original) {
  const scale = Math.max(1, Math.round(p.w / original.w * 100));
  const ox = original.x + original.w / 2, oy = original.y + original.h / 2;
  const dx = Math.round(p.x - ox + (item.x + item.w / 2 - ox) * (scale / 100 - 1));
  const dy = Math.round(p.y - oy + (item.y + item.h / 2 - oy) * (scale / 100 - 1));
  return dx || dy || scale !== 100 ? {dx, dy, scale} : {};
}

// One small embedded vector per step. No scripts, image references, or
// user input go into the markup. The trail uses the actual previous center.
function scenery(view, previous, style, index) {
  const {cx, cy, span, scale} = view;
  const {accent, glow, light} = style;
  const {dust} = texture(419 + index);
  const radius = span * .57;
  const halo = defs('h', [glow + ':.84', glow + ':.36', glow + ':0'], 'r') +
    el(cx, cy, radius * 1.48, radius * 1.35, grad('h')) +
    c(cx, cy, radius, 'none', accent, 1.45, .55) +
    c(cx, cy, radius + 16, 'none', accent, 1, .32);
  const stars = dust(78, -90, -70, 1780, 1040, [light, accent], .5, 1.94) +
    seq(4, i => {
      const angle = 1.57 * i + .78 + index * .42;
      return star(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius, i % 2 ? 7 : 12, accent);
    });
  let trail = '';
  if (previous) {
    const x = cx + (previous.x - view.x) / scale;
    const y = cy + (previous.y - view.y) / scale;
    const bend = view.right ? -142 : 142;
    const path = 'M' + x + ' ' + y + ' C' + (x + bend) + ' ' + (cy + 178) +
      ' ' + (cx + bend) + ' ' + (cy + 260) + ' ' + cx + ' ' + cy;
    trail = l(path, accent, 12, .13) + l(path, accent, 2.4, .85) +
      l(path, light, 5, .85, 'stroke-dasharray="1 27"');
  }
  const box = [-275, -220, 2150, 1390];
  return { ...view.box(...box), src:imageData(box, halo + stars + trail) };
}

function textWidth() {
  const ctx = globalThis.document?.createElement('canvas').getContext('2d');
  return (value, heading) => {
    if (!ctx) return Array.from(value).length * .6;
    ctx.font = '100px ' + styleFontStack(heading ? 'Georgia' : 'Arial');
    return ctx.measureText(value).width / 100;
  };
}

// Estimate wrapped height, accounting for long unbroken words. Retain the
// user's original text so it remains easy to edit after creating the deck.
function fitText(value, width, maxSize, maxHeight, heading, measure) {
  const lineHeight = heading ? 1.13 : 1.33;
  if (heading) {
    const single = Math.floor(width * .96 / measure(value, true));
    if (single >= maxSize * .85) maxSize = Math.min(maxSize, single);
  }
  const lengths = value.split('\n').map(line => line.split(/\s+/).map(word => measure(word, heading)));
  const gap = measure(' ', heading);
  for (let size = Math.floor(maxSize); size > 0; size--) {
    const columns = width * (heading ? .96 : .92) / size;
    let lines = 0;
    for (const paragraph of lengths) {
      let used = 0;
      lines++;
      for (const length of paragraph) {
        if (used && used + gap + length > columns) { lines++; used = 0; }
        used += (used ? gap : 0) + length;
        if (used > columns) {
          const extra = Math.ceil(used / columns) - 1;
          lines += extra;
          used -= extra * columns;
        }
      }
    }
    const height = size * (lines * lineHeight + .24);
    if (height <= maxHeight) return {size, height, lineHeight};
  }
}

function captions(stop, view, style, measure) {
  const {right, scale, box} = view;
  const width = 500, x = right ? 112 : 1600 - width - 112;
  const header = stop.title.trim();
  const lines = stop.text?.trim().split(/\n+/) || [];
  const body = lines.map(s => s.trim().replace(/\s+/g, ' ')).join(lines.length > 5 ? ' ' : '\n');
  const title = header && fitText(header, width, Math.min(87, 497 / scale), body ? 248 : 396, true, measure);
  const copy = body && fitText(body, width, 35, 332, false, measure);
  const top = 450 - ((title?.height || 0) + (copy?.height || 0) + (title && copy ? 22 : 0)) / 2;
  const items = [];
  function text(value, layout, y, heading) {
    items.push(newItem('text', { ...box(x, y, width, layout.height), text:value, opacity:0,
      fontFamily:heading ? 'Georgia' : 'Arial', color:heading ? style.accent : style.light,
      fontSize:layout.size * scale, lineHeight:layout.lineHeight, weight:400, align:'left',
      layerName:value.slice(0, 70) }));
  }
  if (header || body) {
    items.push(newItem('line', { ...box(x, top - 31, 94, 3.2), color:style.accent,
      opacity:0, layerName:t('Accent line') }));
  }
  if (title) text(header, title, top, true);
  if (copy) text(body, copy, title ? top + title.height + 22 : top, false);
  return items;
}

// No special file format or playback code. Every stop is an ordinary region,
// and each picture keeps one object identity throughout the journey.
export function buildZoomDeck({ title = '', stops, style = 0, factor = 1.65, duration = 2100 }) {
  const palette = zoomStyles[style] || zoomStyles[0];
  const views = layout(stops, factor);
  const measure = textWidth();
  const layer = newFrame({free:true, title:t('Free canvas')});
  const deck = {...createBlankDeck(), title:title.trim() || stops[0].title.trim() || 'Infinite Zoom',
    frames:[layer], omitCanvasOverview:true,
    backdrop:{kind:'solid', color:palette.paper, ink:style === 3 ? 'dark' : 'light'}};
  const artworks = [], labels = [], decorations = [];
  const last = views.at(-1);
  layer.items.push(newItem('shape', { ...last.box(-210, -160, 2020, 1220), color:palette.paper,
    locked:true, layerName:t('Backdrop') }));
  for (const [i, stop] of stops.entries()) {
    const view = views[i], {cx, cy, span, box} = view;
    const {src, text, layerName, w, h} = stop.art;
    const fit = span / Math.max(w, h);
    const art = newItem('image', { ...box(cx - w * fit / 2, cy - h * fit / 2, w * fit, h * fit),
      src, text, layerName:layerName || text });
    const history = fitHistory(artworks, art, view);
    decorations.push(newItem('image', { ...scenery(view, history.at(-1), palette, i),
      locked:true, opacity:0, layerName:t('Lights and trail') }));
    labels.push(captions(stop, view, palette, measure));
    const target = {type:'region', fit:true, rect:box(64, 36, 1472, 828)};
    const region = newStop(target, {
      title:stop.title.trim() || art.layerName || t('Stop {0}', i + 1), notes:stop.notes,
      transition:{easing:'smooth', bend:0, duration}
    });
    region.poses = [...labels[i], decorations[i]].map(item => ({itemId:item.id, opacity:100}));
    for (const [j, p] of history.entries()) {
      const item = artworks[j], adjust = position(item, p, item);
      const opacity = j === i - 1 ? 100 : Math.max(45, 99 - 12 * (i - j));
      if (opacity !== 100 || adjust.scale) region.poses.push({itemId:item.id, opacity, ...adjust});
      if (j === i - 1) region.poses.push({itemId:decorations[j].id, opacity:52,
        ...position(decorations[j], p, item)});
    }
    artworks.push(art);
    deck.story.push(region);
  }
  layer.items.push(...decorations, ...artworks, ...labels.flat());
  for (const [i, stop] of deck.story.entries()) {
    const visible = new Set(objectsInStop(deck, stop).map(({item}) => item.id));
    const {x,y,w,h} = stop.target.rect;
    for (const art of artworks.slice(i + 1)) {
      if (visible.has(art.id)) stop.poses.push({itemId:art.id, opacity:0});
      // The player can show a little more than the region. Orbit cannot
      // pose a picture just outside it, so reveal that one on arrival.
      else if (art.x < x + 1.2*w && art.y < y + 1.2*h && art.x + art.w > x - .2*w && art.y + art.h > y - .2*h) {
        art.opacity = 0;
      }
    }
    for (const art of artworks.slice(Math.max(0, i - 1), i + 1)) {
      if (art.opacity === 0 && !stop.poses.some(p => p.itemId === art.id)) {
        stop.poses.push({itemId:art.id, opacity:100});
      }
    }
    if (i && views[i - 1].right === views[i].right) {
      // Fade the previous caption down and away if both use the same side.
      for (const item of labels[i - 1]) stop.poses.push({
        itemId:item.id, opacity:0, dy:Math.round(590 * views[i].scale)
      });
    }
  }
  return deck;
}
