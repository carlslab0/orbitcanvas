import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { featureGuide, featureMatches, featureSummary } from '../../web/ai/ai-features.js';
import de from '../../web/i18n/de.js';
import { FRAME_LAYOUTS } from '../../web/core/model.js';
import { DRAW_SHAPES } from '../../web/canvas/drawing.js';
import { layouts, visuals, themes, transitions } from '../../web/ai/ai-storyboard.js';
import { animations } from '../../web/ai/ai-animation.js';
import { imageProvider } from '../../web/ai/ai-image.js';
import { CLOUD_IMAGE_MODELS } from '../../web/ai/ai-cloud.js';

const read = path => readFileSync(new URL('../../web/' + path, import.meta.url), 'utf8');
const ui = read('index.html');
const guide = featureGuide('');
const source = read('ai/ai-features.js');
const headings = guide.split('\n').slice(1).map(row => row.split(' — ')[0]);
const top = text => featureMatches(text, 1)[0]?.title;

// Map public controls to their reference topics. Both missing topics and
// newly shipped buttons should prompt a review, even for non-navigable tools.
const controls = {
  'Get started': 'deck-name file-toggle ui-language new-deck open-sample welcome-tour welcome-blank welcome-dismiss start-canvas start-slides cancel-new-project',
  'Find tools and content': 'menu-search find-tools',
  'Orbit AI': 'menu-ai open-ai',
  'Templates': 'templates',
  'Save editable file': 'export-deck',
  'Recover unsaved edits': 'download-saved recover-saved',
  'Import Orbit file': 'import-deck import-file welcome-orbit',
  'Insert PowerPoint slides': 'import-pptx welcome-import welcome-pptx welcome-file ppt-cancel ppt-range ppt-review-button ppt-chapters ppt-add ppt-file',
  'Editable PowerPoint': 'ppt-report export-pptx export-pptx-editable',
  'Paste outline': 'paste-outline welcome-outline',
  'Paste outline · Offline': 'welcome-design menu-design',
  'Deck library': 'open-library',
  'Version history': 'history-open',
  'My collection': 'collection',
  'Canvas background': 'canvas-background',
  'Deck styles': 'deck-styles',
  'Storyboard': 'view-storyboard',
  'Organize chapters': 'organize-chapters',
  'Layers': 'open-layers',
  'Resume': 'resume-menu resume-show',
  'Check presentation': 'open-checks check-now',
  'Export': 'export-options open-export',
  'Offline presentation': 'export-html',
  'Export PDF': 'export-pdf',
  'Help': 'open-help toggle-story toggle-inspector',
  'Present': 'present next-frame previous-frame skip-effects exit-presentation',
  'Select and resize': 'select-tool',
  'Multi-select': 'multi-tool',
  'Fit canvas': 'pan-tool zoom-in zoom-level zoom-out fit minimap',
  'Build a camera path': 'path-tool finish-path',
  'Free canvas': 'free-canvas',
  'New slide': 'add-frame new-frame slide-first',
  'Layout gallery': 'layout-gallery slide-layout',
  'Topic or subtopic': 'topics-tool',
  'Text': 'add-text',
  'Shapes': 'add-shape shapes-tool add-arrow',
  'Draw': 'draw-tool',
  'Linked pictures': 'linked-pictures',
  'Image': 'add-image image-file',
  'Chart': 'chart-tool',
  'Video, audio or PDF': 'media-tool',
  'Undo and redo': 'undo redo',
  'Align and space': 'snap-tool',
  'Routes': 'active-route manage-routes',
  'Canvas and Slides': 'view-slides view-map slide-edit-map slide-prev slide-next',
  'Move and style headings': 'slide-headings',
  'Text style': 'slide-smaller slide-larger slide-italic slide-underline',
  'Add story stop': 'add-stop stop-type stop-target cancel-stop confirm-stop',
  'Add camera stop': 'draw-view use-current-region save-region cancel-region',
  'Zoom-out step': 'group-tool finish-builder cancel-builder',
  'Connect frames': 'connect-tool',
  'Keyboard shortcuts': 'show-shortcuts',
  'Presenter notes': 'presenter-toggle',
  'Open audience window': 'audience-open',
  'Overview and exploration': 'presentation-overview presentation-path return-story',
};

test('every static editor control is assigned to an existing reference topic', () => {
  const ids = [...ui.matchAll(/<(?:button|input|select|a)\b[^>]*\sid="([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(ids.sort(), Object.values(controls).join(' ').split(' ').sort());
  for (const title of Object.keys(controls)) assert.ok(headings.includes(title), title);
});

test('Help sections, indexed help questions and Finder commands stay covered', () => {
  const [help, ...translations] = read('help.html').split('<template id="help-');
  const sections = [...help.matchAll(/<section id="([^"]+)" class="help-card/g)].map(m => m[1]);
  assert.deepEqual(sections, [...source.matchAll(/^  (\w+): \[$/gm)].map(m => m[1]));
  for (const translation of translations) {
    assert.deepEqual([...translation.matchAll(/<section id="([^"]+)"/g)].map(m => m[1]), sections);
  }
  const indexed = help.split('<section id="shortcuts"')[0];
  const questions = [...indexed.matchAll(/<dt>([^<]+)<\/dt>/g)].map(m => m[1]);
  assert.ok(questions.length >= 60);
  for (const question of questions) {
    assert.ok(source.toLowerCase().includes(question.toLowerCase()), question);
    assert.ok(top(question), question);
  }
  const commands = [...read('ui/finder.js').matchAll(/^\s*\['[^']+','([^']+)','[^']+','[^']+'/gm)].map(m => m[1]);
  assert.ok(commands.length >= 40);
  const related = { 'Design offline': 'Paste outline · Offline', Arrow: 'Shapes', Rectangle: 'Shapes', Circle: 'Shapes', 'Zoom out to several frames': 'Zoom-out step' };
  for (const command of commands) assert.equal(top(command), related[command] || command, command);
});

test('help explains the shared editor views and a camera move in both languages',()=>{
  const [english,german] = read('help.html').split('<template id="help-de"');
  for (const [question,translation,title,controls] of [
    ['New presentation','Neue Präsentation','Get started',['Free canvas','Slides']],
    ['How do I switch between Canvas and Slides?','Wie wechsle ich zwischen Leinwand und Folien?',
      'Canvas and Slides',['Canvas','Slides','Edit on canvas']],
    ['How do I add a camera stop?','Wie lege ich eine Kamerafahrt an?',
      'Add camera stop',['Add camera stop','Use view','Save region','Travel','Preview move']],
    ['How do I insert a slide between two camera stops?','Neue Folie',
      'New slide',['New slide','Add first slide']],
  ]) {
    const [item] = featureMatches(question);
    assert.equal(item.title,title);
    assert.equal(top(translation),title);
    for (const control of controls) {
      assert.ok(item.detail.includes(control),control);
      assert.ok(english.includes('<strong>' + control + '</strong>'),control);
      assert.ok(german.includes('<strong>' + de[control] + '</strong>'),control);
      assert.ok(de[item.detail].includes(de[control]),control);
    }
  }
});

test('layout names, templates and AI choices match editor terminology', () => {
  const templates = [...read('ui/templates.js').matchAll(/category: '([^']+)'/g)].map(m => m[1]);
  const studio = read('ai/ai.js');
  const choices = id => [...studio.split('id="ai-' + id + '"')[1].split('</select>')[0]
    .matchAll(/<option value="[^"]+">([^<]+)<\/option>/g)].map(m=>m[1]);
  const tasks = choices('task-list');
  const providers = [...studio.matchAll(/name="ai-mode" [^>]+>.*?<b>([^<]+)/g)].map(m => m[1]);
  const styles = choices('formats');
  assert.deepEqual(tasks.sort(), ['Animate', 'Ask Orbit', 'Create slides', 'Image', 'Revise deck', 'Rewrite', 'Shorter talk', 'Visual']);
  assert.deepEqual(styles, ['Auto', 'Zoom map', 'Classic slides']);
  assert.deepEqual(providers, ['On this device', 'OpenRouter', 'Custom provider']);
  assert.ok(templates.length >= 9);
  for (const name of [...Object.values(FRAME_LAYOUTS), ...Object.values(DRAW_SHAPES), ...templates, ...tasks, ...providers]) {
    assert.ok(guide.includes(name), name);
  }
  for (const name of [...providers, ...tasks, ...styles]) assert.ok(featureSummary().includes(name), name);
  const ai = guide.split('Orbit AI — ')[1].split('Free canvas — ')[0].toLowerCase();
  const aiHelp = read('help.html').split('<section id="ai"')[1].split('</section>')[0];
  for (const task of tasks) {
    assert.ok(aiHelp.includes('<strong>' + task + '</strong>'), task);
    const topic = ['Image', 'Visual', 'Animate'].includes(task) ? 'AI ' + task : task;
    assert.ok(ai.includes(topic.toLowerCase() + ' — '), topic);
  }
  for (const name of [...layouts, ...visuals, ...themes, ...transitions, ...styles, ...animations,
    ...imageProvider.split(' · '), 'Preview slides', 'Apply chapters', 'Create deck',
    'Generate image', 'Use slide title', 'Insert image', 'Restore built-in artwork',
    'Preview animation', 'Plan animation', 'Apply animation', 'Trace path', 'Play selected',
    'Edit objects', 'Replay', 'Keep', 'Remove', 'Enter from', 'Distance (%)', 'Zoom out (%)',
    'Flowchart', 'Concept map', 'Chart or table', 'Bar chart', 'Line chart', 'Create visual',
    'Accent color', 'New frame in this story', 'Current frame or canvas', 'Insert visual']) {
    assert.ok(ai.includes(name.toLowerCase()), name);
  }
  for (const name of ['Change provider', 'Use ChatGPT by copy and paste instead', 'Image model',
    ...CLOUD_IMAGE_MODELS.map(model => model.name), 'Create visual', 'Insert visual',
    'Slide images', 'Review suggestions', 'Generate automatically', 'Built-in artwork only',
    'Preview animation', 'Next build', 'Entrance (ms)', 'Camera travel (ms)', 'Play draft', 'Stop preview',
    'New frame in this story', 'Current frame or canvas', 'Play selected', 'Edit objects']) {
    assert.ok(ai.includes(name.toLowerCase()), name);
    assert.ok(aiHelp.includes('<strong>' + name + '</strong>'), name);
  }
});

test('every tool has a bounded local excerpt and optional navigation opens an existing panel', () => {
  const safe = new Set(('templates find-tools shapes-tool open-export media-tool chart-tool paste-outline ' +
    'organize-chapters topics-tool layout-gallery deck-styles canvas-background open-layers view-storyboard ' +
    'manage-routes open-checks open-library history-open collection show-shortcuts').split(' '));
  assert.equal(new Set(headings).size, headings.length);
  for (const title of headings) {
    const [item] = featureMatches(title);
    assert.equal(item.title, title);
    assert.ok(item.detail.length > 25);
    if (item.command) {
      assert.ok(safe.has(item.command), item.command);
      assert.match(ui, new RegExp('<button[^>]*id="' + item.command + '"'));
    }
    const compact = featureGuide(title, { compact: true });
    assert.ok(compact.includes(item.detail) && compact.length <= 3200, title);
  }
});

test('sharing questions use local export rules with matching German menu labels', () => {
  const question = 'Wie speichere ich in Orbit eine bearbeitbare Kopie mit Vortragsnotizen und wie gebe ich eine Version ohne Notizen weiter? Nenne die deutschen Menüpunkte.';
  const [answer] = featureMatches(question);
  assert.equal(answer.localAnswer, true);
  assert.equal(answer.command, 'open-export');
  for (const phrase of ['Vortragsnotizen', 'weitergeben', 'Notizen weitergeben', 'How do I share a PDF without speaker notes?'])
    assert.equal(top(phrase), answer.title);
  for (const label of ['Save a copy (.orbit)', 'PDF document', 'PowerPoint slides', 'Editable PowerPoint', 'Sanitized audience']) {
    assert.ok(answer.detail.includes(label));
    assert.ok(de[answer.detail].includes(de[label]));
  }
  assert.match(de[answer.detail], /Vortragsnotizen automatisch weg/);
  assert.ok(!featureMatches('How do I write speaker notes?')[0].localAnswer);
  assert.ok(!featureMatches('How do I import a PowerPoint with notes?')[0].localAnswer);
});

test('natural questions prefer the action and object together', () => {
  for (const [question, answer] of Object.entries({
    'How do I add a slide?': 'New slide',
    'Wie wechsle ich in den Folienmodus?': 'Canvas and Slides',
    'How can I translate my slides?': 'Revise deck',
    'Where can I reuse a prompt?': 'Prompt history',
    'How do I make a Prezi-style presentation?': 'Presentation style',
    'How do I make slides like PowerPoint?': 'Presentation style',
    'How do I make slides like Keynote?': 'Presentation style',
    'Can I import a PowerPoint deck?': 'Insert PowerPoint slides',
    'How do I choose between Zoom map and Classic slides?': 'Presentation style',
    'How do I edit a draft slide?': 'Review AI slides',
    'How do I change provider?': 'Change provider',
    'Can I use ChatGPT manually?': 'Manual ChatGPT',
    'How do I create a flowchart?': 'AI Visual',
    'How do I generate a concept map?': 'AI Visual',
    'How do I make a bar chart with AI?': 'AI chart',
    'How do I make a line chart with AI?': 'AI chart',
    'How do I make a table with AI?': 'AI chart',
    'How do I insert a visual?': 'Insert visual',
    'How do I generate an image?': 'AI Image',
    'How do I add an image to a draft slide?': 'Images in draft slides',
    'How do I review slide image prompts?': 'Slide images',
    'How many pictures can I generate automatically?': 'Automatic slide images',
    'How do I upload a photo?': 'Image',
    'Can I generate images offline?': 'Image provider',
    'Can I use a custom OpenRouter key for images?': 'Custom image key',
    'How can I animate existing slides with AI?': 'AI Animate',
    'How do I animate a story path?': 'Preview story motion',
    'How do I animate an object?': 'Animate',
    'How do I preview animation?': 'Draft animation',
    'How do I change draft timing?': 'Draft timing',
    'What does Apply animation replace?': 'Apply animation',
    '画像を生成': 'AI Image',
    'How do I create a linked chart from a table?': 'Create linked chart',
    'Can I import a PDF?': 'Import PDF',
    'How can I save a PDF?': 'Export PDF',
    'How do I make a video?': 'Video export',
    'Embed a video': 'Video, audio or PDF',
    'How do I hide speaker notes from the audience?': 'Presenter notes',
    'How do I share confidential slides?': 'Sanitized audience',
    'How can I make an object move between slides?': 'Linked visit',
    'How do I download a recap?': 'Review recap',
    'How do I present offline?': 'Offline presentation',
    'Exportiere ein PDF': 'Export PDF',
    '動画をエクスポート': 'Video export',
    '¿Cómo importar PDF?': 'Import PDF',
    'Exporter un PDF': 'Export PDF',
  })) assert.equal(top(question), answer, question);
  const mixed = featureGuide('How do I create a linked chart or make a zoomable topic map?', { compact: true });
  assert.match(mixed, /Create linked chart/);
  assert.match(mixed, /Create map/);
});

test('creative controls have searchable English and German instructions', () => {
  for (const [question, title, instruction] of [
    ['How do I change the slide count?', 'Create slides', /3–8 slides/],
    ['Can I paste an outline offline?', 'Paste outline · Offline', /12 slide titles.*Preview offline.*no AI requests/],
    ['Try another angle', 'Story outline', /suggested sequence.*changes the focus/],
    ['How do I save a look?', 'Saved looks', /Save look.*12 designs.*exclude text/],
    ['How do I get large text without artwork?', 'Statement', /large type without artwork/],
    ['How do I choose a metric row?', 'Highlight a value', /Metric.*first row.*full chart/],
    ['How do I use a radial layout?', 'Canvas layout', /Story path.*Radial.*Row and Timeline/],
    ['How many pictures can I generate automatically?', 'Automatic slide images', /skips automatic images if the slide count differs/],
  ]) {
    const [item] = featureMatches(question);
    assert.equal(item.title, title, question);
    assert.match(item.detail, instruction);
    assert.ok(de[item.detail], title);
    assert.equal(top(de[title]), title, de[title]);
  }
  assert.equal(top('How do I paste an outline?'), 'Paste outline');
});

test('compact help retains provider choices, local chart data, image costs, motion scope and style differences', () => {
  const local = query => featureGuide(query, {compact:true});
  const provider = local('How do I change provider?');
  assert.match(featureSummary(), /AI starts On this device/);
  assert.match(local('Ollama'), /Find models/);
  assert.match(provider, /Reloading resets it to On this device/);
  assert.match(local('Models & storage'), /Clean up clears unused and incomplete files/);
  assert.match(provider, /Use ChatGPT by copy and paste instead/);
  const visual = local('How do I create an editable visual with chart data?');
  assert.match(visual, /Chart cells stay local during generation/);
  assert.match(visual, /brief, visual type and language/);
  assert.match(visual, /New frame in this story/);
  assert.match(visual, /Current frame or canvas/);
  assert.match(visual, /Accent color/);
  const image = local('How do I generate images with a custom key?');
  assert.ok(image.includes('https://openrouter.ai/api/v1'));
  assert.equal(CLOUD_IMAGE_MODELS.length, 2);
  for (const model of CLOUD_IMAGE_MODELS) assert.ok(image.includes(model.name), model.name);
  assert.match(image, /never retries automatically/);
  assert.match(image, /credits|spending limit/);
  const pictures = local('How do I generate slide images automatically?');
  assert.match(pictures, /defaults to Review suggestions/);
  assert.match(pictures, /1 picture for 3 slides, 2 for 4–5 slides or 3 for 6–8 slides/);
  assert.match(pictures, /applies once.*Chart data disables/);
  assert.match(pictures, /Built-in artwork only/);
  const draft = local('How do I change draft timing?');
  assert.match(draft, /On each click.*Next build/);
  assert.match(draft, /Step \(ms\).*staggered starts/);
  const animate = local('How do I animate existing slides with AI?');
  assert.match(animate, /1–12 stops on the active story path/);
  assert.match(animate, /frames, close-ups, regions, wide shots or canvas views/);
  assert.match(animate, /titles and object counts/);
  assert.match(animate, /relative camera travel/);
  assert.match(animate, /preceding story stop/);
  assert.match(animate, /Trace path/);
  assert.match(animate, /Keep/);
  assert.match(animate, /starting visibility/);
  assert.match(animate, /Undo/);
  const styles = local('Zoom map or Classic slides?');
  assert.match(styles, /linked chapter overview/);
  assert.match(styles, /cuts and no added overview/);
  for (const excerpt of [provider, visual, image, pictures, draft, animate, styles]) assert.ok(excerpt.length <= 3200);
});

test('queries cannot inject facts or commands and unknown topics fall back to a general summary', () => {
  const secret = 'notInCorpus9df84';
  assert.deepEqual(featureMatches(secret), []);
  assert.deepEqual(featureMatches('Chart', 0), []);
  assert.equal(featureMatches('Chart', 1).length, 1);
  const item = featureMatches('Chart')[0];
  item.command = 'new-deck';
  assert.equal(featureMatches('Chart')[0].command, 'chart-tool');
  const summary = featureSummary();
  assert.ok(summary.length <= 1100 && summary.length > 700);
  assert.ok(!summary.includes('Export options'));
  assert.ok(featureGuide(secret, {compact:true}).includes(summary));
  assert.equal(guide, featureGuide(secret));
  for (const text of [secret, 'Chart ' + secret, headings.join(' ')]) {
    const compact = featureGuide(text, { compact:true });
    assert.ok(!compact.includes(secret) && compact.length <= 3200);
  }
});
