import { t } from '../i18n/index.js';
import { storySteps } from '../core/story.js';
import { isPositionItem, phraseMatches, phrasePattern } from '../core/replace.js';

// Commands reuse the current editor actions so the static and standalone editors
// expose only the tools already available in their own menus.
const commands = [
  ['menu-ai','Orbit AI','spark','generate draft slides presentation rewrite shorten talk Ask Orbit OpenAI ChatGPT OpenRouter custom provider Ollama LM Studio private on device Qwen Gemini'],
  ['menu-design','Design offline','palette','paste outline slides style Gliederung einfügen Entwurf'],
  ['add-text','Text','text','write type label','T'],
  ['add-frame','Frame','frame','slide page','F'],
  ['shapes-tool','Shapes','shape','gallery polygon star triangle','S'],
  ['illustrations','Illustrations','layers','graphics icons gallery library diagram Motive Schaubild Bibliothek Grafik Symbole'],
  ['infinite-zoom','Infinite Zoom','infinity','camera templates zoom story Vorlagen Zoomreise Kamera'],
  ['story-scenes','Edit zoom scenes','infinity','scene texts zoom Reise ändern Motiv'],
  ['add-image','Image','image','photo picture upload'],
  ['draw-tool','Draw','draw','pen marker highlighter freehand sketch Apple Pencil handwriting stylus pressure lasso eraser','D'],
  ['chart-tool','Chart','chart','table graph bars donut data'],
  ['media-tool','Video, audio or PDF','media','clip music sound slides'],
  ['topics-tool','Topic or subtopic','topic','mind map'],
  ['add-arrow','Arrow','arrow-right','shape direction'],
  ['add-shape','Rectangle','shape','box square'],
  ['circle','Circle','shape','round ellipse'],
  ['line','Line','shape','stroke'],
  ['connect-tool','Connect frames','route','arrow bend link relation'],
  ['group-tool','Zoom out to several frames','fit','wide view overview relation'],
  ['draw-view','Draw a camera view','frame','region zoom'],
  ['add-stop','Add story stop','plus','target camera visit'],
  ['view-storyboard','Storyboard','template','rearrange repeat preview reorder sequence','B'],
  ['path-tool','Build a camera path','route','travel sequence'],
  ['animation-tab','Animate','play','fade timing reveal motion draw path'],
  ['edit-photo','Crop, shape and color','image','picture filter mask replace'],
  ['edit-headings','Move and style headings','text','title subtitle font'],
  ['frame-background','Frame background','palette','color gradient photo'],
  ['canvas-background','Canvas background','palette','color gradient photo'],
  ['deck-styles','Deck styles','palette','theme palette fonts'],
  ['templates','Templates','template','starter examples designs'],
  ['collection','My collection','folder','saved reusable assets'],
  ['open-layers','Layers','layers','select reorder rename lock','L'],
  ['free-canvas','Free canvas','orbit','canvas objects'],
  ['fit','Fit canvas','fit','zoom reset','0'],
  ['open-checks','Check presentation','check','audit broken issues offline'],
  ['menu-replace','Find and replace','search','search replace text number Suchen Ersetzen Zahlen'],
  ['manage-sections','Assign stops to sections','folder','sections assign group Kapitel Abschnitte Stationen zuweisen'],
  ['present','Present','play','rehearse play slideshow','P'],
  ['open-export','Export','download','video webm movie powerpoint pptx pdf png html slides'],
  ['export-deck','Save editable file','download','export .orbit json backup'],
  ['import-deck','Import Orbit file','upload','.orbit json open'],
  ['import-pptx','Insert PowerPoint slides','upload','import pptx'],
  ['open-library','Deck library','folder','open projects'],
  ['history-open','Version history','undo','restore checkpoint'],
  ['show-shortcuts','Keyboard shortcuts','keyboard','hotkeys'],
  ['open-feature-map','Feature map','topic','features featuremap overview functions tools Funktionsübersicht Funktionen Funktionskarte'],
  ['open-help','Help','help','guide how tutorial'],
];

const fold = text => text.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
const byId = id => document.getElementById(id);

export function openFinder({ deck, icon, insert, visit, title, labels, replace }) {
  const dialog = document.createElement('dialog');
  dialog.className = 'utility-dialog';
  dialog.id = 'finder';
  dialog.setAttribute('aria-label',t('Find tools and content'));
  dialog.innerHTML = `
    <div class="editor-search-input">${icon('search')}
      <input id="editor-search-query" type="text" autocomplete="off" spellcheck="false" autofocus
        placeholder="${t('Find tools and content')}" aria-label="${t('Find tools and content')}"
        role="combobox" aria-autocomplete="list" aria-haspopup="listbox" aria-controls="editor-search-list" aria-expanded="true">
      <button id="finder-replace" aria-haspopup="dialog">${t('Replace')}</button>
      <button class="icon-button" aria-label="${t('Close')}">${icon('close')}</button>
    </div>
    <div class="editor-search-filters" role="group" aria-label="${t('Search in')}">
      <button aria-pressed="true">${t('All')}</button><button aria-pressed="false">${t('Tools')}</button><button aria-pressed="false">${t('This deck')}</button>
      <span role="status" id="editor-search-count"></span>
    </div>
    <div id="editor-search-list" role="listbox" aria-label="${t('Results')}"></div>
    <div class="editor-search-footer">${t('↑ ↓ to browse · Enter to choose · Esc to close')}</div>`;
  const entries = [];
  function add(name, group, symbol, hint, run, keywords='', key='', fields) {
    const value = name.trim() || group;
    entries.push({name:value, group, symbol, hint, run, key, start:fold(value),
      fields:fields?.filter(Boolean).map(fold), words:fold(group+' '+value+' '+hint+' '+keywords)});
  }
  for (const [id,name,symbol,keywords,key] of commands) {
    const direct = id==='circle' || id==='line';
    const button = byId(direct ? 'add-shape' : id);
    if (!button || button.hidden || button.disabled) continue;
    // Index the actual translated control, including labels in closed menus.
    // Circle and line share the rectangle button only for availability.
    const aliases = [name, keywords];
    if (!direct) aliases.push(button.textContent, button.title, button.getAttribute('aria-label'), button.dataset.touchLabel);
    if (id === 'add-frame') aliases.push(t('Slide'));
    add(t(name),t('Tool'),symbol,'',()=>direct ? insert(id) : byId(id)?.click(),aliases.join(' '),key);
  }
  for (const frame of deck.frames) {
    const name = frame.free ? t('Free canvas') : (frame.title || t('Untitled frame'));
    if (!frame.free) add(name,t('Frame'),'frame',frame.subtitle || frame.eyebrow || '',()=>visit({frame}), '', '',
      [frame.title,frame.subtitle,frame.eyebrow !== frame.generatedEyebrow && frame.eyebrow]);
    for (const item of frame.items) {
      if (item.groupId?.startsWith('chart-') && !/^plot-(?:title|label|heading|series|value)/.test(item.id)) continue;
      if (isPositionItem(frame, item)) continue;
      const type = t(labels[item.type]) || t('Object');
      const hint = item.layerName && item.text ? name+' · '+item.layerName : name;
      add(item.text || item.layerName || type, type, item.type==='text' ? 'text' : 'layers',
        hint,()=>visit({frame,item}), '', '', [item.text,item.layerName,type]);
    }
  }
  storySteps(deck).forEach((stop,i)=>{
    const label = title(stop);
    const hint = t('Stop') + ' ' + (i+1);
    add(label,t('Stop'),'route',hint,()=>visit({stop}), '', '', [label]);
  });

  document.body.append(dialog);
  const input = byId('editor-search-query'), list = byId('editor-search-list');
  const filters = [...dialog.querySelectorAll('.editor-search-filters button')];
  let filter = 0, index = -1, results = [], shown = 0;
  function showMore() {
    const fragment = document.createDocumentFragment();
    const limit = Math.min(results.length,shown+40);
    for (;shown<limit;shown++) {
      const result = results[shown];
      const row = document.createElement('div');
      row.setAttribute('role','option');
      row.setAttribute('aria-selected','false');
      row.id = 'editor-search-item-'+shown;
      row.dataset.index = shown;
      row.innerHTML = icon(result.symbol) + '<span><strong></strong><small></small></span><kbd></kbd>';
      row.querySelector('strong').textContent = result.name.slice(0,200);
      row.querySelector('small').textContent = result.hint.slice(0,120);
      row.querySelector('kbd').textContent = result.key || (result.group===t('Tool')?'':result.group);
      fragment.append(row);
    }
    list.append(fragment);
  }
  function select(next, scroll=true) {
    if (!results.length) return;
    index = Math.max(0,Math.min(next,results.length-1));
    while (index >= shown) showMore();
    const row = list.children[index];
    list.querySelector('[aria-selected=true]')?.setAttribute('aria-selected','false');
    row.setAttribute('aria-selected','true');
    input.setAttribute('aria-activedescendant',row.id);
    if (scroll) row.scrollIntoView({block:'nearest'});
  }
  function render() {
    const query = fold(input.value.trim());
    const words = query.split(/\s+/u);
    const pattern = phrasePattern(query);
    // Keep multi-keyword aliases for commands. Project content matches one
    // phrase in a single authored field, never an adjacent title or stop index.
    results = entries.filter(entry => {
      if (filter && (entry.group===t('Tool')) !== (filter===1)) return false;
      if (!query) return true;
      if (!entry.fields) return words.every(word=>entry.words.includes(word));
      // An explicit "Stop 53" still jumps there. A bare 53 only finds content.
      if (entry.group === t('Stop') && query === fold(entry.hint)) return true;
      return entry.fields.some(text => !phraseMatches(text, pattern).next().done);
    });
    if (query) {
      const rank = entry => entry.start===query ? 0 : entry.start.startsWith(query) ? 1 :
        entry.start.includes(query) ? 2 : 3;
      results.sort((a,b)=>rank(a)-rank(b));
    }
    shown = 0;
    list.replaceChildren();
    byId('editor-search-count').textContent = t(results.length === 1 ? '{0} result' : '{0} results', results.length);
    input.removeAttribute('aria-activedescendant');
    if (results.length) {
      showMore();
      list.scrollTop = 0;
      select(0,false);
    } else {
      const help = document.createElement('p');
      help.textContent = t('No results. Try a tool, a frame title or a word on the canvas.');
      list.append(help);
    }
  }
  function choose(i) {
    const entry = results[i];
    if (!entry) return;
    dialog.close();
    dialog.remove();
    entry.run();
  }
  for (const [i,button] of filters.entries()) button.onclick = () => {
    filter = i;
    filters.forEach((b,j)=>b.setAttribute('aria-pressed',String(j===i)));
    render();
    input.focus();
  };
  input.oninput = render;
  input.onkeydown = e => {
    if (e.isComposing || e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.key==='Enter') { e.preventDefault(); choose(index); return; }
    const offset = {ArrowDown:1,ArrowUp:-1,PageDown:6,PageUp:-6};
    if (!Object.hasOwn(offset,e.key)) return;
    e.preventDefault();
    select(index+offset[e.key]);
  };
  list.onscroll = () => {
    if (shown<results.length && list.scrollTop+list.clientHeight >= list.scrollHeight-60) showMore();
  };
  list.onclick = e => {
    const row = e.target.closest('[role=option]');
    if (row) choose(+row.dataset.index);
  };
  dialog.querySelector('.icon-button').onclick = () => dialog.close();
  byId('finder-replace').onclick = () => {
    dialog.close();
    replace(input.value.trim());
  };
  // A soft keyboard can cover the lower part of a fixed dialog even
  // though the layout viewport and CSS viewport units are unchanged.
  const viewport = window.visualViewport;
  function fit() {
    if (viewport && viewport.height < innerHeight*.9) {
      dialog.style.maxHeight = Math.max(130,viewport.height-24)+'px';
      dialog.style.marginTop = Math.max(8,viewport.offsetTop+8)+'px';
    } else {
      dialog.style.maxHeight = dialog.style.marginTop = '';
    }
  }
  viewport?.addEventListener('resize', fit);
  dialog.onclose = () => {
    viewport?.removeEventListener('resize', fit);
    dialog.remove();
  };
  dialog.showModal();
  fit();
  render();
  input.focus();
}
