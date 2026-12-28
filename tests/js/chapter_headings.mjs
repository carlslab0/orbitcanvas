import test from 'node:test';
import assert from 'node:assert/strict';
import { createBlankDeck, createHistory, newFrame, newStop, parseDeck } from '../../web/core/model.js';
import { outlineSource, prepareChapters, layoutChapters, assembleChapters } from '../../web/story/chapters.js';
import { chapterPositions, inheritChapterHeading, refreshChapterHeadings } from '../../web/story/chapter-headings.js';

function outline(deck, text, rules = [{mode:'de'}]) {
  const rows = prepareChapters(outlineSource(text));
  rows.filter(row => row.chapter).forEach((row, i) => { row.headingRule = rules[i] ?? rules[0]; });
  return layoutChapters(deck, rows, 'map');
}

const reopen = deck => parseDeck(JSON.stringify(deck));
const visit = frame => newStop({ type:'frame', frameId:frame.id });
const labels = deck => deck.frames.filter(frame => !frame.chapterOverview).map(frame => frame.eyebrow);

test('two appended ten-slide outlines produce 20 content frames at 22 positions without mutating previews', () => {
  const block = '# Chapter\n' + Array.from({length:10}, (_, i) => 'Topic ' + i).join('\n');
  const deck = createBlankDeck();
  const first = outline(deck, block);
  const added = reopen(assembleChapters(deck, first));
  const before = structuredClone(added);
  const second = outline(added, block);
  assert.deepEqual(added, before);
  assert.deepEqual(second.positions.map(row => [row.number, row.position]),
    Array.from({length:10}, (_, i) => [11+i, 13+i]));
  const all = reopen(assembleChapters(added, second));
  assert.deepEqual(labels(all), Array.from({length:20}, (_, i) => 'FOLIE / ' + String(i+1).padStart(2,'0')));
  assert.equal(chapterPositions(all).size, 20);
});

test('chapters can restart numbering, use literal templates, omit headings and inherit on insertion', () => {
  const start = createBlankDeck();
  const deck = assembleChapters(start, outline(start, '# One\nA\n# Two $&\nB\nC\n# Three\nD', [
    {mode:'en'}, {mode:'custom', template:'{kapitel} / {n}', restart:true}, {mode:'none'},
  ]));
  assert.deepEqual(labels(deck), ['SLIDE / 01', 'Two $& / 01', 'Two $& / 02', undefined]);
  const last = deck.story.at(-1), frame = newFrame();
  deck.frames.push(frame);
  last.children.push(visit(frame));
  inheritChapterHeading(frame, last);
  refreshChapterHeadings(deck);
  const opened = reopen(deck);
  opened.story.at(-1).headingRule = {mode:'custom', template:'{chapter} / {n}'};
  opened.story.at(-1).title = 'Chapter renamed';
  refreshChapterHeadings(opened);
  assert.deepEqual(labels(opened).slice(-2), ['Chapter renamed / 04', 'Chapter renamed / 05']);
});

test('one chapter change protects overwritten, cleared and imported labels, including lookalikes', () => {
  const start = createBlankDeck();
  const deck = assembleChapters(start, outline(start, '# First\nA\nB\nC\nD'));
  const original = newFrame({eyebrow:'FOLIE / 05'});
  deck.frames.push(original);
  deck.story.at(-1).children.push(visit(original));
  deck.frames[2].eyebrow = 'Manual';
  delete deck.frames[3].eyebrow;
  refreshChapterHeadings(deck);
  const before = reopen(deck);
  const history = createHistory();
  history.record(deck);
  deck.story.at(-1).headingRule = {mode:'custom', template:'Unit {n}'};
  refreshChapterHeadings(deck);
  assert.deepEqual(labels(reopen(deck)), ['Unit 01', 'Manual', undefined, 'Unit 04', 'FOLIE / 05']);
  const undo = history.undo(deck);
  assert.deepEqual(undo, before);
  assert.deepEqual(history.redo(undo), deck);
});

test('legacy linked overview, repeat visits and camera stops affect only the playback position', () => {
  const start = createBlankDeck();
  const deck = assembleChapters(start, outline(start, '# Chapter\nA'));
  delete deck.frames[0].chapterOverview;
  deck.frames[0].title = 'Renamed legacy card';
  deck.story.push(visit(deck.frames[1]), newStop({type:'canvas'}));
  const next = outline(reopen(deck), '# Next\nB');
  assert.equal(next.positions[0].position, 6);
  assert.equal(next.positions[0].number, 2);
  assert.equal(next.frames[0].eyebrow, 'FOLIE / 02');
});

test('invalid rules and stale heading metadata cannot overwrite project text on import', () => {
  const start = createBlankDeck();
  const deck = assembleChapters(start, outline(start, '# Chapter\nA'));
  deck.story.at(-1).headingRule = {mode:'custom',template:'x'.repeat(161)};
  deck.frames[1].eyebrow = 'Original';
  const restored = reopen(deck);
  assert.equal(restored.story.at(-1).headingRule, undefined);
  assert.equal(restored.frames[1].generatedEyebrow, undefined);
  refreshChapterHeadings(restored);
  assert.equal(restored.frames[1].eyebrow, 'Original');
});
