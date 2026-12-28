const normalize = text => text.normalize('NFKC').replace(/\s+/gu,' ').replace(/[‘’]/gu,"'").trim();
const segmenter = Intl.Segmenter && new Intl.Segmenter('und',{granularity:'word'});

function claim(text) {
  const original = normalize(text);
  const folded = original.toLowerCase();
  // Keep punctuation literal inside labels. Word segmentation also handles
  // scripts where a label may touch the next word without a space.
  const breaks = new Set([0,folded.length]);
  if (segmenter) {
    for (const {index} of segmenter.segment(folded.replace(/[':]/gu,' '))) breaks.add(index);
  } else {
    for (const match of folded.matchAll(/[\p{L}\p{M}\p{N}]+|./gu)) breaks.add(match.index);
  }
  return label => {
    if (!label) return false;
    if (folded === label) return true;
    for (let start=folded.indexOf(label);start!==-1;start=folded.indexOf(label,start+1)) {
      const end = start+label.length;
      if (!breaks.has(start) || !breaks.has(end)) continue;
      // Avoid reading articles, pronouns and modal verbs as categories.
      const word = original.slice(start,end);
      const after = folded.slice(end);
      if (label === 'a' && /^ (?!vs|versus|and|or|und|oder|et|ou)\p{L}{2}/u.test(after) &&
          (!start || word === 'a')) continue;
      if (word === 'may' && start && /^ \p{L}/u.test(after) &&
          !/\b(in|for|by|since|through|from|to|during) $/.test(folded.slice(0,start))) continue;
      if (/^(it|us|in|on|to|is|or|as|be|can|will)$/.test(word)) continue;
      return true;
    }
    return false;
  };
}

// Only a review choice can disambiguate duplicate labels or a comparison.
// Check each field independently so a phrase cannot straddle the two.
export function metricIndex(rows,title='',detail='',override) {
  if (!rows.length) return null;
  if (Number.isInteger(override) && override >= 0 && override < rows.length) return override;
  const heading = claim(title), body = claim(detail);
  let index;
  for (const [i,row] of rows.entries()) {
    const label = normalize(row.label).toLowerCase();
    if (!heading(label) && !body(label)) continue;
    if (index !== undefined) return null;
    index = i;
  }
  return index ?? 0;
}
