import { loadVendor } from './exports.js';
import { parseDeck } from './model.js';
import { boundsForFrames, storySteps, viewForStop, visualBox } from './story.js';

// Browser and MCP server exchange files offline. Keep the folder handle in this
// tab only and load a copy of each file into the editor.
const limit = 25 * 1024 * 1024;
const extension = '.orbit.json';
const validName = name => /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(name) &&
  !/^(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$/i.test(name);
const canPick = typeof window.showDirectoryPicker === 'function' && window.isSecureContext;
const stamp = file => file.lastModified + '-' + file.size;

// Paths are for the computer running the MCP client, which may have a
// different OS from the browser. A filesystem root cannot be a workspace.
function absolutePathStyle(value) {
  if (/^\/[^/]/.test(value)) return 'posix';
  if (/^[a-z]:[\\/][^\\/]/i.test(value) ||
      /^(?:\\\\|\/\/)[^\\/]+[\\/][^\\/]+[\\/][^\\/]/.test(value)) return 'windows';
  return null;
}

function nameFor(title) {
  const base = title.normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-').slice(0, 64).replace(/^-|-$/g, '') || 'presentation';
  return validName(base) ? base : base + '-deck';
}

function copyOf(deck, withNotes) {
  const blob = new Blob([JSON.stringify(deck, (key, value) =>
    key === 'notes' && !withNotes ? '' : value)], { type: 'application/json' });
  if (blob.size > limit) throw new Error('This deck exceeds 25 MB. Remove some embedded media before saving.');
  return blob;
}

async function createFile(directory, name, data) {
  if (directory.requestPermission && await directory.requestPermission({ mode: 'readwrite' }) !== 'granted') {
    throw new Error('Write access is off. Download the copy and move it into your folder.');
  }
  // getFileHandle({ create: true }) also returns existing files. Probe first
  // and recheck under the writer lock before writing any bytes.
  const exists = new Error('That name is taken. Choose a new name to keep both copies.');
  try {
    await directory.getFileHandle(name);
    throw exists;
  } catch (error) {
    if (error.name !== 'NotFoundError') throw error;
  }
  const handle = await directory.getFileHandle(name, { create: true });
  const writer = await handle.createWritable({ mode: 'exclusive' });
  try {
    if ((await handle.getFile()).size) throw exists;
    await writer.write(data);
    await writer.close();
    return handle.getFile();
  } catch (error) {
    await writer.abort().catch(() => {});
    throw error;
  }
}

// Retain only a small text sample from files this person explicitly saved,
// opened or reviewed. No source JSON, media or presenter notes are retained.
function summarize(deck) {
  const labels = new Map();
  let omitted = false, shortened = false;
  const snippet = value => {
    const text = String(value || '').trim().replace(/\s+/g, ' ');
    if (text.length <= 100) return text;
    shortened = true;
    return text.slice(0, 100).replace(/[\ud800-\udbff]$/, '') + '…';
  };
  const title = snippet(deck.title);
  const add = (key, value) => {
    if (!value) return;
    if (labels.size >= 100) omitted = true;
    else labels.set(key, snippet(value));
  };
  let objects = 0, frames = 0;
  for (const frame of deck.frames) {
    if (!frame.free) {
      frames++;
      add(frame.id, frame.title);
      add(frame.id + ':subtitle', frame.subtitle);
    }
    objects += frame.items.length;
    for (const item of frame.items) if (item.type === 'text') add(item.id, item.text);
  }
  return { title, frames, objects, stops: storySteps(deck).length, labels, omitted, shortened };
}

function reviewContent(summary, prior) {
  const title = document.createElement('strong');
  const counts = document.createElement('p');
  const details = document.createElement('ul');
  title.textContent = summary.title || 'Untitled presentation';
  const unit = (count, label) => count + ' ' + label + (count === 1 ? '' : 's');
  counts.textContent = [unit(summary.frames, 'frame'), unit(summary.objects, 'object'),
    unit(summary.stops, 'stop')].join(' · ');
  function line(text) {
    if (details.children.length >= 3) return;
    const li = document.createElement('li');
    li.textContent = text;
    details.append(li);
  }
  if (prior) {
    // Missing IDs only prove a change when that version's sample is complete.
    // An insertion before label 100 can push an unchanged label out of view.
    if (prior.omitted || summary.omitted || prior.shortened || summary.shortened) {
      counts.textContent += ' · Partial comparison of sampled text';
    }
    if (summary.title !== prior.title) line('Renamed from “' + prior.title + '”');
    for (const [id, value] of summary.labels) {
      const earlier = prior.labels.get(id);
      if (earlier === undefined) {
        if (!prior.omitted) line('Added “' + value + '”');
      } else if (earlier !== value) line('“' + earlier + '” → “' + value + '”');
    }
    for (const [id, value] of prior.labels) {
      if (!summary.omitted && !summary.labels.has(id)) line('Removed “' + value + '”');
    }
    if (!details.childElementCount) line('No changes in the sampled text. Open a copy to compare layouts.');
  } else {
    for (const value of summary.labels.values()) line(value);
  }
  return [title, counts, details];
}

async function readDeck(file) {
  if (file.size > limit) throw new Error('Choose an Orbit file under 25 MB.');
  return parseDeck(await file.text());
}

// Opening a copy normally renders every image at once. Give the user a
// choice before passing a file with external sources to the editor.
async function confirmImages(deck) {
  const links = deck.frames.flatMap(frame => frame.items)
    .filter(item => item.type === 'image' && /^https?:/i.test(item.src));
  if (!links.length) return true;
  const prompt = document.createElement('dialog');
  prompt.id = 'workspace-images';
  prompt.className = 'utility-dialog';
  prompt.setAttribute('aria-labelledby', 'workspace-images-title');
  prompt.innerHTML = `
    <form method="dialog">
      <h2 id="workspace-images-title">This deck uses online images</h2>
      <p>Loading these images contacts external sites. Open an offline copy to keep their places without fetching them.</p>
      <div>
        <button value="cancel">Cancel</button>
        <button value="load">Load linked images</button>
        <button class="ws-main" value="skip" autofocus>Open offline copy</button>
      </div>
    </form>`;
  document.body.append(prompt);
  await new Promise(resolve => {
    prompt.onclose = resolve;
    prompt.showModal();
  });
  prompt.remove();
  if (prompt.returnValue === 'skip') for (const image of links) delete image.src;
  return ['skip', 'load'].includes(prompt.returnValue);
}

// Feed the same sandboxed MCP App a small local projection. There is no client connection
// and no access to the browser's file handles, notes, web links, graphics or player HTML.
function mapData(deck) {
  const box = ({x,y,w,h}) => [x,y,w,h];
  const cards = [];
  const frames = new Map();
  for (const f of deck.frames) {
    if (f.free) {
      for (const item of f.items) cards.push({id:item.id, box:box(visualBox(item)), free:true});
    } else {
      const label = f.title || f.items.find(i => i.type === 'text')?.text || 'Untitled frame';
      cards.push({id:f.id, box:box(f), name:label.trim().slice(0,120), theme:f.theme});
    }
    frames.set(f.id, f);
  }
  const route = storySteps(deck);
  if (route.length>500 || deck.frames.length>300 || cards.length>800 || deck.connections.length>500) {
    throw Error('This deck is too large for the small map. Use the editor overview instead.');
  }
  const regions = [];
  const steps = [];
  const names = {canvas:'Overview',wide:'Wide view',object:'Detail',region:'Custom view',frame:'Frame'};
  for (const stop of route) {
    const view = viewForStop(deck, stop);
    if (!view) continue;
    const t = stop.target, frame = frames.get(t.frameId);
    const item = t.type==='object' && frame?.items.find(i=>i.id===t.itemId);
    const title = stop.title || (item ? item.text : frame?.title) || names[t.type];
    const focus = frame?.free ? item?.id : frame?.id;
    steps.push({title:title.slice(0,120), kind:t.type, box:box(view.rect), focus, effects:stop.effects.length});
    if (t.type === 'region') regions.push(view.rect);
  }
  const links = deck.connections.flatMap(line=>{
    const a=frames.get(line.from), b=frames.get(line.to);
    return a && b ? [[box(a),box(b),(line.label||'').slice(0,120)]] : [];
  });
  return {title:deck.title, cards, steps, links, skipped:route.length-steps.length,
    bounds:box(boundsForFrames([...deck.frames,...regions])), render:false};
}

async function mountStoryMap(panel, deck, signal) {
  const message = panel.querySelector('[role=status]');
  message.textContent = 'Opening the map…';
  let data, html;
  try {
    data = mapData(deck);
    const embedded = document.getElementById('portable-map');
    if (embedded) {
      const bytes = Uint8Array.from(atob(embedded.content.textContent), c=>c.charCodeAt(0));
      html = new TextDecoder().decode(bytes);
    } else {
      const response = await fetch('./orbit_mcp/story_map.html', { signal, redirect:'error', credentials:'same-origin' });
      if (!response.ok) throw Error();
      html = await response.text();
    }
  } catch {
    if (!signal.aborted) message.textContent = data ? 'Map unavailable. Reopen Orbit to reload its offline tools.' :
      'Use the editor overview for a large presentation.';
    return;
  }
  if (signal.aborted) return;
  const frame = document.createElement('iframe');
  frame.setAttribute('sandbox', 'allow-scripts');
  frame.title = 'Interactive story map';
  frame.referrerPolicy = 'no-referrer';
  let initialized = false;
  function send(body) { frame.contentWindow.postMessage({jsonrpc:'2.0',...body}, '*'); }
  window.addEventListener('message', event=>{
    const request = event.data;
    if (event.source !== frame.contentWindow || event.origin !== 'null' || request?.jsonrpc !== '2.0') return;
    if (request.method === 'ui/initialize' && !initialized) {
      initialized = true;
      send({id:request.id, result:{protocolVersion:'2026-01-26',hostInfo:{name:'Orbit',version:'0.34.0'},
        hostCapabilities:{}, hostContext:{}}});
    } else if (initialized && request.method === 'ui/notifications/initialized') {
      message.textContent = '';
      send({method:'ui/notifications/tool-input',params:{arguments:{deck_id:'local'}}});
      send({method:'ui/notifications/tool-result',params:{content:[],_meta:{orbitStory:data}}});
    } else if (initialized && request.method === 'ui/notifications/size-changed') {
      const height = request.params?.height;
      if (Number.isFinite(height)) frame.style.height = Math.min(640, Math.max(220, height+1))+'px';
    }
  }, {signal});
  signal.addEventListener('abort', ()=>frame.remove(), {once:true});
  frame.srcdoc = html;
  panel.querySelector('.map-preview').append(frame);
}

// Download the same extension in the standalone editor and on static hosts.
// A shared link can select instructions, never grant access or run anything.
function setupQuickConnect(dialog, el, status) {
  const clients = [...dialog.querySelectorAll('[data-client]')];
  const embedded = document.getElementById('portable-connect');
  const installer = embedded ? null : new URL('./assets/orbit-connect.py', location.href);
  const local = ['127.0.0.1', 'localhost'].includes(installer?.hostname);
  // Only print an argument that is safe as a single word in POSIX shells and
  // PowerShell. A Cloud preview URL needs an authenticated browser session.
  const byURL = !embedded && (installer.protocol === 'https:' || local) &&
    !installer.hostname.endsWith('.preview.chatgpt.site') &&
    !installer.hostname.endsWith('--preview.chatgpt.site') &&
    /^https?:\/\/[a-z0-9.-]+(:\d+)?\/[A-Za-z0-9._/-]+$/.test(installer.href);
  const method = el('method');
  if (!byURL) {
    method.querySelector('[value="uv"]').remove();
    method.value = /^Win/i.test(navigator.platform) ? 'py' : 'python3';
  }
  let target = clients[0];
  let useTerminal = false;
  function refresh() {
    const client = target.dataset.client;
    const write = el('edit-access').checked;
    const desktop = client === 'claude-desktop';
    const tunnel = client === 'chatgpt';
    el('tunnel').hidden = !tunnel;
    el('direct').hidden = tunnel;
    el('restart').hidden = tunnel;
    el('step-title').textContent = tunnel ? 'Check ChatGPT access' : 'Set up on your computer';
    const extension = desktop && !useTerminal && !write;
    const hosted = method.value === 'uv';
    clients.forEach(button => button.setAttribute('aria-pressed', String(button === target)));
    el('client-name').textContent = target.textContent;
    el('extension').hidden = !extension;
    el('terminal').hidden = extension;
    el('other-method').hidden = !desktop || write;
    el('other-method').textContent = extension ? 'Use a terminal instead' : 'Use the desktop extension';
    const runner = hosted ? 'uv run --no-project ' + installer.href
      : method.value === 'local-uv' ? 'uv run --no-project Orbit-Connect.py' : method.value + ' -I Orbit-Connect.py';
    el('command').textContent = runner + ' ' + client + (write ? ' --allow-write' : '');
    el('installer').hidden = hosted;
    el('command-copy').classList.toggle('ws-main', hosted);
    const prerequisite = desktop ? 'Quit Claude Desktop first. ' : client === 'claude-code' ? 'Install Claude Code first. ' : '';
    el('command-help').textContent = prerequisite + (hosted
      ? 'Run this in a terminal with uv installed. Only run code from a site you trust.'
      : 'Download the installer, then run this in the folder containing Orbit-Connect.py.');
    el('quick-note').textContent = (write ? 'Editing enabled. ' : 'Read only. ') +
      'First setup needs internet.' + (desktop && write ? ' Remove any Orbit extension before using this command.' : '');
  }

  function choose(button) {
    target = button;
    useTerminal = false;
    el('edit-access').checked = false;
    status();
    refresh();
  }
  clients.forEach(button => button.onclick = () => choose(button));
  method.onchange = () => { status(); refresh(); };
  el('edit-access').onchange = () => { status(); refresh(); };
  el('other-method').onclick = () => {
    useTerminal = !useTerminal;
    refresh();
    el(useTerminal ? 'method' : 'mcpb').focus();
  };
  el('jump-files').onclick = () => {
    el('files').click();
    el('files').focus();
  };
  async function copy(key) {
    const node = el(key);
    try {
      await navigator.clipboard.writeText(node.textContent);
      status(key === 'command' ? 'Command copied. Run it on the computer with your client.' : 'Prompt copied.');
    } catch {
      const range = document.createRange();
      range.selectNodeContents(node);
      const selection = getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      status('Use Copy on the selected text.');
    }
  }
  el('command-copy').onclick = () => copy('command');
  el('prompt-copy').onclick = () => copy('prompt');

  async function installerSource() {
    if (embedded) return Uint8Array.from(atob(embedded.content.textContent), ch => ch.charCodeAt(0));
    const options = {mode:'same-origin', redirect:'error'};
    try {
      const response = await fetch(installer, options);
      if (response.ok) {
        const bytes = new Uint8Array(await response.arrayBuffer());
        if (new TextDecoder().decode(bytes.subarray(0, 32)).startsWith('#!/usr/bin/env python3')) return bytes;
      }
    } catch { /* Some static hosts block .py downloads. */ }
    const response = await fetch(new URL('./Orbit-MCP.zip', location.href), options);
    if (!response.ok) throw Error();
    if (!window.JSZip) await loadVendor('jszip.min.js');
    const zip = await window.JSZip.loadAsync(await response.arrayBuffer(), {checkCRC32:true});
    return zip.file('Orbit-Connect.py').async('uint8array');
  }

  async function download(kind) {
    const desktop = kind === 'mcpb';
    const bundle = kind === 'bundle';
    const button = el(kind);
    button.disabled = true;
    try {
      const source = await installerSource();
      const text = new TextDecoder().decode(source);
      const data = text.match(/\nPAYLOAD = """\r?\n([a-zA-Z0-9+/=\r\n]+)\r?\n"""/);
      if (!data || !text.startsWith('#!/usr/bin/env python3')) throw Error();
      let bytes = desktop || bundle ? Uint8Array.from(atob(data[1]), ch => ch.charCodeAt(0)) : source;
      if (bundle) {
        const launchers = JSON.parse(text.match(/^# ORBIT_DOWNLOAD (.+)$/m)?.[1] || 'null');
        if (!launchers) throw Error();
        if (!window.JSZip) await loadVendor('jszip.min.js');
        const zip = new window.JSZip();
        for (const name of ['START HERE.txt', 'Start Orbit.command', 'Start-Linux.sh', 'Start Windows.cmd']) {
          if (typeof launchers[name] !== 'string') throw Error();
          zip.file(name, launchers[name], {unixPermissions: /\.(command|sh)$/.test(name) ? 0o100755 : 0o100644});
        }
        zip.file('Orbit-Connect.py', source);
        zip.file('Orbit.mcpb', bytes);
        bytes = await zip.generateAsync({type:'uint8array', platform:'UNIX', compression:'DEFLATE'});
      }
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([bytes], {type:'application/octet-stream'}));
      link.download = bundle ? 'Orbit-MCP.zip' : desktop ? 'Orbit.mcpb' : 'Orbit-Connect.py';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 60000);
      status(bundle ? 'Unzip Orbit-MCP.zip and open the launcher for your computer.' : desktop ? 'Open Orbit.mcpb in Claude Desktop.' : 'Run the command from your download folder.');
    } catch {
      status('Installer unavailable. Check that the host serves Orbit-MCP.zip or assets/orbit-connect.py, or use the standalone editor.', true);
    } finally { button.disabled = false; }
  }
  for (const kind of ['installer', 'mcpb', 'bundle']) el(kind).onclick = () => download(kind);
  refresh();
  return name => choose(clients.find(button => button.dataset.client === name) || clients[0]);
}

function createDialog() {
  const dialog = document.createElement('dialog');
  dialog.className = 'utility-dialog';
  dialog.id = 'workspace-dialog';
  dialog.setAttribute('aria-labelledby', 'workspace-title');
  dialog.innerHTML = `
    <div class="dialog-heading">
      <h2 id="workspace-title"><svg class="icon" aria-hidden="true"><use href="#i-route"/></svg>MCP workspace</h2>
      <button id="workspace-close" class="icon-button" aria-label="Close workspace"><svg class="icon"><use href="#i-close"/></svg></button>
    </div>
    <div class="ws-nav">
      <button id="workspace-files" aria-pressed="true" aria-controls="workspace-file-panel">Deck files</button>
      <button id="workspace-map" aria-pressed="false" aria-controls="workspace-map-panel">Story map</button>
      <button id="workspace-setup" aria-pressed="false" aria-controls="workspace-setup-panel">Client setup</button>
    </div>
    <div class="ws-content">
      <section id="workspace-file-panel">
        <p>Only save files you want your client to see.</p>
        <button type="button" class="ws-shortcut" id="workspace-connect">Connect an assistant →</button>
        <div class="ws-folder">
          <svg width="25" height="25" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true">
            <path d="M3 19V5a1 1 0 0 1 1-1h5l2 3h8a2 2 0 0 1 2 2v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1Z"/><path d="M3 10h18"/>
          </svg>
          <div class="ws-folder-info">
            <strong id="workspace-folder"></strong>
            <p id="workspace-folder-hint"></p>
          </div>
          <div class="ws-group">
            <button type="button" id="workspace-pick" class="ws-main">Choose folder</button>
            <button type="button" id="workspace-disconnect">Disconnect</button>
          </div>
        </div>
        <label id="workspace-watch-line" class="ws-check" hidden>
          <input type="checkbox" id="workspace-watch">Watch for changes while editing in this tab
        </label>
        <form id="workspace-new" novalidate>
          <h3>Save a new copy</h3>
          <div class="ws-name-line">
            <label class="ws-name"><span class="sr-only">New deck filename</span>
              <input id="workspace-name" maxlength="64" required autocomplete="off" spellcheck="false">
              <span>.orbit.json</span>
            </label>
            <button type="submit" class="ws-main" id="workspace-save">Save to folder</button>
            <button type="button" id="workspace-download">Download copy</button>
          </div>
          <label class="ws-check"><input type="checkbox" id="workspace-notes">Include private presenter notes</label>
        </form>
        <section class="ws-decks">
          <div class="ws-row">
            <h3 id="workspace-decks-title">Open a copy</h3>
            <div class="ws-group">
              <button id="workspace-refresh">Refresh</button>
              <button id="workspace-browse">Choose file</button>
              <input id="workspace-import" type="file" accept=".json,application/json" hidden>
            </div>
          </div>
          <p>Open files as editable copies. Changes stay in your browser until you save another copy.</p>
          <p id="workspace-warning" hidden>Only one project can be stored here. Download a backup before opening another deck.</p>
          <p id="workspace-skipped" hidden></p>
          <div id="workspace-list"></div>
        </section>
      </section>
      <section id="workspace-map-panel" hidden>
        <div class="map-preview"><p role="status"></p></div>
        <p>Try <strong>show_story</strong> with your current project. This local preview uses the same map as MCP Apps. No file is sent and no server connection is needed.</p>
        <p>In a compatible client, enable rendering on the server to preview actual slides and try deck styles.</p>
      </section>
      <section id="workspace-setup-panel" hidden>
        <div class="ws-quick">
          <h3>Connect to Orbit</h3>
          <div class="ws-starter">
            <div><strong>One download for all Orbit sites</strong>
              <p>Unzip and open the launcher for Mac, Windows or Linux. Requires uv or Python 3.11+.</p>
            </div>
            <button type="button" class="ws-main" id="workspace-bundle"><svg class="icon" aria-hidden="true"><use href="#i-download"/></svg>Orbit-MCP.zip</button>
          </div>
          <div class="ws-clients" role="group" aria-label="Choose a client">
            <button type="button" data-client="codex" aria-pressed="true">Codex</button>
            <button type="button" data-client="claude-code" aria-pressed="false">Claude Code</button>
            <button type="button" data-client="claude-desktop" aria-pressed="false">Claude Desktop</button>
            <button type="button" data-client="chatgpt" aria-pressed="false">ChatGPT</button>
          </div>
          <div class="ws-steps">
            <div class="ws-step">
              <h4 id="workspace-step-title">Set up on your computer</h4>
              <div id="workspace-tunnel" hidden>
                <p>Look for <strong>Plugins → Add custom MCP server → Tunnel</strong> in ChatGPT. Access depends on your plan and workspace permissions. If it’s missing, share a deck file directly where attachments are supported.</p>
                <p>If available, <a href="https://platform.openai.com/settings/organization/tunnels" target="_blank" rel="noopener noreferrer">set up an OpenAI tunnel</a> for your workspace and install the official tunnel-client. Run the launcher above and choose <strong>ChatGPT</strong>. Enter the restricted runtime key only in the local prompt.</p>
                <p>Keep the launcher open. Select the same tunnel in ChatGPT. Authorized users can read all eligible files in Orbit Decks until you stop the tunnel with Ctrl+C.</p>
              </div>
              <div id="workspace-direct">
              <div id="workspace-extension" hidden>
                <p>Open this unsigned extension in Claude Desktop. Review it before installing. If your app blocks local extensions or lacks MCPB 0.4 with uv, use the terminal option below.</p>
                <button type="button" class="ws-main" id="workspace-mcpb">Download Orbit.mcpb</button>
              </div>
              <div id="workspace-terminal">
                <p>Choose the client in the launcher, or use a command below.</p>
                <label for="workspace-method">Command setup</label>
                <select id="workspace-method">
                  <option value="uv">One command with uv</option>
                  <option value="local-uv">Download and run with uv</option>
                  <option value="python3">Python 3.11+ · macOS or Linux</option>
                  <option value="py">Python 3.11+ · Windows</option>
                </select>
                <p id="workspace-command-help"></p>
                <div class="ws-command">
                  <code id="workspace-command" tabindex="0"></code>
                  <div class="ws-group">
                    <button class="ws-main" type="button" id="workspace-installer">Download installer</button>
                    <button type="button" id="workspace-command-copy">Copy command</button>
                  </div>
                </div>
              </div>
              <label class="ws-check"><input type="checkbox" id="workspace-edit-access">Allow creating and editing decks in Orbit Decks</label>
              <p id="workspace-quick-note"></p>
              <button type="button" id="workspace-other-method" hidden>Use a terminal instead</button>
              </div>
            </div>
            <div class="ws-step">
              <h4>Share a copy</h4>
              <p><span id="workspace-restart">Restart your client. </span>Save a copy to <strong>Orbit Decks</strong> in your home folder. Only files in this folder are available to the client. Copies saved here omit private notes by default.</p>
              <button type="button" id="workspace-jump-files">Go to Deck files</button>
            </div>
            <div class="ws-step">
              <h4>Try this in <span id="workspace-client-name">Codex</span></h4>
              <p id="workspace-prompt">Use Orbit to list my decks and show the story map for the first one.</p>
              <button type="button" id="workspace-prompt-copy">Copy prompt</button>
            </div>
          </div>
          <p>Already connected? After a client edit, use <strong>Deck files → Review</strong> to bring the changes back. On iPad, transfer a downloaded copy to your computer.</p>
        </div>
        <details class="ws-manual" id="workspace-manual">
          <summary>Advanced setup · paths, rendering and other clients</summary>
          <p>To change an existing Orbit connection, review its settings before running the new command with <code>--replace</code> at the end. Without the Codex CLI, edit an existing entry in Codex settings instead.</p>
        <p>Run the server on the same computer as your MCP client. The editor exchanges files through a folder.</p>
        <label class="ws-package">Installation
          <select id="workspace-install"><option value="source">Orbit source folder</option><option value="wheel">Installed Python package</option></select>
        </label>
        <ol id="workspace-source-help">
          <li>In the Orbit source folder, activate a Python 3.11 or newer virtual environment and run <code>python -m pip install -r requirements-mcp.txt</code></li>
          <li>Make a private folder just for shared decks. Enter absolute paths on the computer running your client. Use the same Python environment.</li>
          <li>Merge this configuration into your client settings. Restart the client and choose the same folder in Deck files.</li>
        </ol>
        <div id="workspace-package-help" hidden>
          <p>Install the included wheel in a Python 3.11+ environment. Create a folder for shared decks, then enter the interpreter and folder paths below.</p>
          <code>python -m pip install orbitcanvas_mcp-0.34.0-py3-none-any.whl</code>
          <p>Merge the configuration into your client settings. Restart the client and choose the same folder in Deck files.</p>
        </div>
        <p>For charts, templates and styles, install Node.js 22.7 or newer on the client’s PATH.</p>
        <div class="ws-config-fields">
          <label>Client format<select id="workspace-format">
            <option value="json">Claude Desktop and other mcpServers clients · JSON</option>
            <option value="vscode">VS Code · .vscode/mcp.json</option>
            <option value="codex">Codex · config.toml</option>
          </select></label>
          <label>Python executable<input id="workspace-python" value="/absolute/path/to/orbit/.venv/bin/python" aria-describedby="workspace-path-hint" spellcheck="false" autocomplete="off"></label>
          <label>Server script<input id="workspace-script" value="/absolute/path/to/orbit/orbit_mcp_server.py" aria-describedby="workspace-path-hint" spellcheck="false" autocomplete="off"></label>
          <label>Deck folder<input id="workspace-path" value="/absolute/path/to/orbit-decks" aria-describedby="workspace-path-hint" spellcheck="false" autocomplete="off"></label>
        </div>
        <label class="ws-check"><input type="checkbox" id="workspace-write">Allow the MCP client to create and edit deck files</label>
        <label class="ws-check"><input type="checkbox" id="workspace-images" disabled>Allow the client to list and place local images (requires editing)</label>
        <div id="workspace-image-options" hidden>
          <label class="ws-package">Image folder<input id="workspace-images-path" placeholder="/path/to/photos" aria-describedby="workspace-path-hint" spellcheck="false" autocomplete="off"></label>
          <p>Use a separate folder with only the photos you want to share. Clients can see filenames and place PNG, JPEG or WebP images in public slides. Install the optional image tools in the server environment.</p>
          <code>python -m pip install "Pillow&gt;=11.3,&lt;14"</code>
        </div>
        <p id="workspace-path-hint" aria-live="polite"></p>
        <label class="ws-check"><input type="checkbox" id="workspace-render">Enable slide previews and, with write access, exports</label>
        <p id="workspace-render-hint" hidden>Rendering also needs Playwright and Chromium. Run
          <code>python -m pip install playwright<br>python -m playwright install chromium</code>
        </p>
        <div class="ws-row">
          <h3>Client configuration</h3>
          <button id="workspace-copy"><svg class="icon" aria-hidden="true"><use href="#i-copy"/></svg><span id="workspace-copy-label">Copy JSON</span></button>
        </div>
        <textarea id="workspace-config" readonly aria-label="Client configuration JSON" placeholder="Enter absolute paths above to preview the configuration." spellcheck="false"></textarea>
        <p>Read-only by default. Settings take effect when installed in your client. Disconnecting this tab leaves the server running.</p>
        </details>
      </section>
    </div>
    <p id="workspace-status" role="status" aria-live="polite"></p>`;
  document.body.append(dialog);
  return dialog;
}

export function setupWorkspace({ getDeck, replaceDeck, notify, openMenu }) {
  const dialog = createDialog();
  const el = key => dialog.querySelector('#workspace-' + key);
  const filename = el('name');
  const list = el('list');
  let directory, busy = false, scanId = 0;
  let previous = new Map(), baseline = false;

  // Background checks use metadata only. Defer the next check until the last
  // has finished and pause while editing is hidden or a presentation is open.
  const watch = el('watch');
  const projectMenu = document.getElementById('file-toggle');
  const workspace = document.getElementById('mcp-workspace');
  const presentation = document.getElementById('presentation');
  const menuTitle = projectMenu.title;
  const badge = document.createElement('span');
  badge.id = 'workspace-badge';
  badge.hidden = true;
  badge.setAttribute('aria-hidden', 'true');
  const counter = badge.cloneNode();
  counter.id = 'workspace-counter';
  projectMenu.append(badge);
  workspace.append(counter);
  const live = document.createElement('span');
  live.className = 'sr-only';
  live.setAttribute('role', 'status');
  projectMenu.after(live);
  let timer;

  function updateBadge() {
    const count = watch.checked ? [...previous.values()].filter(item => item.change).length : 0;
    badge.hidden = counter.hidden = !count;
    badge.textContent = count > 99 ? '99+' : String(count);
    counter.textContent = count + (count === 1 ? ' update' : ' updates');
    const label = count ? counter.textContent + ' in MCP workspace' : '';
    projectMenu.title = count ? menuTitle + ' · ' + label : menuTitle;
    if (live.textContent !== label) live.textContent = label;
  }

  function watching() {
    return directory && watch.checked && !document.hidden && !presentation?.open && !dialog.open;
  }
  function schedule() {
    clearTimeout(timer);
    if (!watching()) return;
    timer = setTimeout(async () => {
      if (!watching()) return;
      if (!busy) await refresh(true);
      schedule();
    }, 5000);
  }
  watch.onchange = () => {
    if (!directory) watch.checked = false;
    updateBadge();
    status(watch.checked ? 'Watching while you edit in this tab. Choose Review to inspect a file.' : 'Watching stopped.');
    schedule();
  };
  document.addEventListener('visibilitychange', schedule);
  presentation?.addEventListener('close', schedule);



  function status(text = '', error = false) {
    el('status').textContent = text;
    el('status').classList.toggle('ws-error', error);
  }
  function report(error) {
    if (error.name === 'AbortError') return;
    if (error.name === 'TypeMismatchError') {
      status('There is a folder with that name. Choose a different filename.', true);
      return;
    }
    if (['SecurityError', 'NotAllowedError'].includes(error.name)) {
      status('Folder access is unavailable. Try Choose file and Download copy instead.', true);
    } else if (error.name === 'NotFoundError') {
      status('This file or folder moved. Refresh or choose the folder again.', true);
    } else status(error.message || 'The operation failed. Try again.', true);
  }
  async function run(task) {
    if (busy) return;
    busy = true;
    dialog.setAttribute('aria-busy', 'true');
    status();
    try { await task(); } catch (error) { report(error); }
    finally {
      busy = false;
      dialog.removeAttribute('aria-busy');
    }
  }

  function folderInfo() {
    el('warning').hidden = !document.getElementById('open-library')?.hidden;
    el('folder').textContent = directory?.name ?? (canPick ? 'No folder selected' : 'File exchange');
    el('folder-hint').textContent = directory
      ? 'Access lasts for this tab. Refresh to see file changes.'
      : canPick ? 'Choose the folder used by the Orbit MCP server.'
        : 'Folder access is unavailable here. Download a copy to the server folder or open a file from it.';
    el('pick').hidden = !canPick;
    el('pick').textContent = directory ? 'Switch' : 'Choose folder';
    el('pick').classList.toggle('ws-main', !directory);
    for (const id of ['disconnect', 'refresh', 'save', 'watch-line']) el(id).hidden = !directory;
    el('download').classList.toggle('ws-main', !directory);
    el('decks-title').textContent = directory ? 'Decks in folder' : 'Open a copy';
  }

  function acknowledge(file, summary) {
    previous.set(file.name, { stamp: stamp(file), summary });
    updateBadge();
  }

  async function openCopy(file, fromFolder) {
    const deck = await readDeck(file);
    if (!await confirmImages(deck)) return;
    if (await replaceDeck(deck) === false) {
      status('Could not open a new project. Check your browser storage and save any unsaved changes.', true);
      return;
    }
    if (fromFolder) acknowledge(file, summarize(deck));
    dialog.close();
    notify('Opened a copy of ' + file.name);
  }

  function fileRow({ entry, file, change, summary }) {
    const row = document.createElement('article');
    const info = document.createElement('div');
    const name = document.createElement('strong');
    const details = document.createElement('small');
    name.textContent = file.name;
    details.textContent = new Date(file.lastModified).toLocaleString(undefined,
      { dateStyle: 'medium', timeStyle: 'short' }) + ' · ' + Math.ceil(file.size / 1024).toLocaleString() + ' KB';
    info.append(name, details);
    if (change) {
      const marker = document.createElement('span');
      marker.className = change === 'new' ? 'ws-new' : 'ws-changed';
      marker.textContent = change === 'new' ? 'New file' : 'File changed';
      info.append(marker);
    }
    const actions = document.createElement('div');
    actions.className = 'ws-group';
    const open = document.createElement('button');
    open.textContent = change === 'changed' ? 'Reload as copy' : 'Open copy';
    open.setAttribute('aria-label', open.textContent + ' of ' + file.name);
    const review = document.createElement('button');
    const panel = document.createElement('div');
    panel.className = 'ws-review';
    panel.hidden = true;
    review.setAttribute('aria-expanded', 'false');
    review.textContent = 'Review';
    review.setAttribute('aria-label', 'Review ' + file.name);
    async function latest() {
      const fresh = await entry.getFile();
      if (stamp(fresh) !== stamp(file)) {
        await refresh();
        throw new Error('This file changed again. Review the latest version before opening.');
      }
      return fresh;
    }
    open.onclick = () => run(async () => openCopy(await latest(), true));
    review.onclick = () => run(async () => {
      if (panel.hidden) {
        const fresh = await latest();
        const sample = summarize(await readDeck(fresh));
        panel.replaceChildren(...reviewContent(sample, summary));
        // The first review of an existing file establishes a baseline. Later
        // revisions still require an explicit acknowledgement before advancing.
        if (!change && !summary) acknowledge(fresh, sample);
        if (change) {
          const mark = document.createElement('button');
          mark.textContent = 'Mark reviewed';
          mark.onclick = () => run(async () => {
            acknowledge(await latest(), sample);
            row.replaceWith(fileRow({ entry, file, summary: sample }));
            status('Marked ' + file.name + ' as reviewed. Your project is unchanged.');
          });
          panel.append(mark);
        }
      }
      panel.hidden = !panel.hidden;
      review.setAttribute('aria-expanded', String(!panel.hidden));
      review.textContent = panel.hidden ? 'Review' : 'Hide';
      review.setAttribute('aria-label', (panel.hidden ? 'Review ' : 'Hide review of ') + file.name);
      if (!panel.hidden) panel.scrollIntoView({ block: 'nearest' });
    });
    actions.append(review, open);
    row.append(info, actions, panel);
    return row;
  }

  async function refresh(background = false) {
    const current = directory;
    const id = ++scanId;
    if (!current) return;
    const files = [];
    let skipped = 0;
    list.setAttribute('aria-busy', 'true');
    const active = () => id === scanId && (!background || watching());
    try {
      if (background && current.queryPermission && await current.queryPermission({ mode: 'read' }) !== 'granted') {
        throw new DOMException('Read permission expired', 'NotAllowedError');
      }
      for await (const entry of current.values()) {
        if (!active()) return;
        if (entry.kind !== 'file' || !entry.name.toLowerCase().endsWith(extension)) continue;
        if (!entry.name.endsWith(extension) || !validName(entry.name.slice(0, -extension.length))) {
          skipped++;
          continue;
        }
        try {
          const file = await entry.getFile();
          const prior = previous.get(file.name);
          const change = prior ? prior.change || (prior.stamp !== stamp(file) ? 'changed' : '')
            : baseline ? 'new' : '';
          files.push({ entry, file, change, summary: prior?.summary });
        } catch (error) {
          if (error.name !== 'NotFoundError') throw error;
        }
      }
      if (!active()) return;
      baseline = true;
      previous = new Map(files.map(({ file, change, summary }) =>
        [file.name, { stamp: stamp(file), change, summary }]));
      updateBadge();
      if (background) return;
      el('skipped').hidden = !skipped;
      el('skipped').textContent = skipped + (skipped === 1 ? ' unsupported filename.' : ' unsupported filenames.') +
        ' Use Choose file to open one, then save a copy. Start with a letter or digit and use up to 64 letters, digits, hyphens or underscores before .orbit.json.';
      files.sort((a, b) => Number(!!b.change) - Number(!!a.change) ||
        b.file.lastModified - a.file.lastModified || a.file.name.localeCompare(b.file.name));
      list.replaceChildren(...files.map(fileRow));
      if (!files.length) list.textContent = 'No matching .orbit.json files yet. Save a copy or create a deck in your MCP client.';
    } catch (error) {
      if (active()) {
        list.replaceChildren();
        if (background) {
          watch.checked = false;
          updateBadge();
          notify('Workspace checks stopped. Choose your folder again in MCP workspace.');
        } else report(error);
      }
    } finally { if (id === scanId) list.removeAttribute('aria-busy'); }
  }

  function chooseFolder(handle) {
    directory = handle;
    watch.checked = false;
    el('skipped').hidden = true;
    clearTimeout(timer);
    baseline = false;
    previous.clear();
    updateBadge();
    list.replaceChildren();
    list.removeAttribute('aria-busy');
    el('notes').checked = false;
    folderInfo();
    refresh();
  }
  el('pick').onclick = () => run(async () => {
    chooseFolder(await window.showDirectoryPicker({ id: 'orbit-workspace', mode: 'read' }));
  });
  el('disconnect').onclick = () => {
    if (busy) return;
    chooseFolder(undefined);
    status('Folder disconnected from this tab.');
  };
  el('refresh').onclick = () => { status(); refresh(); };
  el('browse').onclick = () => el('import').click();
  el('import').onchange = event => {
    const [file] = event.target.files;
    event.target.value = '';
    if (file) run(() => openCopy(file, false));
  };

  function save(toFolder) {
    run(async () => {
      const base = filename.value.trim();
      if (!validName(base)) {
        filename.focus();
        throw new Error('Use 1–64 letters or digits, with hyphens or underscores after the first character. Avoid device names like CON.');
      }
      const name = base + extension;
      const data = copyOf(getDeck(), el('notes').checked);
      if (toFolder) {
        const sample = summarize(getDeck());
        const saved = await createFile(directory, name, data);
        acknowledge(saved, sample);
        status('Saved ' + name + ' to ' + directory.name + '.');
        refresh();
      } else {
        const link = document.createElement('a');
        link.download = name;
        link.href = URL.createObjectURL(data);
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 30000);
        status('Place ' + name + ' in the server folder to use it with your MCP client.');
      }
      el('notes').checked = false;
    });
  }
  el('new').onsubmit = event => { event.preventDefault(); save(Boolean(directory)); };
  el('download').onclick = () => save(false);

  function config() {
    const installed = el('install').value === 'wheel';
    el('script').closest('label').hidden = installed;
    el('source-help').hidden = installed;
    el('package-help').hidden = !installed;
    el('images').disabled = !el('write').checked;
    if (el('images').disabled) el('images').checked = false;
    const pictures = el('images').checked;
    el('image-options').hidden = !pictures;
    const fields = [el('python'), ...(installed?[]:[el('script')]), el('path'), ...(pictures?[el('images-path')]:[])];
    const paths = fields.map(input => input.value.trim());
    const command = paths[0], folder = el('path').value.trim(), library = el('images-path').value.trim();
    const styles = paths.map(absolutePathStyle);
    const normalize = path => styles[0] === 'windows'
      ? path.toLowerCase().replaceAll('\\','/').replace(/\/+$/,'') : path.replace(/\/+$/,'');
    const same = pictures && normalize(folder) === normalize(library);
    const invalid = styles.indexOf(null);
    const example = paths.some(value => value.startsWith('/absolute/path/'));
    // On Windows a POSIX-style /decks path depends on the current drive.
    const mixed = !example && invalid < 0 && styles.some(style => style !== styles[0]);
    fields.forEach((field, i) => {
      field.setAttribute('aria-invalid', String(!styles[i] || (mixed && styles[i] !== styles[0]) || (same && field === el('images-path'))));
    });
    let message = '';
    if (invalid >= 0) {
      message = fields[invalid].labels[0].textContent + ' needs an absolute path. Start with / on macOS or Linux, or a drive like C:\\ or a network share on Windows.';
    } else if (example) {
      message = 'Replace the sample paths with absolute paths on your computer to enable copying.';
    } else if (mixed) {
      message = 'Use the same path format for all fields. Enter Windows paths or macOS and Linux paths.';
    } else if (same) {
      message = 'Choose a separate folder for photos.';
    } else if (directory && folder.split(/[\\/]/).filter(Boolean).at(-1) !== directory.name) {
      message = 'Check the deck folder path. You chose “' + directory.name + '” in Deck files.';
    }
    if (el('path-hint').textContent !== message) el('path-hint').textContent = message;
    el('copy').disabled = invalid >= 0 || mixed || example || same;
    const launcher = installed ? ['-P', '-m', 'orbit_mcp'] : [paths[1]];
    const args = [...launcher, '--workspace', folder];
    if (el('write').checked) args.push('--allow-write');
    if (el('render').checked) args.push('--allow-render');
    if (pictures) args.push('--image-library',library);
    el('render-hint').hidden = !el('render').checked;
    const format = el('format').value;
    // JSON string escaping is also valid for TOML basic strings, including
    // Windows paths. DEL, allowed verbatim in JSON, must be escaped in TOML.
    const quote = value => JSON.stringify(value).replaceAll('\x7f', '\\u007f');
    const client = format === 'vscode'
      ? { servers: { orbit: { type: 'stdio', command, args } } }
      : { mcpServers: { orbit: { command, args } } };
    const type = format === 'codex' ? 'TOML' : 'JSON';
    el('config').value = invalid >= 0 || mixed || same ? '' : format === 'codex'
      ? '[mcp_servers.orbit]\ncommand = ' + quote(command) + '\nargs = ' + quote(args)
      : JSON.stringify(client, null, 2);
    el('copy-label').textContent = 'Copy ' + type;
    el('config').setAttribute('aria-label', 'Client configuration ' + type);
  }
  el('manual').oninput = () => { status(); config(); };
  el('copy').onclick = async () => {
    try {
      await navigator.clipboard.writeText(el('config').value);
      status('Copied configuration.');
    } catch {
      el('config').focus();
      el('config').select();
      status('Use your browser’s Copy command to copy the selected configuration.');
    }
  };

  const chooseClient = setupQuickConnect(dialog, el, status);
  let mapSession;
  function select(setup, map = false) {
    if (busy) return;
    status();
    mapSession?.abort();
    el('file-panel').hidden = setup || map;
    el('setup-panel').hidden = !setup;
    el('map-panel').hidden = !map;
    el('map').setAttribute('aria-pressed', String(map));
    el('files').setAttribute('aria-pressed', String(!setup && !map));
    el('setup').setAttribute('aria-pressed', String(setup));
    dialog.querySelector('.ws-content').scrollTop = 0;
    if (setup) config();
    else if (map) {
      mapSession = new AbortController();
      mountStoryMap(el('map-panel'), getDeck(), mapSession.signal);
    } else refresh();
  }
  el('files').onclick = () => select(false);
  el('map').onclick = () => select(false, true);
  el('setup').onclick = () => select(true);
  el('connect').onclick = () => { select(true); el('setup').focus(); };
  el('close').onclick = () => { if (!busy) dialog.close(); };
  dialog.oncancel = event => { if (busy) event.preventDefault(); };
  dialog.onclose = () => {
    mapSession?.abort();
    scanId++;
    projectMenu.focus({ preventScroll: true });
    list.replaceChildren();
    schedule();
  };
  function openWorkspace(client) {
    clearTimeout(timer);
    openMenu(false);
    filename.value = nameFor(getDeck().title);
    el('notes').checked = false;
    folderInfo();
    if (client) chooseClient(client);
    select(Boolean(client));
    dialog.showModal();
  }
  workspace.onclick = () => openWorkspace();
  return openWorkspace;
}
