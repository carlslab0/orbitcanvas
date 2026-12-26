import { localPlan } from './ai-structured.js';
import { buildPrompt, readDraft } from './ai-drafts.js';
import { routeSource, routePrompt, readRoute, routePatch } from './ai-route.js';
import { deviceAvailability, deviceGenerate } from './ai-device.js';
import { gpuAvailability, gpuGenerate } from './ai-webgpu.js';
import { cloudConnected, cloudConnect, cloudDisconnect, cloudGenerate, CLOUD_MODEL, CLOUD_LIMIT } from './ai-cloud.js';
import { outlineSource } from './chapters.js';

const deviceIcon = '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="13" rx="2"/><path d="M2 20h20M10 14h4"/></svg>';
const cloudIcon = '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="M7 19a5 5 0 1 1 0-10 6 6 0 0 1 11.6 1.5 4.3 4.3 0 0 1-.6 8.5z"/></svg>';
const modes = {
  draft: ['What’s your presentation about?', 'Explain how a rooftop garden works to a class of ten-year-olds.', 'Draft slides'],
  rewrite: ['Text to rewrite', 'Paste a paragraph or select a text box before opening Orbit AI.', 'Rewrite text'],
  route: ['Who’s listening? What matters most?', 'A board meeting. Focus on the decision and the next step.', 'Plan talk'],
};
const preference = 'orbit.ai.mode';

export function openAIStudio({ icon, shared, library, deck, initialText, canInsert, slides, rewrite, route }) {
  const dialog = document.createElement('dialog');
  dialog.className = 'utility-dialog';
  dialog.id = 'orbit-ai';
  dialog.setAttribute('aria-labelledby', 'ai-title');
  dialog.innerHTML = `
    <header><span class="ai-mark">${icon('spark')}</span><h2 id="ai-title">Orbit AI</h2>
      <button class="icon-button" id="ai-close" aria-label="Close Orbit AI">${icon('close')}</button></header>
    <div id="ai-scroll">
      <section id="ai-compose">
        <fieldset class="ai-options"><legend>Where should AI run?</legend>
          <label><input type="radio" name="ai-mode" value="device"><span>${deviceIcon}<b>On this device</b><small>Private · No credits</small></span></label>
          <label><input type="radio" name="ai-mode" value="cloud"><span>${cloudIcon}<b>OpenAI cloud</b><small>Online · OpenRouter</small></span></label>
        </fieldset>
        <div id="ai-device">
          <div class="ai-line" id="ai-engine-row" hidden><label for="ai-engine">Local model</label>
            <select id="ai-engine"><option value="gpu">Qwen · WebGPU</option><option value="native">Gemini Nano · Chrome</option></select></div>
          <p id="ai-support" aria-live="polite">Checking this browser…</p>
        </div>
        <div id="ai-cloud" hidden>
          <div class="ai-line">
            <strong id="ai-account"></strong><button class="secondary-button" id="ai-connect"></button>
          </div>
          <p id="ai-billing">Uses your OpenRouter credits. $${CLOUD_LIMIT} credit limit per one-hour key. Linked provider charges can be separate.
            <a href="https://openrouter.ai/settings/keys" rel="noopener noreferrer" target="_blank">Manage keys</a></p>
          <label id="ai-manual-choice"><input type="checkbox" id="ai-manual"> Use ChatGPT by copy and paste instead</label>
        </div>
        <fieldset class="ai-tabs"><legend>Choose a task</legend>
          <label><input type="radio" name="ai-task" value="draft"><span>Create slides</span></label>
          <label><input type="radio" name="ai-task" value="rewrite"><span>Rewrite</span></label>
          <label><input type="radio" name="ai-task" value="route"><span>Shorter talk</span></label>
        </fieldset>
        <div class="ai-line"><label id="ai-label" for="ai-text"></label><button id="ai-example">Try example</button></div>
        <textarea id="ai-text" rows="4" dir="auto" maxlength="2000" spellcheck="false"></textarea>
        <div id="ai-settings">
          <label>Slides<select id="ai-count"><option>3</option><option selected>5</option><option>8</option></select></label>
          <label>Tone<select id="ai-tone"><option>Professional</option><option>Conversational</option><option>Persuasive</option></select></label>
          <label>Action<select id="ai-style"><option>Polish</option><option>Shorten</option><option>Expand</option></select></label>
          <label>Time<select id="ai-time"><option value="3">3 minutes</option><option value="5" selected>5 minutes</option><option value="10">10 minutes</option></select></label>
          <label>Language<select id="ai-language"><option value="en">English</option><option value="de">Deutsch</option><option value="es">Español</option><option value="fr">Français</option><option value="ja">日本語</option></select></label>
        </div>
        <details id="ai-frames"><summary></summary><div></div></details>
        <p id="ai-scope"></p>
      </section>
      <section id="ai-handoff" hidden>
        <h3>Use your ChatGPT account</h3>
        <p>Copy this prompt into <a href="https://chatgpt.com/" target="_blank" rel="noopener noreferrer">ChatGPT ↗</a>. Paste its response below. Orbit sends nothing automatically.</p>
        <textarea id="ai-clipboard" aria-label="Prepared prompt" rows="4" readonly></textarea>
        <div class="ai-line"><button class="secondary-button" id="ai-copy">Copy prompt</button></div>
        <label for="ai-paste">ChatGPT response</label><textarea id="ai-paste" dir="auto" rows="5" maxlength="12000" spellcheck="false"></textarea>
      </section>
      <section id="ai-review" hidden>
        <h3 id="ai-result-title" tabindex="-1"></h3>
        <p id="ai-check"></p>
        <textarea id="ai-result" dir="auto" aria-label="Edit result" rows="10" spellcheck="false"></textarea>
        <div id="ai-route"><label for="ai-name">Route name</label><input type="text" id="ai-name" dir="auto" maxlength="80"><ol></ol></div>
        <label id="ai-target" hidden>Destination<select id="ai-destination"><option value="new">New deck</option><option value="current">Add to this deck</option></select></label>
        <p>Check facts and wording before applying.${shared ? ' Changes will sync to this shared deck.' : ''}</p>
      </section>
      <progress id="ai-progress" max="1" hidden></progress>
      <p role="status" id="ai-status"></p><p role="alert" id="ai-error"></p>
    </div>
    <footer><button class="secondary-button" id="ai-back">Cancel</button><button class="primary-button" id="ai-next"></button></footer>`;
  const el = key => dialog.querySelector('#ai-' + key);
  const radio = (name, value) => dialog.querySelector('input[name="ai-' + name + '"][value="' + value + '"]');
  const frames = routeSource(deck);
  const input = { draft:'', rewrite:initialText, route:'' };
  let task = initialText ? 'rewrite' : 'draft', mode = 'device', stage = 'compose', request, stops, controller;
  let local = {}, probeId = 0, preferredEngine;
  try { if (localStorage.getItem(preference) === 'cloud') mode = 'cloud'; } catch {}
  radio('mode', mode).checked = radio('task', task).checked = true;
  el('destination').value = library && !shared ? 'new' : 'current';
  const checks = frames.map(({title}) => {
    const label = document.createElement('label');
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.checked = true;
    label.append(box, document.createTextNode(title));
    el('frames').querySelector('div').append(label);
    return box;
  });
  const selected = () => frames.filter((_,i) => checks[i].checked);
  const manual = () => mode === 'cloud' && el('manual').checked;
  const engine = () => local[el('engine').value];
  const canRun = model => !!model && model.state !== 'unavailable';
  function refresh() {
    const busy = !!controller, cloud = mode === 'cloud', connected = cloudConnected();
    const status = engine();
    el('device').hidden = cloud;
    el('cloud').hidden = !cloud;
    el('engine-row').hidden = !canRun(local.native) || !canRun(local.gpu);
    el('support').textContent = status ? status.message + (canRun(status) ? '' : ' Or choose OpenAI cloud above.') : 'Checking this browser…';
    el('connect').hidden = !connected;
    el('connect').textContent = 'Disconnect';
    el('account').textContent = CLOUD_MODEL + (connected ? ' · Connected for this tab' : ' via OpenRouter');
    el('account').parentElement.hidden = el('billing').hidden = manual();
    el('frames').querySelector('summary').textContent = frames.length ? selected().length + ' of ' + frames.length + ' frame titles included' : 'Add a titled frame to plan a talk.';
    el('scope').textContent = manual() ? 'Review the prompt before you copy it. No API connection needed.' :
      (cloud ? 'Generate sends ' : 'Stays on this device. AI reads ') +
      (task === 'route' ? 'your brief, checked titles and settings' : 'only the text above and your settings') +
      (cloud ? ' to OpenRouter and the model provider.' : '.') +
      (shared ? ' Applied changes sync to collaborators.' : '');
    for (const name of ['compose','handoff','review']) {
      el(name).hidden = stage !== name;
      el(name).inert = busy;
    }
    const next = el('next');
    next.hidden = busy;
    el('back').textContent = busy ? 'Stop' : stage === 'compose' ? 'Cancel' : 'Back';
    const connect = cloud && !connected && !manual();
    next.disabled = stage === 'compose' && ((!cloud && !canRun(status)) ||
      (!connect && (task === 'route' ? !selected().length : !el('text').value.trim())));
    if (stage === 'review') {
      next.textContent = task === 'draft' ? 'Preview slides' : task === 'route' ? 'Add route' :
        initialText ? 'Replace text' : canInsert ? 'Insert text' : 'Copy text';
    } else if (stage === 'handoff') next.textContent = 'Review response';
    else if (manual()) next.textContent = 'Prepare prompt';
    else if (connect) next.textContent = 'Connect OpenRouter';
    else next.textContent = (!cloud && status?.state === 'download' ? 'Download & ' + modes[task][2].toLowerCase() : modes[task][2]);
  }
  async function checkModels() {
    const id = ++probeId;
    local = {};
    refresh();
    const [native,gpu] = await Promise.all([deviceAvailability(el('language').value), gpuAvailability()]);
    if (!dialog.open || id !== probeId) return;
    local = {native,gpu};
    el('engine').value = canRun(local[preferredEngine]) ? preferredEngine :
      native.state === 'ready' || (!canRun(gpu) && canRun(native)) ? 'native' : 'gpu';
    refresh();
  }
  function showTask() {
    el('label').textContent = modes[task][0];
    el('text').placeholder = modes[task][1];
    el('text').value = input[task];
    el('example').hidden = task !== 'draft' || !!input[task];
    el('frames').hidden = task !== 'route';
    for (const [id,kind] of Object.entries({tone:'draft',count:'draft',style:'rewrite',time:'route'})) {
      el(id).parentElement.hidden = task !== kind;
    }
    refresh();
  }
  function error(message) {
    el('error').textContent = message;
    if (message) el('error').scrollIntoView({block:'nearest'});
  }
  function show(where) {
    stage = where;
    error('');
    el('status').textContent = '';
    refresh();
    el('scroll').scrollTop = 0;
  }
  el('text').oninput = () => {
    input[task] = el('text').value;
    el('example').hidden = task !== 'draft' || !!input[task];
    error('');
    refresh();
  };
  el('example').onclick = () => {
    el('text').value = modes.draft[1];
    el('text').oninput();
    el('text').focus();
  };
  el('compose').onchange = event => {
    const field = event.target;
    if (field === el('text')) return;
    error('');
    el('status').textContent = '';
    if (field === el('engine')) preferredEngine = field.value;
    if (field.name === 'ai-mode') {
      mode = field.value;
      try { localStorage.setItem(preference, mode); } catch {}
      if (mode === 'device') checkModels();
    } else if (field.name === 'ai-task') {
      task = field.value;
      showTask();
    } else if (field === el('language') && mode === 'device') checkModels();
    refresh();
  };
  function review(answer) {
    el('route').hidden = task !== 'route';
    el('result').hidden = task === 'route';
    el('target').hidden = task !== 'draft' || shared || !library;
    if (task === 'route') {
      stops = readRoute(answer, request);
      el('result-title').textContent = stops.length + (stops.length === 1 ? ' stop · ' : ' stops · ') + request.minutes + ' minutes';
      el('check').textContent = 'The original talk stays intact. Times are speaking cues. This route shares the same frames.';
      el('name').value = request.minutes + '-minute talk';
      el('route').querySelector('ol').replaceChildren(...stops.map((stop,i) => {
        const row = document.createElement('li'), label = document.createElement('label');
        label.textContent = stop.title + ' · ' + stop.seconds + 's';
        const cue = document.createElement('textarea');
        cue.rows = 2;
        cue.dir = 'auto';
        cue.maxLength = 320;
        cue.value = stop.cue;
        cue.oninput = () => { stops[i] = {...stop, cue:cue.value.trim()}; };
        label.append(cue);
        row.append(label);
        return row;
      }));
    } else {
      const result = readDraft(answer, request);
      el('result').maxLength = task === 'draft' ? 12000 : 3000;
      el('result').value = result;
      el('result-title').textContent = task === 'draft' ? 'Review ' + outlineSource(result).length + ' slides' : 'Review your rewrite';
      el('check').textContent = task === 'draft' ? 'Use # for chapters and indent slide details. Choose a canvas layout next.' :
        initialText ? 'This replaces the selected text. You can undo it.' :
          canInsert ? 'This adds an editable text box.' : 'Copy this text, then select a slide to paste it.';
    }
    show('review');
  }
  async function run(connect) {
    if (controller) return;
    const job = controller = new AbortController();
    const signal = job.signal;
    const cloud = mode === 'cloud', gpu = el('engine').value === 'gpu';
    const onStatus = msg => {
      if (signal.aborted) return;
      el('status').textContent = msg;
      el('status').scrollIntoView({block:'nearest'});
    };
    const onProgress = fraction => {
      if (signal.aborted) return;
      el('progress').value = fraction;
      onStatus(fraction < 1 ? 'Preparing local model · ' + Math.round(fraction * 100) + '%' : 'Writing on this device…');
    };
    error('');
    el('progress').hidden = false;
    el('progress').removeAttribute('value');
    refresh();
    try {
      if (connect) {
        await cloudConnect({signal,onStatus});
        onStatus('Connected. Review your text before generating.');
        return;
      }
      request = {task, text:el('text').value.trim(), count:Number(el('count').value),
        style:el(task === 'rewrite' ? 'style' : 'tone').value, language:el('language').value};
      if (task === 'route') Object.assign(request, {minutes:Number(el('time').value), frames:selected()});
      const prompt = task === 'route' ? routePrompt(request) : buildPrompt(request);
      if (manual()) {
        el('clipboard').value = prompt;
        el('paste').value = '';
        show('handoff');
        return;
      }
      onStatus(cloud ? 'Connecting…' : 'Preparing local model…');
      const generate = cloud ? cloudGenerate : gpu ? gpuGenerate : deviceGenerate;
      const plan = !cloud && gpu ? localPlan(request, prompt) : {prompt, decode:value => value};
      const answer = await generate(plan.prompt, {signal,onProgress,onStatus,language:request.language,schema:plan.schema});
      signal.throwIfAborted();
      if (!cloud) checkModels();
      review(plan.decode(answer));
    } catch (reason) {
      if (!signal.aborted) {
        el('status').textContent = '';
        error(reason.message || 'Generation failed. Please try again.');
      }
    } finally {
      if (controller === job) {
        controller = null;
        el('progress').hidden = true;
        refresh();
        if (stage === 'review') el('result-title').focus();
        if (stage === 'handoff') el('copy').focus();
      }
    }
  }
  function stop() {
    controller?.abort();
    controller = null;
    el('progress').hidden = true;
    el('status').textContent = mode === 'cloud' ? 'Stopped. A submitted request may still use credits.' : 'Stopped. No edits applied.';
    refresh();
  }
  async function copy(field) {
    try {
      await navigator.clipboard.writeText(field.value);
      el('status').textContent = 'Copied.';
    } catch {
      field.focus();
      field.select();
      error('Copy the selected text using your keyboard or the Edit menu.');
    }
  }
  el('copy').onclick = () => copy(el('clipboard'));
  el('connect').onclick = () => {
    cloudDisconnect();
    error('');
    el('status').textContent = 'Disconnected from this tab. Revoke the key in OpenRouter to end access immediately.';
    refresh();
  };
  el('next').onclick = () => {
    error('');
    try {
      if (stage === 'compose') return run(mode === 'cloud' && !manual() && !cloudConnected());
      if (stage === 'handoff') return review(el('paste').value);
      if (task === 'route') route(routePatch(deck, el('name').value.trim(), stops));
      else {
        const value = el('result').value.trim();
        if (!value) throw Error('Enter some text before continuing.');
        if (task === 'draft') {
          outlineSource(value);
          slides(value, el('destination').value === 'new');
        } else if (initialText || canInsert) rewrite(value);
        else return copy(el('result'));
      }
      dialog.close();
    } catch (reason) { error(reason.message); }
  };
  el('back').onclick = () => {
    if (controller) return stop();
    if (stage === 'compose') return dialog.close();
    show(stage === 'review' && manual() ? 'handoff' : 'compose');
  };
  el('close').onclick = () => dialog.close();
  dialog.oncancel = event => {
    if (controller) { event.preventDefault(); stop(); }
  };
  dialog.onclose = () => { controller?.abort(); dialog.remove(); };
  dialog.onkeydown = event => event.stopPropagation();
  document.body.append(dialog);
  showTask();
  dialog.showModal();
  if (mode === 'device') checkModels();
  if (!matchMedia('(pointer:coarse)').matches) el('text').focus({preventScroll:true});
}
