import {
  ARROW_DIRECTIONS, boundsForFrames, createBlankDeck, createHistory, createSampleDeck,
  loadDeck, newConnection, newFrame, newItem, newOverview, parseDeck, saveDeck, storySteps,
} from './model.js';

const byId = (id) => document.getElementById(id);
const viewport = byId('viewport');
const world = byId('world');
const storyList = byId('story-list');
const inspector = byId('inspector-content');
const presentation = byId('presentation');
const presentationWorld = byId('presentation-world');
const presentationViewport = byId('presentation-viewport');
const history = createHistory();
const themes = ['violet', 'aqua', 'amber', 'coral', 'white'];
const itemLabels = { text: 'Text', shape: 'Rectangle', circle: 'Circle', line: 'Line', arrow: 'Arrow', image: 'Image' };
const icon = (name) => `<svg class="icon" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const escapeHtml = (text) => String(text).replace(/[&<>"']/g, (char) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const px = (value) => `${value}px`;

let deck = loadDeck() ?? createSampleDeck();
let selectedFrameId = deck.frames[0]?.id;
let selectedItemId;
let selectedOverviewId;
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
let toastTimer;
let presentationIndex = -1;
let presentationSteps = [];
let showContext = true;
let inspectorTab = 'frame';
let camera = { x: 0, y: 0, scale: 1 };

const selectedFrame = () => deck.frames.find(({ id }) => id === selectedFrameId);
const selectedItem = () => selectedFrame()?.items.find(({ id }) => id === selectedItemId);
const selectedOverview = () => deck.overviews.find(({ id }) => id === selectedOverviewId);
const selectedConnection = () => deck.connections.find(({ id }) => id === selectedConnectionId);
const picking = () => tool === 'group' || tool === 'connect';
const overviewFrames = (overview) => deck.frames.filter(({ id }) => overview.frameIds.includes(id));

function notify(message) {
  const toast = byId('toast');
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, 3500);
}

function persist() {
  const ok = saveDeck(deck);
  const status = byId('save-status');
  status.classList.toggle('save-error', !ok);
  status.querySelector('span').textContent = ok ? 'Saved locally' : 'Local save unavailable';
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
  if (!selectedOverview()) selectedOverviewId = undefined;
  if (!selectedConnection()) selectedConnectionId = undefined;
  persist();
  render();
}

function setSelection(frameId, itemId) {
  selectedOverviewId = undefined;
  selectedConnectionId = undefined;
  selectedFrameId = frameId;
  selectedItemId = itemId;
  inspectorTab = 'frame';
  render();
}

function renderStory() {
  const count = deck.frames.length;
  const steps = storySteps(deck);
  byId('story-count').textContent = steps.length;
  byId('status-frames').textContent = `${count} ${count === 1 ? 'frame' : 'frames'} on canvas`;
  storyList.innerHTML = steps.map((step, index) => {
    const overview = Boolean(step.frameIds);
    const active = overview ? step.id === selectedOverviewId :
      !selectedOverviewId && !selectedConnectionId && step.id === selectedFrameId;
    return `<div class="story-row${active ? ' selected' : ''}" draggable="${!overview}" data-id="${step.id}">
      <button class="story-select"${active ? ' aria-current="step"' : ''}>
        <span class="story-number">${String(index + 1).padStart(2, '0')}</span>
        <span class="story-thumb ${overview ? 'overview-thumb' : `theme-${step.theme}`}" aria-hidden="true">
          ${overview ? icon('fit') : '<span class="thumb-mark"></span>'}
        </span>
        <span class="story-text"><strong>${escapeHtml(step.title || 'Untitled frame')}</strong><small>${overview ? `${step.frameIds.length} frames` : `Frame ${index + 1}`}</small></span>
      </button>
      ${overview ? '' : icon('grip')}
    </div>`;
  }).join('') || '<p class="story-empty">Add a frame to start your story.</p>';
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
  const selected = editing && item.id === selectedItemId;
  const color = item.type === 'text' ? 'color' : item.type === 'arrow' ? '--arrow-color' : 'background-color';
  const content = item.type === 'image' && item.src
    ? `<img src="${escapeHtml(item.src)}" alt="${escapeHtml(item.text)}" draggable="false" referrerpolicy="no-referrer">`
    : item.type === 'text' ? escapeHtml(item.text) : '';
  return `<div class="frame-item item-${item.type}${selected ? ' selected' : ''}" data-item-id="${item.id}"
    ${item.type === 'arrow' ? `data-direction="${item.direction}"` : ''}
    style="left:${px(item.x)};top:${px(item.y)};width:${px(item.w)};height:${px(item.h)};${color}:${item.color}">${content}</div>`;
}

function pathMarkup() {
  return deck.frames.slice(1).map((frame, index) => {
    const { start, end, control } = motionCurve(deck.frames[index], frame);
    return `<path data-from="${deck.frames[index].id}" data-to="${frame.id}" d="M${start.x} ${start.y} Q${control.x} ${control.y} ${end.x} ${end.y}"/>`;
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

function motionCurve(from, to) {
  const start = { x: from.x + from.w / 2, y: from.y + from.h / 2 };
  const end = { x: to.x + to.w / 2, y: to.y + to.h / 2 };
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const distance = Math.hypot(dx, dy);
  const normal = distance ? { x: -dy / distance, y: dx / distance } : { x: 0, y: -1 };
  const bend = to.transition?.bend ?? 0;
  const control = {
    x: (start.x + end.x) / 2 + 2 * normal.x * bend,
    y: (start.y + end.y) / 2 + 2 * normal.y * bend,
  };
  return { start, end, control, normal };
}

function pointOnCurve({ start, end, control }, progress) {
  const remaining = 1 - progress;
  return {
    x: remaining ** 2 * start.x + 2 * remaining * progress * control.x + progress ** 2 * end.x,
    y: remaining ** 2 * start.y + 2 * remaining * progress * control.y + progress ** 2 * end.y,
  };
}

function renderWorld(target, editing) {
  const route = `<svg class="route-lines" aria-hidden="true" width="1" height="1">${pathMarkup()}</svg>`;
  const index = deck.frames.findIndex((frame) => frame.id === selectedFrameId);
  let handle = '';
  if (editing && tool === 'path' && index > 0) {
    const midpoint = pointOnCurve(motionCurve(deck.frames[index - 1], deck.frames[index]), 0.5);
    handle = `<span class="bend-handle" data-bend title="Drag to bend this camera move"
      style="left:${px(midpoint.x)};top:${px(midpoint.y)};--handle-scale:${1 / camera.scale}"></span>`;
  }
  const positions = new Map(storySteps(deck).map(({ id }, index) => [id, index + 1]));
  target.innerHTML = route + renderConnections(target.id, editing) + deck.frames.map((frame) => {
    const selected = editing && !selectedOverviewId && !selectedConnectionId && frame.id === selectedFrameId;
    const item = selected ? selectedItem() : undefined;
    const picked = editing && (tool === 'path' ? pathPicked : builder?.frameIds ?? []).includes(frame.id);
    const overviewMember = editing && selectedOverview()?.frameIds.includes(frame.id);
    const position = positions.get(frame.id);
    const number = String(position).padStart(2, '0');
    return `<article class="frame theme-${frame.theme}${selected ? ' selected' : ''}${picked ? ' path-picked' : ''}${overviewMember ? ' overview-member' : ''}${frame.illustration ? ' illustrated' : ''}"
      data-frame-id="${frame.id}" style="left:${px(frame.x)};top:${px(frame.y)};width:${px(frame.w)};height:${px(frame.h)}"
      aria-label="${escapeHtml(frame.title || 'Untitled frame')}">
      ${editing ? `<span class="frame-index" aria-hidden="true">${number}</span>` : ''}
      <div class="frame-content">
        ${artMarkup(frame.illustration)}
        ${frame.eyebrow ? `<span class="frame-kicker">${escapeHtml(frame.eyebrow)}</span>` : ''}
        <h2 class="frame-title">${escapeHtml(frame.title)}</h2>
        ${frame.subtitle ? `<p class="frame-subtitle">${escapeHtml(frame.subtitle)}</p>` : ''}
        ${frame.items.map((item) => itemMarkup(item, editing)).join('')}
      </div>
      ${selected && !item && tool === 'select' ? '<span class="resize-handle" data-resize aria-hidden="true"></span>' : ''}
      ${item ? `<span class="resize-handle item-resize" data-resize data-item-id="${item.id}"
        style="left:${px(item.x + item.w)};top:${px(item.y + item.h)};--handle-scale:${1 / camera.scale}"
        aria-hidden="true"></span>` : ''}
      ${!editing ? `<button class="frame-jump" aria-label="Go to frame ${position}: ${escapeHtml(frame.title || 'Untitled frame')}"></button>` : ''}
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

function renderOverviewInspector(overview) {
  const frames = overviewFrames(overview);
  inspector.innerHTML = `<div class="field-group">
    <h3>Zoom-out step</h3>
    ${field('Title', 'overview-title', overview.title)}
    <label class="field-label"><span>Show after</span><select id="overview-anchor">
      <option value="">Start of story</option>
      ${deck.frames.map((frame) => `<option value="${frame.id}"${frame.id === overview.afterFrameId ? ' selected' : ''}>${escapeHtml(frame.title || 'Untitled frame')}</option>`).join('')}
    </select></label>
    <ul class="overview-members">${frames.map((frame) => `<li>${escapeHtml(frame.title || 'Untitled frame')}</li>`).join('')}</ul>
    <div class="action-grid">
      ${actionButton('edit-overview', 'fit', 'Choose frames')}
      ${actionButton('preview-overview', 'play', 'Preview step')}
    </div>
    ${actionButton('delete-overview', 'trash', 'Delete step')}
  </div>`;
  bindField('overview-title', overview, 'title');
  byId('overview-anchor').onchange = (event) => {
    const anchor = event.target.value || null;
    mutate(() => { overview.afterFrameId = anchor; }, false);
  };
  byId('edit-overview').onclick = () => beginBuilder('group', overview);
  byId('preview-overview').onclick = () => startPresentation(storySteps(deck).indexOf(overview));
  byId('delete-overview').onclick = deleteSelection;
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
  const overview = selectedOverview();
  const connection = selectedConnection();
  if (overview || connection) {
    byId('inspector-tabs').replaceChildren();
    if (overview) renderOverviewInspector(overview);
    else renderConnectionInspector(connection);
    return;
  }
  const frame = selectedFrame();
  const item = selectedItem();
  byId('inspector-tabs').innerHTML = frame ? `
    <button class="inspector-tab${!item && inspectorTab === 'frame' ? ' selected' : ''}" id="frame-tab">Frame</button>
    <button class="inspector-tab${item || inspectorTab === 'elements' ? ' selected' : ''}" id="elements-tab">Elements</button>` : '';
  if (!frame) {
    inspector.innerHTML = '<div class="inspector-empty"><strong>No frame selected</strong><p>Select a frame to see its properties.</p></div>';
    return;
  }
  byId('frame-tab').onclick = () => { setSelection(frame.id); };
  byId('elements-tab').onclick = () => {
    inspectorTab = 'elements';
    selectedItemId = undefined;
    render();
  };
  if (item) {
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
    byId('delete-element').onclick = deleteSelection;
    return;
  }
  if (inspectorTab === 'elements') {
    inspector.innerHTML = `<div class="field-group"><h3>Frame elements</h3>
      ${frame.items.map((element) => `<button class="secondary-button element-row" data-element-id="${element.id}">${escapeHtml(element.text || itemLabels[element.type])}</button>`).join('')
        || '<p class="inspector-hint">Use the toolbar to add text, shapes, or images.</p>'}
    </div>`;
    inspector.querySelectorAll('[data-element-id]').forEach((button) => {
      button.onclick = () => setSelection(frame.id, button.dataset.elementId);
    });
    return;
  }
  const index = deck.frames.indexOf(frame);
  const connections = deck.connections.filter(({ from, to }) => from === frame.id || to === frame.id);
  inspector.innerHTML = `
    ${index > 0 ? `<div class="field-group motion-fields"><h3>Camera move into this frame</h3>
      <div class="geometry-grid">
        ${field('Bend', 'motion-bend', frame.transition?.bend ?? 0, { type: 'number' })}
        ${field('Time (ms)', 'motion-duration', frame.transition?.duration ?? 620, { type: 'number', min: 100 })}
      </div>
      ${actionButton('preview-move', 'play', 'Preview move')}
    </div>` : ''}
    <div class="field-group"><h3>Content</h3>
      ${field('Title', 'frame-title', frame.title)}
      ${field('Subtitle', 'frame-subtitle', frame.subtitle, { multiline: true })}
    </div>
    <div class="field-group"><h3>Position &amp; size</h3>${geometryFields(frame, 48)}</div>
    <div class="field-group"><h3>Appearance</h3><span class="field-caption">Frame color</span>
      <div class="palette" aria-label="Frame color">${themes.map((theme) =>
        `<button class="swatch theme-${theme}${theme === frame.theme ? ' selected' : ''}" title="${theme}" aria-label="${theme}" aria-pressed="${theme === frame.theme}" data-theme="${theme}"></button>`).join('')}</div>
    </div>
    <div class="field-group"><h3>Story order</h3><div class="action-grid">
      ${actionButton('move-frame-up', 'arrow-up', 'Move earlier', index === 0)}
      ${actionButton('move-frame-down', 'arrow-down', 'Move later', index === deck.frames.length - 1)}
    </div></div>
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
  if (index > 0) {
    for (const [key, min, max, fallback] of [['bend', -2000, 2000, 0], ['duration', 100, 4000, 620]]) {
      byId(`motion-${key}`).onchange = (event) => {
        const previous = frame.transition?.[key] ?? fallback;
        const raw = event.target.value.trim();
        const value = raw ? Math.round(clamp(Number(raw), min, max)) : previous;
        event.target.value = value;
        if (value !== previous) mutate(() => setMotion(frame, key, value), false);
      };
    }
    byId('preview-move').onclick = () => {
      const step = storySteps(deck).indexOf(frame);
      startPresentation(step - 1);
      requestAnimationFrame(() => movePresentation(step));
    };
  }
  bindField('frame-title', frame, 'title');
  bindField('frame-subtitle', frame, 'subtitle');
  bindGeometry(frame, 48);
  inspector.querySelectorAll('[data-theme]').forEach((button) => {
    button.onclick = () => {
      if (button.dataset.theme !== frame.theme) mutate(() => { frame.theme = button.dataset.theme; });
    };
  });
  byId('move-frame-up').onclick = () => reorder(index, index - 1);
  byId('move-frame-down').onclick = () => reorder(index, index + 1);
  byId('duplicate-frame').onclick = duplicateFrame;
  byId('delete-frame').onclick = deleteSelection;
  inspector.querySelectorAll('[data-select-connection]').forEach((button) => {
    button.onclick = () => selectConnection(button.dataset.selectConnection);
  });
}

function render(inspect = true) {
  if (document.activeElement !== byId('deck-name')) byId('deck-name').value = deck.title;
  byId('undo').disabled = !history.canUndo;
  byId('redo').disabled = !history.canRedo;
  byId('present').disabled = deck.frames.length === 0;
  byId('path-tool').disabled = deck.frames.length < 2 && tool !== 'path';
  byId('group-tool').disabled = deck.frames.length < 2;
  byId('connect-tool').disabled = deck.frames.length < 2;
  const picked = builder?.frameIds.length ?? 0;
  byId('finish-builder').hidden = tool !== 'group';
  byId('finish-builder').disabled = picked < 2;
  byId('builder-hint').textContent = tool === 'group'
    ? (picked ? `${picked} selected. Tap frames to add or remove them.` : 'Tap two or more frames for this step.')
    : (picked ? 'Tap the destination frame.' : 'Tap the frame where the arrow starts.');
  const remaining = deck.frames.length - pathPicked.length;
  byId('path-hint').textContent = remaining
    ? 'Tap frames in playback order. Drag the diamond to bend a move.'
    : 'Path set. Select a frame to adjust its camera move.';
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
  byId('minimap').innerHTML = `<span class="minimap-plot">${deck.frames.map((f) =>
    `<span class="minimap-frame theme-${f.theme}" style="${mapRect(f.x, f.y, f.w, f.h)}"></span>`).join('')}
    <span class="minimap-camera" style="${mapRect(-camera.x / camera.scale, -camera.y / camera.scale, viewport.clientWidth / camera.scale, viewport.clientHeight / camera.scale)}"></span>
    </span><span class="minimap-caption">${icon('map')} Overview</span>`;
}

function addFrame() {
  setTool('select');
  const bounds = boundsForFrames(deck.frames);
  const frame = newFrame({
    title: `Frame ${deck.frames.length + 1}`,
    x: deck.frames.length ? bounds.x + bounds.w + 80 : -280,
    y: deck.frames.length ? bounds.y + 48 : -160,
  });
  mutate(() => {
    deck.frames.push(frame);
    selectedOverviewId = undefined;
    selectedConnectionId = undefined;
    selectedFrameId = frame.id;
    selectedItemId = undefined;
    inspectorTab = 'frame';
  });
  focusFrame(frame, 1);
  viewport.focus();
}

function addItem(type, properties = {}) {
  if (!selectedFrame()) addFrame();
  setTool('select');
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
    selectedOverviewId = undefined;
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
    selectedFrameId = clone.id;
  });
  focusFrame(clone);
}

function deleteSelection() {
  if (picking()) setTool('select');
  const overview = selectedOverview();
  const connection = selectedConnection();
  if (overview || connection) {
    mutate(() => {
      if (overview) deck.overviews = deck.overviews.filter(({ id }) => id !== overview.id);
      if (connection) deck.connections = deck.connections.filter(({ id }) => id !== connection.id);
      selectedOverviewId = undefined;
      selectedConnectionId = undefined;
    });
    return;
  }
  const frame = selectedFrame();
  if (!frame) return;
  const item = selectedItem();
  mutate(() => {
    if (item) {
      frame.items = frame.items.filter(({ id }) => id !== item.id);
    } else {
      const index = deck.frames.indexOf(frame);
      deck.frames.splice(index, 1);
      const previous = deck.frames[index - 1]?.id ?? null;
      for (const overview of deck.overviews) {
        overview.frameIds = overview.frameIds.filter((id) => id !== frame.id);
        if (overview.afterFrameId === frame.id) overview.afterFrameId = previous;
      }
      deck.overviews = deck.overviews.filter(({ frameIds }) => frameIds.length >= 2);
      deck.connections = deck.connections.filter(({ from, to }) => from !== frame.id && to !== frame.id);
      pathPicked = pathPicked.filter((id) => id !== frame.id);
      selectedFrameId = deck.frames[Math.min(index, deck.frames.length - 1)]?.id;
    }
    selectedItemId = undefined;
  });
  if (!item) fitCanvas();
}

function reorder(from, to) {
  if (from === to || from < 0 || to < 0 || to >= deck.frames.length) return;
  if (tool === 'path') setTool('select');
  mutate(() => {
    const [frame] = deck.frames.splice(from, 1);
    deck.frames.splice(to, 0, frame);
  });
}

function setTool(value) {
  const pathChanged = (tool === 'path') !== (value === 'path');
  const wasPicking = picking();
  tool = value;
  for (const name of ['select', 'pan', 'path', 'group', 'connect']) {
    const button = byId(`${name}-tool`);
    button.classList.toggle('selected', name === tool);
    button.setAttribute('aria-pressed', name === tool);
  }
  viewport.classList.toggle('pan-mode', tool === 'pan' || spaceHeld);
  viewport.classList.toggle('path-mode', tool === 'path');
  viewport.classList.toggle('picking-mode', picking());
  byId('path-controls').hidden = tool !== 'path';
  byId('builder-controls').hidden = !picking();
  if (!picking()) builder = undefined;
  if (!pathChanged && wasPicking === picking()) return;
  if (pathChanged) pathPicked = [];
  if (tool === 'path') {
    selectedItemId = undefined;
    selectedOverviewId = undefined;
    selectedConnectionId = undefined;
    inspectorTab = 'frame';
    fitCanvas();
  }
  render();
}

function beginBuilder(mode, overview) {
  if (deck.frames.length < 2) return;
  setTool(mode);
  builder = {
    overview,
    frameIds: overview ? [...overview.frameIds] : [],
    anchor: overview ? overview.afterFrameId : selectedFrameId ?? null,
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
      selectedOverviewId = undefined;
      selectedItemId = undefined;
    });
    revealInspector();
    return;
  }
  render();
}

function finishOverview() {
  if (tool !== 'group' || !builder || builder.frameIds.length < 2) return;
  const { overview, frameIds, anchor } = builder;
  const entry = overview ?? newOverview(frameIds, anchor);
  setTool('select');
  mutate(() => {
    entry.frameIds = frameIds;
    if (!overview) deck.overviews.push(entry);
    selectedOverviewId = entry.id;
    selectedConnectionId = undefined;
    selectedItemId = undefined;
  });
  revealInspector();
}

function selectConnection(id) {
  selectedConnectionId = id;
  selectedOverviewId = undefined;
  selectedItemId = undefined;
  render();
  revealInspector();
}

function selectOverview(overview) {
  selectedOverviewId = overview.id;
  selectedConnectionId = undefined;
  selectedItemId = undefined;
  focusFrame(boundsForFrames(overviewFrames(overview)));
  render();
  revealInspector();
}

function choosePathFrame(id) {
  const frame = deck.frames.find((entry) => entry.id === id);
  if (pathPicked.includes(id)) {
    setSelection(id);
    return;
  }
  const position = pathPicked.length;
  pathPicked.push(id);
  mutate(() => {
    deck.frames.splice(deck.frames.indexOf(frame), 1);
    deck.frames.splice(position, 0, frame);
    selectedFrameId = id;
    selectedOverviewId = undefined;
    selectedConnectionId = undefined;
  });
}

function setMotion(frame, key, value) {
  frame.transition ??= { bend: 0, duration: 620 };
  frame.transition[key] = value;
}

function animateCamera(from, to, destination, settings) {
  const width = presentationViewport.clientWidth;
  const height = presentationViewport.clientHeight;
  const initial = fitView(presentationViewport, from, 75, 2.2);
  const curve = motionCurve(from, to);
  const frames = Array.from({ length: 25 }, (_, index) => {
    const progress = index / 24;
    const center = pointOnCurve(curve, progress);
    const scale = initial.scale * (destination.scale / initial.scale) ** progress;
    return { transform: `translate(${px(width / 2 - center.x * scale)}, ${px(height / 2 - center.y * scale)}) scale(${scale})` };
  });
  cameraAnimation = presentationWorld.animate(frames, {
    duration: settings.duration,
    easing: 'cubic-bezier(.27, .73, .26, 1)',
  });
}

function movePresentation(index) {
  presentedSize = [presentationViewport.clientWidth, presentationViewport.clientHeight];
  const previous = presentationIndex;
  presentationIndex = clamp(index, -1, presentationSteps.length - 1);
  const step = presentationSteps[presentationIndex];
  const from = presentationSteps[previous];
  const group = Boolean(step?.frameIds);
  const visible = new Set((group ? overviewFrames(step) : step ? [step] : deck.frames).map(({ id }) => id));
  const wide = !step || group;
  presentation.classList.toggle('is-overview', !step);
  presentation.classList.toggle('is-group', group);
  const bounds = wide ? boundsForFrames(deck.frames.filter(({ id }) => visible.has(id))) : step;
  const view = fitView(presentationViewport, bounds, wide ? 90 : 75, 2.2);
  const adjacent = from && step && !from.frameIds && !group && Math.abs(previous - presentationIndex) === 1;
  const settings = adjacent && presentationSteps[Math.max(previous, presentationIndex)].transition;
  const animate = settings && !matchMedia('(prefers-reduced-motion: reduce)').matches &&
    cameraAnimation?.playState !== 'running';
  cameraAnimation?.cancel();
  presentationWorld.style.transition = animate ? 'none' : '';
  transform(presentationWorld, view);
  if (animate) {
    // The higher-index frame owns this edge. Reverse the curve when going back.
    const target = previous < presentationIndex ? step : { ...step, transition: { ...settings, bend: -settings.bend } };
    animateCamera(from, target, view, settings);
  }
  presentationWorld.querySelectorAll('.frame').forEach((element) => {
    const inView = visible.has(element.dataset.frameId);
    element.classList.toggle('is-current', inView && Boolean(step));
    element.querySelector('.frame-jump').disabled = !wide || !inView;
  });
  presentationWorld.querySelectorAll('[data-from][data-to]').forEach((element) => {
    element.classList.toggle('outside-step', !visible.has(element.dataset.from) || !visible.has(element.dataset.to));
  });
  byId('presentation-progress').textContent = step ? `${presentationIndex + 1} / ${presentationSteps.length}` : 'Overview';
  byId('presentation-name').textContent = group ? step.title : deck.title;
  byId('previous-frame').disabled = presentationIndex < 0;
  byId('next-frame').disabled = presentationIndex >= presentationSteps.length - 1;
  byId('presentation-overview').setAttribute('aria-pressed', String(!step));
}

function startPresentation(index = 0) {
  if (!deck.frames.length) return;
  presentationSteps = storySteps(deck);
  renderWorld(presentationWorld, false);
  presentation.showModal();
  presentationIndex = -1;
  movePresentation(index);
}

function openMenu(open) {
  byId('file-menu').hidden = !open;
  byId('file-toggle').setAttribute('aria-expanded', open);
}

function replaceDeck(nextDeck) {
  setTool('select');
  mutate(() => {
    deck = nextDeck;
    selectedOverviewId = undefined;
    selectedConnectionId = undefined;
    selectedFrameId = deck.frames[0]?.id;
    selectedItemId = undefined;
    inspectorTab = 'frame';
  });
  fitCanvas();
  openMenu(false);
}

function exportDeck() {
  const blob = new Blob([JSON.stringify(deck, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${deck.title.trim().replace(/[^\p{L}\p{N}-]+/gu, '-').replace(/^-+|-+$/g, '') || 'presentation'}.orbit.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  openMenu(false);
}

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
    replaceDeck(parseDeck(await file.text()));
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
byId('image-file').onchange = (event) => {
  const [file] = event.target.files;
  event.target.value = '';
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
      addItem('image', { src: reader.result, w: image.width * scale, h: image.height * scale });
    };
    image.onerror = () => notify('The image could not be opened.');
    image.src = reader.result;
  };
  reader.onerror = () => notify('The image could not be read.');
  reader.readAsDataURL(file);
};

byId('undo').onclick = () => stepHistory('undo');
byId('redo').onclick = () => stepHistory('redo');
byId('fit').onclick = fitCanvas;
byId('minimap').onclick = fitCanvas;
byId('zoom-in').onclick = () => zoomTo(camera.scale * 1.2);
byId('zoom-out').onclick = () => zoomTo(camera.scale / 1.2);
byId('zoom-level').onclick = () => zoomTo(1);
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
  const id = row.dataset.id;
  const overview = deck.overviews.find((entry) => entry.id === id);
  if (overview) {
    if (!picking()) {
      if (tool === 'path') setTool('select');
      selectOverview(overview);
      storyList.querySelector(`[data-id="${id}"] .story-select`)?.focus({ preventScroll: true });
    }
    return;
  }
  if (picking()) {
    chooseBuilderFrame(id);
    storyList.querySelector(`[data-id="${id}"] .story-select`)?.focus({ preventScroll: true });
    return;
  }
  if (tool === 'path') {
    choosePathFrame(id);
    storyList.querySelector(`[data-id="${id}"] .story-select`)?.focus({ preventScroll: true });
    return;
  }
  if (id !== selectedFrameId || selectedItemId || selectedOverviewId || selectedConnectionId || inspectorTab !== 'frame') {
    setSelection(id);
    storyList.querySelector(`[data-id="${id}"] .story-select`)?.focus({ preventScroll: true });
  }
  const frame = selectedFrame();
  const left = frame.x * camera.scale + camera.x;
  const top = frame.y * camera.scale + camera.y;
  if (left + frame.w * camera.scale < 0 || left > viewport.clientWidth ||
      top + frame.h * camera.scale < 0 || top > viewport.clientHeight) {
    focusFrame(frame);
  }
});
storyList.addEventListener('dblclick', (event) => {
  const row = event.target.closest('.story-row');
  const frame = row && deck.frames.find((entry) => entry.id === row.dataset.id);
  if (frame && !picking()) focusFrame(frame);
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
  reorder(deck.frames.findIndex((frame) => frame.id === storyDrag), deck.frames.findIndex((frame) => frame.id === row.dataset.id));
  storyDrag = undefined;
});
storyList.addEventListener('dragend', () => { storyDrag = undefined; });

viewport.tabIndex = 0;
viewport.addEventListener('wheel', (event) => {
  event.preventDefault();
  const { left, top } = viewport.getBoundingClientRect();
  const delta = event.deltaY * (event.deltaMode ? 22 : 1);
  zoomTo(camera.scale * Math.exp(-delta * 0.0015), event.clientX - left, event.clientY - top);
}, { passive: false });

viewport.addEventListener('pointerdown', (event) => {
  if (drag || (event.button !== 0 && event.button !== 1)) return;
  event.preventDefault();
  const frameId = event.target.closest('.frame')?.dataset.frameId;
  const connectionId = event.target.closest('[data-connection-id]')?.dataset.connectionId;
  const itemId = event.target.closest('[data-item-id]')?.dataset.itemId;
  const resize = Boolean(event.target.closest('[data-resize]'));
  const bending = Boolean(event.target.closest('[data-bend]'));
  const hand = tool === 'pan' || spaceHeld || event.button === 1;
  const pan = hand || (!frameId && !bending);
  viewport.focus({ preventScroll: true });
  if (!hand && picking() && frameId) {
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
  if (!pan && !bending && (frameId !== selectedFrameId || itemId !== selectedItemId ||
      selectedOverviewId || selectedConnectionId)) {
    setSelection(frameId, itemId);
  }
  const target = pan ? camera : selectedItem() ?? selectedFrame();
  drag = {
    id: event.pointerId, pan, resize, target, moved: false,
    startX: event.clientX, startY: event.clientY,
    x: target.x, y: target.y, w: target.w, h: target.h,
  };
  if (bending && !pan) {
    const index = deck.frames.indexOf(target);
    drag.normal = motionCurve(deck.frames[index - 1], target).normal;
    drag.bend = target.transition?.bend ?? 0;
  }
  viewport.setPointerCapture(event.pointerId);
});

viewport.addEventListener('pointermove', (event) => {
  if (event.pointerId !== drag?.id) return;
  const dx = event.clientX - drag.startX;
  const dy = event.clientY - drag.startY;
  if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 4) return;
  if (!drag.moved && !drag.pan) history.record(deck);
  drag.moved = true;
  if (drag.pan) {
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
    setMotion(drag.target, 'bend', Math.round(clamp(drag.bend + displacement, -2000, 2000)));
  } else if (drag.resize) {
    drag.target.w = Math.round(clamp(drag.w + dx / camera.scale, item ? 1 : 48,
      item ? Math.max(1, frame.w - item.x) : 100000));
    drag.target.h = Math.round(clamp(drag.h + dy / camera.scale, item ? 1 : 48,
      item ? Math.max(1, frame.h - item.y) : 100000));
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
  const text = event.type === 'pointerup' && !drag.moved && !drag.pan && !drag.resize && !drag.normal
    ? selectedItem() : undefined;
  if (!drag.pan && drag.moved) {
    persist();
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
  const input = byId('item-text');
  if (!input) return;
  revealInspector();
  input.focus();
  input.select();
}

byId('present').onclick = () => startPresentation();
byId('exit-presentation').onclick = () => presentation.close();
presentation.addEventListener('close', () => cameraAnimation?.cancel());
byId('previous-frame').onclick = () => movePresentation(presentationIndex - 1);
byId('next-frame').onclick = () => movePresentation(presentationIndex + 1);
byId('presentation-overview').onclick = () => movePresentation(-1);
byId('presentation-path').onclick = () => {
  const hidden = presentation.classList.toggle('hide-story-path');
  byId('presentation-path').setAttribute('aria-pressed', String(!hidden));
};
presentationWorld.addEventListener('click', (event) => {
  const frameId = event.target.closest('.frame-jump:not(:disabled)')?.closest('.frame').dataset.frameId;
  if (frameId) movePresentation(presentationSteps.findIndex((step) => step.id === frameId));
});

document.addEventListener('click', (event) => {
  if (!event.target.closest('.project-menu')) openMenu(false);
});
document.addEventListener('keydown', (event) => {
  if (presentation.open) {
    if (event.key === 'ArrowRight' || event.key === 'PageDown') movePresentation(presentationIndex + 1);
    else if (event.key === 'ArrowLeft' || event.key === 'PageUp') movePresentation(presentationIndex - 1);
    else if (event.key.toLowerCase() === 'o') movePresentation(-1);
    else return;
    event.preventDefault();
    return;
  }
  if (byId('shortcuts-dialog').open) return;
  if (event.key === 'Escape') {
    openMenu(false);
    if (tool === 'path' || picking()) setTool('select');
  }
  if (event.target.closest('input, textarea, select, [contenteditable]')) return;
  const key = event.key.toLowerCase();
  if ((event.ctrlKey || event.metaKey) && key === 'z') {
    event.preventDefault();
    stepHistory(event.shiftKey ? 'redo' : 'undo');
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
  spaceHeld = false;
  setTool(tool);
}
document.addEventListener('keyup', (event) => {
  if (event.code === 'Space') releaseSpace();
});
window.addEventListener('blur', releaseSpace);

new ResizeObserver(() => {
  setPanelState('story-panel', 'toggle-story');
  setPanelState('inspector-panel', 'toggle-inspector');
  if (showContext) fitCanvas();
  else renderMinimap();
}).observe(viewport);
new ResizeObserver(() => {
  if (presentation.open && (presentedSize[0] !== presentationViewport.clientWidth ||
      presentedSize[1] !== presentationViewport.clientHeight)) movePresentation(presentationIndex);
}).observe(presentationViewport);

persist();
render();
fitCanvas();
