import { radialLayout } from './radial-layout.js';
import { chapterCameraStops } from './camera-stops.js';
import { language, t } from '../i18n/index.js';
import { chapterPositions, normalizeHeadingRule, updateChapterHeading } from './chapter-headings.js';
import { headingControls } from './chapter-heading-ui.js';
import { newFrame, newItem, newSection, newStop, newConnection, makeId } from '../core/model.js';
import { boundsForFrames, storyEntries, storySteps, viewForStop } from '../core/story.js';
import { styleDesign } from '../ai/ai-presentation-style.js';
import { chapterTitleStyle } from '../ai/ai-design.js';

const colors = ['#b2f6df', '#ffda94', '#ffd1df', '#b6e4ff', '#ded6ff', '#f7efa0'];
const number = i => String(i + 1).padStart(2, '0');
const shortName = value => Array.from(value).slice(0, 60).join('');

// Parse locally. Top-level bullets and numbered lists are also valid slide titles.
export function outlineSource(text) {
  const slides = [];
  let chapter = '', current;
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    if (/^#\s+/.test(line)) {
      if (chapter) throw Error(t('Add a slide under “') + chapter + '”.');
      chapter = line.slice(1).trim();
      if (chapter.length > 60) throw Error(t('Keep each chapter name within 60 characters.'));
      current = null;
    } else if (current && /^\s/.test(line)) {
      current.details.push(line.trim());
    } else {
      // Keep dotted numbers verbatim. Even consecutive numbers can be
      // ordinals or dates ("1. Halbjahr", "2. Mai"). Use 1) for a list.
      const title = line.trim().replace(/^(?:#{2,6}|[-*•]|\d+\))\s+/, '');
      if (title.length > 120) throw Error(t('Keep slide titles within 120 characters. Indent a line to add details.'));
      current = { title, chapter, details: [] };
      slides.push(current);
      chapter = '';
    }
  }
  if (chapter) throw Error(t('Add a slide under “') + chapter + '”.');
  if (!slides.length) throw Error(t('Paste at least one slide title.'));
  if (slides.length > 100) throw Error(t('Use up to 100 slides in one outline.'));
  return slides.map(({ title, details, chapter }, i) => {
    const length = Array.from(title).length;
    const size = Math.min(64, Math.floor((details.length ? 1540 : 1850) / length));
    const frame = newFrame({ w: 960, h: 540, title, generatedEyebrow: '',
      theme: ['aqua', 'white', 'amber'][i % 3],
      headings: { eyebrow: { y: 10 }, title: { y: details.length ? 20 : 32, size, width: 86 } } });
    if (details.length) {
      // Fit wrapped text as well as many short lines. Reject excess instead of truncating it.
      let fontSize = 32;
      while (fontSize >= 14 && details.reduce((lines, line) =>
        lines + Math.ceil(Array.from(line).length * fontSize / 800), 0) * fontSize * 1.25 > 208) fontSize--;
      if (fontSize < 14) throw Error((t('Split the details of slide') + ' ') + (i + 1) + (' ' + t('across more slides.')));
      frame.items.push(newItem('text', { text: details.join('\n'), x: 68, y: 278, w: 820, h: 216,
        fontSize, weight: 480, lineHeight: 1.2, color: '#26233e' }));
    }
    const stop = newStop({ type: 'frame', frameId: frame.id }, { automatic: true });
    return { title, chapter, frame, stop, nodes: [stop], headingRule: { mode: language } };
  });
}

// Keep authored sections intact. A section is one unit, and additional visits,
// camera views and reveals travel with their original neighbors without cloning.
function currentSource(deck, selected) {
  const entries = storyEntries(deck);
  if (entries.some(entry => entry.depth >= 12)) throw Error(t('Reduce the nesting in Storyboard before adding chapters.'));
  const available = new Map(deck.frames.filter(f => !f.free && (!selected.size || selected.has(f.id))).map(f => [f.id, f]));
  const rows = [], prefix = [];
  for (const node of deck.story) {
    const visits = node.type === 'section' ? storySteps({ story: [node] }) : [node];
    const stop = visits.find(s => s.target.type === 'frame' && available.has(s.target.frameId));
    if (stop) {
      const frame = available.get(stop.target.frameId);
      rows.push({ title: node.title || stop.title || frame.title || t('Untitled slide'), frame, stop, nodes: [] });
      for (const visit of visits) if (visit.target.type === 'frame') available.delete(visit.target.frameId);
    }
    (rows.at(-1)?.nodes ?? prefix).push(node);
  }
  for (const frame of available.values()) {
    const stop = newStop({ type: 'frame', frameId: frame.id }, { automatic: true });
    rows.push({ title: frame.title || t('Untitled slide'), frame, stop, nodes: [stop] });
  }
  if (!rows.length) throw Error(t('Add a slide or paste an outline first.'));
  const regions = storySteps(deck).filter(s => s.target.type === 'region');
  const fixed = new Set(regions.flatMap(s => viewForStop(deck, s).frameIds));
  for (const row of rows) {
    row.fixed = fixed.has(row.frame.id) || row.frame.items.some(item => item.locked) || row.nodes[0].type === 'section';
    row.pinned = row.fixed;
  }
  return { rows, prefix };
}

function overview(groups, offset, palette, zoom) {
  const frame = newFrame({ w: 960, h: 540, theme: 'violet', title: t('Chapters'), chapterOverview: true,
    headings: { title: { y: 8, size: 52 } } });
  if (palette) {
    frame.backdrop = {kind:'gradient',color:palette.dark,color2:palette.deep,angle:135,ink:'light'};
    frame.headings.title.color = '#ffffff';
  }
  const columns = Math.min(groups.length, 3);
  const width = (852 - (columns - 1) * 18) / columns;
  const height = groups.length > 3 ? 160 : 290;
  const top = zoom ? 166 : 144;
  if (zoom) {
    // Keep the topic map editable with the same native shapes as the slides.
    Object.assign(frame.headings.title, {x:6, y:6, width:88, size:46, align:'center'});
    const color = palette?.pop || '#ffda94', groupId = makeId('group');
    const first = 54 + width / 2;
    if (columns > 1) frame.items.push(newItem('line', {x:first, y:117, w:960 - first*2, h:3, color, groupId}));
    for (let i = 0; i < columns; i++) {
      const x = first + i * (width + 18);
      frame.items.push(
        newItem('line', {x:x-1.5, y:118, w:3, h:top-118, color, groupId}),
        newItem('circle', {x:x-6, y:112, w:12, h:12, color, groupId}));
    }
  }
  groups.forEach(({ title, rows }, i) => {
    const x = 54 + i % columns * (width + 18), y = top + Math.floor(i / columns) * (height + 18);
    const groupId = makeId('group'), jumpId = rows[0].stop.id;
    const link = { groupId, jumpId };
    const style = palette ? chapterTitleStyle(title,width - 40,height - 68) :
      { weight: 750, fontSize: Math.min(34, Math.floor(Math.sqrt((width - 40) * (height - 72) / (title.length * 1.55)))) };
    frame.items.push(newItem('shape', { x, y, w: width, h: height, color: palette ? (i % 2 ? palette.light : palette.tint) : colors[i], ...link }),
      newItem('text', { x: x + 20, y: y + 18, w: 52, h: 26, text: number(i + offset),
        fontSize: 17, color: '#363158', ...link }),
      // The jump marker must survive offline playback without a symbol font.
      newItem('arrow', { x: x + width - 42, y: y + 20, w: 24, h: 16, rotation: -45,
        color: '#201c44', ...link }),
      newItem('text', { x: x + 20, y: y + 56, w: width - 40, h: height - 68, text: title,
        color: '#201c44', ...style, ...link }));
  });
  return frame;
}

export function draftRows(slides) {
  return slides.map(({frame,stop,chapter,chapterMoves})=>({
    title:stop.title || frame.title,chapter,stop,frame,nodes:[stop],chapterMoves
  }));
}

// The AI draft player and the chapter dialog start with the same grouping.
export function prepareChapters(rows,style) {
  if (!rows.some(r => r.chapter != null && r.chapter !== '')) {
    const stride = Math.ceil(rows.length / Math.min(3, Math.ceil(rows.length / 3)));
    rows.forEach((row, i) => { if (i % stride === 0) row.chapter = shortName(row.title); });
  }
  rows.forEach((row, i) => {
    if (row.chapter === '') row.chapter = undefined;
    if (!i && row.chapter == null) row.chapter = shortName(row.title);
  });
  if (style === 'zoom' && rows.length > 1 && !rows.slice(1).some(row => row.chapter)) {
    const next = rows[Math.floor(rows.length/2)];
    next.chapter = shortName(next.title);
  }
  return rows;
}

// Calculate geometry and links against detached frames. The live deck remains
// untouched through every preview, including reflows of existing slides.
export function layoutChapters(deck, rows, mode, design) {
  const palette = design?.palette;
  const zoom = design?.presentationStyle === 'zoom';
  const linear = design?.presentationStyle === 'slides';
  mode = styleDesign(design?.presentationStyle, {arrangement:mode}).arrangement;
  const groups = [];
  for (const row of rows) {
    if (row.chapter != null) groups.push({ title: row.chapter.trim() || t('Untitled'), rows: [] });
    if (row.chapterMoves) {
      // Only a new draft supplies both alternatives. Leave visits in
      // existing stories unchanged, including manually edited camera paths.
      const transition = row.chapter != null ? row.chapterMoves.start : row.chapterMoves.inside;
      const stop = {...row.stop,transition};
      groups.at(-1).rows.push({...row,stop,nodes:[stop]});
    } else groups.at(-1).rows.push(row);
  }
  const moving = new Set(rows.filter(row => !row.pinned).map(row => row.frame.id));
  const obstacles = deck.frames.filter(frame => !moving.has(frame.id));
  for (const stop of storySteps(deck)) if (stop.target.type === 'region') obstacles.push(stop.target.rect);
  const bounds = boundsForFrames(obstacles);
  const left = obstacles.length ? bounds.x + bounds.w + 160 : 0;
  const columnWidth = Math.max(960, ...rows.map(r => r.frame.w));
  const dx = columnWidth + 130;
  const dy = Math.max(540, ...rows.map(r => r.frame.h)) + 130;
  const radial = mode === 'radial' && radialLayout(groups,{left,top:bounds.y,dx,dy});
  const branching = mode === 'map' || radial;
  const hubs = [], frames = [], edges = [];
  const connect = (a, b) => {
    if (!deck.connections.some(link => link.from === a.id && link.to === b.id))
      edges.push(newConnection(a.id, b.id, '', { color: '#8274ca', weight: 7 }));
  };
  let index = 0, previous;
  groups.forEach((group, i) => {
    if (!linear && i % 6 === 0) {
      const hub = overview(groups.slice(i, i + 6), i, palette, zoom);
      if (radial) Object.assign(hub,radial.hubs[hubs.length]);
      else {
        const slot = branching ? i + (Math.min(groups.length - i, 6) - 1) / 2 : index++;
        hub.x = left + slot * dx + (zoom ? (columnWidth - hub.w) / 2 : 0);
        hub.y = bounds.y;
      }
      if ((zoom || radial) && hubs.length) connect(hubs.at(-1),hub);
      hubs.push(hub);
      if (!branching) previous = hub;
    }
    group.rows.forEach((row, j) => {
      const frame = { ...row.frame };
      if (palette && frame.eyebrow !== group.title) {
        frame.eyebrow = group.title;
        const eyebrow = {...frame.headings.eyebrow, x:10, y:8, width:72, size:14};
        frame.headings = {...frame.headings, eyebrow};
      }
      if (radial && !row.pinned) Object.assign(frame,radial.frames[frames.length]);
      else if (!row.pinned) {
        frame.x = left + (mode === 'map' ? i : index) * dx;
        frame.y = bounds.y + dy * (mode === 'map' ? j + 1 : mode === 'row' ? 0 : (index % 2 ? .5 : -.5));
      }
      frames.push(frame);
      if (branching && !j) previous = hubs.at(-1);
      if (mode !== 'row') connect(previous, frame);
      previous = frame;
      index++;
    });
  });
  const extraStops = chapterCameraStops(groups,frames,design);
  const plan = { groups, hubs, frames, edges, mode, motion: design?.motion, ...(extraStops && {extraStops}) };
  plan.nodes = chapterNodes(plan);
  if (rows[0].headingRule) {
    // Number only the detached outline frames. Include the existing route
    // and the new overview stops when computing the user's preview.
    const positions = chapterPositions({
      frames: [...deck.frames, ...hubs, ...frames], story: [...deck.story, ...plan.nodes],
    });
    plan.positions = frames.map(frame => positions.get(frame.id));
    plan.positions.forEach(updateChapterHeading);
  }
  return plan;
}

function chapterNodes(plan) {
  const { groups, hubs } = plan;
  const story = [];
  groups.forEach(({ title, rows }, i) => {
    if (hubs.length && i % 6 === 0) {
      const hub = hubs[i / 6];
      const transition = plan.motion === 'None' ? {travel:'cut',duration:100} : undefined;
      story.push(newStop({ type: 'frame', frameId: hub.id }, { title: t('Chapters'), automatic: true, transition }));
    }
    const children = rows.flatMap(row => [...row.nodes, ...(plan.extraStops?.get(row.stop.id) || [])]);
    const rule = normalizeHeadingRule(rows[0].headingRule);
    story.push({ ...newSection(title), children, ...(rule && {headingRule: rule}) });
  });
  return story;
}

export function assembleChapters(deck, plan, prefix = deck.story, existing = false) {
  const { hubs, frames, edges } = plan;
  if ([...hubs, ...frames].some(frame => Math.max(Math.abs(frame.x), Math.abs(frame.y)) > 1e7))
    throw Error(t('The layout extends beyond the canvas. Move the slides closer to the center.'));
  const story = [...prefix, ...plan.nodes];
  const moved = new Map(frames.map(frame => [frame.id, frame]));
  const next = { ...deck, story, connections: [...deck.connections, ...edges],
    frames: existing ? [...deck.frames.map(f => moved.get(f.id) ?? f), ...hubs] : [...deck.frames, ...hubs, ...frames] };
  if (new Blob([JSON.stringify(next, null, 2)]).size > 25 * 1024 ** 2)
    throw Error(t('The project would be too large to reopen. Try fewer slides.'));
  return next;
}

const sample = `# The question
Who gets left behind?
  One in five commuters misses the last bus.
Where the gaps are
# The experiment
Two routes after midnight
  Friday and Saturday · six weeks
What riders told us
# Next steps
A decision for September`;

function sketch(target, { groups, hubs, frames, edges, positions }) {
  const all = [...hubs, ...frames];
  const bounds = boundsForFrames(all);
  const byId = new Map(all.map(f => [f.id, f]));
  const segments = edges.map(({ from, to }) => {
    const a = byId.get(from), b = byId.get(to);
    return `<line x1="${a.x + a.w / 2}" x2="${b.x + b.w / 2}" y1="${a.y + a.h / 2}"
      y2="${b.y + b.h / 2}" stroke="#9385d5" stroke-width="16"/>`;
  });
  const tile = ({ x, y, w, h }, fill, value, pinned) => `<rect x="${x}" y="${y}" width="${w}" height="${h}"
    fill="${fill}" rx="40" stroke="${pinned ? '#4332d5' : '#2c234333'}" stroke-width="${pinned ? 26 : 8}"/>` +
    (value ? `<text x="${x + w / 2}" y="${y + h / 2}" font-size="${Math.min(h * .48, w * .32)}"
      fill="#292449" text-anchor="middle" dominant-baseline="central" font-weight="680">${value}</text>` :
      `<path transform="translate(${x + w / 2} ${y + h / 2})" d="M-90 90L90 -90M-58 -90H90V58"
        fill="none" stroke="white" stroke-width="40"/>`);
  const tiles = hubs.map(hub => tile(hub, '#5545ed'));
  let n = 0;
  groups.forEach(({ rows }, i) => rows.forEach(row => {
    tiles.push(tile(frames[n], colors[i % 6], number(positions ? positions[n].number - 1 : n), row.pinned));
    n++;
  }));
  target.setAttribute('viewBox', [bounds.x - 56, bounds.y - 56, bounds.w + 112, bounds.h + 112].join(' '));
  target.innerHTML = segments.join('') + tiles.join('');
}

export function openChapters({ deck, fresh, slides, existing, selected, commit, skipped, icon, design }) {
  const dialog = document.createElement('dialog');
  dialog.id = 'chapters';
  dialog.className = 'utility-dialog';
  dialog.setAttribute('aria-labelledby', 'chapters-heading');
  dialog.innerHTML = `
    <header>${icon('topic')}<h2 id="chapters-heading">${t('Paste outline')}</h2>
      <button class="icon-button" id="chapters-close" aria-label="${t('Close')}">${icon('close')}</button></header>
    <div id="chapters-input">
      <label for="chapters-text">${t('Write one slide title per line. Indent details beneath it.')}</label>
      <p>${t('Start a chapter with # and a space, or group the slides in the next step.')}</p>
      <textarea id="chapters-text" rows="10" dir="auto" placeholder="# Opening&#10;The big idea&#10;  Why it matters"></textarea>
      <button class="secondary-button" id="chapters-example">${t('Try an example')}</button>
    </div>
    <div id="chapters-editor" hidden>
      <section>
        <h3>${t('Slides in order')}</h3>
        <p id="chapters-hint"></p>
        <div id="chapters-list"></div>
      </section>
      <section id="chapters-preview">
        <h3 id="chapters-style" hidden></h3>
        <fieldset><legend>${t('Canvas layout')}</legend>
          <label><input type="radio" name="arrangement" value="map" checked>${t('Map')}</label>
          <label><input type="radio" name="arrangement" value="radial">${t('Radial')}</label>
          <label><input type="radio" name="arrangement" value="row">${t('Row')}</label>
          <label><input type="radio" name="arrangement" value="timeline">${t('Timeline')}</label></fieldset>
        <svg role="img" aria-label="${t('Preview of slide positions')}" id="chapters-sketch"></svg>
        <p id="chapters-summary" role="status"></p>
        <p id="chapters-scope"></p>
      </section>
    </div>
    <p role="alert" id="chapters-error"></p>
    <footer><button class="secondary-button" id="chapters-back">${t('Cancel')}</button>
      <button class="primary-button" id="chapters-apply">${t('Preview chapters')}</button></footer>`;
  const el = key => dialog.querySelector('#chapters-' + key);
  const outline = !slides && !existing;
  const style = design?.presentationStyle;
  const list = el('list'), error = el('error'), apply = el('apply');
  let rows, plan, prefix = deck.story, lastText;
  if (existing) ({ rows, prefix } = currentSource(deck, selected));
  if (slides) rows = draftRows(slides);
  if (design) {
    const choice = [...dialog.querySelectorAll('input[name=arrangement]')].find(input => input.value === design.arrangement);
    if (choice) choice.checked = true;
    if (style === 'slides' || style === 'zoom') {
      dialog.querySelector('fieldset').hidden = true;
      el('style').hidden = false;
      el('style').textContent = style === 'slides' ? t('Full-screen slides') : t('Zoom map');
    }
  }

  function preview() {
    error.textContent = '';
    const mode = dialog.querySelector('fieldset input:checked').value;
    plan = layoutChapters(deck, rows, mode, design);
    sketch(el('sketch'), plan);
    const count = plan.groups.length;
    const caption = t(count === 1 ? '{0} chapter' : '{0} chapters',count) + ' · ' +
      t(rows.length === 1 ? '{0} slide' : '{0} slides',rows.length) + (plan.hubs.length ? ' · ' + plan.hubs.length +
      (plan.hubs.length === 1 ? (' ' + t('linked overview')) : (' ' + t('linked overviews'))) : '');
    const stops = plan.extraStops && [...plan.extraStops.values()].flat().length;
    el('summary').textContent = caption + (stops ? ' · ' + t(stops === 1 ? '{0} extra stop' : '{0} extra stops',stops) : '');
    el('sketch').setAttribute('aria-label', t('Preview of slide positions') + ' · ' + t(plan.mode[0].toUpperCase()+plan.mode.slice(1)) + ' · ' + caption);
    if (outline) {
      list.querySelectorAll('.chapter-slide').forEach((line, i) => {
        const { number, position, frame } = plan.positions[i];
        line.querySelector('small').textContent = t('Content {0} · Position {1}', number, position);
        line.querySelector('.chapter-line-heading').textContent = frame.eyebrow ?? t('No small heading');
      });
    }
    apply.disabled = rows.some(row => row.chapter != null &&
      (!row.chapter.trim() || outline && !normalizeHeadingRule(row.headingRule)));
  }

  function edit(focus = 0) {
    list.replaceChildren();
    let chapter = 0;
    rows.forEach((row, i) => {
      const starts = row.chapter != null;
      if (starts) {
        const head = document.createElement('div');
        head.className = 'chapter-name';
        head.innerHTML = `<span>${number(chapter)}</span><input aria-label="${t('Chapter {0} name', chapter + 1)}"
          dir="auto" maxlength="60" required placeholder="${t('Chapter name')}">`;
        head.firstChild.style.background = colors[chapter++ % 6];
        const name = head.querySelector('input');
        name.value = row.chapter;
        name.oninput = () => { row.chapter = name.value; preview(); };
        const block = document.createElement('div');
        block.append(head);
        if (outline) block.append(headingControls(row.headingRule, rule => {
          row.headingRule = rule;
          preview();
        }));
        list.append(block);
      }
      const line = document.createElement('div');
      line.className = 'chapter-slide';
      line.innerHTML = `<small>${number(i)}</small><span dir="auto"></span>`;
      line.querySelector('span').textContent = row.title;
      if (outline) {
        const heading = document.createElement('span');
        heading.className = 'chapter-line-heading';
        heading.dir = 'auto';
        line.prepend(heading);
        line.classList.add('chapter-line');
      }
      if (existing) {
        const pin = document.createElement('label');
        pin.innerHTML = '<input type="checkbox">' + t('Pin') + '';
        pin.title = row.fixed ? t('Locked content, an existing section or a camera region keeps this slide in place.') : t('Keep this slide in place');
        const checkbox = pin.firstChild;
        checkbox.checked = row.pinned;
        checkbox.disabled = row.fixed;
        checkbox.setAttribute('aria-label', (t('Pin slide') + ' ') + (i + 1));
        checkbox.onchange = () => { row.pinned = checkbox.checked; preview(); };
        line.append(pin);
      }
      if (i) {
        const action = document.createElement('button');
        action.textContent = starts ? t('Merge ↑') : t('Split');
        action.setAttribute('aria-label', (starts ? (t('Merge with previous at slide') + ' ') : (t('Split before slide') + ' ')) + (i + 1));
        action.onclick = () => {
          if (outline && !starts) row.headingRule = rows.slice(0, i).findLast(r => r.chapter != null).headingRule;
          row.chapter = starts ? undefined : shortName(row.title);
          edit(i);
        };
        line.append(action);
      }
      list.append(line);
    });
    preview();
    const row = list.querySelectorAll('.chapter-slide')[focus];
    const input = row.previousElementSibling.querySelector('.chapter-name input');
    (input ?? row.querySelector('button')).focus();
    input?.select();
  }

  function review() {
    if (outline && lastText !== el('text').value) {
      rows = outlineSource(el('text').value);
      lastText = el('text').value;
    }
    prepareChapters(rows,style);
    el('heading').textContent = t('Organize chapters');
    el('input').hidden = true;
    el('editor').hidden = false;
    el('hint').textContent = existing
      ? t('Pin slides to keep their positions. Existing sections stay together. Locked slides and camera regions stay in place.')
      : outline ? t('Content numbers count each slide once. Positions include overviews and all other stops.')
      : t('Rename a chapter, split before a slide or merge with the chapter above.');
    el('scope').textContent = (fresh ? t('Creates a new deck.') : existing ? t('Updates this deck in story order.') : t('Adds slides at the end of this deck.')) +
      (style === 'slides' ? (' ' + t('These slides play full-screen in the order shown.')) :
        (' ' + t('Select a card on the overview during playback to jump to a chapter.'))) +
      (design ? (' ' + t('Choose Back to design to change the presentation style.')) : '') +
      (skipped ? (' ' + t('PowerPoint skipped') + ' ') + skipped + (' ' + t('unsupported objects.')) : '');
    if (design) el('back').textContent = t('Back to design');
    if (outline) el('back').textContent = t('Edit outline');
    apply.textContent = fresh ? t('Create deck') : t('Apply chapters');
    edit();
  }

  el('example').onclick = () => {
    el('text').value = sample;
    el('text').oninput();
    el('text').focus();
  };
  el('text').oninput = () => { error.textContent = ''; el('example').hidden = !!el('text').value; };
  el('close').onclick = () => dialog.close();
  el('back').onclick = () => {
    if (!outline || el('editor').hidden) return dialog.close();
    el('editor').hidden = true;
    el('input').hidden = false;
    el('heading').textContent = t('Paste outline');
    el('back').textContent = t('Cancel');
    apply.textContent = t('Preview chapters');
    apply.disabled = false;
    error.textContent = '';
    el('text').focus();
  };
  dialog.querySelector('fieldset').onchange = preview;
  apply.onclick = async () => {
    try {
      if (el('editor').hidden) return review();
      const next = assembleChapters(deck, plan, prefix, existing);
      if (fresh && (outline || design)) next.title = plan.groups[0].title;
      apply.disabled = true;
      if (await commit(next, plan) === false) throw Error(t('Could not create the deck. Check local storage and try again.'));
      dialog.close('applied');
    } catch (reason) {
      error.textContent = reason.message;
      apply.disabled = false;
    }
  };
  dialog.onclose = () => {
    dialog.remove();
    design?.onClose?.(dialog.returnValue === 'applied');
  };
  dialog.addEventListener('keydown', event => event.stopPropagation());
  document.body.append(dialog);
  dialog.showModal();
  if (outline) el('text').focus();
  else review();
}
