import { readPhoto } from '../canvas/photo-source.js';
import { outlinePanel, setupOutline } from './ai-outline-ui.js';
import { exampleBrief } from './ai-examples.js';
import { creativePanel, setupCreative } from './ai-creative-ui.js';
import { savedSettings, slideCounts } from './ai-creative-settings.js';
import { t, language as uiLanguage, bindMarkup } from '../i18n/index.js';
import { localPlan } from './ai-structured.js';
import { buildPrompt, readDraft } from './ai-drafts.js';
import { routeSource, routePrompt, readRoute, routePatch } from './ai-route.js';
import { deviceAvailability, deviceGenerate } from './ai-device.js';
import { gpuAvailability, gpuRun } from './ai-webgpu.js';
import { cloudConnected, cloudKeyBudget, cloudConnect, cloudDisconnect, cloudGenerate, CLOUD_LIMIT } from './ai-cloud.js';
import { customGenerate } from './ai-custom.js';
import { setupProviders, modelPicker, customPanel } from './ai-providers.js';
import { slidePreview, deckStyle, setupReview } from './ai-review.js';
import { pictureOptions, pictureReview, setupPictureOptions } from './ai-pictures.js';
import { askPrompt, storyPrompt, localContext, sourceTable } from './ai-storyboard.js';
import { featureMatches } from './ai-features.js';
import { historyButton, historyPanel, setupHistory } from './ai-history-ui.js';
import { revisionPreflight, setupRevision } from './ai-revise.js';
import { revisionOptions, setupRevisionOptions } from './ai-revision-options.js';
import { revisionReview, setupRevisionReview } from './ai-revision-ui.js';
import { stylePrompt } from './ai-presentation-style.js';
import { setupAnimate, animateOptions, animateReview } from './ai-animate.js';
import { imageProvider,imageModelSelect,imagePanel,imageReady,makeImage } from './ai-image.js';
import { setupVisual, visualOptions, visualReview } from './ai-visual.js';

const deviceIcon = '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="13" rx="2"/><path d="M2 20h20M10 14h4"/></svg>';
const cloudIcon = '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="M7 19a5 5 0 1 1 0-10 6 6 0 0 1 11.6 1.5 4.3 4.3 0 0 1-.6 8.5z"/></svg>';
const modes = {
  draft: ['What’s your presentation about?', 'Explain how a rooftop garden works to a class of ten-year-olds.', 'Draft slides'],
  rewrite: ['Text to rewrite', 'Paste a paragraph or select a text box before opening Orbit AI.', 'Rewrite text'],
  ask: ['What would you like to do in Orbit?', 'How do I create a linked chart or make a zoomable topic map?', 'Ask Orbit'],
  route: ['Who’s listening? What matters most?', 'A board meeting. Focus on the decision and the next step.', 'Plan talk'],
  revise: ['Direction (optional)', 'Keep our terminology, use a warmer tone, and make headings specific.', 'Review changes'],
  image: ['Describe the picture', 'An editorial watercolor of a green seedling in a terracotta pot, on a cream background.', 'Generate image'],
  visual: ['What should the visual explain?', 'Show a seed’s journey from planting and watering to sprouting and harvest.', 'Create visual'],
  animate: ['How should the story move?', 'Reveal each step on click. Bend the camera upward over 1.2 seconds, then cut to the final stop.', 'Plan animation'],
};
// Start each page on OpenRouter. Keep an explicit provider choice while
// the author switches between tasks and reopens the dialog in this tab.
let preferredMode = 'cloud', preferredManual = false;

export function openAIStudio({ icon, shared, library, deck, initialText, canInsert, canPlace, renderFrame, renderScene, selectedStopId, slides, rewrite, route, selection, revise, checkProject, insertImage, insertVisual, animate }) {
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
        <details id="ai-providers">
          <summary><span id="ai-provider-symbol" aria-hidden="true"></span><strong id="ai-provider-name"></strong>
            <span>Change provider ${icon('chevron-down')}</span></summary>
          <fieldset class="ai-options"><legend>Where should AI run?</legend>
            <label><input type="radio" name="ai-mode" value="cloud"><span>${cloudIcon}<b>OpenRouter</b><small>Cloud · Credits</small></span></label>
            <label><input type="radio" name="ai-mode" value="device"><span>${deviceIcon}<b>On this device</b><small>Private · No credits</small></span></label>
            <label><input type="radio" name="ai-mode" value="custom"><span>${icon('sliders')}<b>Custom provider</b><small>API key or server</small></span></label>
          </fieldset>
          <label id="ai-manual-choice"><input type="checkbox" id="ai-manual"> Use ChatGPT by copy and paste instead</label>
        </details>
        <fieldset id="ai-task-list" class="ai-tabs"><legend>Choose a task</legend>
          <label><input type="radio" name="ai-task" value="draft"><span>${icon('layout')}Create slides</span></label>
          <label><input type="radio" name="ai-task" value="image"><span>${icon('image')}Image</span></label>
          <label><input type="radio" name="ai-task" value="visual"><span>${icon('chart')}Visual</span></label>
          <label><input type="radio" name="ai-task" value="animate"><span>${icon('play')}Animate</span></label>
          <label><input type="radio" name="ai-task" value="revise"><span>${icon('sliders')}Revise deck</span></label>
          <label><input type="radio" name="ai-task" value="rewrite"><span>${icon('text')}Rewrite</span></label>
          <label><input type="radio" name="ai-task" value="route"><span>${icon('route')}Shorter talk</span></label>
          <label><input type="radio" name="ai-task" value="ask"><span>${icon('help')}Ask Orbit</span></label>
        </fieldset>
        <div id="ai-device">
          <div class="ai-line" id="ai-engine-row" hidden><label for="ai-engine">Local model</label>
            <select id="ai-engine"><option value="gpu">Qwen · WebGPU</option><option value="native">Gemini Nano · Chrome</option></select></div>
          <p id="ai-support" aria-live="polite">Checking this browser…</p>
        </div>
        ${customPanel}
        <div id="ai-cloud" hidden>
          <div class="ai-line" id="ai-key-options">
            <strong>One-hour connection</strong>
            <button class="ai-link" id="ai-use-key">Use existing API key</button>
          </div>
          <p id="ai-key-budget"></p>
          ${modelPicker}
          <p id="ai-billing">${t('Up to ${0} in OpenRouter credits per hour-long key. Linked providers may also charge.', CLOUD_LIMIT)}
            <a href="https://openrouter.ai/settings/keys" rel="noopener noreferrer" target="_blank">Manage keys</a></p>
        </div>
        <div id="ai-tasks">
        <div id="ai-brief">
        ${revisionOptions}
        ${visualOptions}
        <div id="ai-image-options" hidden>${imageModelSelect('ai-image-model')}</div>
        <p id="ai-image-scope" hidden></p>
        <div class="ai-line"><label id="ai-label" for="ai-text"></label><div id="ai-starters"><button id="ai-example">Try example</button>
        <button id="ai-from-outline" class="ai-link" type="button">Paste outline · Offline</button></div></div>
        <textarea id="ai-text" rows="4" dir="auto" maxlength="2000" spellcheck="false"></textarea>
        ${pictureOptions}
        ${animateOptions}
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
        <div id="ai-settings">
          <label>Slides<select id="ai-count">${
            slideCounts.map(count => `<option${count === 5 ? ' selected' : ''}>${count}</option>`).join('')
          }</select></label>
          <label>Tone<select id="ai-tone"><option>Professional</option><option>Conversational</option><option>Persuasive</option></select></label>
          <label>Action<select id="ai-style"><option value="Polish">Polish text</option><option>Shorten</option><option>Expand</option></select></label>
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
        ${creativePanel}
        </div>
        <p id="ai-scope"></p>
        <p id="ai-history-hint"></p>
        <button id="ai-return-review" class="ai-link" hidden>Return to previous results</button>
      </section>
      ${outlinePanel}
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
        <div id="ai-visual-result" hidden>
          ${visualReview}
          <label>Insert into<select id="ai-visual-destination"><option value="new">New frame in this story</option>
            <option value="current">Current frame or canvas</option></select></label>
        </div>
        ${animateReview}
        ${pictureReview}
        <div id="ai-workbench"><div>
        ${deckStyle}
        <label id="ai-outline-label" for="ai-result">Slide outline</label>
        <textarea id="ai-result" dir="auto" aria-label="Edit result" rows="10" spellcheck="false"></textarea>
        <div id="ai-route"><label for="ai-name">Route name</label><input type="text" id="ai-name" dir="auto" maxlength="80"><ol></ol></div>
        <label id="ai-target" hidden>Destination<select id="ai-destination"><option value="new">New deck</option><option value="current">Add to this deck</option></select></label>
        </div>${slidePreview}</div>
        <p id="ai-facts">Check facts and wording before applying.${shared ? (' ' + t('Changes will sync to this shared deck.')) : ''}</p>
      </section>
      <section id="ai-switch-panel" aria-labelledby="ai-switch-title" hidden>
        <h3 id="ai-switch-title" tabindex="-1">Switch OpenRouter account</h3>
        <p>Orbit has disconnected this tab. Your prompt and selected model are still here.</p>
        <ol>
          <li><a href="https://openrouter.ai/settings/credits" target="_blank" rel="noopener noreferrer">Open your OpenRouter dashboard ↗</a>
            <p>Choose the account or organization with credits. For a different login, sign out on OpenRouter and sign back in there.</p>
          </li>
          <li>Return to this tab and approve a fresh one-hour key.
            <p>Reconnecting won’t send your prompt or retry a request.</p>
            <button class="primary-button" id="ai-reconnect">Reconnect OpenRouter</button>
          </li>
        </ol>
      </section>
      <progress id="ai-progress" max="1" hidden></progress>
      <p role="status" id="ai-status"></p><p role="alert" id="ai-error"></p>
      <button id="ai-recover" class="ai-link" hidden>Use existing OpenRouter API key</button>
    </div>
    <footer>
      <div id="ai-account-bar" role="group" aria-label="OpenRouter connection" hidden>
        <div class="ai-connection-status"><b>OpenRouter</b><span id="ai-account"></span></div>
        <button class="ai-link" id="ai-switch-account" aria-controls="ai-switch-panel">Switch account</button>
        <button class="secondary-button" id="ai-connect">Disconnect</button>
      </div>
      <button class="secondary-button" id="ai-back">Cancel</button><button class="primary-button" id="ai-next"></button>
    </footer>`;
  bindMarkup(dialog);
  const el = key => dialog.querySelector('#ai-' + key);
  const radio = (name, value) => dialog.querySelector('input[name="ai-' + name + '"][value="' + value + '"]');
  if (Array.from(el('language').options).some(option => option.value === uiLanguage)) el('language').value = uiLanguage;
  const frames = routeSource(deck);
  const input = { draft:'', rewrite:initialText, route:'', ask:'', revise:'', image:'', animate:'', visual:'' };
  let task = initialText ? 'rewrite' : 'draft', mode = preferredMode, stage = 'compose', request, stops, controller;
  let local = {}, probeId = 0, preferredEngine;
  const providers = setupProviders(el, dialog, refresh, error);
  const prompts = setupHistory(dialog,el,{restore,show,error,refresh});
  const revision = setupRevision(el,{deck,checkProject,refresh});
  const reviseOptions = setupRevisionOptions(el,{deck,selection,refresh});
  const changes = setupRevisionReview(dialog,el,{deck,renderFrame,canCopy:library && !shared,onChange:refresh});
  let saving = false, connecting = false, importingPhoto = false, returnStage;
  const offlineReview = () => stage === 'review' && (request?.localOutline || request?.localMotion);
  const canIllustrate = () => stage !== 'outline' && !offlineReview() && imageReady(mode,manual(),providers.connection());
  const creative = setupCreative(el,dialog);
  const outline = setupOutline(el,show,refresh,creative,dialog);
  const pictures = setupPictureOptions(el);
  const reviewSlides = setupReview(dialog,el,renderFrame,error,{canIllustrate,illustrate,importPhoto});
  const movement = setupAnimate(dialog,el,{deck,selection,renderFrame,renderScene,selectedStopId,refresh});
  const visual = setupVisual(el,{renderFrame,refresh});
  for (const id of ['visual-destination','image-destination']) {
    el(id).querySelector('[value=current]').disabled = !canPlace;
    if (!canPlace) el(id).value = 'new';
  }
  el('manual').checked = preferredManual;
  let generatedImage, motion, visualRequest;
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
    const busy = !!controller || saving, cloud = mode === 'cloud', budget = cloudKeyBudget(), connected = !!budget;
    const revising = task === 'revise', action = el('action').value;
    el('revision-options').hidden = !revising;
    const drawing = task === 'image', moving = task === 'animate', switchImage = drawing && !canIllustrate();
    const diagram = task === 'visual';
    el('visual-options').hidden = el('visual-result').hidden = el('visual-review').hidden = !diagram;
    el('image-options').hidden = !drawing || switchImage;
    el('settings').hidden = revising || drawing || moving;
    el('starters').hidden = el('creative').hidden = el('formats').hidden = task !== 'draft';
    if (task !== 'draft') el('picture-bar').hidden = true;
    const pictureAction = pictures.update(task === 'draft' && canIllustrate());
    el('animate-options').hidden = !moving;
    el('image-scope').hidden = !drawing;
    el('image-scope').textContent = switchImage ?
      t('Image generation requires OpenRouter. Switching providers does not send anything.') :
      imageProvider + (' ' + t('creates one square picture per request. For editable charts and diagrams, choose Visual.'));
    el('image-review').hidden = !drawing;
    el('animate-review').hidden = !moving;
    el('return-review').hidden = !revising || !revision.current();
    if (revising) el('label').textContent = action === 'custom' ? t('What should change?') : t('Direction (optional)');
    el('text').rows = revising ? 2 : moving ? 3 : 4;
    el('history-hint').textContent = task === 'rewrite' && initialText ? t('Selected text stays out of prompt history.') :
      prompts.enabled() ? t('Prompt history is on for this browser. Pause or clear it in History.') : t('Prompt history is paused.');
    const status = engine(), device = mode === 'device', custom = mode === 'custom';
    const configure = custom && !providers.connection();
    const providerName = manual() ? t('ChatGPT · Copy and paste') : cloud ? 'OpenRouter' : device ? t('On this device') :
      (providers.connection()?.routerPreset || (configure && el('service').value === 'openrouter')) ? t('OpenRouter · API key') : t('Custom provider');
    if (el('provider-name').textContent !== providerName) {
      el('provider-name').textContent = providerName;
      el('provider-symbol').innerHTML = manual() ? icon('copy') : device ? deviceIcon : cloud ? cloudIcon : icon('sliders');
    }
    el('manual-choice').hidden = !cloud;
    el('task-list').hidden = configure;
    el('device').hidden = !device;
    el('custom').hidden = !custom;
    el('tasks').hidden = configure;
    dialog.classList.toggle('ai-creating',task === 'draft' && stage === 'compose' && !configure);
    el('picker').hidden = manual() || drawing;
    el('cloud').hidden = !cloud;
    el('engine-row').hidden = !canRun(local.native) || !canRun(local.gpu);
    el('support').textContent = status ? t(status.message) + (canRun(status) ? '' : (' ' + t('Or choose another provider.'))) : t('Checking this browser…');
    if (revising && device && canRun(status) && el('engine').value === 'gpu') {
      el('support').textContent += (' ' + t('Qwen 0.5B revises one field at a time.') + ' ') +
        (action === 'translate' ? t('Translation is experimental. This small model can change facts and dates. Try a stronger model for translation.') :
          t('Check each suggestion for missing or changed facts.'));
    }
    el('account-bar').hidden = offlineReview() || !cloud || manual() || !['compose','confirm','review'].includes(stage);
    el('account').textContent = connected ? t('Connected') : t('Disconnected');
    el('account').classList.toggle('connected',connected);
    el('switch-account').disabled = el('connect').disabled = busy;
    el('connect').hidden = !connected;
    el('switch-panel').hidden = stage !== 'switch';
    el('switch-panel').inert = busy;
    el('key-options').hidden = connected || manual();
    el('use-key').hidden = connected || !!providers.connection();
    el('key-budget').textContent = budget && !manual() ?
      t('Key at last check · {0} of ${1} remaining · Expires {2}',
        budget.remaining < 0.01 ? t('under $0.01') : '$' + budget.remaining.toFixed(2), budget.limit,
        new Date(budget.expires).toLocaleTimeString(uiLanguage, { hour:'numeric', minute:'2-digit' })) : '';
    el('billing').hidden = manual();
    el('frames').querySelector('summary').textContent = frames.length ? t('{0} of {1} frame titles included', selected().length, frames.length) : t('Add a titled frame to plan a talk.');
    const payload = drawing ? t('only your image prompt') : diagram ? t('your brief and visual type') :
      moving ? t('your direction, checked titles, stop types, relative camera moves and object counts') :
      revising ? t('your directions and the text you approve') :
      task === 'route' ? t('your brief and checked titles') :
      task === 'draft' && el('table').value.trim() ? t('your brief and chart data') :
      task === 'ask' ? t('your question and the Orbit guide') : t('your text');
    const destination = cloud ? t('OpenRouter and your selected provider') : providers.connection()?.baseURL;
    el('scope').textContent = (manual() ? t('Review the prompt before you copy it. No API connection needed.') :
      device ? t('Runs locally. No prompt or deck data is sent to a provider.') :
      configure ? t('Confirm the endpoint first. No request until you generate.') :
      (t('Generation sends') + ' ') + payload + (' ' + t('with instructions and settings to') + ' ') + destination + '.') +
      (shared && task !== 'ask' ? (' ' + t('Applied changes sync to collaborators.')) : '');
    dialog.classList.toggle('ai-designing', stage === 'review' && task === 'draft');
    for (const name of ['compose','outline','handoff','review','confirm']) {
      el(name).hidden = stage !== name;
      el(name).inert = busy;
    }
    prompts.update(stage,busy);
    const next = el('next');
    next.hidden = busy || stage === 'history' || stage === 'switch';
    el('close').disabled = el('back').disabled = saving;
    el('back').textContent = importingPhoto ? t('Stop import') : busy ? t('Stop generation') : stage === 'compose' ? t('Cancel') : t('Back');
    const connect = cloud && !connected && !manual();
    next.disabled = stage === 'compose' && ((device && !canRun(status)) ||
      (!connect && !configure && (task === 'route' ? !selected().length :
        revising ? action === 'custom' && !el('text').value.trim() : !el('text').value.trim())));
    if (stage === 'outline') {
      next.textContent = t('Preview offline');
      next.disabled = !el('source').value.trim();
    } else if (stage === 'compose' && switchImage && !configure) {
      next.disabled = false;
      next.textContent = t('Use OpenRouter');
    } else if (stage === 'compose' && moving && !configure && !connect) {
      next.disabled ||= !movement.enabled();
      next.textContent = manual() ? t('Prepare prompt') : t('Plan animation');
    } else if (stage === 'confirm' && connect) {
      next.textContent = t('Connect OpenRouter');
    } else if (stage === 'confirm') {
      next.disabled = !revision.enabled();
      next.textContent = manual() ? t('Prepare prompt') : revision.progress() ? t('Resume') :
        action === 'translate' ? t('Translate') : t('Generate revisions');
    } else if (stage === 'review' && revising) {
      const count = changes.selected().size;
      next.disabled = changes.invalid() || !count;
      next.textContent = changes.fresh() ? t('Save new copy') : (t('Apply') + ' ') + t(count === 1 ? '{0} change' : '{0} changes', count);
    } else if (stage === 'review' && moving) {
      next.disabled = !movement.selected();
      next.textContent = t('Apply animation');
    } else if (stage === 'review' && diagram) {
      next.disabled = !visual.valid() || (!canPlace && el('visual-destination').value === 'current');
      next.textContent = t('Insert visual');
    } else if (stage === 'review' && drawing) {
      next.disabled = !canPlace && el('image-destination').value === 'current';
      next.textContent = t('Insert image');
    } else if (stage === 'review') {
      next.textContent = task === 'ask' ? t('Done') : task === 'draft' ? t('Preview slides') : task === 'route' ? t('Add route') :
        initialText ? t('Replace text') : canInsert ? t('Insert text') : t('Copy text');
    } else if (stage === 'handoff') next.textContent = t('Review response');
    else if (connect) next.textContent = t('Connect OpenRouter');
    else if (configure) next.textContent = t('Use for this tab');
    else if (revising) next.textContent = t('Review included text');
    else if (manual()) next.textContent = t('Prepare prompt');
    else if (pictureAction) next.textContent = pictureAction;
    else next.textContent = (device && status?.state === 'download' ? (t('Download &') + ' ') + t(modes[task][2]).toLowerCase() : t(modes[task][2]));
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
      {state:'unavailable',message:t('Choose another model for this language.')}, gpuAvailability()]);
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
    title.textContent = t('From Orbit Help · Available offline');
    region.append(title);
    for (const {title,detail,command} of items) {
      const row = document.createElement('details'), label = document.createElement('summary'), description = document.createElement('p');
      label.textContent = t(title);
      description.textContent = t(detail);
      row.append(label,description);
      const target = command && document.getElementById(command);
      if (target && !target.hidden && !target.disabled && target.tagName === 'BUTTON') {
        const open = document.createElement('button');
        open.className = 'ai-link';
        open.textContent = (t('Open') + ' ') + (target.getAttribute('aria-label') || target.textContent.trim() || title) + ' →';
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
    el('label').textContent = t(modes[task][0]);
    el('text').placeholder = t(modes[task][1]);
    el('text').value = input[task];
    el('handoff').querySelector('h3').textContent = t('Use your ChatGPT account');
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
    pictures.reset();
    task = entry.task;
    radio('task',task).checked = true;
    input[task] = entry.text;
    el('language').value = entry.language;
    if (task === 'draft') {
      creative.restore(entry);
      el('count').value = String(entry.count);
      el('tone').value = entry.style;
      radio('format',entry.presentationStyle || 'auto').checked = true;
      el('table').value = '';
    }
    if (task === 'rewrite') el('style').value = entry.style;
    if (task === 'visual') {
      el('visual-data').value = '';
      el('visual-kind').value = entry.visualKind || 'auto';
      el('visual-kind').onchange();
    }
    if (task === 'route') el('time').value = String(entry.minutes);
    if (task === 'revise') reviseOptions.restore(entry);
    showTask();
    show('compose');
    if (mode === 'device') checkModels();
    el('status').textContent = t('Prompt restored. Review the current provider and inputs before generating.');
    el('text').focus();
  }
  function remember(job) {
    // History stores instructions only. Never copy text from the current deck,
    // completed prompts, chart cells, checked frame names, keys or answers.
    if ((!job.text && job.task !== 'revise') || (job.task === 'rewrite' && initialText)) return;
    const key = providers.connection()?.key;
    if (key && (job.text.includes(key) || job.target?.includes(key))) return;
    prompts.save({ ...(job.task === 'draft' ? savedSettings(job) : {}), task:job.task, text:job.text, count:job.count, style:job.style, language:job.language, visualKind:el('visual-kind').value,
      minutes:job.minutes, action:job.action, target:job.target, presentationStyle:job.presentationStyle, provider:manual() ? 'manual' : mode,
      model:job.task === 'image' ? el('image-model').value : manual() ? 'ChatGPT' : mode === 'device' ? (el('engine').value === 'gpu' ? 'Qwen' : 'Gemini') :
        mode === 'cloud' ? el('router-model').value.trim() : providers.connection()?.model });
  }
  function error(message) {
    el('recover').hidden = true;
    el('error').textContent = message;
    if (message) el('error').scrollIntoView({block:'nearest'});
  }
  function show(where) {
    if (where !== 'review') {
      reviewSlides.stopPreview();
      movement.stopPreview();
    }
    stage = where;
    if (stage === 'compose') creative.suggest();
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
    el('text').value = exampleBrief(el('create-narrative').value,el('language').value);
    el('text').oninput();
    creative.suggest();
    el('text').focus();
  };
  el('table').oninput = refresh;
  radio('mode','cloud').onclick = () => {
    if (manual()) {
      el('manual').checked = preferredManual = false;
      el('providers').open = false;
      refresh();
    }
  };
  el('compose').onchange = event => {
    const field = event.target;
    if (field.matches('textarea, input:not([type=radio]):not([type=checkbox])')) return;
    error('');
    el('status').textContent = '';
    if (field === el('engine')) preferredEngine = field.value;
    if (field.name === 'ai-mode') {
      pictures.reset();
      providers.clearForm();
      mode = preferredMode = field.value;
      el('manual').checked = preferredManual = false;
      el('providers').open = false;
      if (mode === 'device') checkModels();
    } else if (field === el('manual')) {
      pictures.reset();
      preferredManual = field.checked;
      el('providers').open = false;
    } else if (field.name === 'ai-task') {
      pictures.reset();
      el('providers').open = false;
      task = field.value;
      showTask();
      if (mode === 'device') checkModels();
    } else if (mode === 'device' && [el('language'),el('action'),el('target-language')].includes(field)) checkModels();
    refresh();
  };
  el('motion-preview').onclick = () => {
    if (controller || saving || stage !== 'compose' || task !== 'animate' || !movement.enabled()) return;
    try {
      checkProject();
      request = {task,localMotion:true};
      motion = movement.offline();
      review();
      el('result-title').focus({preventScroll:true});
    } catch (reason) { error(t(reason.message)); }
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
    if (task === 'animate' || task === 'image' || task === 'visual') {
      el('workbench').hidden = true;
      if (task === 'visual') {
        checkProject();
        visual.review(visualRequest.decode(answer));
        el('result-title').textContent = t('Review visual');
        el('check').textContent = t('Edit the labels and layout. Orbit inserts editable objects. One Undo removes the visual.');
      } else if (task === 'animate') {
        checkProject();
        el('facts').hidden = !shared;
        movement.review(motion.decode(answer));
        el('result-title').textContent = t('Review animation');
        el('check').textContent = t('Preview the path and adjust each stop. Only checked stops change. Choose Keep to preserve existing motion. One Undo restores the original.');
      } else {
        generatedImage = answer;
        el('image-review').querySelector('img').src = answer.src;
        el('alt').value = '';
        el('result-title').textContent = t('Review image');
        el('check').textContent = canPlace ? t('Choose where to place the picture. One Undo removes it.') :
          t('This picture will be added to a new frame. One Undo removes it.');
      }
    } else if (ask) {
      if (typeof answer !== 'string' || !answer.trim() || answer.length > 12000) throw Error(t('Try a shorter question.'));
      el('result-title').textContent = t('Ask Orbit');
      el('check').textContent = mode === 'device' && el('engine').value === 'gpu' ?
        t('From Orbit Help · Qwen selected instructions from the English editor guide.') :
        t('AI guidance · Check the matching help topics for exact steps.');
      el('answer').textContent = answer.trim().replace(/\*\*([^*\n]+)\*\*/g, '$1');
      el('answer').after(el('help-matches'));
    } else if (draft) {
      el('result').maxLength = 12000;
      el('check').textContent = t('Click a title to preview the slide and its animation. Use # for chapters and indent the details.');
      reviewSlides.start(answer, request);
    } else if (task === 'route') {
      stops = readRoute(answer, request);
      el('result-title').textContent = stops.length + (stops.length === 1 ? ' stop · ' : ' stops · ') + request.minutes + ' minutes';
      el('check').textContent = t('The original talk stays intact. Times are speaking cues. This route shares the same frames.');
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
      el('result-title').textContent = t('Review your rewrite');
      el('check').textContent =
        initialText ? t('This replaces the selected text. You can undo it.') :
          canInsert ? t('This adds an editable text box.') : t('Copy this text, then select a slide to paste it.');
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
    if (translating && !options.target) throw Error(t('Enter a language or region.'));
    if (device && !gpu && !language) throw Error(t('Choose a different model for this language.'));
    if (options.frameIds && !options.frameIds.length) throw Error(t('Choose at least one frame.'));
    request = {task, ...options, model, destination, text:el('text').value.trim(), language:language || 'en',
      compact:device, gpu, manual:manual()};
    revision.prepare(request);
    show('confirm');
    el('confirm-title').focus();
  }
  function displayRevision(result) {
    el('answer').hidden = el('workbench').hidden = true;
    el('facts').hidden = el('revision-review').hidden = el('versions').hidden = false;
    el('result-title').textContent = t('Review revisions');
    el('check').textContent = result.options.gpu ?
      t('Qwen can change facts or omit details. Check each suggestion and select the ones you want.') :
      t('Choose changes and edit the replacements. Unchecked text stays as it is.');
    if (result.skipped) el('check').textContent += (' ' + t('Skipped') + ' ') + result.skipped +
      (result.skipped === 1 ? (' ' + t('invalid response.')) : (' ' + t('invalid responses.'))) + (' ' + t('Original wording kept.'));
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
    if (!canIllustrate()) throw Error(t('Choose OpenRouter before generating images.'));
    return makeImage(prompt,mode === 'custom' ? providers.connection() : null,controls);
  }
  // The text model proposes subjects. Only a user action can authorize
  // a fixed list of calls. Keep completed pictures on a stop or error.
  async function drawBatch(jobs, model, report, signal) {
    if (!jobs.length) return;
    for (const [i,item] of jobs.entries()) {
      signal.throwIfAborted();
      const progress = (t('Image') + ' ') + (i+1) + ' of ' + jobs.length + (' ' + t('· Slide') + ' ') + item.number;
      report(progress);
      try {
        const image = await drawImage(item.prompt,{model,signal,onStatus:msg=>{
          if (!signal.aborted) el('status').textContent = progress + ' · ' + msg;
        }});
        signal.throwIfAborted();
        item.accept(image);
      } catch (reason) {
        signal.throwIfAborted();
        report((t('Stopped at slide') + ' ') + item.number + '. ' + (i ? (t('Completed images are kept.') + ' ') : '') +
          t('You can try again or continue with built-in artwork.'));
        throw reason;
      }
    }
    report(jobs.length === 1 ? (t('Image added to slide') + ' ') + jobs[0].number + '.' :
      (t('Images added to slides') + ' ') + jobs.map(item=>item.number).join(', ') + '.');
    el('status').textContent = '';
  }
  function importPhoto(file) {
    return pictureJob(() => readPhoto(file,{maxEdge:1400,maxLength:1800000}),true);
  }
  function illustrate(jobs,model,report) {
    if (controller) return;
    if (mode === 'cloud' && !cloudConnected()) return run(true);
    return pictureJob(async signal=>{
      await drawBatch(jobs,model,report,signal);
      return true;
    });
  }
  async function pictureJob(action,localFile=false) {
    if (controller || saving || stage !== 'review') return;
    importingPhoto = localFile;
    const job = controller = new AbortController();
    const signal = job.signal;
    error('');
    el('progress').hidden = false;
    el('progress').removeAttribute('value');
    refresh();
    try {
      const result = await action(signal);
      if (!signal.aborted) return result;
    } catch (reason) {
      if (!signal.aborted) { el('status').textContent = ''; error(t(reason.message)); }
    } finally {
      if (controller === job) {
        importingPhoto = false;
        controller = null;
        el('progress').hidden = true;
        refresh();
      }
    }
  }
  async function run(connect) {
    if (controller) return;
    connecting = connect;
    const job = controller = new AbortController();
    const signal = job.signal;
    const device = mode === 'device', gpu = device && el('engine').value === 'gpu';
    const localRun = gpu ? gpuRun() : null;
    let prefix = '';
    const onStatus = msg => {
      if (signal.aborted) return;
      el('status').textContent = prefix + t(msg);
      el('status').scrollIntoView({block:'nearest'});
    };
    const onProgress = fraction => {
      if (signal.aborted) return;
      el('progress').value = fraction;
      onStatus(fraction < 1 ? (t('Preparing local model ·') + ' ') + Math.round(fraction * 100) + '%' : t('Writing on this device…'));
    };
    error('');
    el('progress').hidden = false;
    el('progress').removeAttribute('value');
    refresh();
    try {
      if (connect) {
        await cloudConnect({signal,onStatus,bindMarkup});
        signal.throwIfAborted();
        if (stage === 'switch') show(returnStage);
        onStatus(t('Connected. No prompt sent. Review your inputs before generating.'));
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
          prefix = (t('Request') + ' ') + i + ' of ' + n + ' · ';
          onStatus(t('Revising…'));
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
        const image = await drawImage(request.text,{signal,onStatus,model:el('image-model').value});
        signal.throwIfAborted();
        review(image);
        return;
      }
      if (task === 'visual') {
        checkProject();
        visualRequest = visual.prepare(request.text,request.language,gpu);
      }
      if (task === 'animate') {
        checkProject();
        motion = movement.prepare(request.text,gpu);
      }
      if (task === 'draft') {
        request.table = sourceTable(el('table').value);
        request.presentationStyle = el('formats').querySelector(':checked').value;
        Object.assign(request,creative.take(),pictures.take(canIllustrate()));
      }
      const prompt = task === 'animate' ? motion.prompt : task === 'visual' ? visualRequest.prompt :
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
      onStatus(device ? t('Preparing local model…') : t('Connecting…'));
      const plan = gpu && task !== 'animate' && task !== 'visual' ? localPlan(request, prompt) :
        {prompt, schema:task === 'animate' ? motion.schema : task === 'visual' ? visualRequest.schema : undefined, decode:value => value};
      const answer = await send(plan.prompt,plan.schema);
      signal.throwIfAborted();
      if (device) checkModels();
      review(plan.decode(answer));
      if (request.autoImages) {
        const jobs = reviewSlides.automatic(request.autoImages);
        if (jobs.length) await drawBatch(jobs,request.pictureModel,reviewSlides.report,signal);
        else if (el('count-warning').hidden) el('status').textContent = t('This draft uses built-in artwork. No image requests were sent.');
      }
    } catch (reason) {
      if (!signal.aborted) {
        el('status').textContent = '';
        error((t(reason.message) || t('Generation failed. Please try again.')) + (connect ? (' ' + t('No prompt was sent.')) : ''));
        if (connect && stage === 'compose' && !providers.connection()) {
          el('recover').hidden = false;
          el('recover').scrollIntoView({block:'nearest'});
        }
      }
    } finally {
      localRun?.close();
      if (controller === job) {
        controller = null;
        connecting = false;
        el('progress').hidden = true;
        refresh();
        if (stage === 'review' && !connect && !el('error').textContent) el('result-title').focus();
        if (stage === 'handoff') el('copy').focus();
      }
    }
  }
  function stop() {
    if (task === 'draft' && stage === 'review' && !connecting && !importingPhoto)
      reviewSlides.report(t('Stopped. Any completed images are kept.'));
    controller?.abort();
    controller = null;
    el('progress').hidden = true;
    el('status').textContent = importingPhoto ? t('Photo import stopped.') : connecting ? t('Sign-in stopped. No prompt was sent.') :
      mode !== 'device' ? t('Stopped. A submitted request may still use credits.') : t('Stopped. No edits applied.');
    importingPhoto = connecting = false;
    refresh();
  }
  async function copy(field) {
    try {
      await navigator.clipboard.writeText(field.value);
      el('status').textContent = t('Copied.');
    } catch {
      field.focus();
      field.select();
      error(t('Copy the selected text using your keyboard or the Edit menu.'));
    }
  }
  el('copy').onclick = () => copy(el('clipboard'));
  el('use-key').onclick = el('recover').onclick = () => {
    if (controller || providers.connection()) return;
    radio('mode','custom').click();
    providers.useRouterKey();
    refresh();
  };
  el('connect').onclick = () => {
    if (controller || saving) return;
    pictures.reset();
    cloudDisconnect();
    error('');
    el('status').textContent = t('Disconnected from this tab. OpenRouter stays signed in on its website. You can revoke the key under Manage keys.');
    refresh();
    el('switch-account').focus();
  };
  el('switch-account').onclick = () => {
    if (controller || saving || mode !== 'cloud' || manual() || el('account-bar').hidden) return;
    pictures.reset();
    returnStage = stage;
    cloudDisconnect();
    show('switch');
    el('switch-title').focus();
  };
  el('reconnect').onclick = () => {
    if (stage === 'switch' && !controller && !saving) return run(true);
  };
  el('next').onclick = async () => {
    if (controller || saving || stage === 'switch') return;
    error('');
    try {
      if (stage === 'outline') {
        request = outline.request();
        review(el('source').value);
        el('result-title').focus({preventScroll:true});
        return;
      }
      if (stage === 'compose' && mode === 'custom' && !providers.connection()) return providers.confirm();
      if (stage === 'compose' && task === 'image' && !canIllustrate()) {
        el('manual').checked = preferredManual = false;
        radio('mode','cloud').click();
        refresh();
        return;
      }
      if ((stage === 'compose' || stage === 'confirm') && mode === 'cloud' && !manual() && !cloudConnected()) return run(true);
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
      if (task === 'image') insertImage({...generatedImage,text:el('alt').value.trim()},el('image-destination').value);
      else if (task === 'visual') insertVisual(visual.finish(),el('visual-destination').value);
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
    } catch (reason) { error(t(reason.message)); }
  };
  el('back').onclick = () => {
    if (controller) return stop();
    if (stage === 'switch') {
      show(returnStage);
      el('switch-account').focus();
      return;
    }
    if (stage === 'compose') return dialog.close();
    if (offlineReview()) {
      if (request.localOutline) return outline.open(el('result').value);
      show('compose');
      el('motion-preview').focus();
      return;
    }
    if (stage === 'outline') {
      show('compose');
      el('from-outline').focus();
      return;
    }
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
    el('brief').append(el('help-matches'));
    show(stage === 'review' && manual() ? 'handoff' : 'compose');
  };
  el('close').onclick = () => {
    // The close event is queued. Stop the batch before another image can start.
    controller?.abort();
    dialog.close();
  };
  dialog.oncancel = event => {
    if (saving) event.preventDefault();
    if (controller) { event.preventDefault(); stop(); }
    else if (stage === 'switch') { event.preventDefault(); el('back').click(); }
  };
  const expired = () => {
    if (mode !== 'cloud' || manual()) return;
    if (!controller && stage === 'compose') el('status').textContent = t('The temporary key expired. Connect again to generate.');
    refresh();
  };
  window.addEventListener('orbit-openrouter-expired', expired);
  dialog.onclose = () => {
    window.removeEventListener('orbit-openrouter-expired', expired);
    controller?.abort();
    dialog.remove();
  };
  dialog.onkeydown = event => event.stopPropagation();
  document.body.append(dialog);
  showTask();
  dialog.showModal();
  if (mode === 'device') checkModels();
  if (!matchMedia('(pointer:coarse)').matches) el('text').focus({preventScroll:true});
}
