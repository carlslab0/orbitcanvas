import { t } from '../i18n/index.js';
// SVG paths are controlled by Orbit. Imported decks can supply numeric points
// and named variants only, never arbitrary SVG markup or path commands.
const symbols = {
  star: ['Star', 'M50,0 L62,35 100,36 70,59 81,97 50,75 19,97 30,59 0,36 38,35 Z'],
  spark: ['Spark', 'M50,0 Q54,46 100,50 Q54,54 50,100 Q46,54 0,50 Q46,46 50,0 Z'],
  heart: ['Heart', 'M50,98 C45,92 0,63 0,32 C0,-1 33,-9 50,17 C67,-9 100,-1 100,32 C100,63 55,92 50,98 Z'],
  bolt: ['Lightning', 'M58,0 L12,56 44,56 32,100 90,36 56,36 78,0 Z'],
  bubble: ['Speech bubble', 'M15,0 L85,0 Q100,0 100,15 L100,60 Q100,75 85,75 L51,75 20,100 26,75 15,75 Q0,75 0,60 L0,15 Q0,0 15,0 Z'],
  cloud: ['Cloud', 'M23,100 C-4,100 -7,51 14,45 C13,19 31,12 40,22 C51,-11 85,-5 86,38 C107,43 105,100 81,100 Z'],
  pin: ['Location pin', 'M50,100 C46,94 12,62 12,37 C12,-12 88,-12 88,37 C88,62 54,94 50,100 Z M50,22 C30,22 30,52 50,52 C70,52 70,22 50,22 Z'],
  shield: ['Shield', 'M50,0 Q70,12 94,15 L94,44 Q94,80 50,100 Q6,80 6,44 L6,15 Q30,12 50,0 Z'],
  triangle: ['Triangle', 'M50,0 L100,100 0,100 Z'],
  diamond: ['Diamond', 'M50,0 L100,50 50,100 0,50 Z'],
  pentagon: ['Pentagon', 'M50,0 L100,38 81,100 19,100 0,38 Z'],
  hexagon: ['Hexagon', 'M25,0 L75,0 100,50 75,100 25,100 0,50 Z'],
  octagon: ['Octagon', 'M29,0 L71,0 100,29 100,71 71,100 29,100 0,71 0,29 Z'],
  parallelogram: ['Parallelogram', 'M21,0 L100,0 79,100 0,100 Z'],
  trapezoid: ['Trapezoid', 'M19,0 L81,0 100,100 0,100 Z'],
  crescent: ['Crescent', 'M70,0 C-20,0 -20,100 70,100 Q89,99 100,90 C43,95 39,12 70,0 Z'],
  plus: ['Plus', 'M33,0 L67,0 67,33 100,33 100,67 67,67 67,100 33,100 33,67 0,67 0,33 33,33 Z'],
  check: ['Checkmark', 'M0,53 L15,38 38,62 84,1 100,15 39,99 Z'],
  chevron: ['Chevron', 'M0,0 L61,0 100,50 61,100 0,100 39,50 Z'],
  bidirectional: ['Double arrow', 'M0,50 L27,0 27,29 73,29 73,0 100,50 73,100 73,71 27,71 27,100 Z'],
  banner: ['Banner', 'M0,0 L100,0 84,50 100,100 0,100 16,50 Z'],
  bookmark: ['Bookmark', 'M10,0 L90,0 90,100 50,77 10,100 Z'],
  ring: ['Ring', 'M50,0 C117,0 117,100 50,100 C-17,100 -17,0 50,0 Z M50,20 C90,20 90,80 50,80 C10,80 10,20 50,20 Z'],
  drop: ['Drop', 'M50,0 C43,15 12,45 12,63 C12,112 88,112 88,63 C88,45 57,15 50,0 Z'],
};

export const DRAW_SHAPES = Object.freeze(Object.fromEntries(
  Object.entries(symbols).map(([name, [label]]) => [name, label]),
));
const brushes = { pen: 'Pen', marker: 'Highlighter' };
const isBrush = kind => Object.hasOwn(brushes, kind);
const clamp = (n, low, high) => Math.min(high, Math.max(low, n));
const rounded = n => Math.round(n * 1000) / 1000;
const hex = (color, fallback) => typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color) ? color : fallback;
const maxPoints = 4096;

// Coordinates are percentages of a stroke's bounding box. Keep validation
// bounded, and use only values parsed as numbers when generating an SVG.
function validInk(value) {
  if (typeof value !== 'string' || value.length > 65536) return false;
  const points = value.split(' ');
  return points.length <= maxPoints && points.every(pair =>
    /^\d{1,3}(?:\.\d{1,3})?,\d{1,3}(?:\.\d{1,3})?$/.test(pair) &&
    pair.split(',').every(n => Number(n) <= 100));
}

export function normalizeDrawing(properties = {}) {
  const name = properties.variant;
  const variant = typeof name === 'string' && (Object.hasOwn(symbols, name) || isBrush(name)) ? name : 'star';
  const brush = isBrush(variant);
  const baseWidth = brush ? (variant === 'marker' ? 18 : 4) : 0;
  const width = Number.isFinite(properties.strokeWidth) ? properties.strokeWidth : baseWidth;
  const result = {
    variant,
    strokeWidth: rounded(clamp(width, brush ? .1 : 0, 4096)),
    strokeColor: hex(properties.strokeColor, '#31295a'),
  };
  if (brush) {
    const valid = validInk(properties.ink);
    result.ink = valid ? properties.ink : '50,50';
    // Two hex digits per point. Older editors can still read the centerline.
    const pressure = properties.pressure;
    if (valid && typeof pressure === 'string' && pressure.length === result.ink.split(' ').length * 2 &&
        /^[0-9a-f]+$/.test(pressure)) result.pressure = pressure;
  }
  return result;
}

function inkPoints(ink, pressure, x, y) {
  return ink.split(' ').map((pair, i) => {
    const [u, v] = pair.split(',');
    const force = pressure ? parseInt(pressure.slice(2 * i, 2 * i + 2), 16) / 255 : 1;
    return { x: x(Number(u)), y: y(Number(v)), force };
  });
}

// The two edges of a filled nib are traced in opposite directions. Start
// and end them with matching half segments so the edges don't cross or
// pinch shut on a quick curve with just a handful of samples.
const xy = p => rounded(p.x) + ',' + rounded(p.y);
const mid = (a,b) => ({ x: (a.x+b.x)/2, y: (a.y+b.y)/2 });
function curve(points, symmetric = false) {
  let path = symmetric && points.length > 2 ? ' L' + xy(mid(points[0], points[1])) : '';
  for (let i = 1; i < points.length - 1; i++) {
    const a = points[i], b = points[i + 1];
    path += ' Q' + xy(a) + ' ' + xy(mid(a,b));
  }
  return path + ' L' + xy(points.at(-1));
}
function inkPath(points) {
  return 'M' + xy(points[0]) + (points.length === 1 ? ' l0,0' : curve(points));
}
const radius = (width, force) => width * (.2 + .8 * force) / 2;
function nibEdges(points, width) {
  const left = [], right = [];
  let nx = 0, ny = 1, force = points[0].force;
  for (let i = 0; i < points.length; i++) {
    const p = points[i], a = points[i - 1] ?? p, b = points[i + 1] ?? p;
    const dx = b.x - a.x, dy = b.y - a.y;
    const length = Math.hypot(dx, dy);
    if (length) { nx = -dy / length; ny = dx / length; }
    force += (p.force - force) * .55;
    const r = radius(width, force);
    left.push({ x: p.x + nx * r, y: p.y + ny * r });
    right.push({ x: p.x - nx * r, y: p.y - ny * r });
  }
  return { left, right: right.reverse(), start: radius(width, points[0].force), end: radius(width, force) };
}
function nibPath(points, width) {
  const { left, right, start, end } = nibEdges(points, width);
  const arc = r => ' A' + rounded(r) + ',' + rounded(r) + ' 0 0 0 ';
  return 'M' + xy(left[0]) + curve(left, true) + arc(end) + xy(right[0]) +
    curve(right, true) + arc(start) + xy(left[0]) + 'Z';
}

// Test against the actual ink, including rotated objects. Sweep between input
// samples so a fast eraser crossing a thin line cannot skip over it.
function distanceToLine(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const t = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}
function crosses(a, b, c, d, r) {
  const side = (u, v, p) => (v.x - u.x) * (p.y - u.y) - (v.y - u.y) * (p.x - u.x);
  return (side(a,b,c) * side(a,b,d) < 0 && side(c,d,a) * side(c,d,b) < 0) ||
    distanceToLine(a,c,d) <= r || distanceToLine(b,c,d) <= r ||
    distanceToLine(c,a,b) <= r || distanceToLine(d,a,b) <= r;
}
// Subdivide the same quadratic segments used in the SVG. Long gaps between
// samples otherwise make a sparse curve erasable only along its control polygon.
function flattenStroke(points, symmetric = false) {
  const result = [points[0]];
  if (symmetric && points.length > 2) result.push(mid(points[0],points[1]));
  const split = (a,b,c,depth) => {
    if (!depth || distanceToLine(b,a,c) <= .6) { result.push(c); return; }
    const l = mid(a,b), r = mid(b,c), m = mid(l,r);
    split(a,l,m,depth-1);
    split(m,r,c,depth-1);
  };
  for (let i=1; i<points.length-1; i++) {
    split(result.at(-1), points[i], mid(points[i],points[i+1]), 5);
  }
  result.push(points.at(-1));
  return result;
}

function enclosed(point, polygon, nonzero = false) {
  let winding = 0;
  for (let i=0, j=polygon.length-1; i<polygon.length; j=i++) {
    const a=polygon[i], b=polygon[j];
    if ((a.y > point.y) !== (b.y > point.y) &&
        point.x < a.x + (b.x-a.x) * (point.y-a.y) / (b.y-a.y)) winding += b.y > a.y ? 1 : -1;
  }
  return nonzero ? winding !== 0 : winding % 2 !== 0;
}

function strokeHitTest(item, matrix) {
  const width = Math.min(item.strokeWidth, item.w, item.h);
  const scale = Math.hypot(matrix.a, matrix.b);
  const map = size => u => width / 2 + u * (size - width) / 100;
  const screen = p => new DOMPoint(p.x, p.y).matrixTransform(matrix);
  const pressure = item.variant === 'pen' && item.pressure;
  const points = inkPoints(item.ink, pressure, map(item.w), map(item.h));
  const sweep = (line,a,b,r) => line.some((p,i) => crosses(a,b,p,line[i-1] ?? p,r));
  if (!pressure) {
    const line = flattenStroke(points.map(screen));
    return (a,b,r) => sweep(line, a, b, r + width * scale / 2);
  }
  // Follow the same tapered outline and round caps as the SVG. Applying the
  // thickest sample across an entire segment erases nearby fine lines by mistake.
  const { left, right, start, end } = nibEdges(points, width);
  const outline = flattenStroke(left.map(screen), true).concat(flattenStroke(right.map(screen), true));
  const first = screen(points[0]), last = screen(points.at(-1));
  return (a,b,r) => distanceToLine(first,a,b) <= start * scale + r ||
    distanceToLine(last,a,b) <= end * scale + r || enclosed(a, outline, true) || sweep(outline,a,b,r);
}

// Restrict a fast eraser sweep to the portion that can touch a frame.
// Otherwise the same movement can hit clipped ink outside the frame and
// enter the frame through an empty part of its border.
function hitInFrame(test, frame, a, b, r) {
  let enter = 0, exit = 1;
  const clip = (start, delta, min, max) => {
    if (!delta) return min <= start && start <= max;
    const t0 = (min - start) / delta, t1 = (max - start) / delta;
    enter = Math.max(enter, Math.min(t0,t1));
    exit = Math.min(exit, Math.max(t0,t1));
    return enter <= exit;
  };
  const dx = b.x - a.x, dy = b.y - a.y;
  if (!clip(a.x, dx, frame.left - r, frame.right + r) ||
      !clip(a.y, dy, frame.top - r, frame.bottom + r)) return false;
  const point = t => ({ x: a.x + dx*t, y: a.y + dy*t });
  return test(enter ? point(enter) : a, exit < 1 ? point(exit) : b, r);
}

function eraserTargets(viewport, items) {
  const targets = [];
  for (const node of viewport.querySelectorAll('.item-drawing[data-variant="pen"],.item-drawing[data-variant="marker"]')) {
    const item = items.get(node.dataset.itemId);
    if (!item || item.locked || item.opacity === 0) continue;
    const svg = node.querySelector('svg');
    const matrix = svg.getScreenCTM();
    if (!matrix) continue;
    const bounds = node.getBoundingClientRect();
    const clip = node.closest('.frame:not(.free-layer)')?.getBoundingClientRect();
    if (clip && (bounds.right <= clip.left || bounds.left >= clip.right ||
        bounds.bottom <= clip.top || bounds.top >= clip.bottom)) continue;
    let test;
    const hit = (a,b,r) => {
      const minX = Math.min(a.x,b.x) - r, maxX = Math.max(a.x,b.x) + r;
      const minY = Math.min(a.y,b.y) - r, maxY = Math.max(a.y,b.y) + r;
      const outside = rect => rect.right < minX || rect.left > maxX || rect.bottom < minY || rect.top > maxY;
      if (outside(bounds) || (clip && outside(clip))) return false;
      test ??= strokeHitTest(item, matrix);
      return clip ? hitInFrame(test,clip,a,b,r) : test(a,b,r);
    };
    targets.push({ node, id: item.id, hit });
  }
  return targets;
}

export function drawingMarkup(item) {
  const { variant, ink, pressure, strokeWidth, strokeColor } = normalizeDrawing(item);
  const brush = isBrush(variant);
  const w = Number.isFinite(item.w) ? clamp(item.w, .1, 100000) : 100;
  const h = Number.isFinite(item.h) ? clamp(item.h, .1, 100000) : 100;
  const color = hex(item.color, '#624ae3');
  const width = Math.min(strokeWidth, w, h);
  const x = u => rounded(width / 2 + u * (w - width) / 100);
  const y = v => rounded(width / 2 + v * (h - width) / 100);
  const points = brush && inkPoints(ink, pressure, x, y);
  const variable = pressure && variant === 'pen';
  const path = variable ? nibPath(points, width) : brush ? inkPath(points) :
    symbols[variant][1].replace(/(-?\d+),(-?\d+)/g, (_, u, v) => x(u) + ',' + y(v));
  if (variable) return `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%"
    viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" style="display:block;pointer-events:none" aria-hidden="true">
    <path d="${path}" fill="${color}" fill-rule="nonzero"/></svg>`;
  // Inline attributes preserve the exact same art in a standalone presentation
  // and in the foreignObject renderer used for static downloads.
  return `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" viewBox="0 0 ${w} ${h}"
    preserveAspectRatio="none" style="display:block;pointer-events:none" aria-hidden="true">
    <path d="${path}" fill="${brush ? 'none' : color}" fill-rule="evenodd"
      stroke="${brush ? color : strokeColor}" stroke-width="${width}" stroke-linejoin="round"
      stroke-linecap="round" opacity="${variant === 'marker' ? '.46' : '1'}"/></svg>`;
}

export function bindDrawingInspector(item, container, mutate) {
  const brush = isBrush(item.variant);
  const controls = document.createElement('div');
  controls.className = 'field-group drawing-fields';
  controls.innerHTML = `<label class="field-label"><span>${brush ? t('Brush') : t('Shape')}</span>
    <select id="drawing-variant">${Object.entries(brush ? brushes : DRAW_SHAPES).map(([name, label]) =>
      `<option value="${name}"${name === item.variant ? ' selected' : ''}>${t(label)}</option>`).join('')}</select>
    </label><div class="geometry-grid"><label class="field-label"><span>${brush ? t('Weight') : t('Outline')} (px)</span>
    <input id="drawing-weight" type="number" step="any" min="${brush ? .1 : 0}" max="4096" value="${item.strokeWidth}">
    </label>${brush ? '' : `<label class="field-label"><span>${t('Outline color')}</span>
      <input id="drawing-outline" type="color" value="${item.strokeColor}"></label>`}</div>`;
  if (container.firstElementChild) container.firstElementChild.after(controls);
  else container.append(controls);
  controls.querySelector('#drawing-variant').onchange = event => {
    mutate(() => { item.variant = event.target.value; });
  };
  controls.querySelector('#drawing-weight').onchange = event => {
    const raw = event.target.valueAsNumber;
    if (!Number.isFinite(raw)) {
      event.target.value = item.strokeWidth;
      return;
    }
    const width = rounded(clamp(raw, brush ? .1 : 0, 4096));
    mutate(() => {
      if (brush) {
        // Preserve the centerline while changing a horizontal or vertical stroke.
        const change = width - Math.min(item.strokeWidth, item.w, item.h);
        item.x -= change / 2;
        item.y -= change / 2;
        item.w = Math.max(width, item.w + change);
        item.h = Math.max(width, item.h + change);
      }
      item.strokeWidth = width;
    });
  };
  if (!brush) controls.querySelector('#drawing-outline').onchange = event => {
    mutate(() => {
      item.strokeColor = event.target.value;
      if (!item.strokeWidth) item.strokeWidth = 2;
    });
  };
}

export function setupDrawing({ viewport, getCamera, getScale, setTool, insert, erase, getInk, selectInk, navigate, notify }) {
  const drawButton = document.getElementById('draw-tool');
  const shapesButton = document.getElementById('shapes-tool');
  if (!viewport.hasAttribute('tabindex')) viewport.tabIndex = -1;
  const panel = document.createElement('section');
  panel.id = 'drawing-controls';
  panel.hidden = true;
  panel.setAttribute('aria-label', t('Drawing controls'));
  viewport.parentElement.append(panel);
  const preview = document.createElement('div');
  preview.className = 'drawing-preview';
  preview.hidden = true;
  viewport.append(preview);
  const settings = {
    pen: { color: '#302854', size: 4 },
    marker: { color: '#ffcb35', size: 18 },
    eraser: { color: '#9691ae', size: 22 },
    shapes: { color: '#624ae3', size: 0 },
  };
  let mode, gesture, pending;
  let shape = 'star', brush = 'pen';
  const active = () => Boolean(mode);
  const current = () => settings[mode === 'shapes' ? mode : brush];

  // A fast pinch can suppress the very next compatibility click. Commit taps
  // on lift and eat only their matching native click, even if a tool switch
  // replaced the button. Keyboard activation and color/range inputs stay native.
  let tap, lifted;
  // A palm can land on Undo or Done while the Pencil is down, and lift
  // after the stroke ends. Preventing pointerdown alone still allows a
  // native click, including on browsers that synthesize it after pointerup.
  const contacts = new Map();
  function rememberLift(event) {
    lifted = { x:event.clientX, y:event.clientY, time:event.timeStamp };
  }
  document.addEventListener('pointerdown', event => {
    lifted = tap = undefined;
    if (!mode || event.pointerType !== 'touch') return;
    const palm = gesture?.pointerType === 'pen';
    contacts.set(event.pointerId, palm);
    if (palm) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    if (mode !== 'draw' || !event.isPrimary) return;
    const button = event.target.closest('button');
    if (button && panel.contains(button)) {
      tap = { id:event.pointerId, button, x:event.clientX, y:event.clientY };
    }
  }, true);
  for (const type of ['pointerup','pointercancel']) {
    document.addEventListener(type, event => {
      const palm = contacts.get(event.pointerId);
      contacts.delete(event.pointerId);
      if (!palm) return;
      if (type === 'pointerup') rememberLift(event);
      event.preventDefault();
      event.stopImmediatePropagation();
    }, true);
  }
  // Native range controls can respond to Touch Events even when the matching
  // Pointer Event was prevented. Keep the next stroke's weight unchanged.
  panel.addEventListener('touchstart', event => {
    if (gesture?.pointerType === 'pen' && event.cancelable) event.preventDefault();
  }, { passive: false });
  panel.addEventListener('pointercancel', () => { tap = undefined; });
  panel.addEventListener('pointerup', event => {
    const start = tap;
    tap = undefined;
    if (start?.id !== event.pointerId ||
        Math.hypot(event.clientX - start.x, event.clientY - start.y) > 10 ||
        !start.button.contains(document.elementFromPoint(event.clientX, event.clientY))) return;
    rememberLift(event);
    start.button.click();
  });
  document.addEventListener('click', event => {
    if (!lifted || !event.detail || event.timeStamp - lifted.time > 600 ||
        Math.hypot(event.clientX - lifted.x, event.clientY - lifted.y) > 12) return;
    lifted = undefined;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);

  function discard(keepCapture = false) {
    cancelAnimationFrame(pending);
    pending = undefined;
    preview.hidden = true;
    preview.classList.remove('eraser-tip');
    preview.replaceChildren();
    if (gesture?.erased) {
      for (const { node } of gesture.targets) node.classList.remove('erasing-ink');
    }
    if (!gesture) return;
    const { pointerId } = gesture;
    gesture = undefined;
    if (!keepCapture && pointerId != null && viewport.hasPointerCapture(pointerId)) viewport.releasePointerCapture(pointerId);
  }
  function cancel() {
    if (!mode) return;
    discard();
    resetTouches();
    mode = undefined;
    if (brush === 'lasso') brush = 'pen';
    panel.hidden = true;
    panel.classList.remove('folded');
    panel.replaceChildren();
    viewport.classList.remove('drawing-active', 'ink-mode');
    for (const button of [drawButton, shapesButton]) button.setAttribute('aria-pressed', 'false');
    const selectButton = document.getElementById('select-tool');
    selectButton?.classList.add('selected');
    selectButton?.setAttribute('aria-pressed', 'true');
  }
  function open(next) {
    cancel();
    setTool('select');
    mode = next;
    panel.hidden = false;
    viewport.classList.add('drawing-active');
    viewport.classList.toggle('ink-mode', next === 'draw');
    if (next === 'draw' && viewport.clientHeight < 300) panel.classList.add('folded');
    drawButton.setAttribute('aria-pressed', String(mode === 'draw'));
    shapesButton.setAttribute('aria-pressed', String(mode === 'shapes'));
    const selectButton = document.getElementById('select-tool');
    selectButton?.classList.remove('selected');
    selectButton?.setAttribute('aria-pressed', 'false');
    renderControls(mode === 'shapes');
  }
  drawButton.onclick = () => mode === 'draw' ? cancel() : open('draw');
  shapesButton.onclick = () => mode === 'shapes' ? cancel() : open('shapes');
  for (const button of [drawButton, shapesButton]) {
    button.setAttribute('aria-controls', panel.id);
    button.setAttribute('aria-pressed', 'false');
  }

  // Preferences belong to this browser, never to the shared presentation.
  const key = 'orbitcanvas.infinitezoom.orbit.drawing.v1';
  let preferences;
  try { preferences = JSON.parse(localStorage.getItem(key)); } catch {}
  for (const name of ['pen', 'marker', 'eraser']) {
    const saved = preferences?.[name];
    const setting = settings[name];
    setting.color = hex(saved?.color, setting.color);
    if (Number.isInteger(saved?.size)) setting.size = clamp(saved.size, 1, 48);
  }
  let pencilOnly = preferences?.pencilOnly === true;
  let autoPencil = typeof preferences?.pencilOnly !== 'boolean';
  let pressure = preferences?.pressure !== false;
  let straight = false;
  function saveSettings() {
    try {
      localStorage.setItem(key, JSON.stringify({ pen: settings.pen, marker: settings.marker,
        eraser: settings.eraser, pressure, pencilOnly: autoPencil ? undefined : pencilOnly }));
    } catch {}
  }
  function detectPencil() {
    if (!autoPencil) return;
    autoPencil = false;
    pencilOnly = true;
    panel.querySelector('#draw-pencil')?.setAttribute('aria-pressed', 'true');
    saveSettings();
  }
  // Arm before the first stroke if the user opens Draw with the Pencil.
  drawButton.addEventListener('pointerdown', event => {
    if (event.pointerType === 'pen') detectPencil();
  });
  function drawControls() {
    hideHover();
    const erasing = brush === 'eraser', lasso = brush === 'lasso';
    const { color, size } = lasso ? settings.pen : current();
    const colorNames = brush === 'marker' ? [t('Yellow'),t('Pink'),t('Orange'),t('Mint'),t('Sky'),t('Lilac')]
      : [t('Navy'),t('Violet'),t('Blue'),t('Teal'),t('Red'),t('White')];
    const tones = brush === 'marker'
      ? ['#ffcb35','#ff718b','#fca15c','#37d6b4','#5cb7ff','#b599ff']
      : ['#302854','#6250e6','#1979e1','#09876f','#eb484b','#ffffff'];
    const symbol = path => '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="' + path + '"/></svg>';
    const tool = (id, label, icon, pressed, title = label) =>
      `<button id="draw-${id}" type="button" aria-label="${t(label)}" title="${title}" aria-pressed="${pressed}">
        ${symbol(icon)}<span>${t(label)}</span></button>`;
    panel.innerHTML = `<div class="drawing-row drawing-main">
      <div class="drawing-choices">
        ${tool('pen',t('Pen'),'M4 20l5-1L21 7l-4-4L5 15zM14 6l4 4M5 15l4 4',brush === 'pen')}
        ${tool('marker',t('Highlighter'),'M10 17l-5-5 10-10 5 5zM6 13l-3 5h5l2-1M3 21h17',brush === 'marker')}
        ${tool('eraser',t('Eraser'),'M8 20l-5-5 11-12 7 7-10 10H8zm0-10 7 7m-4 3h10',erasing,t('Erase whole strokes'))}
        ${tool('lasso',t('Lasso'),'M6 17c-8-4-3-14 6-14 13 0 12 14 0 14H9M9 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0zm-2 2c1 3 6 3 7 0',lasso,t('Circle ink to select it'))}
        ${tool('line',t('Line'),'M5 19 19 5M3 17l4 4m10-18 4 4',straight && !erasing && !lasso,t('Straight lines (Shift)'))}
      </div>
      ${tool('pencil',t('Pencil only'),'M8 14l-2 5 5-2L21 7l-3-3zM8 14l3 3M5 5l-2-2m6 1V2M4 9H2',pencilOnly,t('Ignore single-finger touches. Pinch or pan with two fingers.'))}
      <button id="draw-fold" aria-controls="draw-options" aria-label="${t('Collapse palette')}" title="${t('Collapse palette')}">
        ${symbol('M6 15l6-6 6 6')}</button>
      <button id="drawing-done" title="${t('Exit drawing (Esc)')}">${t('Done')}</button>
    </div>
    <div class="drawing-row drawing-options" id="draw-options">
      ${lasso ? '<span class="lasso-tip">' + t('Circle the centers of strokes in one frame or on the canvas.') + '</span>' : `
      ${erasing ? '<span class="erase-tip">' + t('Swipe over ink to erase strokes') + '</span>' :
        `<div class="ink-swatches" role="group" aria-label="${t('Ink colors')}">
          ${tones.map((tone,i) => `<button type="button" data-tone="${tone}" aria-label="${colorNames[i]} ink" title="${colorNames[i]}"
            style="--ink-swatch:${tone}" aria-pressed="${tone === color}"></button>`).join('')}
          <label class="drawing-color" title="${t('Custom ink color')}"><input type="color" id="draw-color" value="${color}" aria-label="${t('Ink color')}"></label>
        </div>`}
      <label class="drawing-thickness">
        <span class="ink-sample" aria-hidden="true"></span>
        <input type="range" id="draw-weight" min="1" max="48" value="${size}" aria-label="${erasing ? t('Eraser size') : t('Brush size')}">
        <output for="draw-weight">${size}px</output>
      </label>
      ${brush === 'pen' ? tool('pressure',t('Pressure'),'M2 16q5-13 9-5t11-1M2 16q5-5 9 0t11-6',pressure,t('Vary width with Pencil pressure')) : ''}`}
    </div>`;
    const field = id => panel.querySelector('#' + id);
    const refresh = () => {
      for (const button of panel.querySelectorAll('[data-tone]')) {
        button.setAttribute('aria-pressed', String(current().color === button.dataset.tone));
      }
      if (lasso) {
        panel.style.setProperty('--ink-color', '#6250e6');
        return;
      }
      panel.style.setProperty('--ink-color', erasing ? '#9691ae' : current().color);
      panel.style.setProperty('--ink-size', Math.max(2, current().size * .55) + 'px');
      panel.querySelector('output').value = current().size + 'px';
      saveSettings();
    };
    for (const name of ['pen', 'marker', 'eraser', 'lasso']) {
      field('draw-' + name).onclick = () => {
        brush = name;
        renderControls();
        field('draw-' + name).focus({ preventScroll: true });
      };
    }
    field('draw-line').onclick = () => {
      straight = erasing || lasso || !straight;
      if (erasing || lasso) brush = 'pen';
      renderControls();
      field('draw-line').focus({ preventScroll: true });
    };
    function setFolded(folded) {
      panel.classList.toggle('folded', folded);
      const button = field('draw-fold');
      button.setAttribute('aria-expanded', String(!folded));
      button.title = folded ? t('Expand palette') : t('Collapse palette');
      button.setAttribute('aria-label', button.title);
    }
    setFolded(panel.classList.contains('folded'));
    field('draw-fold').onclick = () => setFolded(!panel.classList.contains('folded'));
    field('draw-pencil').onclick = () => {
      autoPencil = false;
      pencilOnly = !pencilOnly;
      field('draw-pencil').setAttribute('aria-pressed', String(pencilOnly));
      saveSettings();
      notify(pencilOnly ? t('Pencil only · Use two fingers to move and zoom') : t('Finger drawing enabled'));
    };
    if (field('draw-pressure')) field('draw-pressure').onclick = () => {
      pressure = !pressure;
      field('draw-pressure').setAttribute('aria-pressed', String(pressure));
      saveSettings();
    };
    if (!erasing && !lasso) {
      field('draw-color').oninput = event => { current().color = event.target.value; refresh(); };
      for (const button of panel.querySelectorAll('[data-tone]')) button.onclick = () => {
        field('draw-color').value = current().color = button.dataset.tone;
        refresh();
      };
    }
    if (!lasso) field('draw-weight').oninput = event => { current().size = event.target.valueAsNumber; refresh(); };
    field('drawing-done').onclick = close;
    refresh();
  }
  function close() {
    cancel();
    viewport.focus({ preventScroll: true });
  }
  function renderControls(expanded = false) {
    panel.classList.toggle('ink-palette', mode === 'draw');
    if (mode === 'draw') return drawControls();
    const { color, size } = current();
    const glyph = name => drawingMarkup({ variant: name, w: 36, h: 36, color: '#5844c8' });
    panel.innerHTML = `<div class="drawing-row">
      <button id="shape-choice" aria-expanded="${expanded}" aria-controls="shape-grid" title="${t('Choose a shape')}">
        <span class="draw-symbol">${glyph(shape)}</span>${DRAW_SHAPES[shape]}
        <svg class="icon" aria-hidden="true"><use href="#i-chevron-down"/></svg>
      </button>
      <label class="drawing-color" title="Fill color">
        <input type="color" id="draw-color" value="${color}" aria-label="${t('Fill color')}">
      </label>
      <label class="drawing-thickness" title="${t('Outline width')}">
        <input type="range" id="draw-weight" min="0" max="16" value="${size}" aria-label="${t('Outline width')}">
        <output for="draw-weight">${size}px</output>
      </label>
      <button id="drawing-done" title="${t('Exit drawing (Esc)')}">${t('Done')}</button>
    </div>
    <div id="shape-grid" role="group" aria-label="${t('Shape library')}" ${expanded ? '' : 'hidden'}>
      ${Object.entries(DRAW_SHAPES).map(([name, label]) =>
        `<button data-draw-shape="${name}" title="${t(label)}" aria-label="${t(label)}" aria-pressed="${shape === name}">
          <span class="draw-symbol">${glyph(name)}</span></button>`).join('')}
    </div>
    <div class="drawing-tip">${t('Click to place or drag to size. Hold Shift for a square.')}</div>`;
    const field = id => panel.querySelector('#' + id);
    field('shape-choice').onclick = () => {
      const grid = field('shape-grid');
      grid.hidden = !grid.hidden;
      field('shape-choice').setAttribute('aria-expanded', String(!grid.hidden));
    };
    for (const button of panel.querySelectorAll('[data-draw-shape]')) {
      button.onclick = () => {
        shape = button.dataset.drawShape;
        renderControls();
        viewport.focus({ preventScroll: true });
      };
    }
    field('draw-color').oninput = event => { current().color = event.target.value; };
    field('draw-weight').oninput = event => {
      current().size = event.target.valueAsNumber;
      panel.querySelector('output').value = event.target.value + 'px';
    };
    field('drawing-done').onclick = close;
  }

  function onKey(event) {
    if (!active() || document.querySelector('dialog[open]')) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopImmediatePropagation();
      cancel();
      viewport.focus({ preventScroll: true });
      return;
    }
    if (gesture) {
      if (event.key !== 'Shift' && event.key !== 'Alt') event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    if (mode === 'shapes' && event.target === viewport && event.key === 'Enter') {
      event.preventDefault();
      event.stopImmediatePropagation();
      const bounds = viewport.getBoundingClientRect();
      begin({ clientX: bounds.left + bounds.width / 2, clientY: bounds.top + bounds.height / 2 });
      finish(true);
    }
    if (panel.contains(event.target)) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        document.getElementById(event.shiftKey ? 'redo' : 'undo').click();
      }
      event.stopImmediatePropagation();
    }
  }
  document.addEventListener('keydown', onKey, true);
  document.addEventListener('pointerdown', event => {
    if (!mode || viewport.contains(event.target) || panel.contains(event.target) ||
        event.target.closest('#draw-tool,#shapes-tool,#undo,#redo,.canvas-tools,#minimap')) return;
    cancel();
  }, true);
  window.addEventListener('blur', () => {
    tap = undefined;
    contacts.clear();
    discard();
    resetTouches();
  });

  // Touch navigation has its own pointer set. A Pencil can take over from a
  // tentative finger mark, and fingers never take capture away from a pen.
  const fingers = new Map();
  let pinch;
  function resetTouches() {
    for (const id of fingers.keys()) {
      if (viewport.hasPointerCapture(id)) viewport.releasePointerCapture(id);
    }
    fingers.clear();
    pinch = undefined;
  }
  function span() {
    const [a, b] = fingers.values();
    const rect = viewport.getBoundingClientRect();
    return { x: (a.clientX + b.clientX) / 2 - rect.left, y: (a.clientY + b.clientY) / 2 - rect.top,
      distance: Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)) };
  }
  function localPoint(event) {
    const previous = gesture.end?.force;
    const value = gesture.variable && event.pressure > 0 ? clamp(event.pressure, 0, 1) : previous ?? .5;
    return { x: event.clientX - gesture.bounds.left, y: event.clientY - gesture.bounds.top,
      force: Math.round(value * 255) / 255 };
  }
  function begin(event) {
    const bounds = viewport.getBoundingClientRect();
    const scale = getScale();
    const camera = getCamera();
    const origin = { x: -camera.x / scale, y: -camera.y / scale };
    const variant = mode === 'shapes' ? shape : brush;
    gesture = {
      pointerId: event.pointerId, pointerType: event.pointerType, bounds, scale, origin, ...current(),
      variant, stride: event.pointerType === 'pen' ? .65 : 1.5,
      shift: event.shiftKey || (mode === 'draw' && straight),
      variable: variant === 'pen' && event.pointerType === 'pen' && pressure,
    };
    gesture.end = gesture.first = localPoint(event);
    gesture.points = [gesture.first];
    gesture.hasForce = Math.abs(gesture.first.force - .5) > .005;
    if (variant === 'eraser') {
      gesture.targets = eraserTargets(viewport, getInk());
      gesture.erased = new Set();
      eraseAt(event);
    }
  }
  function eraseAt(event) {
    const { targets, erased, size, lastErase } = gesture;
    const point = { x: event.clientX, y: event.clientY };
    for (const target of targets) {
      if (erased.has(target.id) || !target.hit(lastErase ?? point, point, size / 2)) continue;
      erased.add(target.id);
      target.node.classList.add('erasing-ink');
    }
    gesture.lastErase = point;
  }
  function record(event, final = false) {
    const { points, stride } = gesture;
    const point = localPoint(event);
    gesture.end = point;
    gesture.shift = event.shiftKey || (mode === 'draw' && straight);
    gesture.alt = event.altKey;
    if (mode === 'shapes') return;
    if (gesture.erased) return eraseAt(event);
    const last = points.at(-1);
    if (Math.hypot(last.x - point.x, last.y - point.y) < (final ? .1 : stride)) return;
    if (points.length >= maxPoints) {
      gesture.points = points.filter((_, i) => i % 2 === 0);
      gesture.stride *= 1.5;
    }
    gesture.points.push(point);
    if (Math.abs(point.force - .5) > .005) gesture.hasForce = true;
  }
  function showEraser(x, y, size) {
    preview.hidden = false;
    preview.classList.add('eraser-tip');
    preview.style.cssText = `left:${x-size/2}px;top:${y-size/2}px;width:${size}px;height:${size}px`;
  }
  function hideHover() {
    if (!gesture && !preview.hidden) discard();
  }
  function refreshPreview() {
    pending = undefined;
    if (!gesture) return;
    preview.hidden = false;
    const { variant, color, size, points, first, end, shift } = gesture;
    const variable = gesture.variable && gesture.hasForce;
    if (gesture.erased) {
      showEraser(end.x, end.y, size);
    } else if (variant === 'lasso') {
      if (!preview.firstChild) {
        preview.style.cssText = 'inset:0';
        preview.innerHTML = '<svg width="100%" height="100%"><path fill="#6250e6" fill-opacity=".09" ' +
          'stroke="#5841e2" stroke-width="2" stroke-dasharray="6 4" stroke-linejoin="round"/></svg>';
      }
      preview.firstChild.firstChild.setAttribute('d', 'M' + points.map(xy).join(' L') + 'Z');
    } else if (mode === 'draw') {
      // Draw directly in screen coordinates. No SVG reparse, layout reads or
      // deck serialization while the pen moves, even with coalesced samples.
      if (!preview.firstChild || variable !== gesture.previewForce) {
        gesture.previewForce = variable;
        preview.style.cssText = 'inset:0';
        preview.innerHTML = `<svg width="100%" height="100%"><path fill="${variable ? color : 'none'}"
          stroke="${variable ? 'none' : color}" stroke-width="${size}" stroke-linecap="round"
          stroke-linejoin="round" opacity="${variant === 'marker' ? '.46' : '1'}"/></svg>`;
      }
      const samples = shift ? [first, end] : points;
      preview.firstChild.firstChild.setAttribute('d', variable ? nibPath(samples, size) : inkPath(samples));
    } else {
      const item = drawGeometry(gesture);
      preview.style.cssText = `left:${item.x}px;top:${item.y}px;width:${item.w}px;height:${item.h}px`;
      preview.innerHTML = drawingMarkup(item);
    }
  }
  function finish(commit) {
    if (!gesture) return;
    if (!commit) return discard();
    const { scale, origin, erased } = gesture;
    if (erased) {
      discard();
      if (erased.size) erase(erased);
      return;
    }
    if (gesture.variant === 'lasso') {
      const polygon = gesture.points.map(p => ({x: origin.x + p.x / scale, y: origin.y + p.y / scale}));
      discard();
      const items = selectInk(point => enclosed(point, polygon));
      if (items) {
        cancel();
        notify(items === 1 ? t('One stroke selected') : items + (' ' + t('strokes selected · Drag to move together')));
      } else notify(t('Circle unlocked ink in a single frame or on the canvas'));
      return;
    }
    const item = drawGeometry(gesture);
    item.x = rounded(origin.x + item.x / scale);
    item.y = rounded(origin.y + item.y / scale);
    item.w = rounded(item.w / scale);
    item.h = rounded(item.h / scale);
    item.strokeWidth = rounded(item.strokeWidth / scale);
    discard();
    if (mode === 'shapes') cancel();
    insert(item);
  }

  viewport.addEventListener('pointerdown', event => {
    if (!mode) return;
    hideHover();
    // Let the editor pan on Space+drag or right drag between strokes.
    if (!gesture && !fingers.size && (event.button !== 0 || viewport.classList.contains('pan-mode'))) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const id = event.pointerId;
    if (mode === 'draw' && event.pointerType === 'pen') {
      // Include a resting hand that arrived just before the pen.
      for (const id of contacts.keys()) contacts.set(id, true);
      if (gesture?.pointerType === 'touch') discard();
      resetTouches();
      detectPencil();
    }
    if (mode === 'draw' && event.pointerType === 'touch') {
      if (gesture && gesture.pointerType !== 'touch') return;
      viewport.setPointerCapture(id);
      fingers.set(id, event);
      if (fingers.size === 2) {
        // Keep capture of the first finger when cancelling its pending ink.
        discard(true);
        pinch = { ...span(), camera: { ...getCamera() } };
      }
      if (fingers.size > 1 || pencilOnly) return;
    }
    if (gesture || pinch || (!event.isPrimary && event.pointerType !== 'pen')) return;
    viewport.focus({ preventScroll: true });
    viewport.setPointerCapture(id);
    if (mode === 'shapes') {
      panel.querySelector('#shape-grid').hidden = true;
      panel.querySelector('#shape-choice').setAttribute('aria-expanded', 'false');
    }
    begin(event);
    refreshPreview();
  }, true);
  viewport.addEventListener('pointerleave', hideHover);
  viewport.addEventListener('pointermove', event => {
    // Hover-capable pens and mice can check the eraser footprint before
    // contact. A hover never runs the hit test or changes the presentation.
    if (!gesture && mode === 'draw' && brush === 'eraser' && !fingers.size &&
        !event.buttons && event.pointerType !== 'touch' && !viewport.classList.contains('pan-mode')) {
      const bounds = viewport.getBoundingClientRect();
      showEraser(event.clientX - bounds.left, event.clientY - bounds.top, settings.eraser.size);
      return;
    }
    if (fingers.has(event.pointerId)) {
      fingers.set(event.pointerId, event);
      if (pinch) {
        event.preventDefault();
        event.stopImmediatePropagation();
        navigate(pinch, span());
        return;
      }
    }
    if (!gesture || event.pointerId !== gesture.pointerId) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (mode === 'draw') {
      for (const sample of event.getCoalescedEvents?.() || []) record(sample);
    }
    record(event);
    pending ??= requestAnimationFrame(refreshPreview);
  }, true);
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    viewport.addEventListener(type, event => {
      if (fingers.delete(event.pointerId)) {
        pinch = fingers.size >= 2 ? { ...span(), camera: { ...getCamera() } } : undefined;
        event.stopImmediatePropagation();
      }
      if (!gesture || event.pointerId !== gesture.pointerId) return;
      event.stopImmediatePropagation();
      if (type === 'pointerup') record(event, true);
      finish(type === 'pointerup');
    }, true);
  }
  viewport.addEventListener('wheel', event => {
    if (!gesture && !pinch) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, { capture: true, passive: false });
  return { active, cancel, open };
}

// Measure in viewport pixels while dragging. Convert once on commit so the
// preview and stored stroke behave the same across zoom levels.
function drawGeometry({ variant, color, size, first, end, points, shift, alt, variable }) {
  const item = { variant, color, strokeWidth: size };
  if (!isBrush(variant)) {
    const dx = end.x - first.x;
    const dy = end.y - first.y;
    if (Math.hypot(dx, dy) < 4) {
      const wide = ['bubble', 'cloud', 'banner', 'bidirectional'].includes(variant);
      item.w = wide && !shift ? 150 : 108;
      item.h = 108;
      item.x = first.x - item.w / 2;
      item.y = first.y - item.h / 2;
    } else {
      const side = Math.max(Math.abs(dx), Math.abs(dy));
      const w = Math.max(2, shift ? side : Math.abs(dx));
      const h = Math.max(2, shift ? side : Math.abs(dy));
      item.w = alt ? 2 * w : w;
      item.h = alt ? 2 * h : h;
      item.x = first.x - (alt || dx < 0 ? w : 0);
      item.y = first.y - (alt || dy < 0 ? h : 0);
    }
    return item;
  }
  const samples = shift ? [first, end] : points;
  let left = first.x, top = first.y, right = first.x, bottom = first.y;
  for (const p of samples) {
    left = Math.min(left, p.x);
    top = Math.min(top, p.y);
    right = Math.max(right, p.x);
    bottom = Math.max(bottom, p.y);
  }
  const w = right - left, h = bottom - top;
  item.x = left - size / 2;
  item.y = top - size / 2;
  item.w = w + size;
  item.h = h + size;
  if (variable && samples.some(p => Math.abs(p.force - .5) > .005)) {
    item.pressure = samples.map(p => Math.round(p.force * 255).toString(16).padStart(2, '0')).join('');
  }
  item.ink = samples.map(p =>
    (w ? rounded(100 * (p.x - left) / w) : 50) + ',' +
    (h ? rounded(100 * (p.y - top) / h) : 50)).join(' ');
  return item;
}
