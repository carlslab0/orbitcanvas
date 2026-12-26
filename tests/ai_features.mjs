import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { featureGuide, featureMatches, featureSummary } from '../ai-features.js';
import { FRAME_LAYOUTS } from '../model.js';
import { DRAW_SHAPES } from '../drawing.js';
import { layouts, visuals, themes, transitions } from '../ai-storyboard.js';
import { animations } from '../ai-animation.js';
import { imageProvider } from '../ai-image.js';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const ui = read('index.html');
const guide = featureGuide('');
const source = read('ai-features.js');
const headings = guide.split('\n').slice(1).map(row => row.split(' — ')[0]);
const top = text => featureMatches(text, 1)[0]?.title;

// Map public controls to their reference topics. Both missing topics and
// newly shipped buttons should prompt a review, even for non-navigable tools.
const controls = {
  'Get started': 'deck-name file-toggle new-deck open-sample welcome-tour welcome-blank welcome-dismiss',
  'Find tools and content': 'menu-search find-tools',
  'Orbit AI': 'menu-ai open-ai',
  'Templates': 'new-template templates',
  'Save editable file': 'export-deck',
  'Recover unsaved edits': 'download-saved recover-saved',
  'Import Orbit file': 'import-deck import-file',
  'Insert PowerPoint slides': 'import-pptx welcome-import welcome-file ppt-cancel ppt-range ppt-review-button ppt-chapters ppt-add ppt-file',
  'Editable PowerPoint': 'ppt-report export-pptx export-pptx-editable',
  'Paste outline': 'paste-outline welcome-outline',
  'Deck library': 'open-library local-decks',
  'Version history': 'history-open',
  'My collection': 'collection',
  'Share and collaborate': 'share-deck share-now',
  'Canvas background': 'canvas-background',
  'Deck styles': 'deck-styles',
  'Storyboard': 'open-storyboard board-shortcut view-storyboard',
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
  'Frame': 'add-frame new-frame',
  'Layout gallery': 'layout-gallery slide-layout',
  'Topic or subtopic': 'topics-tool',
  'Text': 'add-text slide-text',
  'Shapes': 'add-shape shapes-tool add-arrow',
  'Draw': 'draw-tool',
  'Image': 'add-image image-file',
  'Chart': 'chart-tool',
  'Video, audio or PDF': 'media-tool',
  'Undo and redo': 'undo redo',
  'Align and space': 'snap-tool',
  'Routes': 'active-route manage-routes',
  'Map and Slides': 'view-slides view-map slide-edit-map slide-prev slide-next',
  'Move and style headings': 'slide-headings',
  'Text style': 'slide-smaller slide-larger slide-italic slide-underline',
  'Add story stop': 'add-stop stop-type stop-target cancel-stop confirm-stop',
  'Draw a camera view': 'draw-view use-current-region save-region cancel-region',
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
  const help = read('help.html');
  const sections = [...help.matchAll(/<section id="([^"]+)" class="help-card/g)].map(m => m[1]);
  assert.deepEqual(sections, [...source.matchAll(/^  (\w+): \[$/gm)].map(m => m[1]));
  const indexed = help.split('<section id="shortcuts"')[0];
  const questions = [...indexed.matchAll(/<dt>([^<]+)<\/dt>/g)].map(m => m[1]);
  assert.ok(questions.length >= 60);
  for (const question of questions) {
    assert.ok(source.toLowerCase().includes(question.toLowerCase()), question);
    assert.ok(top(question), question);
  }
  const commands = [...read('finder.js').matchAll(/^\s*\['[^']+','([^']+)','[^']+','[^']+'/gm)].map(m => m[1]);
  assert.ok(commands.length >= 40);
  const related = { Arrow: 'Shapes', Rectangle: 'Shapes', Circle: 'Shapes', 'Zoom out to several frames': 'Zoom-out step' };
  for (const command of commands) assert.equal(top(command), related[command] || command, command);
});

test('layout names, templates and AI choices match editor terminology', () => {
  const templates = [...read('templates.js').matchAll(/category: '([^']+)'/g)].map(m => m[1]);
  const studio = read('ai.js');
  const tasks = [...studio.matchAll(/name="ai-task" [^>]+><span>([^<]+)/g)].map(m => m[1]);
  const providers = [...studio.matchAll(/name="ai-mode" [^>]+>.*?<b>([^<]+)/g)].map(m => m[1]);
  const styles = [...studio.matchAll(/name="ai-format" [^>]+><span>[\s\S]*?<b>([^<]+)/g)].map(m => m[1]);
  assert.deepEqual(tasks.sort(), ['Animate', 'Ask Orbit', 'Create slides', 'Image', 'Revise deck', 'Rewrite', 'Shorter talk']);
  assert.deepEqual(styles, ['Auto', 'Zoom map', 'Classic slides']);
  assert.ok(templates.length >= 9 && providers.length >= 3);
  for (const name of [...Object.values(FRAME_LAYOUTS), ...Object.values(DRAW_SHAPES), ...templates, ...tasks, ...providers]) {
    assert.ok(guide.includes(name), name);
  }
  for (const name of [...providers, ...tasks, ...styles]) assert.ok(featureSummary().includes(name), name);
  const ai = guide.split('Orbit AI — ')[1].split('Free canvas — ')[0].toLowerCase();
  const aiHelp = read('help.html').split('<section id="ai"')[1].split('</section>')[0];
  for (const task of tasks) {
    assert.ok(aiHelp.includes('<strong>' + task + '</strong>'), task);
    // The toolbar also has Image and Animate. Each needs its own AI instructions.
    const topic = ['Image', 'Animate'].includes(task) ? 'AI ' + task : task;
    assert.ok(ai.includes(topic.toLowerCase() + ' — '), topic);
  }
  for (const name of [...layouts, ...visuals, ...themes, ...transitions, ...styles, ...animations,
    ...imageProvider.split(' · '), 'Preview slides', 'Apply chapters', 'Create deck',
    'Generate image', 'Use slide title', 'Insert image', 'Restore built-in artwork',
    'Preview animation', 'Plan animation', 'Apply animation']) {
    assert.ok(ai.includes(name.toLowerCase()), name);
  }
});

test('every tool has a bounded local excerpt and optional navigation opens an existing panel', () => {
  const safe = new Set(('templates find-tools shapes-tool open-export media-tool chart-tool paste-outline ' +
    'organize-chapters topics-tool layout-gallery deck-styles canvas-background open-layers open-storyboard ' +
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

test('natural questions prefer the action and object together', () => {
  for (const [question, answer] of Object.entries({
    'How can I translate my slides?': 'Revise deck',
    'Where can I reuse a prompt?': 'Prompt history',
    'How do I make a Prezi-style presentation?': 'Presentation style',
    'How do I make slides like PowerPoint?': 'Presentation style',
    'How do I make slides like Keynote?': 'Presentation style',
    'Can I import a PowerPoint deck?': 'Insert PowerPoint slides',
    'How do I choose between Zoom map and Classic slides?': 'Presentation style',
    'How do I edit a draft slide?': 'Review AI slides',
    'How do I generate an image?': 'AI Image',
    'How do I add an image to a draft slide?': 'Images in draft slides',
    'How do I upload a photo?': 'Image',
    'Can I generate images offline?': 'Image provider',
    'How can I animate existing slides with AI?': 'AI Animate',
    'How do I animate an object?': 'Animate',
    'How do I preview animation?': 'Draft animation',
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
    'How do I run a live poll?': 'Audience vote',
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

test('compact help retains image costs, animation scope and style differences', () => {
  const local = query => featureGuide(query, {compact:true});
  const image = local('How do I generate images with a custom key?');
  assert.ok(image.includes('https://openrouter.ai/api/v1') && image.includes('Gemini 2.5 Flash Image'));
  assert.match(image, /credits|spending limit/);
  const animate = local('How do I animate existing slides with AI?');
  assert.match(animate, /1–12 full-frame stops/);
  assert.match(animate, /titles and object counts/);
  assert.match(animate, /starting visibility/);
  assert.match(animate, /Undo/);
  const styles = local('Zoom map or Classic slides?');
  assert.match(styles, /linked chapter overview/);
  assert.match(styles, /cuts and no added overview/);
  for (const excerpt of [image, animate, styles]) assert.ok(excerpt.length <= 3200);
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
