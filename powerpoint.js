// A deliberately small OOXML reader. Only embedded raster images and plain
// presentation XML are used. Relationships never trigger network requests.
import { newItem } from './model.js';
import { loadVendor } from './exports.js';
import { selectedPages, ensureSize } from './media.js';

const MiB = 1024 * 1024;
const all = (node, tag) => Array.from(node?.getElementsByTagNameNS('*', tag) ?? []);
const first = (node, tag) => node?.getElementsByTagNameNS('*', tag)[0];
const attr = (node, key) => node?.getAttribute(key);
const child = (node, tag) => Array.from(node?.children ?? []).find(n => n.localName === tag);
const color = node => {
  const value = attr(first(child(node, 'solidFill'), 'srgbClr'), 'val');
  return /^[\da-f]{6}$/i.test(value) ? '#' + value : '';
};
const invalid = () => new Error('Choose an unlocked .pptx file with readable slides.');

async function openFile(file) {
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
        if (length > max || budget < 0) {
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
    if (first(doc, 'parsererror')) throw invalid();
    return doc;
  }
  async function relations(path) {
    const relPath = path.replace(/([^/]+)$/, '_rels/$1.rels');
    const map = new Map();
    if (!zip.file(relPath)) return map;
    for (const rel of all(await xml(relPath), 'Relationship')) {
      const target = attr(rel, 'Target');
      if (!target || attr(rel, 'TargetMode') === 'External') continue;
      const url = new URL(target, 'https://orbit.invalid/' + path);
      if (url.origin === 'https://orbit.invalid') map.set(attr(rel, 'Id'), decodeURIComponent(url.pathname.slice(1)));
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
  const images = new Map();
  async function picture(path) {
    const ext = path?.split('.').pop().toLowerCase();
    if (!path?.startsWith('ppt/media/') || !['jpeg','jpg','png','gif','webp'].includes(ext)) return;
    if (!images.has(path)) {
      const data = await bytes(path, 10 * MiB);
      const reader = new FileReader();
      images.set(path, await new Promise((resolve, reject) => {
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(invalid());
        reader.readAsDataURL(data.slice(0, data.size, 'image/' + (ext === 'jpg' ? 'jpeg' : ext)));
      }));
    }
    return images.get(path);
  }

  async function read(number) {
    const path = paths[number - 1];
    if (!/^ppt\/slides\/[^/]+\.xml$/.test(path)) throw invalid();
    const slide = await xml(path);
    const refs = await relations(path);
    const items = [];
    const bg = color(first(slide, 'bgPr'));
    if (bg) items.push(newItem('shape', { x: 0, y: 0, w, h, color: bg, locked: true }));
    let title, fallback = 40, skipped = 0, imageSize = 0;
    for (const node of first(slide, 'spTree')?.children ?? []) {
      if (['nvGrpSpPr', 'grpSpPr'].includes(node.localName)) continue;
      if (!['sp', 'pic'].includes(node.localName)) { skipped++; continue; }
      if (items.length >= 500) throw new Error('Too many objects on slide ' + number + '. Try PDF instead.');
      const props = child(node, 'spPr');
      const transform = first(props, 'xfrm');
      const off = first(transform, 'off'), ext = first(transform, 'ext');
      const heading = ['title', 'ctrTitle'].includes(attr(first(node, 'ph'), 'type'));
      const box = off && ext ? {
        x: Math.round(scale * attr(off, 'x')), y: Math.round(scale * attr(off, 'y')),
        w: Math.max(1, Math.round(scale * attr(ext, 'cx'))), h: Math.max(1, Math.round(scale * attr(ext, 'cy'))),
        rotation: (Number(attr(transform, 'rot')) || 0) / 60000,
      } : { x: 48, y: fallback, w: w - 96, h: heading ? 85 : Math.max(50, h - fallback - 36) };
      if (!off) fallback += box.h + 12;
      if (node.localName === 'pic') {
        const src = await picture(refs.get(attr(first(node, 'blip'), 'r:embed')));
        if (!src) { skipped++; continue; }
        imageSize += src.length;
        if (imageSize > 23 * MiB) throw new Error('Too many pictures. Try a smaller presentation.');
        items.push(newItem('image', { ...box, src, text: attr(first(node, 'cNvPr'), 'descr') || '' }));
        continue;
      }
      const fill = color(props);
      const geom = attr(first(props, 'prstGeom'), 'prst');
      if (fill) items.push(newItem(geom === 'ellipse' ? 'circle' : 'shape', { ...box, color: fill }));
      const body = child(node, 'txBody');
      const text = all(body, 'p').map(p => all(p, 't').map(t => t.textContent).join('')).join('\n').trim();
      if (!text) { if (!fill) skipped++; continue; }
      if (!title || heading) title = text.split('\n')[0].slice(0, 70);
      const run = first(body, 'rPr') || first(body, 'defRPr');
      const fontSize = Math.round(Number(attr(run, 'sz')) * 127 * scale) || (heading ? 42 : 24);
      const align = { ctr: 'center', r: 'right' }[attr(first(body, 'pPr'), 'algn')] || 'left';
      items.push(newItem('text', { ...box, text, fontSize, align, color: color(run) || '#202044',
        weight: heading || attr(run, 'b') === '1' ? 750 : 400, italic: attr(run, 'i') === '1',
        underline: attr(run, 'u') === 's', valign: attr(first(body, 'bodyPr'), 'anchor') === 'ctr' ? 'middle' : 'top' }));
    }
    return { title: title || 'Slide ' + number, items, w, h, skipped };
  }
  return { count: paths.length, read };
}

export async function importPowerPoint(file, deck, insert) {
  const dialog = document.getElementById('ppt-import');
  const status = dialog.querySelector('p[role]');
  const range = dialog.querySelector('input');
  const add = dialog.querySelector('[type=submit]');
  const form = dialog.querySelector('form');
  const session = Symbol();
  dialog.session = session;
  const active = () => dialog.open && dialog.session === session;
  status.textContent = 'Opening presentation…';
  add.disabled = range.disabled = true;
  range.value = '';
  dialog.showModal();
  try {
    const slides = await openFile(file);
    if (!active()) return;
    range.value = slides.count === 1 ? '1' : '1-' + Math.min(slides.count, 24);
    status.textContent = file.name + ' · ' + slides.count + ' slides';
    add.disabled = range.disabled = false;
    range.select();
    form.onsubmit = async event => {
      event.preventDefault();
      if (add.disabled) return;
      const pages = [];
      add.disabled = range.disabled = true;
      try {
        let size = 0;
        for (const number of selectedPages(range.value, slides.count)) {
          status.textContent = 'Reading slide ' + number + '…';
          const page = await slides.read(number);
          if (!active()) return;
          size += new Blob([JSON.stringify(page.items)]).size;
          ensureSize(deck, size);
          pages.push(page);
        }
        if (!pages.some(page => page.items.length)) throw new Error('No supported slide objects. Try importing a PDF instead.');
        insert(pages);
        dialog.close();
      } catch (error) {
        if (active()) {
          status.textContent = error.message;
          add.disabled = range.disabled = false;
        }
      }
    };
  } catch (error) { if (active()) status.textContent = error.message; }
}
