import { t } from '../i18n/index.js';
import { readPhoto } from '../canvas/photo-source.js';
import { preview } from '../ui/templates.js';
import { buildZoomDeck, zoomStyles } from './builder-deck.js';
import { zoomRecipes } from './recipes.js';

function draft(art) {
  const first = art?.layerName || art?.text || '';
  const options = {index:0, factor:1.65, duration:2100, style:0};
  if (art) return {...options, title:'', stops:[{art, title:first.slice(0, 60)}]};

  const source = zoomRecipes.find(recipe => recipe.id === '08').make().frames[0].items;
  const station = (id, title, text, notes) => ({art:source.find(item => item.id === id), title, text, notes});
  return {...options, title:t('The journey of a coffee bean'), stops:[
    station('a08-11', t('Where does coffee grow?'), '',
      t('Before roasting, coffee beans are green. What kind of plant produces them?')),
    station('a08-16', t('A seed inside a fruit'),
      t('Two seeds usually grow inside each coffee cherry. We call these seeds coffee beans.'),
      t('Pickers return to the same plant several times because the fruit ripens at different times.')),
    station('a08-25', t('Across the ocean'),
      t('After drying, green coffee often travels by ship to a roastery.'),
      t('A single container can carry the harvests of many small farms.')),
    station('a08-26', t('Into your cup'),
      t('Roasting turns the seeds brown and develops the aroma you recognise in your morning coffee.'),
      t('Think about the last cup you drank. Can you trace it back to the farm?')),
  ]};
}

const icon = name => '<svg class="icon" aria-hidden="true"><use href="#i-' + name + '"/></svg>';
const action = (id, symbol, label) =>
  `<button id="zb-${id}" title="${label}" aria-label="${label}">${icon(symbol)}</button>`;

function controls() {
  const names = [t('Ember'), t('Lagoon'), t('Twilight'), t('Parchment')];
  return `<header>
    <h2 id="zb-heading">${icon('orbit')} Infinite Zoom</h2>
    <div class="zb-modes">
      <button id="zb-example">${t('Example')}</button>
      <button id="zb-own">${t('My story')}</button>
    </div>
    ${action('close', 'close', t('Close'))}
  </header>
  <div class="zb-layout">
    <section class="zb-stage">
      <div class="tpl-screen"></div>
      <div class="zb-playback">
        ${action('prev', 'arrow-left', t('Previous stop'))}
        <output id="zb-position"></output>
        ${action('next', 'arrow-right', t('Next stop'))}
        <button id="zb-play"></button>
        <span id="zb-ratio"></span>
      </div>
      <div class="zb-rail">
        <div id="zb-list" role="group" aria-label="${t('Stops')}"></div>
        <div class="zb-additions">
          <button id="zb-add">${icon('plus')}${t('Add stop')}</button>
          <button id="zb-add-file" title="${t('Add a stop with a local picture')}">${icon('upload')}${t('Add image')}</button>
        </div>
      </div>
      <p class="zb-hint" id="zb-hint"></p>
    </section>
    <section class="zb-stop">
      <div class="zb-row">
        <h3 id="zb-label"></h3>
        ${action('earlier', 'arrow-left', t('Move earlier'))}
        ${action('later', 'arrow-right', t('Move later'))}
        ${action('remove', 'trash', t('Remove stop'))}
      </div>
      <label>${t('Heading')}<input id="zb-title" maxlength="60" dir="auto"></label>
      <label>${t('Text')}<textarea id="zb-copy" rows="3" maxlength="200" dir="auto"></textarea></label>
      <details>
        <summary>${t('Speaker notes')}</summary>
        <textarea id="zb-notes" maxlength="10000" rows="3" aria-label="${t('Speaker notes')}" dir="auto"></textarea>
      </details>
      <div class="zb-picture">
        <button id="zb-swap">${icon('image')}${t('Change illustration')}</button>
        ${action('upload', 'upload', t('Choose a local picture'))}
        <input hidden type="file" id="zb-file" accept="image/png,image/jpeg,image/webp">
      </div>
      <div class="zb-pair">
        <label>${t('Picture position')}<select id="zb-side">
          <option value="auto">${t('Automatic')}</option>
          <option value="left">${t('Left')}</option>
          <option value="right">${t('Right')}</option>
        </select></label>
        <label>${t('Picture size')}<input id="zb-size" type="range" min="55" max="115"></label>
      </div>
      <div class="zb-row zb-styles" role="group" aria-label="${t('Color style')}">
        <h3>${t('Color style')}</h3>
        ${zoomStyles.map(({paper, accent}, i) =>
          `<button data-theme="${i}" style="--paper:${paper};--tint:${accent}" title="${names[i]}" aria-label="${names[i]}"></button>`
        ).join('')}
      </div>
      <div class="zb-pair">
        <label>${t('Zoom distance')}<select id="zb-factor">
          <option value="1.45">${t('Short')}</option>
          <option value="1.65">${t('Medium')}</option>
          <option value="2">${t('Wide')}</option>
        </select></label>
        <label>${t('Transition')}<select id="zb-duration">
          <option value="1200">${t('Quick')}</option>
          <option value="2100">${t('Smooth')}</option>
          <option value="3000">${t('Slow')}</option>
        </select></label>
      </div>
    </section>
  </div>
  <div id="zb-message" role="alert" hidden></div>
  <footer>
    <label>${t('Project name')} <input id="zb-project" maxlength="120" dir="auto" placeholder="Infinite Zoom"></label>
    <button id="zb-create">${t('Create project')} ${icon('arrow-right')}</button>
  </footer>`;
}

// Keep the wizard detached from the user's open deck. Only the final button
// hands off to Orbit's ordinary new-project and storage confirmation flow.
export function openZoomBuilder({createProject, pickArt, notify, initial, itemMarkup}) {
  if (document.getElementById('zoom-builder')) return;
  const dialog = document.createElement('dialog');
  dialog.className = 'utility-dialog';
  dialog.id = 'zoom-builder';
  dialog.setAttribute('aria-labelledby', 'zb-heading');
  dialog.innerHTML = controls();
  document.body.append(dialog);

  const get = name => dialog.querySelector('#zb-' + name);
  const scene = dialog.querySelector('.tpl-screen');
  const styles = dialog.querySelectorAll('.zb-styles button');
  const example = draft();
  let own = initial && draft(initial);
  let model = own || example;
  let player, deck, timer, refresh, uploadMode;
  const current = () => model.stops[model.index];
  const click = (id, fn) => { get(id).onclick = fn; };
  const error = value => {
    get('message').hidden = !value;
    get('message').textContent = value;
  };

  function updatePreview() {
    cancelAnimationFrame(refresh);
    refresh = undefined;
    player?.close();
    deck = buildZoomDeck(model);
    player = preview(scene, deck, itemMarkup);
    player.show(model.index, false);
    const breadth = stop => stop.target.rect.w;
    const ratio = breadth(deck.story.at(-1)) / breadth(deck.story[0]);
    get('ratio').textContent = t('{0}× wider', Number(ratio.toFixed(1)).toLocaleString(document.documentElement.lang || undefined));
  }
  function stopPlaying() {
    clearTimeout(timer);
    timer = undefined;
    get('play').innerHTML = icon('play') + t('Preview');
  }
  function edit() {
    stopPlaying();
    if (!refresh) refresh = requestAnimationFrame(updatePreview);
  }

  function show(index, animate = true) {
    model.index = index;
    if (refresh) updatePreview();
    else player.show(index, animate);
    const list = get('list'), stop = current();
    for (const [j, card] of Array.from(list.children).entries()) {
      card.setAttribute('aria-pressed', String(index === j));
    }
    const card = list.children[index];
    if (card.offsetLeft < list.scrollLeft || card.offsetLeft + card.offsetWidth > list.scrollLeft + list.clientWidth) {
      list.scrollLeft = card.offsetLeft - (list.clientWidth - card.offsetWidth) / 2;
    }
    get('label').textContent = t('Stop {0}', index + 1);
    get('position').textContent = (index + 1) + ' / ' + model.stops.length;
    get('prev').disabled = get('earlier').disabled = index === 0;
    get('next').disabled = get('later').disabled = index === model.stops.length - 1;
    get('remove').disabled = get('play').disabled = model.stops.length < 2;
    get('title').value = stop.title;
    get('copy').value = stop.text || '';
    get('notes').value = stop.notes || '';
    get('side').value = stop.side || 'auto';
    get('size').value = stop.size ?? 100;
    get('size').setAttribute('aria-valuetext', get('size').value + '%');
  }

  function render() {
    stopPlaying();
    error('');
    const list = get('list');
    list.replaceChildren();
    for (const [j, stop] of model.stops.entries()) {
      const card = document.createElement('button');
      const img = document.createElement('img');
      img.alt = '';
      img.src = stop.art.src;
      const number = document.createElement('span');
      number.textContent = j + 1;
      card.style.backgroundColor = zoomStyles[model.style].paper;
      card.append(img, number);
      card.title = stop.title || stop.art.layerName || t('Stop {0}', j + 1);
      card.setAttribute('aria-label', t('Stop {0}', j + 1) + ' · ' + card.title);
      card.onclick = () => { stopPlaying(); show(j); };
      list.append(card);
    }
    get('project').value = model.title;
    get('duration').value = model.duration;
    get('factor').value = model.factor;
    styles.forEach((button, i) => button.setAttribute('aria-pressed', String(i === model.style)));
    get('own').setAttribute('aria-pressed', String(model === own));
    get('example').setAttribute('aria-pressed', String(model === example));
    get('hint').textContent = model.stops.length === 1 ?
      t('Add a second picture to zoom out from the first detail.') :
      t('Start with a detail. Each new stop widens the view and keeps the earlier pictures in place.');
    updatePreview();
    show(model.index, false);
  }

  function move(delta) {
    const {stops, index} = model;
    const [stop] = stops.splice(index, 1);
    model.index += delta;
    stops.splice(model.index, 0, stop);
    render();
  }
  click('earlier', () => move(-1));
  click('later', () => move(1));
  click('remove', () => {
    model.stops.splice(model.index, 1);
    model.index = Math.min(model.index, model.stops.length - 1);
    render();
  });
  click('prev', () => { stopPlaying(); show(model.index - 1); });
  click('next', () => { stopPlaying(); show(model.index + 1); });
  click('play', () => {
    if (timer) return stopPlaying();
    show(0, false);
    get('play').innerHTML = icon('hand') + t('Pause');
    function next() {
      show(model.index + 1);
      if (model.index === model.stops.length - 1) return stopPlaying();
      timer = setTimeout(next, model.duration + 1400);
    }
    timer = setTimeout(next, 1200);
  });

  async function run(action) {
    if (dialog.hasAttribute('aria-busy')) return;
    stopPlaying();
    error('');
    dialog.setAttribute('aria-busy', 'true');
    try { await action(); }
    catch (ex) { error(ex.message || t('Could not create this deck.')); }
    finally { dialog.removeAttribute('aria-busy'); }
  }
  async function choose(mode, read = pickArt) {
    await run(async () => {
      const art = await read();
      if (!art) return;
      if (mode === 'new') {
        own = draft(art);
        model = own;
      } else if (mode === 'replace') {
        const stop = current();
        if (stop.title === stop.art.layerName?.slice(0, 60)) stop.title = art.layerName?.slice(0, 60) || '';
        stop.art = art;
      } else {
        const title = art.layerName || art.text || '';
        model.stops.push({art, title:title.slice(0, 60)});
        model.index = model.stops.length - 1;
      }
      render();
    });
  }
  click('example', () => { model = example; render(); });
  click('own', () => {
    if (!own) return choose('new');
    model = own;
    render();
  });
  click('add', () => choose('add'));
  click('swap', () => choose('replace'));
  function chooseFile(mode) {
    stopPlaying();
    uploadMode = mode;
    get('file').click();
  }
  click('upload', () => chooseFile('replace'));
  click('add-file', () => chooseFile('add'));
  get('file').onchange = () => {
    const file = get('file').files[0];
    if (!file) return;
    get('file').value = '';
    choose(uploadMode, async () => ({ ...await readPhoto(file, {preserveAlpha:true, maxEdge:1600}),
      type:'image', layerName:file.name.replace(/\.[^.]+$/, ''), text:file.name }));
  };

  get('project').oninput = event => { model.title = event.target.value; };
  dialog.querySelector('.zb-stop').onfocusin = stopPlaying;
  get('notes').oninput = event => { current().notes = event.target.value; };
  for (const [id, key] of [['title','title'], ['copy','text'], ['side','side'], ['size','size']]) {
    get(id).oninput = event => {
      const value = event.target.value;
      current()[key] = key === 'size' ? Number(value) : value;
      if (key === 'size') get('size').setAttribute('aria-valuetext', value + '%');
      if (key === 'title') {
        const card = get('list').children[model.index];
        card.title = value || current().art.layerName || '';
        card.setAttribute('aria-label', t('Stop {0}', model.index + 1) + ' · ' + card.title);
      }
      edit();
    };
  }
  for (const key of ['factor', 'duration']) {
    get(key).onchange = event => { model[key] = Number(event.target.value); edit(); };
  }
  for (const [i, button] of styles.entries()) {
    button.onclick = () => { model.style = i; render(); };
  }

  click('create', () => run(async () => {
    const project = buildZoomDeck(model);
    if (await createProject(project) === false) return;
    dialog.close();
    notify(t('Created') + ' ' + project.title);
  }));
  click('close', () => dialog.close());
  dialog.onkeydown = event => {
    event.stopPropagation();
    if (event.target.closest('input,textarea,select')) return;
    if (['ArrowLeft', 'ArrowRight'].includes(event.key)) {
      event.preventDefault();
      stopPlaying();
      const direction = event.key === 'ArrowLeft' ? -1 : 1;
      const index = Math.max(0, Math.min(model.stops.length - 1, model.index + direction));
      show(index);
      if (get('list').contains(event.target)) get('list').children[index].focus();
    }
  };
  dialog.oncancel = event => { if (dialog.hasAttribute('aria-busy')) event.preventDefault(); };
  dialog.onclose = () => {
    stopPlaying();
    cancelAnimationFrame(refresh);
    player?.close();
    dialog.remove();
  };
  dialog.showModal();
  render();
}
