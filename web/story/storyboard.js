import { t } from '../i18n/index.js';
import { storyEntries } from '../core/story.js';

// Keep exactly one inert copy of the public drawing. The visible tiles clone
// their own frames, without media players, identifiers or external requests.
function previews(dialog, snapshot, paint) {
  const template = document.createElement('template');
  template.innerHTML = snapshot.html;
  template.content.querySelectorAll('audio,video,source,button').forEach(n => n.remove());
  template.content.querySelectorAll('img').forEach(n => {
    if (!n.getAttribute('src')?.startsWith('data:')) n.removeAttribute('src');
  });
  template.content.querySelectorAll('[id]').forEach(n => n.removeAttribute('id'));
  const frames = new Map(Array.from(template.content.querySelectorAll('.frame'),n=>[n.dataset.frameId,n]));
  const connections = template.content.querySelector('.connection-layer');
  const views = new Map(snapshot.steps.map(view=>[view.id,view]));
  const visible = new Set();
  let end = false;
  function fit(holder) {
    if (holder.firstElementChild) holder.firstElementChild.style.transform = 'scale(' + holder.clientWidth / 1280 + ')';
  }
  function draw(holder) {
    const view = views.get(holder.dataset.preview);
    if (!view) return;
    let stage = holder.firstElementChild;
    if (!stage) {
      stage = document.createElement('div');
      stage.className = 'presentation hide-story-path';
      const viewport = document.createElement('div');
      viewport.className = 'viewport';
      const world = document.createElement('div');
      world.className = 'world';
      if (snapshot.surface) viewport.innerHTML = snapshot.surface;
      if (connections && view.frameIds.length > 1) {
        const ids = new Set(view.frameIds), svg = connections.cloneNode(false);
        for (const edge of connections.children) {
          if (ids.has(edge.dataset.from) && ids.has(edge.dataset.to)) svg.append(edge.cloneNode(true));
        }
        world.append(svg);
      }
      for (const id of view.frameIds) {
        const frame = frames.get(id);
        if (frame) world.append(frame.cloneNode(true));
      }
      viewport.append(world);
      stage.append(viewport);
      holder.append(stage);
      fit(holder);
    }
    paint(stage, view, end ? view.effects.length : 0, 1280, 720);
  }
  const size = new ResizeObserver(changes => changes.forEach(({target})=>fit(target)));
  const watch = new IntersectionObserver(changes => {
    for (const {target, isIntersecting} of changes) {
      if (isIntersecting && target.isConnected) {
        visible.add(target);
        draw(target);
        size.observe(target);
      } else {
        visible.delete(target);
        size.unobserve(target);
        target.replaceChildren();
      }
    }
  },{root:dialog.querySelector('.board-grid'),rootMargin:'64px'});
  function stop() {
    watch.disconnect();
    size.disconnect();
    visible.clear();
  }
  return {
    stop, views,
    render() {
      stop();
      dialog.querySelectorAll('[data-preview]').forEach(holder=>watch.observe(holder));
    },
    setEnd(value) { end = value; visible.forEach(draw); },
  };
}

function boardDialog(icon) {
  const dialog = document.createElement('dialog');
  dialog.className = 'utility-dialog';
  dialog.id = 'storyboard';
  dialog.setAttribute('aria-labelledby','board-title');
  dialog.innerHTML = `
    <div class="dialog-heading">
      <h2 id="board-title">${icon('template')} ${t('Storyboard')} <span id="board-count"></span></h2>
      <div class="board-switch" role="group" aria-label="${t('Show reveal state')}">
        <button id="board-start" aria-pressed="true">${t('On arrival')}</button>
        <button id="board-end" aria-pressed="false">${t('After reveals')}</button>
      </div>
      <button id="board-close" class="icon-button" aria-label="${t('Close storyboard')}">${icon('close')}</button>
    </div>
    <div class="board-tools" role="group" aria-label="${t('Story order')}">
      <button id="board-routes" aria-haspopup="dialog"><span>${t('Route ·')} </span><span></span></button>
      <button id="board-earlier" title="${t('Move earlier (Alt + Left)')}">${icon('arrow-left')} ${t('Earlier')}</button>
      <button id="board-later" title="${t('Move later (Alt + Right)')}">${t('Later')} ${icon('arrow-right')}</button>
      <button id="board-repeat" title="${t('Add another visit to the same content')}">${icon('copy')} ${t('Repeat visit')}</button>
      <label id="board-group">${t('Section')} <select id="board-section"></select></label>
    </div>
    <div class="board-grid" role="group" aria-label="${t('Story stops')}"></div>
    <div class="board-footer">
      <span role="status" id="board-status"></span>
      <button id="board-reset">${t('Reset')}</button>
      <button id="board-open">${t('Open stop')}</button>
      <button id="board-apply">${t('Apply')}</button>
    </div>`;
  return dialog;
}

export function openStoryboard({story, active, snapshot, title, copy, icon, paint, commit, route, routes}) {
  const dialog = boardDialog(icon);
  const el = key => dialog.querySelector('#board-' + key);
  const grid = dialog.querySelector('.board-grid');
  const original = JSON.stringify(story);
  const draft = {story:structuredClone(story)};
  const canvas = previews(dialog,snapshot,paint);
  let entries, steps, selected = active, dragging, changed = false;
  const selectedIndex = () => steps.findIndex(({node}) => node.id === selected);
  const say = words => { el('status').textContent = words; };
  const msg = t('Drag stops or use Earlier and Later.');
  el('routes').querySelector('span:last-child').textContent = route;
  el('routes').title = (t('Manage routes ·') + ' ') + route;
  el('routes').onclick = () => {
    if (changed) return say(t('Apply or reset your order before switching routes.'));
    dialog.close();
    routes();
  };
  function select(id,focus = false) {
    selected = id;
    const i = selectedIndex(), current = steps[i];
    for (const card of grid.querySelectorAll('[data-stop]')) {
      const match = card.dataset.stop === id;
      card.setAttribute('aria-pressed',String(match));
      card.tabIndex = match ? 0 : -1;
      if (match && focus) {
        card.focus({preventScroll:true});
        card.scrollIntoView({block:'nearest'});
      }
    }
    el('earlier').disabled = i<=0;
    el('later').disabled = i<0 || i>=steps.length-1;
    el('open').disabled = el('repeat').disabled = !current;
    el('open').textContent = changed ? t('Apply & open') : t('Open stop');
    el('reset').disabled = el('apply').disabled = !changed;
    el('section').value = current?.parent?.id || '';
    if (current) say((t('Stop') + ' ') + t('{0} of {1}', i+1, steps.length) + ' · ' + title(current.node));
  }
  function render(focus = false) {
    const fragment = document.createDocumentFragment();
    entries = storyEntries(draft);
    steps = entries.filter(entry => entry.node.type==='stop');
    const sections = entries.filter(entry => entry.node.type==='section');
    const sectionNames = new Map(sections.map(({node}) => [node.id,title(node)]));
    const sectionPath = ids => ids.map(id=>sectionNames.get(id)).join(' / ');
    el('section').replaceChildren(new Option(t('Top level'),''));
    for (const {node,depth,ancestors} of sections) {
      const option = new Option(sectionPath([...ancestors,node.id]),node.id);
      option.disabled = depth>=11;
      el('section').add(option);
    }
    el('group').hidden = !sections.length;
    grid.classList.toggle('board-roomy',!sections.length && steps.length<=4);
    el('count').textContent = t(steps.length === 1 ? '{0} stop' : '{0} stops', steps.length);
    let group;
    steps.forEach(({node,ancestors},index) => {
      const current = ancestors.at(-1) || '';
      if (sections.length && group !== current) {
        group = current;
        const heading = document.createElement('h3');
        heading.textContent = current ? sectionPath(ancestors) : t('Top level');
        fragment.append(heading);
      }
      const card = document.createElement('button');
      card.dataset.stop = node.id;
      card.draggable = true;
      card.className = 'board-card';
      const view = canvas.views.get(node.id);
      const screen = document.createElement('span');
      screen.className = 'board-screen';
      screen.inert = true;
      screen.setAttribute('aria-hidden','true');
      if (view) screen.dataset.preview = node.id;
      else screen.textContent = t('Repair target');
      const caption = document.createElement('span');
      caption.className = 'board-caption';
      const number = document.createElement('b');
      number.textContent = index+1;
      const name = document.createElement('strong');
      name.textContent = title(node);
      caption.append(number,name);
      if (view?.effects.length) {
        const badge = document.createElement('small');
        badge.textContent = view.effects.length + (view.effects.length===1?' cue':' cues');
        caption.append(badge);
      }
      card.append(screen,caption);
      card.title = title(node);
      fragment.append(card);
    });
    grid.replaceChildren(fragment);
    canvas.render();
    if (selectedIndex()<0) selected = steps[0]?.node.id;
    select(selected,focus);
  }

  function update() {
    changed = JSON.stringify(draft.story) !== original;
    render(true);
  }
  function move(id,to,after) {
    const src = steps.find(row=>row.node.id===id);
    const dst = steps.find(row=>row.node.id===to);
    if (!src || !dst || src===dst) return;
    src.siblings.splice(src.index,1);
    const index = dst.siblings.indexOf(dst.node) + Number(after);
    dst.siblings.splice(index,0,src.node);
    selected = id;
    update();
  }
  function shift(n) {
    const neighbour = steps[selectedIndex()+n];
    if (neighbour) move(selected,neighbour.node.id,n>0);
  }
  el('earlier').onclick = () => shift(-1);
  el('later').onclick = () => shift(1);
  el('section').onchange = e => {
    const entry = steps[selectedIndex()];
    const dest = e.target.value ? entries.find(row=>row.node.id===e.target.value) : null;
    const siblings = dest?.node.children || draft.story;
    if (!entry || entry.siblings===siblings || dest?.depth>=11) return;
    entry.siblings.splice(entry.index,1);
    siblings.push(entry.node);
    update();
  };
  el('repeat').onclick = () => {
    const entry = steps[selectedIndex()];
    if (!entry) return;
    const other = copy(entry.node);
    entry.siblings.splice(entry.index+1,0,other);
    const view = canvas.views.get(selected);
    if (view) canvas.views.set(other.id,view);
    selected = other.id;
    update();
  };
  el('reset').onclick = () => {
    draft.story = JSON.parse(original);
    selected = active;
    update();
    say(t('Original story restored.'));
  };
  function finish(open) {
    const error = commit(changed ? draft.story : null,open ? selected : undefined,original);
    if (error) return say(error);
    dialog.close();
  }
  el('apply').onclick = () => finish(false);
  el('open').onclick = () => finish(true);
  el('close').onclick = () => dialog.close();
  for (const key of ['start','end']) el(key).onclick = () => {
    canvas.setEnd(key==='end');
    for (const value of ['start','end']) el(value).setAttribute('aria-pressed',String(key===value));
  };
  const target = e => e.target.closest('[data-stop]');
  grid.onclick = e => {
    const card = target(e);
    if (card) select(card.dataset.stop,true);
  };
  grid.ondblclick = e => { if (target(e)) finish(true); };
  grid.onkeydown = e => {
    const {key} = e;
    if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(key)) return;
    e.preventDefault();
    const delta = {ArrowLeft:-1,ArrowRight:1,ArrowUp:-1,ArrowDown:1}[key];
    if (e.altKey && delta) return shift(delta);
    if (key==='ArrowDown' || key==='ArrowUp') {
      // Section headings span a full row, so a section may end mid-grid.
      const current = target(e);
      if (!current) return;
      const x = current.offsetLeft, y = current.offsetTop;
      let nearest, row = Infinity, distance = Infinity;
      for (const card of grid.querySelectorAll('.board-card')) {
        const dy = (card.offsetTop-y)*delta;
        if (dy<=0 || dy>row) continue;
        const dx = Math.abs(card.offsetLeft-x);
        if (dy<row || dx<distance) {
          nearest = card;
          row = dy;
          distance = dx;
        }
      }
      if (nearest) select(nearest.dataset.stop,true);
      return;
    }
    const next = key==='Home' ? 0 : key==='End' ? steps.length-1 : selectedIndex()+delta;
    const dest = steps[Math.min(steps.length-1,Math.max(0,next))];
    if (dest) select(dest.node.id,true);
  };
  function clearHint() { grid.querySelector('[data-drop]')?.removeAttribute('data-drop'); }
  grid.ondragstart = e => {
    const card = target(e);
    if (!card) return;
    dragging = card.dataset.stop;
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain',dragging);
    select(dragging);
  };
  const right = (e,card) => e.clientX > card.getBoundingClientRect().left + card.offsetWidth/2;
  grid.ondragover = e => {
    const card = target(e);
    clearHint();
    if (!dragging || !card || dragging===card.dataset.stop) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    card.dataset.drop = right(e,card) ? 'after' : 'before';
  };
  grid.ondrop = e => {
    const card = target(e);
    e.preventDefault();
    if (dragging && card) move(dragging,card.dataset.stop,right(e,card));
    dragging = undefined;
    clearHint();
  };
  grid.ondragend = () => { dragging = undefined; clearHint(); };
  dialog.onclose = () => { canvas.stop(); dialog.remove(); };
  document.body.append(dialog);
  dialog.showModal();
  render(true);
  say(msg);
}
