import { localPlan } from './ai-structured.js';
import { buildPrompt, readDraft } from './ai-drafts.js';
import { routeSource, routePrompt, readRoute, routePatch } from './ai-route.js';
import { deviceAvailability, deviceGenerate } from './ai-device.js';
import { gpuAvailability, gpuRun } from './ai-webgpu.js';
import { cloudConnected, cloudConnect, cloudDisconnect, cloudGenerate, CLOUD_LIMIT } from './ai-cloud.js';
import { customGenerate } from './ai-custom.js';
import { setupProviders, modelPicker, customPanel } from './ai-providers.js';
import { slidePreview, deckStyle, setupReview } from './ai-review.js';
import { askPrompt, storyPrompt, localContext, sourceTable } from './ai-storyboard.js';
import { featureMatches } from './ai-features.js';
import { historyButton, historyPanel, setupHistory } from './ai-history-ui.js';
import { revisionPreflight, setupRevision } from './ai-revise.js';
import { revisionOptions, setupRevisionOptions } from './ai-revision-options.js';
import { revisionReview, setupRevisionReview } from './ai-revision-ui.js';
import { stylePrompt } from './ai-presentation-style.js';
import { setupAnimate, animateOptions, animateReview } from './ai-animate.js';
import { imageProvider,imagePanel,imageReady,makeImage } from './ai-image.js';
import { CLOUD_IMAGE_MODEL } from './ai-cloud.js';

const deviceIcon = '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="13" rx="2"/><path d="M2 20h20M10 14h4"/></svg>';
const cloudIcon = '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="M7 19a5 5 0 1 1 0-10 6 6 0 0 1 11.6 1.5 4.3 4.3 0 0 1-.6 8.5z"/></svg>';
const modes = {
  draft: ['What’s your presentation about?', 'Explain how a rooftop garden works to a class of ten-year-olds.', 'Draft slides'],
  rewrite: ['Text to rewrite', 'Paste a paragraph or select a text box before opening Orbit AI.', 'Rewrite text'],
  ask: ['What would you like to do in Orbit?', 'How do I create a linked chart or make a zoomable topic map?', 'Ask Orbit'],
  route: ['Who’s listening? What matters most?', 'A board meeting. Focus on the decision and the next step.', 'Plan talk'],
  revise: ['Direction (optional)', 'Keep our terminology, use a warmer tone, and make headings specific.', 'Review changes'],
  image: ['Describe the picture', 'An editorial watercolor of a green seedling in a terracotta pot, on a cream background.', 'Generate image'],
  animate: ['How should the story move?', 'Reveal the process in order. Zoom out between topics and pause on the conclusion.', 'Plan animation'],
};
const preference = 'orbit.ai.mode';

export function openAIStudio({ icon, shared, library, deck, initialText, canInsert, renderFrame, slides, rewrite, route, selection, revise, checkProject, insertImage, animate }) {
  const dialog = document.createElement('dialog');
  dialog.className = 'utility-dialog';
  dialog.id = 'orbit-ai';
  dialog.setAttribute('aria-labelledby', 'ai-title');
  dialog.innerHTML = `
    <header><span class="ai-mark">${icon('spark')}</span><h2 id="ai-title">Orbit AI</h2>
      ${historyButton}
      <button class="icon-button" id="ai-close" aria-label="Close Orbit AI">${icon('close')}</button></header>
    <div id="ai-scroll">
      ${historyPanel}
      <section id="ai-compose">
        <fieldset class="ai-options"><legend>Where should AI run?</legend>
          <label><input type="radio" name="ai-mode" value="device"><span>${deviceIcon}<b>On this device</b><small>Private · No credits</small></span></label>
          <label><input type="radio" name="ai-mode" value="cloud"><span>${cloudIcon}<b>OpenRouter</b><small>Cloud · Credits</small></span></label>
          <label><input type="radio" name="ai-mode" value="custom"><span>${icon('sliders')}<b>Custom provider</b><small>API key or server</small></span></label>
        </fieldset>
        <div id="ai-device">
          <div class="ai-line" id="ai-engine-row" hidden><label for="ai-engine">Local model</label>
            <select id="ai-engine"><option value="gpu">Qwen · WebGPU</option><option value="native">Gemini Nano · Chrome</option></select></div>
          <p id="ai-support" aria-live="polite">Checking this browser…</p>
        </div>
        ${customPanel}
        <div id="ai-cloud" hidden>
          <div class="ai-line">
            <strong id="ai-account"></strong><button class="secondary-button" id="ai-connect"></button>
          </div>
          ${modelPicker}
          <p id="ai-billing">Uses your OpenRouter credits. $${CLOUD_LIMIT} credit limit per one-hour key. Linked provider charges can be separate.
            <a href="https://openrouter.ai/settings/keys" rel="noopener noreferrer" target="_blank">Manage keys</a></p>
          <label id="ai-manual-choice"><input type="checkbox" id="ai-manual"> Use ChatGPT by copy and paste instead</label>
        </div>
        <div id="ai-tasks">
        <fieldset class="ai-tabs"><legend>Choose a task</legend>
          <label><input type="radio" name="ai-task" value="draft"><span>Create slides</span></label>
          <label><input type="radio" name="ai-task" value="revise"><span>Revise deck</span></label>
          <label><input type="radio" name="ai-task" value="image"><span>Image</span></label>
          <label><input type="radio" name="ai-task" value="animate"><span>Animate</span></label>
          <label><input type="radio" name="ai-task" value="rewrite"><span>Rewrite</span></label>
          <label><input type="radio" name="ai-task" value="route"><span>Shorter talk</span></label>
          <label><input type="radio" name="ai-task" value="ask"><span>Ask Orbit</span></label>
        </fieldset>
        ${revisionOptions}
        ${animateOptions}
        <p id="ai-image-scope" hidden></p>
        <fieldset id="ai-formats"><legend>Presentation style</legend>
          <label><input type="radio" name="ai-format" value="auto" checked><span>
            <svg viewBox="0 0 42 26" aria-hidden="true"><path d="M5 8h10m-5-5v10m3 10L32 4l4 4-19 18ZM31 17v8m-4-4h8"/></svg>
            <b>Auto</b><small>Let AI choose</small></span></label>
          <label><input type="radio" name="ai-format" value="zoom"><span>
            <svg viewBox="0 0 42 26" aria-hidden="true"><path d="m8 7 11 8 14-8m-14 8 13 6"/><circle cx="7" cy="6" r="4"/><circle cx="19" cy="15" r="7"/><circle cx="34" cy="6" r="4"/><circle cx="34" cy="21" r="3"/></svg>
            <b>Zoom map</b><small>Explore linked topics</small></span></label>
          <label><input type="radio" name="ai-format" value="slides"><span>
            <svg viewBox="0 0 42 26" aria-hidden="true"><rect x="4" y="2" width="31" height="19" rx="3"/><path d="M9 8h15M9 12h9M10 25h26q3 0 3-3V8"/></svg>
            <b>Classic slides</b><small>Present in order</small></span></label>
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
        <details id="ai-data"><summary>Add chart data</summary>
          <p>Paste 2–10 label and number pairs. Use a comma or tab between columns. Orbit draws from these exact values.</p>
          <textarea id="ai-table" rows="3" placeholder="Spring,12&#10;Summer,36&#10;Autumn,24" aria-label="Chart data" maxlength="1600" spellcheck="false"></textarea>
        </details>
        <div id="ai-help-matches" hidden></div>
        <details id="ai-frames"><summary></summary><div></div></details>
        </div>
        <p id="ai-scope"></p>
        <p id="ai-history-hint"></p>
        <button id="ai-return-review" class="ai-link" hidden>Return to previous results</button>
      </section>
      ${revisionPreflight}
      <section id="ai-handoff" hidden>
        <h3>Use your ChatGPT account</h3>
        <p>Copy this prompt into <a href="https://chatgpt.com/" target="_blank" rel="noopener noreferrer">ChatGPT ↗</a>. Paste its response below. Orbit sends nothing automatically.</p>
        <textarea id="ai-clipboard" aria-label="Prepared prompt" rows="4" readonly></textarea>
        <div class="ai-line"><button class="secondary-button" id="ai-copy">Copy prompt</button></div>
        <label for="ai-paste">ChatGPT response</label><textarea id="ai-paste" dir="auto" rows="5" maxlength="24000" spellcheck="false"></textarea>
      </section>
      <section id="ai-review" hidden>
        <h3 id="ai-result-title" tabindex="-1"></h3>
        <p id="ai-check"></p>
        <div id="ai-answer" hidden></div>
        <div id="ai-versions" class="ai-line" hidden>
          <label>Compare drafts<select id="ai-attempt"></select></label>
          <button type="button" class="ai-link" id="ai-another">Try another model</button>
        </div>
        ${revisionReview}
        ${imagePanel}
        ${animateReview}
        <div id="ai-workbench"><div>
        ${deckStyle}
        <label id="ai-outline-label" for="ai-result">Slide outline</label>
        <textarea id="ai-result" dir="auto" aria-label="Edit result" rows="10" spellcheck="false"></textarea>
        <div id="ai-route"><label for="ai-name">Route name</label><input type="text" id="ai-name" dir="auto" maxlength="80"><ol></ol></div>
        <label id="ai-target" hidden>Destination<select id="ai-destination"><option value="new">New deck</option><option value="current">Add to this deck</option></select></label>
        </div>${slidePreview}</div>
        <p id="ai-facts">Check facts and wording before applying.${shared ? ' Changes will sync to this shared deck.' : ''}</p>
      </section>
      <progress id="ai-progress" max="1" hidden></progress>
      <p role="status" id="ai-status"></p><p role="alert" id="ai-error"></p>
    </div>
    <footer><button class="secondary-button" id="ai-back">Cancel</button><button class="primary-button" id="ai-next"></button></footer>`;
  const el = key => dialog.querySelector('#ai-' + key);
  const radio = (name, value) => dialog.querySelector('input[name="ai-' + name + '"][value="' + value + '"]');
  const frames = routeSource(deck);
  const input = { draft:'', rewrite:initialText, route:'', ask:'', revise:'', image:'', animate:'' };
  let task = initialText ? 'rewrite' : 'draft', mode = 'device', stage = 'compose', request, stops, controller;
  let local = {}, probeId = 0, preferredEngine;
  try {
    const saved = localStorage.getItem(preference);
    if (['custom','cloud'].includes(saved)) mode = saved;
  } catch {}
  const providers = setupProviders(el, dialog, refresh, error);
  const prompts = setupHistory(dialog,el,{restore,show,error,refresh});
  const revision = setupRevision(el,{deck,checkProject,refresh});
  const reviseOptions = setupRevisionOptions(el,{deck,selection,refresh});
  const changes = setupRevisionReview(dialog,el,{deck,renderFrame,canCopy:library && !shared,onChange:refresh});
  let saving = false;
  const canIllustrate = () => imageReady(mode,manual(),providers.connection());
  const reviewSlides = setupReview(dialog,el,renderFrame,error,{canIllustrate,illustrate});
  const movement = setupAnimate(dialog,el,{deck,selection,renderFrame,refresh});
  let generatedImage, motion;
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
    const busy = !!controller || saving, cloud = mode === 'cloud', connected = cloudConnected();
    const revising = task === 'revise', action = el('action').value;
    el('revision-options').hidden = !revising;
    const drawing = task === 'image', moving = task === 'animate', switchImage = drawing && !canIllustrate();
    el('settings').hidden = revising || drawing || moving;
    el('formats').hidden = task !== 'draft';
    el('animate-options').hidden = !moving;
    el('image-scope').hidden = !drawing;
    el('image-scope').textContent = switchImage ?
      'Image generation requires OpenRouter. Switching providers does not send anything.' :
      imageProvider + '. One square picture per request. Image generation uses additional credits.';
    el('image-review').hidden = !drawing;
    el('animate-review').hidden = !moving;
    el('return-review').hidden = !revising || !revision.current();
    if (revising) el('label').textContent = action === 'custom' ? 'What should change?' : 'Direction (optional)';
    el('text').rows = revising ? 2 : 4;
    el('history-hint').textContent = task === 'rewrite' && initialText ? 'Selected text stays out of prompt history.' :
      prompts.enabled() ? 'Prompt history is on for this browser. Pause or clear it in History.' : 'Prompt history is paused.';
    const status = engine(), device = mode === 'device', custom = mode === 'custom';
    const configure = custom && !providers.connection();
    el('device').hidden = !device;
    el('custom').hidden = !custom;
    el('tasks').hidden = configure;
    el('picker').hidden = manual() || drawing;
    el('cloud').hidden = !cloud;
    el('engine-row').hidden = !canRun(local.native) || !canRun(local.gpu);
    el('support').textContent = status ? status.message + (canRun(status) ? '' : ' Or choose another provider.') : 'Checking this browser…';
    if (revising && device && canRun(status) && el('engine').value === 'gpu') {
      el('support').textContent += ' Qwen 0.5B revises one field at a time. ' +
        (action === 'translate' ? 'Translation is experimental. This small model can change facts and dates. Try a stronger model for translation.' :
          'Check each suggestion for missing or changed facts.');
    }
    el('connect').hidden = !connected;
    el('connect').textContent = 'Disconnect';
    el('account').textContent = connected ? 'Connected for this tab' : 'OpenRouter account';
    el('account').parentElement.hidden = el('billing').hidden = manual();
    el('frames').querySelector('summary').textContent = frames.length ? selected().length + ' of ' + frames.length + ' frame titles included' : 'Add a titled frame to plan a talk.';
    const payload = drawing ? 'only your image prompt' : moving ? 'your direction, checked frame titles and object counts' :
      revising ? 'your directions and the text you approve' :
      task === 'route' ? 'your brief and checked titles' :
      task === 'draft' && el('table').value.trim() ? 'your brief and chart data' :
      task === 'ask' ? 'your question and the Orbit guide' : 'your text';
    const destination = cloud ? 'OpenRouter and your selected provider' : providers.connection()?.baseURL;
    el('scope').textContent = (manual() ? 'Review the prompt before you copy it. No API connection needed.' :
      device ? 'Runs locally. No prompt or deck data is sent to a provider.' :
      configure ? 'Confirm the endpoint first. No request until you generate.' :
      'Generation sends ' + payload + ' with instructions and settings to ' + destination + '.') +
      (shared && task !== 'ask' ? ' Applied changes sync to collaborators.' : '');
    dialog.classList.toggle('ai-designing', stage === 'review' && task === 'draft');
    for (const name of ['compose','handoff','review','confirm']) {
      el(name).hidden = stage !== name;
      el(name).inert = busy;
    }
    prompts.update(stage,busy);
    const next = el('next');
    next.hidden = busy || stage === 'history';
    el('close').disabled = el('back').disabled = saving;
    el('back').textContent = busy ? 'Stop' : stage === 'compose' ? 'Cancel' : 'Back';
    const connect = cloud && !connected && !manual();
    next.disabled = stage === 'compose' && ((device && !canRun(status)) ||
      (!connect && !configure && (task === 'route' ? !selected().length :
        revising ? action === 'custom' && !el('text').value.trim() : !el('text').value.trim())));
    if (stage === 'compose' && switchImage && !configure) {
      next.disabled = false;
      next.textContent = 'Use OpenRouter';
    } else if (stage === 'compose' && moving && !configure && !connect) {
      next.disabled ||= !movement.enabled();
      next.textContent = manual() ? 'Prepare prompt' : 'Plan animation';
    } else if (stage === 'confirm') {
      next.disabled = !revision.enabled();
      next.textContent = manual() ? 'Prepare prompt' : revision.progress() ? 'Resume' :
        action === 'translate' ? 'Translate' : 'Generate revisions';
    } else if (stage === 'review' && revising) {
      const count = changes.selected().size;
      next.disabled = changes.invalid() || !count;
      next.textContent = changes.fresh() ? 'Save new copy' : 'Apply ' + count + (count === 1 ? ' change' : ' changes');
    } else if (stage === 'review' && moving) {
      next.disabled = !movement.selected();
      next.textContent = 'Apply animation';
    } else if (stage === 'review' && drawing) {
      next.disabled = !canInsert;
      next.textContent = 'Insert image';
    } else if (stage === 'review') {
      next.textContent = task === 'ask' ? 'Done' : task === 'draft' ? 'Preview slides' : task === 'route' ? 'Add route' :
        initialText ? 'Replace text' : canInsert ? 'Insert text' : 'Copy text';
    } else if (stage === 'handoff') next.textContent = 'Review response';
    else if (connect) next.textContent = 'Connect OpenRouter';
    else if (configure) next.textContent = 'Use for this tab';
    else if (revising) next.textContent = 'Review included text';
    else if (manual()) next.textContent = 'Prepare prompt';
    else next.textContent = (device && status?.state === 'download' ? 'Download & ' + modes[task][2].toLowerCase() : modes[task][2]);
  }
  function revisionLanguage() {
    if (el('action').value !== 'translate') return 'en';
    const target = el('target-language').value;
    return ({English:'en',Spanish:'es',German:'de',French:'fr',Japanese:'ja'})[target];
  }
  async function checkModels() {
    const id = ++probeId;
    local = {};
    refresh();
    const language = task === 'revise' ? revisionLanguage() : el('language').value;
    const [native,gpu] = await Promise.all([language ? deviceAvailability(language) :
      {state:'unavailable',message:'Choose another model for this language.'}, gpuAvailability()]);
    if (!dialog.open || id !== probeId) return;
    local = {native,gpu};
    el('engine').value = canRun(local[preferredEngine]) ? preferredEngine :
      native.state === 'ready' || (!canRun(gpu) && canRun(native)) ? 'native' : 'gpu';
    refresh();
  }
  function matches() {
    const region = el('help-matches');
    region.hidden = task !== 'ask';
    if (region.hidden) return;
    const items = featureMatches(el('text').value || 'Get started',3);
    region.replaceChildren();
    if (!items.length) return;
    const title = document.createElement('p');
    title.textContent = 'From Orbit Help · Available offline';
    region.append(title);
    for (const {title,detail,command} of items) {
      const row = document.createElement('details'), label = document.createElement('summary'), description = document.createElement('p');
      label.textContent = title;
      description.textContent = detail;
      row.append(label,description);
      const target = command && document.getElementById(command);
      if (target && !target.hidden && !target.disabled && target.tagName === 'BUTTON') {
        const open = document.createElement('button');
        open.className = 'ai-link';
        open.textContent = 'Open ' + (target.getAttribute('aria-label') || target.textContent.trim() || title) + ' →';
        open.onclick = () => {
          if (!target.isConnected || target.hidden || target.disabled || controller) return;
          dialog.close();
          target.click();
        };
        row.append(open);
      }
      region.append(row);
    }
  }
  function showTask() {
    el('label').textContent = modes[task][0];
    el('text').placeholder = modes[task][1];
    el('text').value = input[task];
    el('handoff').querySelector('h3').textContent = 'Use your ChatGPT account';
    el('example').hidden = task !== 'draft' || !!input[task];
    el('frames').hidden = task !== 'route';
    el('data').hidden = task !== 'draft';
    matches();
    for (const [id,kind] of Object.entries({tone:'draft',count:'draft',style:'rewrite',time:'route'})) {
      el(id).parentElement.hidden = task !== kind;
    }
    refresh();
  }
  function restore(entry) {
    task = entry.task;
    radio('task',task).checked = true;
    input[task] = entry.text;
    el('language').value = entry.language;
    if (task === 'draft') {
      el('count').value = String(entry.count);
      el('tone').value = entry.style;
      radio('format',entry.presentationStyle || 'auto').checked = true;
      el('table').value = '';
    }
    if (task === 'rewrite') el('style').value = entry.style;
    if (task === 'route') el('time').value = String(entry.minutes);
    if (task === 'revise') reviseOptions.restore(entry);
    showTask();
    show('compose');
    if (mode === 'device') checkModels();
    el('status').textContent = 'Prompt restored. Review the current provider and inputs before generating.';
    el('text').focus();
  }
  function remember(job) {
    // History stores instructions only. Never copy text from the current deck,
    // completed prompts, chart cells, checked frame names, keys or answers.
    if ((!job.text && job.task !== 'revise') || (job.task === 'rewrite' && initialText)) return;
    const key = providers.connection()?.key;
    if (key && (job.text.includes(key) || job.target?.includes(key))) return;
    prompts.save({ task:job.task, text:job.text, count:job.count, style:job.style, language:job.language,
      minutes:job.minutes, action:job.action, target:job.target, presentationStyle:job.presentationStyle, provider:manual() ? 'manual' : mode,
      model:job.task === 'image' ? CLOUD_IMAGE_MODEL : manual() ? 'ChatGPT' : mode === 'device' ? (el('engine').value === 'gpu' ? 'Qwen' : 'Gemini') :
        mode === 'cloud' ? el('router-model').value.trim() : providers.connection()?.model });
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
    matches();
    el('example').hidden = task !== 'draft' || !!input[task];
    error('');
    refresh();
  };
  el('example').onclick = () => {
    el('text').value = modes.draft[1];
    el('text').oninput();
    el('text').focus();
  };
  el('table').oninput = refresh;
  el('compose').onchange = event => {
    const field = event.target;
    if (field.matches('textarea, input:not([type=radio]):not([type=checkbox])')) return;
    error('');
    el('status').textContent = '';
    if (field === el('engine')) preferredEngine = field.value;
    if (field.name === 'ai-mode') {
      providers.clearForm();
      mode = field.value;
      try { localStorage.setItem(preference, mode); } catch {}
      if (mode === 'device') checkModels();
    } else if (field.name === 'ai-task') {
      task = field.value;
      showTask();
      if (mode === 'device') checkModels();
    } else if (mode === 'device' && [el('language'),el('action'),el('target-language')].includes(field)) checkModels();
    refresh();
  };
  function review(answer) {
    const draft = task === 'draft', ask = task === 'ask';
    el('revision-review').hidden = el('versions').hidden = true;
    el('answer').hidden = !ask;
    el('workbench').hidden = el('facts').hidden = ask;
    el('slide-review').hidden = el('deck-options').hidden = el('outline-label').hidden = !draft;
    el('route').hidden = task !== 'route';
    el('result').hidden = task === 'route';
    el('target').hidden = task !== 'draft' || shared || !library;
    if (task === 'animate' || task === 'image') {
      el('workbench').hidden = true;
      if (task === 'animate') {
        checkProject();
        movement.review(motion.decode(answer));
        el('result-title').textContent = 'Review animation';
        el('check').textContent = 'Adjust the entrances and camera moves. Checked stops replace existing effects and starting visibility in the active story. Undo restores them.';
      } else {
        generatedImage = answer;
        el('image-review').querySelector('img').src = answer.src;
        el('alt').value = '';
        el('result-title').textContent = 'Review image';
        el('check').textContent = canInsert ? 'Insert the image into the current frame or canvas. You can undo it.' :
          'Switch to Map or choose a frame before inserting an image.';
      }
    } else if (ask) {
      if (typeof answer !== 'string' || !answer.trim() || answer.length > 12000) throw Error('Try a shorter question.');
      el('result-title').textContent = 'Ask Orbit';
      el('check').textContent = mode === 'device' && el('engine').value === 'gpu' ?
        'From Orbit Help · Qwen selected instructions from the English editor guide.' :
        'AI guidance · Check the matching help topics for exact steps.';
      el('answer').textContent = answer.trim().replace(/\*\*([^*\n]+)\*\*/g, '$1');
      el('answer').after(el('help-matches'));
    } else if (draft) {
      el('result').maxLength = 12000;
      el('check').textContent = 'Click a title to preview it. Use # for chapters, one title per line and indented details.';
      reviewSlides.start(answer, request);
    } else if (task === 'route') {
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
      el('result').maxLength = 3000;
      el('result').value = readDraft(answer, request);
      el('result-title').textContent = 'Review your rewrite';
      el('check').textContent =
        initialText ? 'This replaces the selected text. You can undo it.' :
          canInsert ? 'This adds an editable text box.' : 'Copy this text, then select a slide to paste it.';
    }
    show('review');
  }
  function prepareRevision() {
    const options = reviseOptions.read(), device = mode === 'device', gpu = device && el('engine').value === 'gpu';
    const model = manual() ? 'ChatGPT' : device ? gpu ? 'Qwen' : 'Gemini Nano' :
      mode === 'cloud' ? providers.model() : providers.connection().model;
    const destination = device ? model : (mode === 'cloud' ? 'OpenRouter' : providers.connection().baseURL) + ' · ' + model;
    const translating = options.action === 'translate';
    const language = revisionLanguage();
    if (translating && !options.target) throw Error('Enter a language or region.');
    if (device && !gpu && !language) throw Error('Choose a different model for this language.');
    if (options.frameIds && !options.frameIds.length) throw Error('Choose at least one frame.');
    request = {task, ...options, model, destination, text:el('text').value.trim(), language:language || 'en',
      compact:device, gpu, manual:manual()};
    revision.prepare(request);
    show('confirm');
    el('confirm-title').focus();
  }
  function displayRevision(result) {
    el('answer').hidden = el('workbench').hidden = true;
    el('facts').hidden = el('revision-review').hidden = el('versions').hidden = false;
    el('result-title').textContent = 'Review revisions';
    el('check').textContent = result.options.gpu ?
      'Qwen can change facts or omit details. Check each suggestion and select the ones you want.' :
      'Choose changes and edit the replacements. Unchecked text stays as it is.';
    if (result.skipped) el('check').textContent += ' Skipped ' + result.skipped +
      (result.skipped === 1 ? ' invalid response.' : ' invalid responses.') + ' Original wording kept.';
    const attempts = revision.attempts();
    el('attempt').parentElement.hidden = attempts.length < 2;
    el('attempt').replaceChildren(...attempts.map(({options},index) =>
      new Option((attempts.length - index) + ' · ' + options.model + ' · ' +
        (options.action === 'translate' ? options.target : options.action),String(index))));
    el('attempt').value = String(attempts.indexOf(result));
    changes.start(result.fields,result.edits,result.options,result.state);
    show('review');
    if (!controller) el('result-title').focus();
  }
  function changeModel() {
    revision.current().state = changes.snapshot();
    show('compose');
    if (manual()) el('manual').focus();
    else if (mode === 'cloud') el('router-model').focus();
    else radio('mode',mode).focus();
  }
  el('another').onclick = changeModel;
  el('return-review').onclick = () => displayRevision(revision.current());
  el('attempt').onchange = () => {
    revision.current().state = changes.snapshot();
    displayRevision(revision.choose(Number(el('attempt').value)));
    el('attempt').focus();
  };
  function drawImage(prompt, controls) {
    if (!canIllustrate()) throw Error('Choose OpenRouter before generating images.');
    return makeImage(prompt,mode === 'custom' ? providers.connection() : null,controls);
  }
  // Draft artwork is always a separate user action. Neither the text model
  // nor a restored prompt can authorize another billable request.
  async function illustrate(prompt) {
    if (controller) return;
    const job = controller = new AbortController();
    const signal = job.signal;
    error('');
    el('progress').hidden = false;
    el('progress').removeAttribute('value');
    refresh();
    try {
      const image = await drawImage(prompt,{signal,onStatus:msg=>{
        if (!signal.aborted) el('status').textContent = msg;
      }});
      signal.throwIfAborted();
      el('status').textContent = '';
      return image;
    } catch (reason) {
      if (!signal.aborted) { el('status').textContent = ''; error(reason.message); }
    } finally {
      if (controller === job) { controller = null; el('progress').hidden = true; refresh(); }
    }
  }
  async function run(connect) {
    if (controller) return;
    const job = controller = new AbortController();
    const signal = job.signal;
    const device = mode === 'device', gpu = device && el('engine').value === 'gpu';
    const localRun = gpu ? gpuRun() : null;
    let prefix = '';
    const onStatus = msg => {
      if (signal.aborted) return;
      el('status').textContent = prefix + msg;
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
      const send = (prompt,schema) => {
        const controls = {signal,onProgress,onStatus,language:request.language,schema};
        return mode === 'custom' ? customGenerate(prompt,{...controls,...providers.connection()}) :
          mode === 'cloud' ? cloudGenerate(prompt,{...controls,model:request.model || providers.model()}) :
          gpu ? localRun.send(prompt,controls) : deviceGenerate(prompt,controls);
      };
      if (task === 'revise') {
        if (!revision.progress()) remember(request);
        if (manual()) {
          revision.handoff();
          show('handoff');
          return;
        }
        const result = await revision.generate(send,signal,(i,n) => {
          prefix = 'Request ' + i + ' of ' + n + ' · ';
          onStatus('Revising…');
        });
        signal.throwIfAborted();
        if (device) checkModels();
        displayRevision(result);
        return;
      }
      request = {task, text:el('text').value.trim(), count:Number(el('count').value),
        style:el(task === 'rewrite' ? 'style' : 'tone').value, language:el('language').value};
      if (task === 'route') Object.assign(request, {minutes:Number(el('time').value), frames:selected()});
      if (task === 'image') {
        checkProject();
        remember(request);
        const image = await drawImage(request.text,{signal,onStatus});
        signal.throwIfAborted();
        review(image);
        return;
      }
      if (task === 'animate') {
        checkProject();
        motion = movement.prepare(request.text,gpu);
      }
      if (task === 'draft') {
        request.table = sourceTable(el('table').value);
        request.presentationStyle = el('formats').querySelector(':checked').value;
      }
      const prompt = task === 'animate' ? motion.prompt :
        task === 'ask' ? askPrompt(request,device) : task === 'route' ? routePrompt(request) :
        task === 'draft' ? (device ? [stylePrompt(request.presentationStyle),localContext(request),buildPrompt(request)].filter(Boolean).join('\n') :
          storyPrompt(request)) : buildPrompt(request);
      remember(request);
      if (manual()) {
        el('clipboard').value = prompt;
        el('paste').value = '';
        show('handoff');
        return;
      }
      onStatus(device ? 'Preparing local model…' : 'Connecting…');
      const plan = gpu && task !== 'animate' ? localPlan(request, prompt) :
        {prompt, schema:task === 'animate' ? motion.schema : undefined, decode:value => value};
      const answer = await send(plan.prompt,plan.schema);
      signal.throwIfAborted();
      if (device) checkModels();
      review(plan.decode(answer));
    } catch (reason) {
      if (!signal.aborted) {
        el('status').textContent = '';
        error(reason.message || 'Generation failed. Please try again.');
      }
    } finally {
      localRun?.close();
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
    el('status').textContent = mode !== 'device' ? 'Stopped. A submitted request may still use credits.' : 'Stopped. No edits applied.';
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
  el('next').onclick = async () => {
    if (controller || saving) return;
    error('');
    try {
      if (stage === 'compose' && mode === 'custom' && !providers.connection()) return providers.confirm();
      if (stage === 'compose' && task === 'image' && !canIllustrate()) {
        el('manual').checked = false;
        radio('mode','cloud').click();
        refresh();
        return;
      }
      if (stage === 'compose' && mode === 'cloud' && !manual() && !cloudConnected()) return run(true);
      if (stage === 'compose' && task === 'revise') return prepareRevision();
      if (stage === 'compose' || stage === 'confirm') return run(false);
      if (task === 'revise') {
        if (stage === 'handoff') {
          const result = revision.handoff(el('paste').value);
          if (result) displayRevision(result);
          else { show('handoff'); el('copy').focus(); }
          return;
        }
        if (stage !== 'review' || changes.invalid()) return;
        const fresh = changes.fresh(), next = revision.apply(changes.selected(),fresh);
        saving = true;
        refresh();
        try {
          await revise(next,fresh);
          dialog.close();
        } finally { saving = false; refresh(); }
        return;
      }
      if (stage === 'handoff') return review(el('paste').value);
      if (task === 'ask') return dialog.close();
      if (task === 'image') insertImage({...generatedImage,text:el('alt').value.trim()});
      else if (task === 'animate') animate(motion.apply());
      else if (task === 'route') route(routePatch(deck, el('name').value.trim(), stops));
      else {
        const value = el('result').value.trim();
        if (!value) throw Error('Enter some text before continuing.');
        if (task === 'draft') {
          const design = reviewSlides.finish();
          design.onClose = applied => {
            if (applied) dialog.close();
            else {
              dialog.classList.remove('ai-arranging');
              el('next').focus();
            }
          };
          slides(design, el('destination').value === 'new');
          dialog.classList.add('ai-arranging');
          return;
        } else if (initialText || canInsert) rewrite(value);
        else return copy(el('result'));
      }
      dialog.close();
    } catch (reason) { error(reason.message); }
  };
  el('back').onclick = () => {
    if (controller) return stop();
    if (stage === 'compose') return dialog.close();
    if (task === 'revise' && stage === 'review') return changeModel();
    if (task === 'revise' && stage === 'handoff') {
      revision.reset();
      return show('confirm');
    }
    if (stage === 'history') {
      show('compose');
      el('history').focus();
      return;
    }
    el('tasks').append(el('help-matches'));
    show(stage === 'review' && manual() ? 'handoff' : 'compose');
  };
  el('close').onclick = () => dialog.close();
  dialog.oncancel = event => {
    if (saving) event.preventDefault();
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
