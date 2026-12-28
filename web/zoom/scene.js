import { t } from '../i18n/index.js';
import { backdropInk, newItem, newStop } from '../core/model.js';
import { storyEntries, storySteps, viewForStop } from '../core/story.js';
import { objectsInStop } from '../core/animation.js';
import { adjustRuns, textMarkup } from '../canvas/richtext.js';
import { pictureSource } from '../canvas/linked-pictures.js';
import { overflows } from '../ui/checks.js';
import { preview } from '../ui/templates.js';
import { canEditArt, editArt } from './art-editor.js';

const clamp = (n, low, high) => Math.min(high, Math.max(low,n));
const icon = name => '<svg class="icon" aria-hidden="true"><use href="#i-' + name + '"/></svg>';
const position = (stop, item) => stop.poses?.find(p => p.itemId === item.id);
function move(stop, item, patch) {
  let pose = position(stop, item);
  if (!pose) {
    pose = {itemId:item.id};
    (stop.poses ??= []).push(pose);
  }
  Object.assign(pose, patch);
}

// The old view stays on the left. New objects start hidden on the map so
// that adding a larger context cannot obscure another visit to the same spot.
export function extendScene(deck, stop, art) {
  const {x,y,w,h} = viewForStop(deck, stop).rect;
  if (Math.max(w,h) > 50000) return;
  const entry = storyEntries(deck).find(e => e.node === stop);
  const target = {type:'region', fit:true, rect:{x:x-.12*w, y:y-.5*h, w:w*2, h:h*2}};
  const title = art.layerName || art.text;
  const next = newStop(target, {title, transition:{duration:2100, easing:'smooth', bend:0}});
  const layer = deck.frames[0];
  const previous = new Set(objectsInStop(deck, stop).map(({item}) => item.id));
  for (const {item} of objectsInStop(deck, next)) {
    if (item.type !== 'image') continue;
    const pose = position(stop,item);
    if (!previous.has(item.id)) move(next,item,{opacity:0});
    else if (pose) move(next,item,pose);
  }
  const size = Math.min(.68*w / art.w, 1.24*h / art.h);
  const image = newItem('image', {...art, x:x + w*1.41-art.w*size/2, y:y+h*.29-art.h*size/2,
    w:art.w*size, h:art.h*size, opacity:0});
  const label = newItem('text', {text:title, x:x+1.01*w, y:y+h, w:.80*w, h:.43*h, align:'center',
    fontSize:h*.14, lineHeight:1.12, fontFamily:'Georgia', opacity:0,
    color:deck.backdrop ? backdropInk(deck.backdrop) : '#23243a'});
  layer.items.push(image,label);
  move(next,image,{opacity:100});
  move(next,label,{opacity:100});
  entry.siblings.splice(entry.index+1, 0, next);
  return next;
}

export function editScenes({ deck, id, apply, pickArt, itemMarkup, renderConnections, renderFrame, notify }) {
  const draft = structuredClone(deck);
  let stops = storySteps(draft);
  let index = Math.max(0, stops.findIndex(s => s.id === id));
  let player, selected, touched = false;
  const dialog = document.createElement('dialog');
  dialog.className = 'iz-scene';
  dialog.id = 'zoom-scenes';
  dialog.setAttribute('aria-labelledby','zs-heading');
  dialog.innerHTML = `
    <header><div><h2 id="zs-heading">${t('Edit zoom scenes')}</h2>
      <p>${t('Change the text, choose a picture or preview the next camera move.')}</p></div>
      <button id="zs-close" class="iz-close" aria-label="${t('Cancel')}">${icon('close')}</button></header>
    <div class="zs-work">
      <section class="zs-left">
        <div class="tpl-screen"></div>
        <span id="zs-hint">${t('Drag the selected picture in the preview.')}</span>
        <div class="zs-nav">
          <button id="zs-prev" aria-label="${t('Previous stop')}">${icon('arrow-left')}</button>
          <select id="zs-index" aria-label="${t('Story stop')}"></select>
          <button id="zs-next" aria-label="${t('Next stop')}">${icon('arrow-right')}</button>
          <button id="zs-replay" title="${t('Replay transition')}" aria-label="${t('Replay transition')}">${icon('play')}</button>
        </div>
        <button id="zs-extend">${icon('infinity')}${t('Zoom out with another illustration')}</button>
        <small id="zs-limit" hidden>${t('This scene has reached the maximum view size.')}</small>
      </section>
      <section class="zs-right">
        <label>${t('Story stop')}<input id="zs-title" maxlength="160"></label>
        <div id="zs-texts"></div>
        <h3>${t('Illustrations')}</h3>
        <label class="zs-hidden"><input type="checkbox" id="zs-hidden"> ${t('Include hidden pictures')}</label>
        <div id="zs-art"></div>
        <div id="zs-tools">
          <strong id="zs-name"></strong>
          <div class="zs-buttons"><button id="zs-edit">${t('Edit illustration')}</button>
            <button id="zs-change">${t('Change illustration')}</button></div>
          <small>${t('Colors and replacements apply to all appearances of this object.')}</small>
          <h3>${t('Only at this stop')}</h3>
          <div id="zs-pose"></div>
        </div>
        <label>${t('Transition duration')}<input id="zs-duration" type="range" min="100" max="4000" step="10">
          <output id="zs-time"></output></label>
        <label>${t('Speaker notes')}<textarea id="zs-notes" maxlength="10000" rows="4"></textarea></label>
      </section>
    </div>
    <footer><button id="zs-cancel" class="secondary-button">${t('Cancel')}</button>
      <button id="zs-apply" class="primary-button">${t('Apply')}</button></footer>`;
  const el = key => dialog.querySelector('#zs-' + key);
  const screen = dialog.querySelector('.tpl-screen');
  const stop = () => stops[index];
  const update = () => { touched = true; };
  const display = () => {
    player?.close();
    player = preview(screen,draft,itemMarkup,renderConnections,renderFrame);
    player.show(index,false);
  };
  function editText(item, i) {
    const field = document.createElement('label');
    field.textContent = t('Text') + ' ' + (i+1);
    const input = document.createElement('textarea');
    input.rows = Math.min(5,Math.ceil(item.text.length/38) + 1);
    input.value = item.text;
    const original = item.fontSize || 24;
    input.oninput = () => {
      update();
      adjustRuns(item,input.value);
      item.text = input.value;
      const node = Array.from(screen.querySelectorAll('.item-text')).find(n => n.dataset.itemId === item.id);
      if (!node) return;
      node.innerHTML = textMarkup(item);
      let low = 6, high = original;
      node.style.fontSize = high + 'px';
      if (overflows(node)) {
        while (high - low > .1) {
          const size = (low + high) / 2;
          node.style.fontSize = size + 'px';
          if (overflows(node)) high = size;
          else low = size;
        }
        node.style.fontSize = low + 'px';
      }
      item.fontSize = parseFloat(node.style.fontSize);
    };
    field.append(input);
    el('texts').append(field);
  }
  // Use the very same transforms as presentation playback. Convert pixels
  // on the preview to the visit offset in canvas coordinates.
  let drag;
  const nodes = () => Array.from(screen.querySelectorAll('.item-image'));
  function highlight(item) {
    for (const node of nodes()) node.classList.toggle('zs-highlight',node.dataset.itemId === item?.id);
  }
  screen.onpointerdown = e => {
    if (!selected || e.button !== 0 || drag) return;
    const pose = position(stop(),selected);
    const stage = screen.querySelector('.tpl-stage');
    const scale = new DOMMatrixReadOnly(getComputedStyle(stage).transform).a;
    if (!(scale > 0)) return;
    screen.setPointerCapture(e.pointerId);
    drag = {id:e.pointerId,x:e.clientX,y:e.clientY, dx:pose?.dx || 0,dy:pose?.dy || 0,scale};
    highlight(selected);
  };
  screen.onpointermove = e => {
    if (!drag || drag.id !== e.pointerId) return;
    const patch = {};
    for (const [key, distance] of [['dx',e.clientX-drag.x],['dy',e.clientY-drag.y]]) {
      const field = el(key);
      field.value = Math.round(drag[key]+distance/drag.scale);
      field.nextElementSibling.textContent = field.value;
      patch[key] = Number(field.value);
    }
    move(stop(),selected,patch);
    update();
    player.show(index,false);
  };
  screen.onlostpointercapture = () => {drag = undefined; highlight();};
  function controls(item) {
    selected = item;
    el('tools').hidden = el('hint').hidden = !item;
    screen.classList.toggle('zs-draggable',!!item);
    if (!item) return;
    for (const card of el('art').children) card.setAttribute('aria-pressed',String(card.dataset.id === item.id));
    el('name').textContent = item.layerName || item.text || t('Image');
    el('edit').hidden = !canEditArt(item);
    const pose = position(stop(),item);
    const rect = viewForStop(draft,stop()).rect;
    el('pose').replaceChildren();
    for (const [key,label,base,span] of [
      ['dx','X',0,rect.w], ['dy','Y',0,rect.h], ['scale',t('Size'),100], ['rotation',t('Rotation (°)'),0],
      ['opacity',t('Opacity (%)'),item.opacity ?? 100],
    ]) {
      const field = document.createElement('label');
      field.textContent = label;
      const input = document.createElement('input');
      input.id = 'zs-'+key;
      input.type = 'range';
      const value = pose?.[key] ?? base;
      const edge = Math.max(Math.round(span || 0), Math.abs(value));
      const [min,max] = span ? [-edge,edge] : key === 'scale' ? [1,Math.max(value,300)] :
        key === 'rotation' ? [-360,360] : [0,100];
      input.min = min;
      input.max = max;
      input.value = value;
      const output = document.createElement('output');
      output.textContent = value;
      input.oninput = () => {
        update();
        move(stop(),item,{[key]:Number(input.value)});
        output.textContent = input.value;
        player.show(index,false);
      };
      field.append(input,output);
      el('pose').append(field);
    }
  }
  function fill(keep) {
    const active = stop();
    el('index').replaceChildren(...stops.map((s,i) => new Option((i+1)+' / '+stops.length+' · '+s.title,String(i))));
    el('index').value = index;
    el('prev').disabled = el('replay').disabled = !index;
    el('next').disabled = index === stops.length-1;
    const {w,h} = viewForStop(draft,active).rect;
    el('limit').hidden = !(el('extend').disabled = Math.max(w,h)>50000);
    el('notes').value = active.notes;
    el('title').value = active.title;
    el('duration').value = active.transition.duration;
    el('time').textContent = active.transition.duration + ' ms';
    el('texts').replaceChildren();
    el('art').replaceChildren();
    const items = objectsInStop(draft,active).map(({item}) => item).filter(item =>
      !item.locked && (item === keep || (position(active,item)?.opacity ?? item.opacity ?? 100) > 0 ||
        (item.type === 'image' && el('hidden').checked)));
    items.filter(item => item.type === 'text').forEach(editText);
    // Give the subject priority over full-canvas glows and little accents.
    const score = item => {
      const area = item.w*item.h/(w*h);
      const alpha = position(active,item)?.opacity ?? item.opacity ?? 100;
      return alpha * (area > .92 ? .02 : area);
    };
    const pictures = items.filter(item => item.type === 'image').sort((a,b) => score(b)-score(a));
    for (const item of pictures) {
      const button = document.createElement('button');
      button.dataset.id = item.id;
      const img = document.createElement('img');
      img.alt = '';
      const src = pictureSource(item.src);
      if (src) img.src = src;
      button.title = item.layerName || item.text || t('Image');
      button.setAttribute('aria-label',button.title);
      button.append(img);
      button.onpointerenter = () => highlight(item);
      button.onpointerleave = () => highlight();
      button.onclick = () => controls(item);
      el('art').append(button);
    }
    const plus = document.createElement('button');
    plus.id = 'zs-add';
    plus.innerHTML = icon('plus');
    plus.title = t('Add a picture to this stop only');
    plus.setAttribute('aria-label',plus.title);
    plus.onclick = async () => {
      const art = await pickArt();
      if (!art || !dialog.open) return;
      const rect = viewForStop(draft,active).rect;
      const scale = Math.min(rect.w*.36/art.w,rect.h*.5/art.h);
      const item = newItem('image',{...art, x:rect.x+(rect.w-art.w*scale)/2, y:rect.y+(rect.h-art.h*scale)/2,
        w:art.w*scale,h:art.h*scale,opacity:0});
      draft.frames[0].items.push(item);
      move(active,item,{opacity:100});
      update(); display(); fill(item);
    };
    el('art').append(plus);
    controls(keep || pictures[0]);
  }
  el('hidden').onchange = () => fill();
  const go = (to, keep) => {
    index = clamp(to,0,stops.length-1);
    fill(keep);
    dialog.querySelector('.zs-right').scrollTop = 0;
    player.show(index);
  };
  el('edit').onclick = () => editArt({item:selected, notify, apply: patch => {
    Object.assign(selected,patch);
    update(); display(); fill(selected);
  }});
  el('change').onclick = async () => {
    const art = await pickArt('replace');
    if (!art || !dialog.open) return;
    const {src,text,layerName} = art;
    Object.assign(selected,{src,text,layerName});
    update(); display(); fill(selected);
  };
  el('extend').onclick = async () => {
    const art = await pickArt();
    if (!art || !dialog.open) return;
    const next = extendScene(draft,stop(),art);
    if (!next) return;
    stops = storySteps(draft);
    update(); display(); go(stops.indexOf(next),draft.frames[0].items.at(-2));
  };
  el('index').onchange = e => go(Number(e.target.value));
  el('next').onclick = () => go(index+1);
  el('prev').onclick = () => go(index-1);
  el('replay').onclick = () => {
    player.show(index-1,false);
    player.show(index);
  };
  el('notes').oninput = e => {update(); stop().notes = e.target.value;};
  el('title').oninput = e => {
    update();
    stop().title = e.target.value;
    el('index').options[index].textContent = (index+1)+' / '+stops.length+' · '+stop().title;
  };
  el('duration').oninput = e => {
    update();
    stop().transition.duration = Number(e.target.value);
    el('time').textContent = e.target.value+' ms';
  };
  el('apply').onclick = () => {
    if (touched) apply(draft,stop().id);
    dialog.close();
  };
  el('close').onclick = el('cancel').onclick = () => dialog.close();
  dialog.onkeydown = e => e.stopPropagation();
  dialog.onclose = () => { player?.close(); dialog.remove(); };
  document.body.append(dialog);
  dialog.showModal();
  display();
  fill();
}
