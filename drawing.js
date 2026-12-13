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
  if (brush) result.ink = validInk(properties.ink) ? properties.ink : '50,50';
  return result;
}

function inkPath(ink, x, y) {
  const points = ink.split(' ').map(pair => {
    const [u, v] = pair.split(',');
    return [x(Number(u)), y(Number(v))];
  });
  const first = points[0];
  if (points.length === 1) return 'M' + first + ' l0,0';
  // Quadratics meet at successive midpoints. Both endpoints stay under the nib.
  let path = 'M' + first;
  for (let i = 1; i < points.length - 1; i++) {
    const [ax, ay] = points[i];
    const [bx, by] = points[i + 1];
    path += ' Q' + points[i] + ' ' + rounded((ax + bx) / 2) + ',' + rounded((ay + by) / 2);
  }
  return path + ' L' + points.at(-1);
}

export function drawingMarkup(item) {
  const { variant, ink, strokeWidth, strokeColor } = normalizeDrawing(item);
  const brush = isBrush(variant);
  const w = Number.isFinite(item.w) ? clamp(item.w, .1, 100000) : 100;
  const h = Number.isFinite(item.h) ? clamp(item.h, .1, 100000) : 100;
  const color = hex(item.color, '#624ae3');
  const width = Math.min(strokeWidth, w, h);
  const x = u => rounded(width / 2 + u * (w - width) / 100);
  const y = v => rounded(width / 2 + v * (h - width) / 100);
  const path = brush ? inkPath(ink, x, y) :
    symbols[variant][1].replace(/(-?\d+),(-?\d+)/g, (_, u, v) => x(u) + ',' + y(v));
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
  controls.innerHTML = `<label class="field-label"><span>${brush ? 'Brush' : 'Shape'}</span>
    <select id="drawing-variant">${Object.entries(brush ? brushes : DRAW_SHAPES).map(([name, label]) =>
      `<option value="${name}"${name === item.variant ? ' selected' : ''}>${label}</option>`).join('')}</select>
    </label><div class="geometry-grid"><label class="field-label"><span>${brush ? 'Weight' : 'Outline'} (px)</span>
    <input id="drawing-weight" type="number" step="any" min="${brush ? .1 : 0}" max="4096" value="${item.strokeWidth}">
    </label>${brush ? '' : `<label class="field-label"><span>Outline color</span>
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

export function setupDrawing({ viewport, worldPoint, getCamera, getScale, setTool, insert }) {
  const drawButton = document.getElementById('draw-tool');
  const shapesButton = document.getElementById('shapes-tool');
  if (!viewport.hasAttribute('tabindex')) viewport.tabIndex = -1;
  const panel = document.createElement('section');
  panel.id = 'drawing-controls';
  panel.hidden = true;
  panel.setAttribute('aria-label', 'Drawing controls');
  viewport.parentElement.append(panel);
  const preview = document.createElement('div');
  preview.className = 'drawing-preview';
  preview.hidden = true;
  viewport.append(preview);
  const settings = {
    pen: { color: '#302854', size: 4 },
    marker: { color: '#ffcb35', size: 18 },
    shapes: { color: '#624ae3', size: 0 },
  };
  let mode, gesture, pending;
  let shape = 'star', brush = 'pen';
  const active = () => Boolean(mode);
  const current = () => settings[mode === 'shapes' ? mode : brush];

  function discard() {
    cancelAnimationFrame(pending);
    pending = undefined;
    preview.hidden = true;
    preview.replaceChildren();
    if (!gesture) return;
    const { pointerId } = gesture;
    gesture = undefined;
    if (viewport.hasPointerCapture(pointerId)) viewport.releasePointerCapture(pointerId);
  }
  function cancel() {
    if (!mode) return;
    discard();
    mode = undefined;
    panel.hidden = true;
    panel.replaceChildren();
    viewport.classList.remove('drawing-active');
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

  function renderControls(expanded = false) {
    const shapes = mode === 'shapes';
    const { color, size } = current();
    const glyph = name => drawingMarkup({ variant: name, w: 36, h: 36, color: '#5844c8' });
    const nib = '<svg class="icon" aria-hidden="true"><use href="#i-draw"/></svg>';
    const marker = '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="M11 17 7 13 16 4l4 4zM7 13l-3 5h5l2-1M3 21h17"/></svg>';
    const picker = shapes
      ? `<button id="shape-choice" aria-expanded="${expanded}" aria-controls="shape-grid" title="Choose a shape">
          <span class="draw-symbol">${glyph(shape)}</span>${DRAW_SHAPES[shape]}
          <svg class="icon" aria-hidden="true"><use href="#i-chevron-down"/></svg></button>`
      : `<button id="draw-pen" aria-pressed="${brush === 'pen'}" title="Pen" aria-label="Pen">${nib}<span>Pen</span></button>
         <button id="draw-marker" aria-pressed="${brush === 'marker'}" title="Highlighter" aria-label="Highlighter">${marker}<span>Highlight</span></button>`;
    panel.innerHTML = `<div class="drawing-row">
      <div class="drawing-choices">${picker}</div>
      <label class="drawing-color" title="${shapes ? 'Fill' : 'Ink'} color">
        <input type="color" id="draw-color" value="${color}" aria-label="${shapes ? 'Fill' : 'Ink'} color">
      </label>
      <label class="drawing-thickness" title="${shapes ? 'Outline width' : 'Brush size'}">
        <input type="range" id="draw-weight" min="${shapes ? 0 : 1}" max="${shapes ? 16 : 32}" value="${size}"
          aria-label="${shapes ? 'Outline width' : 'Brush size'}">
        <output for="draw-weight">${size}px</output>
      </label>
      <button id="drawing-done" title="Exit drawing (Esc)">Done</button>
    </div>
    ${shapes ? `<div id="shape-grid" role="group" aria-label="Shape library" ${expanded ? '' : 'hidden'}>
      ${Object.entries(DRAW_SHAPES).map(([name, label]) =>
        `<button data-draw-shape="${name}" title="${label}" aria-label="${label}" aria-pressed="${shape === name}">
          <span class="draw-symbol">${glyph(name)}</span></button>`).join('')}
    </div>` : ''}
    <div class="drawing-tip">${shapes ? 'Click to place or drag to size. Hold Shift for a square.' :
      'Drag to draw. Hold Shift for a straight line.'}</div>`;
    const field = id => panel.querySelector('#' + id);
    if (shapes) {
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
    } else {
      for (const name of Object.keys(brushes)) {
        field('draw-' + name).onclick = () => {
          brush = name;
          renderControls();
          field('draw-' + name).focus({ preventScroll: true });
        };
      }
    }
    field('draw-color').oninput = event => { current().color = event.target.value; };
    field('draw-weight').oninput = event => {
      current().size = event.target.valueAsNumber;
      panel.querySelector('output').value = event.target.value + 'px';
    };
    field('drawing-done').onclick = () => {
      cancel();
      viewport.focus({ preventScroll: true });
    };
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
    if (panel.contains(event.target)) event.stopImmediatePropagation();
  }
  document.addEventListener('keydown', onKey, true);
  document.addEventListener('pointerdown', event => {
    if (!mode || viewport.contains(event.target) || panel.contains(event.target) ||
        event.target.closest('#draw-tool,#shapes-tool,#undo,#redo,.canvas-tools,#minimap')) return;
    cancel();
  }, true);
  window.addEventListener('blur', discard);

  function localPoint(event) {
    return { x: event.clientX - gesture.bounds.left, y: event.clientY - gesture.bounds.top };
  }
  function begin(event) {
    const bounds = viewport.getBoundingClientRect();
    const scale = getScale();
    const camera = getCamera?.();
    const origin = camera ? { x: -camera.x / scale, y: -camera.y / scale }
      : worldPoint({ clientX: bounds.left, clientY: bounds.top });
    gesture = {
      pointerId: event.pointerId, bounds, scale, origin, ...current(),
      variant: mode === 'shapes' ? shape : brush, stride: 1.5,
    };
    const first = localPoint(event);
    gesture.points = [first];
    gesture.end = first;
    gesture.first = first;
  }
  function record(event, final = false) {
    const { points, stride } = gesture;
    const point = localPoint(event);
    gesture.end = point;
    gesture.shift = event.shiftKey;
    gesture.alt = event.altKey;
    if (mode === 'shapes') return;
    const last = points.at(-1);
    if (Math.hypot(last.x - point.x, last.y - point.y) < (final ? .1 : stride)) return;
    if (points.length >= maxPoints) {
      gesture.points = points.filter((_, i) => i % 2 === 0);
      gesture.stride *= 1.5;
    }
    gesture.points.push(point);
  }
  function refreshPreview() {
    pending = undefined;
    if (!gesture) return;
    const item = drawGeometry(gesture);
    preview.hidden = false;
    preview.style.cssText = `left:${item.x}px;top:${item.y}px;width:${item.w}px;height:${item.h}px`;
    preview.innerHTML = drawingMarkup(item);
  }
  function finish(commit) {
    if (!gesture) return;
    if (!commit) return discard();
    const { scale, origin } = gesture;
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
    if (!gesture && event.button !== 0) return; // Right-drag can still pan.
    event.preventDefault();
    event.stopImmediatePropagation();
    if (gesture || !event.isPrimary) return;
    viewport.focus({ preventScroll: true });
    viewport.setPointerCapture(event.pointerId);
    if (mode === 'shapes') {
      panel.querySelector('#shape-grid').hidden = true;
      panel.querySelector('#shape-choice').setAttribute('aria-expanded', 'false');
    }
    begin(event);
    refreshPreview();
  }, true);
  viewport.addEventListener('pointermove', event => {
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
      if (!gesture || event.pointerId !== gesture.pointerId) return;
      event.stopImmediatePropagation();
      if (type === 'pointerup') record(event, true);
      finish(type === 'pointerup');
    }, true);
  }
  viewport.addEventListener('wheel', event => {
    if (!gesture) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, { capture: true, passive: false });
  return { active, cancel, open };
}

// Measure in viewport pixels while dragging. Convert once on commit so the
// preview and stored stroke behave the same across zoom levels.
function drawGeometry({ variant, color, size, first, end, points, shift, alt }) {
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
  item.ink = samples.map(p =>
    (w ? rounded(100 * (p.x - left) / w) : 50) + ',' +
    (h ? rounded(100 * (p.y - top) / h) : 50)).join(' ');
  return item;
}
