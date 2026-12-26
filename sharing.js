import { parseDeck } from './model.js';
import { storySteps } from './story.js';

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
    images && (images + ' cropped or masked image' + (images === 1 ? '' : 's')),
    backgrounds && (backgrounds + ' background photo' + (backgrounds === 1 ? '' : 's')),
    clips && (clips + ' trimmed clip' + (clips === 1 ? '' : 's')),
  ].filter(Boolean);
  return sources.length ? 'Originals included for ' + sources.join(', ') +
    '. Recipients can recover hidden areas or trimmed sections. Replace sensitive files first.' : '';
}

// Match ordered objects by identity, not array index. Persisted edits win a
// simultaneous change to one property. Deletion wins over editing a removed row.
export function mergeDecks(base, local, remote) {
  let conflicts = 0;
  function merge(before, ours, theirs) {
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
        if (reordered && concurrent && !same(mine, saved)) conflicts++;
        const order = [...new Set(reordered && !concurrent
          ? [...left.keys(), ...right.keys()] : [...right.keys(), ...left.keys()])];
        return order.flatMap(id => {
          if (old.has(id) && (!left.has(id) || !right.has(id))) {
            if (!same(old.get(id), left.get(id) ?? right.get(id))) conflicts++;
            return [];
          }
          return [merge(old.get(id), left.get(id), right.get(id))];
        });
      }
    } else if (values.every(value => value && typeof value === 'object' && !Array.isArray(value))) {
      const keys = new Set([...Object.keys(ours), ...Object.keys(theirs)]);
      return Object.fromEntries([...keys].map(key => [key, merge(before[key], ours[key], theirs[key])]));
    }
    conflicts++;
    return theirs;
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
  // Opposite section moves can form a cycle. Keep the saved story in that case.
  let count = 0;
  const visit = nodes => nodes.forEach(node => { count++; if (node.children) visit(node.children); });
  visit(deck.story);
  if (count !== rows.length) {
    conflicts++;
    deck.story = remote.story;
  }
  return { deck: normalize(deck), conflicts };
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
  const label = fixed ? 'Fixed publication' : 'Working deck';
  const link = node('a', 'Manage ' + label.toLowerCase() + ' ↗', 'share-counterpart');
  link.href = shareURL(owner.token);
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  const details = [];
  if (owner.sourceRevision) details.push('From local r' + owner.sourceRevision);
  if (owner.revision) details.push((fixed ? 'Viewers see r' : 'Last seen at hosted r') + owner.revision);
  if (revision > owner.sourceRevision) details.push('Local r' + revision + ' has separate changes');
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

export function setupSharing({ getDeck, getSource, replaceRemote, notify, getStopId, showViewer, canSync }) {
  const fragment = location.hash;
  const active = () => fragment.startsWith('#share=');
  const secret = fragment.slice('#share='.length);
  let session, role, mode, base, revision, pending, recovery, stopped = false;
  let comments = [], links = [], timer, busy = false, postingId;
  const dialog = node('dialog', '', 'utility-dialog sharing');
  dialog.id = 'sharing-dialog';
  dialog.setAttribute('aria-labelledby', 'share-heading');
  document.body.append(dialog);
  const find = id => dialog.querySelector('#' + id);
  const status = document.getElementById('save-status');
  const statusText = (message, warning = false) => {
    const label = 'Hosted · ' + message;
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
      ${blocked ? '' : '<button type="button" class="icon-button" aria-label="Close sharing">×</button>'}</div>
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
    shell('Shared presentation', `<p id="share-info"></p><div class="share-row">
      ${retry ? '<button id="share-retry">Try again</button>' : ''}
      <a href="./">Back to local decks</a></div>`, true);
    find('share-info').textContent = text;
    if (retry) find('share-retry').onclick = () => location.reload();
  }
  function revoke() {
    stopped = true;
    clearTimeout(timer);
    remember(secret);
    pending = base = recovery = undefined;
    if (role === 'viewer') document.body.replaceChildren(dialog);
    document.title = 'Orbit · Access ended';
    block('This link is no longer available. Ask the owner for a new invitation.');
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
    parent.append(node('small', 'Local original · private owner access'));
    for (const owner of matches) parent.append(ownerLink(owner, revision));
  }

  function showOwners(source) {
    const list = find('share-owners');
    const owners = rememberedOwners();
    list.replaceChildren();
    if (owners.length) list.append(node('h3', 'Your hosted copies · private owner access'));
    for (const owner of owners) {
      const current = source?.project && source.project === owner.project;
      const row = ownerLink(owner, current ? source.sourceRevision : undefined);
      row.prepend(node('strong', (current ? 'This deck · ' : '') + (owner.title || 'Untitled presentation')));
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
    <div class="share-row"><input readonly id="share-link"><button id="share-copy">Copy link</button></div></div>`;
  function issue(link) {
    find('share-kind').textContent = titleCase(link.role) + ' link · ' + String(link.id).slice(-6) + ' · Copy now';
    find('share-link').value = shareURL(link.token);
    find('share-link').dataset.linkId = link.id;
    find('share-issued').hidden = false;
    find('share-link').select();
    bind('share-copy', async () => {
      find('share-link').select();
      try {
        await navigator.clipboard.writeText(find('share-link').value);
        find('share-kind').textContent = 'Link copied';
      } catch { find('share-kind').textContent = 'Copy the selected link manually'; }
    });
  }

  async function localDialog() {
    shell('Share this presentation', `
      <div id="share-start" class="share-card">
        <h3>Local deck · <span id="share-title"></span></h3>
        <p id="share-source"></p>
        <p>Upload a separate copy to this server. Later local edits stay here.</p>
        <fieldset id="share-mode"><legend>What should people see?</legend>
          <label><input type="radio" name="mode" value="fixed"><span><strong>Fixed publication</strong>Viewers stay on this version. Notes and comments stay off the server.</span></label>
          <label><input type="radio" name="mode" value="working" checked><span><strong>Shared working deck</strong>Viewers follow hosted edits. Owners and editors can read speaker notes and comments.</span></label>
        </fieldset>
        <p id="share-roles">Anyone with a viewer link and site access receives the whole canvas and original media, without notes or comments. Remote pictures can change.</p>
        <p id="share-originals" class="share-media" hidden></p>
        <div class="share-row"><button id="share-cancel">Cancel</button>
          <button id="share-create" disabled aria-describedby="share-roles share-originals" class="share-primary">Create working deck</button></div>
      </div>
      <div class="share-card" id="share-created" hidden>
        <h3>Hosted copy created · you’re still editing locally</h3>
        <p id="share-result"></p>
        ${issuedLink}
        <p>Save your private owner link. Open the URL in the file to recover access in another browser. Anyone with it can delete this copy.</p>
        <button id="share-backup">Download private owner link</button>
        <a id="share-owner" class="share-primary" target="_blank" rel="noopener noreferrer">Open shared editor ↗</a>
      </div>
      <div id="share-owners"></div>`);
    const deck = structuredClone(getDeck());
    find('share-title').textContent = deck.title;
    showMedia(deck);
    if (!find('share-originals').hidden) find('share-originals').append(' For rendered slides, use Export → Sanitized audience.');
    const create = find('share-create'), choices = find('share-mode');
    const fixed = () => choices.querySelector(':checked').value === 'fixed';
    choices.onchange = () => { create.textContent = fixed() ? 'Publish fixed version' : 'Create working deck'; };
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
    find('share-source').textContent = source ? 'Local original · revision ' + source.sourceRevision : 'Current local draft';
    showOwners(source);
    create.disabled = false;
    bind('share-create', async () => {
      const mode = fixed() ? 'fixed' : 'working';
      const close = dialog.querySelector('.icon-button'), cancel = find('share-cancel');
      choices.disabled = cancel.disabled = close.disabled = true;
      dialog.oncancel = event => event.preventDefault();
      message('Checking sharing service…');
      let state;
      try {
        const service = await request('status').catch(error => {
          if (error.code) throw error;
          throw Error('Cannot reach the sharing service. Reconnect or use Export for an offline copy.');
        });
        if (!service.enabled || !(service.modes ?? ['working']).includes(mode))
          throw Error('This server needs an update to share this version.');
        message('Uploading hosted copy…');
        state = await request('decks', 'POST', { mode, deck: fixed() ? publication(deck) : normalize(deck) });
      } finally {
        choices.disabled = cancel.disabled = close.disabled = false;
        dialog.oncancel = null;
        message('');
      }
      const { token, revision } = state;
      const saved = remember(token, { title: deck.title, mode, revision, ...source });
      showOwners(source);
      if (!saved) message('Download the owner link now. This browser could not save it.');
      find('share-start').hidden = true;
      find('share-created').hidden = false;
      find('share-result').textContent = fixed()
        ? 'Viewers stay on fixed revision ' + revision + '. Publish again for a new link.'
        : 'Working deck · revision ' + revision + '. Open the shared editor to invite people and make live edits.';
      find('share-owner').href = shareURL(token);
      bind('share-backup', () => backup(token));
      if (fixed()) {
        find('share-owner').textContent = 'Manage fixed publication ↗';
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
      const remove = button('Revoke', async () => {
        await request('links/' + encodeURIComponent(link.id), 'DELETE');
        links = links.filter(item => item.id !== link.id);
        if (find('share-link')?.dataset.linkId === String(link.id)) {
          find('share-issued').hidden = true;
          find('share-link').value = '';
        }
        showLinks();
        message('Link revoked.');
      });
      remove.dataset.revoke = link.id;
      row.append(node('span', titleCase(link.role) + ' · ' + String(link.id).slice(-6)), remove);
      list.append(row);
    }
  }

  function showComments() {
    const list = find('share-comments');
    if (!list) return;
    list.replaceChildren();
    const deck = getDeck();
    const stops = storySteps(deck);
    function label(id) {
      const index = stops.findIndex(stop => stop.id === id);
      if (index < 0) return 'Removed stop';
      const stop = stops[index];
      const name = stop.title || deck.frames.find(frame => frame.id === stop.target.frameId)?.title || stop.target.type;
      return 'Stop ' + (index + 1) + ' · ' + name;
    }
    const selected = getStopId();
    find('share-stop').textContent = selected ? label(selected) : 'Select a story stop first.';
    find('share-post').hidden = !selected;
    for (const comment of comments) {
      const card = node('article', '', 'share-card');
      const row = node('div', '', 'share-row');
      const resolve = button(comment.resolved ? 'Reopen' : 'Resolve', async () => {
        const result = await request('comments/' + encodeURIComponent(comment.id), 'PUT', { resolved: !comment.resolved });
        comments = result.comments;
        showComments();
      });
      resolve.dataset.resolve = comment.id;
      card.classList.toggle('resolved', comment.resolved);
      row.append(node('strong', comment.author), resolve);
      card.append(row, node('small', label(comment.stopId)), node('p', comment.text));
      list.append(card);
    }
  }

  function remoteDialog() {
    const owner = role === 'owner', fixed = mode === 'fixed';
    shell(fixed ? 'Manage fixed publication' : 'Working deck · Share &amp; comments', `
      <div class="share-row"><span id="share-sync"></span><a href="./">Local decks</a></div>
      ${fixed ? '<h3 id="share-publication"></h3><p>Viewers stay on this revision. To change it, publish a new version from your local deck.</p>' :
        '<p>Viewers follow synced changes here. Edits to the local original stay separate. When edits collide, the saved value or deletion wins. Keep this tab open until synced.</p>'}
      ${owner ? `<section class="share-card"><h3>Invite people</h3>
        <p>Anyone with the link and site access can use it. ${fixed ? '' : 'Owners and editors can read speaker notes and comments. '}Viewers receive the whole canvas and original media without notes or comments.</p>
        <p class="share-media" hidden></p>
        <div class="share-row"><button id="share-viewer">Viewer link</button>${fixed ? '' : '<button id="share-editor">Editor link</button>'}</div>
        ${issuedLink}<div id="share-links"></div></section>
        <p>Keep this owner URL private. Open it to recover access in another browser.</p>
        <button id="share-backup">Download private owner link</button>` : `
        <p>Owners and editors can read your speaker notes and comments. Viewers receive the whole canvas and original media without notes or comments.</p>
        <p class="share-media" hidden></p>`}
      ${fixed ? '' : `<form id="share-form"><h3>Comments</h3><p id="share-stop"></p>
        <input aria-label="Display name" placeholder="Display name" maxlength="80" id="share-author" required>
        <textarea id="share-text" aria-label="Comment" rows="2" placeholder="Leave a comment on this stop" required maxlength="2000"></textarea>
        <button id="share-post" class="share-primary" type="submit">Post comment</button>
      </form><div id="share-comments"></div>`}
      ${owner ? '<button class="share-danger" id="share-delete">Delete hosted copy</button>' : ''}`, fixed);
    find('share-sync').textContent = status.title;
    showMedia(fixed ? base : getDeck());
    if (fixed) find('share-publication').textContent = base.title;
    if (owner) manageLinks(fixed);
    if (fixed) return;
    if (recovery) {
      const save = button('Download conflicting edits', () => {
        const link = node('a');
        link.download = 'orbit-conflict.orbit.json';
        link.href = URL.createObjectURL(new Blob([JSON.stringify(recovery)], { type: 'application/json' }));
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 5000);
      });
      find('share-sync').parentElement.after(save);
    }
    try { find('share-author').value = sessionStorage.getItem('orbit.commentName') || ''; } catch {}
    find('share-form').oninput = () => { postingId = undefined; };
    find('share-form').onsubmit = event => {
      event.preventDefault();
      run(find('share-post'), async () => {
        const author = find('share-author').value.trim();
        const text = find('share-text').value.trim();
        const stopId = getStopId();
        if (!author || !text || !stopId) return message('Choose a stop, enter a name and a comment.');
        if (pending) return message('Wait for your edits to sync, then post again.');
        postingId ??= [...crypto.getRandomValues(new Uint32Array(4))].join('-');
        const result = await request('comments', 'POST', { author, text, stopId, requestId: postingId });
        try { sessionStorage.setItem('orbit.commentName', author); } catch {}
        comments = result.comments;
        postingId = undefined;
        find('share-text').value = '';
        showComments();
      });
    };
    showComments();
  }

  function manageLinks(fixed) {
    bind('share-backup', () => backup(secret));
    showLinks();
    for (const kind of (fixed ? ['viewer'] : ['editor', 'viewer'])) bind('share-' + kind, async () => {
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
    const label = (mode === 'fixed' ? 'Fixed' : 'Working') + ' · r' + revision;
    if (role === 'viewer') {
      document.title = base.title + ' · ' + label;
      return;
    }
    if (role === 'owner') {
      const prev = rememberedOwners().find(row => row.token === secret);
      if (prev?.revision !== revision || prev?.title !== base.title || prev?.mode !== mode)
        remember(secret, { title: base.title, revision, mode });
    }
    statusText(pending ? 'Syncing…' : titleCase(role) + ' · Synced · ' + label);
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
      const sent = pending;
      const state = sent ? await request('deck', 'PUT', { deck: sent, revision })
        : await request('deck?since=' + revision);
      if (stopped) return;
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
      } else if (state.deck && state.revision !== revision) {
        if (role !== 'viewer' && !canSync()) {
          statusText('Changes waiting');
          return;
        }
        const incoming = normalize(state.deck);
        const { deck, conflicts } = pending
          ? mergeDecks(base, pending, incoming) : { deck: incoming, conflicts: 0 };
        if (conflicts) {
          recovery = pending;
          notify('Conflicting changes. Open Share to download your earlier edits.');
        }
        if (role === 'viewer') showViewer(structuredClone(deck), false);
        else if (!same(deck, pending)) replaceRemote(structuredClone(deck), false);
        base = incoming;
        if (dialog.open) showMedia(deck);
        revision = state.revision;
        pending = same(deck, incoming) ? undefined : deck;
        showComments();
      }
      if (pending) delay = 120;
      synced();
    } catch (error) {
      if (!stopped) {
        delay = error.code === 403 ? 0 : 3000;
        const text = error.code === 413 ? 'Deck too large · export a backup' :
          pending ? 'Unsynced · retrying' : 'Offline · retrying';
        if (role !== 'viewer' && status.title !== 'Hosted · ' + text && delay) notify(text);
        statusText(text, true);
      }
    } finally {
      busy = false;
      schedule(delay);
    }
  }

  async function connect() {
    block('Opening shared presentation…');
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
      if (role === 'owner' && mode === 'fixed') {
        document.title = base.title + ' · Manage fixed publication';
        synced();
        remoteDialog();
        schedule(1500);
        return;
      }
      dialog.close();
      dialog.replaceChildren();
      document.body.classList.remove('share-blocked');
      if (role === 'viewer') showViewer(structuredClone(base), true);
      else replaceRemote(structuredClone(base), true);
      synced();
      schedule(1500);
    } catch (error) {
      if (!stopped) block('Unable to open the shared deck. ' + error.message, true);
    }
  }
  if (active()) {
    queueMicrotask(connect);
    addEventListener('online', () => schedule(0));
    addEventListener('beforeunload', event => {
      if (!pending) return;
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
      if (!session || stopped || mode === 'fixed' || role === 'viewer') return;
      pending = normalize(deck);
      statusText('Syncing…');
      schedule(150);
    },
  };
}
