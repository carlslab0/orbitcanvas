import { photoEffects } from '../canvas/photo.js';
import { normalizeRuns } from '../canvas/richtext.js';
import { normalizeDrawing } from '../canvas/drawing.js';
import { DEFAULT_MOVE } from './story.js';
import { normalizeHeadingRule } from '../story/chapter-headings.js';
import { EFFECT_LABELS, headingObjects } from './animation.js';
export { headingObjects, headingId } from './animation.js';

const DECK_VERSION = 8;
export const STORAGE_KEY = 'orbitcanvas.infinitezoom.orbit.deck.v8';
const LEGACY_STORAGE_KEYS = ['orbitcanvas.infinitezoom.orbit.deck.v7', 'orbitcanvas.infinitezoom.orbit.deck.v6', 'orbitcanvas.infinitezoom.orbit.deck.v5', 'orbitcanvas.infinitezoom.orbit.deck.v4', 'orbitcanvas.infinitezoom.orbit.deck.v3', 'orbitcanvas.infinitezoom.orbit.deck.v2', 'orbitcanvas.infinitezoom.orbit.deck.v1'];

const THEMES = ['violet', 'aqua', 'amber', 'coral', 'white'];
const ILLUSTRATIONS = ['orbit', 'globe', 'signal', 'spark'];
const ITEM_DEFAULTS = {
  text: { w: 200, h: 48, text: 'Add your text', color: '#26233e' },
  video: { w: 320, h: 180, text: '', color: '#22203e' },
  audio: { w: 300, h: 80, text: '', color: '#22203e' },
  drawing: { w: 120, h: 100, text: '', color: '#774ce0' },
  shape: { w: 120, h: 72, text: '', color: '#774ce0' },
  image: { w: 180, h: 120, text: '', color: '#d8d1ee' },
  circle: { w: 72, h: 72, text: '', color: '#774ce0' },
  line: { w: 140, h: 4, text: '', color: '#774ce0' },
  arrow: { w: 140, h: 54, text: '', color: '#774ce0' },
};

export const ARROW_DIRECTIONS = ['right', 'down', 'left', 'up'];

export const FONT_FAMILIES = ['system-ui', 'Georgia', 'Verdana', 'Arial', 'Courier New', 'Trebuchet MS', 'Times New Roman'];
export const FRAME_LAYOUTS = { cover:'Title', article:'Title and text', split:'Text and photo', compare:'Compare', process:'Process', chart:'Chart', closing:'Closing' };

export function webLink(value) {
  if (typeof value !== 'string' || value.length > 2048) return '';
  try {
    const url = new URL(value);
    if (['https:', 'http:'].includes(url.protocol) && !url.username && !url.password) return url.href;
  } catch { /* An incomplete link remains unset. */ }
  return '';
}

export function makeId(prefix) {
  const suffix = globalThis.crypto?.randomUUID?.() ??
    `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  return `${prefix}-${suffix}`;
}

function stringOr(value, fallback = '') {
  return typeof value === 'string' ? value : fallback;
}

function positionOr(value, fallback) {
  return Number.isFinite(value) ? Math.min(1e7, Math.max(-1e7, value)) : fallback;
}

function sizeOr(value, fallback) {
  return Number.isFinite(value) && value > 0 ? Math.min(1e5, value) : fallback;
}

function colorOr(value, fallback) {
  if (typeof value !== 'string') return fallback;
  if (/^#[0-9a-f]{6}$/i.test(value)) return value.toLowerCase();
  if (/^#[0-9a-f]{3}$/i.test(value)) {
    return '#' + [...value.slice(1).toLowerCase()].map((digit) => digit.repeat(2)).join('');
  }
  return fallback;
}

function imageSource(value) {
  if (typeof value !== 'string') return '';
  if (/^data:image\/[a-z\d.+-]+;base64,[a-z\d+/]+={0,2}$/i.test(value)) return value;

  try {
    const url = new URL(value);
    if (['http:', 'https:'].includes(url.protocol) && !url.username && !url.password) {
      return url.href;
    }
  } catch {
    return '';
  }
  return '';
}

const shadePercent = (amount, fallback) => Number.isFinite(amount) ? Math.min(100, Math.max(0, Math.round(amount))) : fallback;

// Only locally embedded raster photos are allowed. Never copy a URL or raw
// CSS value from a document into the canvas or a distribution file.
export function normalizeBackdrop(value) {
  if (!value || typeof value !== 'object') return;
  const { kind } = value;
  const ink = ['light', 'dark'].includes(value.ink) ? value.ink : 'auto';
  if (kind === 'photo') {
    const { src } = value;
    if (typeof src !== 'string' || src.length > 4200000 ||
        !/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(src)) return;
    return { kind, ink, src, x: shadePercent(value.x, 50), y: shadePercent(value.y, 50),
      shade: shadePercent(value.shade, 35) };
  }
  const color = colorOr(value.color);
  if (!color) return;
  if (kind === 'solid') return { kind, color, ink };
  const color2 = colorOr(value.color2);
  if (kind === 'gradient' && color2) return { kind, color, color2, ink,
    angle: Number.isFinite(value.angle) ? Math.min(360, Math.max(0, Math.round(value.angle))) : 135 };
}

export function backdropInk(bg) {
  if (bg.ink === 'light') return '#ffffff';
  if (bg.ink === 'dark') return '#16182e';
  if (bg.kind === 'photo') return bg.shade < 25 ? '#16182e' : '#ffffff';
  // Pick the foreground with better worst-case contrast at the endpoints.
  const values = [bg.color, bg.color2 || bg.color].map(hex => {
    const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
    return .2126 * r + .7152 * g + .0722 * b;
  });
  return 1.05 / (.05 + Math.max(...values)) > (.05 + Math.min(...values)) / .06 ? '#ffffff' : '#16182e';
}

export function backdropFill(bg) {
  let fill = bg.color;
  if (bg.kind === 'gradient') fill = 'linear-gradient(' + bg.angle + 'deg,' + bg.color + ',' + bg.color2 + ')';
  if (bg.kind === 'photo') {
    const tint = 'rgba(0,0,0,' + bg.shade / 100 + ')';
    fill = 'linear-gradient(' + tint + ',' + tint + '), url(' + bg.src + ') ' + bg.x + '% ' + bg.y + '% / cover no-repeat #30324a';
  }
  return fill;
}

export function backdropStyle(value) {
  const bg = normalizeBackdrop(value);
  if (!bg) return '';
  const ink = backdropInk(bg);
  return 'background:' + backdropFill(bg) + ';--frame-ink:' + ink + ';--frame-muted:' + ink + ';color:' + ink + ';';
}

// Only accept known typed fields. Imported text styles never contain CSS.
export function normalizeHeading(value) {
  const clean = {};
  if (!isRecord(value)) return clean;
  for (const [key,low,high] of [['x',0,98],['y',0,98],['width',2,100],['size',6,480]]) {
    if (Number.isFinite(value[key])) clean[key] = Math.max(low,Math.min(high,Math.round(value[key])));
  }
  if (['left','center','right'].includes(value.align)) clean.align = value.align;
  if (FONT_FAMILIES.includes(value.fontFamily)) clean.fontFamily = value.fontFamily;
  if (colorOr(value.color)) clean.color = colorOr(value.color);
  for (const key of ['bold','italic']) if (typeof value[key] === 'boolean') clean[key] = value[key];
  return clean;
}

export function newFrame(properties = {}) {
  const { x, y, w, h, title, subtitle, theme, illustration, eyebrow } = properties;
  const frame = {
    id: makeId('frame'),
    title: stringOr(title, 'Untitled frame'),
    subtitle: stringOr(subtitle),
    x: positionOr(x, 0),
    y: positionOr(y, 0),
    w: sizeOr(w, 560),
    h: sizeOr(h, 320),
    theme: THEMES.includes(theme) ? theme : 'white',
    items: [],
  };
  const backdrop = normalizeBackdrop(properties.backdrop);
  if (backdrop && !properties.free) frame.backdrop = backdrop;
  if (properties.free === true) Object.assign(frame, { free: true, x: 0, y: 0, w: 560, h: 320 });
  if (ILLUSTRATIONS.includes(illustration)) frame.illustration = illustration;
  if (typeof eyebrow === 'string') frame.eyebrow = eyebrow;
  if (!properties.free && properties.chapterOverview === true) frame.chapterOverview = true;
  if (!properties.free && typeof properties.generatedEyebrow === 'string' &&
      properties.generatedEyebrow === (frame.eyebrow ?? '')) frame.generatedEyebrow = properties.generatedEyebrow;
  if (!properties.free && typeof properties.layout?.id === 'string' && Object.hasOwn(FRAME_LAYOUTS, properties.layout.id)) {
    const { id, fontFamily, color } = properties.layout;
    frame.layout = { id };
    if (FONT_FAMILIES.includes(fontFamily)) frame.layout.fontFamily = fontFamily;
    if (colorOr(color)) frame.layout.color = colorOr(color);
  }
  if (!properties.free && isRecord(properties.headings)) {
    for (const field of ['title','subtitle','eyebrow']) {
      const style = normalizeHeading(properties.headings[field]);
      if (Object.keys(style).length) (frame.headings ??= {})[field] = style;
    }
  }
  return frame;
}

export function normalizeClipRange({ clipStart, clipEnd } = {}) {
  const seconds = value => {
    if (!Number.isFinite(value) || value <= 0) return 0;
    const milliseconds = Math.round(value * 1000);
    return Number.isSafeInteger(milliseconds) ? milliseconds / 1000 : 0;
  };
  const start = seconds(clipStart);
  const end = seconds(clipEnd);
  const range = {};
  if (start) range.clipStart = start;
  if (end > start) range.clipEnd = end;
  return range;
}

// Chart cards retain a bounded copy of the source cells. Older decks without
// source cells still use the visible label and value objects.
function chartSource(data) {
  if (!Array.isArray(data?.cells) || !data.cells.length || data.cells.length > 10 ||
      !Array.isArray(data.head) || data.head.length < 2 || data.head.length > 4 ||
      !data.head.every(cell => typeof cell === 'string' && cell.length <= 24) ||
      !data.cells.every(row => Array.isArray(row) && row.length === data.head.length &&
        row.every(cell => typeof cell === 'string' && cell.length <= 24))) return;
  return { head: [...data.head], cells: data.cells.map(row => [...row]), header: data.header !== false };
}

export function newItem(type, properties = {}) {
  if (!Object.hasOwn(ITEM_DEFAULTS, type)) throw new Error('Unsupported element type.');
  const defaults = ITEM_DEFAULTS[type];
  const { x, y, w, h, text, color } = properties;
  const item = {
    id: makeId('item'),
    type,
    x: positionOr(x, 36),
    y: positionOr(y, 116),
    w: sizeOr(w, defaults.w),
    h: sizeOr(h, defaults.h),
    text: stringOr(text, defaults.text),
    color: colorOr(color, defaults.color),
  };
  if (type === 'drawing') Object.assign(item, normalizeDrawing(properties));
  if (properties.locked === true) item.locked = true;
  if ((type === 'text' && ['body','number'].includes(properties.layoutRole)) ||
      (type === 'shape' && properties.layoutRole === 'panel') ||
      (type === 'image' && ['brand','photo'].includes(properties.layoutRole))) {
    item.layoutRole = properties.layoutRole;
    const base = properties.layoutBase;
    if (isRecord(base)) {
      const clean = {};
      for (const key of ['x','y','w','h','fontSize']) if (Number.isFinite(base[key])) clean[key] = base[key];
      if (colorOr(base.color)) clean.color = colorOr(base.color);
      if (FONT_FAMILIES.includes(base.fontFamily)) clean.fontFamily = base.fontFamily;
      if (['left','right','center'].includes(base.align)) clean.align = base.align;
      if (Object.keys(clean).length) item.layoutBase = clean;
    }
  }
  if (typeof properties.layerName === 'string' && properties.layerName.trim()) {
    item.layerName = properties.layerName.trim().slice(0, 80);
  }
  if (Number.isFinite(properties.rotation)) item.rotation = Math.round(properties.rotation) % 360;
  if (Number.isFinite(properties.opacity)) item.opacity = Math.max(0, Math.min(100, properties.opacity));
  if (validId(properties.groupId)) item.groupId = properties.groupId;
  if (type === 'shape' && item.groupId?.startsWith('chart-') && properties.chartData) {
    const data = chartSource(properties.chartData);
    if (data) {
      item.chartData = data;
      if (validId(properties.dataId)) item.dataId = properties.dataId;
    }
  }
  if (validId(properties.jumpId)) item.jumpId = properties.jumpId;
  else if (webLink(properties.href)) item.href = webLink(properties.href);
  if (type === 'text') {
    const runs = normalizeRuns(item.text, properties.runs);
    if (runs.length) item.runs = runs;
    if (FONT_FAMILIES.includes(properties.fontFamily)) item.fontFamily = properties.fontFamily;
    if (properties.italic === true) item.italic = true;
    if (properties.underline === true) item.underline = true;
    if (Number.isFinite(properties.lineHeight)) item.lineHeight = Math.max(0.7, Math.min(3, properties.lineHeight));
    if (['top', 'middle', 'bottom'].includes(properties.valign)) item.valign = properties.valign;
  }
  if (type === 'image') {
    Object.assign(item, photoEffects(properties));
    if (properties.flipX === true) item.flipX = true;
    if (properties.flipY === true) item.flipY = true;
  }
  if (type === 'audio' || type === 'video') {
    for (const flag of ['playOnEntry', 'loop', 'muted']) if (properties[flag] === true) item[flag] = true;
    Object.assign(item, normalizeClipRange(properties));
    const src = properties.src;
    const valid = type === 'audio'
      ? /^data:audio\/(mpeg|mp4|wav|webm|ogg|aac|flac);base64,[a-z0-9+/]+={0,2}$/i
      : /^data:video\/(mp4|webm|ogg);base64,[a-z0-9+/]+={0,2}$/i;
    if (typeof src === 'string' && valid.test(src)) item.src = src;
    if (type === 'video' && typeof properties.poster === 'string' &&
        /^data:image\/(jpeg|png|webp);base64,[a-z0-9+/]+={0,2}$/i.test(properties.poster)) item.poster = properties.poster;
  }
  const ranges = type === 'text' ? { fontSize: [6, 500], spacing: [-5, 50], weight: [100, 900] }
    : type === 'image' ? { zoom: [100, 600], cropX: [0, 100], cropY: [0, 100] } : {};
  for (const [key, [min, max]] of Object.entries(ranges)) {
    if (Number.isFinite(properties[key])) item[key] = Math.max(min, Math.min(max, properties[key]));
  }
  if (type === 'text' && ['left', 'center', 'right'].includes(properties.align)) item.align = properties.align;
  if (type === 'image') {
    const source = imageSource(properties.src);
    if (source) item.src = source;
  }
  if (type === 'arrow') item.direction = ARROW_DIRECTIONS.includes(properties.direction) ? properties.direction : 'right';
  return item;
}

export function createBlankDeck() {
  return { version: DECK_VERSION, title: 'Untitled presentation', frames: [], story: [], connections: [] };
}

export function createSampleDeck() {
  const frames = [
    newFrame({
      x: 0, y: 0, w: 740, h: 490,
      title: 'Beyond the Horizon', subtitle: 'A field guide to exploring new ideas',
      theme: 'violet', illustration: 'orbit', eyebrow: 'FIELD NOTES / 2026',
    }),
    newFrame({
      x: 780, y: 80, w: 440, h: 280,
      title: 'The big picture', subtitle: 'Step back and see how it all connects.',
      theme: 'aqua', illustration: 'globe', eyebrow: '01 / CONTEXT',
    }),
    newFrame({
      x: 105, y: 525, w: 480, h: 300,
      title: 'Follow the signal', subtitle: 'Find the ideas worth getting closer to.',
      theme: 'amber', illustration: 'signal', eyebrow: '02 / THE APPROACH',
    }),
    newFrame({
      x: 635, y: 505, w: 575, h: 325,
      title: 'Make it real', subtitle: 'Turn the next insight into a first step.',
      theme: 'coral', illustration: 'spark', eyebrow: '03 / OUTLOOK',
    }),
  ];
  return {
    ...createBlankDeck(), title: 'Beyond the Horizon', frames,
    story: frames.map(({ id }) => newStop({ type: 'frame', frameId: id }, { automatic: true })),
  };
}

export function newStop(target, { title = '', notes = '', transition, automatic = false, stage = 'clean' } = {}) {
  const stop = {
    type: 'stop', id: makeId('stop'), title, target, notes: stringOr(notes).slice(0, 10000), transition: normalizeMove(transition), effects: [], visibility: [],
  };
  if (automatic) stop.automatic = true;
  // Stage is per visit. A saved stop with no preference keeps its original framing.
  if (target.type === 'frame' && ['clean', 'context'].includes(stage)) stop.stage = stage;
  return stop;
}

export function newEffect(itemId, kind, options = {}) {
  const result = { id: makeId('effect'), itemId, kind };
  if (['with', 'after'].includes(options.start)) result.start = options.start;
  if (['rise', 'pop', 'wipe'].includes(options.motion)) result.motion = options.motion;
  const path = options.path;
  if (options.motion === 'path' && kind !== 'appear' && Array.isArray(path) && path.length <= 64 &&
      path.every(pair => Array.isArray(pair) && pair.length === 2 &&
        pair.every(n => Number.isInteger(n) && Math.abs(n) <= 100000)) &&
      path.some(([x,y]) => x || y)) {
    result.motion = 'path';
    result.path = path.map(pair => [...pair]);
  }
  if (Number.isInteger(options.duration)) result.duration = Math.max(50, Math.min(5000, options.duration));
  if (Number.isInteger(options.delay)) result.delay = Math.max(0, Math.min(5000, options.delay));
  return result;
}

export function newSection(title = 'Untitled section') {
  return { type: 'section', id: makeId('section'), title, children: [] };
}

export function newConnection(from, to, label = '', style = {}) {
  const edge = { id: makeId('connection'), from, to, label };
  if (typeof style.color === 'string' && /^#[a-f\d]{6}$/i.test(style.color)) edge.color = style.color;
  if (['both','none'].includes(style.heads)) edge.heads = style.heads;
  if (['dashed','dotted'].includes(style.dash)) edge.dash = style.dash;
  if (Number.isInteger(style.weight) && style.weight >= 1 && style.weight <= 16 && style.weight !== 4) {
    edge.weight = style.weight;
  }
  if (Number.isInteger(style.bend) && style.bend && Math.abs(style.bend) <= 100) edge.bend = style.bend;
  return edge;
}

function normalizeMove(value) {
  return {
    ...(['wide', 'custom', 'cut'].includes(value?.travel) ? { travel: value.travel } : {}),
    ...(['smooth', 'linear'].includes(value?.easing) ? { easing: value.easing } : {}),
    ...(Number.isFinite(value?.pullback) ? { pullback: Math.round(Math.max(0, Math.min(95, value.pullback))) } : {}),
    bend: Number.isFinite(value?.bend) ? Math.min(2000, Math.max(-2000, value.bend)) : DEFAULT_MOVE.bend,
    duration: Number.isFinite(value?.duration) ? Math.min(4000, Math.max(100, value.duration)) : DEFAULT_MOVE.duration,
  };
}

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function validId(value) {
  return typeof value === 'string' && /^[a-z\d_-]{1,128}$/i.test(value);
}

function reserveId(value, fallback, ids) {
  const id = validId(value) && !ids.has(value) ? value : fallback;
  ids.add(id);
  return id;
}

export function parseDeck(text) {
  let document;
  try {
    document = JSON.parse(text);
  } catch {
    throw new Error('The file is not valid JSON.');
  }
  if (!isRecord(document) || !Array.isArray(document.frames)) {
    throw new Error('The file does not contain an Orbit presentation.');
  }
  if (document.version !== undefined && ![1, 2, 3, 4, 5, 6, 7, DECK_VERSION].includes(document.version)) {
    throw new Error('This Orbit presentation uses an unsupported format version.');
  }

  const ids = new Set();
  const frames = document.frames.map((source, frameIndex) => {
    if (!isRecord(source)) throw new Error(`Frame ${frameIndex + 1} is invalid.`);
    const frame = newFrame(source);
    frame.id = reserveId(source.id, frame.id, ids);
    if (source.items !== undefined && !Array.isArray(source.items)) {
      throw new Error(`Frame ${frameIndex + 1} has an invalid element list.`);
    }
    frame.items = (source.items ?? []).map((sourceItem) => {
      if (!isRecord(sourceItem) || typeof sourceItem.type !== 'string' ||
          !Object.hasOwn(ITEM_DEFAULTS, sourceItem.type)) {
        throw new Error(`Frame ${frameIndex + 1} contains an unsupported element.`);
      }
      const item = newItem(sourceItem.type, sourceItem);
      item.id = reserveId(sourceItem.id, item.id, ids);
      return item;
    });
    return frame;
  });
  const frameIds = new Set(frames.map(({ id }) => id));
  const connections = [];
  for (const source of Array.isArray(document.connections) ? document.connections : []) {
    if (!isRecord(source) || source.from === source.to || !frameIds.has(source.from) || !frameIds.has(source.to)) continue;
    const connection = newConnection(source.from, source.to, stringOr(source.label).slice(0, 60), source);
    connection.id = reserveId(source.id, connection.id, ids);
    connections.push(connection);
  }
  const story = document.version >= 2
    ? normalizeStory(document.story, ids)
    : migrateStory(frames, document.frames, document.overviews, ids);
  // Give legacy IDs priority over inferred heading IDs. Only unusually long
  // or colliding IDs need a stored override. New frames and copies get fresh
  // identities from the owning frame and never inherit these overrides.
  frames.forEach((frame, index) => {
    const stored = document.frames[index].headingIds;
    for (const { id, field } of headingObjects(frame)) {
      const desired = isRecord(stored) && validId(stored[field]) ? stored[field] : id;
      const key = validId(desired) && !ids.has(desired) ? desired : makeId('heading');
      ids.add(key);
      if (key !== id) (frame.headingIds ??= {})[field] = key;
    }
  });
  const result = { version: DECK_VERSION, title: stringOr(document.title, 'Untitled presentation'), frames, story, connections };
  if (!document.routes && document.omitCanvasOverview === true) result.omitCanvasOverview = true;
  // Optional v8 extension. Ordinary projects keep their original shape until
  // the author names or copies a route. Never accept two active stories.
  if (document.routes !== undefined || document.activeRouteId !== undefined) {
    const invalid = () => { throw new Error('Invalid story routes. Check the names, active route and visits.'); };
    if (!Array.isArray(document.routes) || !validId(document.activeRouteId)) invalid();
    const names = new Set();
    result.routes = document.routes.map(route => {
      if (!isRecord(route) || !validId(route.id) || ids.has(route.id)) invalid();
      const name = stringOr(route.name).trim();
      if (!name || name.length > 80 || names.has(name.toLowerCase())) invalid();
      ids.add(route.id);
      names.add(name.toLowerCase());
      const entry = { id: route.id, name };
      if (route.omitCanvasOverview === true) entry.omitCanvasOverview = true;
      if (route.id === document.activeRouteId) {
        if (route.story !== undefined || route.jumps !== undefined) invalid();
        result.activeRouteId = route.id;
      } else {
        if (!Array.isArray(route.story)) invalid();
        entry.story = normalizeStory(route.story, ids);
        if (route.jumps !== undefined) {
          if (!Array.isArray(route.jumps)) invalid();
          const seen = new Set();
          entry.jumps = route.jumps.map(link => {
            if (!isRecord(link) || !validId(link.itemId) || !validId(link.stopId) || seen.has(link.itemId)) invalid();
            seen.add(link.itemId);
            return {itemId:link.itemId, stopId:link.stopId};
          });
        }
      }
      return entry;
    });
    if (!result.activeRouteId) invalid();
  }
  const backdrop = normalizeBackdrop(document.backdrop);
  if (backdrop) result.backdrop = backdrop;
  return result;
}

function migrateStory(frames, sources, overviews, ids) {
  const frameIds = new Set(frames.map(({ id }) => id));
  const byAnchor = new Map();
  for (const source of Array.isArray(overviews) ? overviews : []) {
    if (!isRecord(source) || !Array.isArray(source.frameIds)) continue;
    const frameIdsInView = [...new Set(source.frameIds.filter((id) => frameIds.has(id)))];
    if (frameIdsInView.length < 2) continue;
    const anchor = frameIds.has(source.afterFrameId) ? source.afterFrameId : null;
    if (!byAnchor.has(anchor)) byAnchor.set(anchor, []);
    const stop = newStop(
      { type: 'wide', frameIds: frameIdsInView },
      { title: stringOr(source.title, 'Zoom out'), automatic: true },
    );
    stop.id = reserveId(source.id, stop.id, ids);
    byAnchor.get(anchor).push(stop);
  }
  const story = [...(byAnchor.get(null) ?? [])];
  frames.forEach((frame, index) => {
    const transition = story.at(-1)?.target.type === 'frame' ? sources[index].transition : undefined;
    story.push(newStop({ type: 'frame', frameId: frame.id }, { automatic: true, transition, stage: null }));
    story.push(...(byAnchor.get(frame.id) ?? []));
  });
  return story;
}

function normalizeTarget(target) {
  if (!isRecord(target)) throw new Error('A story stop is missing its target.');
  switch (target.type) {
    case 'frame':
      if (validId(target.frameId)) return { type: 'frame', frameId: target.frameId };
      break;
    case 'object':
      if (validId(target.frameId) && validId(target.itemId)) {
        return { type: 'object', frameId: target.frameId, itemId: target.itemId };
      }
      break;
    case 'region': {
      const { x, y, w, h } = target.rect ?? {};
      if ([x, y, w, h].every(Number.isFinite) && w > 0 && h > 0) {
        return { type: 'region', ...(target.fit === true ? { fit: true } : {}), rect: { x: positionOr(x, 0), y: positionOr(y, 0), w: sizeOr(w, 1), h: sizeOr(h, 1) } };
      }
      break;
    }
    case 'wide':
      if (Array.isArray(target.frameIds)) return { type: 'wide', frameIds: [...new Set(target.frameIds.filter(validId))] };
      break;
    case 'canvas':
      return { type: 'canvas' };
  }
  throw new Error('A story stop has an invalid target.');
}

function normalizeStory(nodes, ids, depth = 0) {
  if (!Array.isArray(nodes) || depth > 12) throw new Error('The story structure is invalid or too deeply nested.');
  return nodes.map((source) => {
    if (!isRecord(source)) throw new Error('The story contains an invalid entry.');
    const title = stringOr(source.title).slice(0, 160);
    let node;
    if (source.type === 'section') {
      node = newSection(title);
      const rule = normalizeHeadingRule(source.headingRule);
      if (rule) node.headingRule = rule;
      node.id = reserveId(source.id, node.id, ids);
      node.children = normalizeStory(source.children, ids, depth + 1);
    } else if (source.type === 'stop') {
      node = newStop(normalizeTarget(source.target), { ...source, title, automatic: source.automatic === true,
        stage: source.stage ?? null });
      node.id = reserveId(source.id, node.id, ids);
      normalizeEffects(node, source, ids);
    } else {
      throw new Error('The story contains an unsupported entry.');
    }
    return node;
  });
}

// Position deltas are in frame coordinates. An omitted opacity inherits the
// source artwork, even when its author changes the base opacity later.
export const POSE_LIMITS = {
  dx: [-100000,100000], dy: [-100000,100000], rotation: [-360,360], scale: [1,1000], opacity: [0,100],
};

export function copyPoses(source, copy, ids) {
  const poses = (source.poses || []).filter(p => !ids || ids.has(p.itemId))
    .map(p => ({ ...p, itemId: ids ? ids.get(p.itemId) : p.itemId }));
  if (poses.length) copy.poses = poses;
}

function normalizeEffects(node, source, ids) {
  if (source.poses !== undefined) {
    if (!Array.isArray(source.poses)) throw new Error('Invalid visit positions.');
    const seen = new Set();
    for (const pose of source.poses) {
      if (!isRecord(pose) || !validId(pose.itemId) || seen.has(pose.itemId)) {
        throw new Error('Invalid or duplicate object in a visit position.');
      }
      seen.add(pose.itemId);
      const clean = {itemId: pose.itemId};
      for (const [key, [min,max]] of Object.entries(POSE_LIMITS)) {
        if (pose[key] === undefined) continue;
        if (!Number.isInteger(pose[key]) || pose[key] < min || pose[key] > max) {
          throw new Error('Invalid visit position or opacity.');
        }
        clean[key] = pose[key];
      }
      (node.poses ??= []).push(clean);
    }
  }
  const { effects = [], visibility = [] } = source;
  if (!Array.isArray(effects) || !Array.isArray(visibility)) throw new Error('A story stop has an invalid animation list.');
  node.effects = effects.map((effect) => {
    if (!isRecord(effect) || !validId(effect.itemId) || typeof effect.kind !== 'string' ||
        !Object.hasOwn(EFFECT_LABELS, effect.kind)) {
      throw new Error('A story stop has an invalid object effect.');
    }
    const restored = newEffect(effect.itemId, effect.kind, effect);
    restored.id = reserveId(effect.id, restored.id, ids);
    return restored;
  });
  const animatedItems = new Set(node.effects.map(({ itemId }) => itemId));
  const starting = new Map(visibility
    .filter((entry) => isRecord(entry) && animatedItems.has(entry.itemId) && typeof entry.visible === 'boolean')
    .map(({ itemId, visible }) => [itemId, visible]));
  node.visibility = [...starting].map(([itemId, visible]) => ({ itemId, visible }));
}

export function loadDeck(storage) {
  let snapshot = null;
  let raw = null;
  try {
    storage ??= globalThis.localStorage;
    snapshot = storage.getItem(STORAGE_KEY);
    raw = snapshot;
    for (const key of LEGACY_STORAGE_KEYS) {
      if (raw !== null) break;
      raw = storage.getItem(key);
    }
    return { deck: raw === null ? null : parseDeck(raw), snapshot, raw };
  } catch (error) {
    return { deck: null, snapshot, raw, error: error.message };
  }
}

export function saveDeck(deck, expected, storage) {
  try {
    storage ??= globalThis.localStorage;
    if (storage.getItem(STORAGE_KEY) !== expected) return { conflict: true };
    const snapshot = JSON.stringify(deck);
    if (snapshot !== expected) storage.setItem(STORAGE_KEY, snapshot);
    return { snapshot };
  } catch (error) {
    return { unavailable: true, full: error.name === 'QuotaExceededError' };
  }
}

export function createHistory(limit = 50) {
  const capacity = Number.isFinite(limit) ? Math.max(1, Math.floor(limit)) : 50;
  const past = [];
  const future = [];

  return {
    get canUndo() { return past.length > 0; },
    get canRedo() { return future.length > 0; },
    record(deck) {
      past.push(structuredClone(deck));
      if (past.length > capacity) past.shift();
      future.length = 0;
    },
    undo(current) {
      if (!past.length) return null;
      future.push(structuredClone(current));
      return past.pop();
    },
    redo(current) {
      if (!future.length) return null;
      past.push(structuredClone(current));
      return future.pop();
    },
    clear() {
      past.length = 0;
      future.length = 0;
    },
  };
}
