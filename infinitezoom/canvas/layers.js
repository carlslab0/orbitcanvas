import { t, bindMarkup } from '../i18n/index.js';
// The first row is the front of the stack. Group members keep their own paint
// order and labels, but move together even if the source array interleaves them.
const types = {
  text: 'Text', image: 'Image', drawing: 'Drawing', circle: 'Circle', shape: 'Rectangle',
  line: 'Line', arrow: 'Arrow', audio: 'Audio', video: 'Video',
};
const clean = value => String(value || '').replace(/\s+/g, ' ').trim();
const fold = value => clean(value).normalize().toLocaleLowerCase();
const kind = item => item.type === 'drawing' ? item.variant : t(types[item.type]) || t('Object');
const label = item => clean(item.layerName) || clean(item.text).slice(0, 100) || kind(item);

function stack(frame) {
  const groups = new Map(), order = [];
  for (let i = frame.items.length - 1; i >= 0; i--) {
    const item = frame.items[i];
    if (item.groupId && groups.has(item.groupId)) {
      groups.get(item.groupId).members.push(item);
    } else {
      const unit = { frame, item, members: [item] };
      order.push(unit);
      if (item.groupId) groups.set(item.groupId, unit);
    }
  }
  for (const unit of order) {
    const { item, members } = unit;
    unit.locked = members.some(member => member.locked);
    unit.grouped = !!item.groupId && members.length > 1;
    const plot = item.groupId?.startsWith('chart-') && members.find(part => part.id.startsWith('plot-title-'));
    unit.chart = !!plot;
    unit.name = unit.grouped ? (plot ? label(plot) : (t('Group ·') + ' ') + members.length) : label(item);
  }
  return order;
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

const paths = {
  locked: 'M6 10V7a6 6 0 0 1 12 0v3 M4 10h16v11H4z M12 14v3',
  unlocked: 'M6 10V7a6 6 0 0 1 12 0 M4 10h16v11H4z M12 14v3',
  edit: 'M4 16 16 4q2-2 4 0t0 4L8 20l-5 1z M14 6l4 4',
  search: 'M18 10a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0 M16 16l5 5',
};

export function installLayers({ panel, read, pick, move, rename, lock, icon }) {
  // Only application-owned icon names enter the template. Deck content is
  // always assigned via textContent, title, dataset or a form field.
  function glyph(name) {
    if (!paths[name]) {
      const template = document.createElement('template');
      template.innerHTML = icon(name);
      return template.content.firstElementChild;
    }
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const path = document.createElementNS(svg.namespaceURI, 'path');
    svg.setAttribute('class', 'icon');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    path.setAttribute('d', paths[name]);
    svg.append(path);
    return svg;
  }
  function button(action, description, symbol, caption) {
    const b = el('button', 'layer-' + action);
    b.type = 'button';
    b.dataset.layerAction = action;
    b.setAttribute('aria-label', description);
    b.title = description;
    if (symbol) b.append(glyph(symbol));
    if (caption) b.append(el('span', null, caption));
    return b;
  }

  const story = [...panel.querySelectorAll(':scope > .panel-heading, :scope > #story-list, :scope > .story-footer')];
  const storyLabel = 'Story path';
  const toLayers = button('switch', t('Layers'), 'layers', t('Layers'));
  toLayers.id = 'layers-tab';
  toLayers.title = t('Show layers (L)');
  toLayers.setAttribute('aria-controls', 'layers-view');
  story[0].classList.add('layer-story-heading');
  story[0].append(toLayers);
  const view = el('div');
  view.id = 'layers-view';
  view.hidden = true;
  const heading = el('div', 'panel-heading');
  const toStory = button('switch', t('Story path'), 'route', t('Story'));
  toStory.id = 'story-tab';
  toStory.setAttribute('aria-controls', 'story-list');
  heading.append(el('h2', null, t('Layers')), toStory);
  const field = el('label', 'layer-search-field');
  const search = el('input');
  search.id = 'layers-search';
  search.type = 'search';
  search.placeholder = t('Find layers');
  search.autocomplete = 'off';
  search.setAttribute('aria-label', t('Search frames and objects'));
  field.append(glyph('search'), search);
  const info = el('div', 'layer-info');
  info.setAttribute('role', 'status');
  const list = el('div');
  list.id = 'layers-list';
  list.setAttribute('role', 'group');
  list.setAttribute('aria-label', t('Layers, front to back'));
  view.append(heading, field, info, list);
  bindMarkup(toLayers, { live: true, rendered: true });
  bindMarkup(view, { live: true, rendered: true });
  panel.append(view);

  const closedFrames = new Set(), openGroups = new Set(), closedSearch = new Set();
  const records = new WeakMap();
  let drag, priorSelection;
  const keyOf = (frame, item, child) => frame.id + ':' + (item?.id || '') + (child ? ':child' : '');
  function rowFor(key) {
    return [...list.querySelectorAll('.layer-row')].find(row => row.dataset.key === key);
  }
  function focusRow(key, action = 'pick') {
    const row = rowFor(key);
    if (!row) return;
    const target = [...row.querySelectorAll('button:enabled')].find(b => b.dataset.layerAction === action);
    (target || row.querySelector('.layer-pick')).focus({ preventScroll: true });
    reveal(row);
  }
  function reveal(row) {
    if (row.offsetTop < list.scrollTop) list.scrollTop = row.offsetTop;
    else if (row.offsetTop + row.offsetHeight > list.scrollTop + list.clientHeight) {
      list.scrollTop = row.offsetTop + row.offsetHeight - list.clientHeight;
    }
  }
  function edit(row) {
    list.querySelector('.layer-edit')?.remove();
    const { frame, item } = records.get(row);
    const form = el('form', 'layer-edit');
    const input = el('input');
    input.id = 'layer-name';
    input.setAttribute('aria-label', t('Layer name'));
    input.placeholder = t('Automatic name');
    input.maxLength = 80;
    input.autocomplete = 'off';
    input.value = item.layerName || label(item).slice(0, 80);
    const save = button('save', t('Save layer name'), 'check');
    save.type = 'submit';
    const cancel = button('cancel', t('Cancel rename'), 'close');
    cancel.onclick = () => { form.remove(); focusRow(row.dataset.key); };
    form.onsubmit = event => {
      event.preventDefault();
      const value = input.value.trim();
      form.remove();
      rename(frame.id, item.id, value);
      focusRow(row.dataset.key);
    };
    form.append(input, save, cancel, el('small', null, t('Editor only · clear to reset')));
    row.append(form);
    reveal(row);
    input.focus();
    input.select();
  }

  // Convert a visible insertion boundary into the neighbor immediately below
  // it in paint order. Use the complete stack even when a search hides rows.
  function place(order, source, boundary) {
    const index = order.indexOf(source);
    if (source.locked || index < 0 || boundary === index || boundary === index + 1) return;
    move(source.frame.id, source.item.id, order[boundary]?.item.id ?? null);
  }
  function step(row, delta) {
    const { unit, order } = records.get(row);
    const index = order.indexOf(unit);
    if (index + delta < 0 || index + delta >= order.length) return;
    place(order, unit, index + (delta < 0 ? -1 : 2));
  }
  function rowForUnit(frame, order, unit, child, state) {
    const group = unit?.grouped && !child;
    const item = child || unit?.item;
    const name = child ? label(child) : unit?.name || state.frameName;
    const selected = unit ? unit.members.some(member => state.selected.has(member.id))
      : state.frameId === frame.id && !state.selected.size;
    const key = keyOf(frame, item, child);
    const row = el('div', 'layer-row ' + (child ? 'layer-child' : unit ? 'layer-unit' : 'layer-frame'));
    row.dataset.key = key;
    row.dataset.frameId = frame.id;
    if (item) {
      row.dataset.itemId = item.id;
      row.dataset.type = item.type;
    }
    if (group) row.dataset.groupId = item.groupId;
    if (selected) row.classList.add('selected');
    records.set(row, { frame, item, order, unit });
    const main = el('div', 'layer-main');
    const select = button('pick', (t('Select') + ' ') + name);
    select.setAttribute('aria-pressed', String(selected));
    select.onclick = e => pick(frame.id, item?.id, state.multi || e.shiftKey || e.ctrlKey || e.metaKey);
    if (!item || group) {
      const expand = button('toggle', (t('Toggle') + ' ') + name, 'chevron-right');
      const set = state.query ? closedSearch : group ? openGroups : closedFrames;
      const expanded = !state.query && group ? set.has(key) : !set.has(key);
      expand.setAttribute('aria-expanded', String(expanded));
      expand.disabled = !frame.items.length;
      expand.onclick = () => {
        if (set.has(key)) set.delete(key);
        else set.add(key);
        render();
      };
      main.append(expand);
    }
    if (group) select.append(glyph(unit.chart ? 'chart' : 'layers'));
    else if (item) {
      const symbol = { text: 'text', image: 'image', video: 'media', audio: 'media', drawing: 'draw', arrow: 'arrow-right' }[item.type];
      const mark = symbol ? glyph(symbol) : el('i', 'layer-swatch');
      if (/^#[0-9a-f]{6}$/i.test(item.color)) mark.style.setProperty('--swatch', item.color);
      select.append(mark);
    }
    select.append(el('span', null, name));
    main.append(select);
    if (!unit) main.append(el('small', null, String(frame.items.length)));
    else if (child) {
      const pencil = button('rename', (t('Rename') + ' ') + name, 'edit');
      pencil.onclick = () => edit(row);
      main.append(pencil);
    } else {
      const toggle = button('lock', (unit.locked ? (t('Unlock') + ' ') : (t('Lock') + ' ')) + name, unit.locked ? 'locked' : 'unlocked');
      toggle.setAttribute('aria-pressed', String(unit.locked));
      toggle.onclick = () => lock(frame.id, item.id, !unit.locked);
      main.append(toggle);
      row.draggable = !unit.locked;
    }
    row.append(main);
    if (unit && !child && selected && unit.members.some(member => member.id === state.primary)) {
      const controls = el('div', 'layer-tools');
      const up = button('up', t('Bring forward (Alt + ↑)'), 'arrow-up', t('Up'));
      const down = button('down', t('Send backward (Alt + ↓)'), 'arrow-down', t('Down'));
      up.disabled = unit.locked || unit === order[0];
      down.disabled = unit.locked || unit === order.at(-1);
      up.onclick = () => step(row, -1);
      down.onclick = () => step(row, 1);
      controls.append(up, down);
      if (!group) {
        const pencil = button('rename', t('Rename layer (F2)'), 'edit', t('Rename'));
        pencil.onclick = () => edit(row);
        controls.append(pencil);
      }
      row.append(controls);
    }
    return row;
  }

  function render() {
    if (view.hidden) return;
    const { frames, frameId, itemIds, multi } = read();
    const query = fold(search.value);
    const selected = new Set(itemIds);
    const selection = [frameId, ...itemIds].join(':');
    const changed = selection !== priorSelection;
    priorSelection = selection;
    if (changed && frameId && itemIds.length) closedFrames.delete(frameId + ':');
    const focus = document.activeElement;
    const oldKey = focus.closest('.layer-row')?.dataset.key;
    const fragment = document.createDocumentFragment();
    let count = 0;
    for (let i = frames.length - 1; i >= 0; i--) {
      const frame = frames[i];
      const frameName = frame.free ? t('Free canvas') : clean(frame.title) || (t('Frame') + ' ') + (i + 1);
      const frameMatch = !query || fold([frameName, frame.subtitle, frame.eyebrow].join(' ')).includes(query);
      const state = { frameId, frameName, query, selected, multi, primary: itemIds.at(-1) };
      const order = stack(frame);
      const matches = item => fold([item.layerName, item.text, kind(item), item.type].join(' ')).includes(query);
      const visible = frameMatch ? order : order.filter(unit =>
        fold(unit.name).includes(query) || (unit.chart && 'chart'.includes(query)) || unit.members.some(matches));
      if (!frameMatch && !visible.length) continue;
      const header = rowForUnit(frame, order, null, null, state);
      if (query && frameMatch) header.dataset.match = 'true';
      fragment.append(header);
      count += visible.reduce((n, unit) => n + unit.members.length, 0);
      if (header.querySelector('.layer-toggle').getAttribute('aria-expanded') === 'false') continue;
      for (const unit of visible) {
        const row = rowForUnit(frame, order, unit, null, state);
        fragment.append(row);
        if (unit.grouped && row.querySelector('.layer-toggle').getAttribute('aria-expanded') === 'true') {
          for (const member of unit.members) fragment.append(rowForUnit(frame, order, unit, member, state));
        }
      }
      if (!order.length && frame.id === frameId) {
        fragment.append(el('p', 'layer-empty', t('Add an object to see it here.')));
      }
    }
    if (!fragment.childNodes.length) {
      fragment.append(el('p', 'layer-empty', query ? t('No matching layers. Try another name or object type.')
        : t('Add a frame or place an object on the canvas to see it here.')));
    }
    info.textContent = t(count === 1 ? '{0} object' : '{0} objects', count) + (' ' + t('· Front to back'));
    list.replaceChildren(fragment);
    if (oldKey) focusRow(oldKey, focus.dataset.layerAction);
    else if (changed && !query) {
      const current = list.querySelector('.layer-row:has(.layer-tools)') || list.querySelector('.layer-row.selected');
      if (current) reveal(current);
    }
  }

  function clearDrag() {
    drag?.row.classList.remove('drag-source');
    drag?.target?.classList.remove('drop-above', 'drop-below');
    drag = undefined;
  }
  list.ondragstart = event => {
    const row = event.target.closest('.layer-unit[draggable=true]');
    if (!row || event.target.closest('form')) return event.preventDefault();
    drag = { row, ...records.get(row) };
    row.classList.add('drag-source');
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('application/x-orbit-layer', 'layer');
  };
  list.ondragover = event => {
    if (!drag) return;
    drag.target?.classList.remove('drop-above', 'drop-below');
    drag.target = undefined;
    const row = event.target.closest('.layer-unit');
    if (!row || row === drag.row || records.get(row).order !== drag.order) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    const box = row.getBoundingClientRect();
    const below = event.clientY > box.top + box.height / 2;
    drag.target = row;
    drag.boundary = drag.order.indexOf(records.get(row).unit) + Number(below);
    row.classList.add(below ? 'drop-below' : 'drop-above');
  };
  list.ondrop = event => {
    if (!drag) return;
    event.preventDefault();
    const { target, order, unit, boundary } = drag;
    clearDrag();
    if (target && target.contains(event.target)) place(order, unit, boundary);
  };
  list.ondragend = clearDrag;
  search.oninput = () => { closedSearch.clear(); list.scrollTop = 0; render(); };
  view.onkeydown = event => {
    if (event.isComposing) return;
    const target = event.target;
    const row = target.closest('.layer-row');
    const key = event.key;
    if (key === 'Escape' && list.querySelector('.layer-edit')) {
      list.querySelector('.layer-cancel').click();
    } else if (key === 'Escape' && search.value) {
      search.value = '';
      search.oninput();
      search.focus();
    } else if ((event.ctrlKey || event.metaKey) && key.toLowerCase() === 'f') {
      search.focus();
      search.select();
    } else if (target === search && ['Enter', 'ArrowDown'].includes(key)) {
      const first = list.querySelector('.layer-frame[data-match] .layer-pick, .layer-unit .layer-pick')
        || list.querySelector('.layer-pick');
      if (key === 'Enter') first?.click();
      else first?.focus();
    } else if (row && !target.closest('form') && ['ArrowDown', 'ArrowUp'].includes(key)) {
      const delta = key === 'ArrowUp' ? -1 : 1;
      if (event.altKey && records.get(row).unit) step(row, delta);
      else {
        const rows = [...list.querySelectorAll('.layer-row')];
        rows[rows.indexOf(row) + delta]?.querySelector('.layer-pick').focus();
      }
    } else if (row && !target.closest('form') && key === 'F2' && records.get(row).item) {
      if (row.dataset.groupId) {
        const toggle = row.querySelector('.layer-toggle');
        if (toggle.getAttribute('aria-expanded') === 'false') toggle.click();
        edit(rowFor(row.dataset.key + ':child'));
      } else edit(row);
    } else if (row && !target.closest('form') && ['ArrowRight', 'ArrowLeft'].includes(key)) {
      const toggle = row.querySelector('.layer-toggle');
      if (toggle && (toggle.getAttribute('aria-expanded') === 'true') !== (key === 'ArrowRight')) toggle.click();
    } else {
      if (target.closest('button') && [' ', 'Enter'].includes(key)) event.stopPropagation();
      return;
    }
    event.preventDefault();
    event.stopPropagation();
  };

  function show() {
    for (const element of story) element.hidden = true;
    panel.setAttribute('aria-label', t('Layers'));
    view.hidden = false;
    priorSelection = undefined;
    render();
  }
  function hide() {
    clearDrag();
    view.hidden = true;
    search.value = '';
    closedSearch.clear();
    list.replaceChildren();
    for (const element of story) element.hidden = false;
    panel.setAttribute('aria-label', t(storyLabel));
  }
  toLayers.onclick = () => { show(); toStory.focus({ preventScroll: true }); };
  toStory.onclick = () => { hide(); toLayers.focus({ preventScroll: true }); };
  return { render, show, hide };
}
