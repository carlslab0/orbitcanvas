import { setupLibrary } from './library.js';
import { setupSharing } from './sharing.js';
import { readerScript, startReader, embedPictures, offlineFile, staticSlides } from './playback.js';
import {
  ARROW_DIRECTIONS, STORAGE_KEY, createBlankDeck, createHistory, createSampleDeck,
  loadDeck, newConnection, newEffect, newFrame, newItem, newSection, newStop, parseDeck, saveDeck,
} from './model.js';
import {
  DEFAULT_MOVE, boundsForFrames, canvasBoxes, frameStop, motionCurve, pointOnCurve,
  storyEntries, storySteps, viewForStop,
} from './story.js';
import { EFFECT_LABELS, objectsInStop, timelineForStop, visibilityAt } from './animation.js';

const byId = (id) => document.getElementById(id);
const viewport = byId('viewport');
const world = byId('world');
const storyList = byId('story-list');
const inspector = byId('inspector-content');
const presentation = byId('presentation');
const presentationWorld = byId('presentation-world');
const presentationViewport = byId('presentation-viewport');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const history = createHistory();
const themes = ['violet', 'aqua', 'amber', 'coral', 'white'];
const itemLabels = { text: 'Text', shape: 'Rectangle', circle: 'Circle', line: 'Line', arrow: 'Arrow', image: 'Image' };
const icon = (name) => `<svg class="icon" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const escapeHtml = (text) => String(text).replace(/[&<>"']/g, (char) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const px = (value) => `${value}px`;

const portable = !!byId('portable-styles');
const remotePage = !portable && location.hash.startsWith('#share=');
let viewerOnly = false, updateReader;
let library, sharing, saveNumber = 0;
let savedDeck = remotePage ? {} : loadDeck();
let saveConflict = false;
let deck = remotePage ? createBlankDeck() : savedDeck.deck ?? createSampleDeck();
let selectedFrameId = deck.frames[0]?.id;
let selectedItemId;
const selectedIds = new Set();
const selection = () => selectedFrame()?.items.filter(item => selectedIds.has(item.id)) ?? [];
let copiedStyle;

let selectedStoryId;
let selectedConnectionId;
let builder;
let tool = 'select';
let spaceHeld = false;
let drag;
let lastTextTap;
let storyDrag;
let pathPicked = [];
let cameraAnimation;
let presentedSize;
let temporaryFrame;
let currentPresentationView;
let regionDraft;
let editingStop;
const collapsedSections = new Set();
let toastTimer;
let presentationIndex = -1;
let presentationSteps = [];
let presentationTimeline = timelineForStop(deck);
let effectCursor = 0;
let returnCursor = 0;
let runningEffect;
let animationObject;
let animationKind = 'fade-in';
let showContext = true;
let inspectorTab = 'frame';
let camera = { x: 0, y: 0, scale: 1 };

const selectedFrame = () => deck.frames.find(({ id }) => id === selectedFrameId);
const selectedItem = () => selectedFrame()?.items.find(({ id }) => id === selectedItemId);
const storyEntry = (id) => storyEntries(deck).find(({ node }) => node.id === id);
const selectedStory = () => storyEntry(selectedStoryId)?.node;
const activeStop = () => selectedStoryId
  ? (selectedStory()?.type === 'stop' ? selectedStory() : undefined)
  : frameStop(deck, selectedFrameId);
const overviewFrames = (stop) => deck.frames.filter(({ id }) => stop.target.frameIds.includes(id));
const targetLabels = { frame: 'Frame', object: 'Object', region: 'Canvas region', wide: 'Selected frames', canvas: 'Whole canvas' };
const selectedConnection = () => deck.connections.find(({ id }) => id === selectedConnectionId);
const picking = () => tool === 'group' || tool === 'connect';


const regularFrames = () => deck.frames.filter(frame => !frame.free);
const freeLayer = () => deck.frames.find(frame => frame.free);
let insertionPoint, lastBlankTap;

function startFreeCanvas(point) {
  setTool('select');
  insertionPoint = point;
  setSelection(freeLayer()?.id);
}

function ensureCanvas() {
  let layer = freeLayer();
  if (!layer) {
    layer = newFrame({ title: 'Free canvas', free: true });
    deck.frames.push(layer);
  }
  if (!frameStop(deck, layer.id)) {
    deck.story.push(newStop({ type: 'canvas' }, { title: 'Overview', automatic: true }));
  }
  return layer;
}

function placeFree(type, properties = {}, point = insertionPoint) {
  const scale = camera.scale;
  const item = newItem(type, properties);
  const x = point?.x ?? (viewport.clientWidth / 2 - camera.x) / scale;
  const y = point?.y ?? (viewport.clientHeight / 2 - camera.y) / scale;
  const offset = point ? 0 : ((freeLayer()?.items.length ?? 0) % 6) * 22;
  const factor = clamp(1 / scale, .25, 16);
  item.w = Math.round(item.w * factor);
  item.h = Math.round(item.h * factor);
  if (type === 'text') item.fontSize = Math.round(24 * factor);
  item.x = Math.round(x + (offset - (point && type === 'text' ? 0 : item.w / factor / 2)) * factor);
  item.y = Math.round(y + offset * factor - item.h / 2);
  insertionPoint = undefined;
  mutate(() => {
    const layer = ensureCanvas();
    layer.items.push(item);
    selectedFrameId = layer.id;
    selectedConnectionId = selectedStoryId = undefined;
    chooseItems([item]);
  });
  if (type === 'text') editCanvasText(item);
}

function editCanvasText(item) {
  const element = world.querySelector('[data-item-id="' + item.id + '"]');
  if (!element || item.locked) return;
  const input = document.createElement('textarea');
  input.id = 'inline-text';
  input.setAttribute('aria-label', 'Edit canvas text');
  input.maxLength = 500;
  input.value = item.text;
  element.replaceChildren(input);
  input.onpointerdown = event => event.stopPropagation();
  input.onkeydown = event => {
    event.stopPropagation();
    if (event.key === 'Escape') input.value = item.text;
    else if (event.key !== 'Enter' || event.shiftKey) return;
    event.preventDefault();
    input.blur();
  };
  input.onblur = () => {
    if (item.text !== input.value) {
      const height = input.scrollHeight;
      mutate(() => {
        item.text = input.value;
        item.h = Math.max(item.h, height);
      });
    } else renderWorld(world, true);
  };
  input.focus({ preventScroll: true });
  input.select();
}

function transferItems(source, destination, items) {
  for (const item of items) {
    item.x += source.x - destination.x;
    item.y += source.y - destination.y;
    if (item.type === 'text' && !item.fontSize) item.fontSize = Math.round(clamp(source.w * .042, 12, 36));
    destination.items.push(item);
  }
  source.items = source.items.filter(item => !items.includes(item));
  for (const stop of storySteps(deck)) {
    if (stop.target.type === 'object' && items.some(item => item.id === stop.target.itemId)) {
      stop.target.frameId = destination.id;
    }
  }
  selectedFrameId = destination.id;
  chooseItems(items);
  if (source.free && !source.items.length) clearFreeLayer(source);
}

function clearFreeLayer(layer) {
  deck.frames = deck.frames.filter(frame => frame !== layer);
  if (selectedFrameId === layer.id) selectedFrameId = undefined;
  if (!deck.frames.length) {
    for (const { node, siblings, index } of storyEntries(deck).reverse()) {
      if (node.automatic && node.target.type === 'canvas') siblings.splice(index, 1);
    }
  }
}

function wrapSelection(source, items) {
  const box = boundsForFrames(items);
  const frame = newFrame({ title: '', x: box.x - 32, y: box.y - 32, w: box.w + 64, h: box.h + 64 });
  deck.frames.push(frame);
  deck.story.push(newStop({ type: 'frame', frameId: frame.id }, {
    title: items.find(item => item.text)?.text.slice(0, 60) || 'New frame', automatic: true,
  }));
  transferItems(source, frame, items);
}

function finishPlacement(moving) {
  const source = selectedFrame();
  const items = moving.map(entry => entry.item);
  const inside = frame => items.every(item => {
    const x = source.x + item.x - frame.x, y = source.y + item.y - frame.y;
    return x >= 0 && y >= 0 && x + item.w <= frame.w && y + item.h <= frame.h;
  });
  if (!source.free && inside(source)) return;
  const destination = regularFrames().reverse().find(inside);
  if (destination) transferItems(source, destination, items);
  else if (!source.free) transferItems(source, ensureCanvas(), items);
}

function chooseItems(items) {
  selectedIds.clear();
  for (const item of items) selectedIds.add(item.id);
  selectedItemId = items.at(-1)?.id;
}

function arrange(frame, items, action) {
  const horizontal = ['left', 'right', 'across', 'center'].includes(action);
  const axis = horizontal ? 'x' : 'y';
  const size = horizontal ? 'w' : 'h';
  const start = Math.min(...items.map(item => item[axis]));
  const end = Math.max(...items.map(item => item[axis] + item[size]));
  if (action === 'across' || action === 'down') {
    const gap = (end - start - items.reduce((sum, item) => sum + item[size], 0)) / (items.length - 1);
    let cursor = start;
    for (const item of items.sort((a, b) => a[axis] - b[axis])) {
      item[axis] = Math.round(cursor);
      cursor += item[size] + gap;
    }
  } else if (action === 'front' || action === 'back') {
    const other = frame.items.filter(item => !items.includes(item));
    frame.items = action === 'front' ? [...other, ...items] : [...items, ...other];
  } else if (action === 'duplicate') {
    const offset = (axis, size) => {
      const room = frame[size] - Math.max(...items.map(item => item[axis] + item[size]));
      return room >= 16 ? 16 : -Math.min(16, Math.max(0, Math.min(...items.map(item => item[axis]))));
    };
    const dx = frame.free ? 20 : offset('x', 'w'), dy = frame.free ? 20 : offset('y', 'h');
    const copies = items.map(item => newItem(item.type, { ...item, x: item.x + dx, y: item.y + dy }));
    frame.items.push(...copies);
    chooseItems(copies);
  } else {
    const fraction = ['center', 'middle'].includes(action) ? 0.5 : ['right', 'bottom'].includes(action) ? 1 : 0;
    for (const item of items) item[axis] = Math.round(start + fraction * (end - start - item[size]));
  }
}

function addArrangeControls(frame) {
  const items = selection();
  const editable = items.filter(item => !item.locked);
  const locked = editable.length !== items.length;
  const actions = { duplicate: 'Duplicate', lock: locked ? 'Unlock' : 'Lock', front: 'To front', back: 'To back' };
  if (editable.length) {
    if (frame.free) actions.wrap = 'Frame selection';
    else actions.detach = 'Detach';
    actions.zoom = 'Zoom stop';
  }
  if (editable.length > 1) Object.assign(actions, {
    left: 'Left', center: 'Center', right: 'Right', top: 'Top', middle: 'Middle', bottom: 'Bottom',
  });
  if (editable.length > 2) Object.assign(actions, { across: 'Space ↔', down: 'Space ↕' });
  if (items.length > 1 && editable.length) actions.remove = 'Delete';
  const group = document.createElement('div');
  group.className = 'field-group';
  group.innerHTML = '<h3>' + (items.length > 1 ? items.length + ' selected' : 'Arrange') + '</h3>' +
    (locked ? '<p class="inspector-hint">Locked objects stay in place.</p>' : '') +
    '<div class="arrange">' + Object.entries(actions).map(([key, label]) =>
      '<button class="secondary-button" data-arrange="' + key + '"' +
      (!editable.length && key !== 'lock' ? ' disabled' : '') + '>' + label + '</button>').join('') + '</div>';
  group.onclick = event => {
    const action = event.target.dataset.arrange;
    if (!action) return;
    if (action === 'remove') return deleteSelection();
    if (action === 'zoom') {
      if (editable.length === 1) return insertStop(newStop({ type: 'object', frameId: frame.id, itemId: editable[0].id }));
      const rect = boundsForFrames(editable);
      rect.x += frame.x;
      rect.y += frame.y;
      return insertStop(newStop({ type: 'region', rect }));
    }
    if (action === 'detach') return mutate(() => transferItems(frame, ensureCanvas(), editable));
    if (action === 'wrap') return mutate(() => wrapSelection(frame, editable));
    mutate(() => {
      if (action === 'lock') items.forEach(item => { item.locked = !locked; });
      else arrange(frame, editable, action);
    });
  };
  inspector.prepend(group);
}

function addStyleControls(frame, item) {
  const text = item.type === 'text';
  if (!text && item.type !== 'image') return;
  const group = document.createElement('div');
  group.className = 'field-group';
  const fields = text ? [
    ['fontSize', 'Size (px)', Math.round(clamp(frame.w * .042, 12, 36)), 6, 500],
    ['weight', 'Weight', 680, 100, 900], ['spacing', 'Letter gap (px)', 0, -5, 50],
  ] : [
    ['zoom', 'Zoom (%)', 100, 100, 600], ['cropX', 'Across (%)', 50, 0, 100], ['cropY', 'Down (%)', 50, 0, 100],
  ];
  group.innerHTML = '<h3>' + (text ? 'Typography' : 'Crop image') + '</h3>' +
    '<div class="geometry-grid">' + fields.map(([key, label, initial, min]) =>
      field(label, key, item[key] ?? initial, { type: 'number', min })).join('') +
    (text ? '<label class="field-label"><span>Alignment</span><select id="align">' +
      ['left', 'center', 'right'].map(value => '<option' + (item.align === value ? ' selected' : '') + '>' + value + '</option>').join('') +
      '</select></label>' : '') + '</div>' +
    (text ? '<div class="arrange"><button class="secondary-button" id="copy-style">Copy style</button><button class="secondary-button" id="paste-style">Paste style</button></div>'
      : '<button class="secondary-button" id="reset-crop">Reset crop</button>');
  inspector.firstElementChild.after(group);
  for (const [key, , initial, min, max] of fields) {
    byId(key).max = max;
    bindField(key, item, key, value => value ? clamp(Math.round(Number(value)), min, max) : initial);
  }
  if (text) {
    bindField('align', item, 'align');
    byId('paste-style').disabled = !copiedStyle;
    byId('copy-style').onclick = () => {
      copiedStyle = Object.fromEntries(['fontSize', 'spacing', 'weight', 'align', 'color'].map(key => [key, item[key]]));
      byId('paste-style').disabled = false;
      notify('Style copied. Select another text box to paste.');
    };
    byId('paste-style').onclick = () => mutate(() => Object.assign(item, copiedStyle));
  } else {
    byId('reset-crop').onclick = () => mutate(() => {
      delete item.zoom;
      delete item.cropX;
      delete item.cropY;
    });
  }
}

function layoutItems(layout) {
  const labels = layout === 'compare' ? ['Before', 'After'] : ['Discover', 'Build', 'Share'];
  const stride = 510 / labels.length;
  return labels.flatMap((text, i) => {
    const x = 31 + stride * i;
    const w = stride - 12;
    return [
      newItem('shape', { x, y: 145, w, h: 136, color: ['#e7dfff', '#c4f4e7', '#ffe4ba'][i] }),
      newItem('text', { x, y: 169, w, h: 32, text: '0' + (i + 1), fontSize: 16, align: 'center', color: '#584292' }),
      newItem('text', { x, y: 205, w, h: 56, text, fontSize: 23, align: 'center' }),
    ];
  });
}

function notify(message) {
  const toast = byId('toast');
  if (!toast) return;
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, 3500);
}

function saveStatus(message, failed = false) {
  const status = byId('save-status');
  status.classList.toggle('save-error', failed);
  status.querySelector('span').textContent = message;
  status.title = message;
}

function persist() {
  if (remotePage) return sharing?.changed(deck);
  if (library) {
    const number = ++saveNumber;
    saveStatus('Saving…');
    library.save(deck).then(ok => {
      if (ok && number === saveNumber) saveStatus('Saved locally');
    });
    return;
  }
  const status = byId('save-status');
  const result = savedDeck.error || saveConflict ? {} : saveDeck(deck, savedDeck.snapshot);
  if (result.snapshot !== undefined) savedDeck.snapshot = result.snapshot;
  if (result.conflict) saveConflict = true;
  const message = savedDeck.error ? 'Autosave paused · saved deck needs recovery'
    : saveConflict ? 'Autosave paused · another tab saved a deck'
    : result.unavailable ? 'Local save unavailable' : 'Saved locally';
  status.classList.toggle('save-error', Boolean(savedDeck.error || saveConflict || result.unavailable));
  status.querySelector('span').textContent = message;
  status.title = savedDeck.error ?? message;
  byId('recover-saved').hidden = !savedDeck.error;
  byId('download-saved').hidden = !savedDeck.error || savedDeck.raw === null;
}

function mutate(update, inspect = true) {
  history.record(deck);
  update();
  persist();
  render(inspect);
}

function stepHistory(action) {
  const snapshot = history[action](deck);
  if (!snapshot) return;
  if (picking()) setTool('select');
  deck = snapshot;
  pathPicked = [];
  if (!selectedFrame()) selectedFrameId = deck.frames[0]?.id;
  if (!selectedItem()) selectedItemId = undefined;
  if (!selectedStory()) selectedStoryId = undefined;
  if (!selectedConnection()) selectedConnectionId = undefined;
  persist();
  render();
}

function setSelection(frameId, itemId) {
  selectedStoryId = undefined;
  selectedConnectionId = undefined;
  selectedFrameId = frameId;
  selectedIds.clear();
  selectedItemId = itemId;
  inspectorTab = 'frame';
  render();
}

function storyTitle(node) {
  if (node.type === 'section') return node.title || 'Untitled section';
  const frame = deck.frames.find(({ id }) => id === node.target.frameId);
  const item = frame?.items.find(({ id }) => id === node.target.itemId);
  return node.title || (node.target.type === 'frame' ? frame?.title || 'Missing frame'
    : node.target.type === 'object' ? item?.text.trim().slice(0, 60) || itemLabels[item?.type] || 'Missing object'
    : node.target.type === 'wide' ? 'Zoom out' : targetLabels[node.target.type]);
}

function renderStory() {
  const count = regularFrames().length;
  const entries = storyEntries(deck);
  const steps = entries.filter(({ node }) => node.type === 'stop');
  const positions = new Map(steps.map(({ node }, index) => [node.id, index + 1]));
  const active = selectedStoryId ?? (!selectedConnectionId ? activeStop()?.id : undefined);
  byId('story-count').textContent = steps.length;
  byId('status-frames').textContent = `${count} ${count === 1 ? 'frame' : 'frames'} on canvas`;
  storyList.innerHTML = entries.filter(({ ancestors }) => !ancestors.some((id) => collapsedSections.has(id)))
    .map(({ node, depth }) => {
      const current = node.id === active;
      const title = escapeHtml(storyTitle(node));
      const common = `class="story-row${current ? ' selected' : ''}${node.type === 'section' ? ' story-section' : ''}" draggable="true"
        data-id="${node.id}" style="--story-depth:${depth}"`;
      if (node.type === 'section') {
        return `<div ${common}><button class="section-toggle icon-button" data-section-toggle="${node.id}"
          aria-label="Toggle ${title}" aria-expanded="${!collapsedSections.has(node.id)}">${icon('chevron-right')}</button>
          <button class="story-select"${current ? ' aria-current="true"' : ''}><strong>${title}</strong></button>
          ${icon('grip')}</div>`;
      }
      const frame = node.target.type === 'frame' ? deck.frames.find(({ id }) => id === node.target.frameId) : undefined;
      const missing = !viewForStop(deck, node);
      const label = missing ? 'Repair target' : node.target.type === 'wide'
        ? `${node.target.frameIds.length} frames` : targetLabels[node.target.type];
      return `<div ${common}>
        <button class="story-select"${current ? ' aria-current="step"' : ''}>
          <span class="story-number">${String(positions.get(node.id)).padStart(2, '0')}</span>
          <span class="story-thumb ${frame ? `theme-${frame.theme}` : 'overview-thumb'}" aria-hidden="true">
            ${frame ? '<span class="thumb-mark"></span>' : icon(missing ? 'close' : 'fit')}
          </span>
          <span class="story-text"><strong>${title}</strong><small>${label}</small></span>
        </button>
        ${icon('grip')}
      </div>`;
    }).join('') || '<p class="story-empty">Place an idea on the canvas or add a frame.</p>';
}

function artMarkup(illustration) {
  if (!illustration) return '';
  return `<div class="frame-art ${illustration}" aria-hidden="true">
    <i class="orbit-ring ring-1"></i><i class="orbit-ring ring-2"></i><i class="orbit-ring ring-3"></i>
    <i class="orbit-core"></i><i class="orbit-star star-1"></i>
    <i class="orbit-star star-2"></i><i class="orbit-star star-3"></i><i class="frame-mark"></i>
  </div>`;
}

function itemMarkup(item, editing) {
  const selected = editing && selectedIds.has(item.id);
  const typography = item.type !== 'text' ? '' :
    (item.fontSize ? 'font-size:' + px(item.fontSize) + ';' : '') +
    (item.weight ? 'font-weight:' + item.weight + ';' : '') +
    'letter-spacing:' + px(item.spacing ?? 0) + ';text-align:' + (item.align ?? 'left');
  const focus = (item.cropX ?? 50) + '% ' + (item.cropY ?? 50) + '%';
  const crop = item.zoom || item.cropX != null || item.cropY != null
    ? 'object-fit:cover;object-position:' + focus + ';transform-origin:' + focus + ';transform:scale(' + ((item.zoom ?? 100) / 100) + ')' : '';
  const color = item.type === 'text' ? 'color' : item.type === 'arrow' ? '--arrow-color' : 'background-color';
  const content = item.type === 'image' && item.src
    ? `<img style="${crop}" src="${escapeHtml(item.src)}" alt="${escapeHtml(item.text)}" draggable="false" referrerpolicy="no-referrer">`
    : item.type === 'text' ? escapeHtml(item.text) : '';
  return `<div class="frame-item item-${item.type}${selected ? ' selected' : ''}" data-item-id="${item.id}"
    ${item.type === 'arrow' ? `data-direction="${item.direction}"` : ''}
    style="left:${px(item.x)};top:${px(item.y)};width:${px(item.w)};height:${px(item.h)};${color}:${item.color};${typography}">${content}</div>`;
}

function pathMarkup() {
  const steps = storySteps(deck).map((stop) => ({ stop, view: viewForStop(deck, stop) })).filter(({ view }) => view);
  return steps.slice(1).map(({ stop, view }, index) => {
    const from = steps[index].view;
    const { start, end, control } = motionCurve(from.rect, view.rect, stop.transition.bend);
    return `<path data-edge-from="${from.frameIds.join(' ')}" data-edge-to="${view.frameIds.join(' ')}"
      d="M${start.x} ${start.y} Q${control.x} ${control.y} ${end.x} ${end.y}"/>`;
  }).join('');
}

function connectionLine(from, to) {
  const a = { x: from.x + from.w / 2, y: from.y + from.h / 2 };
  const b = { x: to.x + to.w / 2, y: to.y + to.h / 2 };
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = Math.hypot(dx, dy);
  const fromFraction = Math.min(from.w / (2 * Math.abs(dx)), from.h / (2 * Math.abs(dy)));
  const toFraction = Math.min(to.w / (2 * Math.abs(dx)), to.h / (2 * Math.abs(dy)));
  if (length * (1 - fromFraction - toFraction) > 16) {
    const spacing = 3 / length;
    const start = { x: a.x + dx * (fromFraction + spacing), y: a.y + dy * (fromFraction + spacing) };
    const end = { x: b.x - dx * (toFraction + spacing), y: b.y - dy * (toFraction + spacing) };
    return { d: `M${start.x} ${start.y} L${end.x} ${end.y}`, x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 };
  }
  const height = Math.min(from.y, to.y) - 65;
  const x = (a.x + b.x) / 2;
  const startX = a.x - Math.min(20, from.w / 4);
  const endX = b.x + Math.min(20, to.w / 4);
  const middle = pointOnCurve({
    start: { x: startX, y: from.y - 3 }, end: { x: endX, y: to.y - 3 }, control: { x, y: height },
  }, 0.5);
  return { d: `M${startX} ${from.y - 3} Q${x} ${height} ${endX} ${to.y - 3}`, ...middle };
}

function renderConnections(scope, editing) {
  const frames = new Map(deck.frames.map((frame) => [frame.id, frame]));
  const connections = deck.connections.map((connection) => {
    const { d, x, y } = connectionLine(frames.get(connection.from), frames.get(connection.to));
    const active = editing && connection.id === selectedConnectionId;
    return `<g class="connection${active ? ' selected' : ''}" data-connection-id="${connection.id}" data-from="${connection.from}" data-to="${connection.to}">
      <path class="connection-line" d="${d}" marker-end="url(#arrowhead-${scope})"/>
      ${editing ? `<path class="connection-hit" d="${d}"/>` : ''}
      ${connection.label ? `<text x="${x}" y="${y - 10}" text-anchor="middle">${escapeHtml(connection.label)}</text>` : ''}
    </g>`;
  }).join('');
  return `<svg class="connection-layer${editing ? ' editable' : ''}" aria-hidden="true" width="1" height="1">
    <defs><marker id="arrowhead-${scope}" markerWidth="12" markerHeight="12" refX="10" refY="6"
      markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0 L12 6 L0 12 Z"/></marker></defs>
    ${connections}
  </svg>`;
}

function renderWorld(target, editing) {
  const route = `<svg class="route-lines" aria-hidden="true" width="1" height="1">${pathMarkup()}</svg>`;
  const stop = activeStop();
  const playable = storySteps(deck).filter((entry) => viewForStop(deck, entry));
  const index = playable.indexOf(stop);
  let handle = '';
  if (editing && tool === 'path' && index > 0) {
    const from = viewForStop(deck, playable[index - 1]);
    const to = viewForStop(deck, stop);
    const midpoint = pointOnCurve(motionCurve(from.rect, to.rect, stop.transition.bend), 0.5);
    handle = `<span class="bend-handle" data-bend title="Drag to bend this camera move"
      style="left:${px(midpoint.x)};top:${px(midpoint.y)};--handle-scale:${1 / camera.scale}"></span>`;
  }
  const positions = new Map();
  playable.forEach(({ target }, index) => {
    if (target.type === 'frame' && !positions.has(target.frameId)) positions.set(target.frameId, index + 1);
  });
  const selectedView = editing && selectedStoryId && stop && viewForStop(deck, stop);
  const region = editing && (regionDraft?.rect ?? (stop?.target.type === 'region' && selectedStoryId ? stop.target.rect : null));
  if (region) {
    handle += `<div class="region-outline" aria-hidden="true" style="left:${px(region.x)};top:${px(region.y)};width:${px(region.w)};height:${px(region.h)}"></div>`;
  }
  target.innerHTML = route + renderConnections(target.id, editing) + deck.frames.map((frame) => {
    const selected = editing && !selectedStoryId && !selectedConnectionId && frame.id === selectedFrameId;
    const item = selected ? selectedItem() : undefined;
    const picked = editing && (tool === 'path'
      ? pathPicked.includes(frameStop(deck, frame.id)?.id) : builder?.frameIds.includes(frame.id));
    const overviewMember = selectedView && selectedView.frameIds.includes(frame.id);
    const position = positions.get(frame.id);
    const number = position ? String(position).padStart(2, '0') : '·';
    return `<article class="frame ${frame.free ? 'free-layer ' : ''}theme-${frame.theme}${selected ? ' selected' : ''}${picked ? ' path-picked' : ''}${overviewMember ? ' overview-member' : ''}${frame.illustration ? ' illustrated' : ''}"
      data-frame-id="${frame.id}" style="left:${px(frame.x)};top:${px(frame.y)};width:${px(frame.w)};height:${px(frame.h)}"
      aria-label="${escapeHtml(frame.title || 'Untitled frame')}">
      ${editing && !frame.free ? `<span class="frame-index" aria-hidden="true">${number}</span>` : ''}
      <div class="frame-content${editing && drag?.moving?.length && selected ? ' moving-items' : ''}">
        ${artMarkup(frame.illustration)}
        ${frame.eyebrow ? `<span class="frame-kicker">${escapeHtml(frame.eyebrow)}</span>` : ''}
        <h2 class="frame-title">${escapeHtml(frame.title)}</h2>
        ${frame.subtitle ? `<p class="frame-subtitle">${escapeHtml(frame.subtitle)}</p>` : ''}
        ${frame.items.map((item) => itemMarkup(item, editing)).join('')}
      </div>
      ${selected && !frame.free && !item && tool === 'select' ? '<span class="resize-handle" data-resize aria-hidden="true"></span>' : ''}
      ${item && !item.locked && selectedIds.size === 1 ? `<span class="resize-handle item-resize" data-resize data-item-id="${item.id}"
        style="left:${px(item.x + item.w)};top:${px(item.y + item.h)};--handle-scale:${1 / camera.scale}"
        aria-hidden="true"></span>` : ''}
      ${!editing ? `<button class="frame-jump" aria-label="${position ? `Go to frame ${position}` : 'View frame'}: ${escapeHtml(frame.title || 'Untitled frame')}"></button>` : ''}
    </article>`;
  }).join('') + handle;
}

function field(label, id, value, options = {}) {
  const markup = options.multiline
    ? `<textarea id="${id}" rows="2" maxlength="500">${escapeHtml(value)}</textarea>`
    : `<input id="${id}" type="${options.type ?? 'text'}" value="${escapeHtml(value)}"
        ${options.type === 'number' ? `step="1" ${options.min === undefined ? '' : `min="${options.min}"`}` : `maxlength="${options.maxLength ?? 160}"`}>`;
  return `<label class="field-label" for="${id}"><span>${label}</span>${markup}</label>`;
}

function actionButton(id, symbol, label, disabled = false) {
  return `<button class="secondary-button inspector-action" id="${id}" ${disabled ? 'disabled' : ''} title="${label}">${icon(symbol)}<span>${label}</span></button>`;
}

function geometryFields(target, sizing) {
  return `<div class="geometry-grid">${field('X', 'field-x', Math.round(target.x), { type: 'number' })}
    ${field('Y', 'field-y', Math.round(target.y), { type: 'number' })}
    ${field('W', 'field-w', Math.round(target.w), { type: 'number', min: sizing })}
    ${field('H', 'field-h', Math.round(target.h), { type: 'number', min: sizing })}</div>`;
}

function bindField(id, target, key, convert = (value) => value) {
  byId(id).addEventListener('change', (event) => {
    const value = convert(event.target.value, target[key]);
    if (value !== target[key]) {
      mutate(() => { target[key] = value; }, false);
      event.target.value = value;
    } else {
      event.target.value = value;
    }
  });
}

function bindGeometry(target, minimum) {
  for (const key of ['x', 'y', 'w', 'h']) {
    bindField(`field-${key}`, target, key, (raw, fallback) => {
      if (!raw.trim() || !Number.isFinite(Number(raw))) return fallback;
      return key === 'w' || key === 'h'
        ? clamp(Number(raw), minimum, 100000)
        : clamp(Number(raw), -10000000, 10000000);
    });
  }
}

function motionFields(stop) {
  const playable = storySteps(deck).filter((entry) => viewForStop(deck, entry));
  if (!stop || playable.indexOf(stop) === -1) return '';
  const label = playable.indexOf(stop) === 0 ? 'Camera move from overview' : 'Camera move into this stop';
  return `<div class="field-group motion-fields"><h3>${label}</h3>
    <div class="geometry-grid">
      ${field('Bend', 'motion-bend', stop.transition.bend, { type: 'number' })}
      ${field('Time (ms)', 'motion-duration', stop.transition.duration, { type: 'number', min: 100 })}
    </div>
    ${actionButton('preview-move', 'play', 'Preview move')}
  </div>`;
}

function bindMotionFields(stop) {
  if (!byId('motion-bend')) return;
  for (const [key, min, max] of [['bend', -2000, 2000], ['duration', 100, 4000]]) {
    bindField(`motion-${key}`, stop.transition, key, (raw, fallback) =>
      raw.trim() && Number.isFinite(Number(raw)) ? Math.round(clamp(Number(raw), min, max)) : fallback);
  }
  byId('preview-move').onclick = () => {
    const index = storySteps(deck).filter((entry) => viewForStop(deck, entry)).indexOf(stop);
    startPresentation(index - 1);
    requestAnimationFrame(() => { if (presentation.open) movePresentation(index); });
  };
}

function storyOrderFields(node, prefix) {
  const entry = node && storyEntry(node.id);
  if (!entry) return '';
  const sections = storyEntries(deck).filter((candidate) =>
    candidate.node.type === 'section' && candidate.node !== node && !candidate.ancestors.includes(node.id) &&
    canMoveTo(entry, candidate));
  return `<div class="field-group"><h3>Story order</h3>
    <label class="field-label"><span>Section</span><select id="story-parent">
      <option value="">Top level</option>
      ${sections.map((candidate) => `<option value="${candidate.node.id}"${entry.parent === candidate.node ? ' selected' : ''}>
        ${escapeHtml('↳ '.repeat(candidate.depth) + storyTitle(candidate.node))}</option>`).join('')}
    </select></label>
    <div class="action-grid">
      ${actionButton(`move-${prefix}-up`, 'arrow-up', 'Move earlier', entry.index === 0)}
      ${actionButton(`move-${prefix}-down`, 'arrow-down', 'Move later', entry.index === entry.siblings.length - 1)}
    </div>
  </div>`;
}

function bindStoryOrder(node, prefix) {
  if (!node) return;
  byId(`move-${prefix}-up`).onclick = () => moveStoryBy(node.id, -1);
  byId(`move-${prefix}-down`).onclick = () => moveStoryBy(node.id, 1);
  byId('story-parent').onchange = (event) => moveToSection(node.id, event.target.value);
}

function renderStoryInspector(node) {
  const section = node.type === 'section';
  const wide = node.target?.type === 'wide';
  const view = !section && viewForStop(deck, node);
  const titleField = wide ? 'overview-title' : 'stop-title';
  const titleOptions = { type: 'text' };
  const attachedFrame = node.target?.type === 'frame' && deck.frames.find(({ id }) => id === node.target.frameId);
  const animating = inspectorTab === 'animations';
  byId('inspector-tabs').innerHTML = section ? '' : `
    ${attachedFrame ? '<button class="inspector-tab" id="frame-tab">Frame</button>' : ''}
    <button class="inspector-tab${animating ? '' : ' selected'}" id="stop-details-tab"${animating ? '' : ' aria-current="true"'}>Stop</button>
    <button class="inspector-tab${animating ? ' selected' : ''}" id="animation-tab"${animating ? ' aria-current="true"' : ''}>Animate</button>`;
  if (attachedFrame) byId('frame-tab').onclick = () => setSelection(attachedFrame.id);
  if (!section) {
    byId('stop-details-tab').onclick = () => selectStory(node, true);
    byId('animation-tab').onclick = () => openAnimations(node);
  }
  if (!section && animating) {
    renderAnimationInspector(node);
    return;
  }
  inspector.innerHTML = `<div class="field-group">
    <h3>${section ? 'Section' : wide ? 'Zoom-out step' : 'Story stop'}</h3>
    ${field('Title', titleField, node.title, titleOptions)}
    ${!section ? `<p class="inspector-hint">${escapeHtml(targetLabels[node.target.type])}${node.title ? '' : ` · ${escapeHtml(storyTitle(node))}`}</p>
      ${view ? '' : '<p class="stop-missing" role="status">This target is missing. Choose a new target to include this stop in playback.</p>'}
      ${wide ? `<ul class="overview-members">${overviewFrames(node).map((frame) => `<li>${escapeHtml(frame.title || 'Untitled frame')}</li>`).join('')}</ul>` : ''}
      <div class="action-grid">
        ${actionButton('retarget-stop', 'fit', view ? 'Change target' : 'Repair target')}
        ${actionButton('preview-overview', 'play', 'Preview stop', !view)}
        ${wide ? actionButton('edit-overview', 'layout', 'Choose frames') : ''}
      </div>`
      : actionButton('add-child-stop', 'plus', 'Add stop inside')}
    </div>
    ${node.target?.type === 'region' ? `<div class="field-group"><h3>Region bounds</h3>${geometryFields(node.target.rect, 1)}</div>` : ''}
    ${!section ? `<div class="field-group"><label class="field-label"><span>Presenter notes · private</span>
      <textarea id="stop-notes" maxlength="10000" rows="4" placeholder="What do you want to say?">${escapeHtml(node.notes)}</textarea>
    </label></div>${motionFields(node)}` : ''}
    ${storyOrderFields(node, 'stop')}
    <div class="field-group action-grid">
      ${!section ? actionButton('duplicate-stop', 'copy', 'Duplicate stop') : ''}
      ${actionButton('delete-overview', 'trash', section ? 'Remove section' : 'Delete stop')}
    </div>`;
  bindField(titleField, node, 'title');
  bindStoryOrder(node, 'stop');
  byId('delete-overview').onclick = deleteSelection;
  if (section) {
    byId('add-child-stop').onclick = () => openStopDialog();
    return;
  }
  bindField('stop-notes', node, 'notes');
  bindMotionFields(node);
  if (node.target.type === 'region') bindGeometry(node.target.rect, 1);
  if (wide) byId('edit-overview').onclick = () => beginBuilder('group', node);
  byId('retarget-stop').onclick = () => openStopDialog(node);
  byId('preview-overview').onclick = () => startPresentation(
    storySteps(deck).filter((entry) => viewForStop(deck, entry)).indexOf(node));
  byId('duplicate-stop').onclick = () => {
    const copy = newStop(structuredClone(node.target), {
      title: `${storyTitle(node)} copy`, transition: node.transition,
    });
    copy.notes = node.notes;
    copy.effects = node.effects.map(({ itemId, kind }) => newEffect(itemId, kind));
    copy.visibility = structuredClone(node.visibility);
    insertStop(copy);
  };
}

function effectOptions(kind) {
  return Object.entries(EFFECT_LABELS).map(([value, name]) =>
    `<option value="${value}"${kind === value ? ' selected' : ''}>${name}</option>`).join('');
}

function openAnimations(stop, itemId) {
  if (!stop) return;
  animationObject = itemId ?? animationObject;
  selectStory(stop, true, 'animations');
}

function renderAnimationInspector(stop) {
  const objects = objectsInStop(deck, stop);
  const labels = new Map(objects.map(({ frame, item }) => [
    item.id, `${item.text.trim().slice(0, 60) || itemLabels[item.type]} · ${frame.title || 'Untitled frame'}`,
  ]));
  const { initial } = timelineForStop(deck, stop);
  inspector.innerHTML = `<div class="field-group">
    <h3>Animate this stop</h3>
    <p class="inspector-hint">Each click plays the next effect before the camera moves on.</p>
    <label class="field-label"><span>Object</span><select id="animation-object" ${objects.length ? '' : 'disabled'}>
      ${objects.map(({ item }) => `<option value="${item.id}">${escapeHtml(labels.get(item.id))}</option>`).join('')}
    </select></label>
    ${objects.length ? '' : '<p class="inspector-hint">Add a text box, shape, or image in this view to animate it.</p>'}
    <label class="field-label"><span>Effect</span><select id="animation-kind">${effectOptions(animationKind)}</select></label>
    ${actionButton('add-effect', 'plus', 'Add effect', !objects.length)}
  </div>
  ${stop.effects.length ? `<div class="field-group"><h3>Playback order</h3>
    <ol class="effect-list">${stop.effects.map((effect, index) => `<li data-effect-id="${effect.id}">
      <label class="field-label"><span>${escapeHtml(labels.get(effect.itemId) ?? 'Object unavailable at this stop')}</span>
        <select data-effect-kind>${effectOptions(effect.kind)}</select></label>
      <div class="effect-actions">
        <button class="icon-button" data-effect-command="earlier" aria-label="Move effect ${index + 1} earlier" ${index === 0 ? 'disabled' : ''}>${icon('arrow-up')}</button>
        <button class="icon-button" data-effect-command="later" aria-label="Move effect ${index + 1} later" ${index === stop.effects.length - 1 ? 'disabled' : ''}>${icon('arrow-down')}</button>
        <button class="icon-button" data-effect-command="remove" aria-label="Remove effect ${index + 1}">${icon('trash')}</button>
      </div>
    </li>`).join('')}</ol>
    ${initial.size ? `<h3>Before the first click</h3>
      ${[...initial].map(([itemId, visible]) => `<label class="starting-visibility">
        <input type="checkbox" data-start-visible="${itemId}" ${visible ? 'checked' : ''}>
        <span>Show ${escapeHtml(labels.get(itemId))} at start</span>
      </label>`).join('')}` : ''}
    ${actionButton('preview-animations', 'play', 'Preview animations', !initial.size)}
  </div>` : ''}`;
  const picker = byId('animation-object');
  if (labels.has(animationObject)) picker.value = animationObject;
  picker.onchange = () => { animationObject = picker.value; };
  byId('animation-kind').onchange = (event) => { animationKind = event.target.value; };
  byId('add-effect').onclick = () => {
    const itemId = picker.value;
    if (!labels.has(itemId)) return;
    animationObject = itemId;
    mutate(() => {
      if (!stop.effects.some((effect) => effect.itemId === itemId)) {
        stop.visibility.push({ itemId, visible: animationKind === 'fade-out' });
      }
      stop.effects.push(newEffect(itemId, animationKind));
    });
    byId('add-effect').focus();
  };
  inspector.querySelectorAll('[data-effect-id]').forEach((row) => {
    const index = stop.effects.findIndex(({ id }) => id === row.dataset.effectId);
    const effect = stop.effects[index];
    bindEffectRow(stop, row, effect, index);
  });
  inspector.querySelectorAll('[data-start-visible]').forEach((box) => {
    box.onchange = () => mutate(() => {
      const itemId = box.dataset.startVisible;
      const entry = stop.visibility.find((state) => state.itemId === itemId);
      if (entry) entry.visible = box.checked;
      else stop.visibility.push({ itemId, visible: box.checked });
    }, false);
  });
  const preview = byId('preview-animations');
  if (preview) preview.onclick = () => {
    const index = storySteps(deck).filter((entry) => viewForStop(deck, entry)).indexOf(stop);
    startPresentation(index);
  };
}

function bindEffectRow(stop, row, effect, index) {
  row.querySelector('[data-effect-kind]').onchange = (event) => {
    mutate(() => { effect.kind = event.target.value; }, false);
  };
  row.querySelectorAll('[data-effect-command]').forEach((button) => {
    button.onclick = () => {
      const command = button.dataset.effectCommand;
      mutate(() => {
        stop.effects.splice(index, 1);
        if (command === 'remove') {
          if (!stop.effects.some(({ itemId }) => itemId === effect.itemId)) {
            stop.visibility = stop.visibility.filter(({ itemId }) => itemId !== effect.itemId);
          }
        } else stop.effects.splice(index + (command === 'earlier' ? -1 : 1), 0, effect);
      });
      const updatedRow = inspector.querySelector(`[data-effect-id="${effect.id}"]`);
      const next = updatedRow?.querySelector(`[data-effect-command="${command}"]:not(:disabled)`)
        ?? updatedRow?.querySelector('[data-effect-kind]') ?? byId('add-effect');
      next.focus();
    };
  });
}

function renderConnectionInspector(connection) {
  const title = (id) => escapeHtml(deck.frames.find((frame) => frame.id === id)?.title || 'Untitled frame');
  inspector.innerHTML = `<div class="field-group">
    <h3>Frame connection</h3>
    <p class="connection-endpoints">${title(connection.from)} → ${title(connection.to)}</p>
    ${field('Label', 'connection-label', connection.label, { maxLength: 60 })}
    <div class="action-grid">
      ${actionButton('reverse-connection', 'arrow-left', 'Reverse arrow')}
      ${actionButton('delete-connection', 'trash', 'Delete arrow')}
    </div>
  </div>`;
  bindField('connection-label', connection, 'label');
  byId('reverse-connection').onclick = () => mutate(() => {
    [connection.from, connection.to] = [connection.to, connection.from];
  });
  byId('delete-connection').onclick = deleteSelection;
}

function renderInspector() {
  const entry = selectedStory();
  const connection = selectedConnection();
  if (entry || connection) {
    byId('inspector-tabs').replaceChildren();
    if (entry) renderStoryInspector(entry);
    else renderConnectionInspector(connection);
    return;
  }
  const frame = selectedFrame();
  const item = selectedItem();
  const stop = frame && frameStop(deck, frame.id);
  byId('inspector-tabs').innerHTML = frame ? `
    <button class="inspector-tab${!item && inspectorTab === 'frame' ? ' selected' : ''}" id="frame-tab">${frame.free ? 'Canvas' : 'Frame'}</button>
    <button class="inspector-tab${item || inspectorTab === 'elements' ? ' selected' : ''}" id="elements-tab">Elements</button>
    ${stop ? '<button class="inspector-tab" id="stop-tab">Stop</button><button class="inspector-tab" id="animation-tab">Animate</button>' : ''}` : '';
  if (!frame) {
    inspector.innerHTML = '<div class="inspector-empty"><strong>Free canvas</strong><p>Double-tap anywhere to write, or tap a spot and choose Text, Shape, Arrow or Image. Draw a view to add a camera stop.</p></div>';
    return;
  }
  byId('frame-tab').onclick = () => { setSelection(frame.id); };
  if (stop) {
    byId('stop-tab').onclick = () => selectStory(stop, true);
    byId('animation-tab').onclick = () => openAnimations(stop, item?.id);
  }
  byId('elements-tab').onclick = () => {
    inspectorTab = 'elements';
    selectedItemId = undefined;
    render();
  };
  if (item) {
    if (selectedIds.size > 1 || item.locked) {
      inspector.replaceChildren();
      addArrangeControls(frame);
      return;
    }
    const shapeTypes = ['shape', 'circle', 'line', 'arrow'];
    const shape = shapeTypes.includes(item.type);
    inspector.innerHTML = `<div class="field-group">
      <h3>${itemLabels[item.type]}</h3>
      ${item.type === 'text' ? field('Text', 'item-text', item.text, { multiline: true }) : ''}
      ${item.type === 'image' ? field('Alt text', 'item-text', item.text) : field('Color', 'item-color', item.color, { type: 'color' })}
      ${shape ? `<label class="field-label" for="shape-kind"><span>Shape</span><select id="shape-kind">
        ${shapeTypes.map((type) => `<option value="${type}"${type === item.type ? ' selected' : ''}>${itemLabels[type]}</option>`).join('')}
      </select></label>` : ''}
      ${item.type === 'arrow' ? `<label class="field-label"><span>Direction</span><select id="arrow-direction">
        ${ARROW_DIRECTIONS.map((direction) => `<option${direction === item.direction ? ' selected' : ''}>${direction}</option>`).join('')}
      </select></label>` : ''}
    </div>
    <div class="field-group"><h3>Position &amp; size</h3>${geometryFields(item, 1)}</div>
    <div class="field-group action-grid">${actionButton('delete-element', 'trash', 'Delete element')}</div>`;
    if (byId('item-text')) bindField('item-text', item, 'text');
    if (byId('item-color')) bindField('item-color', item, 'color');
    if (item.type === 'arrow') bindField('arrow-direction', item, 'direction');
    if (shape) {
      byId('shape-kind').onchange = (event) => {
        const type = event.target.value;
        mutate(() => {
          if (type === 'line') item.h = 6;
          else if (item.type === 'line') item.h = 72;
          item.type = type;
          if (type === 'arrow') item.direction = 'right';
        });
        byId('shape-kind').focus();
      };
    }
    bindGeometry(item, 1);
    addStyleControls(frame, item);
    addArrangeControls(frame);
    byId('delete-element').onclick = deleteSelection;
    return;
  }
  if (inspectorTab === 'elements' || frame.free) {
    inspector.innerHTML = `<div class="field-group"><h3>${frame.free ? 'Canvas objects' : 'Frame elements'}</h3>
      ${frame.items.map((element) => `<button class="secondary-button element-row" data-element-id="${element.id}">${escapeHtml(element.text || itemLabels[element.type])}</button>`).join('')
        || '<p class="inspector-hint">Use the toolbar to add text, shapes, or images.</p>'}
    </div>`;
    inspector.querySelectorAll('[data-element-id]').forEach((button) => {
      button.onclick = () => setSelection(frame.id, button.dataset.elementId);
    });
    return;
  }
  const connections = deck.connections.filter(({ from, to }) => from === frame.id || to === frame.id);
  inspector.innerHTML = `
    ${motionFields(stop)}
    <div class="field-group"><h3>New frame from layout</h3><div class="arrange">
      <button class="secondary-button" id="compare">Compare</button>
      <button class="secondary-button" id="process">Process</button>
    </div></div>
    <div class="field-group"><h3>Content</h3>
      ${field('Title', 'frame-title', frame.title)}
      ${field('Subtitle', 'frame-subtitle', frame.subtitle, { multiline: true })}
    </div>
    <div class="field-group"><h3>Position &amp; size</h3>${geometryFields(frame, 48)}</div>
    <div class="field-group"><h3>Appearance</h3><span class="field-caption">Frame color</span>
      <div class="palette" aria-label="Frame color">${themes.map((theme) =>
        `<button class="swatch theme-${theme}${theme === frame.theme ? ' selected' : ''}" title="${theme}" aria-label="${theme}" aria-pressed="${theme === frame.theme}" data-theme="${theme}"></button>`).join('')}</div>
    </div>
    ${storyOrderFields(stop, 'frame')}
    ${stop ? '' : `<div class="field-group">${actionButton('add-frame-stop', 'plus', 'Add frame stop')}</div>`}
    ${connections.length ? `<div class="field-group"><h3>Connections</h3><div class="connection-links">
      ${connections.map((connection) => {
        const outgoing = connection.from === frame.id;
        const other = deck.frames.find(({ id }) => id === (outgoing ? connection.to : connection.from));
        return `<button class="secondary-button inspector-action" data-select-connection="${connection.id}">
          ${escapeHtml(connection.label || `${outgoing ? 'To' : 'From'} ${other.title || 'Untitled frame'}`)}
        </button>`;
      }).join('')}
    </div></div>` : ''}
    <div class="field-group action-grid">
      ${actionButton('duplicate-frame', 'copy', 'Duplicate')}
      ${actionButton('delete-frame', 'trash', 'Delete frame')}
    </div>`;
  bindMotionFields(stop);
  bindStoryOrder(stop, 'frame');
  for (const layout of ['compare', 'process']) byId(layout).onclick = () => addFrame(layout);
  if (!stop) byId('add-frame-stop').onclick = () => insertStop(newStop({ type: 'frame', frameId: frame.id }));
  bindField('frame-title', frame, 'title');
  bindField('frame-subtitle', frame, 'subtitle');
  bindGeometry(frame, 48);
  inspector.querySelectorAll('[data-theme]').forEach((button) => {
    button.onclick = () => {
      if (button.dataset.theme !== frame.theme) mutate(() => { frame.theme = button.dataset.theme; });
    };
  });
  byId('duplicate-frame').onclick = duplicateFrame;
  byId('delete-frame').onclick = deleteSelection;
  inspector.querySelectorAll('[data-select-connection]').forEach((button) => {
    button.onclick = () => selectConnection(button.dataset.selectConnection);
  });
}

function render(inspect = true) {
  if (!selectedItemId || !selectedIds.has(selectedItemId)) {
    selectedIds.clear();
    if (selectedItemId) selectedIds.add(selectedItemId);
  }
  for (const id of selectedIds) {
    if (!selectedFrame()?.items.some(item => item.id === id)) selectedIds.delete(id);
  }
  if (document.activeElement !== byId('deck-name')) byId('deck-name').value = deck.title;
  byId('undo').disabled = !history.canUndo;
  byId('redo').disabled = !history.canRedo;
  byId('present').disabled = !storySteps(deck).some((stop) => viewForStop(deck, stop));
  byId('path-tool').disabled = storySteps(deck).length < 2 && tool !== 'path';
  byId('blank-guide').hidden = deck.frames.length > 0 || tool !== 'select';
  byId('free-canvas').setAttribute('aria-pressed', String(!selectedFrame() || !!selectedFrame().free));
  byId('group-tool').disabled = regularFrames().length < 2;
  byId('connect-tool').disabled = regularFrames().length < 2;
  const picked = builder?.frameIds.length ?? 0;
  byId('finish-builder').hidden = tool !== 'group';
  byId('finish-builder').disabled = picked < 2;
  byId('builder-hint').textContent = tool === 'group'
    ? (picked ? `${picked} selected. Tap frames to add or remove them.` : 'Tap two or more frames for this step.')
    : (picked ? 'Tap the destination frame.' : 'Tap the frame where the arrow starts.');
  byId('path-hint').textContent = 'Tap stops in playback order within a section. Drag the diamond to bend a move.';
  byId('region-controls').hidden = tool !== 'region';
  byId('save-region').disabled = !regionDraft?.rect;
  renderStory();
  renderWorld(world, true);
  if (inspect) renderInspector();
  renderMinimap();
}

function transform(target, view) {
  target.style.transform = `translate(${px(view.x)}, ${px(view.y)}) scale(${view.scale})`;
}

function fitView(target, rect, padding, maxScale) {
  const width = target.clientWidth;
  const height = target.clientHeight;
  const padX = Math.min(padding, width * 0.12);
  const padY = Math.min(padding, height * 0.12);
  const scale = Math.min(maxScale, (width - 2 * padX) / (rect.w || 1), (height - 2 * padY) / (rect.h || 1));
  return {
    x: width / 2 - (rect.x + rect.w / 2) * scale,
    y: height / 2 - (rect.y + rect.h / 2) * scale,
    scale,
  };
}

function updateCamera() {
  transform(world, camera);
  world.querySelectorAll('.bend-handle, .item-resize').forEach((handle) => {
    handle.style.setProperty('--handle-scale', 1 / camera.scale);
  });
  byId('zoom-level').textContent = `${Math.round(camera.scale * 100)}%`;
  renderMinimap();
}

function fitCanvas() {
  showContext = true;
  camera = fitView(viewport, boundsForFrames(deck.frames), 40, 0.95);
  if (!deck.frames.length) camera.scale = 1;
  updateCamera();
}

function focusFrame(frame, maxScale = 1.15) {
  showContext = false;
  camera = fitView(viewport, frame, 56, maxScale);
  updateCamera();
}

function zoomTo(value, x = viewport.clientWidth / 2, y = viewport.clientHeight / 2) {
  const scale = clamp(value, 0.01, 8);
  const ratio = scale / camera.scale;
  camera = { x: x - (x - camera.x) * ratio, y: y - (y - camera.y) * ratio, scale };
  showContext = false;
  updateCamera();
}

function renderMinimap() {
  const bounds = boundsForFrames(deck.frames);
  const scale = Math.min(115 / (bounds.w || 1), 66 / (bounds.h || 1));
  const mapX = (115 - bounds.w * scale) / 2;
  const mapY = (66 - bounds.h * scale) / 2;
  const mapRect = (x, y, w, h) => `left:${px((x - bounds.x) * scale + mapX)};top:${px((y - bounds.y) * scale + mapY)};width:${px(w * scale)};height:${px(h * scale)}`;
  byId('minimap').innerHTML = `<span class="minimap-plot">${canvasBoxes(deck.frames).map((f) =>
    `<span class="minimap-frame theme-${f.theme || 'violet'}" style="${mapRect(f.x, f.y, f.w, f.h)}"></span>`).join('')}
    <span class="minimap-camera" style="${mapRect(-camera.x / camera.scale, -camera.y / camera.scale, viewport.clientWidth / camera.scale, viewport.clientHeight / camera.scale)}"></span>
    </span><span class="minimap-caption">${icon('map')} Overview</span>`;
}

function addFrame(layout) {
  const template = ['compare', 'process'].includes(layout);
  setTool('select');
  const bounds = boundsForFrames(deck.frames);
  const frame = newFrame({
    title: template ? (layout === 'compare' ? 'Compare' : 'Our process') : `Frame ${regularFrames().length + 1}`,
    x: deck.frames.length ? bounds.x + bounds.w + 80 : -280,
    y: deck.frames.length ? bounds.y + 48 : -160,
  });
  if (template) frame.items = layoutItems(layout);
  mutate(() => {
    deck.frames.push(frame);
    deck.story.push(newStop({ type: 'frame', frameId: frame.id }, { automatic: true }));
    selectedStoryId = undefined;
    selectedConnectionId = undefined;
    selectedFrameId = frame.id;
    selectedItemId = undefined;
    inspectorTab = 'frame';
  });
  focusFrame(frame, 1);
  viewport.focus();
}

function addItem(type, properties = {}) {
  setTool('select');
  if (!selectedFrame() || selectedFrame().free) return placeFree(type, properties);
  const frame = selectedFrame();
  const offset = (frame.items.length % 6) * 24;
  const item = newItem(type, {
    x: Math.round(frame.w * 0.12) + offset, y: Math.round(frame.h * 0.55) + offset,
    ...(type === 'text' && frame.theme === 'violet' ? { color: '#ffffff' } : {}),
    ...properties,
  });
  item.w = Math.min(item.w, frame.w);
  item.h = Math.min(item.h, frame.h);
  item.x = clamp(item.x, 0, frame.w - item.w);
  item.y = clamp(item.y, 0, frame.h - item.h);
  mutate(() => {
    frame.items.push(item);
    selectedStoryId = undefined;
    selectedConnectionId = undefined;
    selectedItemId = item.id;
  });
  const left = (frame.x + item.x) * camera.scale + camera.x;
  const top = (frame.y + item.y) * camera.scale + camera.y;
  if (left < 0 || top < 0 || left + item.w * camera.scale > viewport.clientWidth ||
      top + item.h * camera.scale > viewport.clientHeight || camera.scale < 0.3) {
    focusFrame(frame, 1);
  }
  if (type === 'text') {
    byId('item-text')?.focus();
    byId('item-text')?.select();
  }
}

function duplicateFrame() {
  const frame = selectedFrame();
  if (!frame) return;
  setTool('select');
  const clone = newFrame({ ...frame, x: frame.x + frame.w + 64, title: `${frame.title} copy` });
  clone.items = frame.items.map((item) => newItem(item.type, item));
  mutate(() => {
    deck.frames.splice(deck.frames.indexOf(frame) + 1, 0, clone);
    const beside = storyEntry(frameStop(deck, frame.id)?.id);
    const next = newStop({ type: 'frame', frameId: clone.id }, { automatic: true });
    if (beside) {
      const ids = new Map(frame.items.map((item, index) => [item.id, clone.items[index].id]));
      next.notes = beside.node.notes;
      next.effects = beside.node.effects.filter(effect => ids.has(effect.itemId))
        .map(effect => newEffect(ids.get(effect.itemId), effect.kind));
      next.visibility = beside.node.visibility.filter(entry => ids.has(entry.itemId))
        .map(entry => ({ ...entry, itemId: ids.get(entry.itemId) }));
      next.transition = { ...beside.node.transition };
      beside.siblings.splice(beside.index + 1, 0, next);
    } else deck.story.push(next);
    selectedStoryId = undefined;
    selectedFrameId = clone.id;
  });
  focusFrame(clone);
}

function deleteSelection() {
  if (picking() || tool === 'region') setTool('select');
  const story = storyEntry(selectedStoryId);
  const connection = selectedConnection();
  if (story || connection) {
    mutate(() => {
      if (story) {
        const children = story.node.type === 'section' ? story.node.children : [];
        story.siblings.splice(story.index, 1, ...children);
      }
      if (connection) deck.connections = deck.connections.filter(({ id }) => id !== connection.id);
      selectedStoryId = undefined;
      selectedConnectionId = undefined;
    });
    return;
  }
  const frame = selectedFrame();
  if (!frame) return;
  const item = selectedItem();
  if ((!item && frame.free) || (item && selection().every(element => element.locked))) return;
  mutate(() => {
    if (item) {
      frame.items = frame.items.filter(element => element.locked || !selectedIds.has(element.id));
      if (frame.free && !frame.items.length) clearFreeLayer(frame);
    } else {
      const index = deck.frames.indexOf(frame);
      deck.frames.splice(index, 1);
      const entries = storyEntries(deck);
      for (const { node } of entries) {
        if (node.target?.type === 'wide') {
          node.target.frameIds = node.target.frameIds.filter((id) => id !== frame.id);
        }
      }
      for (const { node, siblings, index } of entries.reverse()) {
        if (node.automatic && ((node.target.type === 'frame' && node.target.frameId === frame.id) ||
            (node.target.type === 'wide' && node.target.frameIds.length < 2))) siblings.splice(index, 1);
      }
      deck.connections = deck.connections.filter(({ from, to }) => from !== frame.id && to !== frame.id);
      pathPicked = pathPicked.filter((id) => storyEntry(id));
      selectedFrameId = deck.frames[Math.min(index, deck.frames.length - 1)]?.id;
    }
    selectedItemId = undefined;
  });
  if (!item) fitCanvas();
}

function canMoveTo(entry, section) {
  const relativeDepth = Math.max(0, ...storyEntries(deck)
    .filter(({ ancestors }) => ancestors.includes(entry.node.id)).map(({ depth }) => depth - entry.depth));
  return section.depth + 1 + relativeDepth <= 11;
}

function moveStoryBy(id, delta) {
  const entry = storyEntry(id);
  const destination = entry.index + delta;
  if (destination < 0 || destination >= entry.siblings.length) return;
  mutate(() => {
    entry.siblings.splice(entry.index, 1);
    entry.siblings.splice(destination, 0, entry.node);
  });
  restoreStoryFocus(id);
}

function moveToSection(id, sectionId) {
  const entry = storyEntry(id);
  const section = storyEntry(sectionId);
  if (!entry || section?.node === entry.node || section?.ancestors.includes(id) ||
      (section && (section.node.type !== 'section' || !canMoveTo(entry, section)))) return;
  const siblings = section?.node.children ?? deck.story;
  if (siblings === entry.siblings) return;
  mutate(() => {
    entry.siblings.splice(entry.index, 1);
    siblings.push(entry.node);
    if (section) collapsedSections.delete(section.node.id);
    section?.ancestors.forEach((ancestor) => collapsedSections.delete(ancestor));
  });
}

function insertStop(stop, beside = selectedStoryId ?? activeStop()?.id) {
  const anchor = storyEntry(beside);
  mutate(() => {
    if (anchor?.node.type === 'section' && anchor.depth < 11) {
      anchor.node.children.push(stop);
      collapsedSections.delete(anchor.node.id);
    } else if (anchor) anchor.siblings.splice(anchor.index + 1, 0, stop);
    else deck.story.push(stop);
    selectedStoryId = stop.id;
    selectedItemId = undefined;
    selectedConnectionId = undefined;
  });
  revealInspector();
}

function selectStory(node, details = false, tab = 'stop') {
  const frame = node.target?.type === 'frame' && deck.frames.find(({ id }) => id === node.target.frameId);
  if (!details && frame && frameStop(deck, frame.id) === node) {
    if (selectedStoryId || selectedItemId || selectedConnectionId || selectedFrameId !== frame.id || inspectorTab !== 'frame') {
      setSelection(frame.id);
    }
    const left = frame.x * camera.scale + camera.x;
    const top = frame.y * camera.scale + camera.y;
    if (left + frame.w * camera.scale < 0 || left > viewport.clientWidth ||
        top + frame.h * camera.scale < 0 || top > viewport.clientHeight) focusFrame(frame);
    return;
  }
  selectedStoryId = node.id;
  inspectorTab = tab;
  selectedItemId = undefined;
  selectedConnectionId = undefined;
  if (frame) selectedFrameId = frame.id;
  if (!details && node.type === 'stop' && tool !== 'path') {
    const view = viewForStop(deck, node);
    if (view) focusFrame(view.rect, view.maxScale);
  }
  render();
  if (tool !== 'path') revealInspector();
}

function restoreStoryFocus(id) {
  storyList.querySelector(`[data-id="${id}"] .story-select`)?.focus({ preventScroll: true });
}

function setTool(value) {
  const previous = tool;
  const pathChanged = (tool === 'path') !== (value === 'path');
  const wasPicking = picking();
  tool = value;
  for (const name of ['select', 'multi', 'pan', 'path', 'group', 'connect']) {
    const button = byId(`${name}-tool`);
    button.classList.toggle('selected', name === tool);
    button.setAttribute('aria-pressed', name === tool);
  }
  viewport.classList.toggle('pan-mode', tool === 'pan' || spaceHeld);
  viewport.classList.toggle('path-mode', tool === 'path');
  viewport.classList.toggle('picking-mode', picking());
  viewport.classList.toggle('region-mode', tool === 'region');
  byId('path-controls').hidden = tool !== 'path';
  byId('builder-controls').hidden = !picking();
  if (!picking()) builder = undefined;
  if (tool !== 'region') regionDraft = undefined;
  if (previous === value || (!pathChanged && wasPicking === picking() && previous !== 'region' && tool !== 'region')) return;
  if (pathChanged) pathPicked = [];
  if (tool === 'path') {
    selectedItemId = undefined;
    selectedConnectionId = undefined;
    inspectorTab = 'frame';
    fitCanvas();
  }
  render();
}

function beginBuilder(mode, stop, fromDialog = false) {
  if (regularFrames().length < 2) return;
  const anchor = selectedStoryId ?? activeStop()?.id;
  setTool(mode);
  builder = {
    stop,
    frameIds: stop?.target.type === 'wide' ? [...stop.target.frameIds] : [],
    anchor,
    fromDialog,
  };
  fitCanvas();
  render();
}

function chooseBuilderFrame(frameId) {
  if (!builder) return;
  const frames = builder.frameIds;
  const index = frames.indexOf(frameId);
  if (index >= 0) frames.splice(index, 1);
  else frames.push(frameId);
  if (tool === 'connect' && frames.length === 2) {
    const [from, to] = frames;
    const existing = deck.connections.find((connection) => connection.from === from && connection.to === to);
    setTool('select');
    if (existing) {
      selectConnection(existing.id);
      return;
    }
    const connection = newConnection(from, to);
    mutate(() => {
      deck.connections.push(connection);
      selectedConnectionId = connection.id;
      selectedStoryId = undefined;
      selectedItemId = undefined;
    });
    revealInspector();
    return;
  }
  render();
}

function finishOverview() {
  if (tool !== 'group' || !builder || builder.frameIds.length < 2) return;
  const { stop, frameIds, anchor, fromDialog } = builder;
  const target = { type: 'wide', frameIds };
  setTool('select');
  if (stop) {
    mutate(() => {
      stop.target = target;
      if (fromDialog) stop.automatic = false;
      selectedStoryId = stop.id;
    });
    revealInspector();
  } else insertStop(newStop(target, { automatic: !fromDialog, title: 'Zoom out' }), anchor);
}

function selectConnection(id) {
  selectedConnectionId = id;
  selectedStoryId = undefined;
  selectedItemId = undefined;
  render();
  revealInspector();
}

function choosePathStop(stop) {
  if (!stop || stop.type !== 'stop') return;
  if (!pathPicked.includes(stop.id)) {
    const entry = storyEntry(stop.id);
    const position = entry.siblings.filter(({ id }) => pathPicked.includes(id)).length;
    pathPicked.push(stop.id);
    if (entry.index !== position) {
      mutate(() => {
        entry.siblings.splice(entry.index, 1);
        entry.siblings.splice(position, 0, stop);
      });
    }
  }
  selectStory(stop);
}

function choosePathFrame(id) {
  const stop = frameStop(deck, id);
  if (stop) choosePathStop(stop);
  else notify('Add a story stop for this frame first.');
}

function animateCamera(from, to, destination, settings, reverse) {
  const width = presentationViewport.clientWidth;
  const height = presentationViewport.clientHeight;
  const rendered = new DOMMatrixReadOnly(getComputedStyle(presentationWorld).transform);
  const initialScale = rendered.a;
  const start = { x: (width / 2 - rendered.e) / initialScale, y: (height / 2 - rendered.f) / initialScale };
  const expected = { x: from.rect.x + from.rect.w / 2, y: from.rect.y + from.rect.h / 2 };
  const interrupted = Math.hypot(expected.x - start.x, expected.y - start.y) > 0.1;
  let curve = reverse
    ? motionCurve(to.rect, from.rect, settings.bend)
    : motionCurve(from.rect, to.rect, settings.bend);
  if (reverse) curve = { ...curve, start: curve.end, end: curve.start };
  if (interrupted) curve = motionCurve({ ...start, w: 0, h: 0 }, to.rect, reverse ? -settings.bend : settings.bend);
  cameraAnimation?.cancel();
  transform(presentationWorld, destination);
  const keyframes = Array.from({ length: 25 }, (_, index) => {
    const progress = index / 24;
    const center = pointOnCurve(curve, progress);
    const scale = initialScale * (destination.scale / initialScale) ** progress;
    return { transform: `translate(${px(width / 2 - center.x * scale)}, ${px(height / 2 - center.y * scale)}) scale(${scale})` };
  });
  cameraAnimation = presentationWorld.animate(keyframes, {
    duration: settings.duration, easing: 'cubic-bezier(.27, .73, .26, 1)',
  });
}

function movePresentation(index, { frame, immediate = false, resize = false, atEnd = false, cursor = 0 } = {}) {
  presentedSize = [presentationViewport.clientWidth, presentationViewport.clientHeight];
  const previous = presentationIndex;
  const wasTemporary = Boolean(temporaryFrame);
  if (frame && !wasTemporary) returnCursor = effectCursor;
  presentationIndex = clamp(index, -1, presentationSteps.length - 1);
  temporaryFrame = frame;
  const step = frame ? { target: { type: 'frame', frameId: frame.id } } : presentationSteps[presentationIndex];
  const view = viewForStop(deck, step);
  const visible = new Set(view.frameIds);
  const group = Boolean(step && view.wide);
  presentation.classList.toggle('is-overview', !step);
  presentation.classList.toggle('is-group', group);
  const destination = fitView(presentationViewport, view.rect, view.wide ? 90 : 75, view.maxScale);
  const reverse = !wasTemporary && !frame && previous === presentationIndex + 1;
  const settings = (reverse ? presentationSteps[previous]?.transition : step?.transition) ?? DEFAULT_MOVE;
  const animate = currentPresentationView && !immediate && !resize &&
    (previous !== presentationIndex || wasTemporary || frame) && !reducedMotion.matches;
  presentationWorld.style.transition = 'none';
  if (animate) animateCamera(currentPresentationView, view, destination, settings, reverse);
  else {
    cameraAnimation?.cancel();
    transform(presentationWorld, destination);
  }
  currentPresentationView = view;
  presentationWorld.querySelectorAll('.frame').forEach((element) => {
    const inView = visible.has(element.dataset.frameId);
    element.classList.toggle('is-current', inView && Boolean(step));
    element.querySelector('.frame-jump').disabled = !view.wide || !inView;
  });
  presentationWorld.querySelectorAll('.connection').forEach((element) => {
    element.classList.toggle('outside-step', !visible.has(element.dataset.from) || !visible.has(element.dataset.to));
  });
  presentationWorld.querySelectorAll('[data-edge-from]').forEach((element) => {
    const from = element.dataset.edgeFrom.split(' ');
    const to = element.dataset.edgeTo.split(' ');
    element.classList.toggle('outside-step', ![...from, ...to].some((id) => visible.has(id)) ||
      [...from, ...to].some((id) => id && !visible.has(id)));
  });
  byId('presentation-progress').textContent = frame ? 'Frame detail' :
    step ? `${presentationIndex + 1} / ${presentationSteps.length}` : 'Overview';
  byId('presentation-name').textContent = frame?.title || (step ? storyTitle(step) : deck.title);
  byId('return-story').hidden = !frame;
  byId('presentation-overview').setAttribute('aria-pressed', String(!step));
  presentationTimeline = timelineForStop(deck, step);
  effectCursor = atEnd ? presentationTimeline.effects.length : Math.min(cursor, presentationTimeline.effects.length);
  syncPresentationEffects();
}

function syncPresentationEffects(effect) {
  const visibility = visibilityAt(presentationTimeline, effectCursor);
  const animated = effect && effect.kind !== 'appear' && !reducedMotion.matches
    ? presentationWorld.querySelector(`[data-item-id="${effect.itemId}"]`) : null;
  const startOpacity = animated && Number(getComputedStyle(animated).opacity);
  runningEffect?.cancel();
  runningEffect = undefined;
  presentationWorld.querySelectorAll('.frame-item').forEach((element) => {
    const hidden = visibility.get(element.dataset.itemId) === false;
    element.classList.toggle('effect-hidden', hidden);
    if (hidden) element.setAttribute('aria-hidden', 'true');
    else element.removeAttribute('aria-hidden');
  });
  if (animated) {
    const endOpacity = visibility.get(effect.itemId) === false ? 0 : 1;
    if (Math.abs(startOpacity - endOpacity) > 0.01) {
      runningEffect = animated.animate([{ opacity: startOpacity }, { opacity: endOpacity }], {
        duration: 300, easing: 'ease-in-out',
      });
    }
  }
  const count = presentationTimeline.effects.length;
  const pending = effectCursor < count;
  const progress = byId('presentation-effect-progress');
  progress.hidden = !count;
  progress.textContent = `Effects ${effectCursor} / ${count}`;
  byId('skip-effects').hidden = !pending;
  byId('previous-frame').disabled = !temporaryFrame && presentationIndex < 0;
  byId('previous-frame').setAttribute('aria-label', effectCursor ? 'Previous effect' : 'Previous frame');
  byId('next-frame').disabled = !temporaryFrame && !pending && presentationIndex >= presentationSteps.length - 1;
  syncAudience();
  byId('next-frame').setAttribute('aria-label', pending ? 'Next effect' : 'Next frame');
}

let audienceWindow, session, elapsedTimer, audienceURL, localPort;
let sequence = 0;

// Project only rendered content, camera geometry and effects. Notes stay in the editor.
function publicView(stop) {
  const { rect: { x, y, w, h }, frameIds, wide, maxScale } = viewForStop(deck, stop);
  const { initial, effects } = timelineForStop(deck, stop);
  return {
    rect: { x, y, w, h }, frameIds, wide, maxScale, overview: !stop, id: stop?.id,
    bend: stop?.transition?.bend ?? 0, duration: stop?.transition?.duration ?? 620,
    frameId: stop?.target.type === 'frame' ? stop.target.frameId : undefined,
    initial: [...initial], effects: effects.map(({ itemId, kind }) => ({ itemId, kind })),
  };
}

function audienceSnapshot() {
  const container = document.createElement('div');
  container.id = 'reader';
  renderWorld(container, false);
  container.querySelectorAll('.frame-jump').forEach(button => button.remove());
  return {
    title: deck.title, html: container.innerHTML, overview: publicView(),
    steps: storySteps(deck).filter(stop => viewForStop(deck, stop)).map(publicView),
  };
}

function syncAudience(initial = false) {
  const current = presentationSteps[presentationIndex];
  byId('private-notes').textContent = temporaryFrame ? 'Frame detail' : current?.notes || 'No notes for this stop.';
  const next = presentationSteps[presentationIndex + 1];
  byId('next-cue').textContent = next ? storyTitle(next) : 'End of story';
  if (!audienceWindow || audienceWindow.closed) return;
  const message = {
    session, sequence: ++sequence, index: presentationIndex, cursor: effectCursor,
    hidePath: presentation.classList.contains('hide-story-path'),
    detail: temporaryFrame && publicView({ target: { type: 'frame', frameId: temporaryFrame.id } }),
    snapshot: initial ? audienceSnapshot() : undefined,
  };
  if (portable) localPort?.postMessage(message);
  else audienceWindow.postMessage(message, location.origin);
}

window.addEventListener('message', event => {
  if ((event.origin === location.origin || (portable && event.origin === 'null')) && event.source === audienceWindow && session &&
      event.data?.session === session && event.data.ready) {
    if (portable) {
      localPort?.close();
      localPort = event.ports[0];
    }
    syncAudience(true);
  }
});

byId('presenter-toggle').onclick = () => {
  const panel = byId('presenter-panel');
  panel.hidden = !panel.hidden;
  byId('presenter-toggle').setAttribute('aria-expanded', String(!panel.hidden));
};

byId('audience-open').onclick = () => {
  if (audienceWindow && !audienceWindow.closed) return audienceWindow.focus();
  session = Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
  if (portable) {
    if (audienceURL) URL.revokeObjectURL(audienceURL);
    const page = `<!doctype html><meta charset="utf-8"><style>${byId('portable-styles').textContent}</style>
      <body><script>${readerScript()}\nstartReader(null, true, ${JSON.stringify(session)});</script></body>`;
    audienceURL = URL.createObjectURL(new Blob([page], { type: 'text/html' }));
    audienceWindow = window.open(audienceURL, '_blank', 'popup,width=1200,height=760');
  } else audienceWindow = window.open('./audience.html#' + session, '_blank', 'popup,width=1200,height=760');
  byId('audience-status').textContent = audienceWindow
    ? 'Move the audience window to your second screen.'
    : 'Pop-up blocked. Allow pop-ups or close this panel to present here.';
};

function beginTimer() {
  clearInterval(elapsedTimer);
  const start = Date.now();
  function tick() {
    const seconds = Math.floor((Date.now() - start) / 1000);
    byId('elapsed').textContent = [Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2, '0')).join(':');
    if (audienceWindow?.closed) {
      audienceWindow = undefined;
      byId('audience-status').textContent = 'Audience window closed. Open it again to reconnect.';
    }
  }
  tick();
  elapsedTimer = setInterval(tick, 1000);
}

async function exportPresentation(format) {
  openMenu(false);
  const snapshot = audienceSnapshot();
  if (!snapshot.steps.length) return notify('Add a playable stop before exporting.');
  const title = snapshot.title.replace(/[^\p{L}\p{N}-]+/gu, '-').slice(0, 100) || 'Orbit';
  try {
    notify('Preparing ' + format.toUpperCase() + '…');
    if (!await embedPictures(snapshot)) return notify('Export cancelled.');
    if (format === 'html') {
      let css = byId('portable-styles')?.textContent;
      if (!css) {
        const response = await fetch('./styles.css');
        if (!response.ok) throw Error('Could not load presentation styles.');
        css = await response.text();
      }
      downloadFile(offlineFile(snapshot, css), title + '.html', 'text/html');
    } else {
      const { exportSlides } = await import('./exports.js');
      await exportSlides(format, staticSlides(snapshot), title);
    }
    notify('Export ready');
  } catch (error) {
    notify('Export failed. ' + error.message);
  }
}
for (const format of ['html', 'pdf', 'pptx']) byId('export-' + format).onclick = () => exportPresentation(format);

function startPresentation(index = 0) {
  presentationSteps = storySteps(deck).filter((stop) => viewForStop(deck, stop));
  if (!presentationSteps.length) return;
  renderWorld(presentationWorld, false);
  presentation.showModal();
  beginTimer();
  presentationIndex = -1;
  temporaryFrame = undefined;
  currentPresentationView = undefined;
  movePresentation(index, { immediate: true });
  presentationViewport.focus({ preventScroll: true });
}

function navigatePresentation(delta) {
  if (temporaryFrame) {
    movePresentation(presentationIndex, { cursor: returnCursor });
    return;
  }
  if (delta > 0 && effectCursor < presentationTimeline.effects.length) {
    const effect = presentationTimeline.effects[effectCursor++];
    syncPresentationEffects(effect);
  } else if (delta < 0 && effectCursor > 0) {
    effectCursor--;
    syncPresentationEffects();
  } else if (delta > 0 ? presentationIndex < presentationSteps.length - 1 : presentationIndex >= 0) {
    movePresentation(presentationIndex + delta, { atEnd: delta < 0 });
  }
}

function openStopDialog(stop) {
  editingStop = stop;
  const types = Object.entries(targetLabels);
  if (!stop) types.push(['section', 'Section']);
  byId('stop-dialog-title').textContent = stop ? 'Change stop target' : 'Add story stop';
  byId('stop-type').replaceChildren(...types.map(([value, name]) => new Option(name, value)));
  byId('stop-type').value = stop?.target.type ?? (selectedItem() ? 'object' : selectedFrame()?.free || !regularFrames().length ? 'canvas' : 'frame');
  updateStopDialog();
  byId('stop-dialog').showModal();
}

function updateStopDialog() {
  const type = byId('stop-type').value;
  const select = byId('stop-target');
  let options = [];
  if (type === 'frame') options = regularFrames().map((frame) => [frame.id, frame.title || 'Untitled frame']);
  if (type === 'object') options = deck.frames.flatMap((frame) =>
    frame.items.map((item) => [`${frame.id}:${item.id}`,
      `${frame.title || 'Untitled frame'} · ${item.text.trim().slice(0, 60) || itemLabels[item.type]}`]));
  const needsTarget = type === 'frame' || type === 'object';
  byId('stop-target-field').hidden = !needsTarget;
  byId('stop-target-label').textContent = type === 'object' ? 'Object' : 'Frame';
  select.replaceChildren(...options.map(([value, label]) => new Option(label, value)));
  const target = editingStop?.target;
  const frameId = target?.frameId ?? selectedFrameId;
  const itemId = target?.itemId ?? selectedItemId;
  const preferred = type === 'frame' ? frameId : `${frameId}:${itemId}`;
  if (options.some(([value]) => value === preferred)) select.value = preferred;
  const hint = needsTarget && !options.length ? 'Place an eligible frame or object on the canvas first.'
    : type === 'wide' && regularFrames().length < 2 ? 'Add two frames to create a zoom-out step.'
    : type === 'section' ? 'Organize stops inside this section using their Section setting.' : '';
  byId('stop-dialog-hint').textContent = hint;
  byId('stop-dialog-hint').hidden = !hint;
  byId('confirm-stop').disabled = (needsTarget && !options.length) || (type === 'wide' && regularFrames().length < 2);
  byId('confirm-stop').textContent = type === 'region' ? 'Draw region' : type === 'wide'
    ? 'Choose frames' : type === 'section' ? 'Add section' : editingStop ? 'Save target' : 'Add stop';
}

function assignTarget(stop, target, anchor) {
  if (stop) {
    mutate(() => {
      stop.target = target;
      stop.automatic = false;
      selectedStoryId = stop.id;
    });
    revealInspector();
  } else insertStop(newStop(target), anchor);
}

function currentRegion() {
  const pad = Math.min(42, viewport.clientWidth * 0.1);
  return {
    x: Math.round(clamp((pad - camera.x) / camera.scale, -10000000, 10000000)),
    y: Math.round(clamp((pad - camera.y) / camera.scale, -10000000, 10000000)),
    w: Math.round(clamp((viewport.clientWidth - 2 * pad) / camera.scale, 1, 100000)),
    h: Math.round(clamp((viewport.clientHeight - 2 * pad) / camera.scale, 1, 100000)),
  };
}

function worldPoint(event) {
  const { left, top } = viewport.getBoundingClientRect();
  return {
    x: Math.round(clamp((event.clientX - left - camera.x) / camera.scale, -10000000, 10000000)),
    y: Math.round(clamp((event.clientY - top - camera.y) / camera.scale, -10000000, 10000000)),
  };
}

byId('free-canvas').onclick = () => {
  startFreeCanvas();
  notify('Double-tap to write or tap a spot and choose a tool.');
};
byId('draw-view').onclick = () => {
  if (tool === 'region') return setTool('select');
  const anchor = selectedStoryId ?? activeStop()?.id;
  setTool('region');
  regionDraft = { anchor, rect: null };
  render();
};
byId('add-stop').onclick = () => openStopDialog();
byId('stop-type').onchange = updateStopDialog;
byId('cancel-stop').onclick = () => byId('stop-dialog').close();
byId('stop-form').onsubmit = (event) => {
  event.preventDefault();
  const type = byId('stop-type').value;
  const [frameId, itemId] = byId('stop-target').value.split(':');
  const stop = editingStop;
  const anchor = selectedStoryId ?? activeStop()?.id;
  byId('stop-dialog').close();
  setTool('select');
  if (type === 'region') {
    setTool('region');
    regionDraft = { stop, anchor, rect: stop?.target.type === 'region' ? { ...stop.target.rect } : null };
    render();
  } else if (type === 'wide') beginBuilder('group', stop, true);
  else if (type === 'section') insertStop(newSection(), anchor);
  else if (type === 'frame' && frameId) assignTarget(stop, { type, frameId }, anchor);
  else if (type === 'object' && frameId && itemId) assignTarget(stop, { type, frameId, itemId }, anchor);
  else if (type === 'canvas') assignTarget(stop, { type }, anchor);
};
byId('use-current-region').onclick = () => {
  if (!regionDraft) return;
  regionDraft.rect = currentRegion();
  render();
};
function saveRegion() {
  if (!regionDraft?.rect) return;
  const { stop, anchor, rect } = regionDraft;
  setTool('select');
  assignTarget(stop, { type: 'region', rect }, anchor);
}
byId('save-region').onclick = saveRegion;
byId('save-region').onpointerup = (event) => {
  if (event.pointerType !== 'touch' || !event.isPrimary) return;
  const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect();
  if (event.clientX >= left && event.clientX <= right && event.clientY >= top && event.clientY <= bottom) {
    // A touch browser can suppress the click immediately after a canvas drag.
    saveRegion();
  }
};
byId('cancel-region').onclick = () => setTool('select');

function openMenu(open) {
  byId('file-menu').hidden = !open;
  byId('file-toggle').setAttribute('aria-expanded', open);
}

function loadProject(nextDeck, initial = true) {
  insertionPoint = lastBlankTap = undefined;
  saveNumber++;
  history.clear();
  deck = nextDeck;
  drag = undefined;
  pathPicked = [];
  if (initial || !selectedFrame()) {
    collapsedSections.clear();
    selectedStoryId = selectedConnectionId = selectedItemId = undefined;
    selectedFrameId = deck.frames[0]?.id;
    inspectorTab = 'frame';
    setTool('select');
  }
  if (!selectedItem()) selectedItemId = undefined;
  if (!selectedStory()) selectedStoryId = undefined;
  if (!selectedConnection()) selectedConnectionId = undefined;
  render();
  if (initial) fitCanvas();
  if (!remotePage) saveStatus('Saved locally');
  openMenu(false);
}

function replaceDeck(nextDeck) {
  if (remotePage) return;
  if (library) {
    openMenu(false);
    return library.newProject(nextDeck);
  }
  setTool('select');
  collapsedSections.clear();
  mutate(() => {
    deck = nextDeck;
    selectedStoryId = undefined;
    selectedConnectionId = undefined;
    selectedFrameId = deck.frames[0]?.id;
    selectedItemId = undefined;
    inspectorTab = 'frame';
  });
  fitCanvas();
  openMenu(false);
}

function downloadFile(text, filename, type = 'application/json') {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  openMenu(false);
}

function exportDeck() {
  const name = deck.title.trim().replace(/[^\p{L}\p{N}-]+/gu, '-').replace(/^-+|-+$/g, '') || 'presentation';
  downloadFile(JSON.stringify(deck, null, 2), `${name}.orbit.json`);
}

byId('download-saved').onclick = () => {
  if (savedDeck.raw !== null) downloadFile(savedDeck.raw, 'orbit-stored-recovery.orbit.json');
};
byId('recover-saved').onclick = () => {
  if (saveConflict) {
    notify('Export this copy and reload to see the other tab’s saved deck.');
    return;
  }
  try {
    if (localStorage.getItem(STORAGE_KEY) !== savedDeck.snapshot) {
      saveConflict = true;
      throw new Error('Another tab changed the saved deck. Export this copy and reload.');
    }
    if (savedDeck.snapshot !== null) {
      localStorage.setItem(`orbit.deck.recovery.${Date.now()}`, savedDeck.snapshot);
    }
    savedDeck.error = undefined;
    persist();
    openMenu(false);
  } catch (error) {
    notify(error.message || 'The backup could not be saved.');
  }
};
window.addEventListener('storage', (event) => {
  if (remotePage || library) return;
  if ((event.key === STORAGE_KEY || event.key === null) && event.newValue !== savedDeck.snapshot) {
    saveConflict = true;
    persist();
    notify('Another tab changed the saved deck. Export this copy before reloading.');
  }
});

function togglePanel(panelId, buttonId) {
  const panel = byId(panelId);
  panel.classList.toggle('panel-toggled');
  setPanelState(panelId, buttonId);
}

function setPanelState(panelId, buttonId) {
  const style = getComputedStyle(byId(panelId));
  const visible = style.display !== 'none' && style.visibility !== 'hidden';
  byId(buttonId).setAttribute('aria-expanded', visible);
}

byId('deck-name').addEventListener('change', (event) => {
  const title = event.target.value.trim() || 'Untitled presentation';
  if (title !== deck.title) mutate(() => { deck.title = title; });
  event.target.value = title;
});
byId('deck-name').addEventListener('keydown', (event) => {
  if (event.key === 'Enter') event.target.blur();
});

byId('file-toggle').onclick = () => openMenu(byId('file-menu').hidden);
byId('new-deck').onclick = () => replaceDeck(createBlankDeck());
byId('open-sample').onclick = () => replaceDeck(createSampleDeck());
byId('export-deck').onclick = exportDeck;
byId('import-deck').onclick = () => {
  openMenu(false);
  byId('import-file').click();
};
byId('import-file').onchange = async (event) => {
  const [file] = event.target.files;
  event.target.value = '';
  if (!file) return;
  try {
    if (file.size > 25 * 1024 * 1024) throw new Error('Choose an Orbit file under 25 MB.');
    if (await replaceDeck(parseDeck(await file.text())) === false) return;
    notify('Presentation imported');
  } catch (error) {
    notify(error.message);
  }
};

byId('add-frame').onclick = addFrame;
byId('new-frame').onclick = addFrame;
byId('add-text').onclick = () => addItem('text');
byId('add-shape').onclick = () => addItem('shape');
byId('add-arrow').onclick = () => {
  addItem('arrow');
  revealInspector();
};
byId('add-image').onclick = () => byId('image-file').click();
byId('image-file').onchange = event => {
  importImage(event.target.files[0]);
  event.target.value = '';
};
viewport.addEventListener('dragover', event => {
  if (event.dataTransfer.types.includes('Files')) event.preventDefault();
});
viewport.addEventListener('drop', event => {
  event.preventDefault();
  const file = event.dataTransfer.files[0];
  if (file) importImage(file, worldPoint(event));
});
document.addEventListener('paste', event => {
  if (viewerOnly || document.querySelector('dialog[open]') || event.target.closest('input,textarea,select')) return;
  const file = event.clipboardData.files[0];
  if (file?.type.startsWith('image/')) {
    event.preventDefault();
    importImage(file);
  }
});
function importImage(file, point) {
  const project = deck;
  if (!file) return;
  if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type) || file.size > 2 * 1024 * 1024) {
    notify('Choose a PNG, JPEG, WebP, or GIF image under 2 MB.');
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    const image = new Image();
    image.onload = () => {
      const scale = Math.min(1, 260 / image.width, 180 / image.height);
      if (project !== deck) return;
      if (point) startFreeCanvas(point);
      addItem('image', { src: reader.result, w: image.width * scale, h: image.height * scale });
    };
    image.onerror = () => notify('The image could not be opened.');
    image.src = reader.result;
  };
  reader.onerror = () => notify('The image could not be read.');
  reader.readAsDataURL(file);
}

byId('undo').onclick = () => stepHistory('undo');
byId('redo').onclick = () => stepHistory('redo');
byId('fit').onclick = fitCanvas;
byId('minimap').onclick = fitCanvas;
byId('zoom-in').onclick = () => zoomTo(camera.scale * 1.2);
byId('zoom-out').onclick = () => zoomTo(camera.scale / 1.2);
byId('zoom-level').onclick = () => zoomTo(1);
byId('multi-tool').onclick = () => {
  setTool(tool === 'multi' ? 'select' : 'multi');
  if (tool === 'multi') notify('Tap objects in one frame to select them. Drag to move together.');
};
byId('select-tool').onclick = () => setTool('select');
byId('pan-tool').onclick = () => setTool('pan');
byId('path-tool').onclick = () => setTool(tool === 'path' ? 'select' : 'path');
byId('finish-path').onclick = () => setTool('select');
byId('group-tool').onclick = () => tool === 'group' ? setTool('select') : beginBuilder('group');
byId('connect-tool').onclick = () => tool === 'connect' ? setTool('select') : beginBuilder('connect');
byId('finish-builder').onclick = finishOverview;
byId('cancel-builder').onclick = () => setTool('select');
byId('toggle-story').onclick = () => togglePanel('story-panel', 'toggle-story');
byId('toggle-inspector').onclick = () => togglePanel('inspector-panel', 'toggle-inspector');
byId('show-shortcuts').onclick = () => byId('shortcuts-dialog').showModal();

storyList.addEventListener('click', (event) => {
  const row = event.target.closest('.story-row');
  if (!row) return;
  const node = storyEntry(row.dataset.id)?.node;
  if (!node) return;
  if (event.target.closest('[data-section-toggle]')) {
    if (collapsedSections.has(node.id)) collapsedSections.delete(node.id);
    else collapsedSections.add(node.id);
    renderStory();
    storyList.querySelector(`[data-section-toggle="${node.id}"]`)?.focus({ preventScroll: true });
    return;
  }
  if (picking()) {
    if (node.target?.type === 'frame') chooseBuilderFrame(node.target.frameId);
  } else if (tool === 'path' && node.type === 'stop') choosePathStop(node);
  else selectStory(node);
  restoreStoryFocus(node.id);
});
storyList.addEventListener('dblclick', (event) => {
  const node = storyEntry(event.target.closest('.story-row')?.dataset.id)?.node;
  const view = node?.type === 'stop' && viewForStop(deck, node);
  if (view && !picking()) focusFrame(view.rect, view.maxScale);
});
storyList.addEventListener('dragstart', (event) => {
  storyDrag = event.target.closest('.story-row[draggable="true"]')?.dataset.id;
  if (!storyDrag) return;
  event.dataTransfer.setData('text/plain', storyDrag);
  event.dataTransfer.effectAllowed = 'move';
});
storyList.addEventListener('dragover', (event) => {
  if (storyDrag && event.target.closest('.story-row')) {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
  }
});
storyList.addEventListener('drop', (event) => {
  const row = event.target.closest('.story-row');
  if (!row || !storyDrag) return;
  event.preventDefault();
  const from = storyEntry(storyDrag);
  const to = storyEntry(row.dataset.id);
  storyDrag = undefined;
  if (!from || !to || from.node === to.node || to.ancestors.includes(from.node.id)) return;
  if (to.parent && !canMoveTo(from, storyEntry(to.parent.id))) return;
  const { top, height } = row.getBoundingClientRect();
  const after = event.clientY > top + height / 2;
  const adjustment = from.siblings === to.siblings && from.index < to.index ? 1 : 0;
  mutate(() => {
    from.siblings.splice(from.index, 1);
    to.siblings.splice(to.index + Number(after) - adjustment, 0, from.node);
  });
  restoreStoryFocus(from.node.id);
});
storyList.addEventListener('dragend', () => { storyDrag = undefined; });

viewport.tabIndex = 0;
viewport.addEventListener('wheel', (event) => {
  event.preventDefault();
  if (drag?.region) return;
  const { left, top } = viewport.getBoundingClientRect();
  const delta = event.deltaY * (event.deltaMode ? 22 : 1);
  zoomTo(camera.scale * Math.exp(-delta * 0.0015), event.clientX - left, event.clientY - top);
}, { passive: false });

viewport.addEventListener('contextmenu', event => event.preventDefault());
viewport.addEventListener('pointerdown', (event) => {
  if (drag || ![0, 1, 2].includes(event.button)) return;
  event.preventDefault();
  const frameId = event.target.closest('.frame')?.dataset.frameId;
  const connectionId = event.target.closest('[data-connection-id]')?.dataset.connectionId;
  const itemId = event.target.closest('[data-item-id]')?.dataset.itemId;
  const resize = Boolean(event.target.closest('[data-resize]'));
  const bending = Boolean(event.target.closest('[data-bend]'));
  const hand = tool === 'pan' || spaceHeld || event.button !== 0;
  const pan = hand || (!frameId && !bending);
  viewport.focus({ preventScroll: true });
  if (!hand && tool === 'region' && regionDraft) {
    drag = { id: event.pointerId, region: true, origin: worldPoint(event), previous: regionDraft.rect };
    viewport.setPointerCapture(event.pointerId);
    return;
  }
  if (!hand && picking() && frameId) {
    if (frameId === freeLayer()?.id) return;
    chooseBuilderFrame(frameId);
    return;
  }
  if (!hand && tool === 'select' && connectionId) {
    selectConnection(connectionId);
    return;
  }
  if (tool === 'path' && !pan && !bending) {
    choosePathFrame(frameId);
    return;
  }
  const extend = !pan && !bending && !resize && itemId && frameId === selectedFrameId &&
    (event.shiftKey || tool === 'multi');
  const member = !pan && !bending && selectedIds.has(itemId);
  if (extend && !member) {
    selectedIds.add(itemId);
    selectedItemId = itemId;
    selectedConnectionId = selectedStoryId = undefined;
    render();
  } else if (!member && !pan && !bending && (frameId !== selectedFrameId || itemId !== selectedItemId ||
      selectedStoryId || selectedConnectionId)) {
    setSelection(frameId, itemId);
  }
  const target = pan ? camera : bending ? activeStop() : selectedItem() ?? selectedFrame();
  if (!target) return;
  const moving = !pan && !bending && itemId ? selection().filter(item => !item.locked)
    .map(item => ({ item, x: item.x, y: item.y })) : [];
  drag = {
    blank: pan && !hand && tool === 'select' && !connectionId,
    single: member && !extend && selectedIds.size > 1 ? itemId : undefined,
    moving, toggle: extend && member ? itemId : undefined,
    blocked: !pan && !bending && selectedFrame()?.items.find(item => item.id === itemId)?.locked,
    id: event.pointerId, pan, resize, target, moved: false,
    startX: event.clientX, startY: event.clientY,
    x: target.x, y: target.y, w: target.w, h: target.h,
  };
  if (bending && !pan) {
    const steps = storySteps(deck).filter((entry) => viewForStop(deck, entry));
    const previous = viewForStop(deck, steps[steps.indexOf(target) - 1]);
    const current = viewForStop(deck, target);
    drag.normal = motionCurve(previous.rect, current.rect).normal;
    drag.bend = target.transition.bend;
  }
  viewport.setPointerCapture(event.pointerId);
});

viewport.addEventListener('pointermove', (event) => {
  if (event.pointerId !== drag?.id) return;
  if (drag.region) {
    const current = worldPoint(event);
    const x = Math.min(drag.origin.x, current.x);
    const y = Math.min(drag.origin.y, current.y);
    const w = Math.min(100000, Math.abs(drag.origin.x - current.x));
    const h = Math.min(100000, Math.abs(drag.origin.y - current.y));
    if (regionDraft && w * camera.scale >= 4 && h * camera.scale >= 4) {
      regionDraft.rect = { x, y, w, h };
      byId('save-region').disabled = false;
      renderWorld(world, true);
    }
    return;
  }
  const dx = event.clientX - drag.startX;
  const dy = event.clientY - drag.startY;
  if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 4) return;
  if (drag.blocked) {
    drag.toggle = drag.single = undefined;
    return;
  }
  if (!drag.moved && !drag.pan) drag.before = structuredClone(deck);
  drag.moved = true;
  if (drag.pan) {
    insertionPoint = undefined;
    camera.x = drag.x + dx;
    camera.y = drag.y + dy;
    showContext = false;
    updateCamera();
    return;
  }
  const item = selectedItem();
  const frame = selectedFrame();
  if (drag.normal) {
    const displacement = (dx * drag.normal.x + dy * drag.normal.y) / camera.scale;
    drag.target.transition.bend = Math.round(clamp(drag.bend + displacement, -2000, 2000));
  } else if (drag.resize) {
    drag.target.w = Math.round(clamp(drag.w + dx / camera.scale, item ? 1 : 48,
      item && !frame.free ? Math.max(1, frame.w - item.x) : 100000));
    drag.target.h = Math.round(clamp(drag.h + dy / camera.scale, item ? 1 : 48,
      item && !frame.free ? Math.max(1, frame.h - item.y) : 100000));
  } else if (drag.moving.length) {
    const moveX = Math.round(dx / camera.scale), moveY = Math.round(dy / camera.scale);
    for (const entry of drag.moving) {
      entry.item.x = entry.x + moveX;
      entry.item.y = entry.y + moveY;
    }
  } else {
    drag.target.x = Math.round(clamp(drag.x + dx / camera.scale, item ? 0 : -10000000,
      item ? Math.max(0, frame.w - item.w) : 10000000));
    drag.target.y = Math.round(clamp(drag.y + dy / camera.scale, item ? 0 : -10000000,
      item ? Math.max(0, frame.h - item.h) : 10000000));
  }
  renderWorld(world, true);
});

function finishDrag(event) {
  if (event.pointerId !== drag?.id) return;
  if (drag.region) {
    if (regionDraft && event.type !== 'pointerup') regionDraft.rect = drag.previous;
    drag = undefined;
    render();
    return;
  }
  if (drag.blank && !drag.moved && event.type === 'pointerup') {
    drag = undefined;
    const point = worldPoint(event);
    const twice = lastBlankTap && event.timeStamp - lastBlankTap.time < 420 &&
      Math.hypot(event.clientX - lastBlankTap.x, event.clientY - lastBlankTap.y) < 22;
    startFreeCanvas(point);
    lastBlankTap = twice ? undefined : { time: event.timeStamp, x: event.clientX, y: event.clientY };
    if (twice) placeFree('text', {}, point);
    return;
  }
  lastBlankTap = undefined;
  const text = event.type === 'pointerup' && !drag.moved && !drag.pan && !drag.resize && !drag.normal
    ? selectedItem() : undefined;
  if (drag.single && !drag.moved && event.type === 'pointerup') {
    const id = drag.single;
    drag = undefined;
    setSelection(selectedFrameId, id);
    return;
  }
  if (drag.toggle && !drag.moved && event.type === 'pointerup') {
    chooseItems(selection().filter(item => item.id !== drag.toggle));
    drag = undefined;
    render();
    return;
  }
  if (!drag.pan && drag.moved) {
    if (event.type === 'pointerup') {
      if (drag.moving.length && !drag.resize) finishPlacement(drag.moving);
      history.record(drag.before);
      persist();
    } else deck = drag.before;
    drag = undefined;
    render();
  }
  drag = undefined;
  if (text?.type !== 'text') {
    lastTextTap = undefined;
    return;
  }
  if (lastTextTap?.id === text.id && event.timeStamp - lastTextTap.time < 400) {
    lastTextTap = undefined;
    editSelectedText();
  } else {
    lastTextTap = { id: text.id, time: event.timeStamp };
  }
}
viewport.addEventListener('pointerup', finishDrag);
viewport.addEventListener('pointercancel', finishDrag);
viewport.addEventListener('lostpointercapture', finishDrag);

function revealInspector() {
  const style = getComputedStyle(byId('inspector-panel'));
  if (style.display === 'none' || style.visibility === 'hidden') {
    togglePanel('inspector-panel', 'toggle-inspector');
  }
}

function editSelectedText() {
  if (selectedFrame()?.free && selectedItem()) return editCanvasText(selectedItem());
  const input = byId('item-text');
  if (!input) return;
  revealInspector();
  input.focus();
  input.select();
}

byId('present').onclick = () => startPresentation();
byId('open-help').onclick = (event) => {
  if (portable) {
    event.preventDefault();
    const data = atob(byId('portable-help').content.textContent.split(',')[1]);
    const url = URL.createObjectURL(new Blob([Uint8Array.from(data, c => c.charCodeAt(0))], { type: 'text/html' }));
    window.open(url, '_blank');
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    return;
  }
  event.currentTarget.target = byId('save-status').classList.contains('save-error') ? '_blank' : '_self';
};
byId('exit-presentation').onclick = () => presentation.close();
presentation.addEventListener('close', () => {
  clearInterval(elapsedTimer);
  audienceWindow?.close();
  localPort?.close();
  if (audienceURL) URL.revokeObjectURL(audienceURL);
  audienceURL = localPort = undefined;
  audienceWindow = session = undefined;
  byId('audience-status').textContent = '';
  byId('presenter-panel').hidden = true;
  byId('presenter-toggle').setAttribute('aria-expanded', 'false');
  cameraAnimation?.cancel();
  runningEffect?.cancel();
});
reducedMotion.addEventListener('change', () => {
  if (!presentation.open || !reducedMotion.matches) return;
  cameraAnimation?.cancel();
  syncPresentationEffects();
});
byId('previous-frame').onclick = () => navigatePresentation(-1);
byId('next-frame').onclick = () => navigatePresentation(1);
byId('return-story').onclick = () => movePresentation(presentationIndex, { cursor: returnCursor });
byId('skip-effects').onclick = () => {
  if (presentationIndex < presentationSteps.length - 1) movePresentation(presentationIndex + 1);
  else {
    effectCursor = presentationTimeline.effects.length;
    syncPresentationEffects();
  }
};
byId('presentation-overview').onclick = () => movePresentation(-1);
byId('presentation-path').onclick = () => {
  const hidden = presentation.classList.toggle('hide-story-path');
  byId('presentation-path').setAttribute('aria-pressed', String(!hidden));
  syncAudience();
};
presentationViewport.addEventListener('click', (event) => {
  const frameId = event.target.closest('.frame-jump:not(:disabled)')?.closest('.frame').dataset.frameId;
  if (!frameId) {
    navigatePresentation(1);
    return;
  }
  const index = presentationSteps.findIndex(({ target }) => target.type === 'frame' && target.frameId === frameId);
  if (index >= 0) movePresentation(index);
  else movePresentation(presentationIndex, { frame: deck.frames.find(({ id }) => id === frameId) });
});

document.addEventListener('click', (event) => {
  if (viewerOnly) return;
  if (!event.target.closest('.project-menu')) openMenu(false);
});
document.addEventListener('keydown', (event) => {
  if (viewerOnly || document.querySelector('#library-dialog[open], #sharing-dialog[open]')) return;
  if (presentation.open) {
    if (event.key === 'ArrowRight' || event.key === 'PageDown' ||
        (event.code === 'Space' && !event.target.closest('button'))) navigatePresentation(1);
    else if (event.key === 'ArrowLeft' || event.key === 'PageUp') navigatePresentation(-1);
    else if (event.key.toLowerCase() === 'o') movePresentation(-1);
    else return;
    event.preventDefault();
    return;
  }
  if (byId('shortcuts-dialog').open || byId('stop-dialog').open) return;
  if (drag) {
    if (event.key === 'Escape') finishDrag({ pointerId: drag.id, type: 'cancel' });
    return;
  }
  if (event.key === 'Escape') {
    if (tool === 'multi') setTool('select');
    if (selectedIds.size > 1) setSelection(selectedFrameId);
    openMenu(false);
    if (tool === 'path' || tool === 'region' || picking()) setTool('select');
  }
  if (event.target.closest('input, textarea, select, [contenteditable]')) return;
  const key = event.key.toLowerCase();
  if ((event.ctrlKey || event.metaKey) && key === 'z') {
    event.preventDefault();
    stepHistory(event.shiftKey ? 'redo' : 'undo');
    return;
  }
  if ((event.ctrlKey || event.metaKey) && key === 'd' && selectedItem()) {
    event.preventDefault();
    const items = selection().filter(item => !item.locked);
    if (items.length) mutate(() => arrange(selectedFrame(), items, 'duplicate'));
    return;
  }
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  const shortcuts = {
    v: () => setTool('select'), h: () => setTool('pan'), f: addFrame,
    t: () => addItem('text'), p: startPresentation, '0': fitCanvas, delete: deleteSelection,
    ' ': () => { spaceHeld = true; setTool(tool); },
  };
  if (Object.hasOwn(shortcuts, key) && !(key === ' ' && event.target.closest('button'))) {
    event.preventDefault();
    if (!event.repeat) shortcuts[key]();
  }
});
function releaseSpace() {
  if (viewerOnly) return;
  spaceHeld = false;
  setTool(tool);
}
document.addEventListener('keyup', (event) => {
  if (event.code === 'Space') releaseSpace();
});
window.addEventListener('blur', releaseSpace);

new ResizeObserver(() => {
  if (viewerOnly) return;
  setPanelState('story-panel', 'toggle-story');
  setPanelState('inspector-panel', 'toggle-inspector');
  if (showContext) fitCanvas();
  else renderMinimap();
}).observe(viewport);
new ResizeObserver(() => {
  if (presentation.open && (presentedSize[0] !== presentationViewport.clientWidth ||
      presentedSize[1] !== presentationViewport.clientHeight)) {
    movePresentation(presentationIndex, { frame: temporaryFrame, resize: true, cursor: effectCursor });
  }
}).observe(presentationViewport);

// A hosted tab never reads or writes local project data.
sharing = portable ? {} : setupSharing({
  getDeck: () => deck,
  replaceRemote: loadProject,
  notify,
  getStopId: () => activeStop()?.id,
  canSync: () => !drag && !presentation.open && !byId('stop-dialog').open && tool === 'select' &&
    !document.activeElement?.matches('input, textarea, select, [contenteditable]'),
  showViewer(snapshot) {
    viewerOnly = true;
    deck = snapshot;
    if (updateReader) updateReader(audienceSnapshot());
    else updateReader = startReader(audienceSnapshot());
  },
});
byId('share-deck').onclick = () => { openMenu(false); sharing.open(); };
byId('open-library').onclick = () => { openMenu(false); library.open(); };
if (remotePage) {
  for (const id of ['new-deck', 'open-library', 'open-sample', 'import-deck']) byId(id).hidden = true;
  byId('local-decks').hidden = false;
  byId('open-help').onclick = event => { event.currentTarget.target = '_blank'; };
} else {
  if (!savedDeck.error) {
    document.body.inert = true;
    try {
      library = await setupLibrary({
        initialDeck: deck, replaceLocal: loadProject, notify,
        onError(message) { saveStatus('Autosave paused · ' + message, true); notify(message); },
      });
      deck = library.current();
      selectedFrameId = deck.frames[0]?.id;
    } catch (error) {
      notify('Library unavailable. Using single-deck storage. ' + error.message);
    } finally {
      document.body.inert = false;
    }
  }
  byId('open-library').hidden = !library;
  persist();
  render();
  fitCanvas();
}
if (savedDeck.error) notify('Autosave is paused. Open the project menu to download or back up the stored deck.');

async function prepareOfflineTools() {
  const status = byId('offline-state');
  if (portable) {
    status.textContent = 'Offline editor · save a JSON backup before moving this file';
    return;
  }
  if (!status || remotePage) {
    if (status) status.hidden = true;
    return;
  }
  try {
    if (!navigator.serviceWorker) throw Error();
    const registration = await navigator.serviceWorker.register('./offline.js', { updateViaCache: 'none' });
    const worker = registration.installing;
    if (worker) worker.addEventListener('statechange', () => {
      if (worker.state === 'redundant' && !registration.active) status.textContent = 'Offline setup failed · reload online to retry';
    });
    await navigator.serviceWorker.ready;
    status.textContent = '✓ Ready offline · editor & exports';
    status.classList.add('ready');
  } catch {
    status.textContent = 'Offline cache unavailable · use HTTPS or localhost';
  }
}
prepareOfflineTools();
