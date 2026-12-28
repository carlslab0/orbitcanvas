import { storyEntries } from '../core/story.js';

// The language of an inserted label belongs to the project, even when it
// later opens in a different UI language. Templates are plain text.
export function normalizeHeadingRule(value) {
  const mode = value?.mode;
  if (!['de', 'en', 'custom', 'none'].includes(mode)) return;
  const rule = { mode };
  if (mode === 'custom') {
    if (typeof value.template !== 'string' || !value.template.trim() || value.template.length > 160) return;
    rule.template = value.template;
  }
  if (mode !== 'none' && value.restart === true) rule.restart = true;
  return rule;
}

export function chapterHeading(rule, { section, number, local }) {
  const digits = String(rule.restart ? local : number).padStart(2, '0');
  if (rule.mode === 'none') return '';
  if (rule.mode === 'de') return 'FOLIE / ' + digits;
  if (rule.mode === 'en') return 'SLIDE / ' + digits;
  return rule.template.replace(/\{(n|chapter|kapitel)\}/gi,
    (_, key) => key.toLowerCase() === 'n' ? digits : section.title);
}

// Older projects predate the explicit marker. Identify their linked chapter
// cards by the generated geometry and grouped links, independent of title.
function isChapterOverview(frame) {
  if (frame.chapterOverview) return true;
  const title = frame.headings?.title;
  if (frame.w !== 960 || frame.h !== 540 ||
      !(title?.y === 8 && title.size === 52 || title?.y === 6 && title.size === 46)) return false;
  return frame.items.some(item => item.type === 'arrow' && item.jumpId && item.groupId &&
    item.rotation === -45 && item.w === 24 && item.h === 16 &&
    frame.items.some(card => card.type === 'shape' && card.groupId === item.groupId && card.jumpId === item.jumpId));
}

// A frame has one visible label, even when a route visits it repeatedly.
// Its first visit determines the owning section. Every stop has a position.
export function chapterPositions(deck) {
  const frames = new Map(deck.frames.map(frame => [frame.id, frame]));
  const content = new Map(), counts = new Map();
  let position = 0;
  for (const { node, parent: section } of storyEntries(deck)) {
    if (node.type !== 'stop') continue;
    position++;
    if (node.target.type !== 'frame') continue;
    const frame = frames.get(node.target.frameId);
    if (!frame || frame.free || content.has(frame.id) || isChapterOverview(frame)) continue;
    const local = (counts.get(section) ?? 0) + 1;
    counts.set(section, local);
    content.set(frame.id, { frame, section, position, number: content.size + 1, local });
  }
  return content;
}

// Only explicitly generated headings follow a rule. The last generated
// string distinguishes direct edits (including clearing the text) from
// changes to position, language or chapter title. Never guess from a prefix.
export function inheritChapterHeading(frame, section) {
  if (section?.headingRule) frame.generatedEyebrow = frame.eyebrow ?? '';
}

export function updateChapterHeading(entry) {
  const { frame, section } = entry;
  if (!section?.headingRule || frame.generatedEyebrow == null) return;
  const value = chapterHeading(section.headingRule, entry);
  if (value) frame.eyebrow = value;
  else delete frame.eyebrow;
  frame.generatedEyebrow = value;
}

export function refreshChapterHeadings(deck) {
  let managed = false;
  for (const frame of deck.frames) {
    if (frame.generatedEyebrow == null) continue;
    if (frame.generatedEyebrow !== (frame.eyebrow ?? '')) delete frame.generatedEyebrow;
    else managed = true;
  }
  if (managed) for (const entry of chapterPositions(deck).values()) updateChapterHeading(entry);
}
