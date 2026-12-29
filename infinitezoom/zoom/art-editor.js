import { t } from '../i18n/index.js';

const prefix = 'data:image/svg+xml;base64,';
const svgNS = 'http://www.w3.org/2000/svg';
const shapes = 'path,rect,circle,ellipse,polygon,polyline,line';
const elements = new Set([...shapes.split(','), 'g', 'defs', 'clipPath', 'linearGradient', 'radialGradient', 'stop']);
const lengths = new Set(('width height x y x1 y1 x2 y2 cx cy rx ry r fx fy fr opacity fill-opacity stroke-opacity ' +
  'stroke-width stroke-miterlimit stroke-dashoffset stop-opacity offset').split(' '));
const hex = /^#(?:[\da-f]{3}|[\da-f]{6}|[\da-f]{8})$/i;
const localPaint = /^url\(#[a-zA-Z_][\w.-]*\)$/;
const palettes = {
  lagoon: ['#07193b','#185585','#148c8f','#70dcc2','#fffbdc'],
  sunset: ['#231339','#653564','#c75064','#ffa157','#fff3c2'],
  meadow: ['#0d242c','#175242','#609a55','#b9ce65','#fff5d5'],
  ink: ['#171628','#374569','#748db1','#c4d5ef','#ffffff'],
};

// A candidate check for the inspector. Validate the entire drawing only on opening.
export function canEditArt(item) {
  return item?.type === 'image' && typeof item.src === 'string' &&
    item.src.length <= 2800000 && item.src.slice(0,prefix.length).toLowerCase() === prefix;
}

function safeValue(key, value) {
  if (lengths.has(key)) return /^[-+.\deE]+%?$/.test(value);
  switch (key) {
    case 'viewBox': case 'points': return /^[\s+.,\deE-]+$/.test(value);
    case 'stroke-dasharray': return value === 'none' || /^[\s+.,\deE-]+$/.test(value);
    case 'preserveAspectRatio': return /^(?:none|x(?:Min|Mid|Max)Y(?:Min|Mid|Max)(?:\s+(?:meet|slice))?)$/.test(value);
    case 'id': return /^[a-zA-Z_][\w.-]*$/.test(value);
    case 'd': return /^[aAcChHlLmMqQsStTvVzZ\deE.,+\s-]+$/.test(value);
    case 'stroke-linecap': return ['butt','round','square'].includes(value);
    case 'stroke-linejoin': return ['round','bevel','miter'].includes(value);
    case 'fill-rule': case 'clip-rule': return ['evenodd','nonzero'].includes(value);
    case 'gradientUnits': case 'clipPathUnits': return ['userSpaceOnUse','objectBoundingBox'].includes(value);
    case 'spreadMethod': return ['pad','reflect','repeat'].includes(value);
    case 'display': return value === 'none';
    case 'transform': case 'gradientTransform':
      return /^(?:(?:matrix|scale|translate|rotate|skewX|skewY)\([\s+.,\deE-]+\)[\s,]*)*$/.test(value);
    case 'clip-path': return localPaint.test(value);
    case 'fill': case 'stroke': case 'stop-color':
      return hex.test(value) || localPaint.test(value) || ['none','white','black'].includes(value);
    default: return false;
  }
}

function unsupported() {
  throw new Error('Unsupported artwork');
}

// Use the browser's color parser without attaching any imported CSS to a page.
// The editor stores only flat hex values and local paint-server references.
function paint(value, context) {
  // Inherited paints can repeat across thousands of shapes.
  if (value.length > 256) unsupported();
  if (hex.test(value) || localPaint.test(value) || value === 'none') return value;
  if (/^#[\da-f]{4}$/i.test(value)) return '#' + [...value.slice(1)].map(ch => ch + ch).join('');
  if (!/^(?:[a-z]+|(?:rgb|hsl)a?\([+\d.,%\s/-]+\))$/i.test(value)) unsupported();
  context.fillStyle = '#010203';
  context.fillStyle = value;
  const color = context.fillStyle;
  if (color === '#010203') {
    context.fillStyle = '#ffffff';
    context.fillStyle = value;
    if (context.fillStyle !== color) unsupported();
  }
  if (hex.test(color)) return color;
  const rgba = /^rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)$/.exec(color);
  if (!rgba) unsupported();
  return '#' + [rgba[1],rgba[2],rgba[3],Math.round(rgba[4]*255)]
    .map(n => Number(n).toString(16).padStart(2,'0')).join('');
}

const styleKeys = new Set(('color fill stroke stop-color fill-rule clip-rule clip-path display opacity fill-opacity ' +
  'stroke-opacity stop-opacity stroke-width stroke-linecap stroke-linejoin stroke-miterlimit stroke-dasharray stroke-dashoffset').split(' '));

function attributes(node, inherit, context) {
  const attrs = new Map();
  for (const attr of node.attributes) {
    const name = attr.name;
    if (name === 'xmlns' && attr.value === svgNS) continue;
    if (inherit && (attr.namespaceURI === 'http://www.w3.org/2000/xmlns/' || name === 'xml:space')) continue;
    if (attr.namespaceURI) unsupported();
    if (inherit && /^(?:version|baseProfile|class|style|role|focusable|aria-.+|data-.+)$/.test(name)) continue;
    // Imported art is sized from its viewBox even if exported in print units.
    if (inherit && node.localName === 'svg' && node.hasAttribute('viewBox') && ['width','height'].includes(name)) continue;
    attrs.set(name, attr.value.trim());
  }
  if (!inherit) return {attrs};
  // Flatten inherited paint onto individual shapes so each part has its own
  // swatches. Convert inline presentation properties, never retain a style string.
  for (const declaration of (node.getAttribute('style') || '').split(';')) {
    if (!declaration.trim()) continue;
    const [key, value] = declaration.split(':').map(s => s.trim());
    if (!styleKeys.has(key) || !value || declaration.indexOf(':') !== declaration.lastIndexOf(':')) unsupported();
    attrs.set(key, value);
  }
  const inherited = {...inherit};
  for (let [key, value] of attrs) {
    if (lengths.has(key)) attrs.set(key,value.replace(/px$/i,''));
    if (value.startsWith('url(')) value = value.replace(/^url\(\s*(['"]?)(#[\w.-]+)\1\s*\)$/,'url($2)');
    if (key === 'clip-path') attrs.set(key,value);
    if (Object.hasOwn(inherited,key)) {
      if (!/^currentcolor$/i.test(value)) inherited[key] = paint(value, context);
      else if (key !== 'color') inherited[key] = 'currentColor';
      attrs.delete(key);
    }
  }
  if (!hex.test(inherited.color)) unsupported();
  const resolve = value => value === 'currentColor' ? inherited.color : value;
  if (node.matches(shapes)) {
    attrs.set('fill', node.localName === 'line' ? 'none' : resolve(inherited.fill));
    if (inherited.stroke !== 'none') attrs.set('stroke',resolve(inherited.stroke));
  }
  if (node.localName === 'stop') {
    const color = resolve(inherited['stop-color']);
    if (!hex.test(color)) unsupported();
    attrs.set('stop-color',color);
  }
  return {attrs, inherited};
}

// Never adopt input markup. Rebuild a small, static geometry vocabulary, with
// local gradient and clip references only. The shadow tree keeps IDs private.
function parseArtwork(xml, importing = false) {
  if (typeof xml !== 'string' || xml.length > 2100000 || /<!(?!--)|<\?(?!xml\s)/i.test(xml) ||
      (!importing && xml.includes('<!'))) unsupported();
  const root = new DOMParser().parseFromString(xml, 'image/svg+xml').documentElement;
  if (root.localName !== 'svg' || root.querySelector('parsererror') ||
      (!importing && !root.hasAttribute('viewBox'))) unsupported();
  const context = importing && document.createElement('canvas').getContext('2d');
  let count = 0;
  function rebuild(node, depth, inherit) {
    if (depth > 48 || ++count > 16000 || (!importing && node.prefix) ||
        (node.namespaceURI !== svgNS && !(importing && !root.namespaceURI && !node.namespaceURI)) ||
        (depth && !elements.has(node.localName))) unsupported();
    const clean = document.createElementNS(svgNS, node.localName);
    const {attrs, inherited} = attributes(node, inherit, context);
    for (const [key, value] of attrs) {
      // A few older illustrations have a rotation in an opacity field.
      // Ignore it just as the SVG renderer does.
      if (!importing && key === 'opacity' && /^rotate\([\s\d.-]+\)$/.test(value)) continue;
      if (/[^\x00-\x7f]/.test(value) || !safeValue(key, value)) unsupported();
      clean.setAttribute(key, value);
    }
    for (const child of node.children) {
      if (importing && ['metadata','title','desc'].includes(child.localName)) continue;
      clean.append(rebuild(child, depth + 1, inherited));
    }
    return clean;
  }
  const svg = rebuild(root, 0, importing && {color:'#000000',fill:'#000000',stroke:'none','stop-color':'#000000'});
  if (importing && !svg.hasAttribute('viewBox')) {
    const w = Number(svg.getAttribute('width')), h = Number(svg.getAttribute('height'));
    if (!(w > 0 && h > 0 && Number.isFinite(w+h))) unsupported();
    svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
  }
  const {width, height} = svg.viewBox.baseVal;
  const hidden = importing ? 'defs,clipPath,[display="none"]' : 'defs,clipPath';
  if (width <= 0 || height <= 0 || !Number.isFinite(width + height) ||
      ![...svg.querySelectorAll(shapes)].some(node => !node.closest(hidden))) unsupported();
  return svg;
}

export function importArtwork(xml) {
  const svg = parseArtwork(xml, true);
  const ids = new Map([...svg.querySelectorAll('[id]')].map(node => [node.id,node.localName]));
  for (const node of [svg, ...svg.querySelectorAll('[clip-path],[fill],[stroke]')]) {
    for (const key of ['clip-path','fill','stroke']) {
      const value = node.getAttribute(key);
      if (!localPaint.test(value)) continue;
      const targets = key === 'clip-path' ? ['clipPath'] : ['linearGradient','radialGradient'];
      if (!targets.includes(ids.get(value.slice(5,-1)))) unsupported();
    }
  }
  const {width, height} = svg.viewBox.baseVal;
  const scale = 320 / Math.max(width,height);
  const w = Math.max(1,Math.round(width*scale)), h = Math.max(1,Math.round(height*scale));
  svg.setAttribute('width', w);
  svg.setAttribute('height', h);
  const src = prefix + btoa(new XMLSerializer().serializeToString(svg));
  if (!canEditArt({type:'image',src})) unsupported();
  return {src,w,h};
}

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
function normalize(value) {
  if (value === 'white') return '#ffffff';
  if (value === 'black') return '#000000';
  if (!hex.test(value)) return null;
  if (value.length === 4) return '#' + [...value.slice(1)].map(ch => ch + ch).join('').toLowerCase();
  return value.slice(0, 7).toLowerCase();
}

function paintSlots(root) {
  const result = new Map();
  for (const node of [root, ...root.querySelectorAll('[fill],[stroke],[stop-color]')]) {
    if (node.closest('clipPath')) continue;
    for (const key of ['fill','stroke','stop-color']) {
      const value = node.getAttribute(key);
      const color = normalize(value);
      if (!color) continue;
      if (!result.has(color)) result.set(color, []);
      result.get(color).push({ node, key, alpha:value.length === 9 ? value.slice(7) : '' });
    }
  }
  return [...result].sort((a,b) => b[1].length - a[1].length);
}

// Match perceived brightness and interpolate between neighbouring swatches.
// Distinct highlights and shadows survive even for detailed engraved drawings.
function mappedColor(color, stops) {
  const rgb = hex => [1,3,5].map(i => parseInt(hex.slice(i,i+2),16));
  const [r,g,b] = rgb(color);
  const pos = (r*.24 + g*.68 + b*.08) * (stops.length-1) / 255;
  const i = Math.min(stops.length-2, Math.floor(pos));
  const left = rgb(stops[i]), right = rgb(stops[i+1]);
  return '#' + left.map((v,k) => Math.round(v + (right[k]-v)*(pos-i)).toString(16).padStart(2,'0')).join('');
}

function createControls() {
  const dialog = document.createElement('dialog');
  dialog.className = 'utility-dialog';
  dialog.id = 'art-editor';
  dialog.setAttribute('aria-labelledby','art-title');
  const icon = name => '<svg class="icon" aria-hidden="true"><use href="#i-' + name + '"/></svg>';
  const tool = (id, name, label) => '<button class="icon-button" id="art-' + id + '" title="' + label +
    '" aria-label="' + label + '">' + icon(name) + '</button>';
  const names = {lagoon:t('Lagoon'), sunset:t('Sunset'), meadow:t('Meadow'), ink:t('Blue ink')};
  dialog.innerHTML = `
    <div class="dialog-heading">
      <h2 id="art-title">${icon('palette')} ${t('Edit illustration')}</h2>
      <span id="art-name"></span>
      ${tool('close','close',t('Close'))}
    </div>
    <div class="art-body">
      <section class="art-view">
        <div class="art-toolbar">
          ${tool('undo','undo',t('Undo'))}${tool('redo','redo',t('Redo'))}
          <button id="art-bg" aria-label="${t('Switch preview background')}" title="${t('Switch preview background')}"></button>
          ${tool('smaller','minus',t('Zoom out'))}
          <button id="art-fit" title="${t('Fit illustration')}">100%</button>
          ${tool('larger','plus',t('Zoom in'))}
        </div>
        <div id="art-pad" tabindex="0" autofocus role="group" aria-describedby="art-help" aria-label="${t('Illustration preview')}">
          <div id="art-host"></div>
          <div id="art-outline" hidden></div>
        </div>
        <p id="art-help"></p>
      </section>
      <section class="art-inspector" aria-label="${t('Illustration settings')}">
        <section id="art-layers" hidden>
          <h3>${t('Illustration layers')}</h3>
          <div></div>
        </section>
        <section>
          <div class="art-heading">
            <h3 id="art-part" aria-live="polite"></h3>
            ${tool('prev','arrow-left',t('Previous part'))}
            ${tool('next','arrow-right',t('Next part'))}
          </div>
          <p id="art-hint">${t('Select a part in the picture or use the arrows above.')}</p>
          <div id="art-part-tools" hidden>
            <div class="art-actions">
              <button id="art-group">${icon('layers')} ${t('Select group')}</button>
              <button id="art-hide">${t('Hide part')}</button>
            </div>
            <div id="art-part-colors" class="art-swatches" role="group" aria-label="${t('Part colors')}"></div>
            <label>${t('Size')} <input type="range" min="10" max="300" id="art-size"><output for="art-size"></output></label>
            <label>${t('Rotation')} <input type="range" min="-180" max="180" id="art-rotate"><output for="art-rotate"></output></label>
          </div>
          <button id="art-restore" hidden></button>
        </section>
        <section>
          <h3>${t('Colors in the illustration')}</h3>
          <p>${t('Choose a swatch to change that color everywhere.')}</p>
          <div id="art-colors" class="art-swatches"></div>
        </section>
        <section>
          <h3>${t('Color styles')}</h3>
          <div class="art-styles">${Object.entries(palettes).map(([id,colors]) =>
              '<button data-art-style="' + id + '"><span>' +
              colors.map(value => '<i style="background:' + value + '"></i>').join('') +
              '</span>' + names[id] + '</button>').join('')}
          </div>
        </section>
      </section>
    </div>
    <div class="art-footer">
      <button id="art-reset" class="secondary-button">${t('Reset edits')}</button>
      <button id="art-cancel" class="secondary-button">${t('Cancel')}</button>
      <button id="art-apply" class="primary-button">${t('Apply')}</button>
    </div>`;
  return dialog;
}

const matrixText = m => 'matrix(' + [m.a,m.b,m.c,m.d,m.e,m.f].map(x => +x.toFixed(7)).join(' ') + ')';
const point = (matrix,x,y) => new DOMPoint(x,y).matrixTransform(matrix.inverse());

export function editArt({item, apply, notify}) {
  let svg;
  try {
    if (!canEditArt(item)) throw new Error();
    svg = parseArtwork(atob(item.src.slice(prefix.length)));
  } catch {
    notify(t('This picture uses features the illustration editor cannot open.'));
    return;
  }
  const dialog = createControls();
  const el = key => dialog.querySelector('#art-' + key);
  const pad = el('pad'), host = el('host'), outline = el('outline');
  el('name').textContent = item.layerName || item.text || '';
  const shadow = host.attachShadow({mode:'open'});
  shadow.append(svg);
  const size = svg.viewBox.baseVal;
  const style = document.createElement('style');
  style.textContent = 'svg{display:block;width:100%;height:100%;overflow:hidden}' +
    ':is(' + shapes + '){cursor:move}';
  shadow.append(style);
  const parts = [...svg.querySelectorAll(shapes)].filter(node => !node.closest('defs,clipPath'));
  let selected, geom, drag, panKey = false;
  let zoom = 1, panX = 0, panY = 0;
  const history = [];
  let cursor = 0;

  function showOutline(node = selected) {
    outline.hidden = !node;
    if (!node) return;
    const rect = node.getBoundingClientRect(), box = pad.getBoundingClientRect();
    outline.classList.toggle('is-hover',node !== selected);
    Object.assign(outline.style, {
      left: (rect.left-box.left-3)+'px', top:(rect.top-box.top-3)+'px',
      width:(rect.width+6)+'px', height:(rect.height+6)+'px',
    });
  }

  function viewport() {
    const sw = pad.clientWidth, sh = pad.clientHeight;
    const s = zoom * Math.min(sw / size.width, sh / size.height);
    const w = size.width*s, h = size.height*s;
    const dx = Math.max(0,(w-sw)/2), dy = Math.max(0,(h-sh)/2);
    panX = clamp(panX,-dx,dx);
    panY = clamp(panY,-dy,dy);
    Object.assign(host.style, {width:w+'px',height:h+'px',left:((sw-w)/2+panX)+'px',top:((sh-h)/2+panY)+'px'});
    el('fit').textContent = Math.round(zoom*100)+'%';
    el('smaller').disabled = zoom === 1;
    el('larger').disabled = zoom === 8;
    showOutline();
  }
  function magnify(target, x=0, y=0) {
    const old = zoom;
    zoom = clamp(target,1,8);
    panX = x-(x-panX)*zoom/old;
    panY = y-(y-panY)*zoom/old;
    viewport();
  }
  el('fit').onclick = () => magnify(1);
  el('smaller').onclick = () => magnify(zoom / 1.5);
  el('larger').onclick = () => magnify(zoom * 1.5);
  el('bg').onclick = () => el('bg').closest('.art-view').classList.toggle('light');
  pad.addEventListener('wheel',e => {
    if (drag || !e.deltaY) return;
    e.preventDefault();
    const box = pad.getBoundingClientRect();
    magnify(zoom*Math.exp(-e.deltaY*.002), e.clientX-box.left-box.width/2, e.clientY-box.top-box.height/2);
  }, {passive:false});

  // Keep the draft independent of Orbit's document history. One pointer
  // gesture is one reversible local edit. Apply creates one project edit.
  function status() {
    el('undo').disabled = !cursor;
    el('redo').disabled = cursor === history.length;
    el('reset').disabled = el('apply').disabled = !cursor;
  }
  function change(patches, token) {
    const latest = history[cursor-1];
    if (token && latest?.token === token && cursor === history.length &&
        patches.length === latest.patches.length && patches[0].node === latest.patches[0].node) {
      for (let i=0;i<patches.length;i++) latest.patches[i].after = patches[i].after;
    } else {
      history.length = cursor;
      cursor++;
      for (const patch of patches) patch.before = patch.node.getAttribute(patch.key);
      history.push({patches, token});
    }
    for (const patch of patches) write(patch,patch.after);
    status();
  }
  function write({node,key},value) {
    if (value == null) node.removeAttribute(key);
    else node.setAttribute(key,value);
  }
  function seek(target) {
    if (target<0 || target>history.length || drag) return;
    while (cursor>target) {
      for (const p of history[--cursor].patches) write(p,p.before);
    }
    while (cursor<target) {
      for (const p of history[cursor++].patches) write(p,p.after);
    }
    colors();
    select(selected?.closest('[display="none"]') ? null : selected);
    status();
  }
  el('undo').onclick = () => seek(cursor-1);
  el('redo').onclick = () => seek(cursor+1);
  el('reset').onclick = () => seek(0);

  const recolor = (slots,color) => slots.map(({node,key,alpha}) => ({node,key,after:color+alpha}));
  function swatches(box, entries, local) {
    box.replaceChildren();
    for (const [color, slots] of entries) {
      const input = document.createElement('input');
      input.type = 'color';
      input.value = color;
      input.title = local ? t('Part color {0}',color) : t('Replace {0} throughout this illustration',color);
      input.setAttribute('aria-label',input.title);
      input.style.backgroundColor = color;
      let token;
      input.oninput = () => {
        token ??= {};
        change(recolor(slots,input.value),token);
        input.style.backgroundColor = input.value;
      };
      input.onchange = () => {
        if (!token) input.oninput();
        const focus = [...box.children].indexOf(input);
        colors();
        box.children[Math.min(focus,box.children.length-1)]?.focus({preventScroll:true});
      };
      box.append(input);
    }
  }
  function partColors() {
    if (!selected) return;
    const entries = paintSlots(selected);
    // A flat color can also replace a gradient on one shape, without
    // changing the shared gradient definition for neighbouring parts.
    if (selected.matches(shapes)) {
      for (const key of ['fill','stroke']) {
        const val = selected.getAttribute(key);
        if (!localPaint.test(val)) continue;
        const stop = shadow.getElementById(val.slice(5,-1))?.querySelector('stop');
        entries.push([normalize(stop?.getAttribute('stop-color')) || '#888888',[{node:selected,key,alpha:''}]]);
      }
    }
    swatches(el('part-colors'),entries,true);
  }
  function colors() {
    swatches(el('colors'),paintSlots(svg),false);
    thumbnails();
    partColors();
  }
  const styling = {};
  for (const button of dialog.querySelectorAll('[data-art-style]')) {
    button.onclick = () => {
      // Auditioning styles back-to-back should always start from the same
      // colors instead of progressively crushing the contrast.
      if (history[cursor-1]?.token === styling) seek(cursor-1);
      const stops = palettes[button.dataset.artStyle];
      const patches = paintSlots(svg).flatMap(([color, slots]) => recolor(slots,mappedColor(color,stops)));
      if (patches.length) change(patches,styling);
      colors();
    };
  }

  function adjust(part) {
    const {x,y,width,height} = part.getBBox();
    const matrix = part.parentNode.getScreenCTM().inverse().multiply(part.getScreenCTM());
    const center = new DOMPoint(x + width/2,y + height/2).matrixTransform(matrix);
    return {matrix, center, dx:0, dy:0};
  }
  function transform(token) {
    const {dx,dy,matrix,center} = geom;
    const angle = +el('rotate').value, scale = +el('size').value;
    const matrixValue = new DOMMatrix()
      .translate(center.x+dx,center.y+dy).rotate(angle).scale(scale/100)
      .translate(-center.x,-center.y).multiply(matrix);
    change([{node:selected,key:'transform',after:matrixText(matrixValue)}], token);
    el('size').nextElementSibling.value = scale+'%';
    el('rotate').nextElementSibling.value = angle+'°';
    showOutline();
  }
  for (const key of ['size','rotate']) {
    const input = el(key);
    let token;
    input.oninput = () => { if (selected) transform(token ??= {}); };
    input.onchange = input.onblur = () => {
      if (token) thumbnails(selected);
      token = null;
    };
  }
  function parentGroup(node) {
    let candidate = node?.parentNode;
    while (candidate && candidate !== svg) {
      if (candidate.matches('g') && candidate.querySelectorAll(shapes).length>1) return candidate;
      candidate = candidate.parentNode;
    }
  }
  // A composite motif wraps each original illustration in its own clipped
  // group. Give those groups direct handles so even intricate scenes can be
  // rearranged without stepping through hundreds of fine details.
  const layers = [...svg.children].filter(node =>
    node.localName === 'g' && /^url\(#part\d+-crop\)$/.test(node.getAttribute('clip-path')));
  const layerButtons = new Map();
  if (layers.length>1) {
    el('layers').hidden = false;
    layers.forEach((layer, i) => {
      const button = document.createElement('button');
      button.title = t('Select layer {0}',i+1);
      button.setAttribute('aria-label',button.title);
      button.onclick = () => select(layer);
      const thumb = new Image();
      thumb.alt = '';
      button.append(thumb);
      el('layers').lastElementChild.append(button);
      layerButtons.set(layer,button);
    });
  }
  function thumbnails(changed) {
    for (const [layer,button] of layerButtons) {
      if (changed && !layer.contains(changed)) continue;
      const drawing = document.createElementNS(svgNS,'svg');
      const group = layer.cloneNode(true);
      group.removeAttribute('transform');
      group.removeAttribute('clip-path');
      group.removeAttribute('display');
      const crop = shadow.getElementById(layer.getAttribute('clip-path').slice(5,-1))?.querySelector('rect');
      if (!crop) continue;
      drawing.setAttribute('viewBox',['x','y','width','height'].map(key => crop.getAttribute(key) || '0').join(' '));
      drawing.append(group);
      button.firstChild.src = prefix + btoa(new XMLSerializer().serializeToString(drawing));
    }
  }

  const visible = () => parts.filter(node => !node.closest('[display="none"]'));
  function select(node) {
    selected = node;
    el('part-tools').hidden = !selected;
    el('hint').hidden = !!selected;
    for (const [layer,button] of layerButtons) {
      button.disabled = layer.hasAttribute('display');
      button.setAttribute('aria-pressed',String(layer === selected));
    }
    const active = visible();
    el('part').textContent = selected ? selected.matches('g') ?
      t('Selected group') : t('Part {0} of {1}',active.indexOf(node)+1,active.length) : t('Individual parts');
    el('help').textContent = selected ?
      t('Drag or use arrow keys to move. Hold Space to pan.') :
      t('Click a part to edit it. Scroll to zoom in.');
    if (selected) {
      geom = adjust(selected);
      el('size').value = 100;
      el('size').nextElementSibling.value = '100%';
      el('rotate').value = 0;
      el('rotate').nextElementSibling.value = '0°';
      el('group').disabled = !parentGroup(node);
      el('hide').disabled = active.every(child => selected.contains(child));
      partColors();
    }
    const hidden = svg.querySelectorAll('[display="none"]').length;
    el('restore').hidden = !hidden;
    el('restore').textContent = t('Show hidden parts ({0})',hidden);
    showOutline();
  }
  function next(delta) {
    const list = visible();
    if (!list.length) return;
    const i = list.indexOf(selected);
    select(list[i<0 ? (delta>0 ? 0 : list.length-1) : (i+delta+list.length)%list.length]);
  }
  el('next').onclick = () => next(1);
  el('prev').onclick = () => next(-1);
  el('group').onclick = () => select(parentGroup(selected) ?? selected);
  el('hide').onclick = () => {
    if (!selected || el('hide').disabled) return;
    change([{node:selected,key:'display',after:'none'}]);
    thumbnails(selected);
    select(null);
  };
  el('restore').onclick = () => {
    change([...svg.querySelectorAll('[display="none"]')].map(node => ({node,key:'display',after:null})));
    thumbnails();
    select(null);
  };

  function target(event) {
    const node = event.composedPath()[0];
    if (!node.matches(shapes)) return null;
    if (event.shiftKey) return parentGroup(node) || node;
    return selected?.contains(node) ? selected : node;
  }
  pad.onpointerdown = e => {
    if (drag || (e.button !== 0 && e.button !== 1)) return;
    pad.focus({preventScroll:true});
    const node = panKey || e.button === 1 ? null : target(e);
    drag = {id:e.pointerId,x:e.clientX,y:e.clientY,panX,panY,node};
    if (node?.matches('g') && !e.shiftKey) drag.detail = e.composedPath()[0];
    pad.setPointerCapture(e.pointerId);
    if (node) {
      if (node !== selected) select(node);
      drag.ctm = selected.parentNode.getScreenCTM();
      drag.start = point(drag.ctm,e.clientX,e.clientY);
      drag.origin = {...geom};
    }
  };
  pad.onpointermove = e => {
    if (!drag) {
      if (!selected && !panKey) showOutline(target(e));
      return;
    }
    if (drag.id !== e.pointerId) return;
    const dx = e.clientX-drag.x, dy = e.clientY-drag.y;
    if (!drag.moved && Math.abs(dx)+Math.abs(dy)<3) return;
    drag.moved = true;
    if (!drag.node) {
      panX = drag.panX+dx;
      panY = drag.panY+dy;
      viewport();
    } else {
      const current = point(drag.ctm,e.clientX,e.clientY);
      geom.dx = drag.origin.dx + current.x-drag.start.x;
      geom.dy = drag.origin.dy + current.y-drag.start.y;
      transform(drag);
    }
  };
  pad.onpointerup = e => {
    if (drag?.id !== e.pointerId || drag.moved) return;
    if (drag.detail) select(drag.detail);
    else if (!drag.node && !panKey) select(null);
  };
  pad.onlostpointercapture = e => {
    if (drag?.id !== e.pointerId) return;
    if (drag.node && drag.moved) thumbnails(drag.node);
    drag = null;
  };
  pad.onpointerleave = () => { if (!drag) showOutline(); };
  pad.onblur = () => { panKey = false; };
  pad.onkeyup = e => { if (e.code === 'Space') panKey = false; };
  pad.onkeydown = e => {
    if (drag) return;
    const step = e.shiftKey ? 10 : 1;
    const delta = {ArrowUp:[0,-step],ArrowDown:[0,step],ArrowLeft:[-step,0],ArrowRight:[step,0]};
    if (e.code === 'Space') panKey = true;
    else if (e.key === 'Enter' || e.key === ']') next(1);
    else if (e.key === '[') next(-1);
    else if (e.key === '-' || e.key === '+') magnify(zoom * (e.key==='-' ? 1/1.5 : 1.5));
    else if (e.key === 'Delete' || e.key === 'Backspace') el('hide').click();
    else if (Object.hasOwn(delta, e.key)) {
      const [dx,dy] = delta[e.key];
      if (panKey) {
        panX += 10*dx;
        panY += 10*dy;
        viewport();
      } else if (selected) {
        const ctm = selected.parentNode.getScreenCTM();
        const origin = point(ctm,0,0), offset = point(ctm,dx,dy);
        geom.dx += offset.x-origin.x;
        geom.dy += offset.y-origin.y;
        transform();
        thumbnails(selected);
      } else next(['ArrowLeft','ArrowUp'].includes(e.key) ? -1 : 1);
    } else return;
    e.preventDefault();
  };
  dialog.addEventListener('keydown',e => {
    e.stopPropagation();
    if (drag) {
      e.preventDefault();
    } else if (e.target.matches('button') && (e.key.startsWith('Arrow') || e.key==='Delete')) {
      pad.onkeydown(e);
    } else if ((e.ctrlKey || e.metaKey) && ['z','y'].includes(e.key.toLowerCase())) {
      e.preventDefault();
      seek(cursor + (e.shiftKey || e.key.toLowerCase()==='y' ? 1 : -1));
    } else if (e.key==='Escape' && selected) {
      e.preventDefault();
      select(null);
      pad.focus();
    }
  });
  el('cancel').onclick = el('close').onclick = () => dialog.close();
  el('apply').onclick = () => {
    if (!cursor || drag) return;
    const src = prefix + btoa(new XMLSerializer().serializeToString(svg));
    if (src !== item.src && apply({src}) === false) return;
    dialog.close('apply');
  };
  const observer = new ResizeObserver(viewport);
  dialog.onclose = () => { observer.disconnect(); dialog.remove(); };
  document.body.append(dialog);
  dialog.showModal();
  observer.observe(pad);
  colors();
  status();
  viewport();
  select(null);
  return dialog;
}
