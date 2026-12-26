import { t } from '../i18n/index.js';
import { parseDeck, headingObjects } from '../core/model.js';
import { storySteps } from '../core/story.js';

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const normalize = deck => parseDeck(JSON.stringify(deck));
const titleCase = word => word[0].toUpperCase() + word.slice(1);

// Audience HTML and hosted viewers both receive the original media bytes.
// Include every frame, even when it has no stop in the current story.
export function mediaDisclosure(deck) {
  let images = 0, clips = 0;
  let backgrounds = Number(deck.backdrop?.kind === 'photo');
  for (const frame of deck.frames) {
    if (frame.backdrop?.kind === 'photo') backgrounds++;
    for (const item of frame.items) {
      if (!item.src) continue;
      if (item.type === 'image' && (item.zoom != null || item.cropX != null ||
          item.cropY != null || item.mask)) images++;
      if ((item.type === 'audio' || item.type === 'video') && (item.clipStart || item.clipEnd)) clips++;
    }
  }
  const sources = [
    images && t(images === 1 ? '{0} cropped or masked image' : '{0} cropped or masked images', images),
    backgrounds && t(backgrounds === 1 ? '{0} background photo' : '{0} background photos', backgrounds),
    clips && t(clips === 1 ? '{0} trimmed clip' : '{0} trimmed clips', clips),
  ].filter(Boolean);
  return sources.length ? (t('Originals included for') + ' ') + sources.join(', ') +
    t('. Recipients can recover hidden areas or trimmed sections. Replace sensitive files first.') : '';
}

// Keep the inputs immutable. Replaying a merge with a choice per stable
// field path allows unrelated changes to survive either resolution.
export function mergeDecks(base, local, remote, choices = new Map()) {
  const fields = [];
  function choose(path, ours, theirs) {
    const key = JSON.stringify(path);
    fields.push({key, path, ours, theirs});
    return choices.get(key) === 'local' ? ours : theirs;
  }
  function merge(before, ours, theirs, path = []) {
    if (same(ours, theirs) || same(ours, before)) return theirs;
    if (same(before, theirs)) return ours;
    const values = [before, ours, theirs];
    if (values.every(Array.isArray)) {
      const key = row => row.id ?? row.itemId;
      if (values.every(list => list.every(row => row && key(row)))) {
        const [old, left, right] = values.map(list => new Map(list.map(row => [key(row), row])));
        const common = id => old.has(id) && left.has(id) && right.has(id);
        const [initial, mine, saved] = values.map(list => list.map(key).filter(common));
        const reordered = !same(initial, mine);
        const concurrent = !same(initial, saved);
        const localOrder = reordered && concurrent && !same(mine, saved)
          ? choose([...path, 'order'], mine, saved) === mine : reordered && !concurrent;
        const order = [...new Set(localOrder
          ? [...left.keys(), ...right.keys()] : [...right.keys(), ...left.keys()])];
        return order.flatMap(id => {
          if (old.has(id) && (!left.has(id) || !right.has(id))) {
            if (same(old.get(id), left.get(id) ?? right.get(id))) return [];
            const kept = choose([...path, id], left.get(id), right.get(id));
            return kept ? [kept] : [];
          }
          return [merge(old.get(id), left.get(id), right.get(id), [...path, id])];
        });
      }
    } else if (values.every(value => value && typeof value === 'object' && !Array.isArray(value))) {
      const keys = new Set([...Object.keys(ours), ...Object.keys(theirs)]);
      return Object.fromEntries([...keys].map(key => [key, merge(before[key], ours[key], theirs[key], [...path, key])]));
    }
    return choose(path, ours, theirs);
  }

  // A route switch swaps the active visits with a stored story and rewrites
  // internal links. Merge that transaction as a unit, independently of artwork.
  if ([local, remote].some(d => !same(d.routes, base.routes) || d.activeRouteId !== base.activeRouteId)) {
    const split = ({ story, routes, activeRouteId, frames, ...rest }) => {
      const jumps = [];
      const art = frames.map(frame => ({ ...frame, items: frame.items.map(({jumpId, ...item}) => {
        if (jumpId) jumps.push([item.id, jumpId]);
        return item;
      }) }));
      jumps.sort(([a], [b]) => a.localeCompare(b));
      return [{ ...rest, frames: art }, { story, routes, activeRouteId, jumps }];
    };
    const [[a, before], [b, ours], [c, theirs]] = [base, local, remote].map(split);
    const art = merge(a, b, c);
    const { jumps, ...route } = same(ours, theirs) || same(ours, before) ? theirs :
      same(theirs, before) ? ours : choose(['Routes, visits and links'], ours, theirs);
    const targets = new Map(jumps);
    const frames = art.frames.map(frame => ({ ...frame, items: frame.items.map(item =>
      targets.has(item.id) && !item.href ? {...item, jumpId: targets.get(item.id)} : item) }));
    return {deck: normalize({...art, ...route, frames}), conflicts: fields.length, fields};
  }

  // Compare stop content independently of where it appears in nested sections.
  function flatten(deck) {
    const rows = [];
    function add(nodes, parent = null) {
      for (const { children, ...node } of nodes) {
        rows.push({ ...node, parent });
        if (children) add(children, node.id);
      }
    }
    add(deck.story);
    return { ...deck, story: rows };
  }
  const deck = merge(flatten(base), flatten(local), flatten(remote));
  const rows = deck.story;
  const byId = new Map(rows.map(({ parent, ...row }) =>
    [row.id, row.type === 'section' ? { ...row, children: [] } : row]));
  deck.story = [];
  for (const row of rows) {
    const siblings = byId.get(row.parent)?.children ?? deck.story;
    siblings.push(byId.get(row.id));
  }
  // Opposite section moves can form a cycle. Offer intact stories in that case.
  let count = 0;
  const visit = nodes => nodes.forEach(node => { count++; if (node.children) visit(node.children); });
  visit(deck.story);
  if (count !== rows.length) {
    deck.story = choose(['Story structure'], local.story, remote.story);
  }
  return { deck: normalize(deck), conflicts: fields.length, fields };
}

const node = (tag, text, className) => {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  if (className) element.className = className;
  return element;
};
const shareURL = token => new URL('./#share=' + encodeURIComponent(token), location.href).href;
const ownerKey = 'orbit.sharedOwners';
function rememberedOwners() {
  try {
    const list = JSON.parse(localStorage.getItem(ownerKey));
    return Array.isArray(list) ? list.filter(row => typeof row?.token === 'string') : [];
  } catch { return []; }
}
function remember(token, details) {
  const prior = rememberedOwners();
  const list = prior.filter(row => row.token !== token);
  if (details) list.unshift({ ...prior.find(row => row.token === token), token, ...details });
  try {
    localStorage.setItem(ownerKey, JSON.stringify(list));
    return true;
  } catch { return false; }
}

function ownerLink(owner, revision) {
  const fixed = owner.mode === 'fixed';
  const label = fixed ? t('Fixed publication') : t('Working deck');
  const link = node('a', (t('Manage') + ' ') + label.toLowerCase() + ' ↗', 'share-counterpart');
  link.href = shareURL(owner.token);
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  const details = [];
  if (owner.sourceRevision) details.push('From local r' + owner.sourceRevision);
  if (owner.revision) details.push((fixed ? t('Viewers see r') : t('Last seen at hosted r')) + owner.revision);
  if (revision > owner.sourceRevision) details.push('Local r' + revision + (' ' + t('has separate changes')));
  const row = node('div', '', 'share-fork');
  row.append(link, node('small', details.join(' · ')));
  return row;
}

// Normalize nested geometry, effects and style records, then allow only
// rendering fields. Never post source cells, layer names or inactive routes.
export function publication(deck) {
  const pick = (obj, keys) => Object.fromEntries(keys.split(' ').filter(k => Object.hasOwn(obj, k))
    .map(k => [k, obj[k]]));
  const project = normalize(deck);
  const result = pick(project, 'version title backdrop connections');
  result.frames = project.frames.map(frame => ({
    ...pick(frame, 'id title subtitle eyebrow theme illustration x y w h free backdrop headings headingIds layout'),
    items: frame.items.map(item => pick(item, 'id type x y w h color text direction align spacing fontSize weight ' +
      'rotation opacity jumpId href fontFamily italic underline lineHeight valign src zoom cropX cropY flipX flipY ' +
      'poster clipStart clipEnd variant ink strokeWidth strokeColor pressure mask filter brightness contrast loop muted playOnEntry runs')),
  }));
  function stop(node) {
    if (node.type === 'section') return { ...pick(node, 'id type title'), children: node.children.map(stop) };
    return pick(node, 'id type title target stage transition poses effects visibility');
  }
  result.story = project.story.map(stop);
  return result;
}

export function setupSharing({ getDeck, getObjectId, getSource, replaceRemote, notify, getStopId, showViewer, canSync }) {
  const fragment = location.hash;
  const active = () => fragment.startsWith('#share=');
  const secret = fragment.slice('#share='.length);
  let session, role, mode, base, revision, pending, review, stopped = false;
  const backups = [];
  let presence, nextPulse, reviewButton, draft;
  const reader = () => role === 'viewer' || role === 'reviewer';
  let comments = [], links = [], timer, busy = false, postingId;
  const dialog = node('dialog', '', 'utility-dialog sharing');
  dialog.id = 'sharing-dialog';
  dialog.setAttribute('aria-labelledby', 'share-heading');
  document.body.append(dialog);
  const find = id => dialog.querySelector('#' + id);
  const status = document.getElementById('save-status');
  const statusText = (message, warning = false) => {
    const label = (t('Hosted ·') + ' ') + message;
    status.querySelector('span').textContent = label;
    status.title = label;
    status.classList.toggle('save-error', warning);
    if (find('share-sync')) find('share-sync').textContent = label;
  };
  const message = text => { if (find('share-message')) find('share-message').textContent = text; };
  function button(label, fn) {
    const b = node('button', label);
    b.type = 'button';
    b.onclick = () => run(b, fn);
    return b;
  }
  function shell(title, html, blocked = false) {
    dialog.innerHTML = `<div class="dialog-heading"><h2 id="share-heading">${title}</h2>
      ${blocked ? '' : '<button type="button" class="icon-button" aria-label="' + t('Close sharing') + '">×</button>'}</div>
      <div class="share-content">${html}<p id="share-message" role="status"></p></div>`;
    dialog.oncancel = event => { if (blocked) event.preventDefault(); };
    if (!blocked) dialog.querySelector('.icon-button').onclick = () => dialog.close();
    if (!dialog.open) dialog.showModal();
  }
  dialog.addEventListener('keydown', event => event.stopPropagation());
  function block(text, retry = false) {
    if (!dialog.isConnected) document.body.append(dialog);
    document.body.classList.add('share-blocked');
    for (const el of document.querySelectorAll('dialog[open]')) if (el !== dialog) el.close();
    shell(t('Shared presentation'), `<p id="share-info"></p><div class="share-row">
      ${retry ? '<button id="share-retry">' + t('Try again') + '</button>' : ''}
      <a href="./">${t('Back to local decks')}</a></div>`, true);
    find('share-info').textContent = text;
    if (retry) find('share-retry').onclick = () => location.reload();
  }
  function revoke() {
    stopped = true;
    clearTimeout(timer);
    remember(secret);
    pending = base = review = draft = undefined;
    backups.length = 0;
    if (reader()) document.body.replaceChildren(dialog);
    document.title = t('Orbit · Access ended');
    block(t('This link is no longer available. Ask the owner for a new invitation.'));
  }
  async function request(path, method = 'GET', body, token = session) {
    const headers = { Accept: 'application/json' };
    if (token) headers['X-Orbit-Token'] = token;
    if (body) headers['Content-Type'] = 'application/json';
    const response = await fetch('./api/' + path, {
      method, headers, body: JSON.stringify(body), cache: 'no-store', signal: AbortSignal.timeout(15000),
    });
    const data = await response.json().catch(() => ({}));
    if (response.status === 403 && active()) {
      if (token === secret) revoke();
      else session = secret; // Retry with the invitation after a session expires.
    }
    if (response.status === 409 && data.deck) return data;
    if (!response.ok || !response.headers.get('Content-Type')?.includes('application/json')) {
      const error = new Error(data.error || 'Sharing is unavailable on this server. Your local decks stay on this device.');
      error.code = response.status;
      throw error;
    }
    return data;
  }
  async function run(control, action) {
    if (control.disabled || stopped) return;
    control.disabled = true;
    message('');
    try { await action(); }
    catch (error) { message(error.message); }
    finally { control.disabled = false; }
  }
  const bind = (id, fn) => { const el = find(id); el.onclick = () => run(el, fn); };

  function showHosted(parent, project, revision) {
    const matches = rememberedOwners().filter(row => row.project === project);
    if (!matches.length) return;
    parent.append(node('small', t('Local original · private owner access')));
    for (const owner of matches) parent.append(ownerLink(owner, revision));
  }

  function showOwners(source) {
    const list = find('share-owners');
    const owners = rememberedOwners();
    list.replaceChildren();
    if (owners.length) list.append(node('h3', t('Your hosted copies · private owner access')));
    for (const owner of owners) {
      const current = source?.project && source.project === owner.project;
      const row = ownerLink(owner, current ? source.sourceRevision : undefined);
      row.prepend(node('strong', (current ? (t('This deck ·') + ' ') : '') + (owner.title || t('Untitled presentation'))));
      list.append(row);
    }
  }

  function backup(token) {
    const link = node('a');
    link.download = 'orbit-private-owner.txt';
    link.href = URL.createObjectURL(new Blob([
      'Private Orbit owner link. Anyone with this link can manage or delete the hosted deck.\n' +
      'Open this URL in your browser to recover access. Keep it private.\n\n' + shareURL(token) + '\n',
    ], { type: 'text/plain' }));
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 5000);
  }

  const issuedLink = `<div id="share-issued" hidden><label id="share-kind" for="share-link"></label>
    <div class="share-row"><input readonly id="share-link"><button id="share-copy">${t('Copy link')}</button></div></div>`;
  function issue(link) {
    find('share-kind').textContent = titleCase(link.role) + ' link · ' + String(link.id).slice(-6) + (' ' + t('· Copy now'));
    find('share-link').value = shareURL(link.token);
    find('share-link').dataset.linkId = link.id;
    find('share-issued').hidden = false;
    find('share-link').select();
    bind('share-copy', async () => {
      find('share-link').select();
      try {
        await navigator.clipboard.writeText(find('share-link').value);
        find('share-kind').textContent = t('Link copied');
      } catch { find('share-kind').textContent = t('Copy the selected link manually'); }
    });
  }

  async function localDialog() {
    shell(t('Share this presentation'), `
      <div id="share-start" class="share-card">
        <h3>${t('Local deck ·')} <span id="share-title"></span></h3>
        <p id="share-source"></p>
        <p>${t('Upload a separate copy to this server. Later local edits stay here.')}</p>
        <fieldset id="share-mode"><legend>${t('What should people see?')}</legend>
          <label><input type="radio" name="mode" value="fixed"><span><strong>${t('Fixed publication')}</strong>${t('Viewers stay on this version. Notes and comments stay off the server.')}</span></label>
          <label><input type="radio" name="mode" value="working" checked><span><strong>${t('Shared working deck')}</strong>${t('Viewers follow hosted edits. Owners and editors can read speaker notes and comments. Reviewers can comment without seeing notes.')}</span></label>
        </fieldset>
        <p id="share-roles">${t('Anyone with a viewer link and site access receives the whole canvas and original media, without notes or comments. Remote pictures can change.')}</p>
        <p id="share-originals" class="share-media" hidden></p>
        <div class="share-row"><button id="share-cancel">${t('Cancel')}</button>
          <button id="share-create" disabled aria-describedby="share-roles share-originals" class="share-primary">${t('Create working deck')}</button></div>
      </div>
      <div class="share-card" id="share-created" hidden>
        <h3>${t('Hosted copy created · you’re still editing locally')}</h3>
        <p id="share-result"></p>
        ${issuedLink}
        <p>${t('Save your private owner link. Open the URL in the file to recover access in another browser. Anyone with it can delete this copy.')}</p>
        <button id="share-backup">${t('Download private owner link')}</button>
        <a id="share-owner" class="share-primary" target="_blank" rel="noopener noreferrer">${t('Open shared editor ↗')}</a>
      </div>
      <div id="share-owners"></div>`);
    const deck = structuredClone(getDeck());
    find('share-title').textContent = deck.title;
    showMedia(deck);
    if (!find('share-originals').hidden) find('share-originals').append((' ' + t('For rendered slides, use Export → Sanitized audience.')));
    const create = find('share-create'), choices = find('share-mode');
    const fixed = () => choices.querySelector(':checked').value === 'fixed';
    choices.onchange = () => { create.textContent = fixed() ? t('Publish fixed version') : t('Create working deck'); };
    find('share-cancel').onclick = () => dialog.close();
    showOwners();
    let source;
    try {
      source = await getSource?.();
    } catch (error) {
      if (create.isConnected) message(error.message);
      return;
    }
    if (!create.isConnected) return;
    find('share-source').textContent = source ? (t('Local original · revision') + ' ') + source.sourceRevision : t('Current local draft');
    showOwners(source);
    create.disabled = false;
    bind('share-create', async () => {
      const mode = fixed() ? 'fixed' : 'working';
      const close = dialog.querySelector('.icon-button'), cancel = find('share-cancel');
      choices.disabled = cancel.disabled = close.disabled = true;
      dialog.oncancel = event => event.preventDefault();
      message(t('Checking sharing service…'));
      let state;
      try {
        const service = await request('status').catch(error => {
          if (error.code) throw error;
          throw Error(t('Cannot reach the sharing service. Reconnect or use Export for an offline copy.'));
        });
        if (!service.enabled || !(service.modes ?? ['working']).includes(mode))
          throw Error(t('This server needs an update to share this version.'));
        message(t('Uploading hosted copy…'));
        state = await request('decks', 'POST', { mode, deck: fixed() ? publication(deck) : normalize(deck) });
      } finally {
        choices.disabled = cancel.disabled = close.disabled = false;
        dialog.oncancel = null;
        message('');
      }
      const { token, revision } = state;
      const saved = remember(token, { title: deck.title, mode, revision, ...source });
      showOwners(source);
      if (!saved) message(t('Download the owner link now. This browser could not save it.'));
      find('share-start').hidden = true;
      find('share-created').hidden = false;
      find('share-result').textContent = fixed()
        ? (t('Viewers stay on fixed revision') + ' ') + revision + t('. Publish again for a new link.')
        : (t('Working deck · revision') + ' ') + revision + t('. Open the shared editor to invite people and make live edits.');
      find('share-owner').href = shareURL(token);
      bind('share-backup', () => backup(token));
      if (fixed()) {
        find('share-owner').textContent = t('Manage fixed publication ↗');
        issue(state.viewer);
      } else find('share-owner').focus();
    });
  }

  function showMedia(deck) {
    const warning = dialog.querySelector('.share-media');
    if (!warning) return;
    warning.textContent = mediaDisclosure(deck);
    warning.hidden = !warning.textContent;
  }

  function showLinks() {
    const list = find('share-links');
    if (!list) return;
    list.replaceChildren();
    for (const link of links) {
      const row = node('div', '', 'share-row');
      const remove = button(t('Revoke'), async () => {
        await request('links/' + encodeURIComponent(link.id), 'DELETE');
        links = links.filter(item => item.id !== link.id);
        if (find('share-link')?.dataset.linkId === String(link.id)) {
          find('share-issued').hidden = true;
          find('share-link').value = '';
        }
        showLinks();
        message(t('Link revoked.'));
      });
      remove.dataset.revoke = link.id;
      row.append(node('span', titleCase(link.role) + ' · ' + String(link.id).slice(-6)), remove);
      list.append(row);
    }
  }

  function showPresence() {
    const list = find('share-presence');
    if (!list || !presence) return;
    const counts = Object.entries(presence).map(([kind, count]) => count + ' ' + kind + (count === 1 ? '' : 's'));
    list.textContent = counts.length ? (t('Active tabs ·') + ' ') + counts.join(' · ') : t('No recent activity');
  }

  function showComments() {
    const list = find('share-comments');
    if (!list) return;
    list.replaceChildren();
    const deck = getDeck();
    const labels = new Map(), frames = new Map(deck.frames.map(f => [f.id, f.title]));
    const short = text => text.replace(/\s+/g, ' ').slice(0, 55);
    storySteps(deck).forEach((stop, index) => {
      const name = stop.title || frames.get(stop.target.frameId) || stop.target.type;
      labels.set('stop:' + stop.id, (t('Stop') + ' ') + (index + 1) + ' · ' + short(name));
    });
    deck.frames.forEach((frame, index) => {
      const prefix = frame.free ? t('Canvas') : (t('Frame') + ' ') + (index + 1) + ' · ' + short(frame.title);
      labels.set('object:' + frame.id, prefix);
      for (const heading of headingObjects(frame)) {
        labels.set('object:' + heading.id, prefix + ' · ' + titleCase(heading.field) + ' · ' + short(heading.text));
      }
      frame.items.forEach((item, i) => labels.set('object:' + item.id,
        prefix + ' · ' + titleCase(item.type) + ' ' + (i + 1) + (item.text ? ' · ' + short(item.text) : '')));
    });
    const target = find('share-target');
    const currentStop = reader() ? document.getElementById('presentation-progress')?.dataset.stopId : getStopId();
    const currentObject = !reader() && getObjectId?.();
    const selected = draft?.target || target.value ||
      (currentObject ? 'object:' + currentObject : currentStop ? 'stop:' + currentStop : '');
    target.replaceChildren(...[...labels].map(([value, name]) => new Option(name, value)));
    if (selected && !labels.has(selected)) target.add(new Option(t('Target unavailable · choose another'), selected));
    if (selected) target.value = selected;
    const check = () => { find('share-post').hidden = !labels.has(target.value); };
    target.onchange = check;
    check();
    for (const comment of comments) {
      const card = node('article', '', 'share-card');
      const row = node('div', '', 'share-row');
      const resolve = button(comment.resolved ? t('Reopen') : t('Resolve'), async () => {
        const result = await request('comments/' + encodeURIComponent(comment.id), 'PUT', { resolved: !comment.resolved });
        comments = result.comments;
        showComments();
      });
      resolve.dataset.resolve = comment.id;
      card.classList.toggle('resolved', comment.resolved);
      row.append(node('strong', comment.author), resolve);
      const key = comment.objectId ? 'object:' + comment.objectId : 'stop:' + comment.stopId;
      const label = labels.get(key) || (comment.objectId ? t('Removed object') : t('Stop outside this route or removed'));
      const anchor = node('small', label);
      anchor.dataset.anchor = key;
      card.append(row, anchor, node('p', comment.text));
      list.append(card);
    }
  }

  function conflictBackup(label, deck, name) {
    return button(label, () => {
      const link = node('a');
      link.download = 'orbit-' + name + '.orbit';
      link.href = URL.createObjectURL(new Blob([JSON.stringify(deck)], { type: 'application/json' }));
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 5000);
    });
  }

  function beginReview(before, local, remote, result) {
    review = {before, local, remote, ...result, choices: new Map()};
    backups.unshift({ local, remote });
    notify(t('Conflicting changes. Choose which values to keep in Share.'));
    showConflicts();
  }

  function applyChoices() {
    const {before, local, remote, choices, deck: preview} = review;
    const chosen = mergeDecks(before, local, remote, choices);
    if (chosen.fields.some(field => !choices.has(field.key))) {
      review.fields = chosen.fields;
      showConflicts();
      return;
    }
    // Editing remains available while Share is closed. Rebase the choices
    // over any newer input and flag collisions instead of overwriting it.
    const current = normalize(getDeck());
    const result = mergeDecks(preview, chosen.deck, current);
    review = undefined;
    if (result.conflicts) beginReview(preview, chosen.deck, current, result);
    replaceRemote(structuredClone(result.deck), false);
    pending = same(result.deck, base) ? undefined : result.deck;
    showComments();
    showConflicts();
    synced();
    schedule(0);
  }

  function showConflicts() {
    const panel = find('share-conflicts');
    if (!panel) return;
    panel.replaceChildren();
    if (review) {
      panel.append(node('h3', t('Resolve changes')),
        node('p', t('Choose one value for each field. Sync resumes when you apply your choices.')));
      const apply = button(t('Apply choices'), applyChoices);
      apply.id = 'share-apply';
      apply.className = 'share-primary';
      const check = () => { apply.disabled = review.fields.some(field => !review.choices.has(field.key)); };
      for (const {key, path, ours, theirs} of review.fields) {
        const card = node('fieldset', '', 'share-card');
        card.append(node('legend', path.join(' › ')));
        for (const [which, label, value] of [['local', t('Keep mine'), ours], ['remote', t('Keep shared'), theirs]]) {
          const option = node('label');
          const radio = node('input');
          radio.type = 'radio';
          radio.name = key;
          radio.value = which;
          radio.checked = review.choices.get(key) === which;
          radio.onchange = () => { review.choices.set(key, which); check(); };
          const text = value === undefined ? '(deleted)' : value === '' ? '(empty)' :
            typeof value === 'string' ? value : JSON.stringify(value);
          option.append(radio, node('strong', label), node('span', text.length > 2000 ? text.slice(0, 2000) + '…' : text));
          card.append(option);
        }
        panel.append(card);
      }
      check();
      panel.append(apply);
    }
    if (backups.length) panel.append(node('small', t('Both original copies include private notes. Download before leaving this tab.')));
    backups.forEach(({local, remote}, index) => {
      const row = node('div', '', 'share-row');
      const suffix = index ? ' · earlier ' + index : '';
      row.append(conflictBackup(t('Download conflicting edits') + suffix, local, 'conflict'),
        conflictBackup(t('Download shared copy') + suffix, remote, 'shared'));
      panel.append(row);
    });
  }

  function remoteDialog() {
    const owner = role === 'owner', fixed = mode === 'fixed';
    shell(fixed ? t('Manage fixed publication') : reader() ? 'Review &amp; comments' : 'Working deck · Share &amp; comments', `
      <div class="share-row"><span id="share-sync"></span><a href="./">${t('Local decks')}</a></div>
      ${fixed ? '<h3 id="share-publication"></h3><p>' + t('Viewers stay on this revision. To change it, publish a new version from your local deck.') + '</p>' :
        '<small id="share-presence" title="' + t('Sessions active in the past 20 seconds, including this tab') + '"></small><div id="share-conflicts"></div>'}
      ${fixed || reader() ? '' : '<p>' + t('Viewers follow synced changes here. Keep this tab open until synced. Resolve conflicting changes here.') + '</p>'}
      ${owner ? `<section class="share-card"><h3>${t('Invite people')}</h3>
        <p>${t('Anyone with the link and site access can use it.')} ${fixed ? '' : (t('Owners and editors can read speaker notes and comments. Reviewers receive the same canvas and media as viewers and can read, post and resolve comments without seeing notes.') + ' ')}${t('Viewers receive the whole canvas and original media without notes or comments.')}</p>
        <p class="share-media" hidden></p>
        <div class="share-row"><button id="share-viewer">${t('Viewer link')}</button>${fixed ? '' : '<button id="share-reviewer">' + t('Reviewer link') + '</button><button id="share-editor">' + t('Editor link') + '</button>'}</div>
        ${issuedLink}<div id="share-links"></div></section>
        <p>${t('Keep this owner URL private. Open it to recover access in another browser.')}</p>
        <button id="share-backup">${t('Download private owner link')}</button>` : `
        <p>${t('Owners, editors and reviewers can read and resolve comments. Only owners and editors see speaker notes and can edit. Viewers receive the whole canvas and original media without notes or comments.')}</p>
        <p class="share-media" hidden></p>`}
      ${fixed ? '' : `<form id="share-form"><h3>${t('Comments')}</h3><label for="share-target">${t('Comment on a stop, frame or object')}</label><select id="share-target"></select>
        <input aria-label="${t('Display name')}" placeholder="${t('Display name')}" maxlength="80" id="share-author" required>
        <textarea id="share-text" aria-label="${t('Comment')}" rows="2" placeholder="${t('Leave a comment')}" required maxlength="2000"></textarea>
        <button id="share-post" class="share-primary" type="submit">${t('Post comment')}</button>
      </form><div id="share-comments"></div>`}
      ${owner ? '<button class="share-danger" id="share-delete">' + t('Delete hosted copy') + '</button>' : ''}`, fixed);
    find('share-sync').textContent = status.title;
    showMedia(fixed ? base : getDeck());
    if (fixed) find('share-publication').textContent = base.title;
    if (owner) manageLinks(fixed);
    if (fixed) return;
    showPresence();
    showConflicts();
    const form = find('share-form'), authorInput = find('share-author'), textInput = find('share-text');
    try { authorInput.value = sessionStorage.getItem('orbit.commentName') || ''; } catch {}
    if (draft) {
      authorInput.value = draft.author;
      textInput.value = draft.text;
    }
    form.oninput = () => {
      postingId = undefined;
      draft = {author: authorInput.value, text: textInput.value, target: find('share-target').value};
    };
    form.onsubmit = event => {
      event.preventDefault();
      run(find('share-post'), async () => {
        const author = authorInput.value.trim();
        const text = textInput.value.trim();
        const [kind, id] = find('share-target').value.split(':');
        if (!author || !text || !id) return message(t('Choose a target, enter a name and a comment.'));
        if (pending) return message(t('Wait for your edits to sync, then post again.'));
        const anchor = kind === 'stop' ? {stopId: id} : {objectId: id};
        postingId ??= [...crypto.getRandomValues(new Uint32Array(4))].join('-');
        const requestId = postingId;
        const result = await request('comments', 'POST', { author, text, ...anchor, requestId });
        if (stopped) return;
        try { sessionStorage.setItem('orbit.commentName', author); } catch {}
        comments = result.comments;
        if (requestId === postingId) {
          draft = postingId = undefined;
          find('share-text').value = '';
        }
        showComments();
      });
    };
    showComments();
  }

  function manageLinks(fixed) {
    bind('share-backup', () => backup(secret));
    showLinks();
    for (const kind of (fixed ? ['viewer'] : ['editor', 'reviewer', 'viewer'])) bind('share-' + kind, async () => {
      const link = await request('links', 'POST', { role: kind });
      links.push({ id: link.id, role: link.role });
      showLinks();
      issue(link);
    });
    bind('share-delete', async () => {
      if (!confirm('Delete this hosted copy and all its links and comments? Your local decks will stay on this device.')) return;
      await request('deck', 'DELETE');
      stopped = true;
      pending = undefined;
      remember(secret);
      location.replace('./');
    });
  }

  function synced() {
    const label = (mode === 'fixed' ? t('Fixed') : t('Working')) + ' · r' + revision;
    if (role === 'viewer') {
      document.title = base.title + ' · ' + label;
      return;
    }
    if (role === 'owner') {
      const prev = rememberedOwners().find(row => row.token === secret);
      if (prev?.revision !== revision || prev?.title !== base.title || prev?.mode !== mode)
        remember(secret, { title: base.title, revision, mode });
    }
    const share = document.getElementById('share-now');
    share?.classList.toggle('share-conflict', !!review);
    if (reviewButton) reviewButton.textContent = (t('Comments ·') + ' ') + comments.filter(c => !c.resolved).length;
    if (review) return statusText(t('Conflict · Open Share'), true);
    statusText(pending ? t('Syncing…') : titleCase(role) + (' ' + t('· Synced ·') + ' ') + label);
  }

  function schedule(delay) {
    clearTimeout(timer);
    if (!stopped) timer = setTimeout(sync, delay);
  }
  async function sync() {
    if (busy || stopped || !session) return;
    busy = true;
    let delay = 1800;
    try {
      // A disputed revision must not be written before the editor decides.
      // Keep polling for revocation, comments and presence during review.
      const sent = !review && session !== secret && pending;
      const pulse = presence && Date.now() >= nextPulse;
      const since = review?.seen ?? revision;
      const state = session === secret ? await request('session', 'POST', {}, secret)
        : sent ? await request('deck', 'PUT', { deck: sent, revision })
        : pulse ? await request('presence', 'POST', {since})
        : await request('deck?since=' + since);
      if (stopped) return;
      if (state.token) session = state.token;
      if (pulse && !sent) nextPulse = Date.now() + 6000;
      presence = state.presence;
      showPresence();
      if (!same(comments, state.comments)) {
        comments = state.comments;
        showComments();
      }
      if (!same(links, state.links)) {
        links = state.links;
        showLinks();
      }
      if (sent && !state.error) {
        // The user can keep typing while the write is in flight.
        base = sent;
        revision = state.revision;
        if (pending === sent) pending = undefined;
      } else if (review) {
        review.seen = state.revision;
      } else if (state.deck && state.revision !== revision) {
        if (!reader() && !canSync()) {
          statusText(t('Changes waiting'));
          return;
        }
        const incoming = normalize(state.deck);
        const result = pending ? mergeDecks(base, pending, incoming) : { deck: incoming };
        const { deck } = result;
        if (result.conflicts) beginReview(base, pending, incoming, result);
        if (reader()) showViewer(structuredClone(deck), false);
        else if (!same(deck, pending)) replaceRemote(structuredClone(deck), false);
        base = incoming;
        if (dialog.open) showMedia(deck);
        revision = state.revision;
        pending = same(deck, incoming) ? undefined : deck;
        showComments();
      }
      if (pending && !review) delay = 120;
      synced();
    } catch (error) {
      if (!stopped) {
        delay = error.code === 403 ? 0 : 3000;
        const text = error.code === 413 ? t('Deck too large · export a backup') :
          pending ? t('Unsynced · retrying') : t('Offline · retrying');
        if (find('share-presence')) find('share-presence').textContent = t('Activity unavailable');
        if (reviewButton) reviewButton.textContent = t('Comments · offline');
        if (!reader() && status.title !== (t('Hosted ·') + ' ') + text && delay) notify(text);
        statusText(text, true);
      }
    } finally {
      busy = false;
      schedule(delay);
    }
  }

  async function connect() {
    block(t('Opening shared presentation…'));
    try {
      const state = await request('session', 'POST', {}, secret);
      if (stopped) return;
      mode = state.mode || 'working';
      role = state.role;
      session = state.token;
      base = normalize(state.deck);
      revision = state.revision;
      comments = state.comments;
      links = state.links;
      presence = state.presence;
      nextPulse = Date.now() + 6000;
      if (role === 'owner' && mode === 'fixed') {
        document.title = base.title + (' ' + t('· Manage fixed publication'));
        synced();
        remoteDialog();
        schedule(1500);
        return;
      }
      dialog.close();
      dialog.replaceChildren();
      document.body.classList.remove('share-blocked');
      if (reader()) showViewer(structuredClone(base), true);
      else replaceRemote(structuredClone(base), true);
      if (role === 'reviewer') {
        reviewButton = button(t('Comments'), remoteDialog);
        reviewButton.id = 'review-comments';
        document.body.append(reviewButton, dialog);
      }
      synced();
      schedule(1500);
    } catch (error) {
      if (!stopped) block((t('Unable to open the shared deck.') + ' ') + error.message, true);
    }
  }
  if (active()) {
    queueMicrotask(connect);
    addEventListener('online', () => schedule(0));
    addEventListener('beforeunload', event => {
      if (!pending && !review && !draft?.text) return;
      event.preventDefault();
      event.returnValue = true;
    });
  }
  addEventListener('hashchange', () => {
    if ((active() || location.hash.startsWith('#share=')) && location.hash !== fragment) location.reload();
  });
  return {
    active, showHosted,
    open() {
      if (!active()) localDialog();
      else if (!stopped && session && role !== 'viewer') remoteDialog();
    },
    changed(deck) {
      if (!session || stopped || mode === 'fixed' || reader()) return;
      pending = normalize(deck);
      synced();
      schedule(150);
    },
  };
}
