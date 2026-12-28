// Mirror outlineSource's line grammar while retaining the author's original
// text. Ranges exclude chapter headers, trailing blank lines and separators.
export function outlineRanges(text) {
  const ranges = [];
  let current, chapterStart = false;
  for (const match of text.matchAll(/[^\n]+/g)) {
    const line = match[0].replace(/\r$/, '');
    if (!line.trim()) continue;
    if (/^#\s+/.test(line)) {
      chapterStart = true;
      current = undefined;
    } else if (current && /^\s/.test(line)) {
      current.end = match.index + line.length;
    } else {
      current = {start:match.index, end:match.index + line.length, chapterStart};
      ranges.push(current);
      chapterStart = false;
    }
  }
  return ranges;
}

export function canMove(ranges,index,delta) {
  return Math.abs(delta) === 1 && !!ranges[index] && !!ranges[index+delta] &&
    !ranges[Math.max(index,index+delta)].chapterStart;
}

// An explicit move has an exact permutation, even for identical titles and
// details. Keep spec object identity for local photos, timing and look undo.
export function moveSlide(plan,index,delta) {
  const {outline} = plan, ranges = outlineRanges(outline);
  if (ranges.length !== plan.specs.length || !canMove(ranges,index,delta)) return plan;
  const i = Math.min(index,index+delta);
  const a = ranges[i], b = ranges[i+1];
  // An indented first title becomes a detail after another title.
  const first = outline.slice(a.start,a.end).trimStart().replace(/^#\s/, '- $&');
  const text = outline.slice(0,a.start) + outline.slice(b.start,b.end) +
    outline.slice(a.end,b.start) + first + outline.slice(b.end);
  const specs = plan.specs.slice();
  [specs[i],specs[i+1]] = [specs[i+1],specs[i]];
  return {...plan, outline:text, specs};
}
