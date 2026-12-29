import { sets } from './motifs.js';
import { zoomRecipes } from './recipes.js';

// Keep references into the built-in projects, never into a user's current deck.
const themes = [
  ['#101932', 'Kosmos Sterne Astronomie Raum Weltall Wasser galaxy atom space'],
  ['#082c38', 'Technik Computer Silizium Digital Chip Glasfaser Internet Rechner IT technology'],
  ['#33132f', 'Körper Medizin Gehirn Biologie Mensch Gehör Hören Bewusstsein brain human'],
  ['#282641', 'Klima Landschaft Sand Wüste Natur Geologie weather nature desert'],
  ['#093932', 'Natur Pflanzen Insekten Tiere Vögel Nahrung Ökosystem nature animals garden'],
  ['#111f40', 'Astronaut ISS Weltraum Raumfahrt Technik Satellit space astronaut'],
  ['#17213b', 'Verkehr Mensch Beruf Energie Stadt Gebäude Infrastruktur urban transport'],
  ['#422238', 'Wirtschaft Handel Kaffee Landwirtschaft Pflanze Ernte Lieferkette coffee trade'],
  ['#082733', 'Wasserkreislauf Wasser Regen Wald Natur Landschaft weather water plants'],
];
export const categories = sets.map(([id,en,de,entries], index) => {
  const [color,tags] = themes[index];
  return { id,en,de,color, cards:entries.map(([english,german,parts], i) => ({
    id:id+'-'+parts.join('-'), group:id, en:english, de:german, color, parts, rank:i,
    search:[english,german,en,de,tags].join(' '),
  })) };
});

const projects = new Map();
const cache = new Map();

export function layers(card) {
  if (!projects.has(card.group)) {
    const deck = zoomRecipes.find(recipe => recipe.id === card.group).make();
    projects.set(card.group, new Map(deck.frames[0].items.map(item => [item.id, item])));
  }
  return card.parts.map(key => projects.get(card.group).get(key));
}

// Assemble only our own vector recipes. Prefix local IDs so that each original
// gradient and clipping path stays independent inside a composite illustration.
export function assemble(items) {
  const x = Math.min(...items.map(it=>it.x)), y = Math.min(...items.map(it=>it.y));
  const w = Math.max(...items.map(it=>it.x+it.w)) - x, h = Math.max(...items.map(it=>it.y+it.h)) - y;
  const body = items.map((item,index) => {
    const xml = atob(item.src.split(',')[1]);
    const [left,top,width,height] = /viewBox="([^"]+)"/.exec(xml)[1].split(' ').map(Number);
    const prefix = 'part'+index+'-';
    const parts = xml.slice(xml.indexOf('>')+1,xml.lastIndexOf('</svg>'))
      .replace(/(id="|url\(#)/g, '$1'+prefix);
    const transform = 'translate('+(item.x-x)+' '+(item.y-y)+') scale('+(item.w/width)+' '+
      (item.h/height)+') translate('+(-left)+' '+(-top)+')';
    return '<defs><clipPath id="'+prefix+'crop"><rect x="'+left+'" y="'+top+'" width="'+width+
      '" height="'+height+'"/></clipPath></defs><g transform="'+transform+'" clip-path="url(#'+
      prefix+'crop)">'+parts+'</g>';
  }).join('');
  return {w,h,body};
}

function source(body,x,y,w,h) {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'" viewBox="'+
    [x,y,w,h].join(' ')+'" stroke-linecap="round" stroke-linejoin="round">'+body+'</svg>';
  return 'data:image/svg+xml;base64,'+btoa(svg);
}

// A small alpha mask locates visible ink, including after clipping. Use only
// built-in or rebuilt artwork here. No bitmap is saved in the project.
export async function inkBounds({src,w,h}) {
  const scale = 256 / Math.max(w,h);
  const surface = document.createElement('canvas');
  surface.width = Math.ceil(w*scale);
  surface.height = Math.ceil(h*scale);
  const image = new Image();
  image.src = src;
  await image.decode();
  const ctx = surface.getContext('2d');
  ctx.drawImage(image,0,0,w*scale,h*scale);
  const pixels = ctx.getImageData(0,0,surface.width,surface.height).data;
  let left = surface.width, top = surface.height, right = 0, bottom = 0;
  for (let i=3;i<pixels.length;i+=4) {
    if (pixels[i]<6) continue;
    const x = (i>>2)%surface.width, y = Math.floor((i>>2)/surface.width);
    left=Math.min(left,x); top=Math.min(top,y);
    right=Math.max(right,x+1); bottom=Math.max(bottom,y+1);
  }
  if (right<=left || bottom<=top) return null;
  return {left,top,right,bottom,scale};
}

async function trim(card) {
  const {w,h,body} = assemble(layers(card));
  const bounds = await inkBounds({src:source(body,0,0,w,h),w,h});
  if (!bounds) throw Error('Empty illustration '+card.id);
  const {left,top,right,bottom,scale} = bounds;
  const width = (right-left+6)/scale, height = (bottom-top+6)/scale;
  const fit = 320/Math.max(width,height);
  return {type:'image', src:source(body,(left-3)/scale,(top-3)/scale,width,height),
    w:Math.round(width*fit),h:Math.round(height*fit)};
}

export async function illustration(card,lang) {
  if (!cache.has(card.id)) cache.set(card.id,trim(card).catch(error=>{cache.delete(card.id); throw error;}));
  return { ...await cache.get(card.id), text:card[lang], layerName:card[lang] };
}
