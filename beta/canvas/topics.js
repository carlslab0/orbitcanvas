import { t } from '../i18n/index.js';
import { newFrame, newItem, newSection, newStop } from '../core/model.js';
import { boundsForFrames, canvasBoxes, storyEntries } from '../core/story.js';

// Topic maps are ordinary frames and stops. A stable section ID prefix lets
// the author add more branches later without maintaining a second tree.
const palettes = {
  violet: { name: 'Dusk', ink: '#ffffff', muted: '#dad5ff', cards: ['#b2f6df', '#ffda94', '#ffd1df'] },
  white: { name: 'Paper', ink: '#23204d', muted: '#625693', cards: ['#d3c9ff', '#a8e8f4', '#fed5ad'] },
  aqua: { name: 'Lagoon', ink: '#113c46', muted: '#145764', cards: ['#ffffff', '#fdf2ba', '#e3dcff'] },
};
const card = { w: 350, h: 216, gap: 52, left: 52, top: 198 };
const examples = [
  ['The challenge', 'What is getting in the way?'],
  ['The idea', 'What could we try differently?'],
  ['The next step', 'What would tell us it worked?'],
];

function section(kind, title) {
  const branch = newSection(title);
  branch.id = kind + '-' + branch.id;
  return branch;
}

function targets(deck) {
  const maps = [], leaves = [];
  for (const { node, depth } of storyEntries(deck)) {
    if (node.type !== 'section' || depth > 9) continue;
    const opening = node.children[0];
    const frame = deck.frames.find(f => f.id === opening?.target?.frameId && !f.free);
    if (!frame) continue;
    if (node.id.startsWith('topic-') && opening.target.type === 'frame') {
      maps.push({ node, frame, opening });
    }
    if (node.id.startsWith('subtopic-') && opening.target.type === 'object' && depth <= 8 &&
        !node.children.some(child => child.id.startsWith('topic-'))) {
      const item = frame.items.find(i => i.id === opening.target.itemId);
      if (item) leaves.push({ node, frame, opening, item });
    }
  }
  return { maps, leaves };
}

function label(frame, text, x, y, w, h, fontSize, color, options = {}) {
  const item = newItem('text', { x, y, w, h, text, fontSize, color, ...options });
  frame.items.push(item);
  return item;
}

function addHeading(frame, title, palette, parent) {
  const width = frame.w - card.left * 2;
  const size = Math.min(60, Math.max(19, Math.floor(width * 1.32 / title.length)));
  label(frame, parent ? (t('←  BACK TO') + ' ') + parent.node.title.toUpperCase() : t('TOPIC MAP'),
    card.left, 44, width - 94, 40, 14, palette.muted, { spacing: 1, jumpId: parent?.opening.id });
  label(frame, title, card.left - 2, 83, width, 108, size, palette.ink, { weight: 770, spacing: -1 });
  palette.cards.forEach((color, i) => {
    frame.items.push(newItem('circle', { color, x: frame.w - card.left - 74 + 24 * i, y: 40, w: 26, h: 26 }));
  });
}

function addDetail(frame, opening, palette, detail, index, position) {
  const { x, y } = position;
  const branch = section('subtopic', detail.title);
  const surface = newItem('shape', { x, y, w: card.w, h: card.h, color: palette.cards[index % 3] });
  const stop = newStop({ type: 'object', frameId: frame.id, itemId: surface.id }, {
    title: detail.title, transition: { duration: 790, bend: index % 2 ? 18 : -18 },
  });
  const groupId = branch.id;
  const link = { groupId, jumpId: stop.id };
  Object.assign(surface, link);
  frame.items.push(surface);
  const ink = '#202044';
  const w = card.w - 48;
  const size = detail.title.length > 23 ? 22 : 27;
  label(frame, String(index + 1).padStart(2, '0') + '  ↗', x + 24, y + 20, w, 22, 16, ink, link);
  label(frame, detail.title, x + 24, y + 52, w, 63, size, ink, { ...link, weight: 780 });
  if (detail.body) label(frame, detail.body, x + 24, y + 117, w, 52, 14, ink, { ...link, weight: 500 });
  label(frame, t('←  Map'), x + 24, y + 178, 96, 22, 14, ink, { groupId, jumpId: opening.id });
  branch.children.push(stop);
  return branch;
}

function overlaps(a, b) {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

// Find open slots rather than reflowing or overwriting an author's edits.
function planLayout(deck, map, count) {
  const columns = map ? Math.max(1, Math.floor((map.frame.w - 2 * card.left + card.gap) / (card.w + card.gap)))
    : count === 4 ? 2 : Math.min(count, 3);
  const w = columns * (card.w + card.gap) + card.left * 2 - card.gap;
  if (map && map.frame.w < w) return null;
  const positions = [];
  for (let slot = 0; slot < 60 && positions.length < count; slot++) {
    const x = card.left + slot % columns * (card.w + card.gap);
    const y = card.top + Math.floor(slot / columns) * (card.h + card.gap);
    if (!map || !map.frame.items.some(item => overlaps(item, { x, y, w: card.w, h: card.h }))) {
      positions.push({ x, y });
    }
  }
  if (positions.length !== count) return null;
  const h = positions.at(-1).y + card.h + card.left;
  if (map && h > map.frame.h) {
    const frame = map.frame;
    const extra = { x: frame.x, y: frame.y + frame.h, w: frame.w, h: h - frame.h };
    if (canvasBoxes(deck.frames).some(box => box !== frame && overlaps(box, extra))) return null;
  }
  return { w, h, positions };
}

function addMap(deck, { title, theme, details, between, map, parent, layout, anchor }) {
  const { w, h, positions } = layout;
  const palette = palettes[theme];
  let topic, frame, opening;
  if (map) {
    ({ node: topic, frame, opening } = map);
    frame.h = Math.max(frame.h, h);
  } else {
    topic = section('topic', title);
    const bounds = boundsForFrames(deck.frames);
    frame = newFrame({
      x: deck.frames.length ? bounds.x + bounds.w + 160 : -w / 2,
      y: parent ? parent.frame.y : deck.frames.length ? bounds.y : -h / 2,
      title: '', w, h, theme,
    });
    deck.frames.push(frame);
    opening = newStop({ type: 'frame', frameId: frame.id }, { title, automatic: true, stage: 'context' });
    topic.children.push(opening);
    addHeading(frame, title, palette, parent);
    if (parent) {
      const { item } = parent;
      label(parent.frame, t('Explore  →'), item.x + item.w - 144, item.y + item.h - 38, 120, 22, 14,
        '#202044', { jumpId: opening.id, groupId: item.groupId, align: 'right' });
      parent.node.children.push(topic, newStop({ ...parent.opening.target }, {
        title: (t('Back to') + ' ') + parent.node.title, stage: parent.opening.stage ?? null,
      }));
    } else {
      const entry = storyEntries(deck).find(e => e.node.id === anchor);
      const after = entry?.ancestors[0] ?? anchor;
      const index = deck.story.findIndex(node => node.id === after);
      deck.story.splice(index < 0 ? deck.story.length : index + 1, 0, topic);
    }
  }

  const zoomOut = () => newStop({ ...opening.target }, {
    title: (t('Back to') + ' ') + topic.title, automatic: true, transition: { duration: 820 }, stage: opening.stage ?? null,
  });
  const siblings = topic.children;
  const previous = siblings.at(-1);
  // Retain edits, effects and stable IDs on the existing closing stop.
  const closing = previous !== opening && previous.target?.type === 'frame' && previous.target.frameId === frame.id
    ? siblings.pop() : zoomOut();
  const start = siblings.filter(node => node.id.startsWith('subtopic-')).length;
  details.forEach((detail, i) => {
    if (between && (i || start)) siblings.push(zoomOut());
    siblings.push(addDetail(frame, opening, palette, detail, start + i, positions[i]));
  });
  siblings.push(closing);
  return opening;
}

export function setupTopics({ getDeck, getStopId, notify, insertTopic }) {
  const dialog = document.createElement('dialog');
  dialog.id = 'topics-dialog';
  dialog.setAttribute('aria-labelledby', 'topics-heading');
  dialog.innerHTML = `
    <form id="topics-form">
      <header><svg class="icon" aria-hidden="true"><use href="#i-topic"/></svg>
        <h2 id="topics-heading">${t('Topic map')}</h2>
        <button type="button" id="topics-close" aria-label="${t('Close topic map')}">×</button></header>
      <div class="topics-fields">
        <p>${t('Turn one idea into linked subtopics. During playback, click a card to zoom in or use the arrows to follow the story.')}</p>
        <label id="topics-location">${t('Add to')}<select id="topics-parent"></select></label>
        <label id="topics-title-wrap">${t('Topic title')}<input id="topics-title" required maxlength="42" autocomplete="off"></label>
        <fieldset id="topics-colors"><legend>${t('Palette')}</legend></fieldset>
        <div class="topics-toolbar"><h3>${t('Subtopics')}</h3><button type="button" id="topics-more">${t('+ Add subtopic')}</button></div>
        <div id="topics-list"></div>
        <label class="topics-between"><input type="checkbox" id="topics-between"> ${t('Zoom out between subtopics')}</label>
        <p id="topics-error" role="alert"></p>
      </div>
      <footer><span id="topics-summary" aria-live="polite"></span><button type="submit" id="topics-create">${t('Create map')}</button></footer>
    </form>`;
  document.body.append(dialog);
  const find = id => dialog.querySelector('#topics-' + id);
  const list = find('list');
  const selector = find('parent');
  const topicTitle = find('title');
  let destinations, anchor;
  const chosen = () => destinations.get(selector.value);

  for (const [key, palette] of Object.entries(palettes)) {
    const choice = document.createElement('label');
    choice.innerHTML = `<input type="radio" name="topics-palette" value="${key}">
      <span class="theme-${key}">${palette.cards.map(color => `<i style="background:${color}"></i>`).join('')}</span>${palette.name}`;
    find('colors').append(choice);
  }

  function update() {
    const count = list.children.length;
    find('more').disabled = count >= 6;
    find('error').textContent = '';
    [...list.children].forEach((row, i) => {
      row.querySelector('span').textContent = String(i + 1).padStart(2, '0');
      row.querySelector('input').setAttribute('aria-label', (t('Subtopic') + ' ') + (i + 1));
      row.querySelector('textarea').setAttribute('aria-label', (t('Detail') + ' ') + (i + 1));
      const remove = row.querySelector('button');
      remove.disabled = count === 1;
      remove.setAttribute('aria-label', (t('Remove subtopic') + ' ') + (i + 1));
    });
    find('summary').textContent = t(count === 1 ? '{0} subtopic' : '{0} subtopics', count) + ' ' + t('· Auto return');
  }

  function addRow(title = '', body = '') {
    const row = document.createElement('div');
    row.className = 'topic-row';
    row.innerHTML = `<span></span><input required maxlength="36" placeholder="${t('Subtopic title')}" autocomplete="off">
      <button type="button" title="${t('Remove subtopic')}">×</button>
      <textarea maxlength="96" rows="2" placeholder="${t('Add a short detail (optional)')}"></textarea>`;
    row.querySelector('input').value = title;
    row.querySelector('textarea').value = body;
    row.querySelector('button').onclick = () => {
      const next = row.nextElementSibling || row.previousElementSibling;
      row.remove();
      update();
      next?.querySelector('input').focus();
    };
    list.append(row);
    update();
    return row;
  }

  function reset() {
    const { map, parent } = chosen();
    find('title-wrap').hidden = !!map;
    topicTitle.required = !map;
    topicTitle.value = parent?.node.title || t('The big idea');
    find('colors').hidden = !!map;
    find('create').textContent = map ? t('Add to map') : parent ? t('Create branch') : t('Create map');
    list.replaceChildren();
    if (map) addRow();
    else for (const [title, body] of examples) addRow(title, body);
  }

  find('close').onclick = () => dialog.close();
  selector.onchange = reset;
  find('more').onclick = () => addRow().querySelector('input').focus();
  find('form').onsubmit = event => {
    event.preventDefault();
    const { map, parent } = chosen();
    const title = topicTitle.value.trim();
    const details = [...list.children].map(row => ({
      title: row.querySelector('input').value.trim(),
      body: row.querySelector('textarea').value.trim().replace(/\s+/g, ' '),
    }));
    if ((!map && !title) || details.some(detail => !detail.title)) {
      find('error').textContent = t('Give each topic and subtopic a title.');
      return;
    }
    const layout = planLayout(getDeck(), map, details.length);
    if (!layout) {
      find('error').textContent = t('There is no room for more cards. Move or widen this map, or start a new branch.');
      return;
    }
    const theme = map ? (palettes[map.frame.theme] ? map.frame.theme : 'white') : find('form').elements['topics-palette'].value;
    const between = find('between').checked;
    dialog.close();
    insertTopic(deck => addMap(deck, { title, theme, details, between, map, parent, layout, anchor }));
    notify(t('Map ready. Double-click card text to edit it.'));
  };

  return function openTopics() {
    const deck = getDeck();
    anchor = getStopId();
    const { maps, leaves } = targets(deck);
    destinations = new Map([['', {}]]);
    selector.replaceChildren(new Option(t('New topic map'), ''));
    function options(label, entries, key) {
      if (!entries.length) return;
      const group = document.createElement('optgroup');
      group.label = label;
      for (const entry of entries) {
        destinations.set(entry.node.id, { [key]: entry });
        group.append(new Option(entry.node.title || t('Untitled'), entry.node.id));
      }
      selector.append(group);
    }
    options(t('Add cards to a map'), maps, 'map');
    options(t('Branch from a subtopic'), leaves, 'parent');
    find('location').hidden = destinations.size === 1;
    const current = [...maps, ...leaves].find(entry => entry.opening.id === anchor || entry.node.id === anchor);
    selector.value = current?.node.id || '';
    find('form').elements['topics-palette'].value = 'violet';
    find('between').checked = false;
    reset();
    dialog.showModal();
    const focus = chosen().map ? list.querySelector('input') : topicTitle;
    focus.focus();
    focus.select();
    dialog.querySelector('.topics-fields').scrollTop = 0;
  };
}
