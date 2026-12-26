import { t, language, bindMarkup } from '../i18n/index.js';
// Only plain labels cross this boundary. Route positions and the record of
// visited stops stay in the presenter's tab, including for shared decks.
const byId = id => document.getElementById(id);
const joinCode = /^[A-HJ-NP-Z2-9]{7}$/;

async function request(body, owner) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const headers = { 'Content-Type': 'application/json' };
    if (owner) headers['X-Orbit-Token'] = owner;
    const response = await fetch('./api/live', { method: 'POST', headers, body: JSON.stringify(body),
      signal: controller.signal, credentials: 'omit', redirect: 'error', keepalive: body.op === 'end' });
    if (!response.ok) throw response.status;
    return await response.json();
  } finally { clearTimeout(timer); }
}

// A vote may overtake a read. Never paint a stale response or queue offline votes.
function follow(read, render, unavailable) {
  let timer, sequence = 0;
  async function refresh(action = read) {
    clearTimeout(timer);
    const step = ++sequence;
    try {
      if (!navigator.onLine) throw 0;
      const reply = await action();
      if (step === sequence && navigator.onLine) render(reply);
    } catch (error) {
      if (step === sequence) unavailable(error);
    }
    if (step === sequence) timer = setTimeout(reconnect, 2000);
  }
  const reconnect = () => refresh();
  window.addEventListener('offline', reconnect);
  window.addEventListener('online', reconnect);
  timer = setTimeout(reconnect, 0);
  return {
    refresh,
    stop() {
      ++sequence;
      clearTimeout(timer);
      window.removeEventListener('offline', reconnect);
      window.removeEventListener('online', reconnect);
    },
  };
}

function voterPage() {
  document.documentElement.lang = language;
  bindMarkup(document.documentElement);
  const input = byId('vote-code'), form = byId('vote-join'), options = byId('vote-options');
  const leave = byId('vote-leave'), info = byId('vote-info');
  let session;
  const message = value => { if (info.textContent !== value) info.textContent = value; };
  const disable = () => { for (const button of options.children) button.disabled = true; };
  if (joinCode.test(location.hash.slice(1))) input.value = location.hash.slice(1);
  function reset(note) {
    session?.stop();
    form.hidden = false;
    leave.hidden = true;
    options.replaceChildren();
    message(note);
    input.focus();
  }
  leave.onclick = () => reset(t('You left the poll. Your last recorded choice still counts.'));
  form.onsubmit = event => {
    event.preventDefault();
    const code = input.value.trim().toUpperCase();
    if (!joinCode.test(code)) return message(t('Check the seven characters in the code.'));
    // One random ballot key per code and tab, retained across a reload.
    const key = 'orbit-vote-' + code;
    let voter = Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, '0')).join('');
    try {
      voter = sessionStorage.getItem(key) || voter;
      sessionStorage.setItem(key, voter);
    } catch {}
    form.hidden = true;
    leave.hidden = false;
    message(t('Joining…'));
    session = follow(() => request({ op: 'read', code, voter }), result => {
      if (result.paused) {
        disable();
        return message(t('Speaker disconnected. Voting paused until they reconnect.'));
      }
      if (!options.childElementCount) {
        result.labels.forEach((label, choice) => {
          const button = document.createElement('button');
          button.textContent = label;
          button.onclick = () => {
            disable();
            message(t('Sending vote…'));
            session.refresh(() => request({ op: 'vote', code, voter, choice }));
          };
          options.append(button);
        });
      }
      Array.from(options.children).forEach((button, i) => {
        button.disabled = false;
        button.setAttribute('aria-pressed', String(result.choice === i));
      });
      message(code + (result.choice == null ? (' ' + t('· Choose a topic')) : (' ' + t('· Vote recorded'))));
    }, error => {
      disable();
      if (error === 410) reset(t('Code not found or poll ended. Ask the speaker for a new code.'));
      else if ([400,403,404,405,429,501].includes(error)) reset(t('Voting unavailable here. Check the address or try again later.'));
      else message(t('Disconnected. Voting paused. Reconnecting…'));
    });
  };
}

if (byId('vote-join')) voterPage();

function checklist(container, rows, checked = false) {
  container.replaceChildren();
  rows.forEach(({index, label}) => {
    const row = document.createElement('label');
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.value = index;
    box.checked = checked;
    row.append(box, label);
    container.append(row);
  });
}

export function setupLive({ panel, stage, portable, stops, jump }) {
  const tools = document.createElement('details');
  tools.id = 'live-tools';
  tools.innerHTML = `
    <summary>${t('Audience vote & recap')}</summary>
    <p id="live-status" role="status"></p>
    <fieldset id="live-setup">
      <legend>${t('Where should we go next?')}</legend>
      <p>${t('Choose 2–6 stops. Opening a poll sends these labels to the voting server. Anyone with the code can see them and vote for up to 20 minutes.')}</p>
      <div id="live-choices"></div>
      <button id="live-open" disabled>${t('Open poll & get code')}</button>
    </fieldset>
    <div id="live-room" hidden>
      <p>${t('Join at')} <b id="live-url"></b> ${t('with code')} <strong id="live-code"></strong></p>
      <button id="live-copy">${t('Copy join link')}</button>
      <button id="live-end">${t('End poll')}</button>
      <div id="live-counts"></div>
    </div>
    <button id="live-review" aria-expanded="false">${t('Review recap')}</button>
    <div id="live-recap" hidden>
      <p>${t('Public stop titles in visit order. Uncheck any to omit. Download before exiting Present. This list stays on this device.')}</p>
      <div id="live-visits"></div>
      <button id="live-download">${t('Download recap (.txt)')}</button>
    </div>`;
  panel.querySelector('#pace-panel').after(tools);
  const el = key => tools.querySelector('#live-' + key);
  const setup = el('setup'), choices = el('choices'), open = el('open'), counts = el('counts');
  const status = text => { if (el('status').textContent !== text) el('status').textContent = text; };
  const records = [];
  let active, room, session, generation = 0;
  const checked = node => [...node.querySelectorAll('input:checked')];
  function validate() {
    const size = checked(choices).length;
    open.disabled = !navigator.onLine || size < 2 || size > 6;
    for (const box of choices.querySelectorAll('input')) box.disabled = size >= 6 && !box.checked;
  }
  choices.onchange = validate;
  function prepare() {
    setup.hidden = portable || !!room;
    if (portable) return status(t('Live voting requires the hosted app. Recap works offline.'));
    if (room || setup.disabled || !tools.open) return;
    const selected = new Set(checked(choices).map(box => Number(box.value)));
    // Repeated visits can share a title. Show the same distinguishing
    // suffix here and on the ballot, including for truncated titles.
    const all = stops();
    const seen = new Set(), repeated = new Set();
    for (const {label} of all) {
      if (seen.has(label)) repeated.add(label);
      seen.add(label);
    }
    const rows = all.filter(row => row.index !== active);
    for (const row of rows) {
      if (!repeated.has(row.label)) continue;
      const suffix = ' · stop ' + (row.index + 1);
      row.label = Array.from(row.label).slice(0, 160 - suffix.length).join('') + suffix;
    }
    checklist(choices, rows);
    for (const box of choices.querySelectorAll('input')) box.checked = selected.has(Number(box.value));
    status(!navigator.onLine ? t('Offline. Continue the show locally.') :
      rows.length < 2 ? t('You need two other stops on this route.') : '');
    validate();
  }
  tools.ontoggle = () => {
    if (tools.open) stage.querySelector('.auto-toggle[aria-pressed="true"]')?.click();
    prepare();
  };
  tools.querySelector('summary').onkeydown = event => {
    if (event.key === ' ') event.stopPropagation();
  };
  window.addEventListener('online', prepare);
  window.addEventListener('offline', prepare);
  function closeRoom(note = '') {
    ++generation;
    session?.stop();
    if (room) request({ op: 'end', code: room.code }, room.owner).catch(() => {});
    room = session = undefined;
    setup.disabled = false;
    el('room').hidden = true;
    el('code').textContent = '';
    counts.replaceChildren();
    prepare();
    status(note);
  }
  el('end').onclick = () => closeRoom(t('Poll ended here. If disconnected, voting pauses within 7 seconds.'));
  open.onclick = async () => {
    const rows = checked(choices).map(box => ({ index: Number(box.value), label: box.parentElement.textContent }));
    const attempt = ++generation;
    setup.disabled = true;
    status(t('Opening poll…'));
    try {
      const result = await request({ op: 'open', labels: rows.map(row => row.label) });
      if (attempt !== generation || !stage.open) {
        request({ op: 'end', code: result.code }, result.owner).catch(() => {});
        return;
      }
      room = result;
      const url = new URL('./vote.html', location.href);
      el('url').textContent = url.href;
      el('code').textContent = room.code;
      el('copy').onclick = async () => {
        try {
          await navigator.clipboard.writeText(url.href + '#' + result.code);
          if (room === result) el('copy').textContent = t('Copied');
        } catch { if (room === result) el('copy').textContent = t('Copy address and code above'); }
      };
      el('copy').textContent = t('Copy join link');
      setup.hidden = true;
      el('room').hidden = false;
      for (const row of rows) {
        const button = document.createElement('button');
        button.append(document.createElement('strong'), (' ' + t('· Confirm jump to') + ' ') + row.label);
        button.onclick = () => {
          if (stage.dataset.presenterTool === 'blank') return status(t('Unblank the stage first.'));
          closeRoom(t('Poll ended. Use Return to resume.'));
          jump(row.index);
        };
        counts.append(button);
      }
      const update = data => {
        status(t('Poll open. Confirm a jump to end voting, or end without moving.'));
        Array.from(counts.children).forEach((button, i) => {
          button.disabled = false;
          const n = data.counts[i];
          button.firstChild.textContent = n + (n === 1 ? ' vote' : ' votes');
        });
      };
      update(room);
      session = follow(() => request({ op: 'heartbeat', code: result.code }, result.owner), update, error => {
        if ([403,410].includes(error)) return closeRoom(t('Poll expired. Open a new poll to continue.'));
        status(t('Disconnected. Voting pauses within 7 seconds. Continue locally while we reconnect.'));
        for (const button of counts.children) button.disabled = true;
      });
    } catch {
      if (attempt !== generation) return;
      setup.disabled = false;
      prepare();
      status(t('Could not open poll. Check your connection and voting server. You can continue locally.'));
    }
  };

  const review = el('review'), recap = el('recap'), visits = el('visits'), download = el('download');
  function showRecap(show) {
    recap.hidden = !show;
    review.setAttribute('aria-expanded', String(show));
    visits.replaceChildren();
    if (!show) return;
    checklist(visits, records.map((label, index) => ({ index, label })), true);
    visits.onchange = () => { download.disabled = !checked(visits).length; };
    visits.onchange();
  }
  review.onclick = () => showRecap(recap.hidden);
  download.onclick = () => {
    const text = checked(visits).map((box, i) => (i + 1) + '. ' + records[Number(box.value)]).join('\n');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([text + '\n'], {type:'text/plain;charset=utf-8'}));
    link.download = 'orbit-recap.txt';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 5000);
  };
  stage.addEventListener('close', () => {
    tools.open = false;
    closeRoom();
    active = undefined;
    records.length = 0;
    choices.replaceChildren();
    showRecap(false);
  });
  window.addEventListener('pagehide', () => { if (room || setup.disabled) closeRoom(); });
  return (index, label) => {
    if (index === active) return;
    active = index;
    if (label) records.push(label);
    showRecap(false);
    if (room || setup.disabled) closeRoom(t('Stop changed. Poll closed here.'));
    else prepare();
  };
}
