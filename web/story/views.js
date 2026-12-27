import { t } from '../i18n/index.js';
import { storySteps, viewForStop } from '../core/story.js';
import { paintView } from '../present/playback.js';

// Only a frame-only route starts in Slides. The transparent carrier of free
// objects is a frame in the file format, but never an editable slide.
export function initialEditorView(deck) {
  if (!deck.frames.length || deck.frames.some(frame => frame.free)) return 'map';
  const steps = storySteps(deck);
  const ids = new Set(deck.frames.map(frame => frame.id));
  const frameVisit = stop => stop.target.type === 'frame' && ids.has(stop.target.frameId);
  if (!steps.length || !steps.every(frameVisit)) return 'map';
  return deck.routes?.some(route => route.story && !storySteps(route).every(frameVisit)) ? 'map' : 'slides';
}

// Keep only the view choice under the library's local project key. The
// document and undo stack stay in the editor, even with a text draft open.
export function setupEditorViews({ viewport, world, state, moveCamera, fit, showBoard, visit,
    addFrame, headings, preview, prepare, labels, focusTarget, changed }) {
  const el = id => document.getElementById(id);
  const panel = el('slide-preview');
  const screen = panel.querySelector('.board-screen');
  const first = el('slide-first');
  let slides = false, focus, mapCamera, slideCamera, project;
  const temporary = new Map();
  const key = id => 'orbit.editorView.' + id;
  const validView = value => value === 'map' || value === 'slides';
  function preference() {
    if (!project) return;
    if (temporary.has(project)) return temporary.get(project);
    try { return localStorage.getItem(key(project)); } catch { /* Storage is optional. */ }
  }
  function remember(view) {
    if (!project) return;
    try {
      localStorage.setItem(key(project),view);
      temporary.delete(project);
    } catch { temporary.set(project,view); }
  }
  function forget(id) {
    if (!id) return;
    temporary.delete(id);
    try { localStorage.removeItem(key(id)); } catch { /* Storage is optional. */ }
  }
  const snapshot = () => {
    const { camera, auto, frame, stop } = state();
    return { ...camera, auto, frameId: frame?.id, stopId: stop?.id,
      width: viewport.clientWidth, height: viewport.clientHeight };
  };
  function restore(saved) {
    if (!saved || saved.auto) return fit();
    const { deck, frame, stop } = state();
    const width = viewport.clientWidth, height = viewport.clientHeight;
    const scale = saved.scale;
    let x = saved.x + (width - saved.width) / 2;
    let y = saved.y + (height - saved.height) / 2;
    // Keep a manual zoom even if the user selected a different slide in the
    // other view. Only move a saved map when its new target is out of sight.
    const rect = stop ? viewForStop(deck, stop)?.rect : frame;
    const changed = saved.frameId !== frame?.id || saved.stopId !== stop?.id;
    if (rect && (slides ? saved.focus !== focus : changed && (
        x + (rect.x + rect.w) * scale < 0 || x + rect.x * scale > width ||
        y + (rect.y + rect.h) * scale < 0 || y + rect.y * scale > height))) {
      x = width / 2 - (rect.x + rect.w/2) * scale;
      y = height / 2 - (rect.y + rect.h/2) * scale;
    }
    moveCamera({ x, y, scale });
  }
  function fitScreen() {
    if (screen.firstElementChild) screen.firstElementChild.style.transform = 'scale(' + screen.clientWidth / 1280 + ')';
  }
  new ResizeObserver(fitScreen).observe(screen);
  function cameraPreview(stop, label, valid) {
    const caption = el('slide-preview-label');
    caption.textContent = valid ? t('Camera preview ·') + ' ' + label : label;
    screen.replaceChildren();
    if (!valid) return;
    // Use the player's framing and arrival cues. Keep players, remote requests
    // and cloned identifiers out of the editor, just as in Storyboard.
    const { view, surface, content } = preview(stop);
    const stage = document.createElement('div');
    stage.className = 'presentation hide-story-path';
    const template = document.createElement('template');
    template.innerHTML = '<div class="viewport">' + surface + '<div class="world">' + content + '</div></div>';
    template.content.querySelectorAll('audio,video,source,button').forEach(node => node.remove());
    template.content.querySelectorAll('img').forEach(node => {
      if (!node.getAttribute('src')?.startsWith('data:')) node.removeAttribute('src');
    });
    template.content.querySelectorAll('[id]').forEach(node => node.removeAttribute('id'));
    stage.append(template.content);
    screen.append(stage);
    paintView(stage, view, 0, 1280, 720);
    fitScreen();
  }
  function navigate(delta) {
    const { deck, stop } = state();
    const steps = storySteps(deck);
    const next = steps[steps.indexOf(stop) + delta];
    if (next) visit(next);
  }
  function sync() {
    if (!slides) return;
    const { deck, frame, item, stop, context } = state();
    const steps = storySteps(deck);
    const index = steps.indexOf(stop);
    el('slide-position').textContent = (index < 0 ? '–' : index + 1) + ' / ' + steps.length;
    el('slide-prev').disabled = index <= 0;
    el('slide-next').disabled = index === steps.length - 1;
    el('slide-stepper').hidden = !steps.length;
    const valid = !stop || viewForStop(deck, stop);
    const editing = frame && !frame.free && !context && (!stop ||
      (stop.target.type === 'frame' && valid && frame.id === stop.target.frameId));
    const text = editing && item?.type === 'text' && !item.locked;
    el('slide-type').hidden = !text;
    el('add-text').disabled = el('slide-headings').disabled = !editing;
    for (const key of ['italic', 'underline']) el('slide-' + key).setAttribute('aria-pressed', String(!!item?.[key]));
    const editable = !!editing;
    panel.hidden = editable;
    viewport.inert = !editable;
    if (!editing) {
      focus = undefined;
      const empty = !deck.frames.some(frame => !frame.free);
      first.hidden = !empty || !valid;
      const label = context || (stop ? valid ? t(labels[stop.target.type]) : t('Repair target') :
        empty ? t('Create your first slide or keep working on the canvas.') : t('Select a slide or edit on the canvas.'));
      cameraPreview(context ? undefined : stop, label, valid && deck.frames.length);
      return;
    }
    screen.replaceChildren();
    const signature = [frame.id,frame.x,frame.y,frame.w,frame.h].join('/');
    if (signature !== focus) {
      focus = signature;
      restore(slideCamera);
      slideCamera = undefined;
    }
  }
  function refreshLabels() {
    el('add-frame').title = slides ? t('New slide (F)') : t('Add frame (F)');
    el('add-frame').setAttribute('aria-label', slides ? t('New slide') : t('Frame'));
    el('add-frame').querySelector('span').textContent = slides ? t('Slide') : t('Frame');
    el('new-frame').querySelector('span').textContent = slides ? t('New slide') : t('Add frame');
    el('fit').title = slides ? t('Fit slide (0)') : t('Fit canvas (0)');
    el('fit').setAttribute('aria-label', slides ? t('Fit slide') : t('Fit canvas'));
  }
  function show(next) {
    slides = next;
    document.body.dataset.editorView = slides ? 'slides' : 'map';
    el('view-map').setAttribute('aria-pressed', String(!slides));
    el('view-slides').setAttribute('aria-pressed', String(slides));
    refreshLabels();
    changed();
    el('slide-tools').hidden = !slides;
    if (slides) {
      focus = undefined;
      const id = state().frame?.id;
      for (const node of world.querySelectorAll('.frame')) node.classList.toggle('slide-focus', node.dataset.frameId === id);
      sync();
    } else {
      el('add-text').disabled = false;
      viewport.inert = false;
      panel.hidden = el('slide-stepper').hidden = true;
      screen.replaceChildren();
      restore(mapCamera);
    }
  }
  function set(view, save = true) {
    if (!validView(view)) return false;
    const next = view === 'slides';
    if (slides !== next) {
      if (!prepare()) return false;
      if (slides && focus) slideCamera = { ...snapshot(), focus };
      if (!slides) mapCamera = snapshot();
      show(next);
    }
    if (save) remember(view);
    return true;
  }
  function reset() {
    // Never let a project change persist a synthetic switch to the canvas.
    project = focus = slideCamera = mapCamera = undefined;
    if (slides) show(false);
  }
  function open(id, preferred) {
    project = id;
    const explicit = validView(preferred);
    const view = explicit ? preferred : preference();
    return set(validView(view) ? view : initialEditorView(state().deck), explicit);
  }
  document.body.dataset.editorView = 'map';
  for (const name of ['map','slides']) {
    const button = el('view-' + name);
    button.onmousedown = e => {
      if (document.activeElement?.closest('#inspector-panel,#story-list,#viewport,#deck-name')) e.preventDefault();
    };
    button.onclick = () => set(name);
  }
  el('view-storyboard').onclick = event => {
    // Safari doesn't focus a button on pointer activation. Give the modal
    // a stable return target before it moves focus to the selected card.
    event.currentTarget.focus({ preventScroll: true });
    showBoard();
  };
  el('slide-edit-map').onclick = () => {
    const { deck, stop, context } = state();
    const target = !context && stop && viewForStop(deck, stop);
    if (!set('map')) return;
    if (target) focusTarget?.(target.rect,target.maxScale);
    el('view-map').focus({ preventScroll: true });
  };
  first.onclick = () => addFrame('blank');
  el('slide-layout').onchange = e => {
    const layout = e.target.value;
    e.target.selectedIndex = 0;
    addFrame(layout);
  };
  el('slide-prev').onclick = () => navigate(-1);
  el('slide-next').onclick = () => navigate(1);
  el('slide-headings').onclick = () => headings(state().frame);
  for (const key of ['italic','underline']) el('slide-' + key).onclick = () => el(key)?.click();
  for (const [name, delta] of [['smaller',-2],['larger',2]]) {
    el('slide-' + name).onclick = () => {
      const field = el('fontSize');
      if (!field) return;
      field.value = Math.max(6, Math.min(500, Number(field.value) + delta));
      field.dispatchEvent(new Event('change', { bubbles: true }));
    };
  }
  return {
    sync, open, reset, set, forget, refreshLabels,
    get slides() { return slides; },
    get previewing() { return slides && !panel.hidden; },
    map() { return !slides || set('map'); },
  };
}
