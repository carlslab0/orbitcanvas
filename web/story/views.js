import { t } from '../i18n/index.js';
import { storySteps, viewForStop } from '../core/story.js';
import { paintView } from '../present/playback.js';

// Views own only transient display state. The document, selection, inspector
// and undo stack stay in the editor, including while a text draft has focus.
export function setupEditorViews({ viewport, world, state, moveCamera, fit, showBoard, visit,
    addFrame, headings, preview, prepare, labels }) {
  const el = id => document.getElementById(id);
  const panel = el('slide-preview');
  const screen = panel.querySelector('.board-screen');
  let slides = false, focus, mapCamera, slideCamera;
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
    caption.textContent = (t('Camera preview ·') + ' ') + label;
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
    el('slide-text').disabled = el('slide-headings').disabled = !editing;
    for (const key of ['italic', 'underline']) el('slide-' + key).setAttribute('aria-pressed', String(!!item?.[key]));
    const editable = !!editing;
    panel.hidden = editable;
    viewport.inert = !editable;
    if (!editing) {
      focus = undefined;
      const label = context || (stop ? valid ? t(labels[stop.target.type]) : t('Repair target') :
        deck.frames.length ? t('Select a frame in Map') : t('Add a slide from Layout'));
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
  function switchTo(next) {
    if (slides === next || !prepare()) return;
    if (slides && focus) slideCamera = { ...snapshot(), focus };
    if (!slides) mapCamera = snapshot();
    slides = next;
    document.body.dataset.editorView = slides ? 'slides' : 'map';
    el('view-map').setAttribute('aria-pressed', String(!slides));
    el('view-slides').setAttribute('aria-pressed', String(slides));
    el('fit').title = slides ? t('Fit slide (0)') : t('Fit canvas (0)');
    el('fit').setAttribute('aria-label', slides ? t('Fit slide') : t('Fit canvas'));
    el('slide-tools').hidden = !slides;
    if (slides) {
      focus = undefined;
      const id = state().frame?.id;
      for (const node of world.querySelectorAll('.frame')) node.classList.toggle('slide-focus', node.dataset.frameId === id);
      sync();
    } else {
      viewport.inert = false;
      panel.hidden = el('slide-stepper').hidden = true;
      screen.replaceChildren();
      restore(mapCamera);
    }
  }
  for (const name of ['map','slides']) {
    const button = el('view-' + name);
    button.onmousedown = e => {
      if (document.activeElement?.closest('#inspector-panel,#story-list,#viewport,#deck-name')) e.preventDefault();
    };
    button.onclick = () => switchTo(name === 'slides');
  }
  el('view-storyboard').onclick = event => {
    // Safari doesn't focus a button on pointer activation. Give the modal
    // a stable return target before it moves focus to the selected card.
    event.currentTarget.focus({ preventScroll: true });
    showBoard();
  };
  el('slide-edit-map').onclick = () => { switchTo(false); el('view-map').focus(); };
  el('slide-layout').onchange = e => {
    const layout = e.target.value;
    e.target.selectedIndex = 0;
    addFrame(layout);
  };
  el('slide-prev').onclick = () => navigate(-1);
  el('slide-next').onclick = () => navigate(1);
  el('slide-headings').onclick = () => headings(state().frame);
  el('slide-text').onclick = () => el('add-text').click();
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
    sync,
    get slides() { return slides; },
    get previewing() { return slides && !panel.hidden; },
    map() { switchTo(false); },
    reset() { switchTo(false); focus = slideCamera = mapCamera = undefined; },
  };
}
