import { language, t } from '../i18n/index.js';
import { categories, illustration } from './catalog.js';
import { readPhoto } from '../canvas/photo-source.js';
import { diagrams } from './diagrams.js';
import { acceptDrop, importMotif } from './art-import.js';
import { openArtStore } from './art-store.js';

const key = 'orbitcanvas.infinitezoom.orbit.art.v1';
let memory;
const icon = name => '<svg class="icon" aria-hidden="true"><use href="#i-'+name+'"/></svg>';
const star = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 2.8 5.9 6.5 1-4.7 4.5 1.1 6.5-5.7-3-5.7 3 1.1-6.5L2.7 10l6.5-1z"/></svg>';

function preferences() {
  if (!memory) {
    try { memory = JSON.parse(localStorage.getItem(key)); } catch {}
    if (!Array.isArray(memory?.favorites) || !Array.isArray(memory?.recent)) {
      memory = { favorites:[], recent:[], light:false };
    }
  }
  return memory;
}
function persist() {
  try { localStorage.setItem(key,JSON.stringify(memory)); } catch { /* Session-only when storage is disabled. */ }
}

const normalize = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replaceAll('ß','ss');
const shortcuts = {
  '01':'galaxie universum stern astrophysik planeten universumsonne',
  '02':'transistoren netzwerk technologie daten elektronik digital computer',
  '03':'neuron hirn forschung nerven sinne anatomie medizin biologie',
  '04':'sandkorn sand duenen felsen landschaft gestein kamel',
  '05':'oekosystem oekologie biene tiere pflanze apfelbaum obst natur',
  '06':'raumstation iss satellit orbit technik schraube astronaut',
  '07':'grossstadt infrastruktur verkehr bäcker brot',
  '08':'kaffee wirtschaft fairtrade globalisierung handel',
  '09':'wasserkreislauf niederschlag wald regen baum vogel',
};

// The same picker is used to add artwork, replace an image, or populate a zoom stop.
// In image-only contexts it never offers groups which cannot replace one image.
export async function pickArtwork({mode='pick', itemMarkup, notify}) {
  const state = preferences();
  const groups = categories.slice();
  if (mode==='add') groups.unshift({
    id:'diagrams',en:'Diagrams',de:'Schaubilder',color:'#f4f3fc',
    cards:diagrams.map((diagram,rank)=>({...diagram,rank,group:'diagrams',color:'#f4f3fc',
      search:diagram.en+' '+diagram.de+' Schaubild Diagramm diagram chart Infografik'})),
  });
  const store = await openArtStore(key);
  if (document.getElementById('art-library')) {store.close?.();return;}
  const imported = ({id,name}) => ({id,group:'imports',en:name,de:name,search:name,color:'#9fa4bd'});
  const cards = store.saved.sort((a,b)=>b.created-a.created).map(imported)
    .concat(groups.flatMap(cat=>cat.cards).sort((a,b)=>a.rank-b.rank));
  async function artwork(card, image) {
    if (card.group!=='imports') return illustration(card,language);
    const data=image ?? await store.read(card.id);
    if (!data?.src?.startsWith('data:image/svg+xml;base64,')) throw Error('Missing illustration');
    return {type:'image',src:data.src,w:data.w,h:data.h,text:card[language],layerName:card[language]};
  }
  const title = mode==='replace' ? t('Replace illustration') : t('Illustrations');
  let category='all', pending=false, visible=0, list=[];
  const dialog=document.createElement('dialog');
  dialog.className='iz-library';
  dialog.id='art-library';
  dialog.setAttribute('aria-labelledby','iz-library-title');
  dialog.innerHTML=`
    <header><div><h2 id="iz-library-title">${title}</h2><p></p></div>
      <button class="iz-close" aria-label="${t('Close')}">${icon('close')}</button>
    </header>
    <div class="iz-gallery-tools">
      <label>${icon('search')}<input type="search" id="iz-search" aria-label="${t('Search illustrations')}"
        autocomplete="off" placeholder="${t('Search illustrations')}"></label>
      <input id="iz-file" type="file" accept="image/png,image/jpeg,image/webp" hidden>
      <button class="iz-start-import" title="${t('Import illustration')}" aria-label="${t('Import illustration')}">${icon('upload')}${t('Import')}</button>
      <button class="iz-upload" title="${t('Choose a local picture')}" aria-label="${t('Choose a local picture')}">${icon('image')}<span>${t('My picture')}</span></button>
      <button class="iz-contrast" title="${t('Light background')}" aria-label="${t('Light background')}">${icon('palette')}<span>${t('Light background')}</span></button>
    </div>
    <div class="iz-gallery-body"><nav aria-label="${t('Categories')}"></nav>
      <section><div class="iz-gallery-caption"><h3></h3><span role="status"></span></div>
        <div class="iz-cards"></div><button class="iz-more secondary-button">${t('Show more')}</button></section>
    </div>`;
  const el = selector=>dialog.querySelector(selector);
  el('header p').textContent=mode==='add'
    ? t('Select to insert. Change colors and individual parts in Properties.')
    : t('Choose a motif. You can edit it again after placing it.');
  const input = el('input'), grid=el('.iz-cards'), more=el('.iz-more'), nav=el('nav');
  const contrast=el('.iz-contrast');
  const paintContrast=()=>{
    contrast.setAttribute('aria-pressed',String(!!state.light));
    grid.classList.toggle('iz-paper',!!state.light);
  };
  paintContrast();
  contrast.onclick=()=>{state.light=!state.light;persist();paintContrast();};
  const resize = new ResizeObserver(entries=>{
    for (const {target,contentRect} of entries) target.firstElementChild.style.transform='scale('+Math.min(contentRect.width/480,contentRect.height/300)+')';
  });
  document.body.append(dialog);
  return new Promise(resolve=>{
    let result=null;
    dialog.onclose=()=>{resize.disconnect();store.close?.();dialog.remove();resolve(result);};
    dialog.onkeydown=event=>event.stopPropagation();
    el('.iz-close').onclick=()=>dialog.close();
    const upload=el('#iz-file');
    el('.iz-upload').onclick=()=>upload.click();
    upload.onchange=async ()=>{
      const file=upload.files[0];
      if (!file || pending) return;
      pending=true;
      upload.value='';
      try {
        const photo=await readPhoto(file,{preserveAlpha:true,maxEdge:1600});
        if (!dialog.open) return;
        const name=file.name.replace(/\.[^.]+$/, '');
        result={type:'image',...photo,layerName:name,text:name};
        dialog.close();
      } catch(error) {
        el('header p').textContent=error.message;
      } finally {pending=false;}
    };
    function choose(card, picked) {
      if (!dialog.open) return;
      result=picked;
      state.recent=[card.id,...state.recent.filter(id=>id!==card.id)].slice(0,20);
      persist();
      dialog.close();
    }
    function startImport(files) {
      if (pending) return;
      importMotif({store,mode,icon,done:async (entry,image,use)=>{
        const card=imported(entry);
        cards.unshift(card);
        if (use) return choose(card,await artwork(card,image));
        el('[data-category=imports]').click();
        grid.querySelector('.iz-motif')?.focus();
      }},files);
    }
    el('.iz-start-import').onclick=()=>startImport();
    acceptDrop(dialog,startImport);
    const labelMap=new Map([
      ['all',t('All illustrations')], ['imports',t('My illustrations')],
      ['favorites',t('Favorites')], ['recent',t('Recently used')],
      ...groups.map(group=>[group.id,group[language]]),
    ]);
    const updateCounts=()=>{
      for (const button of nav.children) {
        const id=button.dataset.category;
        button.setAttribute('aria-pressed',String(id===category));
        button.lastChild.textContent=(id==='all'?cards:cards.filter(card=>Array.isArray(state[id])
          ?state[id].includes(card.id):card.group===id)).length;
      }
    };
    for (const [id,label] of labelMap) {
      const button=document.createElement('button');
      button.dataset.category=id;
      const group=groups.find(cat=>cat.id===id);
      button.innerHTML=(group ? '<i style="background:'+group.color+'"></i>' :
        id==='favorites'?star:icon(id==='all'?'template':id==='imports'?'folder':'undo'))+'<span></span><small></small>';
      button.querySelector('span').textContent=label;
      button.onclick=()=>{category=id; input.value=''; refresh();};
      nav.append(button);
    }
    function append(card) {
      const box=document.createElement('div');
      box.className='iz-card';
      box.innerHTML=`<button class="iz-motif"><span class="iz-thumb"></span>
        <span class="iz-card-name"></span></button><button class="iz-fav">${star}</button>`;
      const main=box.firstChild, frame=main.firstChild, fav=box.lastChild;
      main.dataset.artKey=card.id;
      frame.style.setProperty('--swatch',card.color);
      main.lastChild.textContent=card[language];
      main.title=card[language]+' · '+labelMap.get(card.group);
      const mark=()=>{
        const selected=state.favorites.includes(card.id);
        fav.setAttribute('aria-pressed',String(selected));
        fav.title=selected?t('Remove from favorites'):t('Add to favorites');
        fav.setAttribute('aria-label',fav.title+' · '+card[language]);
      };
      mark();
      fav.onclick=()=>{
        state.favorites=state.favorites.includes(card.id)?state.favorites.filter(id=>id!==card.id):[card.id,...state.favorites];
        persist(); mark(); updateCounts();
        if (category==='favorites') {refresh();el('[data-category="favorites"]').focus();}
      };
      grid.append(box);
      if (card.group==='imports') {
        const remove=document.createElement('button');
        remove.className='iz-remove';
        remove.title=t('Remove from library');
        remove.setAttribute('aria-label',remove.title+' · '+card[language]);
        remove.innerHTML=icon('trash');
        remove.onclick=async ()=>{
          if (pending || !confirm(t('Remove “{0}” from the library? Copies in projects stay in place.',card[language]))) return;
          pending=true;
          try {
            await store.remove(card.id);
            cards.splice(cards.indexOf(card),1);
            state.favorites=state.favorites.filter(id=>id!==card.id);
            state.recent=state.recent.filter(id=>id!==card.id);
            persist();
            refresh();
            el('[data-category=imports]').focus();
          } catch { el('header p').textContent=t('Could not remove this illustration.'); }
          finally { pending=false; }
        };
        box.append(remove);
      }
      if (card.make) {
        frame.classList.add('iz-diagram');
        const art=document.createElement('span');
        art.innerHTML=card.make().map(item=>itemMarkup(item,false)).join('');
        art.inert=true;
        frame.append(art);
        resize.observe(frame);
      } else {
        const img=new Image();
        img.alt='';
        frame.append(img);
        artwork(card).then(item=>{img.src=item.src;}).catch(()=>{
          main.disabled=true;
          frame.textContent=t('Preview unavailable');
        });
      }
      main.onclick=async ()=>{
        if (pending) return;
        pending=true;
        try {
          const picked=card.make?{items:card.make(),w:480,h:300,layerName:card[language]}:await artwork(card);
          choose(card,picked);
        } catch { notify(t('Could not insert this illustration.')); }
        finally {pending=false;}
      };
    }
    function nextPage(){
      const next=list.slice(visible,visible+24);
      next.forEach(append);
      visible+=next.length;
      more.hidden=visible>=list.length;
    }
    function refresh(){
      updateCounts();
      const terms=normalize(input.value.trim()).split(/\s+/);
      const collection=state[category];
      list=(Array.isArray(collection)?collection.map(id=>cards.find(card=>card.id===id)).filter(Boolean)
        :category==='all'?cards:cards.filter(card=>card.group===category));
      if (terms[0]) {
        const score=card=>terms.reduce((n,term)=>{
          if ([normalize(card.de),normalize(card.en)].includes(term)) return n+5;
          if (normalize(card.en+' '+card.de).includes(term)) return n+3;
          if (normalize(card.search+' '+(shortcuts[card.group]??'')).includes(term)) return n+1;
          return -Infinity;
        },0);
        list=list.filter(card=>score(card)>0).sort((a,b)=>score(b)-score(a));
      }
      resize.disconnect();grid.replaceChildren();
      el('section').scrollTop=0;visible=0;
      el('section h3').textContent=labelMap.get(category);
      el('[role=status]').textContent=list.length===1?t('1 motif'):t('{0} motifs',list.length);
      if (!list.length) {
        const empty=document.createElement('p');
        empty.textContent=terms[0]?t('Try a different search.'):category==='imports'
          ?t('Choose Import or drop a JPG, PNG, WebP or SVG here.'):category==='favorites'
          ?t('Use the star to save illustrations here.'):t('Your last selections will appear here.');
        grid.append(empty);
      }
      nextPage();
    }
    more.onclick=()=>{const i=visible;nextPage();grid.children[i]?.firstChild.focus();};
    input.oninput=()=>{if (input.value.trim()) category='all';refresh();};
    input.onkeydown=e=>{
      if(e.key==='Enter'&&list.length){e.preventDefault();grid.firstChild.firstChild.click();}
    };
    dialog.showModal();
    input.focus();
    refresh();
  });
}
