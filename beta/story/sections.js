import { t } from '../i18n/index.js';
import { newSection } from '../core/model.js';
import { storyEntries } from '../core/story.js';

export const stopCount = n => t(n === 1 ? '{0} stop' : '{0} stops', n);

export function sectionCounts(entries) {
  const counts = new Map();
  for (const {node, ancestors} of entries) {
    if (node.type === 'section') counts.set(node.id, 0);
    else for (const id of ancestors) counts.set(id, counts.get(id) + 1);
  }
  return counts;
}

// The empty string is an explicit choice of top level. Only undefined inherits
// the active visit's section. Repeated visits can have different parents.
export function frameDestination(deck, anchorId, requested, entries = storyEntries(deck)) {
  const anchor = entries.find(({node}) => node.id === anchorId);
  const inherited = anchor?.node.type === 'section' && anchor.depth < 11 ? anchor.node : anchor?.parent;
  const id = requested ?? inherited?.id;
  const dest = id && entries.find(({node, depth}) => node.type === 'section' && node.id === id && depth < 11);
  return dest ? { section: dest.node, siblings: dest.node.children, expand: [...dest.ancestors, id] }
    : { section: null, siblings: deck.story, expand: [] };
}

export function sectionOptions(select, entries, title) {
  const names = new Map();
  select.replaceChildren(new Option(t('Top level'), ''));
  for (const {node, depth, ancestors} of entries) {
    if (node.type !== 'section') continue;
    names.set(node.id, title(node));
    const option = new Option([...ancestors, node.id].map(id => names.get(id)).join(' / '), node.id);
    option.disabled = depth >= 11;
    select.add(option);
  }
  return names;
}

// Validate the whole command before recording history. Remove in reverse index
// order, then append the original visits in story order, regardless of click order.
export function planSectionMove(deck, ids, sectionId, name) {
  const entries = storyEntries(deck);
  const selected = entries.filter(({node}) => ids.has(node.id) && node.type === 'stop');
  if (!selected.length || selected.length !== ids.size) return;
  const create = sectionId === null;
  if (create && !name?.trim()) return;
  const dest = frameDestination(deck, undefined, sectionId, entries);
  if (sectionId && !dest.section) return;
  if (!create && selected.every(row => row.siblings === dest.siblings)) return;
  const section = create ? newSection(name.trim().slice(0, 160)) : dest.section;
  const nodes = selected.map(row => row.node);
  const first = selected[0];
  return {
    nodes, section, expand: create ? [section.id] : dest.expand,
    apply() {
      for (let i = selected.length - 1; i >= 0; i--) {
        const {siblings, index} = selected[i];
        siblings.splice(index, 1);
      }
      // Group free stops in place when they already lie at the top level.
      if (create) deck.story.splice(first.parent ? deck.story.length : first.index, 0, section);
      (section?.children ?? deck.story).push(...nodes);
    },
  };
}

export function openSectionAssignment({deck, title, icon, labels, frameSet, destination, commit}) {
  const dialog = document.createElement('dialog');
  dialog.className = 'utility-dialog';
  dialog.id = 'section-dialog';
  dialog.setAttribute('aria-labelledby', 'section-title');
  dialog.innerHTML = `
    <div class="dialog-heading">
      <h2 id="section-title">${t('Assign stops to sections')}</h2>
      <button id="section-close" class="icon-button" aria-label="${t('Close')}">${icon('close')}</button>
    </div>
    <div class="section-tools">
      <span role="status" id="section-count"></span>
      <button id="section-all">${t('Select all')}</button>
      <button id="section-none">${t('Deselect all')}</button>
    </div>
    <p>${t('Select stops or whole groups. Shift-click to select a range.')}</p>
    <div id="section-stops" role="group" aria-label="${t('Story stops')}"></div>
    <div class="section-controls">
      <label>${t('Destination')}<select id="section-target"></select></label>
      <label hidden>${t('Section name')}<input id="section-name" maxlength="160" type="text"></label>
    </div>
    <p id="section-hint" role="status"></p>
    <div class="section-actions">
      <button id="section-cancel">${t('Cancel')}</button>
      <button id="section-move">${t('Move')}</button>
    </div>`;
  const el = key => dialog.querySelector('#section-' + key);
  const entries = storyEntries(deck);
  const steps = entries.filter(({node}) => node.type === 'stop');
  const target = el('target'), input = el('name'), list = el('stops');
  const names = sectionOptions(target, entries, title);
  const prompt = new Option(t('Choose destination…'), '?');
  prompt.disabled = true;
  target.prepend(prompt);
  target.add(new Option(t('New section…'), '+'));
  target.value = destination ?? (names.size ? '?' : '+');
  const checks = [], groups = [];
  let previous;
  function refresh() {
    const chosen = steps.filter((_, i) => checks[i].checked);
    el('count').textContent = t('{0} of {1} selected', chosen.length, steps.length);
    el('none').disabled = !chosen.length;
    el('all').disabled = chosen.length === steps.length;
    for (const {box, members} of groups) {
      box.checked = members.every(item => item.checked);
      box.indeterminate = !box.checked && members.some(item => item.checked);
    }
    const create = target.value === '+';
    const same = chosen.length && chosen.every(row => (row.parent?.id ?? '') === target.value);
    input.parentElement.hidden = !create;
    el('hint').textContent = same ? t('These stops already belong to this destination.')
      : create ? t('The new section will be created at the top level.')
      : t('The selected stops will move to the end of the destination in story order.');
    el('move').disabled = !chosen.length || same || target.value === '?' || (create && !input.value.trim());
  }
  function toggle(boxes, value) {
    boxes.forEach(box => { box.checked = value; });
    previous = undefined;
    refresh();
  }
  function addRow(group, label, detail) {
    const row = document.createElement('label');
    row.className = group ? 'section-group' : 'section-stop';
    const box = document.createElement('input');
    box.type = 'checkbox';
    const text = document.createElement('span'), small = document.createElement('small');
    text.textContent = label;
    small.textContent = detail;
    row.append(box, text, small);
    list.append(row);
    return box;
  }
  steps.forEach(({node, ancestors, parent}, index) => {
    if (!index || parent !== steps[index - 1].parent) {
      const path = ancestors.map(id => names.get(id)).join(' / ') || t('Top level');
      const box = addRow(true, path, '');
      const members = [];
      groups.push({box, members});
      box.onclick = () => toggle(members, box.checked);
    }
    const check = addRow(false, (index + 1) + ' · ' + title(node), t(labels[node.target.type]));
    check.checked = node.target.type === 'frame' && frameSet.has(node.target.frameId);
    check.value = node.id;
    check.onclick = event => {
      if (event.shiftKey && previous !== undefined) {
        for (let i = Math.min(previous, index); i <= Math.max(previous, index); i++) checks[i].checked = check.checked;
      }
      previous = index;
      refresh();
    };
    groups.at(-1).members.push(check);
    checks.push(check);
  });
  for (const {box, members} of groups) box.parentElement.lastElementChild.textContent = stopCount(members.length);
  el('all').onclick = () => toggle(checks, true);
  el('none').onclick = () => toggle(checks, false);
  target.onchange = input.oninput = refresh;
  el('move').onclick = () => {
    const ids = new Set(checks.filter(box => box.checked).map(box => box.value));
    const plan = planSectionMove(deck, ids, target.value === '+' ? null : target.value, input.value);
    if (!plan || !commit(plan)) {
      el('hint').textContent = t('The story changed. Reopen Sections.');
      el('move').disabled = true;
      return;
    }
    dialog.close();
  };
  el('cancel').onclick = el('close').onclick = () => dialog.close();
  dialog.onclose = () => dialog.remove();
  refresh();
  document.body.append(dialog);
  dialog.showModal();
  checks.find(box => box.checked)?.scrollIntoView({block: 'nearest'});
}
