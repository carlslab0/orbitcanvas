import { t } from '../i18n/index.js';
// Only presentation XML and embedded raster images are read. Relationship
// targets are archive keys, never requests for files or external resources.
import { showConversions } from './conversion.js';
import { FONT_FAMILIES, makeId, newItem } from '../core/model.js';
import { loadVendor } from '../export/exports.js';
import { selectedPages, ensureSize } from '../canvas/media.js';

const MiB = 1024 * 1024;
const all = (node, tag) => Array.from(node?.getElementsByTagNameNS('*', tag) ?? []);
const first = (node, tag) => node?.getElementsByTagNameNS('*', tag)[0];
const attr = (node, key) => node?.getAttribute(key);
const child = (node, tag) => Array.from(node?.children ?? []).find(n => n.localName === tag);
const prop = (nodes, key) => nodes.map(n => attr(n, key)).find(v => v != null);
const yes = value => value === '1' || value === 'true';
const invalid = () => new Error('Choose an unlocked .pptx file with readable slides.');
const variants = new Map([['triangle', 'triangle'], ['diamond', 'diamond'], ['star5', 'star'],
  ['hexagon', 'hexagon'], ['chevron', 'chevron'], ['heart', 'heart']]);

// Scheme names such as tx1 and bg1 resolve through the slide's color map.
// The theme itself may specify a system color with a portable RGB fallback.
function colorReader(theme, layers) {
  const aliases = new Map([['tx1', 'dk1'], ['tx2', 'dk2'], ['bg1', 'lt1'], ['bg2', 'lt2']]);
  const palette = new Map([['dk1', '000000'], ['lt1', 'ffffff']]);
  const rgb = node => attr(child(node, 'srgbClr'), 'val') || attr(child(node, 'sysClr'), 'lastClr');
  for (const slot of first(theme, 'clrScheme')?.children ?? []) palette.set(slot.localName, rgb(slot));
  for (const { doc } of layers) {
    const map = first(doc, 'overrideClrMapping') || first(doc, 'clrMap');
    for (const a of map?.attributes ?? []) aliases.set(a.localName, a.value);
  }
  return node => {
    const fill = child(node, 'solidFill') || node;
    const scheme = child(fill, 'schemeClr');
    const key = attr(scheme, 'val');
    const value = rgb(fill) || palette.get(aliases.get(key) || key);
    if (!/^[\da-f]{6}$/i.test(value)) return;
    const channels = value.match(/../g).map(hex => parseInt(hex, 16));
    for (const transform of (scheme || child(fill, 'srgbClr'))?.children ?? []) {
      const factor = Number(attr(transform, 'val')) / 1e5;
      if (!Number.isFinite(factor)) continue;
      const name = transform.localName;
      for (let i = 0; i < 3; i++) {
        if (name === 'shade' || name === 'lumMod') channels[i] *= factor;
        if (name === 'lumOff') channels[i] += 255 * factor;
        if (name === 'tint') channels[i] = 255 - (255 - channels[i]) * factor;
      }
    }
    return '#' + channels.map(n => Math.min(255, Math.max(0, Math.round(n))).toString(16).padStart(2, '0')).join('');
  };
}

// Keep transforms in the original EMU coordinate space until each leaf. Orbit
// can represent position, rotation and size, but not skew from nonuniform groups.
function placement(parent, xfrm, group = false) {
  const off = child(xfrm, 'off'), ext = child(xfrm, 'ext');
  if (!off || !ext) return group ? parent : null;
  const width = Number(attr(ext, 'cx')), height = Number(attr(ext, 'cy'));
  const matrix = parent.translate(Number(attr(off, 'x')) + width / 2, Number(attr(off, 'y')) + height / 2)
    .rotate(Number(attr(xfrm, 'rot')) / 60000)
    .scale(yes(attr(xfrm, 'flipH')) ? -1 : 1, yes(attr(xfrm, 'flipV')) ? -1 : 1);
  if (group) {
    const origin = child(xfrm, 'chOff'), size = child(xfrm, 'chExt');
    const cw = Number(attr(size, 'cx')) || width, ch = Number(attr(size, 'cy')) || height;
    return matrix.scale(width / cw || 1, height / ch || 1)
      .translate(-Number(attr(origin, 'x')) - cw / 2, -Number(attr(origin, 'y')) - ch / 2);
  }
  const { a, b, c, d, e, f } = matrix;
  const scale = Math.hypot(c, d);
  const w = Math.max(1, Math.round(width * Math.hypot(a, b))), h = Math.max(1, Math.round(height * scale));
  const flipX = a * d < b * c && a < 0;
  const flipY = a * d < b * c && !flipX;
  const rotation = Math.atan2(flipX ? -b : b, flipX ? -a : a) * 180 / Math.PI;
  const box = { x: Math.round(e - w / 2), y: Math.round(f - h / 2), w, h, rotation, flipX, flipY };
  return { box, scale, dx: a * width + c * height, dy: b * width + d * height };
}

function placeholders(doc) {
  const byIndex = new Map(), byType = new Map();
  for (const node of first(doc, 'spTree')?.children ?? []) {
    const ph = first(node, 'ph');
    if (!ph) continue;
    byIndex.set(attr(ph, 'idx') || '0', node);
    byType.set(attr(ph, 'type') || 'obj', node);
  }
  return { byIndex, byType };
}

// PowerPoint styles cascade from a run through its paragraph, placeholder
// and master. Keep per-word emphasis. A single Orbit box shares its font size.
function textStyle(body, sources, master, kind, heading, scale, color, theme) {
  const family = heading ? 'titleStyle' : kind ? 'bodyStyle' : 'otherStyle';
  const lists = sources.map(n => first(n, 'lstStyle')).concat(first(master, family));
  const fontRef = first(sources[0], 'fontRef');
  const anchor = prop(sources.map(node => first(node, 'bodyPr')), 'anchor');
  let text = '', align, fontSize, fontFamily;
  const runs = [], fonts = new Set();
  for (const p of body.children) {
    if (p.localName !== 'p') continue;
    const props = child(p, 'pPr');
    const level = Number(attr(props, 'lvl')) || 0;
    const styles = [props, ...lists.map(list => child(list, 'lvl' + (level + 1) + 'pPr'))];
    const defaults = styles.slice(0, -1).map(style => child(style, 'defRPr'));
    defaults.push(fontRef, child(styles.at(-1), 'defRPr'));
    align ??= prop(styles.slice(0, -1), 'algn') || (anchor === 'ctr' && fontRef ? 'ctr' : attr(styles.at(-1), 'algn'));
    if (text) text += '\n';
    const bullet = styles.find(style => child(style, 'buNone') || child(style, 'buChar') || child(style, 'buAutoNum'));
    if (bullet && !child(bullet, 'buNone')) text += '  '.repeat(Math.max(0, Math.min(8, level))) + '• ';
    for (const run of p.children) {
      if (run.localName === 'br') { text += '\n'; continue; }
      const content = child(run, 't')?.textContent;
      if (!content) continue;
      const chain = [child(run, 'rPr'), ...defaults];
      fontSize ||= Math.round(Number(prop(chain, 'sz')) * 127 * scale);
      let face = prop(chain.map(n => child(n, 'latin')), 'typeface');
      const family = face === '+mj-lt' ? 'major' : face === '+mn-lt' ? 'minor' : !face && attr(fontRef, 'idx');
      if (['major', 'minor'].includes(family)) face = attr(child(first(theme, family + 'Font'), 'latin'), 'typeface') || face;
      if (face) {
        face = FONT_FAMILIES.find(font => font.toLowerCase() === face.toLowerCase()) || face.slice(0, 80);
        fonts.add(face);
        fontFamily ||= face;
      }
      const start = text.length;
      text += content;
      if (runs.length >= 256) continue;
      const underline = prop(chain, 'u');
      runs.push({
        start, end: text.length, color: chain.map(color).find(Boolean) || '#202044',
        bold: yes(prop(chain, 'b') ?? (heading ? '1' : '0')), italic: yes(prop(chain, 'i')),
        underline: !!underline && underline !== 'none',
      });
    }
  }
  if (!runs.length || !text.trim()) return;
  const uniform = key => runs.every(run => run[key]);
  const bold = uniform('bold'), italic = uniform('italic'), underline = uniform('underline');
  const ink = runs[0].color;
  for (const run of runs) {
    if (bold) delete run.bold;
    if (italic) delete run.italic;
    if (underline) delete run.underline;
    if (run.color === ink) delete run.color;
  }
  return { text, runs, fonts, color: ink, fontFamily, fontSize: fontSize || (heading ? 42 : 24),
    weight: bold ? 750 : 400, italic, underline,
    align: align === 'ctr' ? 'center' : align === 'r' ? 'right' : 'left',
    valign: anchor === 'ctr' ? 'middle' : anchor === 'b' ? 'bottom' : 'top' };
}

async function openFile(file, active) {
  if (file.size > 25 * MiB) throw new Error('Choose a PowerPoint file under 25 MB.');
  if (!window.JSZip) await loadVendor('jszip.min.js');
  const zip = await window.JSZip.loadAsync(file).catch(() => { throw invalid(); });
  if (Object.keys(zip.files).length > 5000) throw invalid();
  // Bound actual inflated data, including archives with misleading size headers.
  let budget = 60 * MiB;
  async function bytes(path, max) {
    const entry = zip.file(path);
    if (!entry) throw invalid();
    const chunks = [];
    let length = 0;
    await new Promise((resolve, reject) => {
      const reader = entry.internalStream('uint8array');
      reader.on('data', data => {
        length += data.length;
        budget -= data.length;
        if (!active()) {
          reader.pause();
          reject(new Error('Cancelled.'));
        } else if (length > max || budget < 0) {
          reader.pause();
          reject(new Error('This presentation is too large to expand. Try a smaller file.'));
        } else chunks.push(data);
      }).on('end', resolve).on('error', reject).resume();
    });
    return new Blob(chunks);
  }
  async function xml(path) {
    const source = await (await bytes(path, 3 * MiB)).text();
    if (/<!DOCTYPE|<!ENTITY/i.test(source)) throw invalid();
    const doc = new DOMParser().parseFromString(source, 'application/xml');
    if (first(doc, 'parsererror') || doc.getElementsByTagName('*').length > 50000) throw invalid();
    return doc;
  }
  async function relations(path) {
    const relPath = path.replace(/([^/]+)$/, '_rels/$1.rels');
    const map = new Map();
    if (!zip.file(relPath)) return map;
    for (const rel of all(await xml(relPath), 'Relationship')) {
      const target = attr(rel, 'Target');
      if (!target || attr(rel, 'TargetMode') === 'External' || /^(?:[a-z][\w+.-]*:|\/\/)/i.test(target)) continue;
      try {
        const url = new URL(target, 'https://orbit.invalid/' + path);
        if (url.origin === 'https://orbit.invalid') map.set(attr(rel, 'Id'), decodeURIComponent(url.pathname.slice(1)));
      } catch { /* Skip malformed optional relationships. */ }
    }
    return map;
  }
  const doc = await xml('ppt/presentation.xml');
  const targets = await relations('ppt/presentation.xml');
  const paths = all(doc, 'sldId').map(slide => targets.get(attr(slide, 'r:id')));
  const size = first(doc, 'sldSz');
  const scale = 960 / Number(attr(size, 'cx'));
  const w = 960, h = Math.round(Number(attr(size, 'cy')) * scale);
  if (!paths.length || !Number.isFinite(h) || h < 100 || h > 3000 || scale <= 0) throw invalid();
  const images = new Map(), shared = new Map();
  // Read only the layout, master or theme referred to by this presentation.
  // Cache these parts so repeating the same template costs one decompression.
  async function related(refs, folder) {
    const pattern = new RegExp('^ppt/' + folder + '/[^/]+\\.xml$');
    const path = [...refs.values()].find(key => pattern.test(key) && zip.file(key));
    if (!path) return;
    if (!shared.has(path)) {
      const doc = await xml(path);
      shared.set(path, { doc, refs: await relations(path), ...placeholders(doc) });
    }
    return shared.get(path);
  }

  async function picture(path) {
    if (!/^ppt\/media\/[^/]+\.(?:jpe?g|png|gif|webp)$/i.test(path) || !zip.file(path)) return;
    if (!images.has(path)) {
      const data = await bytes(path, 10 * MiB);
      // A file extension alone cannot establish that an attachment is a raster image.
      const signature = String.fromCharCode(...new Uint8Array(await data.slice(0, 12).arrayBuffer()));
      const type = signature.startsWith('\x89PNG\r\n\x1a\n') ? 'png' : signature.startsWith('\xff\xd8\xff') ? 'jpeg' :
        /^GIF8[79]a/.test(signature) ? 'gif' : /^RIFF[\s\S]{4}WEBP/.test(signature) ? 'webp' : '';
      if (!type) { images.set(path, null); return; }
      const reader = new FileReader();
      images.set(path, await new Promise((resolve, reject) => {
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(invalid());
        reader.readAsDataURL(data.slice(0, data.size, 'image/' + type));
      }));
      const image = new Image();
      image.src = images.get(path);
      try { await image.decode(); } catch { images.set(path, null); }
    }
    return images.get(path);
  }

  async function read(number) {
    const path = paths[number - 1];
    if (!/^ppt\/slides\/[^/]+\.xml$/.test(path)) throw invalid();
    const slide = await xml(path);
    const refs = await relations(path);
    const layout = await related(refs, 'slideLayouts');
    const master = await related(layout?.refs ?? refs, 'slideMasters');
    const theme = await related(master?.refs ?? targets, 'theme') || await related(targets, 'theme');
    const layers = [master, layout, { doc: slide, refs }].filter(Boolean);
    const color = colorReader(theme?.doc, layers);
    const items = [], rows = [];
    function report(node, kind, status, reason = '') {
      // Identify each object even when the file has no shape names.
      const name = attr(first(node, 'cNvPr'), 'name')?.trim().slice(0, 80);
      const label = (rows.length + 1) + '. ' + kind + (name ? ' · ' + name : '');
      if (status === 'omitted' && !['Group', 'Hidden object', 'Animation', 'Transition'].includes(kind)) skipped++;
      rows.push({ label, status, reason });
    }
    let title, fallback = 40, skipped = 0, imageSize = 0;
    function add(type, props) {
      if (items.length >= 500) throw new Error('Too many objects on slide ' + number + '. Try PDF instead.');
      items.push(newItem(type, props));
    }
    async function addPicture(layer, node, box) {
      const src = await picture(layer.refs.get(attr(first(node, 'blip'), 'r:embed')));
      const media = first(node, 'videoFile') || first(node, 'audioFile') || first(node, 'media');
      const background = node.localName === 'bg';
      const label = media ? 'Media' : background ? 'Background' : 'Picture';
      if (!src) {
        report(node, label, 'omitted', media ? 'No supported poster. Playback is unavailable.' :
          'Missing, external or unsupported image.');
        return;
      }
      imageSize += src.length;
      if (imageSize > 23 * MiB) throw new Error('Too many pictures. Try a smaller presentation.');
      // Native PowerPoint pictures can deliberately use unequal X/Y scale.
      // Preserve an explicit full stretch, including across editable export.
      const offsets = rect => ['l', 't', 'r', 'b'].some(edge => Number(attr(rect, edge) || 0) !== 0);
      const partial = offsets(first(node, 'srcRect')) || offsets(first(node, 'fillRect'));
      const stretch = !!first(node, 'stretch') && !partial;
      add('image', { ...box, src, stretch, text: attr(first(node, 'cNvPr'), 'descr') || '' });
      const full = !box.x && !box.y && box.w === w && box.h === h;
      report(node, label, media || background || full ? 'fixed' : 'editable',
        media ? 'Poster only. Playback omitted.' : background ? 'Locked background.' : full ? 'Full-slide picture.' :
        partial ? 'Check crop. Original pixels retained.' : box.locked ? 'Unlock to edit.' : 'Movable picture.');
    }

    // PowerPoint renders one background, then inherited decorations and finally
    // the slide's own layers. Master prompt text must never become slide content.
    for (const layer of [...layers].reverse()) {
      const bg = first(layer.doc, 'bg');
      if (!bg) continue;
      const box = { x: 0, y: 0, w, h, locked: true };
      const fill = color(child(bg, 'bgPr') || child(bg, 'bgRef'));
      if (fill) {
        add('shape', { ...box, color: fill });
        report(bg, 'Background', 'editable', 'Unlock to edit.');
      } else if (!first(bg, 'blip')) report(bg, 'Background', 'omitted', 'Unsupported fill.');
      if (first(bg, 'blip')) await addPicture(layer, bg, box);
      break;
    }

    async function visit(layer, tree, parent, groupId, depth = 0) {
      if (depth > 12) throw new Error('This slide has too many nested groups. Try PDF instead.');
      const inherited = layer.doc !== slide;
      for (const node of tree?.children ?? []) {
        const type = node.localName;
        if (['nvGrpSpPr', 'grpSpPr', 'extLst'].includes(type)) continue;
        if (yes(attr(first(node, 'cNvPr'), 'hidden'))) {
          report(node, 'Hidden object', 'omitted', 'Hidden in source.');
          continue;
        }
        if (type === 'grpSp') {
          const matrix = placement(parent, child(child(node, 'grpSpPr'), 'xfrm'), true);
          const start = items.length;
          await visit(layer, node, matrix, groupId || makeId('group'), depth + 1);
          const grouped = items.length - start > 1 && !groupId;
          report(node, 'Group', grouped ? 'editable' : 'omitted', grouped ? 'Select to move together.' :
            groupId ? 'Nested grouping merged into parent.' : 'Fewer than two supported members.');
          continue;
        }
        if (!['sp', 'pic', 'cxnSp'].includes(type)) {
          const label = first(node, 'chart') ? 'Chart' : first(node, 'tbl') ? 'Table' :
            first(node, 'relIds') ? 'SmartArt' : type === 'graphicFrame' ? 'Embedded graphic' : type.slice(0, 60);
          report(node, label, 'omitted', 'Unsupported object. Supply a slide image to keep its appearance.');
          continue;
        }
        const ph = first(node, 'ph');
        if (inherited && ph) continue;
        const slot = ph && (layout?.byIndex.get(attr(ph, 'idx') || '0') || layout?.byType.get(attr(ph, 'type')));
        const kind = ph && (attr(ph, 'type') || attr(first(slot, 'ph'), 'type') || 'obj');
        const heading = ['title', 'ctrTitle'].includes(kind);
        const base = kind && (master?.byType.get(kind) || master?.byType.get(heading ? 'title' : 'body'));
        const sources = [node, slot, base].filter(Boolean);
        const props = child(node, 'spPr');
        const transform = sources.map(n => child(child(n, 'spPr'), 'xfrm')).find(t => child(t, 'off') && child(t, 'ext'));
        const pos = placement(parent, transform);
        const box = pos?.box || { x: 48, y: fallback, w: w - 96, h: heading ? 85 : Math.max(50, h - fallback - 36) };
        if (!pos) fallback += box.h + 12;
        Object.assign(box, { groupId, locked: inherited });
        if (type === 'pic') { await addPicture(layer, node, box); continue; }

        const geom = attr(child(props, 'prstGeom'), 'prst');
        if (type === 'cxnSp' || geom === 'line') {
          const line = child(props, 'ln');
          if (!pos || child(line, 'noFill') || (geom && !['line', 'straightConnector1'].includes(geom))) {
            report(node, 'Connector', 'omitted', 'Invisible or unsupported line.');
            continue;
          }
          report(node, 'Line', 'editable', inherited ? 'Unlock to edit.' : 'Straight line.');
          const length = Math.max(1, Math.round(Math.hypot(pos.dx, pos.dy)));
          const weight = Math.max(1, Math.round(Number(attr(line, 'w')) * pos.scale || 2));
          add('line', { ...box, x: box.x + (box.w - length) / 2, y: box.y + (box.h - weight) / 2,
            w: length, h: weight, rotation: Math.atan2(pos.dy, pos.dx) * 180 / Math.PI,
            color: color(line) || color(first(node, 'lnRef')) || '#202044' });
          continue;
        }
        const ref = first(node, 'fillRef');
        const fill = !child(props, 'noFill') && (color(props) || (attr(ref, 'idx') !== '0' && color(ref)));
        const notes = [];
        if (inherited) notes.push('Unlock to edit.');
        if (!pos) notes.push('Position estimated.');
        if (first(node, 'hlinkClick')) notes.push('Link omitted.');
        if (fill) {
          let direction = /^(left|right|up|down)Arrow$/.exec(geom)?.[1];
          if (direction && (['left', 'right'].includes(direction) ? box.flipX : box.flipY)) {
            direction = { left: 'right', right: 'left', up: 'down', down: 'up' }[direction];
          }
          const variant = variants.get(geom);
          const opacity = Number(attr(first(child(props, 'solidFill'), 'alpha'), 'val') ?? 100000) / 1000;
          const shape = direction ? 'arrow' : variant ? 'drawing' : geom === 'ellipse' ? 'circle' : 'shape';
          add(shape, { ...box, color: fill, direction, variant, opacity });
          if (shape === 'shape' && ((geom && !['rect', 'roundRect'].includes(geom)) || child(props, 'custGeom'))) {
            notes.push('Geometry simplified to rectangle.');
          }
        }
        const body = child(node, 'txBody');
        const style = body && textStyle(body, sources, master?.doc, kind, heading, pos?.scale || scale, color, theme?.doc);
        if (!style) {
          report(node, 'Shape', fill ? 'editable' : 'omitted', fill ? notes.join(' ') : 'No supported fill or text.');
          continue;
        }
        if (fill) notes.push('Separate text and shape.');
        if (child(props, 'gradFill') || child(props, 'blipFill')) notes.push('Complex fill omitted.');
        const actual = FONT_FAMILIES.includes(style.fontFamily) ? style.fontFamily : 'Orbit default';
        const substitutions = [...style.fonts].filter(font => font !== actual);
        if (substitutions.length) notes.push(substitutions.join(', ') + ' → ' + actual + '.');
        report(node, 'Text', substitutions.length ? 'font' : 'editable', notes.join(' '));
        if (!inherited && (!title || heading)) title = style.text.trim().split('\n')[0].slice(0, 70);
        add('text', { ...box, ...style });
      }
    }
    for (const layer of layers) {
      if (layer === master && [slide, layout?.doc].some(doc => ['false', '0'].includes(attr(doc?.documentElement, 'showMasterSp')))) continue;
      await visit(layer, first(layer.doc, 'spTree'), new DOMMatrix().scale(scale));
    }
    if (first(slide, 'timing')) report(null, 'Animation', 'omitted', 'Slide timing and builds are unsupported.');
    if (first(slide, 'transition')) report(null, 'Transition', 'omitted', 'Uses the Orbit transition instead.');
    return { number, rows, title: title || 'Slide ' + number, items, w, h, skipped };
  }
  return { count: paths.length, read };
}

// A PPTX generally has no faithful rendering of each slide. A presenter can
// supply a matching slide export without sending the presentation to a service.
async function replacementImage(file, page) {
  if (file.size > 10 * MiB) throw new Error(t('Choose a slide image under 10 MB.'));
  const signature = String.fromCharCode(...new Uint8Array(await file.slice(0, 8).arrayBuffer()));
  const type = signature === '\x89PNG\r\n\x1a\n' ? 'png' : signature.startsWith('\xff\xd8\xff') ? 'jpeg' : '';
  if (!type) throw new Error(t('Choose a PNG or JPEG slide image.'));
  const reader = new FileReader();
  const src = await new Promise((resolve, reject) => {
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error(t('Cannot read this image.')));
    reader.readAsDataURL(file.slice(0, file.size, 'image/' + type));
  });
  const image = new Image();
  image.src = src;
  await image.decode();
  const { w, h } = page;
  const scale = Math.min(w / image.naturalWidth, h / image.naturalHeight);
  const width = image.naturalWidth * scale, height = image.naturalHeight * scale;
  return newItem('image', { src, text: page.title, x: (w - width) / 2, y: (h - height) / 2, w: width, h: height });
}

export async function importPowerPoint(file, deck, insert) {
  const dialog = document.getElementById('ppt-import');
  const status = dialog.querySelector('p[role]');
  const range = dialog.querySelector('#ppt-range');
  const review = dialog.querySelector('#ppt-review');
  const preview = dialog.querySelector('#ppt-review-button');
  const add = dialog.querySelector('[type=submit]');
  const form = dialog.querySelector('form');
  const session = Symbol();
  dialog.session = session;
  const active = () => dialog.open && dialog.session === session;
  const busy = value => {
    add.disabled = range.disabled = preview.disabled = value;
    for (const control of review.querySelectorAll('input,button')) control.disabled = value;
  };
  const replacements = new Map();
  let pages = [];
  range.oninput = () => {
    pages = [];
    replacements.clear();
    review.replaceChildren();
    review.hidden = true;
  };
  dialog.onclose = () => {
    if (dialog.open || dialog.session !== session) return;
    busy(true);
    range.oninput();
    range.oninput = preview.onclick = form.onsubmit = dialog.onclose = null;
  };
  function result(page) {
    const item = replacements.get(page.number);
    if (!item) return page;
    const rows = page.rows.map(row => ({ ...row, status: 'fixed', reason: t('Original object omitted. Verify your slide image.') }));
    if (!rows.length) rows.push({ label: t('Slide image'), status: 'fixed' });
    return { ...page, items: [item], skipped: 0, rows };
  }
  function display(openSlide) {
    review.hidden = false;
    showConversions(review, pages.map(result), (details, number) => {
      const row = document.createElement('div');
      row.className = 'ppt-replace';
      const page = pages.find(page => page.number === number);
      const replacement = replacements.get(number);
      if (replacement) {
        const image = new Image();
        image.src = replacement.src;
        image.alt = (t('Slide') + ' ') + number + ' replacement';
        const undo = document.createElement('button');
        undo.type = 'button';
        undo.textContent = t('Restore converted objects');
        undo.onclick = () => {
          replacements.delete(number);
          display(number);
          status.textContent = (t('Restored slide') + ' ') + number + '.';
        };
        row.append(image, undo);
      } else {
        const label = document.createElement('label');
        label.textContent = (t('Replace slide') + ' ') + number + (' ' + t('with a fixed image'));
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = 'image/png,image/jpeg';
        input.onchange = async () => {
          const image = input.files[0];
          if (!image) return;
          busy(true);
          try {
            const item = await replacementImage(image, page);
            if (!active()) return;
            ensureSize(deck, item.src.length + [...replacements.values()].reduce((sum, item) => sum + item.src.length, 0));
            replacements.set(number, item);
            display(number);
            status.textContent = (t('Slide') + ' ') + number + (' ' + t('will use your image. Check the preview.'));
          } catch (error) {
            input.value = '';
            if (active()) status.textContent = error.message;
          } finally { if (active()) busy(false); }
        };
        label.append(input);
        row.append(label);
      }
      details.append(row);
    });
    if (openSlide) {
      const details = review.querySelectorAll('details')[pages.findIndex(page => page.number === openSlide)];
      details.open = true;
      details.querySelector('summary').focus();
    }
  }
  status.textContent = t('Opening presentation…');
  busy(true);
  range.value = '';
  range.oninput();
  dialog.showModal();
  try {
    const slides = await openFile(file, active);
    if (!active()) return;
    range.value = slides.count === 1 ? '1' : '1-' + Math.min(slides.count, 24);
    status.textContent = file.name + ' · ' + slides.count + ' slides';
    busy(false);
    range.select();
    async function convert(confirm) {
      if (add.disabled || !active()) return;
      busy(true);
      try {
        if (!pages.length) {
          const selection = [];
          let size = 0;
          for (const number of selectedPages(range.value, slides.count)) {
            status.textContent = (t('Reading slide') + ' ') + number + '…';
            const page = await slides.read(number);
            if (!active()) return;
            size += new Blob([JSON.stringify(page.items)]).size;
            ensureSize(deck, size);
            selection.push(page);
          }
          pages = selection;
        }
        const selected = pages.map(result);
        if (!confirm || !selected.some(page => page.items.length)) {
          display();
          status.textContent = confirm ? t('No supported slide objects. Supply a slide image or try importing a PDF instead.') :
            t('Review slide details before inserting. Changing the range clears replacements.');
          return;
        }
        ensureSize(deck, new Blob([JSON.stringify(selected.map(page => page.items))]).size);
        await insert(selected);
        if (active()) dialog.close();
      } catch (error) {
        if (active()) status.textContent = error.message;
      } finally { if (active()) busy(false); }
    }
    preview.onclick = () => convert(false);
    form.onsubmit = event => {
      event.preventDefault();
      return convert(true);
    };
  } catch (error) { if (active()) status.textContent = error.message; }
}
