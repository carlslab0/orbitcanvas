import { setupZoom, zoomScenes } from './zoom/actions.js';
import { t, setupLanguage, language, bindMarkup } from './i18n/index.js';
import { offlineStatus } from './files/offline-status.js';
import { openAIStudio } from './ai/ai.js';
import { clearConversion, rememberConversion } from './files/conversion.js';
import { openVersions } from './files/versions.js';
import { editVisit, visitTiming } from './story/visits.js';
import { editTrail } from './story/trail.js';
import { openFinder } from './ui/finder.js';
import { openFeatureMap } from './ui/feature-map.js';
import { openReplace } from './ui/replace.js';
import { openChecks, overflows } from './ui/checks.js';
import { openStoryboard } from './story/storyboard.js';
import { frameDestination, openSectionAssignment, sectionCounts, sectionOptions, stopCount } from './story/sections.js';
import { activeRoute, allRouteEntries, allRouteStops, manageRoutes, overviewPolicy, planRoute, routeChoices } from './story/routes.js';
import { setupEditorViews } from './story/views.js';
import { linkedPictureMenu, resetLinkedPictures } from './canvas/linked-pictures.js';
import { editPhoto, photoMarkup } from './canvas/photo.js';
import { editHeadings, editHeadingText, headingMarkup, headingInspector, headingNames } from './canvas/headings.js';
import { openLayouts, planLayout, layoutDefaults, seedLayout, placeInLayout } from './canvas/layouts.js';
import { FRAME_LAYOUTS } from './core/model.js';
import { openBackdrop } from './canvas/backdrop.js';
import { setupStyles, styleFontStack } from './canvas/stylesets.js';
import { installLayers } from './canvas/layers.js';
import { setupCollection } from './files/collection.js';
import { setupCharts } from './canvas/charts.js';
import { bindRichText, textMarkup } from './canvas/richtext.js';
import { setupTopics } from './canvas/topics.js';
import { openChapters } from './story/chapters.js';
import { inheritChapterHeading, refreshChapterHeadings } from './story/chapter-headings.js';
import { sectionHeadingEditor } from './story/chapter-heading-ui.js';
import { setupDrawing, bindDrawingInspector, drawingMarkup } from './canvas/drawing.js';
import { playbackBookmarks, bookmark, locateBookmark } from './present/resume.js';
import { setupNavigator } from './story/navigator.js';
import { setupRecap } from './present/recap.js';
import { setupPace } from './story/pace.js';
import { setupPresenterTools } from './present/presenter.js';
import { setupStageFocus } from './present/focus.js';
import { selectedFrames, moveFrames, frameBounds, arrangeFrames, duplicateFrames } from './canvas/frameset.js';
import { setupMedia, mediaMarkup, bindMediaInspector, syncMedia } from './canvas/media.js';
import {
  beginTransform, commandMenu, suggestPlacement, duplicateItems, groupMembers, groupSelection, moveLayer, guideMarkup,
  diagramGrip, selectionHandles, snapMove, snapTargets,
} from './canvas/creative.js';
import { setupLibrary } from './files/library.js';
import { mediaDisclosure } from './export/disclosure.js';
import { distantJump, paintPoses, motionReduced, controlMotion, paintEffects, paintView, stageCamera, stageFlight, setupPlaybackTools, readerScript, startReader, offlineFile, staticSlides } from './present/playback.js';
import {
  ARROW_DIRECTIONS, FONT_FAMILIES, backdropFill, backdropStyle, backdropInk, normalizeBackdrop, makeId, webLink, STORAGE_KEY, createBlankDeck, createHistory, createSampleDeck,
  copyPoses, loadDeck, newConnection, newEffect, newFrame, newItem, newSection, newStop, parseDeck, saveDeck,
} from './core/model.js';
import {
  DEFAULT_MOVE, cameraFlight, boundsForFrames, connectedBounds, connectionRoute, connectionLabelSize, canvasBoxes, frameStop, motionCurve, pointOnCurve,
  storyEntries, storySteps, viewForStop, visualBox,
} from './core/story.js';
import { EFFECT_LABELS, headingObjects, mapHeadingIds, objectsInStop, timelineForStop, visibilityAt } from './core/animation.js';

setupLanguage(document.getElementById('ui-language'), () => {
  draftStatus(draftInput);
  offline.refresh();
  render(!draftInput);
});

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
const itemLabels = { video: 'Video', audio: 'Audio', drawing: 'Drawing', text: 'Text', shape: 'Rectangle', circle: 'Circle', line: 'Line', arrow: 'Arrow', image: 'Image' };
const icon = (name) => `<svg class="icon" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const escapeHtml = (text) => String(text).replace(/[&<>"']/g, (char) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const px = (value) => `${value}px`;

function blankPresentation() {
  return { ...createBlankDeck(), title: t('Untitled presentation') };
}

const portable = !!byId('portable-styles');
// The public example is a player, isolated from the browser's local projects.
const demoName = new URLSearchParams(location.search).get('demo');
const demo = ['first-flight','bloom','water-cycle'].includes(demoName);
// An unrecognized presentation link must never reveal the last private deck.
// Discard opaque URL fragments before the author can copy the address.
async function checkLink() {
  const opaque = location.hash.includes('=');
  if (opaque) window.history.replaceState(null, '', location.href.split('#')[0]);
  if (demo || (!opaque && demoName === null) || byId('link-notice')) return;
  const notice = document.createElement('dialog');
  notice.className = 'utility-dialog';
  notice.setAttribute('aria-labelledby', 'link-notice');
  notice.innerHTML = `<form method="dialog" class="dialog-heading">
    <h2 id="link-notice">${t('This link cannot be opened in this version of Orbit.')}</h2>
    <button class="primary-button">${t('Open local editor')}</button>
  </form>`;
  notice.oncancel = event => event.preventDefault();
  notice.onkeydown = event => event.stopPropagation();
  document.body.append(notice);
  notice.showModal();
  await new Promise(resolve => notice.onclose = resolve);
  notice.remove();
}
// Same-document links must preserve pending edits and cover any open project.
window.addEventListener('hashchange', checkLink);
await checkLink();
let library, pendingSave, saveNumber = 0;
let savedDeck = demo ? {} : loadDeck();
// This marker belongs to single-deck storage only. parseDeck drops it when
// loading the editable document, so copies and exports never inherit it.
const fallbackId = savedDeck.deck && savedDeck.snapshot ? JSON.parse(savedDeck.snapshot).fallbackId : undefined;
let saveConflict = false;
let deck = demo ? blankPresentation() : savedDeck.deck ?? createSampleDeck();
let selectedFrameId = deck.frames[0]?.id;
let selectedItemId;
const selectedIds = new Set();
const frameSet = new Set();
const frameSelection = () => selectedFrames(deck, frameSet);
const selection = () => selectedFrame()?.items.filter(item => selectedIds.has(item.id)) ?? [];
let copiedStyle, clipboardItems;
let snapping = true;

let selectedStoryId;
// A free object has a canvas overview for playback, but selecting the object
// must not select that overview as the destination of the next visit.
let insertAfter;
function insertionAnchor() {
  return selectedStoryId ?? (!selectedFrame()?.free && !selectedConnectionId ? activeStop()?.id : undefined)
    ?? (insertAfter && storyEntry(insertAfter)?.node.id);
}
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
let frameSectionChoice;
let toastTimer;
let presentationIndex = -1;
let presentationSteps = [];
const bookmarks = playbackBookmarks();
let recordingShow = false;
let presentationTimeline = timelineForStop(deck);
let effectCursor = 0;
let animationObject, animationSelection = [];
let animationKind = 'fade-in';
let showContext = true;
let inspectorTab = 'frame';
let camera = { x: 0, y: 0, scale: 1 };

const selectedFrame = () => deck.frames.find(({ id }) => id === selectedFrameId);
const selectedItem = () => selectedFrame()?.items.find(({ id }) => id === selectedItemId);
const selectedHeading = () => selectedItemId && headingObjects(selectedFrame()).find(({ id }) => id === selectedItemId);
const storyEntry = (id) => storyEntries(deck).find(({ node }) => node.id === id);
const selectedStory = () => storyEntry(selectedStoryId)?.node;
// Keep a repeated visit's notes, timing and reveals attached to its own
// inspector when moving between that visit and its shared slide content.
let slideVisit;
function syncSlideVisit() {
  const target = selectedStoryId && selectedStory()?.target;
  if (target?.type === 'frame' && deck.frames.some(frame => frame.id === target.frameId)) {
    selectedFrameId = target.frameId;
    slideVisit = selectedStoryId;
  }
}
function focusedVisit(frameId) {
  const stop = slideVisit && storyEntry(slideVisit)?.node;
  return stop?.target?.type === 'frame' && stop.target.frameId === frameId ? stop : frameStop(deck, frameId);
}
const activeStop = () => selectedStoryId
  ? (selectedStory()?.type === 'stop' ? selectedStory() : undefined)
  : focusedVisit(selectedFrameId);
const overviewFrames = (stop) => deck.frames.filter(({ id }) => stop.target.frameIds.includes(id));
const targetLabels = { frame: 'Frame', object: 'Object', region: 'Canvas region', wide: 'Selected frames', canvas: 'Whole canvas' };
const selectedConnection = () => deck.connections.find(({ id }) => id === selectedConnectionId);
const picking = () => tool === 'group' || tool === 'connect';

const editorViews = setupEditorViews({
  viewport, world, fit: fitCanvas, showBoard, addFrame, labels: targetLabels,
  headings: frame => changeHeadings(frame, selectedHeading()?.field),
  state: () => ({
    deck, camera, auto: showContext, frame: selectedFrame(), stop: activeStop(),
    item: selectedIds.size === 1 ? selectedItem() : undefined,
    context: selectedConnectionId ? t('Connection') : frameSet.size ? t('Multiple frames')
      : selectedStoryId && selectedStory()?.type === 'section' ? t('Section') : '',
  }),
  moveCamera(next) { camera = next; showContext = false; updateCamera(); },
  prepare() {
    if (drag || demo) return false;
    drawing.cancel();
    if (picking() || ['path','region'].includes(tool)) setTool('select');
    syncSlideVisit();
    return true;
  },
  visit(stop) {
    const entry = storyEntry(stop.id);
    entry.ancestors.forEach(id => collapsedSections.delete(id));
    selectStory(stop);
    storyList.querySelector('[data-id="' + stop.id + '"]')?.scrollIntoView({ block: 'nearest' });
  },
  preview(stop) {
    const template = document.createElement('template');
    renderWorld(template, false);
    return { view: publicView(stop), surface: surfaceMarkup(), content: template.innerHTML };
  },
});


const regularFrames = () => deck.frames.filter(frame => !frame.free);
const freeLayer = () => deck.frames.find(frame => frame.free);
let insertionPoint, lastBlankTap, lastHeadingTap;

function startFreeCanvas(point) {
  setTool('select');
  insertionPoint = point;
  setSelection(freeLayer()?.id);
}

function ensureCanvas() {
  let layer = freeLayer();
  if (!layer) {
    layer = newFrame({ title: t('Free canvas'), free: true });
    deck.frames.push(layer);
  }
  if (!overviewPolicy(deck).omitCanvasOverview && !frameStop(deck, layer.id)) {
    deck.story.push(newStop({ type: 'canvas' }, { title: t('Overview'), automatic: true }));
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
  if (type === 'text') {
    item.fontSize = Math.round(24 * factor);
    if (deck.backdrop && !properties.color) item.color = backdropInk(deck.backdrop);
  }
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
  input.setAttribute('aria-label', t('Edit canvas text'));
  input.maxLength = 500;
  input.value = item.text;
  element.replaceChildren(input);
  bindRichText({ item, input, mutate, notify, inline: true, onCancel: () => renderWorld(world, true),
    preview: draft => trackTextDraft(input, item, draft, true),
  });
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
  const partialGroups = new Set(source.items.filter(item => !items.includes(item)).map(item => item.groupId));
  for (const item of items) if (partialGroups.has(item.groupId)) delete item.groupId;
  source.items = source.items.filter(item => !items.includes(item));
  for (const stop of allRouteStops(deck)) {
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
    for (const { node, siblings, index } of allRouteEntries(deck).reverse()) {
      if (node.automatic && node.target.type === 'canvas') siblings.splice(index, 1);
    }
  }
}

function wrapSelection(source, items) {
  const box = boundsForFrames(items);
  const frame = newFrame({ title: '', x: box.x - 32, y: box.y - 32, w: box.w + 64, h: box.h + 64 });
  deck.frames.push(frame);
  appendFrameStop(frame, items.find(item => item.text)?.text.slice(0, 60) || t('New frame'));
  transferItems(source, frame, items);
}

function finishPlacement(moving) {
  const source = selectedFrame();
  const items = moving.map(entry => entry.item);
  if (editorViews.slides && !source.free) {
    // Keep a dragged selection together and on its own slide. Hidden
    // neighbours must never receive a drop in this view.
    const box = boundsForFrames(items);
    const dx = clamp(box.x, Math.min(0,source.w-box.w), Math.max(0,source.w-box.w)) - box.x;
    const dy = clamp(box.y, Math.min(0,source.h-box.h), Math.max(0,source.h-box.h)) - box.y;
    for (const item of items) { item.x += dx; item.y += dy; }
    return;
  }
  const inside = frame => items.map(visualBox).every(item => {
    const x = source.x + item.x - frame.x, y = source.y + item.y - frame.y;
    return x >= 0 && y >= 0 && x + item.w <= frame.w && y + item.h <= frame.h;
  });
  if (!source.free && inside(source)) return;
  const destination = regularFrames().reverse().find(inside);
  if (destination) transferItems(source, destination, items);
  else if (!source.free) transferItems(source, ensureCanvas(), items);
}

function chooseItems(items) {
  frameSet.clear();
  selectedIds.clear();
  for (const item of items) selectedIds.add(item.id);
  selectedItemId = items.at(-1)?.id;
}

function arrange(frame, items, action) {
  const horizontal = ['left', 'right', 'across', 'center'].includes(action);
  const axis = horizontal ? 'x' : 'y';
  const size = horizontal ? 'w' : 'h';
  const units = new Map();
  for (const item of items) {
    const key = item.groupId || item.id;
    if (!units.has(key)) units.set(key, []);
    units.get(key).push(item);
  }
  const boxes = Array.from(units.values(), members => ({ ...boundsForFrames(members), members }));
  const start = Math.min(...boxes.map(box => box[axis]));
  const end = Math.max(...boxes.map(box => box[axis] + box[size]));
  const move = (box, to) => {
    for (const item of box.members) item[axis] += Math.round(to - box[axis]);
  };
  if (action === 'across' || action === 'down') {
    if (boxes.length < 3) return;
    const gap = (end - start - boxes.reduce((sum, box) => sum + box[size], 0)) / (boxes.length - 1);
    let cursor = start;
    for (const box of boxes.sort((a, b) => a[axis] - b[axis])) {
      move(box, cursor);
      cursor += box[size] + gap;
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
    const copies = duplicateItems(items, dx, dy);
    frame.items.push(...copies);
    chooseItems(copies);
  } else {
    const fraction = ['center', 'middle'].includes(action) ? 0.5 : ['right', 'bottom'].includes(action) ? 1 : 0;
    for (const box of boxes) move(box, start + fraction * (end - start - box[size]));
  }
}

function arrangeAction(frame, items, action) {
  const editable = items.filter(item => !item.locked);
  const locked = editable.length !== items.length;
  if (!action) return;
  if (action === 'remove') return deleteSelection();
  if (action === 'group' || action === 'ungroup') return mutate(() => groupSelection(frame, items, action === 'ungroup'));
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
}

function addArrangeControls(frame) {
  const items = selection();
  const editable = items.filter(item => !item.locked);
  const locked = editable.length !== items.length;
  const actions = { duplicate: t('Duplicate'), lock: locked ? t('Unlock') : t('Lock'), front: t('To front'), back: t('To back') };
  if (editable.length) {
    if (frame.free) actions.wrap = t('Frame selection');
    else actions.detach = t('Detach');
    actions.zoom = t('Zoom stop');
  }
  if (!locked && items.length > 1 && (!items[0].groupId || items.some(item => item.groupId !== items[0].groupId))) actions.group = t('Group');
  if (!locked && items.some(item => item.groupId)) actions.ungroup = t('Ungroup');
  const count = new Set(editable.map(item => item.groupId || item.id)).size;
  if (count > 1) Object.assign(actions, {
    left: t('Left'), center: t('Center'), right: t('Right'), top: t('Top'), middle: t('Middle'), bottom: t('Bottom'),
  });
  if (count > 2) Object.assign(actions, { across: 'Space ↔', down: 'Space ↕' });
  if (items.length > 1 && editable.length) actions.remove = 'Delete';
  const group = document.createElement('div');
  group.className = 'field-group';
  group.innerHTML = '<h3>' + (items.length > 1 ? t('{0} selected', items.length) : t('Arrange')) + '</h3>' +
    (locked ? '<p class="inspector-hint">' + t('Locked objects stay in place.') + '</p>' : '') +
    '<div class="arrange">' + Object.entries(actions).map(([key, label]) =>
      '<button class="secondary-button" data-arrange="' + key + '"' +
      (!editable.length && key !== 'lock' ? ' disabled' : '') + '>' + label + '</button>').join('') + '</div>';
  group.onclick = event => arrangeAction(frame, items, event.target.dataset.arrange);
  const groupId = items[0]?.groupId;
  if (groupId?.startsWith('chart-') && items.every(i => i.groupId === groupId) &&
      !frame.items.some(i => i.groupId === groupId && i.locked)) {
    const edit = document.createElement('button');
    edit.id = 'edit-chart';
    edit.className = 'primary-button';
    const table = frame.items.some(i => i.groupId === groupId && i.id.startsWith('plot-card-') && i.text === 'Table chart');
    edit.textContent = table ? t('Edit table') : t('Edit chart');
    edit.onclick = () => charts.open(frame, groupId);
    const reuse = document.createElement('button');
    reuse.id = 'reuse-chart';
    reuse.className = 'secondary-button';
    reuse.textContent = table ? t('Create linked chart') : t('Reuse data in a new view');
    reuse.onclick = () => charts.open(frame, groupId, true);
    group.prepend(edit, reuse);
  }
  if (!demo) {
    group.insertAdjacentHTML('beforeend', actionButton('save-to-collection', 'template', t('Save to collection')));
    group.querySelector('#save-to-collection').onclick = () => collection.save();
  }
  // Put the editable content first, especially when the inspector is a
  // shallow phone tray. Keep group and chart actions first for a selection.
  const textControls = inspector.querySelector('.type-controls');
  if (textControls) textControls.after(group);
  else inspector.prepend(group);
}

function selectField(label, key, values, current) {
  return `<label class="field-label"><span>${label}</span><select id="${key}">
    ${values.map(value => `<option value="${escapeHtml(value)}"${value === current ? ' selected' : ''}>${value === 'system-ui' ? 'System' : escapeHtml(value)}</option>`).join('')}
  </select></label>`;
}

function updateTextFit() {
  const hint = byId('text-overflow');
  if (!hint) return;
  const node = world.querySelector('.item-text.selected');
  hint.hidden = !node?.textContent.trim() || !overflows(node);
}

function bindTextFit(item) {
  const hint = document.createElement('div');
  hint.className = 'text-overflow';
  hint.id = 'text-overflow';
  hint.hidden = true;
  hint.innerHTML = '<span role="status">' + t('Text is clipped') + '</span><button type="button" id="fit-text" title="' + t('Reduce the font size to fit this box') + '">' + t('Fit text') + '</button>';
  byId('item-text').closest('label').after(hint);
  byId('fit-text').onclick = () => {
    const node = world.querySelector('.item-text.selected');
    if (node?.dataset.itemId !== item.id || !overflows(node)) return;
    // Measure the actual styled text, including rich spans, inside the box.
    // Probe only on demand. A successful fit is a single undoable edit.
    const original = node.style.fontSize;
    let low = 6, high = Math.floor(parseFloat(getComputedStyle(node).fontSize)), best;
    while (low <= high) {
      const size = Math.floor((low + high) / 2);
      node.style.fontSize = px(size);
      if (overflows(node)) high = size - 1;
      else { best = size; low = size + 1; }
    }
    node.style.fontSize = original;
    if (!best) return notify(t('Make the box larger or shorten the text.'));
    mutate(() => { item.fontSize = best; });
    byId('item-text')?.focus({ preventScroll: true });
    notify((t('Text fitted at') + ' ') + best + ' px');
  };
}

function addStyleControls(frame, item) {
  const text = item.type === 'text';
  if (!text && item.type !== 'image') return;
  const group = document.createElement('div');
  group.className = text ? 'field-group type-controls' : 'field-group';
  const fields = text ? [
    ['fontSize', t('Size (px)'), Math.round(clamp(frame.w * .042, 12, 36)), 6, 500],
    ['weight', t('Weight'), 680, 100, 900], ['spacing', t('Letter gap (px)'), 0, -5, 50],
    ['lineHeight', t('Line height'), 1.14, 0.7, 3],
  ] : [
    ['zoom', t('Zoom (%)'), 100, 100, 600], ['cropX', t('Across (%)'), 50, 0, 100], ['cropY', t('Down (%)'), 50, 0, 100],
  ];
  const toggles = text ? { italic: t('Italic'), underline: t('Underline') } : { flipX: t('Flip across'), flipY: t('Flip vertically') };
  group.innerHTML = '<h3>' + (text ? t('Typography') : t('Crop image')) + '</h3>' +
    (text ? selectField(t('Font'), 'fontFamily', FONT_FAMILIES, item.fontFamily) : actionButton('edit-photo', 'image', t('Crop, shape and color'))) +
    '<div class="geometry-grid">' + fields.map(([key, label, initial, min]) =>
      field(label, key, item[key] ?? initial, { type: 'number', min })).join('') +
    (text ? selectField(t('Alignment'), 'align', ['left', 'center', 'right'], item.align) +
      selectField(t('Vertical'), 'valign', ['top', 'middle', 'bottom'], item.valign) : '') + '</div>' +
    '<div class="arrange">' + Object.entries(toggles).map(([key, label]) =>
      `<button class="secondary-button" id="${key}" aria-pressed="${!!item[key]}">${label}</button>`).join('') + '</div>' +
    (text ? '<div class="arrange"><button class="secondary-button" id="copy-style">' + t('Copy style') + '</button><button class="secondary-button" id="paste-style">' + t('Paste style') + '</button></div>'
      : '<button class="secondary-button" id="reset-crop">' + t('Reset crop') + '</button>');
  inspector.firstElementChild.after(group);
  for (const [key, , initial, min, max] of fields) {
    byId(key).max = max;
    if (key === 'lineHeight') byId(key).step = .01;
    bindField(key, item, key, value => value ? clamp(key === 'lineHeight' ? Number(value) : Math.round(Number(value)), min, max) : initial);
  }
  for (const key of Object.keys(toggles)) {
    byId(key).onclick = () => {
      mutate(() => { item[key] = !item[key]; }, false);
      byId(key).setAttribute('aria-pressed', String(item[key]));
    };
  }
  if (text) {
    for (const key of ['align', 'valign', 'fontFamily']) bindField(key, item, key);
    byId('paste-style').disabled = !copiedStyle;
    byId('copy-style').onclick = () => {
      const keys = [...fields.map(([key]) => key), 'align', 'color', 'fontFamily', 'valign', 'italic', 'underline'];
      copiedStyle = Object.fromEntries(keys.map(key => [key, item[key]]));
      byId('paste-style').disabled = false;
      notify(t('Style copied. Select another text box to paste.'));
    };
    byId('paste-style').onclick = () => mutate(() => Object.assign(item, copiedStyle));
  } else {
    byId('edit-photo').onclick = () => changePhoto(item);
    byId('reset-crop').onclick = () => mutate(() => {
      for (const key of ['stretch', 'zoom', 'cropX', 'cropY', 'flipX', 'flipY']) delete item[key];
    });
  }
}

function addLinkControls(item) {
  if (['video', 'audio'].includes(item.type)) return;
  const steps = storySteps(deck).filter(stop => viewForStop(deck, stop));
  const group = document.createElement('div');
  group.className = 'field-group';
  group.innerHTML = `<h3>${t('During presentation')}</h3>
    <label class="field-label"><span>${t('On click')}</span><select id="item-jump">
      <option value="">${t('No action')}</option><option value="@website">${t('Open website ↗')}</option>
      ${steps.map((stop, i) => `<option value="${escapeHtml(stop.id)}">${i+1} · ${escapeHtml(storyTitle(stop))}</option>`).join('')}
    </select></label>
    <label class="field-label" id="website-field"><span>${t('Website address')}</span>
      <input type="url" id="item-url" placeholder="https://…" maxlength="2048"></label>`;
  inspector.lastElementChild.before(group);
  const action = byId('item-jump'), url = byId('item-url');
  if (item.jumpId && !steps.some(step => step.id === item.jumpId)) action.add(new Option(t('Missing stop · choose another'), item.jumpId));
  action.value = item.href ? '@website' : item.jumpId || '';
  url.value = item.href || '';
  byId('website-field').hidden = !item.href;
  function setLink(jumpId, href) {
    mutate(() => {
      delete item.jumpId;
      delete item.href;
      if (jumpId) item.jumpId = jumpId;
      if (href) item.href = href;
    }, false);
  }
  action.onchange = () => {
    const external = action.value === '@website';
    byId('website-field').hidden = !external;
    if (external) { url.focus(); url.select(); }
    else { url.value = ''; setLink(action.value); }
  };
  url.onchange = () => {
    const href = webLink(url.value.trim());
    if (!href && url.value.trim()) {
      notify(t('Enter a complete http:// or https:// address without credentials.'));
      url.value = item.href || '';
      action.value = item.href ? '@website' : item.jumpId || '';
      byId('website-field').hidden = !item.href;
      return;
    }
    url.value = href;
    if (!href) action.value = '';
    byId('website-field').hidden = !href;
    setLink(null, href);
  };
  url.onkeydown = event => { if (event.key === 'Enter') url.blur(); };
}

function layoutItems(layout) {
  const labels = layout === 'compare' ? [t('Before'), t('After')] : [t('Discover'), t('Build'), t('Share')];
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

// Checkpoint local text while the field is still focused. Keep the live model
// untouched so the normal change handler still creates just one undo step.
let draftInput, draftTimer, draftDeadline, readDraft, checkpointed, savedDraft;
const saveLabel = byId('save-status').querySelector('span');
const mobileSave = byId('mobile-save');
let savedLabel = saveLabel.textContent;
// Phone headers hide the status except on error. Keep save status
// available in the footer even when a text field stays focused.
new MutationObserver(() => {
  mobileSave.textContent = saveLabel.textContent;
}).observe(saveLabel, { childList: true });
function draftStatus(input) {
  draftInput = input;
  const status = byId('save-status');
  const editing = input?.isConnected && !status.classList.contains('save-error');
  status.classList.toggle('editing', Boolean(editing && !savedDraft));
  const label = editing ? (savedDraft ? 'Draft saved locally' : 'Editing…') : savedLabel;
  if (saveLabel.textContent !== t(label)) saveLabel.textContent = t(label);
  if (!status.classList.contains('save-error')) status.title = label === 'Saved locally'
    ? t('Saved in this browser on this device. Download a copy for a backup.') : t(label);
}
function clearDraftTimers() {
  clearTimeout(draftTimer);
  clearTimeout(draftDeadline);
  draftTimer = draftDeadline = undefined;
}
function finishDraft(event) {
  if (event.target !== draftInput) return;
  clearDraftTimers();
  readDraft = savedDraft = undefined;
  draftStatus(null);
  // Escape and editing back to the original value can skip the change
  // handler. Restore the original snapshot if a checkpoint already ran.
  if (checkpointed) persist();
}
function checkpointDraft() {
  clearDraftTimers();
  if (!draftInput?.isConnected || !readDraft) return;
  const { target, patch } = readDraft();
  // Copy only the edited object and its containers. Embedded media is shared.
  const update = row => row === target ? { ...row, ...patch } : row;
  const story = nodes => nodes.map(node => node.children
    ? { ...update(node), children: story(node.children) } : update(node));
  const snapshot = target === deck ? update(deck) : {
    ...deck, frames: deck.frames.map(frame => ({ ...update(frame), items: frame.items.map(update) })),
    story: story(deck.story), connections: deck.connections.map(update),
  };
  persist(snapshot, readDraft);
}
function trackDraft(input, read) {
  if (demo) return;
  if (draftInput !== input) input.addEventListener('blur', finishDraft, { once: true });
  readDraft = read;
  savedDraft = undefined;
  draftStatus(input);
  clearTimeout(draftTimer);
  draftTimer = setTimeout(checkpointDraft, 450);
  draftDeadline ??= setTimeout(checkpointDraft, 1500);
}
function trackTextDraft(input, item, draft, inline = false) {
  trackDraft(input, () => {
    const patch = { text: draft.text, runs: draft.runs };
    if (inline && item.text !== draft.text) patch.h = Math.max(item.h, input.scrollHeight);
    return { target: item, patch };
  });
}
function flushEditorDraft() {
  const input = draftInput;
  if (!input || !input.isConnected) return;
  input.blur();
}
if (!demo) {
  window.addEventListener('pagehide', flushEditorDraft, true);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) flushEditorDraft();
  });
}

const rescue = document.createElement('button');
rescue.id = 'save-rescue';
rescue.hidden = true;
// Blurring a failed edit starts a retry and can hide the button before click.
rescue.onpointerdown = event => event.preventDefault();
rescue.onclick = () => {
  flushEditorDraft();
  if (library) library.open();
  else exportDeck();
};
if (!demo) byId('save-status').append(rescue);

function saveStatus(message, failed = false) {
  const status = byId('save-status');
  status.classList.toggle('save-error', failed);
  rescue.hidden = !failed;
  rescue.textContent = failed ? (library ? t('Recover') : t('Download backup')) : '';
  savedLabel = message;
  status.title = message;
  draftStatus(draftInput);
}

function persist(snapshot = deck, draft, opening = false) {
  if (!draft) refreshBookmark();
  if (demo) return;
  checkpointed = Boolean(draft);
  if (library) {
    const number = ++saveNumber;
    saveStatus('Saving…');
    pendingSave = library.save(snapshot).then(ok => {
      if (number === saveNumber) {
        pendingSave = undefined;
        if (ok) {
          savedDraft = draft && draft === readDraft;
          saveStatus('Saved locally');
        }
      }
      return ok;
    });
    return;
  }
  const status = byId('save-status');
  // Store the marker atomically with the edit. Merely opening a legacy deck
  // or returning to single-deck mode must not produce another recovery offer.
  const result = savedDeck.error || saveConflict ? {} : saveDeck({
    ...snapshot, fallbackId: opening ? fallbackId : makeId('fallback'),
  }, savedDeck.snapshot);
  if (result.snapshot !== undefined) savedDeck.snapshot = result.snapshot;
  if (result.conflict) saveConflict = true;
  const message = savedDeck.error ? 'Autosave paused · saved deck needs recovery'
    : saveConflict ? 'Autosave paused · another tab saved a deck'
    : result.full ? 'Storage full · Local save unavailable'
    : result.unavailable ? 'Local save unavailable' : 'Saved locally';
  savedDraft = draft && draft === readDraft;
  saveStatus(message, Boolean(savedDeck.error || saveConflict || result.unavailable));
  if (savedDeck.error) status.title = savedDeck.error;
  byId('recover-saved').hidden = !savedDeck.error;
  byId('download-saved').hidden = !savedDeck.error || savedDeck.raw === null;
}

function mutate(update, inspect = true, patch) {
  history.record(deck);
  update();
  refreshChapterHeadings(deck);
  persist();
  render(inspect, patch);
}

function stepHistory(action) {
  const snapshot = history[action](deck);
  if (!snapshot) return;
  if (picking() || tool === 'region') setTool('select');
  deck = snapshot;
  pathPicked = [];
  const lostSelection = selectedFrameId && !selectedFrame();
  if (!selectedFrame()) selectedFrameId = deck.frames[0]?.id;
  if (!selectedItem() && !selectedHeading()) selectedItemId = undefined;
  if (!selectedStory()) selectedStoryId = undefined;
  if (!selectedConnection()) selectedConnectionId = undefined;
  persist();
  render();
  if (selectedStory()?.type === 'section') revealSection(selectedStoryId);
  if (lostSelection) fitCanvas();
}

function setSelection(frameId, itemId) {
  frameSet.clear();
  selectedStoryId = undefined;
  selectedConnectionId = undefined;
  selectedFrameId = frameId;
  selectedIds.clear();
  selectedItemId = itemId;
  inspectorTab = 'frame';
  render();
}

function storyTitle(node) {
  if (node.type === 'section') return node.title || t('Untitled section');
  const frame = deck.frames.find(({ id }) => id === node.target.frameId);
  const item = frame?.items.find(({ id }) => id === node.target.itemId);
  return node.title || (node.target.type === 'frame' ? frame?.title || t('Missing frame')
    : node.target.type === 'object' ? item?.text.trim().slice(0, 60) || t(itemLabels[item?.type]) || t('Missing object')
    : node.target.type === 'wide' ? t('Zoom out') : t(targetLabels[node.target.type]));
}

function thumbnail(frame) {
  if ((frame.illustration && !frame.backdrop) || !frame.items.length) return '<span class="thumb-mark"></span>';
  return frame.items.slice(-40).map(item => {
    const text = item.type === 'text';
    const ink = ['image', 'video', 'audio'].includes(item.type) ? '#9286cb' : item.color;
    const width = text ? Math.min(item.w, item.text.length * (item.fontSize || 22) * .55) : item.w;
    const height = text ? Math.min(item.h, (item.fontSize || 22) * .7) : item.h;
    return `<i class="thumb-object" style="left:${100 * item.x / frame.w}%;top:${100 * item.y / frame.h}%;
      width:${100 * width / frame.w}%;height:${100 * height / frame.h}%;background:${ink};
      border-radius:${item.type === 'circle' ? '50%' : '1px'};opacity:${(item.opacity ?? 100) / 100};
      transform:rotate(${item.rotation || 0}deg)"></i>`;
  }).join('');
}

function renderStory() {
  routeChoices(byId('active-route'), deck);
  const count = regularFrames().length;
  const entries = storyEntries(deck);
  const steps = entries.filter(({ node }) => node.type === 'stop');
  const positions = new Map(steps.map(({ node }, index) => [node.id, index + 1]));
  const counts = sectionCounts(entries);
  const target = byId('frame-section');
  byId('frame-section-label').hidden = !counts.size;
  sectionOptions(target, entries, storyTitle);
  target.value = nextFrameDestination(entries).section?.id ?? '';
  target.title = target.selectedOptions[0].textContent;
  byId('manage-sections').disabled = !steps.length;
  const active = insertAfter = insertionAnchor();
  const placing = regionDraft && !regionDraft.stop;
  const reference = placing && entries.find(row => row.node.id === regionDraft.anchor);
  const hint = byId('region-position');
  hint.hidden = !placing;
  if (placing) {
    hint.textContent = !reference ? t('At end of route')
      : reference.node.type === 'section' && reference.depth < 11 ? t('In section · {0}', storyTitle(reference.node))
      : reference.node.type === 'section' ? t('After section · {0}', storyTitle(reference.node))
      : t('After stop {0}', positions.get(reference.node.id));
    hint.title = hint.textContent;
  }
  byId('story-count').textContent = steps.length;
  byId('status-frames').textContent = t(count === 1 ? '{0} frame on canvas' : '{0} frames on canvas', count);
  // One background per frame, even when its story stop is repeated.
  const fills = new Map();
  for (const key of Array.from(storyList.style)) {
    if (key.startsWith('--thumbnail-')) storyList.style.removeProperty(key);
  }
  for (const frame of regularFrames()) {
    const bg = normalizeBackdrop(frame.backdrop);
    if (!bg) continue;
    const name = '--thumbnail-' + fills.size;
    storyList.style.setProperty(name, backdropFill(bg));
    fills.set(frame, 'background:var(' + name + ')');
  }
  storyList.innerHTML = entries.filter(({ ancestors }) => !ancestors.some((id) => collapsedSections.has(id)))
    .map(({ node, depth }) => {
      const current = node.id === active;
      const title = escapeHtml(storyTitle(node));
      const common = `class="story-row${current ? ' selected' : ''}${node.type === 'section' ? ' story-section' : ''}" draggable="true"
        data-id="${node.id}" style="--story-depth:${depth}"`;
      if (node.type === 'section') {
        return `<div ${common}><button class="section-toggle icon-button" data-section-toggle="${node.id}"
          aria-label="${t('Toggle {0}', title)}" aria-expanded="${!collapsedSections.has(node.id)}">${icon('chevron-right')}</button>
          <button class="story-select" aria-description="${stopCount(counts.get(node.id))}"${current ? ' aria-current="true"' : ''}><strong>${title}</strong>
            <span class="section-size" aria-hidden="true" title="${stopCount(counts.get(node.id))}">${counts.get(node.id)}</span></button>
          ${icon('grip')}</div>`;
      }
      const frame = node.target.type === 'frame' ? deck.frames.find(({ id }) => id === node.target.frameId) : undefined;
      const missing = !viewForStop(deck, node);
      const label = missing ? t('Repair target') : node.target.type === 'wide'
        ? t('{0} frames', node.target.frameIds.length) : t(targetLabels[node.target.type]);
      return `<div ${common}>
        <button class="story-select"${current ? ' aria-current="step"' : ''}>
          <span class="story-number">${String(positions.get(node.id)).padStart(2, '0')}</span>
          <span data-thumb-frame="${frame?.id ?? ''}" style="${fills.get(frame) || ''}" data-art="${frame?.backdrop ? '' : frame?.illustration ?? ''}" class="story-thumb ${(frame?.backdrop || (frame?.items.length && !frame.illustration)) ? 'live-thumb' : ''} ${frame ? `theme-${frame.theme}` : 'overview-thumb'}" aria-hidden="true">
            ${frame ? thumbnail(frame) : icon(missing ? 'close' : 'fit')}
          </span>
          <span class="story-text"><strong>${title}</strong><small>${label}</small></span>
        </button>
        ${icon('grip')}
      </div>`;
    }).join('') || '<p class="story-empty">' + t('Place an idea on the canvas or add a frame.') + '</p>';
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
    (item.fontFamily ? 'font-family:' + styleFontStack(item.fontFamily) + ';' : '') +
    (item.italic ? 'font-style:italic;' : '') + (item.underline ? 'text-decoration:underline;' : '') +
    (item.lineHeight ? 'line-height:' + item.lineHeight + ';' : '') +
    (item.valign && item.valign !== 'top' ? 'align-content:' + (item.valign === 'middle' ? 'center;' : 'end;') : '') +
    (item.fontSize ? 'font-size:' + px(item.fontSize) + ';' : '') +
    (item.weight ? 'font-weight:' + item.weight + ';' : '') +
    'letter-spacing:' + px(item.spacing ?? 0) + ';text-align:' + (item.align ?? 'start');
  const color = item.type === 'text' ? 'color' : item.type === 'arrow' ? '--arrow-color' :
    item.type === 'drawing' ? '--drawing-fill' : 'background-color';
  const geometry = (item.rotation ? 'transform:rotate(' + item.rotation + 'deg);' : '') +
    (item.opacity != null ? '--item-opacity:' + item.opacity / 100 + ';' : '');
  const link = item.jumpId ? 'data-jump-id="' + escapeHtml(item.jumpId) + '"' :
    item.href ? 'data-link="' + escapeHtml(item.href) + '"' : '';
  const accessible = link && !editing ? 'role="link" tabindex="0" aria-label="' +
    escapeHtml(item.text || (item.href ? t('Open website') : t('Jump to story stop'))) + '"' : '';
  const content = item.type === 'image' && item.src
    ? photoMarkup(item, escapeHtml)
    : item.type === 'drawing' ? drawingMarkup(item)
    : item.type === 'audio' || item.type === 'video' ? mediaMarkup(item, editing)
    : item.type === 'text' ? textMarkup(item) : '';
  return `<div class="frame-item item-${item.type}${selected ? ' selected' : ''}" data-item-id="${item.id}" ${item.groupId ? 'data-group-id="' + escapeHtml(item.groupId) + '"' : ''} ${link} ${accessible}
    ${item.type === 'drawing' ? `data-variant="${escapeHtml(item.variant || '')}"` : ''}
    ${item.type === 'arrow' ? `data-direction="${item.direction}"` : ''}
    ${item.type === 'text' ? 'dir="auto"' : ''}
    style="left:${px(item.x)};top:${px(item.y)};width:${px(item.w)};height:${px(item.h)};${color}:${item.type === 'image' && item.src ? 'transparent' : item.color};${geometry}${typography}">${content}</div>`;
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

function connectionTip(pt, control, weight) {
  const size = 8 + weight;
  const angle = Math.atan2(pt.y - control.y,pt.x - control.x) * 180 / Math.PI;
  return `<path class="connection-tip" fill="currentColor"
    transform="translate(${pt.x} ${pt.y}) rotate(${angle})" d="M1 0 L-${size} ${size*.6} L-${size} -${size*.6} Z"/>`;
}

function renderConnections(editing, source=deck) {
  const frames = new Map(source.frames.map((frame) => [frame.id, frame]));
  const connections = source.connections.map((connection) => {
    const { start, control, end, x, y, length } = connectionRoute(frames.get(connection.from), frames.get(connection.to), connection.bend);
    const d = `M${start.x} ${start.y} Q${control.x} ${control.y} ${end.x} ${end.y}`;
    const active = editing && connection.id === selectedConnectionId;
    const weight = connection.weight ?? 4;
    const dash = connection.dash === 'dotted' ? 'stroke-linecap="round" stroke-dasharray="0 ' + (weight*2.7) + '"'
      : connection.dash === 'dashed' ? 'stroke-dasharray="' + (weight*3.5) + ' ' + (weight*2) + '"' : '';
    const color = connection.color || (source.backdrop ? backdropInk(source.backdrop) : null);
    const ink = color ? 'style="color:' + color + '"' : '';
    const outline = color ? ';stroke:' + backdropInk({kind:'solid',color}) : '';
    return `<g class="connection${active ? ' selected' : ''}" data-connection-id="${connection.id}" data-from="${connection.from}" data-to="${connection.to}" ${ink}>
      <path class="connection-line" d="${d}" style="stroke-width:${weight}" ${dash}/>
      ${connection.heads !== 'none' ? connectionTip(end,control,weight) : ''}
      ${connection.heads === 'both' ? connectionTip(start,control,weight) : ''}
      ${editing ? `<path class="connection-hit" d="${d}"/>` : ''}
      ${connection.label ? `<text x="${x}" y="${y - weight/2}" dy="-.72em" text-anchor="middle" style="--label-max:${connectionLabelSize(length,connection.label)}px${outline}">${escapeHtml(connection.label)}</text>` : ''}
      ${active && tool === 'select' ? `<g class="connection-grip" transform="translate(${x} ${y}) scale(${1/camera.scale})">
        <circle r="16" fill="transparent"/><circle r="7" stroke-width="2.5" stroke="currentColor" fill="white"/>
        <circle r="3" fill="currentColor"/></g>` : ''}
    </g>`;
  }).join('');
  return `<svg class="connection-layer${editing ? ' editable' : ''}" aria-hidden="true" width="1" height="1">${connections}</svg>`;
}

function changePhoto(item) {
  if (!item || item.locked) return;
  editPhoto(item, icon, (keys, patch) => {
    if (!deck.frames.some(frame => frame.items.includes(item))) {
      return t('This project changed. Open the image editor again.');
    }
    const size = new Blob([JSON.stringify(deck, null, 2)]).size;
    const added = (patch.src?.length || 0) - (item.src?.length || 0);
    if (added > 0 && size + added + 512 > 25 * 1024 * 1024) {
      return t('That replacement would exceed the 25 MB project limit. Choose a smaller image.');
    }
    mutate(() => {
      for (const key of keys) delete item[key];
      Object.assign(item, patch);
    });
  });
}

function editSelectedHeading() {
  const frame = selectedFrame(), heading = selectedHeading();
  if (!heading) return;
  const node = world.querySelector('[data-heading-id="' + heading.id + '"]');
  if (!node || !heading.text) {
    revealInspector();
    return byId('heading-text')?.focus();
  }
  if (compactPanels.matches && panelVisible('inspector')) togglePanel('inspector');
  const key = heading.field;
  editHeadingText(node, heading, input => {
    trackDraft(input, () => ({ target: frame, patch: { [key]: input.value } }));
  }, value => {
    if (!deck.frames.includes(frame)) return;
    if (value !== heading.text) {
      mutate(() => { frame[key] = value; }, false);
      if (byId('heading-text')) byId('heading-text').value = value;
    } else renderWorld(world, true);
  });
}

function changeHeadings(frame, field = selectedHeading()?.field ?? 'title') {
  if (!frame || frame.free) return;
  const source = world.querySelector('[data-frame-id="' + frame.id + '"]');
  if (!source) return;
  editHeadings({ source, frame, field, icon, apply(draft) {
    if (!deck.frames.includes(frame)) return notify(t('This frame changed. Open the text editor again.'));
    mutate(() => {
      frame.title = draft.title;
      frame.subtitle = draft.subtitle;
      if (draft.eyebrow) frame.eyebrow = draft.eyebrow;
      else delete frame.eyebrow;
      if (Object.keys(draft.headings).length) frame.headings = draft.headings;
      else delete frame.headings;
    });
  } });
}

function editBackdrop(scope) {
  openMenu(false);
  const frames = frameSet.size ? frameSelection() :
    selectedFrame() && !selectedFrame().free ? [selectedFrame()] : [];
  const sessionDeck = deck;
  openBackdrop({
    scope, deck, frames, icon, notify,
    apply(target, value, adapt) {
      if (sessionDeck !== deck) return notify(t('This project changed. Open the background editor again.'));
      const bg = normalizeBackdrop(value);
      if (value && !bg) return notify(t('Choose an embedded photo or a valid background color.'));
      const targets = target === 'frames' ? frames : [deck];
      if (!targets.length) return;
      if (bg?.kind === 'photo') {
        // Count shared strings once per use in the exported JSON, before
        // allocating or committing a potentially huge multiple-frame edit.
        const existing = new Blob([JSON.stringify(deck, null, 2)]).size;
        const added = targets.reduce((n, item) => n + bg.src.length - (item.backdrop?.src?.length || 0) + 256, 0);
        if (existing + added > 25 * 1024 * 1024) {
          return notify(t('That photo would exceed the 25 MB project limit. Choose fewer frames or a smaller photo.'));
        }
      }
      mutate(() => {
        for (const surface of targets) {
          if (bg) surface.backdrop = { ...bg };
          else delete surface.backdrop;
          if (!adapt || !bg) continue;
          const items = surface === deck ? freeLayer()?.items ?? [] : surface.items;
          for (const item of items) {
            if (item.type === 'text' && !item.locked && !item.runs?.length && !item.groupId?.startsWith('chart-')) {
              item.color = backdropInk(bg);
            }
          }
        }
      });
    },
  });
}
byId('canvas-background').onclick = () => editBackdrop('canvas');

function surfaceMarkup() {
  const style = backdropStyle(deck.backdrop);
  return style ? '<div aria-hidden="true" class="canvas-surface" style="' + style + '"></div>' : '';
}

function renderWorld(target, editing) {
  if (target === world || target === presentationWorld) {
    const surface = target.parentElement.querySelector(':scope > .canvas-surface');
    if (surface?.orbitValue !== deck.backdrop) {
      surface?.remove();
      if (deck.backdrop) {
        target.insertAdjacentHTML('beforebegin', surfaceMarkup());
        if (target.previousElementSibling?.classList.contains('canvas-surface')) {
          target.previousElementSibling.orbitValue = deck.backdrop;
        }
      }
    }
  }
  const route = `<svg class="route-lines" aria-hidden="true" width="1" height="1">${pathMarkup()}</svg>`;
  const stop = activeStop();
  const playable = storySteps(deck).filter((entry) => viewForStop(deck, entry));
  const index = playable.indexOf(stop);
  let handle = '';
  if (editing && tool === 'path' && index > 0) {
    const from = viewForStop(deck, playable[index - 1]);
    const to = viewForStop(deck, stop);
    const midpoint = pointOnCurve(motionCurve(from.rect, to.rect, stop.transition.bend), 0.5);
    handle = `<span class="bend-handle" data-bend title="${t('Drag to bend this camera move')}"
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
  target.innerHTML = route + renderConnections(editing) + deck.frames.map((frame) => {
    const selected = editing && !selectedStoryId && !selectedConnectionId && (frame.id === selectedFrameId || frameSet.has(frame.id));
    const item = selected ? selectedItem() : undefined;
    const handles = item && ['select', 'multi'].includes(tool) ? selection() : undefined;
    const picked = editing && (tool === 'path'
      ? pathPicked.includes(frameStop(deck, frame.id)?.id) : builder?.frameIds.includes(frame.id));
    const overviewMember = selectedView && selectedView.frameIds.includes(frame.id);
    const position = positions.get(frame.id);
    const number = position ? String(position).padStart(2, '0') : '·';
    return `<article class="frame ${frame.free ? 'free-layer ' : ''}theme-${frame.theme}${selected ? ' selected' : ''}${picked ? ' path-picked' : ''}${overviewMember ? ' overview-member' : ''}${frame.illustration && !frame.backdrop ? ' illustrated' : ''}"
      data-frame-id="${frame.id}" style="left:${px(frame.x)};top:${px(frame.y)};width:${px(frame.w)};height:${px(frame.h)};${backdropStyle(frame.backdrop)}"
      aria-label="${escapeHtml(frame.title || t('Untitled frame'))}">
      ${editing && !frame.free ? `<span class="frame-index" aria-hidden="true">${number}</span>` : ''}
      <div class="frame-content${editing && drag?.moving?.length && selected ? ' moving-items' : ''}">
        ${artMarkup(!frame.backdrop && frame.illustration)}
        ${headingMarkup(frame, escapeHtml, selected ? selectedItemId : undefined)}
        ${frame.items.map((item) => itemMarkup(item, editing)).join('')}
        ${handles ? diagramGrip(handles) : ''}
      </div>
      ${selected && !frame.free && !selectedItemId && !frameSet.size && tool === 'select' ? '<span class="resize-handle" data-resize aria-hidden="true"></span>' : ''}
      ${handles ? selectionHandles(handles, camera.scale) : ''}
      ${!editing ? `<button class="frame-jump" aria-label="${position ? `Go to frame ${position}` : t('View frame')}: ${escapeHtml(frame.title || t('Untitled frame'))}"></button>` : ''}
    </article>`;
  }).join('') + handle + (editing ? guideMarkup(drag?.guides, camera.scale) : '');
  // A selected zoom region shows its visit, including the caption for that
  // stop. Returning to object editing restores the unposed canvas.
  if (editing && selectedView && stop.target.type === 'region' && stop.poses?.length &&
      deck.frames.length === 1 && deck.frames[0].free) {
    const {poses, initial} = timelineForStop(deck, stop);
    paintPoses(target, poses, initial, []);
    for (const element of target.querySelectorAll('.frame-item')) {
      if (element.style.getPropertyValue('--item-opacity') === '0') element.style.pointerEvents = 'none';
    }
  }
  if (editing && editorViews.slides) world.querySelector('[data-frame-id="' + selectedFrameId + '"]')?.classList.add('slide-focus');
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

// Preview the draft right on the canvas without adding undo entries.
function bindHeading(id, frame, key) {
  bindField(id, frame, key);
  const input = byId(id);
  input.value = frame[key] ?? '';
  input.addEventListener('input', () => {
    const content = world.querySelector('.frame.selected .frame-content');
    if (!content || selectedFrame() !== frame) return;
    const target = content.querySelector('[data-heading="' + key + '"]');
    if (target) {
      target.textContent = input.value;
    } else if (input.value) {
      // A previously empty subtitle is absent from the saved markup.
      const template = document.createElement('template');
      template.innerHTML = headingMarkup({ ...frame, [key]: input.value }, escapeHtml);
      const created = template.content.querySelector('[data-heading="' + key + '"]');
      content.querySelector('.frame-title')[key === 'eyebrow' ? 'before' : 'after'](created);
    }
  });
}

function bindField(id, target, key, convert = (value) => value) {
  const field = byId(id);
  if (field.matches('textarea,input[type=text]')) {
    field.addEventListener('input', () => trackDraft(field, () => ({
      target, patch: { [key]: convert(field.value, target[key]) },
    })));
  }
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
  const label = playable.indexOf(stop) === 0 ? t('Camera move from overview') : t('Camera move into this stop');
  const move = stop.transition;
  const select = (label, key, values) => `<label class="field-label"><span>${label}</span>
    <select id="motion-${key}">${Object.entries(values).map(([id, name]) =>
      `<option value="${id}"${move[key] === id ? ' selected' : ''}>${name}</option>`).join('')}</select></label>`;
  const stage = stop.target.type === 'frame' ? `<label class="field-label"><span>${t('Stage')}</span>
    <select id="stop-stage">
      <option value="clean"${stop.stage === 'clean' ? ' selected' : ''}>${t('Clean · fit this frame')}</option>
      <option value="context"${stop.stage !== 'clean' ? ' selected' : ''}>${t('Context · show neighbors')}</option>
    </select></label>` : '';
  return `<div class="field-group motion-fields">${stage}<h3>${label}</h3>
    ${select(t('Travel'), 'travel', {direct: t('Direct'), wide: t('Zoom out to fit both'), custom: t('Custom zoom out'), cut: t('Instant cut')})}
    <div id="motion-options" class="motion-options"${move.travel === 'cut' ? ' hidden' : ''}>
      <div id="motion-pullback-row"${move.travel === 'custom' ? '' : ' hidden'}>
        <label class="field-label"><span>${t('Zoom out by')} <output id="motion-amount">${move.pullback ?? 50}%</output></span>
          <input id="motion-pullback" type="range" min="0" max="95" step="1" value="${move.pullback ?? 50}"></label>
      </div>
      ${select(t('Speed curve'), 'easing', {classic: t('Fast start'), smooth: t('Gentle start and end'), linear: t('Steady')})}
      <div class="geometry-grid">
        ${field(t('Bend'), 'motion-bend', move.bend, { type: 'number' })}
        ${field(t('Time (ms)'), 'motion-duration', move.duration, { type: 'number', min: 100 })}
      </div>
    </div>
    ${actionButton('preview-move', 'play', t('Preview move'))}
  </div>`;
}

function bindMotionFields(stop) {
  if (!byId('motion-bend')) return;
  if (byId('stop-stage')) bindField('stop-stage', stop, 'stage');
  bindField('motion-travel', stop.transition, 'travel');
  byId('motion-travel').addEventListener('change', ({target}) => {
    byId('motion-options').hidden = target.value === 'cut';
    byId('motion-pullback-row').hidden = target.value !== 'custom';
  });
  bindField('motion-easing', stop.transition, 'easing');
  byId('motion-pullback').oninput = ({target}) => {
    byId('motion-amount').value = target.value + '%';
  };
  for (const [key, min, max] of [['bend', -2000, 2000], ['duration', 100, 4000], ['pullback', 0, 95]]) {
    bindField(`motion-${key}`, stop.transition, key, (raw, fallback) =>
      raw.trim() && Number.isFinite(Number(raw)) ? Math.round(clamp(Number(raw), min, max)) : fallback);
  }
  byId('preview-move').onclick = () => {
    const index = storySteps(deck).filter((entry) => viewForStop(deck, entry)).indexOf(stop);
    startPresentation(index - 1, true);
    requestAnimationFrame(() => { if (presentation.open) movePresentation(index); });
  };
}

function storyOrderFields(node, prefix) {
  const entry = node && storyEntry(node.id);
  if (!entry) return '';
  const sections = storyEntries(deck).filter((candidate) =>
    candidate.node.type === 'section' && candidate.node !== node && !candidate.ancestors.includes(node.id) &&
    canMoveTo(entry, candidate));
  return `<div class="field-group"><h3>${t('Story order')}</h3>
    <label class="field-label"><span>${t('Section')}</span><select id="story-parent">
      <option value="">${t('Top level')}</option>
      ${sections.map((candidate) => `<option value="${candidate.node.id}"${entry.parent === candidate.node ? ' selected' : ''}>
        ${escapeHtml('↳ '.repeat(candidate.depth) + storyTitle(candidate.node))}</option>`).join('')}
    </select></label>
    <div class="action-grid">
      ${actionButton(`move-${prefix}-up`, 'arrow-up', t('Move earlier'), entry.index === 0)}
      ${actionButton(`move-${prefix}-down`, 'arrow-down', t('Move later'), entry.index === entry.siblings.length - 1)}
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
  const members = section && storySteps({story: node.children});
  const wide = node.target?.type === 'wide';
  const view = !section && viewForStop(deck, node);
  const titleField = wide ? 'overview-title' : 'stop-title';
  const titleOptions = { type: 'text' };
  const attachedFrame = node.target?.type === 'frame' && deck.frames.find(({ id }) => id === node.target.frameId);
  const animating = inspectorTab === 'animations';
  byId('inspector-tabs').innerHTML = section ? '' : `
    ${attachedFrame ? '<button class="inspector-tab" id="frame-tab">' + t('Frame') + '</button>' : ''}
    <button class="inspector-tab${animating ? '' : ' selected'}" id="stop-details-tab"${animating ? '' : ' aria-current="true"'}>${t('Stop')}</button>
    <button class="inspector-tab${animating ? ' selected' : ''}" id="animation-tab"${animating ? ' aria-current="true"' : ''}>${t('Animate')}</button>`;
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
    <h3>${section ? t('Section') : wide ? t('Zoom-out step') : t('Story stop')}</h3>
    ${field(t('Title'), titleField, node.title, titleOptions)}
    ${!section ? `<p class="inspector-hint">${escapeHtml(t(targetLabels[node.target.type]))}${node.title ? '' : ` · ${escapeHtml(storyTitle(node))}`}</p>
      ${view ? '' : '<p class="stop-missing" role="status">' + t('This target is missing. Choose a new target to include this stop in playback.') + '</p>'}
      ${wide ? `<ul class="overview-members">${overviewFrames(node).map((frame) => `<li>${escapeHtml(frame.title || t('Untitled frame'))}</li>`).join('')}</ul>` : ''}
      <div class="action-grid">
        ${actionButton('retarget-stop', 'fit', view ? t('Change target') : t('Repair target'))}
        ${actionButton('preview-overview', 'play', t('Preview stop'), !view)}
        ${wide ? actionButton('edit-overview', 'layout', t('Choose frames')) : ''}
      </div>`
      : `<strong class="section-count">${stopCount(members.length)}</strong>
        <ol class="section-members">${members.map(stop => `<li>${escapeHtml(storyTitle(stop))}</li>`).join('')}</ol>
        ${actionButton('assign-to-section', 'folder', t('Assign stops'), storyEntry(node.id).depth >= 11 || !storySteps(deck).length)}
        ${actionButton('add-child-stop', 'plus', t('Add stop inside'))}`}
    </div>
    ${node.target?.type === 'region' ? `<div class="field-group"><h3>${t('Region bounds')}</h3>${geometryFields(node.target.rect, 1)}</div>` : ''}
    ${!section ? `<div class="field-group"><label class="field-label"><span>${t('Presenter notes · private')}</span>
      <textarea id="stop-notes" maxlength="10000" rows="4" placeholder="${t('What do you want to say?')}">${escapeHtml(node.notes)}</textarea>
    </label></div>${motionFields(node)}` : ''}
    ${section ? '<div class="field-group" id="section-headings"></div>' : ''}
    ${storyOrderFields(node, 'stop')}
    <div class="field-group">
      ${!section ? `<h3>${t('Duplicate stop')}</h3>
        ${actionButton('duplicate-stop', 'copy', t('Linked visit'))}
        <p class="inspector-hint">${t('Share content. Set object positions for this visit under Animate.')}</p>
        ${attachedFrame ? actionButton('independent-visit', 'copy', t('Independent frame')) +
          '<p class="inspector-hint">' + t('Copy the frame and its objects to edit them separately.') + '</p>' : ''}` : ''}
      ${actionButton('delete-overview', 'trash', section ? t('Remove section') : t('Delete stop'))}
    </div>`;
  if (!section && !demo) zoom.sceneButton();
  bindField(titleField, node, 'title');
  bindStoryOrder(node, 'stop');
  byId('delete-overview').onclick = deleteSelection;
  if (section) {
    const previewRule = sectionHeadingEditor(byId('section-headings'), deck, node, mutate);
    byId(titleField).addEventListener('change', previewRule);
    byId('assign-to-section').onclick = () => assignStops(node.id);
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
    const copy = repeatStop(node);
    insertStop(copy);
    openAnimations(copy);
  };
  if (attachedFrame) byId('independent-visit').onclick = () => duplicateVisitFrame(attachedFrame, node);
}

function repeatStop(node) {
  const copy = newStop(structuredClone(node.target), {
    stage: node.stage ?? null,
    title: `${storyTitle(node).slice(0,155)} copy`, transition: node.transition, notes: node.notes,
  });
  copy.effects = node.effects.map(effect => newEffect(effect.itemId, effect.kind, effect));
  copy.visibility = structuredClone(node.visibility);
  copyPoses(node, copy);
  return copy;
}

function effectOptions(kind) {
  return Object.entries(EFFECT_LABELS).map(([value, name]) =>
    `<option value="${value}"${kind === value ? ' selected' : ''}>${t(name)}</option>`).join('');
}

function openAnimations(stop, itemId) {
  if (!stop) return;
  animationSelection = itemId ? selection().map(obj => obj.id) : [];
  animationObject = itemId ?? animationObject;
  selectStory(stop, true, 'animations');
}

function renderAnimationInspector(stop) {
  const objects = objectsInStop(deck, stop);
  const labels = new Map(objects.map(({ frame, item }) => [
    item.id, `${item.type === 'heading' ? t(headingNames[item.field]) + ' · ' : ''}${item.text.trim().slice(0, 60) || t(itemLabels[item.type])} · ${frame.title || t('Untitled frame')}`,
  ]));
  const { initial, cues } = timelineForStop(deck, stop);
  const picked = animationSelection.filter(id => labels.has(id));
  const playable = cues.flatMap((group, i) => group.map(() => i + 1));
  let nextCue = 0;
  const cueNumbers = stop.effects.map(effect => labels.has(effect.itemId) ? playable[nextCue++] : 0);
  inspector.innerHTML = `<div class="field-group">
    <h3>${t('Animate this stop')}</h3>
    <p class="inspector-hint">${t('Play one or more effects per click. Adjust start times under Timing.')}</p>
    <label class="field-label"><span>${t('Object')}</span><select id="animation-object" ${objects.length ? '' : 'disabled'}>
      ${objects.map(({ item }) => `<option value="${item.id}">${escapeHtml(labels.get(item.id))}</option>`).join('')}
    </select></label>
    ${objects.length ? '' : '<p class="inspector-hint">' + t('Add a text box, shape, or image in this view to animate it.') + '</p>'}
    ${actionButton('edit-visit', 'route', t('Move for this visit'), !objects.length)}
    <label class="field-label"><span>${t('Effect')}</span><select id="animation-kind">${effectOptions(animationKind)}</select></label>
    ${actionButton('add-effect', 'plus', t('Add effect'), !objects.length)}
    ${picked.length > 1 ? actionButton('add-selection-effects', 'layers', (t('Animate') + ' ') + picked.length + ' together') : ''}
  </div>
  ${visitTiming(stop, cues, labels, escapeHtml)}
  ${stop.effects.length ? `<div class="field-group"><h3>${t('Playback order ·')} ${cues.length} ${cues.length === 1 ? "click" : "clicks"}</h3>
    <ol class="effect-list">${stop.effects.map((effect, index) => `<li data-effect-id="${effect.id}">
      <label class="field-label"><span>${escapeHtml(labels.get(effect.itemId) ?? t('Object unavailable at this stop'))}</span>
        <select data-effect-kind>${effectOptions(effect.kind)}</select></label>
      <details class="effect-timing">
        <summary>${t('Timing ·')} ${cueNumbers[index] ? (t('Click') + ' ') + cueNumbers[index] : t('Skipped')}${index && cueNumbers[index] && cueNumbers[index] === cueNumbers[index-1] ? (effect.start === 'after' ? (' ' + t('· After')) : (' ' + t('· Together'))) : ''}</summary>
        <label class="field-label">${t('Start')}<select data-timing="start" ${index ? '' : 'disabled'}>
          <option value="click">${t('On click')}</option><option value="with">${t('With previous')}</option><option value="after">${t('After previous')}</option>
        </select></label>
        ${['with', 'after'].includes(effect.start) && index && cueNumbers[index] && cueNumbers[index-1] && cueNumbers[index] !== cueNumbers[index-1] ? '<p class="inspector-hint">' + t('This object already has an effect in the previous click. It gets a separate click.') + '</p>' : ''}
        ${effect.kind === 'appear' ? '' : '<label class="field-label">' + t('Motion') + '<select data-timing="motion"><option value="fade">' + t('Fade') + '</option><option value="rise">' + t('Rise') + '</option><option value="pop">' + t('Pop') + '</option><option value="wipe">' + t('Wipe') + '</option><option value="path">' + t('Custom path') + '</option></select></label>'}
        <div class="effect-times">
          ${effect.kind === 'appear' ? '' : '<label class="field-label">' + t('Time (ms)') + '<input data-timing="duration" type="number" min="50" max="5000" step="50"></label>'}
          <label class="field-label">${t('Delay (ms)')}<input data-timing="delay" type="number" min="0" max="5000" step="50"></label>
        </div>
      </details>
      <div class="effect-actions">
        ${effect.kind === 'appear' ? '' : `<button class="secondary-button effect-path" data-edit-path ${!labels.has(effect.itemId) ? 'disabled' : ''}>
          ${icon('route')} ${effect.motion === 'path' ? t('Edit path') : t('Draw path')}</button>`}
        <button class="icon-button" data-effect-command="earlier" aria-label="Move effect ${index + 1} earlier" ${index === 0 ? 'disabled' : ''}>${icon('arrow-up')}</button>
        <button class="icon-button" data-effect-command="later" aria-label="Move effect ${index + 1} later" ${index === stop.effects.length - 1 ? 'disabled' : ''}>${icon('arrow-down')}</button>
        <button class="icon-button" data-effect-command="remove" aria-label="Remove effect ${index + 1}">${icon('trash')}</button>
      </div>
    </li>`).join('')}</ol>
    ${initial.size ? `<h3>${t('Before the first click')}</h3>
      ${[...initial].map(([itemId, visible]) => `<label class="starting-visibility">
        <input type="checkbox" data-start-visible="${itemId}" ${visible ? 'checked' : ''}>
        <span>${t('Show')} ${escapeHtml(labels.get(itemId))} ${t('at start')}</span>
      </label>`).join('')}` : ''}
    ${actionButton('preview-animations', 'play', t('Preview animations'), !initial.size)}
  </div>` : ''}`;
  const picker = byId('animation-object');
  if (labels.has(animationObject)) picker.value = animationObject;
  picker.onchange = () => { animationObject = picker.value; };
  byId('edit-visit').onclick = () => {
    const item = objects.find(o => o.item.id === picker.value)?.item;
    if (!item || item.locked) return notify(t('Choose an unlocked object for this visit.'));
    animationObject = item.id;
    editVisit({ stop, item, label:labels.get(item.id), snapshot:audienceSnapshot(), notify,
      apply(pose) {
        if (!storySteps(deck).includes(stop)) return notify(t('The story changed. Select the visit again.'));
        mutate(() => {
          const poses = (stop.poses || []).filter(p => p.itemId !== item.id);
          if (pose) poses.push(pose);
          if (poses.length) stop.poses = poses;
          else delete stop.poses;
        });
      }
    });
  };
  byId('preview-visit').onclick = () => {
    const index = storySteps(deck).filter(entry => viewForStop(deck, entry)).indexOf(stop);
    if (index < 0) return notify(t('Choose a playable stop.'));
    startPresentation(index - 1, true);
    requestAnimationFrame(() => { if (presentation.open) movePresentation(index); });
  };
  byId('animation-kind').onchange = (event) => { animationKind = event.target.value; };
  function appendEffects(ids) {
    if (!ids.length || ids.some(id => !labels.has(id))) return;
    animationObject = ids[0];
    mutate(() => {
      for (const [index, itemId] of ids.entries()) {
        if (!stop.effects.some(effect => effect.itemId === itemId)) {
          stop.visibility.push({ itemId, visible: animationKind === 'fade-out' });
        }
        stop.effects.push(newEffect(itemId, animationKind, { start:index ? 'with' : 'click' }));
      }
    });
    byId('add-effect').focus();
  }
  byId('add-effect').onclick = () => appendEffects([picker.value]);
  if (picked.length > 1) byId('add-selection-effects').onclick = () => appendEffects(picked);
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
  function refreshTiming(key) {
    const next = inspector.querySelector(`[data-effect-id="${effect.id}"]`);
    next.querySelector('details').open = !!key;
    next.querySelector(key ? `[data-timing="${key}"]` : '[data-effect-kind]').focus({ preventScroll:true });
  }
  row.querySelector('[data-effect-kind]').onchange = event => {
    const next = event.target.value;
    mutate(() => {
      const first = stop.effects.find(e => e.itemId === effect.itemId);
      const entry = stop.visibility.find(e => e.itemId === effect.itemId);
      if (first === effect && entry && entry.visible === (effect.kind === 'fade-out')) entry.visible = next === 'fade-out';
      effect.kind = next;
      if (next === 'appear' && effect.motion === 'path') {
        delete effect.motion;
        delete effect.path;
      }
    });
    refreshTiming();
  };
  function drawPath() {
    editTrail({effect, step:stop, snapshot:audienceSnapshot(), icon, notify,
      apply(path,duration) {
        if (!storySteps(deck).includes(stop) || !stop.effects.includes(effect)) {
          return t('The story changed. Close this window and select the effect again.');
        }
        mutate(() => {
          effect.motion = 'path';
          effect.path = path;
          effect.duration = duration;
        });
      }
    });
  }
  const pathButton = row.querySelector('[data-edit-path]');
  if (pathButton) pathButton.onclick = drawPath;
  const defaults = { start:'click', motion:'fade', duration:300, delay:0 };
  for (const input of row.querySelectorAll('[data-timing]')) {
    const key = input.dataset.timing;
    input.value = !index && key === 'start' ? 'click' : effect[key] ?? defaults[key];
    input.onchange = () => {
      const value = input.type === 'number' ? (input.value ? Math.round(clamp(Number(input.value), Number(input.min), 5000)) : defaults[key]) : input.value;
      input.value = value;
      if (key === 'motion' && value === 'path') {
        input.value = effect.motion || 'fade';
        drawPath();
        return;
      }
      if (value === (effect[key] ?? defaults[key])) return;
      const leavingPath = key === 'motion' && effect.motion === 'path';
      mutate(() => {
        if (leavingPath) delete effect.path;
        if (value === defaults[key]) delete effect[key];
        else effect[key] = value;
      }, key === 'start' || leavingPath);
      if (key === 'start' || leavingPath) refreshTiming(key);
    };
  }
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
  const title = (id) => escapeHtml(deck.frames.find((frame) => frame.id === id)?.title || t('Untitled frame'));
  const direction = connection.heads === 'both' ? '↔' : connection.heads === 'none' ? '–' : '→';
  const select = (name, key, values, active) => `<label class="field-label"><span>${name}</span>
    <select id="connection-${key}">${Object.entries(values).map(([v,label]) =>
      `<option value="${v}"${active === v ? ' selected' : ''}>${label}</option>`).join('')}</select></label>`;
  inspector.innerHTML = `<div class="field-group">
    <h3>${t('Frame connection')}</h3>
    <p class="connection-endpoints">${title(connection.from)} ${direction} ${title(connection.to)}</p>
    ${field(t('Label'), 'connection-label', connection.label, { maxLength: 60 })}
    <div class="geometry-grid">
      ${select(t('Arrows'),'heads',{ end:t('One way'), both:t('Both ways'), none:t('None') },connection.heads)}
      ${select(t('Line'),'dash',{ solid:t('Solid'),dashed:t('Dashed'),dotted:t('Dotted') },connection.dash)}
      ${field(t('Thickness'), 'connection-weight', connection.weight ?? 4, {type:'number',min:1})}
      ${field(t('Bend (%)'), 'connection-bend', connection.bend ?? 0, {type:'number',min:-100})}
    </div>
    <p class="inspector-hint">${t('Drag the dot on the line to bend it. Set Bend to 0 to straighten it.')}</p>
    <div class="geometry-grid">
      ${field(t('Color'), 'connection-color', connection.color || '#6848ce', {type:'color'})}
      <button class="secondary-button" id="connection-auto" aria-pressed="${!connection.color}">${t('Auto color')}</button>
    </div>
  </div><div class="field-group">
    <div class="action-grid">
      ${actionButton('reverse-connection', 'arrow-left', t('Reverse arrow'))}
      ${actionButton('delete-connection', 'trash', t('Delete arrow'))}
    </div>
  </div>`;
  bindField('connection-label', connection, 'label');
  const settings = { heads:'end', dash:'solid', weight:4, bend:0 };
  for (const [key,initial] of Object.entries(settings)) {
    const input = byId('connection-' + key);
    if (input.type === 'number') input.max = key === 'weight' ? 16 : 100;
    input.onchange = () => {
      const current = connection[key] ?? initial;
      const value = input.type === 'number' ? (input.value ? Math.round(clamp(+input.value, +input.min, +input.max)) : current) : input.value;
      input.value = value;
      if (value !== current) mutate(() => {
        if (value === initial) delete connection[key];
        else connection[key] = value;
        if (key === 'heads') {
          const line = inspector.querySelector('.connection-endpoints');
          line.innerHTML = title(connection.from) + ({end:' → ',both:' ↔ ',none:' – '})[value] + title(connection.to);
        }
      }, false);
    };
  }
  byId('connection-color').onchange = e => {
    const color = e.target.value;
    if (color !== connection.color) mutate(() => { connection.color = color; }, false);
    byId('connection-auto').setAttribute('aria-pressed','false');
  };
  byId('connection-auto').onclick = () => {
    if (connection.color) mutate(() => { delete connection.color; });
  };
  byId('reverse-connection').onclick = () => mutate(() => {
    [connection.from, connection.to] = [connection.to, connection.from];
    if (connection.bend) connection.bend *= -1;
  });
  byId('delete-connection').onclick = deleteSelection;
}

function chooseFrames(ids) {
  chooseItems([]);
  selectedConnectionId = selectedStoryId = undefined;
  inspectorTab = 'frame';
  selectedFrameId = ids.at(-1);
  if (ids.length > 1) ids.forEach(id => frameSet.add(id));
}

function toggleFrame(id) {
  const ids = new Set(frameSet);
  if (!ids.size && !selectedStoryId && !selectedConnectionId && (!selectedItemId || selectedHeading()) && selectedFrame() && !selectedFrame().free) {
    ids.add(selectedFrameId);
  }
  if (frameSet.size && ids.has(id)) ids.delete(id);
  else ids.add(id);
  chooseFrames([...ids]);
  render();
}

function duplicateFrameSet() {
  const frames = frameSelection();
  if (frames.length < 2) return;
  setTool('select');
  mutate(() => {
    const copies = duplicateFrames(deck, frames);
    chooseFrames(copies.map(frame => frame.id));
    focusFrame(frameBounds(copies));
  });
  checkDuplicateSize();
}

function renderFrameSelection() {
  const frames = frameSelection();
  byId('inspector-tabs').replaceChildren();
  const align = { left: t('Left'), right: t('Right'), center: t('Center X'), middle: t('Center Y'), top: t('Top'), bottom: t('Bottom') };
  const space = { across: t('Horizontally'), down: t('Vertically') };
  const buttons = options => Object.entries(options).map(([key, text]) =>
    '<button class="secondary-button" data-frame-arrange="' + key + '">' + text + '</button>').join('');
  inspector.innerHTML = `<div class="field-group">
    <h3>${frames.length} ${t('frames selected')}</h3>
    ${actionButton('assign-frame-stops', 'folder', t('Assign stops'), !storySteps(deck).length)}
    ${actionButton('frame-wide', 'plus', t('Add zoom-out stop'))}
    ${actionButton('frame-copy-set', 'copy', t('Duplicate with story'))}
    ${actionButton('frame-set-focus', 'fit', t('Fit selection'))}
    ${actionButton('change-layout', 'layout', t('Change layout'))}
    ${actionButton('frame-background', 'palette', t('Background'))}
    <p class="inspector-hint">${t('Drag the selected frames to move them together. Shift-click or use Multi to change the selection.')}</p>
    </div><div class="field-group"><h3>${t('Align frames')}</h3><div class="arrange">${buttons(align)}</div></div>
    ${frames.length > 2 ? '<div class="field-group"><h3>' + t('Space evenly') + '</h3><div class="arrange">' + buttons(space) + '</div></div>' : ''}
    <div class="field-group">${actionButton('frame-set-clear', 'close', t('Clear selection'))}</div>`;
  inspector.querySelectorAll('[data-frame-arrange]').forEach(button => {
    button.onclick = () => mutate(() => arrangeFrames(frames, button.dataset.frameArrange));
  });
  byId('frame-background').onclick = () => editBackdrop('frames');
  byId('frame-set-clear').onclick = () => setSelection();
  byId('assign-frame-stops').onclick = () => assignStops();
  byId('change-layout').onclick = () => layoutGallery(false);
  byId('frame-set-focus').onclick = () => focusFrame(frameBounds(frames));
  byId('frame-copy-set').onclick = duplicateFrameSet;
  byId('frame-wide').onclick = () => {
    setTool('select');
    insertStop(newStop({ type: 'wide', frameIds: frames.map(frame => frame.id) }, { title: t('Zoom out'), automatic: true }));
  };
}

function renderInspector() {
  if (frameSet.size) return renderFrameSelection();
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
  const stop = frame && focusedVisit(frame.id);
  const heading = selectedHeading();
  byId('inspector-tabs').innerHTML = frame ? `
    <button class="inspector-tab${!item && !heading && inspectorTab === 'frame' ? ' selected' : ''}" id="frame-tab">${frame.free ? t('Canvas') : t('Frame')}</button>
    <button class="inspector-tab${item || heading || inspectorTab === 'elements' ? ' selected' : ''}" id="elements-tab">${t('Elements')}</button>
    ${stop ? '<button class="inspector-tab" id="stop-tab">' + t('Stop') + '</button><button class="inspector-tab" id="animation-tab">' + t('Animate') + '</button>' : ''}` : '';
  if (!frame) {
    inspector.innerHTML = '<div class="inspector-empty"><strong>' + t('Free canvas') + '</strong><p>' + t('Double-tap anywhere to write, or tap a spot and choose Text, Shape, Arrow or Image. Draw a view to add a camera stop.') + '</p></div>';
    return;
  }
  byId('frame-tab').onclick = () => { setSelection(frame.id); };
  if (stop) {
    byId('stop-tab').onclick = () => selectStory(stop, true);
    byId('animation-tab').onclick = () => openAnimations(stop, item?.id ?? heading?.id);
  }
  byId('elements-tab').onclick = () => {
    inspectorTab = 'elements';
    selectedItemId = undefined;
    render();
  };
  if (heading) {
    headingInspector({ inspector, frame, heading, mutate,
      node: world.querySelector('[data-heading-id="' + heading.id + '"]'),
      edit: editSelectedHeading, style: () => changeHeadings(frame, heading.field) });
    bindHeading('heading-text', frame, heading.field);
    return;
  }
  if (item) {
    if (selectedIds.size > 1 || item.locked) {
      inspector.replaceChildren();
      addArrangeControls(frame);
      if (!demo) zoom.diagramButton(selection());
      return;
    }
    const shapeTypes = ['shape', 'circle', 'line', 'arrow'];
    const shape = shapeTypes.includes(item.type);
    inspector.innerHTML = `<div class="field-group">
      ${item.type === 'text' ? '' : '<h3>' + t(itemLabels[item.type]) + '</h3>'}
      ${item.type === 'text' ? field(t('Text'), 'item-text', item.text, { multiline: true }) : ''}
      ${['video', 'audio'].includes(item.type) ? field(t('Media label'), 'item-text', item.text) : item.type === 'image' ? field(t('Alt text'), 'item-text', item.text) : field(t('Color'), 'item-color', item.color, { type: 'color' })}
      ${shape ? `<label class="field-label" for="shape-kind"><span>${t('Shape')}</span><select id="shape-kind">
        ${shapeTypes.map((type) => `<option value="${type}"${type === item.type ? ' selected' : ''}>${t(itemLabels[type])}</option>`).join('')}
      </select></label>` : ''}
      ${item.type === 'arrow' ? `<label class="field-label"><span>${t('Direction')}</span><select id="arrow-direction">
        ${ARROW_DIRECTIONS.map((direction) => `<option${direction === item.direction ? ' selected' : ''}>${direction}</option>`).join('')}
      </select></label>` : ''}
    </div>
    <div class="field-group"><h3>${t('Position & size')}</h3>${geometryFields(item, 1)}
      <div class="geometry-grid">${field(t('Rotation (°)'), 'item-rotation', item.rotation ?? 0, { type: 'number' })}
        ${field(t('Opacity (%)'), 'item-opacity', item.opacity ?? 100, { type: 'number', min: 0 })}</div>
    </div>
    <div class="field-group action-grid">${actionButton('delete-element', 'trash', t('Delete element'))}</div>`;
    if (item.type === 'text') bindRichText({
      item, input: byId('item-text'), mutate, notify,
      preview(draft) {
        trackTextDraft(byId('item-text'), item, draft);
        const node = world.querySelector('.item-text.selected');
        if (node?.dataset.itemId === item.id && !node.querySelector('#inline-text')) {
          node.innerHTML = textMarkup(draft);
          updateTextFit();
        }
      },
    });
    else if (byId('item-text')) bindField('item-text', item, 'text');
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
    byId('item-opacity').max = 100;
    bindField('item-opacity', item, 'opacity', raw => clamp(Math.round(Number(raw)), 0, 100));
    bindField('item-rotation', item, 'rotation', raw => Math.round(Number(raw)) % 360);
    if (item.type === 'text') bindTextFit(item);
    addStyleControls(frame, item);
    addLinkControls(item);
    if (['video', 'audio'].includes(item.type)) bindMediaInspector(item, inspector, mutate);
    if (item.type === 'drawing') bindDrawingInspector(item, inspector, mutate);
    addArrangeControls(frame);
    if (!demo && item.type === 'image') zoom.imageButtons(item);
    byId('delete-element').onclick = deleteSelection;
    return;
  }
  if (inspectorTab === 'elements' || frame.free) {
    inspector.innerHTML = `<div class="field-group"><h3>${frame.free ? t('Canvas objects') : t('Frame elements')}</h3>
      ${headingObjects(frame).map(h => `<button class="secondary-button element-row" data-element-id="${h.id}">${t(headingNames[h.field])} · ${escapeHtml(h.text || t('Empty'))}</button>`).join('')}
      ${frame.items.map((element) => `<button class="secondary-button element-row" data-element-id="${element.id}">${escapeHtml(element.text || t(itemLabels[element.type]))}</button>`).join('')
        || '<p class="inspector-hint">' + t('Use the toolbar to add text, shapes, or images.') + '</p>'}
    </div>`;
    if (!demo && frame.free) zoom.sceneButton();
    inspector.querySelectorAll('[data-element-id]').forEach((button) => {
      button.onclick = () => {
        setSelection(frame.id, button.dataset.elementId);
        if (selectedHeading()) byId('heading-text').focus();
      };
    });
    return;
  }
  const connections = deck.connections.filter(({ from, to }) => from === frame.id || to === frame.id);
  inspector.innerHTML = `
    <div class="field-group"><h3>${t('Content')}</h3>
      ${field(t('Title'), 'frame-title', frame.title)}
      ${field(t('Subtitle'), 'frame-subtitle', frame.subtitle, { multiline: true })}
      ${actionButton('edit-headings', 'text', t('Move and style headings'))}
      ${actionButton('change-layout', 'layout', t('Change layout'))}
    </div>
    <div class="field-group"><h3>${t('Appearance')}</h3>
      ${actionButton('frame-background', 'palette', frame.backdrop ? t('Edit background') : t('Background'))}
      <span class="field-caption">${t('Frame color')}</span>
      <div class="palette" aria-label="${t('Frame color')}">${themes.map((theme) =>
        `<button class="swatch theme-${theme}${!frame.backdrop && theme === frame.theme ? ' selected' : ''}" title="${theme}" aria-label="${theme}" aria-pressed="${!frame.backdrop && theme === frame.theme}" data-theme="${theme}"></button>`).join('')}</div>
    </div>
    ${motionFields(stop)}
    <div class="field-group"><h3>${t('Position & size')}</h3>${geometryFields(frame, 48)}</div>
    <div class="field-group"><h3>${t('New frame from layout')}</h3><div class="arrange">
      <button class="secondary-button" id="compare">${t('Compare')}</button>
      <button class="secondary-button" id="process">${t('Process')}</button>
    </div>
    ${demo ? '' : actionButton('save-to-collection', 'template', t('Save to collection'))}</div>
    ${storyOrderFields(stop, 'frame')}
    ${stop ? '' : `<div class="field-group">${actionButton('add-frame-stop', 'plus', t('Add frame stop'))}</div>`}
    ${connections.length ? `<div class="field-group"><h3>${t('Connections')}</h3><div class="connection-links">
      ${connections.map((connection) => {
        const outgoing = connection.from === frame.id;
        const other = deck.frames.find(({ id }) => id === (outgoing ? connection.to : connection.from));
        return `<button class="secondary-button inspector-action" data-select-connection="${connection.id}">
          ${escapeHtml(connection.label || `${outgoing ? t('To') : t('From')} ${other.title || t('Untitled frame')}`)}
        </button>`;
      }).join('')}
    </div></div>` : ''}
    <div class="field-group action-grid">
      ${actionButton('duplicate-frame', 'copy', t('Duplicate'))}
      ${actionButton('delete-frame', 'trash', t('Delete frame'))}
    </div>`;
  bindMotionFields(stop);
  bindStoryOrder(stop, 'frame');
  for (const layout of ['compare', 'process']) byId(layout).onclick = () => addFrame(layout);
  if (!stop) byId('add-frame-stop').onclick = () => insertStop(newStop({ type: 'frame', frameId: frame.id }));
  bindHeading('frame-title', frame, 'title');
  bindHeading('frame-subtitle', frame, 'subtitle');
  bindGeometry(frame, 48);
  byId('frame-background').onclick = () => editBackdrop('frames');
  byId('edit-headings').onclick = () => changeHeadings(frame);
  byId('change-layout').onclick = () => layoutGallery(false);
  inspector.querySelectorAll('[data-theme]').forEach((button) => {
    button.onclick = () => {
      if (frame.backdrop || button.dataset.theme !== frame.theme) mutate(() => {
        delete frame.backdrop;
        frame.theme = button.dataset.theme;
      });
    };
  });
  if (!demo) byId('save-to-collection').onclick = () => collection.save('frame');
  byId('duplicate-frame').onclick = duplicateFrame;
  byId('delete-frame').onclick = deleteSelection;
  inspector.querySelectorAll('[data-select-connection]').forEach((button) => {
    button.onclick = () => selectConnection(button.dataset.selectConnection);
  });
}

// Consecutive strokes in one layer only add a single SVG. Keep previously
// rendered artwork and media nodes alive during handwriting. Undo, deletion,
// cross-layer changes and other edits always use the full render path.
function appendInk(item) {
  const frame = world.querySelector('.frame.selected');
  const content = frame?.querySelector('.frame-content');
  if (!content || frame.dataset.frameId !== selectedFrameId || !drawing.active()) return false;
  content.querySelectorAll('.frame-item.selected').forEach(node => node.classList.remove('selected'));
  content.insertAdjacentHTML('beforeend', itemMarkup(item, true));
  frame.querySelector('.transform-controls')?.remove();
  frame.querySelector('.diagram-grip')?.remove();
  frame.insertAdjacentHTML('beforeend', selectionHandles([item], camera.scale));
  world.querySelector('.route-lines').innerHTML = pathMarkup();
  return true;
}

// Moving artwork on one slide preserves the route and minimap unless an
// object stop follows it. Keep unrelated frames, media and thumbnails alive.
// Transfers, free artwork, copy-drags and geometry changes use the full path.
function paintTranslation(frame, items) {
  if (!frame || frame.free || selectedFrame() !== frame || !['select','multi'].includes(tool) ||
      drag?.copyDrag || editorViews.previewing || storySteps(deck).some(({target}) =>
        target.type === 'object' && target.frameId === frame.id)) return false;
  const article = world.querySelector('.frame.selected');
  if (article?.dataset.frameId !== frame.id) return false;
  const nodes = new Map(Array.from(article.querySelectorAll('.frame-item.selected'), n => [n.dataset.itemId, n]));
  if (items.some(item => !nodes.has(item.id))) return false;
  for (const item of items) {
    const node = nodes.get(item.id);
    node.style.left = px(item.x);
    node.style.top = px(item.y);
  }
  article.querySelector('.transform-controls')?.remove();
  const selected = selection();
  const grip = article.querySelector('.diagram-grip');
  if (grip) grip.outerHTML = diagramGrip(selected);
  article.insertAdjacentHTML('beforeend', selectionHandles(selected, camera.scale));
  if (drag) {
    article.querySelector('.frame-content').classList.add('moving-items');
    world.querySelectorAll('.snap-guide').forEach(node => node.remove());
    world.insertAdjacentHTML('beforeend', guideMarkup(drag.guides, camera.scale));
  } else {
    const markup = thumbnail(frame);
    for (const node of storyList.querySelectorAll('[data-thumb-frame="' + frame.id + '"]')) node.innerHTML = markup;
  }
  return true;
}

function render(inspect = true, { appendedInk, translation } = {}) {
  if (editorViews.slides) syncSlideVisit();
  if (slideVisit && storyEntry(slideVisit)?.node.target?.frameId !== selectedFrameId) slideVisit = undefined;
  if (frameSet.size && (selectedStoryId || selectedItemId || selectedConnectionId || !frameSet.has(selectedFrameId)
      || !['select', 'multi', 'pan'].includes(tool) || frameSelection().length !== frameSet.size)) frameSet.clear();
  if (!selectedItemId || !selectedIds.has(selectedItemId)) {
    selectedIds.clear();
    if (selectedItemId) selectedIds.add(selectedItemId);
  }
  for (const id of selectedIds) {
    if (!selectedFrame()?.items.some(item => item.id === id) && selectedHeading()?.id !== id) selectedIds.delete(id);
  }
  if (document.activeElement !== byId('deck-name')) byId('deck-name').value = deck.title;
  byId('undo').disabled = !history.canUndo;
  byId('redo').disabled = !history.canRedo;
  if (translation && !drag && paintTranslation(translation.frame, translation.items)) {
    if (inspect) renderInspector();
    if (selectedItem()?.type === 'text') updateTextFit();
    return;
  }
  byId('story-scenes').hidden = !!demo || !zoomScenes(deck);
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
    ? (picked ? `${picked} selected. Tap frames to add or remove them.` : t('Tap two or more frames for this step.'))
    : (picked ? t('Tap the destination frame.') : t('Tap the frame where the arrow starts.'));
  byId('path-hint').textContent = t('Tap stops in playback order within a section. Drag the diamond to bend a move.');
  byId('region-controls').hidden = tool !== 'region';
  byId('save-region').disabled = !regionDraft?.rect;
  renderStory();
  layers.render();
  if (!appendedInk || !appendInk(appendedInk)) renderWorld(world, true);
  if (inspect) renderInspector();
  editorViews.sync();
  if (selectedItem()?.type === 'text') updateTextFit();
  renderMinimap();
}

function transform(target, view) {
  target.style.setProperty('--edge-font', px(13 / view.scale));
  target.style.transform = `translate(${px(view.x)}, ${px(view.y)}) scale(${view.scale})`;
}

function fitView(target, rect, padding, maxScale) {
  const width = target.clientWidth;
  const height = target.clientHeight;
  const padX = Math.min(padding, width * 0.12);
  const padY = target === viewport ? Math.min(Math.max(76, padding), height * 0.22) : Math.min(padding, height * 0.12);
  const sketching = target === viewport && viewport.classList.contains('ink-mode');
  const top = sketching ? Math.min(140, height * .37) : padY;
  const scale = Math.min(maxScale, (width - 2 * padX) / (rect.w || 1), (height - top - padY) / (rect.h || 1));
  return {
    x: width / 2 - (rect.x + rect.w / 2) * scale,
    y: (height + top - padY) / 2 - (rect.y + rect.h / 2) * scale,
    scale,
  };
}

// Remember which viewport this transform was computed for. A command may
// already have re-centered after opening a panel before ResizeObserver fires.
let cameraSize;
function updateCamera() {
  cameraSize = { width: viewport.clientWidth, height: viewport.clientHeight };
  transform(world, camera);
  world.querySelectorAll('.bend-handle, .transform-controls').forEach((handle) => {
    handle.style.setProperty('--handle-scale', 1 / camera.scale);
  });
  const grip = world.querySelector('.connection-grip');
  if (grip) grip.setAttribute('transform',grip.getAttribute('transform').replace(/scale\([^)]+\)/,'scale(' + 1/camera.scale + ')'));
  byId('zoom-level').textContent = `${Math.round(camera.scale * 100)}%`;
  renderMinimap();
}

function fitCanvas() {
  showContext = true;
  const slide = editorViews.slides && selectedFrame() && !selectedFrame().free;
  camera = slide ? fitView(viewport, selectedFrame(), 32, 4) : fitView(viewport, connectedBounds(deck), 40, 0.95);
  if (!deck.frames.length) camera.scale = 1;
  updateCamera();
}

function focusFrame(frame, maxScale = 1.15) {
  if (editorViews.slides) return fitCanvas();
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
  // updateCamera and the viewport ResizeObserver already track dimensions.
  // Re-reading clientWidth after replacing the world forces layout on every edit.
  const size = cameraSize ?? { width: viewport.clientWidth, height: viewport.clientHeight };
  const bounds = boundsForFrames(deck.frames);
  const scale = Math.min(115 / (bounds.w || 1), 66 / (bounds.h || 1));
  const mapX = (115 - bounds.w * scale) / 2;
  const mapY = (66 - bounds.h * scale) / 2;
  const mapRect = (x, y, w, h) => `left:${px((x - bounds.x) * scale + mapX)};top:${px((y - bounds.y) * scale + mapY)};width:${px(w * scale)};height:${px(h * scale)}`;
  byId('minimap').innerHTML = `<span class="minimap-plot">${canvasBoxes(deck.frames).map((f) =>
    `<span class="minimap-frame theme-${f.theme || 'violet'}" style="${mapRect(f.x, f.y, f.w, f.h)}"></span>`).join('')}
    <span class="minimap-camera" style="${mapRect(-camera.x / camera.scale, -camera.y / camera.scale, size.width / camera.scale, size.height / camera.scale)}"></span>
    </span><span class="minimap-caption">${icon('map')} ${t('Overview')}</span>`;
}

function frameForLayout(id) {
  const bounds = boundsForFrames(deck.frames);
  const frame = newFrame({
    title: t('Frame {0}', regularFrames().length + 1),
    x: deck.frames.length ? bounds.x + bounds.w + 80 : -280,
    y: deck.frames.length ? bounds.y + 48 : -160,
  });
  return id ? seedLayout(frame, id, layoutItems) : frame;
}

function previewFrame(frame) {
  return `<article class="frame theme-${frame.theme}${frame.illustration && !frame.backdrop ? ' illustrated' : ''}"
        style="width:${px(frame.w)};height:${px(frame.h)};${backdropStyle(frame.backdrop)}">
        <div class="frame-content">${artMarkup(!frame.backdrop && frame.illustration)}
        ${headingMarkup(frame,escapeHtml)}${frame.items.map(item => itemMarkup(item,false)).join('')}</div></article>`;
}

function layoutGallery(add) {
  const sessionDeck = deck;
  const selected = frameSet.size ? frameSelection() :
    selectedFrame() && !selectedFrame().free ? [selectedFrame()] : [];
  openLayouts({
    frames:regularFrames(), selected, add, make:frameForLayout, icon,
    render:previewFrame,
    apply(frames, inserting) {
      if (deck !== sessionDeck) return t('Project changed. Reopen the gallery.');
      const updates = new Map(frames.map(f => [f.id,f]));
      const next = inserting ? [...deck.frames,...frames] : deck.frames.map(f => updates.get(f.id) || f);
      if (new Blob([JSON.stringify({...deck,frames:next},null,2)]).size > 25*1024*1024-512)
        return t('This exceeds 25 MB. Choose fewer frames or a smaller logo.');
      drawing.cancel();
      if (inserting) {
        setTool('select');
        placeFrame(frames[0]);
      } else mutate(() => { deck.frames = next; });
    },
  });
}

function addFrame(layout) {
  if (layout === 'gallery' || layout === 'change') return layoutGallery(layout === 'gallery');
  drawing.cancel();
  setTool('select');
  const id = typeof layout === 'string' && Object.hasOwn(FRAME_LAYOUTS,layout) ? layout : undefined;
  const frame = frameForLayout(id);
  if (!id) return placeFrame(frame);
  const defaults = layoutDefaults(id,[selectedFrame(),...regularFrames()].filter(Boolean));
  placeFrame(planLayout(frame,defaults).frame);
}

function nextFrameDestination(entries) {
  const anchor = insertionAnchor();
  if (frameSectionChoice?.story !== deck.story || frameSectionChoice?.anchor !== anchor) frameSectionChoice = undefined;
  return frameDestination(deck, anchor, frameSectionChoice?.id, entries);
}

function appendFrameStop(frame, title) {
  const destination = nextFrameDestination();
  const stop = newStop({ type: 'frame', frameId: frame.id }, { automatic: true, title });
  destination.siblings.push(stop);
  inheritChapterHeading(frame, destination.section);
  destination.expand.forEach(id => collapsedSections.delete(id));
  return stop;
}

function placeFrame(frame) {
  let stop;
  mutate(() => {
    deck.frames.push(frame);
    stop = appendFrameStop(frame);
    selectedStoryId = undefined;
    selectedConnectionId = undefined;
    selectedFrameId = frame.id;
    selectedItemId = undefined;
    inspectorTab = 'frame';
  });
  focusFrame(frame, 1);
  viewport.focus();
  storyList.querySelector(`[data-id="${stop.id}"]`)?.scrollIntoView({block: 'nearest'});
}

function frameObstacles(frame) {
  const obstacles = frame.items.map(visualBox);
  const surface = world.querySelector('[data-frame-id="' + frame.id + '"]');
  if (surface && camera.scale > 0) {
    const origin = surface.getBoundingClientRect();
    for (const node of surface.querySelectorAll('.frame-kicker, .frame-title, .frame-subtitle')) {
      if (!node.textContent) continue;
      const rect = node.getBoundingClientRect();
      obstacles.push({ x: (rect.left - origin.left) / camera.scale,
        y: (rect.top - origin.top) / camera.scale, w: rect.width / camera.scale,
        h: rect.height / camera.scale, weight: 2 });
    }
  }
  if (frame.illustration && !frame.backdrop) obstacles.push({ x: frame.w * .60, y: frame.h * .13,
    w: frame.w * .40, h: frame.h * .74, weight: .4 });
  return obstacles;
}

function quickActions(x, y, target) {
  if (drawing.active() || demo || document.querySelector('dialog[open]')) return;
  if (target) {
    const layer = deck.frames.find(f => f.id === target.frameId);
    if (layer && target.itemId) {
      if (!selectedIds.has(target.itemId) || selectedFrameId !== layer.id) {
        pickLayer(layer.id, target.itemId, false, false);
      }
    } else setSelection(layer?.id);
  }
  const frame = selectedFrame(), items = selection(), item = selectedItem();
  let title = frame && !frame.free ? frame.title || t('Frame') : t('Free canvas');
  const point = worldPoint({ clientX: x, clientY: y });
  const commands = [];
  if (item && items.length) {
    const locked = items.some(i => i.locked);
    title = items.length > 1 ? items.length + ' objects' : item.layerName || t(itemLabels[item.type]);
    const action = (name, glyph, caption, hint) => {
      commands.push([name, glyph, caption, () => arrangeAction(frame, items, name), hint]);
    };
    if (!locked) {
      if (item.groupId?.startsWith('chart-') && items.every(i => i.groupId === item.groupId)) {
        commands.push(['edit', 'chart', t('Edit chart'), () => charts.open(frame, item.groupId)]);
      } else if (items.length === 1 && item.type === 'text') {
        commands.push(['edit', 'text', t('Edit text'), () => editCanvasText(item)]);
      } else if (items.length === 1 && item.type === 'image') {
        commands.push(['edit', 'image', t('Edit image'), () => changePhoto(item)]);
      }
      action('zoom', 'fit', t('Add zoom stop'));
      action('duplicate', 'copy', t('Duplicate'), 'Ctrl D');
      if (items.length > 1 && (!item.groupId || items.some(i => i.groupId !== item.groupId))) {
        action('group', 'layers', t('Group'), 'Ctrl G');
      }
      if (items.some(i => i.groupId)) action('ungroup', 'layout', t('Ungroup'));
      action('front', 'arrow-up', t('Bring to front'));
      action('back', 'arrow-down', t('Send to back'));
      if (frame.free) action('wrap', 'frame', t('Frame selection'));
      else action('detach', 'map', t('Detach from frame'));
    }
    action('lock', 'check', locked ? t('Unlock') : t('Lock in place'));
    if (!locked) action('remove', 'trash', 'Delete', 'Del');
  } else {
    function insert(type) {
      if (frame && !frame.free) {
        const { w, h } = newItem(type);
        addItem(type, { x: Math.round(point.x - frame.x - (type === 'text' ? 0 : w / 2)),
          y: Math.round(point.y - frame.y - h / 2) });
        if (type === 'text') editCanvasText(selectedItem());
      } else {
        startFreeCanvas(point);
        placeFree(type, {}, point);
      }
    }
    commands.push(['text', 'text', t('Write here'), () => insert('text')],
      ['shape', 'shape', t('Add rectangle'), () => insert('shape')],
      ['arrow', 'arrow-right', t('Add arrow'), () => insert('arrow')]);
    if (frame && !frame.free) {
      commands.push(['headings', 'text', t('Edit headings'), () => changeHeadings(frame)],
        ['stop', 'route', t('Add story stop'), () => insertStop(newStop({ type: 'frame', frameId: frame.id }))],
        ['duplicate', 'copy', t('Duplicate frame'), duplicateFrame]);
    }
    commands.push(['background', 'palette', t('Background'), () => editBackdrop(frame && !frame.free ? 'frames' : 'canvas')],
      ['fit', 'fit', t('Fit canvas'), fitCanvas, '0']);
  }
  commands.push(['layers', 'layers', t('Object layers'), openLayers, 'L']);
  commandMenu({ x, y, title, commands, icon });
}

function addItem(type, properties = {}) {
  if (editorViews.previewing) return notify(t('Choose a slide or switch to Map to add content.'));
  drawing.cancel();
  setTool('select');
  if (!selectedFrame() || selectedFrame().free) return placeFree(type, properties);
  const frame = selectedFrame();
  const offset = (frame.items.length % 6) * 24;
  const item = newItem(type, {
    x: Math.round(frame.w * 0.12) + offset, y: Math.round(frame.h * 0.55) + offset,
    ...(type === 'text' ? { w: 264, h: 58, fontSize: Math.round(clamp(frame.w / 10, 12, 24)) } : {}),
    ...(type === 'text' && frame.backdrop ? { color: backdropInk(frame.backdrop) }
      : type === 'text' && frame.theme === 'violet' ? { color: '#ffffff' } : {}),
    ...properties,
  });
  item.w = Math.min(item.w, frame.w);
  item.h = Math.min(item.h, frame.h);
  item.x = clamp(item.x, 0, frame.w - item.w);
  item.y = clamp(item.y, 0, frame.h - item.h);
  if (properties.x == null && properties.y == null && !placeInLayout(frame,item)) suggestPlacement(frame, item, frameObstacles(frame));
  mutate(() => {
    frame.items.push(item);
    selectedStoryId = undefined;
    selectedConnectionId = undefined;
    selectedItemId = item.id;
  });
  const editText = type === 'text' && properties.x == null && properties.y == null;
  if (editText) revealInspector();
  const left = (frame.x + item.x) * camera.scale + camera.x;
  const top = (frame.y + item.y) * camera.scale + camera.y;
  if (left < 0 || top < 0 || left + item.w * camera.scale > viewport.clientWidth ||
      top + item.h * camera.scale > viewport.clientHeight || camera.scale < 0.3) {
    focusFrame(frame, 1);
  }
  if (editText) focusTextField();
}

function focusTextField() {
  const field = byId('item-text');
  if (!field) return;
  byId('inspector-panel').scrollTop = 0;
  field.focus({ preventScroll: true });
  field.select();
  field.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

function duplicateFrame() {
  if (frameSet.size) return duplicateFrameSet();
  const frame = selectedFrame();
  if (frame) duplicateVisitFrame(frame, frameStop(deck, frame.id));
}

function duplicateVisitFrame(frame, visit) {
  setTool('select');
  const clone = newFrame({ ...frame, x: frame.x + frame.w + 64, title: t('{0} copy', frame.title) });
  clone.items = duplicateItems(frame.items);
  mutate(() => {
    deck.frames.splice(deck.frames.indexOf(frame) + 1, 0, clone);
    const beside = storyEntry(visit?.id);
    const next = newStop({ type: 'frame', frameId: clone.id }, {
      automatic: true, stage: beside ? beside.node.stage ?? null : 'clean',
    });
    if (beside) {
      const ids = new Map(frame.items.map((item, index) => [item.id, clone.items[index].id]));
      mapHeadingIds(frame, clone, ids);
      next.notes = beside.node.notes;
      copyPoses(beside.node, next, ids);
      next.effects = beside.node.effects.filter(effect => ids.has(effect.itemId))
        .map(effect => newEffect(ids.get(effect.itemId), effect.kind, effect));
      next.visibility = beside.node.visibility.filter(entry => ids.has(entry.itemId))
        .map(entry => ({ ...entry, itemId: ids.get(entry.itemId) }));
      next.transition = { ...beside.node.transition };
      beside.siblings.splice(beside.index + 1, 0, next);
    } else deck.story.push(next);
    selectedStoryId = undefined;
    selectedFrameId = clone.id;
  });
  focusFrame(clone);
  checkDuplicateSize();
}

function deleteSelection() {
  if (picking() || tool === 'region') setTool('select');
  const story = storyEntry(selectedStoryId);
  const connection = selectedConnection();
  if (story || connection) {
    mutate(() => {
      if (story) {
        if (story.node.target?.type === 'canvas') overviewPolicy(deck).omitCanvasOverview = true;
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
  const heading = selectedHeading();
  if (heading) {
    if (heading.text) mutate(() => { frame[heading.field] = ''; });
    return;
  }
  if ((!item && frame.free) || (item && selection().every(element => element.locked))) return;
  mutate(() => {
    if (item) {
      frame.items = frame.items.filter(element => element.locked || !selectedIds.has(element.id));
      if (frame.free && !frame.items.length) clearFreeLayer(frame);
    } else {
      const index = deck.frames.indexOf(frame);
      const removed = frameSet.size ? new Set(frameSet) : new Set([frame.id]);
      frameSet.clear();
      deck.frames = deck.frames.filter(candidate => !removed.has(candidate.id));
      const entries = allRouteEntries(deck);
      for (const { node } of entries) {
        if (node.target?.type === 'wide') {
          node.target.frameIds = node.target.frameIds.filter((id) => !removed.has(id));
        }
      }
      for (const { node, siblings, index } of entries.reverse()) {
        if (node.automatic && ((node.target.type === 'frame' && removed.has(node.target.frameId)) ||
            (node.target.type === 'wide' && node.target.frameIds.length < 2))) siblings.splice(index, 1);
      }
      deck.connections = deck.connections.filter(({ from, to }) => !removed.has(from) && !removed.has(to));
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

function revealSection(id) {
  storyList.querySelector(`[data-id="${id}"]`)?.scrollIntoView({block: 'start'});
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
  if (entry.node.type === 'section') revealSection(id);
}

function assignStops(destination) {
  if (demo || drag || document.querySelector('dialog[open]')) return;
  const source = deck;
  const before = JSON.stringify(deck.story);
  openSectionAssignment({
    deck, title: storyTitle, icon, labels: targetLabels, frameSet, destination,
    commit(plan) {
      if (source !== deck || JSON.stringify(deck.story) !== before) return false;
      drawing.cancel();
      if (tool !== 'select') setTool('select');
      mutate(() => {
        plan.apply();
        plan.expand.forEach(id => collapsedSections.delete(id));
        frameSectionChoice = selectedItemId = selectedConnectionId = undefined;
        selectedStoryId = plan.section?.id ?? plan.nodes[0].id;
        inspectorTab = 'stop';
      });
      revealSection(selectedStoryId);
      return true;
    },
  });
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

function insertStop(stop, beside = insertionAnchor()) {
  const anchor = storyEntry(beside);
  mutate(() => {
    if (anchor?.node.type === 'section' && anchor.depth < 11) {
      anchor.node.children.push(stop);
      collapsedSections.delete(anchor.node.id);
    } else if (anchor) anchor.siblings.splice(anchor.index + 1, 0, stop);
    else deck.story.push(stop);
    anchor?.ancestors.forEach(id => collapsedSections.delete(id));
    selectedStoryId = stop.id;
    selectedItemId = undefined;
    selectedConnectionId = undefined;
  });
  storyList.querySelector(`[data-id="${stop.id}"]`)?.scrollIntoView({block:'nearest'});
  revealInspector();
}

function selectStory(node, details = false, tab = 'stop') {
  const frame = node.target?.type === 'frame' && deck.frames.find(({ id }) => id === node.target.frameId);
  const changedVisit = slideVisit && slideVisit !== node.id;
  if (frame) slideVisit = editorViews.slides ? node.id : undefined;
  if (!details && frame && frameStop(deck, frame.id) === node) {
    if (changedVisit || frameSet.size || selectedStoryId || selectedItemId || selectedConnectionId || selectedFrameId !== frame.id || inspectorTab !== 'frame') {
      setSelection(frame.id);
    }
    if (editorViews.slides) return;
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
  if (!details && node.type === 'stop' && tool !== 'path' && !editorViews.slides) {
    const view = viewForStop(deck, node);
    if (view) focusFrame(view.rect, view.maxScale);
  }
  render();
  if (tool !== 'path' && (!editorViews.slides || !compactPanels.matches)) revealInspector();
}

function restoreStoryFocus(id) {
  storyList.querySelector(`[data-id="${id}"] .story-select`)?.focus({ preventScroll: true });
}

function setTool(value) {
  if (['path','group','connect','region'].includes(value)) editorViews.map();
  if (value !== 'select') drawing.cancel();
  const previous = tool;
  const pathChanged = (tool === 'path') !== (value === 'path');
  const wasPicking = picking();
  tool = value;
  for (const name of ['select', 'multi', 'pan', 'path', 'group', 'connect']) {
    const button = byId(`${name}-tool`);
    const active = name === tool && !drawing.active();
    button.classList.toggle('selected', active);
    button.setAttribute('aria-pressed', active);
  }
  viewport.classList.toggle('pan-mode', tool === 'pan' || spaceHeld);
  viewport.classList.toggle('multi-mode', tool === 'multi');
  viewport.classList.toggle('path-mode', tool === 'path');
  viewport.classList.toggle('picking-mode', picking());
  viewport.classList.toggle('region-mode', tool === 'region');
  byId('path-controls').hidden = tool !== 'path';
  byId('builder-controls').hidden = !picking();
  if (!picking()) builder = undefined;
  if (tool !== 'region') regionDraft = undefined;
  if (previous === value || (!pathChanged && wasPicking === picking() && previous !== 'region' && tool !== 'region')) return;
  if (pathChanged) pathPicked = [];
  if (tool === 'path') layers.hide();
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
  const anchor = insertionAnchor();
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
      delete stop.stage;
      if (fromDialog) stop.automatic = false;
      selectedStoryId = stop.id;
    });
    revealInspector();
  } else insertStop(newStop(target, { automatic: !fromDialog, title: t('Zoom out') }), anchor);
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
  else notify(t('Add a story stop for this frame first.'));
}

function animateCamera(from, to, destination, settings, reverse) {
  const width = presentationViewport.clientWidth;
  const height = presentationViewport.clientHeight;
  const rendered = new DOMMatrixReadOnly(getComputedStyle(presentationWorld).transform);
  cameraAnimation?.cancel();
  transform(presentationWorld, destination);
  cameraAnimation = presentationWorld.animate(...cameraFlight(
    from.rect, to.rect, rendered, destination.scale, width, height, settings, reverse));
  stageFlight(presentationWorld, cameraAnimation, width, height);
}

function movePresentation(index, { frame, immediate = false, resize = false, atEnd = false, cursor = 0, exploration, returning = false } = {}) {
  if (!resize && presenterTools.state?.mode === 'blank') return;
  if (!resize) explore.reset(false);
  if (!resize && (index !== presentationIndex || frame || temporaryFrame)) {
    presentationWorld.querySelectorAll('audio,video').forEach(player => player.pause());
  }
  presentedSize = [presentationViewport.clientWidth, presentationViewport.clientHeight];
  const previous = presentationIndex;
  const wasTemporary = Boolean(temporaryFrame);
  presentationIndex = clamp(index, -1, presentationSteps.length - 1);
  if (!resize && (previous !== presentationIndex || frame !== temporaryFrame)) presenterTools.clearInk(false);
  if (!resize && !frame) pace.visit(presentationIndex);
  temporaryFrame = frame;
  const step = frame ? { target: { type: 'frame', frameId: frame.id } } : presentationSteps[presentationIndex];
  const view = viewForStop(deck, step);
  const visible = new Set(view.frameIds);
  const group = Boolean(step && view.wide);
  presentation.classList.toggle('is-overview', !step);
  presentation.classList.toggle('is-group', group);
  presentation.classList.toggle('clean-stage', !!view.clean);
  const destination = stageCamera(view, ...presentedSize);
  const reverse = !wasTemporary && !frame && previous === presentationIndex + 1;
  const settings = (reverse ? presentationSteps[previous]?.transition : step?.transition) ?? DEFAULT_MOVE;
  const animate = settings.travel !== 'cut' && currentPresentationView && !immediate && !resize &&
    (previous !== presentationIndex || wasTemporary || frame) && !motionReduced(presentationWorld) &&
    !distantJump(currentPresentationView, view, previous, presentationIndex);
  const previousFrames = currentPresentationView?.frameIds;
  if (presentationWorld.orbitPaused) controlMotion(presentationWorld, 'finish');
  presentationWorld.style.transition = 'none';
  if (animate) animateCamera(currentPresentationView, view, destination, settings, reverse);
  else {
    cameraAnimation?.cancel();
    transform(presentationWorld, destination);
  }
  if (exploration) explore.restore(exploration);
  else if (resize && explore.state) explore.paint();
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
  byId('presentation-progress').textContent = frame ? t('Frame detail') :
    step ? `${presentationIndex + 1} / ${presentationSteps.length}` : t('Overview');
  byId('presentation-name').textContent = frame?.title || (step ? storyTitle(step) : deck.title);
  if (!resize) recordVisit(frame ? null : presentationIndex, !frame && step ? publicStopTitle(step) : '');
  byId('presentation-overview').setAttribute('aria-pressed', String(!step));
  presentationTimeline = timelineForStop(deck, step);
  effectCursor = atEnd ? presentationTimeline.cues.length : Math.min(cursor, presentationTimeline.cues.length);
  paintPoses(presentationWorld, presentationTimeline.poses, visibilityAt(presentationTimeline, effectCursor),
    previousFrames, animate ? cameraAnimation.effect.getTiming() : undefined);
  syncPresentationEffects(undefined, returning);
}

function syncPresentationEffects(cue, returning = false) {
  paintEffects(presentationWorld, visibilityAt(presentationTimeline, effectCursor), cue, presentationIndex < 0 && !temporaryFrame);
  syncMedia(presentationWorld, temporaryFrame ? { target: { type: 'frame', frameId: temporaryFrame.id } } : presentationSteps[presentationIndex], false, returning);
  const count = presentationTimeline.cues.length;
  const pending = effectCursor < count;
  const progress = byId('presentation-effect-progress');
  progress.hidden = !count;
  progress.textContent = t('Effects {0} / {1}', effectCursor, count);
  byId('skip-effects').hidden = !pending;
  byId('previous-frame').disabled = !temporaryFrame && presentationIndex < 0;
  byId('previous-frame').setAttribute('aria-label', effectCursor ? t('Previous effect') : t('Previous frame'));
  byId('next-frame').disabled = !temporaryFrame && !pending && presentationIndex >= presentationSteps.length - 1;
  syncAudience(false, !!cue, returning);
  byId('next-frame').setAttribute('aria-label', pending ? t('Next effect') : t('Next frame'));
}

let audienceWindow, session, audienceTimer, audienceURL, localPort;
let sequence = 0;

// Project only rendered content, camera geometry and effects. Notes stay in the editor.
function publicView(stop) {
  const { rect: { x, y, w, h }, frameIds, wide, maxScale, clean } = viewForStop(deck, stop);
  const { initial, cues, poses } = timelineForStop(deck, stop);
  return {
    rect: { x, y, w, h }, frameIds, wide, maxScale, clean, overview: !stop, id: stop?.id,
    bend: stop?.transition?.bend ?? 0, duration: stop?.transition?.duration ?? 620,
    travel: stop?.transition?.travel, easing: stop?.transition?.easing, pullback: stop?.transition?.pullback,
    frameId: stop?.target.type === 'frame' ? stop.target.frameId : undefined,
    target: stop && { type: stop.target.type, frameId: stop.target.frameId, itemId: stop.target.itemId },
    initial: [...initial], effects: cues, ...(poses ? { poses } : {}),
  };
}

export function audienceSnapshot() {
  const container = document.createElement('div');
  container.id = 'reader';
  renderWorld(container, false);
  container.querySelectorAll('.frame-jump').forEach(button => button.remove());
  const entries = storyEntries(deck);
  const names = new Map(entries.filter(({ node }) => node.type === 'section').map(({ node }) => [node.id, node.title]));
  const steps = entries.filter(({ node }) => node.type === 'stop' && viewForStop(deck, node)).map(({ node, ancestors }) => ({
    ...publicView(node), label: storyTitle(node), section: ancestors.map(id => names.get(id)).filter(Boolean).join(' / '),
  }));
  const onPath = new Set(steps.map(step => step.frameId));
  const details = regularFrames().filter(frame => !onPath.has(frame.id))
    .map(frame => publicView({ target: { type: 'frame', frameId: frame.id } }));
  return {
    title: deck.title, surface: surfaceMarkup(), html: container.innerHTML, overview: publicView(), steps, details,
    blockedPictures: container.querySelectorAll('.blocked-picture').length,
  };
}

function syncAudience(initial = false, animateCue = false, returning = false) {
  const current = presentationSteps[presentationIndex];
  byId('private-notes').textContent = temporaryFrame ? t('Frame detail') : current?.notes || t('No notes for this stop.');
  const next = presentationSteps[presentationIndex + 1];
  byId('next-cue').textContent = next ? storyTitle(next) : t('End of story');
  if (!audienceWindow || audienceWindow.closed) return;
  const message = {
    session, sequence: ++sequence, index: presentationIndex, cursor: effectCursor, animateCue, returning,
    explore: explore.state, presenter: presenterTools.state, reduced: !!motionReduced(presentationWorld),
    hidePath: presentation.classList.contains('hide-story-path'),
    detail: temporaryFrame && publicView({ target: { type: 'frame', frameId: temporaryFrame.id } }),
    snapshot: initial ? audienceSnapshot() : undefined,
  };
  sendAudience(message);
}

presentationWorld.addEventListener('orbit-motion', ({detail}) => {
  if (audienceWindow && !audienceWindow.closed) {
    sendAudience({session, sequence:++sequence, clock:detail, reduced:detail.reduced});
  }
});

function sendAudience(message) {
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
    const page = `<!doctype html><meta charset="utf-8"><style>${readerStyles()}</style>
      <body><script>${readerScript()}\nstartReader(null, true, ${JSON.stringify(session)});</script></body>`;
    audienceURL = URL.createObjectURL(new Blob([page], { type: 'text/html' }));
    audienceWindow = window.open(audienceURL, '_blank', 'popup,width=1200,height=760');
  } else audienceWindow = window.open('./audience.html#' + session, '_blank', 'popup,width=1200,height=760');
  byId('audience-status').textContent = audienceWindow
    ? t('Move the audience window to your second screen.')
    : t('Pop-up blocked. Allow pop-ups or close this panel to present here.');
};

function beginTimer() {
  clearInterval(audienceTimer);
  pace.begin(presentationSteps.map(storyTitle));
  function tick() {
    if (audienceWindow?.closed) {
      audienceWindow = undefined;
      byId('audience-status').textContent = t('Audience window closed. Open it again to reconnect.');
    }
  }
  tick();
  audienceTimer = setInterval(tick, 1000);
}

function readerStyles() {
  return ['styles', 'presenter', 'navigator'].map(name => {
    const local = byId('portable-' + name);
    if (local) return local.textContent;
    const sheet = [...document.styleSheets].find(entry => entry.href?.endsWith('/' + name + '.css'));
    if (!sheet) throw Error(t('Could not load presentation styles.'));
    return [...sheet.cssRules].map(rule => rule.cssText).join('\n');
  }).join('\n');
}

async function exportPresentation(format, options = {}) {
  openMenu(false);
  const snapshot = options.snapshot ?? audienceSnapshot();
  if (!snapshot.steps.length) return notify(t('Add a playable stop before exporting.'));
  if (snapshot.blockedPictures && !['reading', 'sanitized'].includes(format)) {
    const warning = snapshot.blockedPictures === 1 ? t('One linked picture is blocked. Export with a placeholder?') :
      t('{0} linked pictures are blocked. Export with placeholders?', snapshot.blockedPictures);
    if (!confirm(warning)) {
      notify(t('Export cancelled.'));
      return false;
    }
  }
  const slug = text => text.replace(/[^\p{L}\p{N}-]+/gu, '-').slice(0, 100);
  const title = (slug(snapshot.title) || 'Orbit') + (deck.routes ? '-' + slug(activeRoute(deck).name) : '');
  try {
    notify(format === 'pptx-editable' ? t('Preparing editable PowerPoint…') : (t('Preparing') + ' ') + format.toUpperCase() + '…');
    if (format === 'sanitized') {
      const { audienceFile } = await import('./export/sanitized.js');
      const html = await audienceFile(snapshot, options);
      options.signal.throwIfAborted();
      downloadFile(html, 'Orbit-audience.html', 'text/html');
      notify(t('Audience file ready'));
      return true;
    }
    if (format === 'html') {
      const css = readerStyles();
      downloadFile(offlineFile(snapshot, css), title + '.html', 'text/html');
    } else if (format === 'webm') {
      const { renderFilm } = await import('./export/film.js');
      const movie = await renderFilm(snapshot, options.plan, options);
      options.signal?.throwIfAborted();
      downloadFile(movie, title + '.webm', movie.type);
    } else {
      const { exportSlides } = await import('./export/exports.js');
      const { plan, hidePath, scale = 1 } = options;
      const name = format === 'png' ? title + '-' + (plan[0].index + 1) : title;
      const reports = await exportSlides(format, staticSlides(snapshot, plan, hidePath, format === 'reading'), name,
        { scale, documentTitle: snapshot.title, fixedSlides: options.fixedSlides });
      if (reports?.length) rememberConversion('export', reports);
    }
    notify(format.startsWith('pptx') ? t('Export ready · File → Last PowerPoint report') : t('Export ready'));
    return true;
  } catch (error) {
    if (options.snapshot) throw error;
    notify((t('Export failed.') + ' ') + error.message);
    return false;
  }
}
async function exportOptions(initialFormat = 'pdf') {
  openMenu(false);
  try {
    const { openExport } = await import('./export/publish.js');
    const stops = storySteps(deck).filter(stop => viewForStop(deck, stop));
    openExport({ snapshot: audienceSnapshot(), labels: stops.map(storyTitle), initialFormat,
      routeName: deck.routes && activeRoute(deck).name,
      mediaWarning: mediaDisclosure(deck),
      index: Math.max(0, stops.indexOf(activeStop())), exportPresentation, exportDeck, icon });
  } catch (error) { notify((t('Could not open export options.') + ' ') + error.message); }
}
byId('open-export').onclick = byId('export-options').onclick = () => exportOptions();
byId('export-html').onclick = () => mediaDisclosure(deck) ? exportOptions('html') : exportPresentation('html');
for (const format of ['pdf', 'pptx', 'pptx-editable']) byId('export-' + format).onclick = () => exportPresentation(format);

function lastPosition() {
  return locateBookmark(deck, bookmarks.read(library?.projectId(), deck.activeRouteId));
}
function refreshBookmark() {
  const position = lastPosition();
  for (const id of ['resume-show', 'resume-menu']) {
    const button = byId(id);
    button.hidden = !position;
    if (position && button.textContent !== position.label) button.textContent = position.label;
  }
}
function rememberShow(history) {
  if (!recordingShow) return;
  recordingShow = false;
  const current = { index: presentationIndex, cursor: effectCursor, detail: temporaryFrame?.id };
  bookmarks.write(library?.projectId(), deck.activeRouteId, bookmark(deck, presentationSteps, current, history));
  refreshBookmark();
}
function resumeShow() {
  openMenu(false);
  const position = lastPosition();
  if (!position) return notify(t('Present a talk first to save your place.'));
  startPresentation(position.index, false, position);
}
function startPresentation(index, atEnd = false, position) {
  drawing.cancel();
  presentationSteps = storySteps(deck).filter((stop) => viewForStop(deck, stop));
  if (!presentationSteps.length) return;
  // An explicit stop index without a bookmark is an editor preview.
  recordingShow = index === undefined || !!position;
  renderWorld(presentationWorld, false);
  presentation.showModal();
  beginTimer();
  presentationIndex = -1;
  temporaryFrame = undefined;
  currentPresentationView = undefined;
  journey.restore(position?.history);
  movePresentation(index ?? 0, { immediate: true, atEnd, returning: !!position, cursor: position?.cursor,
    frame: position?.detail && deck.frames.find(f => f.id === position.detail) });
  presentationViewport.focus({ preventScroll: true });
}

function navigatePresentation(delta) {
  if (presenterTools.state?.mode === 'blank') return;
  if (temporaryFrame) return journey.back();
  const withinVisit = delta > 0 ? effectCursor < presentationTimeline.cues.length : effectCursor > 0;
  if (presentationWorld.orbitPaused || (withinVisit && presentationWorld.orbitFlight)) {
    controlMotion(presentationWorld, 'finish');
  }
  if (delta > 0 && effectCursor < presentationTimeline.cues.length) {
    const effect = presentationTimeline.cues[effectCursor++];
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
  const types = Object.entries(targetLabels).map(([id, name]) => [id, t(name)]);
  if (!stop) types.push(['section', t('Section')]);
  byId('stop-dialog-title').textContent = stop ? t('Change stop target') : t('Add story stop');
  byId('stop-type').replaceChildren(...types.map(([value, name]) => new Option(name, value)));
  byId('stop-type').value = stop?.target.type ?? (selectedItem() ? 'object' : selectedFrame()?.free || !regularFrames().length ? 'canvas' : 'frame');
  updateStopDialog();
  byId('stop-dialog').showModal();
}

function updateStopDialog() {
  const type = byId('stop-type').value;
  const select = byId('stop-target');
  let options = [];
  if (type === 'frame') options = regularFrames().map((frame) => [frame.id, frame.title || t('Untitled frame')]);
  if (type === 'object') options = deck.frames.flatMap((frame) =>
    frame.items.map((item) => [`${frame.id}:${item.id}`,
      `${frame.title || t('Untitled frame')} · ${item.text.trim().slice(0, 60) || t(itemLabels[item.type])}`]));
  const needsTarget = type === 'frame' || type === 'object';
  byId('stop-target-field').hidden = !needsTarget;
  byId('stop-target-label').textContent = type === 'object' ? t('Object') : t('Frame');
  select.replaceChildren(...options.map(([value, label]) => new Option(label, value)));
  const target = editingStop?.target;
  const frameId = target?.frameId ?? selectedFrameId;
  const itemId = target?.itemId ?? selectedItemId;
  const preferred = type === 'frame' ? frameId : `${frameId}:${itemId}`;
  if (options.some(([value]) => value === preferred)) select.value = preferred;
  const hint = needsTarget && !options.length ? t('Place an eligible frame or object on the canvas first.')
    : type === 'wide' && regularFrames().length < 2 ? t('Add two frames to create a zoom-out step.')
    : type === 'section' ? t('Organize stops inside this section using their Section setting.') : '';
  byId('stop-dialog-hint').textContent = hint;
  byId('stop-dialog-hint').hidden = !hint;
  byId('confirm-stop').disabled = (needsTarget && !options.length) || (type === 'wide' && regularFrames().length < 2);
  byId('confirm-stop').textContent = type === 'region' ? t('Draw region') : type === 'wide'
    ? t('Choose frames') : type === 'section' ? t('Add section') : editingStop ? t('Save target') : t('Add stop');
}

function assignTarget(stop, target, anchor) {
  if (stop) {
    mutate(() => {
      if (target.type !== 'frame') delete stop.stage;
      else if (stop.target.type !== 'frame') stop.stage = 'clean';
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
  notify(t('Double-tap to write or tap a spot and choose a tool.'));
};
byId('draw-view').onclick = () => {
  if (tool === 'region') return setTool('select');
  const anchor = insertionAnchor();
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
  const anchor = insertionAnchor();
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

const offline = offlineStatus({ status: byId('offline-state'), getDeck: () => deck, portable, demo });
const projectMenu = byId('file-menu');
const fileToggle = byId('file-toggle');
function openMenu(open) {
  if (open === !projectMenu.hidden) return;
  if (open) drawing.cancel();
  else if (projectMenu.contains(document.activeElement)) fileToggle.focus({ preventScroll: true });
  if (!open) byId('linked-pictures').onclick = null;
  projectMenu.hidden = !open;
  fileToggle.setAttribute('aria-expanded', open);
  if (open) {
    projectMenu.scrollTop = 0;
    linkedPictureMenu(byId('linked-pictures'), deck, {
      close: () => openMenu(false), repaint: render, notify,
    });
    offline.refresh();
  }
}

// Keep normal Tab order. Arrows navigate the visible grid, including when
// the menu changes from two columns to stacked groups on a phone.
function projectKey(event) {
  if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
  const { key } = event;
  if (event.target.tagName === 'SELECT' && key !== 'Escape') {
    event.stopPropagation();
    return;
  }
  if (projectMenu.hidden && !['ArrowUp','ArrowDown'].includes(key)) return;
  event.stopPropagation();
  if (key === 'Escape') {
    event.preventDefault();
    openMenu(false);
    fileToggle.focus();
    return;
  }
  if (key === '/') {
    event.preventDefault();
    findTools();
    return;
  }
  if (!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','End'].includes(key)) return;
  event.preventDefault();
  openMenu(true);
  const items = [...projectMenu.querySelectorAll('button:enabled,a[href],select')].filter(el => el.getClientRects().length);
  const current = items.indexOf(event.target);
  const back = ['ArrowUp','ArrowLeft'].includes(key);
  if (key === 'Home' || key === 'End' || current < 0) {
    items.at(key === 'End' || back ? -1 : 0)?.focus();
    return;
  }
  const horizontal = key === 'ArrowLeft' || key === 'ArrowRight';
  const position = el => {
    const rect = el.getBoundingClientRect();
    return [rect.left + rect.width / 2, rect.top + rect.height / 2];
  };
  const [x,y] = position(event.target);
  let nearest, distance = Infinity;
  for (const item of items) {
    const [cx,cy] = position(item);
    const along = horizontal ? cx-x : cy-y;
    const across = horizontal ? cy-y : cx-x;
    if ((back ? -along : along) < 2 || Math.abs(across) > Math.abs(along)) continue;
    const score = Math.abs(along) + 2 * Math.abs(across);
    if (score < distance) { nearest = item; distance = score; }
  }
  nearest?.focus();
}
fileToggle.addEventListener('keydown', projectKey);
projectMenu.addEventListener('keydown', projectKey);
document.addEventListener('focusin', event => {
  if (!projectMenu.hidden && event.target !== fileToggle && !projectMenu.contains(event.target)) openMenu(false);
});
byId('menu-search').onclick = findTools;
byId('open-feature-map').onclick = () => {
  openMenu(false);
  if (demo || drag || document.querySelector('dialog[open]')) return;
  if (document.activeElement === document.body) fileToggle.focus({preventScroll:true});
  openFeatureMap(icon);
};

function focusProject() {
  const opening = deck.omitCanvasOverview && zoomScenes(deck) && storySteps(deck)[0];
  if (!opening?.poses?.length || opening.target.type !== 'region') return fitCanvas();
  selectedStoryId = opening.id;
  inspectorTab = 'stop';
  render();
  focusFrame(opening.target.rect, viewForStop(deck, opening).maxScale);
}

function loadProject(nextDeck) {
  // Imported and reopened decks can reuse IDs. Never pair taps across loads.
  lastTextTap = lastHeadingTap = insertAfter = undefined;
  resetLinkedPictures();
  clearConversion();
  editorViews.reset();
  slideVisit = undefined;
  byId('welcome').hidden = true;
  frameSet.clear();
  insertionPoint = lastBlankTap = undefined;
  saveNumber++;
  history.clear();
  deck = nextDeck;
  refreshBookmark();
  drag = undefined;
  pathPicked = [];
  collapsedSections.clear();
  selectedStoryId = selectedConnectionId = selectedItemId = undefined;
  selectedFrameId = deck.frames[0]?.id;
  inspectorTab = 'frame';
  setTool('select');
  render();
  layers.hide();
  focusProject();
  saveStatus('Saved locally');
  openMenu(false);
}

function replaceDeck(nextDeck) {
  clearConversion();
  if (demo) return;
  if (library) {
    openMenu(false);
    return library.newProject(nextDeck);
  }
  resetLinkedPictures();
  bookmarks.resetTemporary();
  editorViews.reset();
  slideVisit = undefined;
  setTool('select');
  frameSet.clear();
  collapsedSections.clear();
  mutate(() => {
    deck = nextDeck;
    selectedStoryId = insertAfter = undefined;
    selectedConnectionId = undefined;
    selectedFrameId = deck.frames[0]?.id;
    selectedItemId = undefined;
    inspectorTab = 'frame';
  });
  focusProject();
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

// A size warning must never lock an author out of an editable backup.
// Count UTF-8 bytes after migrating the file and adding model defaults.
const largeProject = 25 * 1024 ** 2;
function projectFile(project) {
  return new Blob([JSON.stringify(project)], { type: 'application/json' });
}

function checkDuplicateSize() {
  if (projectFile(deck).size > largeProject) {
    notify(t('Large project. Use File → Save a copy (.orbit) and check it in another profile.'));
  }
}

function exportDeck() {
  const name = deck.title.trim().replace(/[^\p{L}\p{N}-]+/gu, '-').replace(/^-+|-+$/g, '') || 'presentation';
  const file = projectFile(deck);
  downloadFile(file, `${name}.orbit`);
  if (file.size > largeProject) {
    notify(t('Large backup. Use Import .orbit in this version of Orbit and confirm the size warning.'));
  }
}

byId('download-saved').onclick = () => {
  if (savedDeck.raw !== null) downloadFile(savedDeck.raw, 'orbit-stored-recovery.orbit');
};
byId('recover-saved').onclick = () => {
  if (saveConflict) {
    notify(t('Export this copy and reload to see the other tab’s saved deck.'));
    return;
  }
  try {
    if (localStorage.getItem(STORAGE_KEY) !== savedDeck.snapshot) {
      saveConflict = true;
      throw new Error(t('Another tab changed the saved deck. Export this copy and reload.'));
    }
    if (savedDeck.snapshot !== null) {
      localStorage.setItem(`orbitcanvas.infinitezoom.orbit.deck.recovery.${Date.now()}`, savedDeck.snapshot);
    }
    savedDeck.error = undefined;
    persist();
    openMenu(false);
  } catch (error) {
    notify(error.message || t('The backup could not be saved.'));
  }
};
window.addEventListener('storage', (event) => {
  if (demo || library) return;
  if ((event.key === STORAGE_KEY || event.key === null) && event.newValue !== savedDeck.snapshot) {
    saveConflict = true;
    persist();
    notify(t('Another tab changed the saved deck. Export this copy before reloading.'));
  }
});

function pickLayer(frameId, itemId, additive, focus = true) {
  const frame = deck.frames.find(f => f.id === frameId);
  if (!frame) return;
  const members = itemId ? groupMembers(frame, itemId) : [];
  if (itemId && !members.length) return;
  drawing.cancel();
  if (tool !== 'multi') setTool('select');
  frameSet.clear();
  const current = selection();
  const extend = members.length && additive && selectedFrameId === frameId;
  const remove = extend && members.every(item => selectedIds.has(item.id));
  const next = !extend ? members : remove ? current.filter(item => !members.includes(item))
    : [...new Set([...current, ...members])];
  selectedFrameId = frame.id;
  selectedStoryId = selectedConnectionId = undefined;
  inspectorTab = 'frame';
  chooseItems(next);
  if (members.length && !remove) selectedItemId = itemId;
  render();
  if (remove || !focus) return;
  if (frame.free && !next.length && !frame.items.length) return fitCanvas();
  const box = next.length ? boundsForFrames(next) : boundsForFrames([frame]);
  if (next.length) { box.x += frame.x; box.y += frame.y; }
  const left = box.x * camera.scale + camera.x, top = box.y * camera.scale + camera.y;
  if (left < 12 || top < 60 || left + box.w * camera.scale > viewport.clientWidth - 12 ||
      top + box.h * camera.scale > viewport.clientHeight - 60 || camera.scale < .35) {
    focusFrame(box, members.length ? 1.5 : 1.15);
  }
}

const layers = installLayers({
  panel: byId('story-panel'), icon, pick: pickLayer,
  read: () => ({ frames: deck.frames, frameId: selectedFrameId, itemIds: [...selectedIds], multi: tool === 'multi' }),
  move(frameId, itemId, aboveId) {
    const frame = deck.frames.find(f => f.id === frameId);
    if (!frame) return;
    const reordered = moveLayer(frame, itemId, aboveId);
    if (reordered) mutate(() => { frame.items = reordered; });
  },
  rename(frameId, itemId, name) {
    const item = deck.frames.find(f => f.id === frameId)?.items.find(i => i.id === itemId);
    const label = name.trim().slice(0, 80);
    if (!item || (item.layerName || '') === label) return;
    mutate(() => {
      if (label) item.layerName = label;
      else delete item.layerName;
    });
  },
  lock(frameId, itemId, locked) {
    const frame = deck.frames.find(f => f.id === frameId);
    if (!frame) return;
    const members = groupMembers(frame, itemId);
    if (!members.some(item => !!item.locked !== locked)) return;
    mutate(() => {
      for (const item of members) {
        if (locked) item.locked = true;
        else delete item.locked;
      }
    });
  },
});

function inspectResult({frame, item, stop, field, tab}) {
  if (tool !== 'select') setTool('select');
  layers.hide();
  if (stop) {
    const entry = storyEntry(stop.id);
    if (!entry || entry.node !== stop) return notify(t('The story changed. Check again.'));
    entry.ancestors.forEach(id=>collapsedSections.delete(id));
    frameSet.clear();
    selectStory(stop, true, tab);
    const view = viewForStop(deck, stop);
    if (view) focusFrame(view.rect, view.maxScale);
    restoreStoryFocus(stop.id);
    if (field && byId(field)) {
      revealInspector();
      // Legacy stops show context by default. Allow an explicit choice of
      // either option from Review, even when the picture should stay as is.
      if (field === 'stop-stage' && !stop.stage) {
        const prompt = new Option(t('Showing neighbors · choose stage'), '', false, true);
        prompt.disabled = true;
        byId(field).prepend(prompt);
      }
      byId(field).focus();
    }
    return;
  }
  if (!deck.frames.includes(frame) || (item && !frame.items.includes(item))) {
    return notify(t('The content changed. Check again.'));
  }
  if (item?.groupId) pickLayer(frame.id, item.id, false, false);
  else setSelection(frame.id, item?.id);
  revealInspector();
  focusFrame(frame.free && item ? visualBox(item) : frame);
  const input = byId(field || 'elements-tab') || byId('elements-tab');
  input?.focus({preventScroll:true});
  input?.scrollIntoView({block:'nearest'});
}

byId('check-now').onclick = byId('open-checks').onclick = () => {
  openMenu(false);
  openChecks({deck, world, title:storyTitle, icon, inspect:inspectResult, snapshot:audienceSnapshot, active:activeStop()?.id});
};

function findTools() {
  openMenu(false);
  if (demo || drag || document.querySelector('dialog[open]')) return;
  // A shortcut can open the finder without a focused control. Give the
  // next dialog a visible return target when the finder removes itself.
  if (document.activeElement === document.body) byId('find-tools').focus({preventScroll:true});
  openFinder({deck, icon, insert:addItem, title:storyTitle, labels:itemLabels, replace:findAndReplace,
    visit({frame, item, stop}) {
      const field = !item ? 'frame-title' : ['text','image','audio','video'].includes(item.type) ? 'item-text' : 'elements-tab';
      inspectResult({frame, item, stop, field});
    }});
}
byId('find-tools').onclick = findTools;

function findAndReplace(query = '') {
  openMenu(false);
  if (demo || drag || document.querySelector('dialog[open]')) return;
  const project = deck;
  openReplace({deck, icon, query, apply(next, count) {
    if (deck !== project) throw Error(t('The content changed. Check again.'));
    const bytes = projectFile(next).size;
    if (bytes > largeProject && bytes > projectFile(deck).size) {
      throw Error(t('These changes would exceed the 25 MB project limit.'));
    }
    mutate(() => { deck = next; });
    notify(t('Replaced {0}. Undo restores all changes.', count));
  }});
}
byId('menu-replace').onclick = () => findAndReplace();

function changeRoute(action, value) {
  if (demo || drag || presentation.open) return t('Finish the current operation before changing routes.');
  let patch;
  try {
    patch = planRoute(deck, action, value);
    if (action === 'copy' && new Blob([JSON.stringify({...deck, ...patch}, null, 2)]).size > 25 * 1024 * 1024) {
      return t('That copy exceeds the 25 MB file limit. Start with no visits instead.');
    }
  } catch (error) { return error.message; }
  applyRoutePatch(patch, action);
}

function applyRoutePatch(patch, action) {
  drawing.cancel();
  if (tool !== 'select') setTool('select');
  mutate(() => {
    if (!deck.routes && patch.routes) bookmarks.nameFirstRoute(library?.projectId(), patch.routes[0].id);
    Object.assign(deck, patch);
    if (deck.routes) delete deck.omitCanvasOverview;
    if (action === 'rename') return;
    insertAfter = undefined;
    pathPicked = [];
    selectedItemId = selectedConnectionId = slideVisit = undefined;
    frameSet.clear();
    const first = storySteps(deck)[0];
    selectedStoryId = first?.id;
    if (first?.target.type === 'frame') selectedFrameId = first.target.frameId;
    inspectorTab = first ? 'stop' : 'frame';
  });
  storyList.scrollTop = 0;
  notify((t('Active route ·') + ' ') + activeRoute(deck).name);
}
function openRoutes() {
  const source = deck;
  manageRoutes(deck, (action, value) => source === deck ? changeRoute(action, value) : t('Reopen routes to use the current deck.'),
    () => exportOptions('pdf'));
}
byId('manage-routes').onclick = openRoutes;
byId('manage-sections').onclick = () => assignStops();
byId('frame-section').onchange = ({target}) => {
  frameSectionChoice = { story: deck.story, anchor: insertionAnchor(), id: target.value };
  target.title = target.selectedOptions[0].textContent;
};
byId('active-route').onchange = e => {
  const error = changeRoute('switch', e.target.value);
  if (error) { routeChoices(e.target, deck); notify(error); }
};

function showBoard() {
  openMenu(false);
  if (!storySteps(deck).length) return notify(t('Add a story stop first.'));
  if (tool !== 'select') setTool('select');
  const source = deck;
  openStoryboard({
    route:activeRoute(deck).name, routes:openRoutes,
    story:deck.story, active:selectedStoryId ?? activeStop()?.id,
    snapshot:audienceSnapshot(), title:storyTitle, copy:repeatStop, icon, paint:paintView,
    commit(story, open, before) {
      if (source !== deck || JSON.stringify(deck.story) !== before) {
        return t('The story changed. Close and reopen the storyboard.');
      }
      if (story) {
        const size = new Blob([JSON.stringify({ ...deck, story }, null, 2)]).size;
        if (size > 25 * 1024 * 1024) return t('That order exceeds the 25 MB file limit. Reset and try fewer copies.');
        mutate(() => { deck.story = story; });
      }
      if (open) {
        const entry = storyEntry(open);
        if (!entry) return;
        layers.hide();
        entry.ancestors.forEach(id=>collapsedSections.delete(id));
        selectStory(entry.node, true);
        const view = viewForStop(deck,entry.node);
        if (view) focusFrame(view.rect, view.maxScale);
        storyList.querySelector('[data-id="' + open + '"]')?.scrollIntoView({block:'nearest'});
      }
    },
  });
}

function openLayers() {
  openMenu(false);
  drawing.cancel();
  if (!panelVisible('story')) togglePanel('story');
  layers.show();
  byId('layers-search')?.focus({ preventScroll: true });
}
byId('open-layers').onclick = openLayers;

// A phone has one tray, a wider workspace has two independent panels.
// Keep the two layouts' choices separate when rotating a tablet.
const compactPanels = matchMedia('(max-width: 760px), (max-width: 1024px) and (max-height: 500px)');
function togglePanel(name) {
  drawing.cancel();
  const panel = byId(name + '-panel');
  if (compactPanels.matches) {
    const open = panel.classList.toggle('tray-open');
    if (open) byId(name === 'story' ? 'inspector-panel' : 'story-panel').classList.remove('tray-open');
  } else panel.classList.toggle('rail-hidden');
  syncPanelButtons();
}
function panelVisible(name) {
  return getComputedStyle(byId(name + '-panel')).display !== 'none';
}
function syncPanelButtons() {
  for (const name of ['story', 'inspector']) {
    byId('toggle-' + name).setAttribute('aria-expanded', panelVisible(name));
  }
}
compactPanels.addEventListener('change', syncPanelButtons);
syncPanelButtons();

byId('deck-name').addEventListener('input', ({ target }) => {
  trackDraft(target, () => ({ target: deck, patch: { title: target.value.trim() || t('Untitled presentation') } }));
});
byId('deck-name').addEventListener('change', (event) => {
  const title = event.target.value.trim() || t('Untitled presentation');
  if (title !== deck.title) mutate(() => { deck.title = title; });
  event.target.value = title;
});
byId('deck-name').addEventListener('keydown', (event) => {
  if (!event.isComposing && event.keyCode !== 229 && event.key === 'Enter') event.target.blur();
});

fileToggle.onclick = () => openMenu(projectMenu.hidden);
byId('new-deck').onclick = () => replaceDeck(blankPresentation());
byId('open-sample').onclick = () => replaceDeck(createSampleDeck());
byId('export-deck').onclick = exportDeck;
// Save an editable backup, even when an inline editor handles its own keys.
// Blurring first commits the current draft before taking the snapshot.
window.addEventListener('keydown', event => {
  if (demo || event.isComposing || event.altKey || event.shiftKey ||
      !(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 's' ||
      document.querySelector('dialog[open]')) return;
  event.preventDefault();
  if (event.repeat || drag || fileToggle.disabled) return;
  if (event.target.matches?.('input,textarea,select,[contenteditable]')) event.target.blur();
  exportDeck();
}, true);
byId('import-deck').onclick = () => {
  openMenu(false);
  byId('import-file').click();
};
byId('import-file').onchange = async (event) => {
  const [file] = event.target.files;
  event.target.value = '';
  if (!file) return;
  try {
    // Ask before allocating memory for large files, including older indented backups.
    if (file.size > largeProject && !confirm(t(
      'Open this large project ({0} MiB)? Only open trusted files. You may need more memory and browser storage.',
      Math.ceil(file.size / 1024 ** 2)))) return;
    const project = parseDeck(await file.text());
    const large = projectFile(project).size > largeProject;
    if (await replaceDeck(project) === false) return;
    notify(large ? t('Large project imported. Use File → Save a copy (.orbit) and check it in another profile.')
      : t('Presentation imported'));
  } catch (error) {
    notify(error.message);
  }
};

byId('add-frame').onclick = addFrame;
byId('layout-gallery').onclick = () => layoutGallery(true);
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
  if (file) importImage(file, editorViews.slides ? undefined : worldPoint(event));
});
function editingField(event) {
  return demo || drag || document.querySelector('dialog[open]') ||
    event.target.closest('input,textarea,select,[contenteditable]');
}

// Keep binary assets local. Only a text fallback and an opaque token reach the system clipboard.
const orbitClipboard = 'application/x-orbit-selection';
for (const type of ['copy', 'cut']) {
  document.addEventListener(type, event => {
    if (editingField(event) || !selection().length || !event.clipboardData) return;
    const items = selection().filter(item => type === 'copy' || !item.locked);
    if (!items.length) return;
    const token = makeId('clip');
    clipboardItems = { token, items: structuredClone(items), frameId: selectedFrameId, count: 0 };
    event.clipboardData.setData(orbitClipboard, token);
    event.clipboardData.setData('text/plain', items.map(item => item.text || t(itemLabels[item.type])).join('\n'));
    event.preventDefault();
    if (type === 'cut') deleteSelection();
    else notify(t('Copied · paste within this editor'));
  });
}
document.addEventListener('paste', event => {
  if (editingField(event) || !event.clipboardData || editorViews.previewing) return;
  const file = event.clipboardData.files[0];
  if (file?.type.startsWith('image/')) {
    event.preventDefault();
    importImage(file);
  } else if (clipboardItems && event.clipboardData.getData(orbitClipboard) === clipboardItems.token) {
    event.preventDefault();
    drawing.cancel();
    setTool('select');
    mutate(() => {
      const frame = selectedFrame() || ensureCanvas();
      const bounds = boundsForFrames(clipboardItems.items);
      const same = frame.id === clipboardItems.frameId && !insertionPoint;
      const offset = (clipboardItems.count++ + Number(same)) * 16;
      const point = frame.free ? insertionPoint || {
        x: (viewport.clientWidth / 2 - camera.x) / camera.scale,
        y: (viewport.clientHeight / 2 - camera.y) / camera.scale,
      } : { x: frame.w / 2, y: frame.h / 2 };
      const dx = same ? offset : Math.round(point.x - bounds.x - bounds.w / 2 + offset);
      const dy = same ? offset : Math.round(point.y - bounds.y - bounds.h / 2 + offset);
      const copies = duplicateItems(clipboardItems.items, dx, dy);
      frame.items.push(...copies);
      insertionPoint = selectedStoryId = selectedConnectionId = undefined;
      selectedFrameId = frame.id;
      chooseItems(copies);
    });
  }
});
function importImage(file, point) {
  const project = deck;
  if (!file) return;
  if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type) || file.size > 2 * 1024 * 1024) {
    notify(t('Choose a PNG, JPEG, WebP, or GIF image under 2 MB.'));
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
    image.onerror = () => notify(t('The image could not be opened.'));
    image.src = reader.result;
  };
  reader.onerror = () => notify(t('The image could not be read.'));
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
  if (tool === 'multi') notify(t('Tap frames or objects to select several. Drag the selection to move it.'));
};
byId('select-tool').onclick = () => { drawing.cancel(); setTool('select'); };
byId('pan-tool').onclick = () => setTool('pan');
byId('path-tool').onclick = () => setTool(tool === 'path' ? 'select' : 'path');
byId('finish-path').onclick = () => setTool('select');
byId('group-tool').onclick = () => tool === 'group' ? setTool('select') : beginBuilder('group');
byId('connect-tool').onclick = () => tool === 'connect' ? setTool('select') : beginBuilder('connect');
byId('finish-builder').onclick = finishOverview;
byId('cancel-builder').onclick = () => setTool('select');
byId('toggle-story').onclick = () => togglePanel('story');
byId('toggle-inspector').onclick = () => togglePanel('inspector');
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
  else {
    if (regionDraft && !regionDraft.stop) regionDraft.anchor = node.id;
    selectStory(node);
  }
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

function insertDrawing(properties) {
  const item = newItem('drawing', properties);
  // A line drawn inside a frame must travel with it and be visible when
  // presenting that frame. Keep edge-crossing strokes on the free canvas.
  const owner = ['pen','marker'].includes(item.variant) && regularFrames().reverse().find(frame =>
    item.x >= frame.x && item.y >= frame.y &&
    item.x + item.w <= frame.x + frame.w && item.y + item.h <= frame.y + frame.h);
  const sameLayer = (owner || freeLayer()) === selectedFrame() && selectedItem()?.type === 'drawing'
    && !selectedStoryId && !selectedConnectionId && !frameSet.size;
  mutate(() => {
    const layer = owner || ensureCanvas();
    item.x -= layer.x;
    item.y -= layer.y;
    layer.items.push(item);
    selectedFrameId = layer.id;
    selectedConnectionId = selectedStoryId = undefined;
    chooseItems([item]);
  }, true, { appendedInk: sameLayer ? item : undefined });
}

function selectInk(inside) {
  const groups = [];
  for (const frame of deck.frames) {
    const strokes = frame.items.filter(item => !item.locked && item.opacity !== 0 && item.type === 'drawing' &&
      ['pen','marker'].includes(item.variant) &&
      inside({ x: frame.x + item.x + item.w / 2, y: frame.y + item.y + item.h / 2 }));
    if (strokes.length) groups.push({ frame, strokes });
  }
  // Existing drag, group and resize commands work in one coordinate system.
  // Never move unrelated objects or silently choose one of several frames.
  if (groups.length !== 1) return 0;
  const { frame, strokes } = groups[0];
  selectedFrameId = frame.id;
  selectedStoryId = selectedConnectionId = undefined;
  chooseItems(strokes);
  render();
  return strokes.length;
}

function eraseInk(ids) {
  mutate(() => {
    for (const frame of deck.frames) {
      frame.items = frame.items.filter(item => !ids.has(item.id));
      if (frame.free && !frame.items.length) clearFreeLayer(frame);
    }
    for (const stop of allRouteStops(deck)) {
      stop.effects = stop.effects.filter(effect => !ids.has(effect.itemId));
      stop.visibility = stop.visibility.filter(entry => !ids.has(entry.itemId));
      // Preserve timing, notes and links to a stop whose subject was erased.
      if (stop.target.type === 'object' && ids.has(stop.target.itemId)) {
        const owner = deck.frames.find(frame => frame.id === stop.target.frameId);
        stop.target = owner && !owner.free ? { type: 'frame', frameId: owner.id } : { type: 'canvas' };
      }
    }
    if (ids.has(selectedItemId)) chooseItems([]);
  });
}

function planChapters({ fresh = false, existing = false, pages, title, design } = {}) {
  openMenu(false);
  drawing.cancel();
  if (existing && !regularFrames().length && storySteps(deck).length) return assignStops();
  const project = deck;
  const target = fresh ? blankPresentation() : project;
  if (fresh && title) target.title = title;
  const frames = pages && pageFrames(pages, []);
  const stops = pages && pageStops(pages, frames);
  try {
    openChapters({ deck: target, fresh, existing, selected: frameSet, icon, design,
      slides: design?.slides ?? frames?.map((frame, i) => ({ frame, stop: stops[i] })),
      skipped: pages?.reduce((total, page) => total + page.skipped, 0),
      async commit(next, { hubs, frames }) {
        if (deck !== project) throw Error(t('The deck changed. Reopen the chapter planner.'));
        if (fresh) {
          if (await replaceDeck(next) === false) return false;
          if (library) { history.record(target); render(); }
        } else {
          setTool('select');
          mutate(() => {
            Object.assign(deck, next);
            frameSet.clear();
            selectedIds.clear();
            selectedStoryId = selectedItemId = selectedConnectionId = undefined;
            selectedFrameId = (hubs[0] ?? frames[0]).id;
            inspectorTab = 'frame';
          });
          focusFrame(boundsForFrames([...hubs, ...frames]));
        }
        if (pages) rememberConversion('import', pages);
        notify(hubs.length ? t('Chapters ready. Select an overview card during playback to jump.') : t('Slides ready. Choose Present to play in order.'));
      },
    });
  } catch (reason) {
    if (design) throw reason;
    notify(reason.message);
  }
}
byId('open-ai').onclick = byId('menu-ai').onclick = () => openStudio(false);
byId('welcome-design').onclick = byId('menu-design').onclick = () => openStudio(true);
function openStudio(startWithOutline) {
  openMenu(false);
  if (demo || drag || document.querySelector('dialog[open]')) return;
  drawing.cancel();
  const project = deck, frame = selectedFrame(), item = selectedItem(), heading = selectedHeading();
  const plain = item?.type === 'text' && !item.locked && !item.groupId && !item.runs?.length && selectedIds.size <= 1;
  const target = plain ? item : heading ? frame : null;
  const key = plain ? 'text' : heading?.field;
  const original = target?.[key];
  const replaceable = !!original?.trim() && original.length <= 2000;
  const checkProject = () => {
    if (deck !== project || demo || drag || presentation.open) throw Error(t('This project changed. Open Orbit AI again.'));
  };
  function canPlace() {
    if (editorViews.previewing || selectedFrame() !== frame || frame?.locked) return false;
    if (!selectedStoryId) return true;
    // A close-up, region or overview can leave a different frame selected in Map.
    const target = selectedStory()?.target;
    return target?.type === 'frame' && target.frameId === frame?.id;
  }
  function insertArtFrame(art) {
    drawing.cancel();
    editorViews.map();
    insertPages([art]);
    chooseItems(art.items);
    render();
  }
  openAIStudio({
    icon, deck, startWithOutline, library: !!library, initialText: replaceable ? original : '',
    canInsert: !editorViews.previewing, canPlace:canPlace(),
    renderFrame:previewFrame, checkProject, selectedStopId:selectedStoryId ?? (frameSet.size ? undefined : slideVisit),
    renderScene() {
      checkProject();
      const node = document.createElement('div');
      renderWorld(node,false);
      node.querySelectorAll('.frame-jump').forEach(button=>button.remove());
      return {world:node, surface:surfaceMarkup()};
    },
    insertVisual(art,destination) {
      checkProject();
      if (new Blob([JSON.stringify([deck, art.items],null,2)]).size > 25 * 1024 ** 2 - 4096)
        throw Error(t('This visual would exceed the 25 MB file limit.'));
      if (destination === 'new') {
        insertArtFrame(art);
      } else {
        if (destination !== 'current' || !canPlace())
          throw Error(t('Choose a new frame or select an unlocked frame on the map.'));
        if (frame && !frame.free) {
          const box = boundsForFrames(art.items);
          const scale = Math.min(1,frame.w * .9 / box.w,frame.h * .9 / box.h);
          if (art.items.some(item=>item.type === 'text' && item.fontSize*scale < 6))
            throw Error(t('This frame is too small to keep labels legible. Choose New frame in this story.'));
        }
        insertGroupedItems(art.items);
      }
      notify(t('Editable visual inserted. Undo to remove it.'));
    },
    insertImage(image,destination) {
      checkProject();
      if (new Blob([JSON.stringify(deck,null,2),image.src]).size > 25 * 1024 ** 2 - 4096)
        throw Error(t('This image would exceed the 25 MB file limit.'));
      if (destination === 'new') {
        const ratio = 480 / Math.max(image.w,image.h);
        const w = Math.round(image.w*ratio), h = Math.round(image.h*ratio);
        const item = newItem('image',{src:image.src,text:image.text,x:0,y:0,w,h});
        insertArtFrame({title:image.text || t('Illustration'),w,h,items:[item]});
        notify(t('Picture added to this story. Undo to remove it.'));
        return;
      }
      if (destination !== 'current' || !canPlace())
        throw Error(t('Choose a new frame or select an unlocked frame on the map.'));
      const scale = Math.min(1,(frame ? frame.w * 0.4 : 320)/image.w,(frame ? frame.h * 0.6 : 320)/image.h);
      addItem('image',{src:image.src,text:image.text,w:Math.round(image.w*scale),h:Math.round(image.h*scale)});
    },
    animate(next) {
      checkProject();
      mutate(()=>{ deck = next; });
      notify(t('Animation applied. Select a stop to edit the sequence or undo to restore it.'));
    },
    selection:frameSet.size ? [...frameSet] : frame ? [frame.id] : [],
    async revise(next, fresh) {
      checkProject();
      if (fresh) {
        if (demo || !library) throw Error(t('Create a local copy before revising this deck separately.'));
        if (await replaceDeck(next) === false) throw Error(t('Could not save your copy. Check local storage.'));
        notify(t('Opened your revised copy. The original is in Deck library.'));
      } else {
        mutate(() => { deck = next; });
        notify(t('Presentation updated. Undo restores the previous wording.'));
      }
    },
    slides(design, fresh) {
      checkProject();
      planChapters({ design, fresh: !demo && !!library && fresh });
    },
    rewrite(value) {
      checkProject();
      if (!replaceable) return addItem('text', { text:value, w:430, h:190, fontSize:20 });
      if (!deck.frames.includes(frame) || (plain && (!frame.items.includes(item) || item.locked)) ||
          target[key] !== original) throw Error(t('The selected text changed. Open Orbit AI again.'));
      mutate(() => { target[key] = value; });
      notify(t('Text replaced. Check the fit or undo the change.'));
    },
    route(patch) {
      checkProject();
      applyRoutePatch(patch, 'empty');
    },
  });
}
byId('paste-outline').onclick = event => planChapters({ fresh: event.detail?.fresh });
byId('organize-chapters').onclick = () => planChapters({ existing: true });

byId('import-pptx').onclick = () => {
  openMenu(false);
  byId('ppt-file').click();
};
byId('ppt-cancel').onclick = () => byId('ppt-import').close();
byId('welcome-file').onchange = byId('ppt-file').onchange = async event => {
  const fresh = event.target.id === 'welcome-file';
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  const project = deck;
  drawing.cancel();
  try {
    byId('ppt-chapters').checked = false;
    const { importPowerPoint } = await import('./files/powerpoint.js');
    const target = fresh ? blankPresentation() : project;
    await importPowerPoint(file, target, async pages => {
      if (deck !== project) throw new Error(t('The deck changed. Please reopen your file.'));
      if (byId('ppt-chapters').checked) {
        return planChapters({ fresh, pages, title: file.name.replace(/\.pptx$/i, '').slice(0, 160) });
      }
      if (fresh) {
        target.title = file.name.replace(/\.pptx$/i, '').slice(0, 160) || target.title;
        target.frames = pageFrames(pages, []);
        target.story = pageStops(pages, target.frames);
        if (await replaceDeck(target) === false) return;
      } else insertPages(pages);
      rememberConversion('import', pages);
      const skipped = pages.reduce((total, page) => total + page.skipped, 0);
      notify((t('Added') + ' ') + pages.length + ' slides' + (skipped ? (' ' + t('· Skipped') + ' ') + skipped + (' ' + t('unsupported objects')) : '') + (' ' + t('· File → Last PowerPoint report')));
    });
  } catch (error) { notify(error.message); }
};

function pageFrames(pages, existingFrames) {
  const bounds = boundsForFrames(existingFrames);
  const x = existingFrames.length ? bounds.x + bounds.w + 100 : 0;
  const cols = Math.ceil(Math.sqrt(pages.length));
  const cellW = Math.max(...pages.map(page => page.w)) + 70;
  const cellH = Math.max(...pages.map(page => page.h)) + 70;
  return pages.map((page, i) => {
    const { w, h, src, title } = page;
    const frame = newFrame({ title: '', w, h, x: x + i % cols * cellW, y: bounds.y + Math.floor(i / cols) * cellH });
    if (page.items) frame.items = page.items;
    else frame.items.push(newItem('image', { src, text: title, x: 0, y: 0, w, h }));
    return frame;
  });
}

function pageStops(pages, frames) {
  return frames.map((frame, i) =>
    newStop({ type: 'frame', frameId: frame.id }, { title: pages[i].title, automatic: true }));
}

function insertPages(pages) {
  if (!pages.length) return;
  setTool('select');
  const frames = pageFrames(pages, deck.frames);
  mutate(() => {
    deck.frames.push(...frames);
    deck.story.push(...pageStops(pages, frames));
    selectedStoryId = selectedItemId = selectedConnectionId = undefined;
    selectedFrameId = frames[0].id;
    inspectorTab = 'frame';
  });
  focusFrame(boundsForFrames(frames));
}

const drawing = setupDrawing({ viewport, getCamera: () => camera,
  getScale: () => camera.scale, setTool(value) { editorViews.map(); setTool(value); }, insert: insertDrawing, notify,
  getInk: () => new Map(deck.frames.flatMap(frame => frame.items.map(item => [item.id, item]))),
  erase: eraseInk, selectInk, navigate: movePinch });
function insertGroupedItems(items) {
  if (new Blob([JSON.stringify([deck, items])]).size > 24 * 1024 ** 2) throw Error(t('This selection would make the project too large to import.'));
  drawing.cancel();
  setTool('select');
  const frame = selectedFrame();
  const box = boundsForFrames(items);
  const free = !frame || frame.free;
  const point = free ? insertionPoint || {
    x: (viewport.clientWidth / 2 - camera.x) / camera.scale,
    y: (viewport.clientHeight / 2 - camera.y) / camera.scale,
  } : { x: frame.w / 2, y: frame.h / 2 };
  const scale = free ? 1 : Math.min(1, frame.w * .9 / box.w, frame.h * .9 / box.h);
  for (const item of items) {
    item.x = point.x + (item.x - box.x - box.w / 2) * scale;
    item.y = point.y + (item.y - box.y - box.h / 2) * scale;
    item.w *= scale;
    item.h *= scale;
    if (item.fontSize) item.fontSize = clamp(item.fontSize * scale, 6, 500);
    if (item.strokeWidth) item.strokeWidth *= scale;
  }
  mutate(() => {
    const layer = free ? ensureCanvas() : frame;
    layer.items.push(...items);
    selectedFrameId = layer.id;
    selectedConnectionId = selectedStoryId = insertionPoint = undefined;
    chooseItems(items);
  });
  if (!free) focusFrame(frame, 1);
  else if (box.w * camera.scale > viewport.clientWidth || box.h * camera.scale > viewport.clientHeight) {
    focusFrame(boundsForFrames(items), 1);
  }
}

const collection = demo ? null : setupCollection({
  getFrame: selectedFrame, selection, notify, itemMarkup, artMarkup,
  insertLayout(frame) {
    if (new Blob([JSON.stringify([deck, frame])]).size > 24 * 1024 ** 2) throw Error(t('This layout would make the project too large to import.'));
    drawing.cancel();
    setTool('select');
    const bounds = boundsForFrames(deck.frames);
    frame.x = deck.frames.length ? bounds.x + bounds.w + 80 : -frame.w / 2;
    frame.y = deck.frames.length ? bounds.y : -frame.h / 2;
    placeFrame(frame);
  },
  insertItems: insertGroupedItems,
});
if (collection) byId('collection').onclick = () => {
  openMenu(false);
  drawing.cancel();
  collection.open();
};
const charts = setupCharts({
  getDeck: () => deck, notify, itemMarkup,
  insertChart(items, title) {
    drawing.cancel();
    insertPages([{ items, title, w: 800, h: 450 }]);
    chooseItems(items);
    render();
  },
  updateChart(frame, groupId, items, linked) {
    const first = frame.items.findIndex(item => item.groupId === groupId);
    if (!deck.frames.includes(frame) || first === -1) return notify(t('Chart changed. Please select it again.'));
    mutate(() => {
      const titleOf = objects => objects.find(item => item.groupId === groupId && item.id.startsWith('plot-title-'))?.text;
      const previousTitle = titleOf(frame.items);
      const nextTitle = titleOf(items);
      for (const stop of allRouteStops(deck)) {
        if (stop.automatic && stop.target.type === 'frame' && stop.target.frameId === frame.id &&
            nextTitle && stop.title === previousTitle) stop.title = nextTitle;
      }
      frame.items = frame.items.filter(item => item.groupId !== groupId);
      frame.items.splice(first, 0, ...items);
      for (const change of linked) {
        const index = change.frame.items.findIndex(item => item.groupId === change.groupId);
        change.frame.items = change.frame.items.filter(item => item.groupId !== change.groupId);
        change.frame.items.splice(index, 0, ...change.items);
      }
      selectedFrameId = frame.id;
      selectedStoryId = selectedConnectionId = undefined;
      chooseItems(items);
    });
  },
});
byId('chart-tool').onclick = () => { drawing.cancel(); charts.open(); };
byId('topics-tool').onclick = setupTopics({
  getDeck: () => deck, getStopId: () => activeStop()?.id, notify,
  insertTopic(build) {
    drawing.cancel();
    setTool('select');
    let stop;
    mutate(() => {
      stop = build(deck);
      selectedStoryId = stop.id;
      selectedFrameId = stop.target.frameId;
      selectedItemId = selectedConnectionId = undefined;
      collapsedSections.clear();
    });
    const view = viewForStop(deck, stop);
    if (view) focusFrame(view.rect, view.maxScale);
  },
});
function placeIllustration(art) {
  if (editorViews.previewing) return notify(t('Choose a slide or switch to Map to add content.'));
  drawing.cancel();
  setTool('select');
  const frame = selectedFrame();
  const free = !frame || frame.free;
  const scale = free ? Math.min(1, viewport.clientWidth * .78 / art.w,
    viewport.clientHeight * .74 / art.h) / camera.scale :
    Math.min(frame.w * .8 / art.w, frame.h * .76 / art.h);
  const x = (free ? insertionPoint?.x ?? (viewport.clientWidth / 2 - camera.x) / camera.scale :
    frame.w / 2) - art.w * scale / 2;
  const y = (free ? insertionPoint?.y ?? (viewport.clientHeight / 2 - camera.y) / camera.scale :
    frame.h / 2) - art.h * scale / 2;
  const groupId = art.items && makeId('diagram');
  const items = (art.items ?? [art]).map(piece => newItem(piece.type, {
    ...piece, groupId, x:x + (piece.x ?? 0) * scale, y:y + (piece.y ?? 0) * scale,
    w:piece.w * scale, h:piece.h * scale, fontSize:piece.fontSize && piece.fontSize * scale,
  }));
  insertionPoint = undefined;
  mutate(() => {
    const layer = free ? ensureCanvas() : frame;
    layer.items.push(...items);
    selectedFrameId = layer.id;
    selectedConnectionId = selectedStoryId = undefined;
    chooseItems(items);
  });
  revealInspector();
  inspector.scrollTop = 0;
  if (!free && !editorViews.slides) focusFrame(frame, 1);
}

const zoom = !demo && setupZoom({
  getDeck: () => deck, current: () => selectedStoryId, createProject: replaceDeck, place:placeIllustration,
  renderFrame:previewFrame, itemMarkup, renderConnections, inspector, actionButton, mutate, notify, showTemplates,
  saveScenes(next, id) {
    frameSet.clear();
    mutate(() => {
      deck = next;
      selectedStoryId = id;
      selectedFrameId = deck.frames[0].id;
      selectedConnectionId = selectedItemId = undefined;
      inspectorTab = 'stop';
    });
    const view = viewForStop(deck, selectedStory());
    if (!editorViews.slides) focusFrame(view.rect, view.maxScale);
  },
});
if (!demo) byId('story-scenes').onclick = zoom.scenes;
let openTemplates;
async function showTemplates(name) {
  openMenu(false);
  drawing.cancel();
  try {
    const { setupTemplates } = await import('./ui/templates.js');
    openTemplates ??= setupTemplates({ createProject: replaceDeck, startZoom: () => zoom.start(), notify, itemMarkup, renderConnections, renderFrame:previewFrame,
      startDrawing() { drawing.open('draw'); fitCanvas(); } });
    openTemplates(name);
  } catch (error) {
    notify((t('Could not open templates.') + ' ') + error.message);
  }
}
if (!demo) byId('templates').onclick = () => showTemplates();
byId('media-tool').onclick = setupMedia({ addItem, addPages: insertPages, notify, getDeck: () => deck });
byId('snap-tool').onclick = () => {
  snapping = !snapping;
  byId('snap-tool').setAttribute('aria-pressed', String(snapping));
  notify(snapping ? t('Alignment guides on · hold Alt to bypass') : t('Alignment guides off'));
};

viewport.tabIndex = 0;
viewport.addEventListener('wheel', (event) => {
  event.preventDefault();
  // Keep the coordinate system fixed for both frame and object edits.
  if (drag && !drag.pan) return;
  const { left, top } = viewport.getBoundingClientRect();
  const delta = event.deltaY * (event.deltaMode ? 22 : 1);
  zoomTo(camera.scale * Math.exp(-delta * 0.0015), event.clientX - left, event.clientY - top);
}, { passive: false });

// Two fingers take over from a drag, keeping the canvas point under their midpoint fixed.
const fingers = new Map();
let pinch;
function movePinch(start, span) {
  camera = { ...start.camera, x: start.camera.x + span.x - start.x, y: start.camera.y + span.y - start.y };
  zoomTo(start.camera.scale * span.distance / start.distance, span.x, span.y);
}
function fingerSpan() {
  const [a, b] = fingers.values();
  const rect = viewport.getBoundingClientRect();
  return { x: (a.clientX + b.clientX) / 2 - rect.left, y: (a.clientY + b.clientY) / 2 - rect.top,
    distance: Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)) };
}
viewport.addEventListener('pointerdown', event => {
  if (event.pointerType !== 'touch' || drawing.active() || !['select', 'pan', 'multi'].includes(tool) ||
      event.target.closest('textarea,input,button')) return;
  fingers.set(event.pointerId, event);
  if (fingers.size < 2) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  viewport.setPointerCapture(event.pointerId);
  if (fingers.size === 2) {
    if (drag) finishDrag({ pointerId: drag.id, type: 'cancel' });
    lastBlankTap = lastTextTap = undefined;
    pinch = { ...fingerSpan(), camera: { ...camera } };
  }
}, true);
viewport.addEventListener('pointermove', event => {
  if (!fingers.has(event.pointerId)) return;
  fingers.set(event.pointerId, event);
  if (!pinch) return;
  event.stopImmediatePropagation();
  const span = fingerSpan();
  movePinch(pinch, span);
}, true);
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  viewport.addEventListener(type, event => {
    if (!fingers.delete(event.pointerId)) return;
    if (fingers.size < 2) pinch = undefined;
    else pinch = { ...fingerSpan(), camera: { ...camera } };
  }, true);
}

// Touch editing already commits on pointerup. A synthetic click can hit a toolbar
// that has moved under the finger when opening the mobile inspector.
viewport.addEventListener('touchend', event => {
  if (event.cancelable && !event.target.closest('input,textarea,button')) event.preventDefault();
}, { passive: false });
viewport.addEventListener('contextmenu', event => event.preventDefault());
viewport.addEventListener('pointerdown', (event) => {
  if (drag || event.defaultPrevented || ![0, 1, 2].includes(event.button)) return;
  event.preventDefault();
  const frameId = event.target.closest('.frame')?.dataset.frameId;
  const connectionId = event.target.closest('[data-connection-id]')?.dataset.connectionId;
  const controls = event.target.closest('.transform-controls');
  const grip = event.target.matches('.diagram-grip');
  const itemId = controls || grip ? selectedItemId : event.target.closest('[data-item-id]')?.dataset.itemId;
  const rotating = Boolean(event.target.closest('[data-rotate]'));
  const resize = Boolean(event.target.closest('[data-resize]'));
  const bending = Boolean(event.target.closest('[data-bend]'));
  const quick = tool === 'select' && !spaceHeld && !drawing.active() && !controls && !resize &&
    !bending && !connectionId && (event.button === 2 || event.pointerType === 'touch')
    ? { frameId, itemId, start: event.timeStamp } : undefined;
  const hand = tool === 'pan' || spaceHeld || event.button !== 0;
  const pan = hand || (!frameId && !bending);
  viewport.focus({ preventScroll: true });
  if (!frameId && editorViews.slides && !hand && (tool === 'multi' || event.shiftKey)) return;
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
    if (connectionId === selectedConnectionId && event.target.closest('.connection-grip')) {
      const connection = selectedConnection();
      const from = deck.frames.find(f => f.id === connection.from);
      const to = deck.frames.find(f => f.id === connection.to);
      const {normal, length} = connectionRoute(from, to, connection.bend);
      drag = { id:event.pointerId, startX:event.clientX, startY:event.clientY, connection, normal,
        length, moving:[], bend:connection.bend ?? 0 };
      viewport.setPointerCapture(event.pointerId);
    } else selectConnection(connectionId);
    return;
  }
  if (tool === 'path' && !pan && !bending) {
    choosePathFrame(frameId);
    return;
  }
  const frameMember = !pan && !itemId && !bending && !resize && frameSet.has(frameId);
  if (!hand && !itemId && !bending && !resize && ((tool === 'multi' && !frameMember) ||
      (event.shiftKey && ['multi', 'select'].includes(tool)))) {
    drag = {
      id: event.pointerId, marquee: true, origin: worldPoint(event),
      frameId, layer: deck.frames.find(f => f.id === frameId) || freeLayer(), append: event.shiftKey,
      startX: event.clientX, startY: event.clientY,
    };
    viewport.setPointerCapture(event.pointerId);
    return;
  }
  const layer = deck.frames.find(f => f.id === frameId);
  const extend = !pan && !bending && !controls && itemId && frameId === selectedFrameId &&
    (event.shiftKey || tool === 'multi');
  const individual = itemId && !controls && !grip && (event.altKey || (lastTextTap?.id === itemId && event.timeStamp - lastTextTap.time < 400));
  const targets = layer && itemId ? groupMembers(layer, itemId, individual) : [];
  const member = !pan && !bending && selectedIds.has(itemId);
  if (!pan && !bending && !controls && itemId && targets.length && (!member || individual && !extend)) {
    const next = extend ? [...new Set([...selection(), ...targets])] : targets;
    selectedFrameId = frameId;
    selectedStoryId = selectedConnectionId = undefined;
    chooseItems(next);
    selectedItemId = itemId;
    render();
  } else if (!frameMember && !member && !pan && !bending && (frameId !== selectedFrameId || itemId !== selectedItemId ||
      selectedStoryId || selectedConnectionId)) {
    setSelection(frameId, itemId);
  }
  const target = pan ? camera : bending ? activeStop() : selectedItem() ?? selectedFrame();
  if (!target) return;
  const moving = !pan && !bending && itemId ? selection().filter(item => !item.locked)
    .map(item => ({ item, x: item.x, y: item.y })) : [];
  drag = {
    blank: pan && !hand && tool === 'select' && !connectionId && !editorViews.slides,
    single: member && !extend && !controls && selectedIds.size > 1 && targets.length !== selectedIds.size ? targets : undefined,
    quick: editorViews.slides && !frameId ? undefined : quick, copyDrag: !pan && !controls && !resize && moving.length && !moving.some(({item}) => item.locked) &&
      moving.length === selection().length && (event.ctrlKey || event.metaKey),
    heading: !pan && !itemId && !controls && !resize && tool === 'select'
      ? event.target.closest('[data-heading]')?.dataset.heading : undefined,
    moving, toggle: extend && member ? targets : undefined, rotating, itemId: grip ? undefined : itemId,
    blocked: !pan && !bending && ((editorViews.slides && !itemId) || selectedFrame()?.items.find(item => item.id === itemId)?.locked),
    id: event.pointerId, pointerType: event.pointerType, pan, resize, target, moved: false,
    startX: event.clientX, startY: event.clientY,
    x: target.x, y: target.y, w: target.w, h: target.h,
  };
  if (!pan && !bending && !drag.blocked) {
    const entries = moving.map(entry => entry.item);
    if (frameMember) {
      drag.frames = frameSelection();
      drag.origins = drag.frames.map(({ x, y }) => ({ x, y }));
      drag.bounds = frameBounds(drag.frames);
      drag.targets = snapTargets(deck, layer, []).filter(frame => !frameSet.has(frame.id));
      drag.tappedFrame = frameId;
    } else if (controls) drag.transform = beginTransform(entries, worldPoint(event), layer);
    else if (!resize && layer) {
      drag.bounds = entries.length ? boundsForFrames(entries) : visualBox(layer);
      if (entries.length) {
        drag.bounds.x += layer.x;
        drag.bounds.y += layer.y;
      }
      drag.targets = snapTargets(editorViews.slides ? { frames: [layer] } : deck, layer, entries);
    }
  }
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
  if (drag.marquee) {
    const end = worldPoint(event);
    const x = Math.min(drag.origin.x, end.x), y = Math.min(drag.origin.y, end.y);
    const w = Math.abs(end.x - drag.origin.x), h = Math.abs(end.y - drag.origin.y);
    drag.rect = { x, y, w, h };
    const outline = world.querySelector('.marquee') || document.createElement('span');
    outline.className = 'marquee';
    outline.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px;border-width:${1.5 / camera.scale}px`;
    if (!outline.isConnected) world.append(outline);
    return;
  }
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
  if (!drag.moved && !drag.pan) {
    drag.before = structuredClone(deck);
    if (drag.copyDrag) {
      const original = drag.moving.map(entry => entry.item);
      const copies = duplicateItems(original);
      drag.originalIds = original.map(item => item.id);
      selectedFrame().items.push(...copies);
      chooseItems(copies);
      drag.moving = copies.map(item => ({ item, x: item.x, y: item.y }));
      drag.targets = snapTargets(deck, selectedFrame(), copies);
    }
  }
  drag.moved = true;
  if (drag.pan) {
    insertionPoint = undefined;
    camera.x = drag.x + dx;
    camera.y = drag.y + dy;
    showContext = false;
    updateCamera();
    return;
  }
  if (drag.normal) {
    const displacement = (dx * drag.normal.x + dy * drag.normal.y) / camera.scale;
    if (drag.connection) {
      const bend = Math.round(clamp(drag.bend + displacement * 100 / drag.length, -100, 100));
      if (bend) drag.connection.bend = bend;
      else delete drag.connection.bend;
      if (byId('connection-bend')) byId('connection-bend').value = bend;
    } else drag.target.transition.bend = Math.round(clamp(drag.bend + displacement, -2000, 2000));
  } else {
    applyGeometry(event);
    if (drag.moving.length && !drag.transform &&
        paintTranslation(selectedFrame(), drag.moving.map(entry => entry.item))) return;
  }
  renderWorld(world, true);
});

// Preview and release both use the same pointerdown geometry. This also
// handles a release that arrives ahead of the final pointermove.
function applyGeometry(event) {
  drag.lastX = event.clientX;
  drag.lastY = event.clientY;
  if (drag.transform) {
    if (drag.rotating) drag.transform.turn(worldPoint(event), event.shiftKey);
    else drag.transform.resize(worldPoint(event), event.shiftKey);
    return;
  }
  const dx = event.clientX - drag.startX;
  const dy = event.clientY - drag.startY;
  if (drag.resize) {
    const item = selectedItem();
    const frame = selectedFrame();
    drag.target.w = Math.round(clamp(drag.w + dx / camera.scale, item ? 1 : 48,
      item && !frame.free ? Math.max(1, frame.w - item.x) : 100000));
    drag.target.h = Math.round(clamp(drag.h + dy / camera.scale, item ? 1 : 48,
      item && !frame.free ? Math.max(1, frame.h - item.y) : 100000));
    return;
  }
  const x = Math.round(dx / camera.scale), y = Math.round(dy / camera.scale);
  const offset = drag.targets && snapping && !event.altKey
    ? snapMove(drag.bounds, drag.targets, x, y, camera.scale)
    : { dx: x, dy: y, guides: [] };
  drag.guides = offset.guides;
  if (drag.frames) {
    moveFrames(drag.frames, offset.dx, offset.dy, drag.origins);
  } else if (drag.moving.length) {
    for (const entry of drag.moving) {
      entry.item.x = entry.x + offset.dx;
      entry.item.y = entry.y + offset.dy;
    }
  } else {
    drag.target.x = clamp(drag.x + offset.dx, -10000000, 10000000);
    drag.target.y = clamp(drag.y + offset.dy, -10000000, 10000000);
  }
}

function finishDrag(event) {
  if (event.pointerId !== drag?.id) return;
  if (drag.marquee) {
    const { layer, rect, append, frameId, startX, startY } = drag;
    drag = undefined;
    world.querySelector('.marquee')?.remove();
    if (event.type !== 'pointerup') return;
    if (Math.hypot(event.clientX - startX, event.clientY - startY) < 4) {
      if (frameId && layer && !layer.free) toggleFrame(frameId);
      else if (!append) setSelection();
      return;
    }
    if (!rect) return;
    if (!frameId) {
      const covered = regularFrames().filter(frame => frame.x >= rect.x && frame.y >= rect.y &&
        frame.x + frame.w <= rect.x + rect.w && frame.y + frame.h <= rect.y + rect.h);
      if (covered.length) {
        const ids = append ? new Set(frameSet) : new Set();
        if (append && selectedFrame() && !selectedFrame().free && (!selectedItemId || selectedHeading())) ids.add(selectedFrameId);
        covered.forEach(frame => ids.add(frame.id));
        chooseFrames([...ids]);
        render();
        return;
      }
    }
    if (!layer) return;
    const items = new Set(append && selectedFrameId === layer.id ? selection() : []);
    for (const item of layer.items) {
      const { x, y, w, h } = visualBox(item);
      if (layer.x + x >= rect.x && layer.y + y >= rect.y &&
          layer.x + x + w <= rect.x + rect.w && layer.y + y + h <= rect.y + rect.h) {
        groupMembers(layer, item.id).forEach(entry => items.add(entry));
      }
    }
    selectedFrameId = layer.id;
    selectedConnectionId = selectedStoryId = undefined;
    chooseItems([...items]);
    render();
    return;
  }
  if (drag.region) {
    if (regionDraft && event.type !== 'pointerup') regionDraft.rect = drag.previous;
    drag = undefined;
    render();
    return;
  }
  if (drag.quick && !drag.moved && event.type === 'pointerup' &&
      (event.button === 2 || event.pointerType === 'touch' && event.timeStamp - drag.quick.start >= 520) &&
      Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < 6) {
    const target = drag.quick;
    drag = lastBlankTap = lastTextTap = undefined;
    quickActions(event.clientX, event.clientY, target);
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
  const text = event.type === 'pointerup' && !drag.moved && !drag.pan && !drag.resize && !drag.rotating && !drag.normal
    ? selectedFrame()?.items.find(item => item.id === drag.itemId) : undefined;
  const heading = drag.heading;
  if (heading && !drag.moved && !drag.tappedFrame && event.type === 'pointerup') {
    const frame = selectedFrame();
    const twice = lastHeadingTap && lastHeadingTap.frame === frame && lastHeadingTap.field === heading &&
      event.timeStamp - lastHeadingTap.time < 430 &&
      Math.hypot(event.clientX - lastHeadingTap.x, event.clientY - lastHeadingTap.y) < 22;
    lastHeadingTap = twice ? undefined :
      { frame, field: heading, time: event.timeStamp, x: event.clientX, y: event.clientY };
    drag = lastTextTap = undefined;
    setSelection(frame.id, headingObjects(frame).find(h => h.field === heading).id);
    if (twice) editSelectedHeading();
    return;
  } else lastHeadingTap = undefined;
  if (drag.tappedFrame && !drag.moved && event.type === 'pointerup') {
    const id = drag.tappedFrame;
    drag = undefined;
    if (tool === 'multi') toggleFrame(id);
    else setSelection(id);
    return;
  }
  if (drag.single && !drag.moved && event.type === 'pointerup') {
    chooseItems(drag.single);
    drag = undefined;
    render();
    return;
  }
  if (drag.toggle && !drag.moved && event.type === 'pointerup') {
    chooseItems(selection().filter(item => !drag.toggle.includes(item)));
    drag = undefined;
    render();
    return;
  }
  if (!drag.pan && drag.moved) {
    const mouseEdit = drag.pointerType === 'mouse' && !drag.normal;
    // Capture loss and pointercancel can carry unrelated coordinates. Keep
    // the last visible mouse edit. Escape and pinch explicitly send 'cancel'.
    const interrupted = event.type === 'lostpointercapture' || event.type === 'pointercancel';
    if (event.type === 'pointerup' || (mouseEdit && interrupted)) {
      if (mouseEdit && !interrupted && (event.clientX !== drag.lastX || event.clientY !== drag.lastY)) {
        applyGeometry(event);
      }
      if (drag.moving.length && !drag.transform) finishPlacement(drag.moving);
      history.record(drag.before);
      persist();
    } else {
      deck = drag.before;
      if (drag.originalIds) chooseItems(selectedFrame().items.filter(item => drag.originalIds.includes(item.id)));
    }
    drag = undefined;
    render();
  }
  drag = undefined;
  if (!['text', 'image'].includes(text?.type)) {
    lastTextTap = undefined;
    return;
  }
  if (lastTextTap?.id === text.id && event.timeStamp - lastTextTap.time < 400) {
    lastTextTap = undefined;
    if (text.type === 'image') changePhoto(text);
    else editSelectedText();
  } else {
    lastTextTap = { id: text.id, time: event.timeStamp };
  }
}
viewport.addEventListener('pointerup', finishDrag);
viewport.addEventListener('pointercancel', finishDrag);
viewport.addEventListener('lostpointercapture', finishDrag);

function revealInspector() {
  if (!panelVisible('inspector')) togglePanel('inspector');
}

function editSelectedText() {
  const groupId = selectedItem()?.groupId;
  if (groupId?.startsWith('chart-')) return charts.open(selectedFrame(), groupId);
  if (selectedFrame()?.free && selectedItem()) return editCanvasText(selectedItem());
  if (!byId('item-text')) return;
  revealInspector();
  if (compactPanels.matches) focusFrame(selectedFrame(), 1);
  focusTextField();
}

byId('present').onclick = () => startPresentation();
byId('resume-show').onclick = byId('resume-menu').onclick = resumeShow;
byId('open-help').onclick = (event) => {
  if (portable) {
    event.preventDefault();
    const map = JSON.parse(document.querySelector('script[type="importmap"]').textContent);
    const imports = Object.fromEntries(Object.entries(map.imports).filter(([key]) => key.startsWith('orbit/i18n/')));
    const page = byId('portable-help').content.textContent.replace('<!--portable-head-->', () =>
      byId('portable-styles').outerHTML + '<script type="importmap">' + JSON.stringify({ imports }) + '</script>');
    const url = URL.createObjectURL(new Blob([page], { type: 'text/html' }));
    window.open(url + '#lang=' + language, '_blank');
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    return;
  }
  event.currentTarget.target = byId('save-status').classList.contains('save-error') ? '_blank' : '_self';
  if (pendingSave && event.currentTarget.target === '_self' && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
    event.preventDefault();
    const href = event.currentTarget.href;
    const number = saveNumber;
    pendingSave.then(ok => {
      if (ok && number === saveNumber) location.assign(href);
    });
  }
};
byId('exit-presentation').onclick = () => presentation.close();
presentation.addEventListener('close', () => {
  presentationWorld.querySelectorAll('audio,video').forEach(player => player.pause());
  presenterTools.reset(false);
  syncMedia(presentationWorld, null);
  presentationWorld.replaceChildren();
  presentationViewport.querySelector('.canvas-surface')?.remove();
  pace.end();
  clearInterval(audienceTimer);
  audienceWindow?.close();
  localPort?.close();
  if (audienceURL) URL.revokeObjectURL(audienceURL);
  audienceURL = localPort = undefined;
  audienceWindow = session = undefined;
  byId('audience-status').textContent = '';
  byId('presenter-panel').hidden = true;
  byId('presenter-toggle').setAttribute('aria-expanded', 'false');
  cameraAnimation?.cancel();
});
reducedMotion.addEventListener('change', () => {
  if (!presentation.open || !reducedMotion.matches) return;
  cameraAnimation?.cancel();
  syncPresentationEffects();
});
const pace = setupPace({ panel: byId('presenter-panel'), elapsed: byId('elapsed') });
setupStageFocus(presentation);
const journey = setupNavigator(presentation, () => ({
  steps: presentationSteps, index: presentationIndex, cursor: effectCursor, details: deck.frames,
  detailId: temporaryFrame?.id, exploration: explore.state, exitExplore: explore.reset, routeId: deck.activeRouteId,
}), (index, cursor, { detail, exploration, returning }) => {
  movePresentation(index, { cursor, frame: detail, exploration, returning });
}, paintView, audienceSnapshot, rememberShow);
// Avoid deriving a public label from an object's potentially unrevealed text.
function publicStopTitle(stop) {
  const title = stop.target.type === 'object' && !stop.title ? t('Object') : storyTitle(stop);
  return title.replace(/\s+/g, ' ').trim() || t('Untitled stop');
}
const recordVisit = setupRecap({ panel: byId('presenter-panel'), stage: presentation });
const presenterTools = setupPresenterTools(presentation, state => {
  if (audienceWindow && !audienceWindow.closed) {
    sendAudience({ session, sequence: ++sequence, toolsOnly: true, presenter: state });
  }
});
const explore = setupPlaybackTools(presentation, () => navigatePresentation(1), () => navigatePresentation(-1),
  () => byId('next-frame').disabled, () => movePresentation(0), () => {
    if (audienceWindow && !audienceWindow.closed) {
      sendAudience({ session, sequence: ++sequence, motionOnly: true, explore: explore.state });
    }
  });
// Remember the presenter controls before the first slide or private note is loaded.
bindMarkup(presentation, { live: true, rendered: true });

// Keep the live route stable until the presenter exits. New stops then become one undoable edit.
const rehearsedViews = [];
if (!demo) {
  const capture = document.createElement('button');
  capture.id = 'capture-view';
  capture.title = t('Add this view to the story when you leave Present');
  capture.textContent = t('+ Save view');
  const dock = presentation.querySelector('.explore-dock');
  dock.lastElementChild.before(capture);
  const feedback = document.createElement('div');
  feedback.className = 'capture-feedback';
  feedback.setAttribute('role', 'status');
  dock.append(feedback);
  let timer;
  function show(message) {
    clearTimeout(timer);
    feedback.textContent = message;
    timer = setTimeout(() => { feedback.textContent = ''; }, 2500);
  }
  capture.onclick = () => {
    const center = explore.state;
    if (!center) return;
    const { clientWidth: width, clientHeight: height } = presentationViewport;
    const scale = new DOMMatrixReadOnly(presentationWorld.style.transform).a * center.zoom;
    // Invert the padding from fitView() for a custom camera region.
    const w = (width - 2 * Math.min(90, width * .12)) / scale;
    const h = (height - 2 * Math.min(90, height * .12)) / scale;
    const rect = { x: center.x - w / 2, y: center.y - h / 2, w, h };
    if (w > 1e5 || h > 1e5 || Math.abs(rect.x) > 1e7 || Math.abs(rect.y) > 1e7) {
      return show(t('Move closer to the canvas to save a view.'));
    }
    const after = presentationSteps[presentationIndex]?.id;
    const last = rehearsedViews.at(-1);
    if (last && last.after === after && Object.keys(rect).every(key => Math.abs(last.rect[key] - rect[key]) < .001)) {
      return show(t('Already saved. Move or zoom for a new view.'));
    }
    rehearsedViews.push({ after, rect });
    show((t('View') + ' ') + rehearsedViews.length + ' saved · Added to path on exit');
  };
  presentation.addEventListener('close', () => {
    clearTimeout(timer);
    feedback.textContent = '';
    if (!rehearsedViews.length) return;
    const views = rehearsedViews.splice(0);
    mutate(() => {
      // Insert in reverse so multiple views after the same stop retain capture order.
      for (let i = views.length - 1; i >= 0; i--) {
        const { after, rect } = views[i];
        const anchor = after && storyEntry(after);
        const title = (t('Saved view') + ' ') + (i + 1);
        const stop = newStop({ type: 'region', fit: true, rect }, { title });
        if (anchor) {
          anchor.siblings.splice(anchor.index + 1, 0, stop);
          anchor.ancestors.forEach(id => collapsedSections.delete(id));
        } else deck.story.unshift(stop);
        selectedStoryId = stop.id;
      }
      selectedItemId = selectedConnectionId = undefined;
      inspectorTab = 'stop';
    });
    notify(views.length + (views.length === 1 ? (' ' + t('view added')) : (' ' + t('views added'))) + (' ' + t('to the story. Undo to remove.')));
  });
}

byId('previous-frame').onclick = () => navigatePresentation(-1);
byId('next-frame').onclick = () => navigatePresentation(1);
byId('skip-effects').onclick = () => {
  if (presenterTools.state?.mode === 'blank') return;
  if (presentationIndex < presentationSteps.length - 1) movePresentation(presentationIndex + 1);
  else {
    effectCursor = presentationTimeline.cues.length;
    syncPresentationEffects();
  }
};
byId('presentation-overview').onclick = () => journey.jump(-1);
byId('presentation-path').onclick = () => {
  const hidden = presentation.classList.toggle('hide-story-path');
  byId('presentation-path').setAttribute('aria-pressed', String(!hidden));
  syncAudience();
};
presentationViewport.addEventListener('click', (event) => {
  if (presenterTools.state?.mode === 'blank') return;
  if (event.target.closest('audio,video')) return;
  const link = event.target.closest('[data-link],[data-jump-id]');
  if (link?.dataset.link) {
    const url = webLink(link.dataset.link);
    if (url) window.open(url, '_blank', 'noopener,noreferrer');
    return;
  }
  if (link?.dataset.jumpId) {
    const target = presentationSteps.findIndex(step => step.id === link.dataset.jumpId);
    if (target >= 0 && (temporaryFrame || target !== presentationIndex)) {
      return journey.jump(target, 0, { fromMap: true });
    }
  }
  const card = event.target.closest('.frame:not(.free-layer)');
  const frameId = card?.querySelector('.frame-jump:not(:disabled)') && card.dataset.frameId;
  if (!frameId) {
    navigatePresentation(1);
    return;
  }
  const index = presentationSteps.findIndex(({ target }) => target.type === 'frame' && target.frameId === frameId);
  if (index >= 0) journey.jump(index, 0, { fromMap: true });
  else journey.jump(presentationIndex, 0, { fromMap: true, detail: deck.frames.find(({ id }) => id === frameId) });
});

document.addEventListener('click', (event) => {
  if (demo) return;
  if (!event.target.closest('.project-menu')) openMenu(false);
});
document.addEventListener('keydown', (event) => {
  if (event.isComposing || event.keyCode === 229) return;
  if (demo || document.querySelector('dialog[open]:not(#presentation)')) return;
  if (event.target.closest('audio,video,input,select,textarea,[contenteditable]') && presentation.open) return;
  if (presentation.open) {
    if (event.key === 'Enter' && event.target.matches('[role="link"]')) return event.target.click();
    if (event.key === 'ArrowRight' || event.key === 'PageDown' ||
        (event.code === 'Space' && !event.target.closest('button'))) navigatePresentation(1);
    else if (event.key === 'ArrowLeft' || event.key === 'PageUp') navigatePresentation(-1);
    else if (event.key.toLowerCase() === 'o') journey.jump(-1);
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
    if (frameSet.size || selectedIds.size > 1 || selectedHeading()) setSelection(selectedFrameId);
    openMenu(false);
    if (tool === 'path' || tool === 'region' || picking()) setTool('select');
  }
  if (event.target.closest('input, textarea, select, [contenteditable]')) return;
  const key = event.key.toLowerCase();
  const modifier = event.ctrlKey || event.metaKey;
  if (selectedHeading() && key === 'enter' && event.target === viewport && !modifier && !event.altKey) {
    event.preventDefault();
    return editSelectedHeading();
  }
  if (!event.altKey && ((modifier && key === 'k') || (!modifier && key === '/'))) {
    event.preventDefault();
    if (!event.repeat) findTools();
    return;
  }
  if (event.key === 'ContextMenu' || (event.shiftKey && key === 'f10')) {
    event.preventDefault();
    const rect = (world.querySelector('.frame-item.selected') || world.querySelector('.frame.selected') || viewport)
      .getBoundingClientRect();
    quickActions(rect.left + rect.width / 2, rect.top + rect.height / 2);
    return;
  }
  if (key === 'delete' && event.target.closest('#layers-view')) {
    event.preventDefault();
    if (event.repeat || modifier || event.altKey) return;
    const row = event.target.closest('.layer-row');
    const active = event.target.closest('.layer-pick[aria-pressed=true]');
    // Arrow keys only browse the list. Never delete an earlier canvas,
    // grouped frame, story or connector selection from an unrelated row.
    const same = active && !selectedStoryId && !selectedConnectionId && !frameSet.size &&
      selectedFrameId === row.dataset.frameId && (row.dataset.itemId
        ? selectedIds.has(row.dataset.itemId) && selectedItem() : !selectedItem());
    if (!same) return notify(t('Press Enter on a layer to select it before deleting.'));
    const selector = '#layers-list .layer-row';
    const index = [...document.querySelectorAll(selector)].indexOf(row);
    deleteSelection();
    const next = document.querySelectorAll(selector);
    ((next[index] || next[index-1])?.querySelector('.layer-pick') || byId('layers-search')).focus();
    return;
  }
  const focusedRow = event.target.closest('#story-list .story-row');
  if (focusedRow && !modifier && !event.altKey && key === 'delete') {
    event.preventDefault();
    if (event.repeat || !storyEntry(focusedRow.dataset.id)) return;
    // The first stop also opens its frame inspector. Delete in the path must
    // remove only the visit, even when the frame has multiple visits.
    const rows = [...storyList.querySelectorAll('.story-row')];
    const index = rows.indexOf(focusedRow);
    selectedStoryId = focusedRow.dataset.id;
    selectedConnectionId = undefined;
    deleteSelection();
    const next = storyList.querySelectorAll('.story-row');
    const neighbor = next[index] || next[index - 1];
    if (neighbor) restoreStoryFocus(neighbor.dataset.id);
    return;
  }
  if (modifier && key === 'g' && selectedItem()) {
    event.preventDefault();
    const items = selection();
    if (items.every(item => !item.locked) && (items.length > 1 || event.shiftKey)) {
      mutate(() => groupSelection(selectedFrame(), items, event.shiftKey));
    }
    return;
  }
  if (modifier && key === 'a' && selectedFrame()?.items.length && !editorViews.previewing) {
    event.preventDefault();
    selectedStoryId = selectedConnectionId = undefined;
    chooseItems(selectedFrame().items);
    render();
    return;
  }
  if (!modifier && !event.altKey && (selectedItem() || frameSet.size) && ['arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) {
    event.preventDefault();
    const items = selection().filter(item => !item.locked);
    const step = event.shiftKey ? 10 : 1;
    const dx = (Number(key === 'arrowright') - Number(key === 'arrowleft')) * step;
    const dy = (Number(key === 'arrowdown') - Number(key === 'arrowup')) * step;
    if (frameSet.size) mutate(() => moveFrames(frameSelection(), dx, dy));
    else if (items.length) mutate(() => {
      for (const item of items) { item.x += dx; item.y += dy; }
      // Allow artwork to bleed over the edge while nudging. Once a center
      // crosses the border, transfer the selection before its targets disappear.
      const source = selectedFrame();
      if (source.free || items.some(({ x, y, w, h }) => x + w / 2 < 0 || y + h / 2 < 0 ||
          x + w / 2 > source.w || y + h / 2 > source.h)) {
        finishPlacement(items.map(item => ({ item })));
      }
    }, true, { translation: { frame: selectedFrame(), items } });
    return;
  }
  if (modifier && !event.altKey && (key === 'z' || (key === 'y' && !event.shiftKey))) {
    event.preventDefault();
    stepHistory(event.shiftKey || key === 'y' ? 'redo' : 'undo');
    return;
  }
  if (modifier && key === 'd' && frameSet.size) {
    event.preventDefault();
    duplicateFrameSet();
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
    b: showBoard, l: openLayers, d: () => drawing.open('draw'), s: () => drawing.open('shapes'),
    v: () => { drawing.cancel(); setTool('select'); }, h: () => setTool('pan'), f: addFrame,
    t: () => addItem('text'), p: event.shiftKey ? resumeShow : startPresentation, '0': fitCanvas, delete: deleteSelection,
    ' ': () => { spaceHeld = true; setTool(tool); },
  };
  if (Object.hasOwn(shortcuts, key) && !(key === ' ' && event.target.closest('button'))) {
    event.preventDefault();
    if (!event.repeat) shortcuts[key]();
  }
});
function releaseSpace() {
  if (demo || !spaceHeld) return;
  spaceHeld = false;
  viewport.classList.toggle('pan-mode', tool === 'pan');
}
document.addEventListener('keyup', (event) => {
  if (event.code === 'Space') releaseSpace();
});
window.addEventListener('blur', releaseSpace);

new ResizeObserver(() => {
  if (demo || !viewport.clientWidth || !viewport.clientHeight) return;
  syncPanelButtons();
  if (showContext) fitCanvas();
  else if (cameraSize) {
    // Preserve the canvas point at the center when a panel opens, the pen
    // palette takes over or the device rotates between landscape and portrait.
    camera.x += (viewport.clientWidth - cameraSize.width) / 2;
    camera.y += (viewport.clientHeight - cameraSize.height) / 2;
    updateCamera();
  } else renderMinimap();
}).observe(viewport);
new ResizeObserver(() => {
  if (presentation.open && (presentedSize[0] !== presentationViewport.clientWidth ||
      presentedSize[1] !== presentationViewport.clientHeight)) {
    movePresentation(presentationIndex, { frame: temporaryFrame, resize: true, cursor: effectCursor });
  }
}).observe(presentationViewport);

byId('history-open').onclick = () => {
  openMenu(false);
  if (library) openVersions({ api: library.versions, notify, icon });
};
byId('open-library').onclick = () => { openMenu(false); library.open(); };
if (demo) {
  const { starterDeck } = await import('./ui/templates.js');
  deck = starterDeck(demoName);
  startReader(audienceSnapshot());
} else {
  setupStyles({ getDeck: () => deck, apply: operation => mutate(operation), closeMenu: () => openMenu(false), notify });
  if (!savedDeck.error) {
    document.body.inert = true;
    try {
      library = await setupLibrary({
        initialDeck: deck, fallbackId, replaceLocal: loadProject, notify, download: downloadFile,
        onDelete: bookmarks.forget,
        onError(message, name) {
          const reason = name === 'QuotaExceededError' ? 'Storage full'
            : name === 'TabConflictError' ? 'Tab conflict' : 'Autosave paused';
          saveStatus(reason === 'Autosave paused' ? reason : reason + ' · Autosave paused', true);
          byId('save-status').title = message;
          notify(message);
        },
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
  byId('history-open').hidden = !library;
  // The library seeds the example under a write lock. Only its first tab
  // offers a trial. Never replace a returning user's project or a deep link.
  const welcome = byId('welcome');
  if (library?.firstProject && !savedDeck.deck && !location.search && !location.hash) {
    welcome.hidden = false;
    byId('welcome-tour').onclick = () => showTemplates('mind-map');
    byId('welcome-blank').onclick = () => {
      const blank = blankPresentation();
      const frame = newFrame({ w: 960, h: 540, title: '' });
      blank.frames.push(frame);
      blank.story.push(newStop({ type: 'frame', frameId: frame.id }, { automatic: true }));
      replaceDeck(blank);
    };
    const formats = byId('welcome-formats');
    byId('welcome-import').onclick = () => formats.showModal();
    byId('welcome-orbit').onclick = () => {
      formats.close();
      byId('import-file').click();
    };
    byId('welcome-pptx').onclick = () => {
      formats.close();
      byId('welcome-file').click();
    };
    const outline = byId('paste-outline');
    if (outline) {
      byId('welcome-outline').hidden = false;
      byId('welcome-outline').onclick = () => outline.dispatchEvent(new CustomEvent('click', { detail: { fresh: true } }));
    }
    byId('welcome-dismiss').onclick = () => {
      welcome.hidden = true;
      byId('deck-name').focus();
    };
  }
  persist(deck, undefined, true);
  render();
  focusProject();
  if (library?.hasFallback && !location.search && !location.hash) library.open();
  if (!savedDeck.error) {
    const url = new URL(location.href);
    const template = url.searchParams.get('template');
    if (template) {
      // Preview only. The visitor chooses whether to create a project.
      await showTemplates(template);
      if (!portable) {
        url.searchParams.delete('template');
        window.history.replaceState(window.history.state, '', url);
      }
    } else if (url.searchParams.get('tool') === 'feature-map') {
      byId('open-feature-map').click();
    } else if (url.searchParams.get('tool') === 'draw') {
      drawing.open('draw');
      fitCanvas();
    }
  }
}
if (!demo) {
  byId('deck-name').disabled = false;
  byId('file-toggle').disabled = false;
}
if (savedDeck.error) notify('Autosave is paused. Open the project menu to download or back up the stored deck.');

offline.start();
