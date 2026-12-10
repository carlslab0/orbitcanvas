export const STORAGE_KEY = 'orbit.deck.v1';

const THEMES = ['violet', 'aqua', 'amber', 'coral', 'white'];
const ILLUSTRATIONS = ['orbit', 'globe', 'signal', 'spark'];
const ITEM_DEFAULTS = {
  text: { w: 200, h: 48, text: 'Add your text', color: '#26233e' },
  shape: { w: 120, h: 72, text: '', color: '#774ce0' },
  image: { w: 180, h: 120, text: '', color: '#d8d1ee' },
  circle: { w: 72, h: 72, text: '', color: '#774ce0' },
  line: { w: 140, h: 4, text: '', color: '#774ce0' },
  arrow: { w: 140, h: 54, text: '', color: '#774ce0' },
};

export const ARROW_DIRECTIONS = ['right', 'down', 'left', 'up'];

function makeId(prefix) {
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
  if (ILLUSTRATIONS.includes(illustration)) frame.illustration = illustration;
  if (typeof eyebrow === 'string') frame.eyebrow = eyebrow;
  const { transition } = properties;
  if (transition && typeof transition === 'object') {
    frame.transition = {
      bend: Number.isFinite(transition.bend) ? Math.min(2000, Math.max(-2000, transition.bend)) : 0,
      duration: Number.isFinite(transition.duration) ? Math.min(4000, Math.max(100, transition.duration)) : 620,
    };
  }
  return frame;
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
  if (type === 'image') {
    const source = imageSource(properties.src);
    if (source) item.src = source;
  }
  if (type === 'arrow') item.direction = ARROW_DIRECTIONS.includes(properties.direction) ? properties.direction : 'right';
  return item;
}

export function createBlankDeck() {
  return { version: 1, title: 'Untitled presentation', frames: [], overviews: [], connections: [] };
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
  return { ...createBlankDeck(), title: 'Beyond the Horizon', frames };
}

export function newOverview(frameIds, afterFrameId, title = 'Zoom out') {
  return { id: makeId('overview'), title, frameIds, afterFrameId };
}

export function newConnection(from, to, label = '') {
  return { id: makeId('connection'), from, to, label };
}

export function storySteps(deck) {
  const byAnchor = new Map();
  for (const overview of deck.overviews) {
    if (!byAnchor.has(overview.afterFrameId)) byAnchor.set(overview.afterFrameId, []);
    byAnchor.get(overview.afterFrameId).push(overview);
  }
  return [
    ...(byAnchor.get(null) ?? []),
    ...deck.frames.flatMap((frame) => [frame, ...(byAnchor.get(frame.id) ?? [])]),
  ];
}

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function reserveId(value, fallback, ids) {
  const valid = typeof value === 'string' && /^[a-z\d_-]{1,128}$/i.test(value);
  const id = valid && !ids.has(value) ? value : fallback;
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
  if (document.version !== undefined && document.version !== 1) {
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
  const overviews = [];
  for (const source of Array.isArray(document.overviews) ? document.overviews : []) {
    if (!isRecord(source) || !Array.isArray(source.frameIds)) continue;
    const members = [...new Set(source.frameIds.filter((id) => frameIds.has(id)))];
    if (members.length < 2) continue;
    const anchor = frameIds.has(source.afterFrameId) ? source.afterFrameId : null;
    const overview = newOverview(members, anchor, stringOr(source.title, 'Zoom out'));
    overview.id = reserveId(source.id, overview.id, ids);
    overviews.push(overview);
  }
  const connections = [];
  for (const source of Array.isArray(document.connections) ? document.connections : []) {
    if (!isRecord(source) || source.from === source.to || !frameIds.has(source.from) || !frameIds.has(source.to)) continue;
    const connection = newConnection(source.from, source.to, stringOr(source.label).slice(0, 60));
    connection.id = reserveId(source.id, connection.id, ids);
    connections.push(connection);
  }
  return { version: 1, title: stringOr(document.title, 'Untitled presentation'), frames, overviews, connections };
}

export function loadDeck(storage) {
  try {
    const saved = (storage ?? globalThis.localStorage).getItem(STORAGE_KEY);
    return saved === null ? null : parseDeck(saved);
  } catch {
    return null;
  }
}

export function saveDeck(deck, storage) {
  try {
    (storage ?? globalThis.localStorage).setItem(STORAGE_KEY, JSON.stringify(deck));
    return true;
  } catch {
    return false;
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

export function boundsForFrames(frames) {
  if (!frames.length) return { x: 0, y: 0, w: 0, h: 0 };
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const { x, y, w, h } of frames) {
    left = Math.min(left, x);
    top = Math.min(top, y);
    right = Math.max(right, x + w);
    bottom = Math.max(bottom, y + h);
  }
  return { x: left, y: top, w: right - left, h: bottom - top };
}
