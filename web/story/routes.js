import { t } from '../i18n/index.js';
import { makeId } from '../core/model.js';
import { storyEntries, storySteps } from '../core/story.js';

// The active route owns deck.story and the items' jump destinations. This
// gives the existing player and every export a single ordered list of visits.
// Inactive routes store only visits and internal links, never artwork.
export function activeRoute(deck) {
  return deck.routes?.find(route => route.id === deck.activeRouteId) ?? {id:'', name:t('Briefing')};
}

// Until the first named route, the deck itself owns the route preferences.
export function overviewPolicy(deck) {
  return deck.routes ? activeRoute(deck) : deck;
}

function overviewSetting(route) {
  return route.omitCanvasOverview ? {omitCanvasOverview:true} : {};
}

export function allRouteEntries(deck) {
  return storyEntries(deck).concat((deck.routes ?? []).filter(r => r.story).flatMap(storyEntries));
}

export function allRouteStops(deck) {
  return allRouteEntries(deck).map(row => row.node).filter(node => node.type === 'stop');
}

function internalLinks(deck) {
  return deck.frames.flatMap(frame => frame.items.filter(item => item.jumpId)
    .map(item => ({itemId:item.id, stopId:item.jumpId})));
}

function copyRoute(deck, name) {
  const story = structuredClone(deck.story);
  const ids = new Map();
  for (const {node} of storyEntries({story})) {
    const id = makeId(node.type);
    ids.set(node.id, id);
    node.id = id;
    for (const effect of node.effects ?? []) effect.id = makeId('effect');
  }
  const jumps = internalLinks(deck).map(({itemId, stopId}) => ({itemId, stopId:ids.get(stopId) ?? stopId}));
  return {id:makeId('route'), name, story, jumps, ...overviewSetting(overviewPolicy(deck))};
}

// Build a candidate before recording history, so a failed size check can't
// mutate the live story. Share the frames unless a local jump needs changing.
export function planRoute(deck, action, value) {
  const current = deck.activeRouteId || makeId('route');
  let routes = deck.routes ?? [{id:current, name:activeRoute(deck).name, ...overviewSetting(deck)}];
  if (action !== 'switch' && action !== 'delete') {
    value = value.trim();
    if (!value || value.length > 80) throw Error(t('Enter a route name of up to 80 characters.'));
    if (routes.some(r => r.name.toLowerCase() === value.toLowerCase() && (action !== 'rename' || r.id !== current))) {
      throw Error(t('Choose a different name. A route already uses this one.'));
    }
  }
  if (action === 'rename') {
    return {activeRouteId:current, routes:routes.map(r => r.id === current ? {...r, name:value} : r)};
  }
  let next;
  if (action === 'copy' || action === 'empty') {
    next = action === 'copy' ? copyRoute(deck, value) : {id:makeId('route'), name:value, story:[]};
    routes = [...routes, next];
  } else if (action === 'delete') {
    routes = routes.filter(r => r.id !== current);
    next = routes[0];
  } else if (action === 'switch') next = routes.find(r => r.id === value);
  if (!next?.story) throw Error(t('Choose another route.'));
  routes = routes.map(route => {
    if (route === next) return {id:route.id, name:route.name, ...overviewSetting(route)};
    if (route.id !== current) return route;
    const jumps = internalLinks(deck);
    return {...route, story:deck.story, ...(jumps.length ? {jumps} : {})};
  });
  const targets = new Map(next.jumps?.map(link => [link.itemId, link.stopId]));
  const frames = deck.frames.map(frame => {
    if (!frame.items.some(item => item.jumpId || targets.has(item.id))) return frame;
    return {...frame, items:frame.items.map(item => {
      const jumpId = targets.get(item.id);
      if (jumpId && !item.href) return {...item, jumpId};
      if (!item.jumpId) return item;
      const clean = {...item};
      delete clean.jumpId;
      return clean;
    })};
  });
  return {routes, frames, story:next.story, activeRouteId:next.id};
}

export function routeChoices(select, deck) {
  const current = activeRoute(deck);
  const choices = deck.routes ?? [current];
  select.replaceChildren(...choices.map(r => new Option(r.name, r.id)));
  select.value = current.id;
  select.title = (t('Active route ·') + ' ') + current.name;
  select.disabled = choices.length === 1;
}

export function manageRoutes(deck, change, print) {
  const current = activeRoute(deck);
  const dialog = document.createElement('dialog');
  dialog.className = 'utility-dialog';
  dialog.id = 'route-dialog';
  dialog.setAttribute('aria-labelledby', 'route-heading');
  dialog.innerHTML = `
    <div class="dialog-heading">
      <h2 id="route-heading">${t('Story routes')}</h2>
      <button id="route-close" class="icon-button" aria-label="${t('Close routes')}">×</button>
    </div>
    <div class="route-content">
      <label>${t('Active route')}<select id="route-current"></select></label>
      <p>${t('Every route shares the same frames, charts and objects. Each visit has its own notes, timing, reveals and positions. Internal links follow the route.')}</p>
      <form>
        <label>${t('Action')}<select id="route-action">
          <option value="copy">${t('Copy visits and cues')}</option>
          <option value="empty">${t('Start with no visits')}</option>
          <option value="rename">${t('Rename active route')}</option>
          <option value="delete">${t('Delete active route')}</option>
        </select></label>
        <label>${t('Route name')}<input id="route-name" maxlength="80" required autocomplete="off"></label>
        <p id="route-warning" hidden>${t('Delete this route, including its notes and cues? All frames and other routes stay in the project.')}</p>
        <p role="alert" id="route-error"></p>
        <div class="route-actions">
          <button type="button" class="secondary-button" id="route-pdf">${t('Print / PDF')}</button>
          <button class="primary-button" id="route-save">${t('Create route')}</button>
        </div>
      </form>
    </div>`;
  const el = key => dialog.querySelector('#route-' + key);
  routeChoices(el('current'), deck);
  el('action').querySelector('[value=delete]').disabled = el('current').disabled;
  el('pdf').disabled = !storySteps(deck).length;
  el('pdf').onclick = () => { dialog.close(); print(); };
  el('close').onclick = () => dialog.close();
  const field = el('name');
  function configure() {
    const action = el('action').value;
    field.parentElement.hidden = field.disabled = action === 'delete';
    field.value = action === 'rename' ? current.name : !deck.routes?.some(r => r.name.toLowerCase() === 'workshop') ? t('Workshop') : '';
    el('warning').hidden = !field.disabled;
    el('save').textContent = action === 'rename' ? t('Rename route') : field.disabled ? 'Delete route' : t('Create route');
    el('error').textContent = '';
    if (!field.disabled) field.select();
  }
  function submit(action, value) {
    const error = change(action, value);
    if (error) el('error').textContent = error;
    else dialog.close();
  }
  el('current').onchange = e => submit('switch', e.target.value);
  el('action').onchange = configure;
  dialog.querySelector('form').onsubmit = event => {
    event.preventDefault();
    submit(el('action').value, field.value);
  };
  dialog.onclose = () => dialog.remove();
  document.body.append(dialog);
  dialog.showModal();
  configure();
}
