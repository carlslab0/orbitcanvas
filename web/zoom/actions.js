import { t } from '../i18n/index.js';
import { canEditArt, editArt } from './art-editor.js';
import { storySteps, viewForStop } from '../core/story.js';

export function zoomScenes(deck) {
  if (deck.frames.length !== 1 || !deck.frames[0].free) return false;
  const steps = storySteps(deck);
  return steps.some(stop => stop.target.type === 'region') && steps.every(stop => viewForStop(deck, stop));
}

export function setupZoom({ getDeck, createProject, place, saveScenes, renderFrame, itemMarkup, renderConnections,
  inspector, actionButton, mutate, notify, showTemplates, current }) {
  // Loading an optional tool should never leave the editor unusable offline.
  const run = fn => async () => {
    try { await fn(); } catch (error) { notify(t('Could not open this tool.') + ' ' + error.message); }
  };
  const pickArt = async (mode = 'pick') => {
    const { pickArtwork } = await import('./library.js');
    return pickArtwork({mode, itemMarkup, notify});
  };
  const start = initial => run(async () => {
    const { openZoomBuilder } = await import('./builder.js');
    openZoomBuilder({createProject, pickArt, initial, notify, itemMarkup});
  })();
  const scenes = run(async () => {
    const { editScenes } = await import('./scene.js');
    editScenes({ deck:getDeck(), id:current(), apply:saveScenes, pickArt, itemMarkup, renderConnections, renderFrame, notify });
  });
  document.getElementById('infinite-zoom').onclick = () => showTemplates('infinitezoom');
  document.getElementById('illustrations').onclick = run(async () => {
    const art = await pickArt('add');
    if (art) place(art);
  });
  function add(buttons) {
    inspector.insertAdjacentHTML('afterbegin','<div class="field-group iz-actions">' +
      buttons.map(([id,icon,label]) => actionButton(id,icon,label)).join('') + '</div>');
    for (const [id,,,fn] of buttons) document.getElementById(id).onclick = fn;
  }
  function sceneButton() {
    if (zoomScenes(getDeck())) add([['edit-scenes','infinity',t('Edit zoom scenes'), scenes]]);
  }
  function imageButtons(item) {
    const buttons = [];
    if (canEditArt(item)) buttons.push(['edit-illustration','palette',t('Edit illustration'), () =>
      editArt({item, notify, apply: patch => mutate(() => Object.assign(item, patch))})]);
    buttons.push(['replace-illustration','layers',t('Replace illustration'), run(async () => {
      const replacement = await pickArt('replace');
      if (!replacement) return;
      const {src,text,layerName} = replacement;
      mutate(() => Object.assign(item, {src,text,layerName}));
    })]);
    if (item.src?.startsWith('data:image/')) {
      buttons.push(['zoom-from-image','infinity',t('Start a zoom story here'), () => start(item)]);
    }
    add(buttons);
  }
  function diagramButton(items) {
    if (!items[0]?.groupId?.startsWith('diagram-') ||
        items.some(item => item.locked || item.groupId !== items[0].groupId)) return;
    add([['edit-diagram','palette',t('Edit diagram'), run(async () => {
      const { editDiagram } = await import('./diagram-editor.js');
      editDiagram({items, itemMarkup, apply: next => mutate(() => {
        const updated = new Map(next.map(item => [item.id,item]));
        for (const item of items) Object.assign(item, updated.get(item.id));
      })});
    })]]);
  }
  return { start, scenes, sceneButton, imageButtons, diagramButton };
}
