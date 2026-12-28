import { clipPicture } from '../canvas/photo.js';

// Export only the painted public stop. The editable project and private notes
// never enter this module. CSS pixels at 96 dpi map 1280 × 720 to LAYOUT_WIDE.
const inch = px => px / 96;
const point = px => px * .75;
const clean = value => String(value).replace(/[^\t\n\r\x20-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '');
const drawings = new Map([
  ['star', 'star5'], ['triangle', 'triangle'], ['diamond', 'diamond'], ['heart', 'heart'],
  ['hexagon', 'hexagon'], ['chevron', 'chevron'], ['octagon', 'octagon'], ['pentagon', 'pentagon'],
  ['parallelogram', 'parallelogram'], ['trapezoid', 'trapezoid'], ['plus', 'plus'],
  ['bidirectional', 'leftRightArrow'], ['ring', 'donut'], ['bolt', 'lightningBolt'],
]);

function color(rgb) {
  const channels = rgb.match(/\d+/g);
  return channels.slice(0, 3).map(n => (+n).toString(16).padStart(2, '0')).join('').toUpperCase();
}

function overlaps(a, b) {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

function inside(rect, clip, radius = 0) {
  const dx = Math.min(rect.left - clip.left, clip.right - rect.right);
  const dy = Math.min(rect.top - clip.top, clip.bottom - rect.bottom);
  if (dx < -.1 || dy < -.1) return false;
  return Math.hypot(Math.max(0, radius - dx), Math.max(0, radius - dy)) <= radius + .1;
}

function textBox(node, css, scale, box, transparency) {
  const size = parseFloat(css.fontSize);
  const fontSize = point(size * scale);
  // Keep ellipses and overflow in the background. Never put clipped text
  // into a text box that could disclose the rest when resized in PowerPoint.
  if (fontSize < 1 || fontSize > 400 || node.scrollWidth > node.clientWidth + 1 ||
      node.scrollHeight > node.clientHeight + Math.max(2, size * .2)) return;
  const face = css.fontFamily.split(',')[0].replace(/["']/g, '').trim();
  const fontFace = ['Arial', 'Georgia', 'Courier New', 'Verdana', 'Times New Roman', 'Trebuchet MS'].includes(face)
    ? face : 'Arial';
  const runs = [];
  for (const part of node.childNodes) {
    const style = part.nodeType === Node.ELEMENT_NODE ? getComputedStyle(part) : css;
    const text = clean(part.textContent);
    if (!text) continue;
    runs.push({ text: css.textTransform === 'uppercase' ? text.toUpperCase() : text, options: {
      bold: Number(style.fontWeight) >= 600,
      italic: style.fontStyle === 'italic',
      underline: [css, style].some(s => s.textDecorationLine.includes('underline')) ? 'sng' : undefined,
      color: color(style.color), transparency,
    } });
  }
  if (!runs.some(run => run.text.trim())) return;
  // getComputedStyle returns a live declaration. Read every property now,
  // before removing the native objects from the raster background.
  const options = {
    ...box, margin: 0, fontFace, fontSize, fit: 'shrink',
    charSpacing: point((parseFloat(css.letterSpacing) || 0) * scale),
    lineSpacing: point(parseFloat(css.lineHeight) * scale),
    paraSpaceBefore: 0, paraSpaceAfter: 0,
    align: ['right', 'center'].includes(css.textAlign) ? css.textAlign :
      css.textAlign === 'start' && css.direction === 'rtl' ? 'right' : 'left',
    ...(css.direction === 'rtl' ? {rtlMode:true} : {}),
    valign: css.alignContent === 'center' ? 'middle' : css.alignContent === 'end' ? 'bottom' : 'top',
  };
  const add = slide => slide.addText(runs, options);
  if (face !== fontFace) add.fontChange = face + ' → ' + fontFace;
  return add;
}

function picture(img, box, transparency) {
  if (!img?.naturalWidth || !/^data:image\/(?:png|jpeg|webp|gif);base64,/i.test(img.src)) return;
  // Bake just the displayed crop into an independently movable picture.
  // This avoids exporting omitted pixels, metadata, or the original URL.
  const css = getComputedStyle(img);
  const w = box.w * 96, h = box.h * 96;
  const [u, v] = css.objectPosition.split(' ').map(value => parseFloat(value) / 100);
  const zoom = new DOMMatrixReadOnly(css.transform === 'none' ? undefined : css.transform).a;
  const fit = css.objectFit === 'cover' ? Math.max : Math.min;
  const scale = fit(w / img.naturalWidth, h / img.naturalHeight) * zoom;
  const dw = css.objectFit === 'fill' ? w : img.naturalWidth * scale;
  const dh = css.objectFit === 'fill' ? h : img.naturalHeight * scale;
  const mask = img.parentElement.dataset.photoMask;
  const [sx, sy = sx] = getComputedStyle(img.parentElement).scale.split(' ').map(Number);
  const density = Math.min(1.5, Math.sqrt(1000000 / (w * h)));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w * density));
  canvas.height = Math.max(1, Math.round(h * density));
  const ctx = canvas.getContext('2d');
  ctx.scale(canvas.width / w, canvas.height / h);
  if (css.filter !== 'none') {
    // Older engines leave filtered images in the public slide raster.
    if (!('filter' in ctx)) return;
    ctx.filter = css.filter;
  }
  if (mask === 'round' && !ctx.roundRect) return;
  clipPicture(ctx, mask, w, h);
  ctx.translate(sx < 0 ? w : 0, sy < 0 ? h : 0);
  ctx.scale(sx < 0 ? -1 : 1, sy < 0 ? -1 : 1);
  ctx.translate(u * w, v * h);
  ctx.drawImage(img, -u * dw, -v * dh, dw, dh);
  const data = canvas.toDataURL('image/png');
  const altText = clean(img.alt) || 'Orbit picture';
  canvas.width = canvas.height = 0;
  return slide => slide.addImage({ ...box, data, altText, transparency });
}

function shape(node, css, scale, box, transparency) {
  const classes = node.classList;
  const line = { type: 'none' };
  let type, ink;
  if (classes.contains('item-drawing')) {
    type = drawings.get(node.dataset.variant);
    const path = node.querySelector('path');
    if (!type || !path) return;
    ink = path.getAttribute('fill').slice(1);
    const width = point(Number(path.getAttribute('stroke-width')) * scale);
    if (width > 0) Object.assign(line, { type: 'solid', color: path.getAttribute('stroke').slice(1), width, transparency });
  } else if (classes.contains('item-arrow')) {
    type = node.dataset.direction + 'Arrow';
    ink = color(getComputedStyle(node, '::before').backgroundColor);
  } else if (classes.contains('item-line')) {
    const stroke = { color: color(css.backgroundColor), width: box.h * 72, transparency };
    return slide => slide.addShape('line', { ...box, y: box.y + box.h / 2, h: 0, line: stroke });
  } else if (classes.contains('item-shape') || classes.contains('item-circle')) {
    type = classes.contains('item-circle') ? 'ellipse' : 'roundRect';
    ink = color(css.backgroundColor);
    if (type === 'roundRect') box.rectRadius = Math.min(box.w / 2, box.h / 2, inch(8 * scale));
  } else return;
  return slide => slide.addShape(type, { ...box, fill: { color: ink, transparency }, line });
}

function nativeObject(node, rect, css, scale, viewport) {
  const width = parseFloat(css.width) * scale, height = parseFloat(css.height) * scale;
  const matrix = new DOMMatrixReadOnly(css.transform === 'none' ? undefined : css.transform);
  const box = {
    x: inch(rect.left - viewport.left + (rect.width - width) / 2),
    y: inch(rect.top - viewport.top + (rect.height - height) / 2),
    w: inch(width), h: inch(height), rotate: Math.atan2(matrix.b, matrix.a) * 180 / Math.PI,
  };
  const transparency = Math.round((1 - Number(css.opacity)) * 100);
  if (node.matches('.frame-kicker,.frame-title,.frame-subtitle,.item-text')) {
    return textBox(node, css, scale, box, transparency);
  }
  if (node.classList.contains('item-image')) return picture(node.querySelector('img'), box, transparency);
  return shape(node, css, scale, box, transparency);
}

function extract(stage, rows, fixed) {
  const viewport = stage.getBoundingClientRect();
  const world = stage.querySelector('.world');
  const scale = new DOMMatrixReadOnly(getComputedStyle(world).transform).a;
  const frames = [...world.querySelectorAll('.frame.is-current')];
  const z = node => Number(getComputedStyle(node).zIndex) || 0;
  frames.sort((a, b) => z(a) - z(b));
  const native = [], raster = [], memberships = new Map();
  // Walk top to bottom. If a complex element covers part of an object below
  // it, keep both in the same raster layer so their paint order never flips.
  for (const frame of frames.reverse().concat([...world.querySelectorAll('.frame:not(.is-current)')])) {
    const context = !frame.classList.contains('is-current');
    if (context && (getComputedStyle(frame).display === 'none' || !Number(getComputedStyle(frame).opacity))) continue;
    const clipped = !frame.classList.contains('free-layer');
    const content = frame.querySelector('.frame-content');
    const clip = content.getBoundingClientRect();
    const radius = parseFloat(getComputedStyle(content).borderRadius) * scale;
    if (clipped && !overlaps(clip, viewport)) continue;
    const art = content.querySelector('.frame-art');
    if (art && overlaps(art.getBoundingClientRect(), viewport)) {
      rows.push({ label: (rows.length + 1) + '. Illustration', status: 'fixed', reason: 'Rendered in background.' });
    }
    const nodes = content.querySelectorAll('.frame-kicker,.frame-title,.frame-subtitle,.frame-item');
    for (const node of [...nodes].reverse()) {
      const rect = node.getBoundingClientRect();
      const css = getComputedStyle(node);
      if (!rect.width || !rect.height || !Number(css.opacity) || !overlaps(rect, viewport) ||
          (clipped && !overlaps(rect, clip))) continue;
      const text = node.matches('.frame-kicker,.frame-title,.frame-subtitle,.item-text');
      if (text && !node.textContent.trim()) continue;
      const kind = [...node.classList].find(name => /^item-|^frame-(kicker|title|subtitle)$/.test(name))?.split('-')[1] || 'object';
      const label = (rows.length + 1) + '. ' + kind + (text ? ' · ' + node.textContent.trim().slice(0, 40) : '');
      const cut = !inside(rect, viewport) || (clipped && !inside(rect, clip, radius));
      const covered = raster.some(other => overlaps(other, rect));
      const add = !context && !fixed && !cut && !covered && nativeObject(node, rect, css, scale, viewport);
      const group = node.dataset.groupId;
      if (group) {
        if (!memberships.has(group)) memberships.set(group, []);
        memberships.get(group).push(rows.length + 1);
      }
      if (add) {
        native.push({ node, add, rect });
        rows.push({ label, status: add.fontChange ? 'font' : 'editable',
          reason: add.fontChange || (kind === 'image' ? 'Movable picture with crop applied.' : '') });
      } else {
        raster.push(rect);
        const missing = kind === 'image' && !node.querySelector('img') || kind === 'audio';
        rows.push({ label, status: missing ? 'omitted' : 'fixed',
          reason: missing ? 'No renderable image or audio playback.' : kind === 'video' ? 'Still only. Playback omitted.' :
            fixed ? 'Full-slide picture.' : context ? 'Surrounding frame.' : cut ? 'Clipped to the view.' : covered ? 'Preserves layer order.' :
            text ? 'Text exceeds its box or supported size.' : 'Rendered as part of the background.' });
      }
      if (node.dataset.link || node.dataset.jumpId) rows.at(-1).reason += ' Link omitted.';
    }
    if (clipped) raster.push(frame.getBoundingClientRect());
  }
  native.reverse();
  const groups = groupsFor(native);
  for (const [id, members] of memberships) {
    const preserved = groups.some(({ start, end }) =>
      native[start].node.dataset.groupId === id && end - start === members.length);
    rows.push({ label: (rows.length + 1) + '. Group · objects ' + members.join(', '),
      status: fixed ? 'fixed' : preserved ? 'editable' : 'omitted',
      reason: fixed ? 'Full-slide picture.' : preserved ? '' : 'Group structure changed. Check individual members.' });
  }
  return { native, groups };
}

// A group may contain only adjacent layers. Combining separated objects
// would move them above or below unrelated artwork.
function groupsFor(objects) {
  const groups = [];
  for (let start = 0; start < objects.length; start++) {
    const node = objects[start].node;
    const id = node.dataset.groupId;
    if (!id) continue;
    let end = start + 1;
    while (objects[end]?.node.dataset.groupId === id && objects[end].node.parentNode === node.parentNode) end++;
    if (end === start + 1) continue;
    const rects = objects.slice(start, end).map(item => item.rect);
    const left = Math.min(...rects.map(r => r.left)), top = Math.min(...rects.map(r => r.top));
    const right = Math.max(...rects.map(r => r.right)), bottom = Math.max(...rects.map(r => r.bottom));
    const emu = px => Math.round(px * 9525);
    groups.push({ start, end, off: { x: emu(left), y: emu(top) },
      ext: { cx: emu(right - left), cy: emu(bottom - top) } });
    start = end - 1;
  }
  return groups;
}

function groupObjects(xml, groups) {
  const tree = xml.getElementsByTagNameNS('*', 'spTree')[0];
  const layers = [...tree.children].filter(child => ['sp', 'pic'].includes(child.localName));
  const make = (parent, name, attrs = {}) => {
    const el = xml.createElementNS(xml.documentElement.lookupNamespaceURI(name[0]), name);
    for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
    return parent.appendChild(el);
  };
  let id = layers.length + 2;
  for (const { start, end, off, ext } of groups) {
    const group = make(tree, 'p:grpSp');
    tree.insertBefore(group, layers[start]);
    const nv = make(group, 'p:nvGrpSpPr');
    make(nv, 'p:cNvPr', { id, name: 'Group ' + id++ });
    make(nv, 'p:cNvGrpSpPr');
    make(nv, 'p:nvPr');
    const transform = make(make(group, 'p:grpSpPr'), 'a:xfrm');
    // Same child and parent coordinates give an identity transform.
    make(transform, 'a:off', off);
    make(transform, 'a:ext', ext);
    make(transform, 'a:chOff', off);
    make(transform, 'a:chExt', ext);
    group.append(...layers.slice(start, end));
  }
}

async function writeDeck(deck, groups) {
  // PptxGenJS 4 emits a:pPr before every styled run. DrawingML permits
  // only one paragraph-properties element, before the first run.
  const zip = await window.JSZip.loadAsync(await deck.write({ outputType: 'arraybuffer' }));
  for (let i = 1; i <= groups.length; i++) {
    const path = 'ppt/slides/slide' + i + '.xml';
    const xml = new DOMParser().parseFromString(await zip.file(path).async('string'), 'application/xml');
    if (xml.querySelector('parsererror')) throw new Error('Cannot encode text on slide ' + i + '.');
    let changed = false;
    for (const paragraph of xml.getElementsByTagNameNS('*', 'p')) {
      for (const props of [...paragraph.getElementsByTagNameNS('*', 'pPr')].slice(1)) {
        props.remove();
        changed = true;
      }
    }
    if (groups[i - 1].length) groupObjects(xml, groups[i - 1]);
    if (changed || groups[i - 1].length) zip.file(path, new XMLSerializer().serializeToString(xml));
  }
  return zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' });
}

// Measure the same public stage used to generate the file. The report never
// receives anything from the project or private speaker view.
async function measure(source, fixed, consume) {
  const stage = document.createElement('div');
  stage.className = source.className;
  stage.inert = true;
  stage.style.cssText = `position:fixed;inset:0 auto auto 0;width:${source.width}px;height:${source.height}px;opacity:0;pointer-events:none`;
  const viewport = document.createElement('div');
  viewport.className = 'viewport';
  const template = document.createElement('template');
  template.innerHTML = clean(source.html);
  for (const img of template.content.querySelectorAll('img')) {
    if (!img.getAttribute('src')?.startsWith('data:image/')) img.remove();
  }
  viewport.append(template.content);
  stage.append(viewport);
  document.body.append(stage);
  try {
    await document.fonts.ready;
    await Promise.all([...viewport.querySelectorAll('img')].map(img => img.decode().catch(() => img.remove())));
    const rows = [];
    const { native, groups } = extract(stage, rows, fixed);
    if (!rows.length) rows.push({ label: 'Slide background', status: 'fixed' });
    await consume?.(viewport, native, groups);
    return rows;
  } finally {
    stage.remove();
  }
}

export function fixedSlideReport(source) {
  return measure(source, true);
}

export async function editableSlides(deck, slides, snapshot, { reports = [], fixedSlides = [] } = {}) {
  const groups = [];
  for (const source of slides) {
    const index = groups.length;
    const rows = await measure(source, fixedSlides[index], async (viewport, objects, membership) => {
      groups.push(membership);
      for (const { node } of objects) node.remove();
      const slide = deck.addSlide();
      slide.background = { data: await snapshot({ ...source, html: viewport.innerHTML }) };
      for (const { add } of objects) add(slide);
    });
    reports.push({ number: index + 1, rows });
  }
  return writeDeck(deck, groups);
}
