// Both handouts read the painted public stop. The project, media data, chart
// source cells, layer names and speaker view have no place in this projection.
import { webLink } from '../core/model.js';

const position = (a, b) => a.box.top - b.box.top || a.box.left - b.box.left;
const inside = (a, b) => a.left >= b.left - 1 && a.right <= b.right + 1 &&
  a.top >= b.top - 1 && a.bottom <= b.bottom + 1;
const intersects = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

function textLines(node, box, clips, covers) {
  // A range spanning multiple lines can include clipped text and hidden
  // line-clamp overflow. Measure glyphs in place, including emphasis runs.
  const range = document.createRange(), walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
  const lines = [];
  let line, hardBreak = false;
  while (walker.nextNode()) {
    const part = walker.currentNode;
    let offset = 0;
    for (const char of part.data) {
      range.setStart(part, offset);
      offset += char.length;
      range.setEnd(part, offset);
      if (char === '\n') {
        line = null;
        hardBreak = true;
        continue;
      }
      const rect = range.getBoundingClientRect();
      if (!rect.height || !clips.every(clip => inside(rect, clip)) ||
          rect.top + rect.height / 2 < box.top || rect.bottom - rect.height / 2 > box.bottom ||
          covers.some(cover => inside(rect, cover))) continue;
      if (!line || Math.abs(rect.top - line.top) > rect.height * .45) {
        line = { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom, text: '', widths: [], hardBreak };
        hardBreak = false;
        lines.push(line);
      }
      line.text += char;
      line.widths.push(rect.width);
      line.left = Math.min(line.left, rect.left);
      line.right = Math.max(line.right, rect.right);
      line.bottom = Math.max(line.bottom, rect.bottom);
    }
  }
  return lines.filter(line => line.text.trim() && line.right > line.left);
}

function collect(node, clips, covers) {
  const box = node.getBoundingClientRect(), style = getComputedStyle(node);
  if (!box.width || !box.height || !Number(style.opacity) || style.visibility !== 'visible' ||
      !clips.every(clip => intersects(box, clip)) || covers.some(cover => inside(box, cover))) return;
  const { itemId, groupId, headingRole, jumpId, link } = node.dataset;
  const target = { jumpId, href: webLink(link) };
  if (node.matches('[data-heading-id],.item-text')) {
    const lines = textLines(node, box, clips, covers);
    const text = lines.map(line => (line.hardBreak ? '\n' : '') + line.text).join('').trim();
    if (!text) return;
    const plot = groupId?.startsWith('chart-') ? /^plot-(\w+)-/.exec(itemId)?.[1] : undefined;
    return { kind: headingRole || 'text', text, lines, box, plot, groupId, ...target };
  }
  if (!clips.every(clip => inside(box, clip))) return;
  if (node.matches('.item-image,.item-audio,.item-video')) {
    const medium = node.matches('.item-image') ? 'Image' : node.matches('.item-video') ? 'Video' : 'Audio';
    const alt = node.querySelector('img')?.alt || node.querySelector('.blocked-picture')?.getAttribute('aria-label') ||
      node.dataset.mediaLabel || node.querySelector('span')?.textContent ||
      (medium === 'Image' ? node.textContent : '');
    return { kind: 'figure', text: alt?.trim() || medium + ' without a description', medium, box, ...target };
  }
  if (target.href || jumpId) return { kind: 'link', box, text: '', ...target };
}

// Plot roles are stable across edits. Read the actual formatted labels and
// values, including multi-series comparisons. Incomplete groups (e.g. part
// way through a reveal) fall back to their visible individual text boxes.
function chart(parts) {
  const cells = new Map(parts.map(part => [part.plot, part]));
  const title = cells.get('title');
  if (!title || !cells.has('label0') || parts.length !== cells.size) return;
  const rows = [], columns = [0, 1, 2].filter(j => cells.has('value' + j * 10));
  if (!columns.length) return;
  for (let i = 0; i < 10; i++) {
    const row = [cells.get('label' + i), ...columns.map(j => cells.get('value' + (j * 10 + i)))];
    if (row.every(Boolean)) rows.push(row);
    else if (row.some(Boolean)) return;
  }
  const headers = [cells.get('heading0'), ...columns.map(j => cells.get('heading' + (j + 1)) || cells.get('series' + j))];
  const used = [title, ...headers.filter(Boolean), ...rows.flat()];
  if (used.length !== parts.length) return;
  return { kind: 'table', box: title.box, title, rows, headers };
}

function frameBlocks(frame, viewport, covers) {
  const clips = [viewport];
  if (!frame.matches('.free-layer')) clips.push(frame.querySelector('.frame-content').getBoundingClientRect());
  const nodes = [...frame.querySelectorAll('[data-heading-id],.frame-item')];
  const blocks = [], charts = new Map();
  for (const node of nodes.reverse()) {
    const block = collect(node, clips, covers);
    if (block?.plot && /^(title|heading\d|series\d|label\d|value\d+)$/.test(block.plot)) {
      if (!charts.has(block.groupId)) charts.set(block.groupId, []);
      charts.get(block.groupId).push(block);
    } else if (block) blocks.push(block);
    if (node.matches('.item-shape,.item-image') && Number(getComputedStyle(node).opacity) === 1) {
      covers.push(node.getBoundingClientRect());
    }
  }
  for (const parts of charts.values()) {
    const table = chart(parts);
    if (table) blocks.push(table);
    else blocks.push(...parts);
  }
  const rank = { title: 0, kicker: 1, subtitle: 2 };
  return blocks.sort((a, b) => (rank[a.kind] ?? 3) - (rank[b.kind] ?? 3) || position(a, b));
}

export async function readSlide(slide) {
  const stage = document.createElement('div'), template = document.createElement('template');
  stage.className = slide.className;
  stage.inert = true;
  stage.style.cssText = `position:fixed;inset:0 auto auto 0;width:${slide.width}px;height:${slide.height}px;opacity:0;pointer-events:none`;
  template.innerHTML = '<div class="viewport">' + slide.html + '</div>';
  for (const media of template.content.querySelectorAll('[src]')) media.removeAttribute('src');
  for (const surface of template.content.querySelectorAll('[style*="url("]')) surface.style.backgroundImage = 'none';
  stage.append(template.content);
  document.body.append(stage);
  try {
    await document.fonts.ready;
    const viewport = stage.getBoundingClientRect(), covers = [], frames = [];
    for (const frame of [...stage.querySelectorAll('.frame.is-current')].reverse()) {
      const box = frame.getBoundingClientRect();
      if (frame.matches('.free-layer') || intersects(box, viewport)) {
        frames.push({ box, blocks: frameBlocks(frame, viewport, [...covers]) });
        if (!frame.matches('.free-layer')) covers.push(box);
      }
    }
    const blocks = frames.sort(position).flatMap(frame => frame.blocks);
    const { id, label, section, cursor } = slide.stop;
    const moment = cursor == null ? '' : cursor ? ' · Reveal ' + cursor : ' · Start';
    return { id, title: (label || 'Untitled stop') + moment, section, blocks };
  } finally {
    stage.remove();
  }
}

export function linkTarget(block, pages) {
  if (block.href) return { href: block.href, label: block.text || block.href };
  const page = block.jumpId ? pages.findIndex(stop => stop.id === block.jumpId) : -1;
  if (page >= 0) return { page, label: block.text || 'Go to ' + pages[page].title };
}

const escape = text => String(text).replace(/[&<>"]/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// Reconstruct list structure from the visible text alone. Never inspect a
// source text box for missing lines. All text may be clipped or redacted.
function listMarkup(text) {
  const entries = text.split('\n').map(line => {
    const match = /^([ \t]*)(?:•|(\d{1,6})\.)[ \t]+(.+)$/.exec(line);
    if (!match) return;
    return { depth: match[1].replaceAll('\t', '    ').length, order: match[2], label: match[3] };
  });
  if (!entries.every(Boolean)) return;
  let index = 0;
  function level(depth, nesting) {
    if (nesting > 8) return;
    let html = '';
    while (entries[index]?.depth === depth) {
      const tag = entries[index].order ? 'ol' : 'ul';
      html += '<' + tag + '>';
      while (entries[index]?.depth === depth && Boolean(entries[index].order) === (tag === 'ol')) {
        const { order, label } = entries[index++];
        html += '<li dir="auto"' + (order ? ' value="' + Number(order) + '"' : '') + '>' + escape(label);
        while (entries[index]?.depth > depth) {
          const children = level(entries[index].depth, nesting + 1);
          if (!children) return;
          html += children;
        }
        html += '</li>';
      }
      html += '</' + tag + '>';
    }
    return html;
  }
  const html = level(entries[0].depth, 0);
  if (index === entries.length) return html;
}

function markup(block, pages) {
  const content = part => {
    const target = linkTarget(part, pages);
    if (!target) return escape(part.text);
    const href = target.href ? escape(target.href) : '#stop-' + (target.page + 1);
    return `<a href="${href}" rel="noreferrer">${escape(target.label)}</a>`;
  };
  if (block.kind === 'table') {
    const head = block.headers.map((cell, i) => '<th scope="col" dir="auto">' +
      (cell ? content(cell) : i ? 'Value' + (i > 1 ? ' ' + i : '') : 'Category') + '</th>').join('');
    const rows = block.rows.map(row => '<tr>' + row.map((cell, i) => i ?
      '<td dir="auto">' + content(cell) + '</td>' : '<th scope="row" dir="auto">' + content(cell) + '</th>').join('') + '</tr>');
    return `<table><caption dir="auto">${content(block.title)}</caption><thead><tr>${head}</tr></thead><tbody>${rows.join('')}</tbody></table>`;
  }
  if (block.kind === 'figure') {
    return `<figure><figcaption>${block.medium} · <bdi>${content(block)}</bdi></figcaption></figure>`;
  }
  if (block.kind === 'text' && !block.href && !block.jumpId && block.text) {
    const list = listMarkup(block.text);
    if (list) return list;
  }
  const value = content(block);
  if (!value) return '';
  const tag = block.kind === 'title' ? 'h3' : 'p';
  return `<${tag} dir="auto" class="${block.kind}">${value}</${tag}>`;
}

// Self-contained, scriptless and suitable for file://, print and text browsers.
export function readingDocument(title, pages) {
  const outline = pages.map((page, i) => `<li><a href="#stop-${i + 1}"><bdi>${escape(page.title)}</bdi></a></li>`);
  const stops = pages.map((page, i) => {
    const blocks = page.blocks.slice();
    if (blocks[0]?.kind === 'title' && blocks[0].text === page.title) blocks.shift();
    return `<section aria-labelledby="stop-${i + 1}">
      <div class="meta">Stop ${i + 1} of ${pages.length}${page.section ? ' · <bdi>' + escape(page.section) + '</bdi>' : ''}</div>
      <h2 tabindex="-1" id="stop-${i + 1}" dir="auto">${escape(page.title)}</h2>
      ${blocks.map(block => markup(block, pages)).join('\n')}
      <footer>
        ${i ? '<a href="#stop-' + i + '">Previous stop</a>' : ''}
        <a href="#outline">Outline</a>
        ${i + 1 < pages.length ? '<a href="#stop-' + (i + 2) + '">Next stop</a>' : ''}
      </footer></section>`;
  });
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer"><title>${escape(title)} · Reading view</title>
<style>
*{box-sizing:border-box}
body{margin:0 auto;padding:1.6rem min(6vw,3rem);max-width:48rem;font:1.125rem/1.6 system-ui,sans-serif;background:#fff;color:#1b1836;overflow-wrap:anywhere}
h1,h2,h3,caption{line-height:1.2;text-wrap:pretty;margin:.6em 0}
h1{font-size:clamp(2rem,7vw,3.2rem)}h2{font-size:1.75rem;scroll-margin-block-start:5rem}
a{color:#4433ac;text-underline-offset:.2em}
:focus{outline:3px solid #095cad;outline-offset:3px}
section :is(ul,ol){padding-inline-start:min(2em,6vw)}
li{margin-block:.45em;padding-inline-start:.3em}
nav,section{padding-block:1.8rem;border-top:1px solid #cdcbe0}
.meta,.kicker,footer{font-weight:600;font-size:1rem;color:#524975}
p{white-space:pre-wrap}figure{padding:.75rem 1rem;margin:1.2rem 0;background:#f3f2fb;border-inline-start:4px solid #7060bb}
table{width:100%;border-collapse:collapse;table-layout:fixed;margin:1.5rem 0;font-variant-numeric:tabular-nums}
caption{text-align:start;font-weight:650;font-size:1.2em}
th,td{padding:.5rem min(1.5vw,.75rem);border-bottom:1px solid #cdcbe0;text-align:end}
th:first-child{text-align:start}thead{background:#f3f2fb}
footer{display:flex;flex-wrap:wrap;gap:1.25rem;margin-top:2rem}
@media print{footer,header>a{display:none}section{break-before:page}tr{break-inside:avoid}a{color:inherit}}
</style></head>
<body><header><a href="#stop-1">Skip to first stop</a><h1 dir="auto">${escape(title)}</h1></header>
<nav aria-labelledby="outline"><h2 id="outline" tabindex="-1">Outline</h2><ol>${outline.join('')}</ol></nav>
<main>${stops.join('\n')}</main></body></html>`;
}
