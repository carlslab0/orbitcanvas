// The editor and the README share coordinates, colors and labels.
import { topics } from './feature-topics.js';

const palette = {
  start: ['#5244cb', '#efedff', 'M4 5h16v14H4z M4 10h16 M10 10v9'],
  canvas: ['#076e9b', '#e4f5ff', 'M3 9V4h5 M16 4h5v5 M3 15v5h5 M16 20h5v-5 M8 8h8v8H8z'],
  visuals: ['#08766c', '#dff7f1', 'M3 5h18v14H3z M3 17l6-6 4 4 3-3 5 5 M16 8.5a1 1 0 1 1-2 0 1 1 0 1 1 2 0'],
  ai: ['#8841ae', '#f4eaff', 'M10 4Q11 12 18 13Q11 14 10 22Q9 14 2 13Q9 12 10 4Z M18 2v6 M15 5h6'],
  zoom: ['#b52e64', '#ffebf3', 'M12 12C8 6 6 6 4 8S2 16 6 16C10 16 14 8 18 8S23 16 18 16Q15 16 12 12Z'],
  story: ['#a74812', '#fff0de', 'M4 6h12a3 3 0 0 1 0 6H8a3 3 0 0 0 0 6h12 M17 15l3 3-3 3'],
  present: ['#3859b7', '#eaf0ff', 'M3 4h18v13H3z M10 8l5 2.5-5 2.5Z M12 17v4 M8 21h8'],
  files: ['#3d713a', '#eaf6e5', 'M3 6h7l2 2h9v12H3Z M12 10v7 M9 14l3 3 3-3'],
};

export const color = id => palette[id][0];
const escape = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
export function topicIcon(id) {
  return `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${palette[id][2]}"/></svg>`;
}

function branch(topic, i, lang, live) {
  const [ink, tint] = palette[topic.id];
  const side = i < 4 ? -1 : 1;
  const x = offset => 648 + side * offset;
  const y = 84 + 168 * (i % 4);
  const title = escape(topic.title[lang]);
  // Start close to the hub. Fan out in two stages, leaving the labels horizontal.
  const path = `M648 336C${x(114)} 336 ${x(79)} ${y} ${x(198)} ${y}`;
  const leaves = topic.tools.map(({label}, j) => {
    const row = y + (j-2) * 30;
    const attrs = live ? `role="button" tabindex="-1" aria-pressed="false" data-tool="${topic.id}-${j}"` : '';
    return `<path d="M${x(375)} ${y}C${x(411)} ${y} ${x(395)} ${row} ${x(426)} ${row}" fill="none" stroke="${ink}" stroke-opacity=".48" stroke-width="1.6"/>
    <g${live ? ' '+attrs : ''}>
      ${live ? `<rect x="${x(523)-112}" y="${row-14}" width="224" height="28" rx="8" fill="transparent"/>` : ''}
      <circle cx="${x(426)}" cy="${row}" r="3.8" fill="${ink}"/>
      <text x="${x(439)}" y="${row+5.5}" text-anchor="${side===1?'start':'end'}" fill="#222644" font-size="16.5" font-weight="500">${escape(label[lang])}</text>
    </g>`;
  }).join('\n');
  return `<g color="${ink}" ${live ? `data-topic="${topic.id}" role="group" aria-label="${title}"` : ''}>
    <path d="${path}" fill="none" stroke="${ink}" stroke-width="4" stroke-linecap="round"/>
    ${leaves}
    <g transform="translate(${x(285)-94} ${y-26})"${live ? ` data-branch="${topic.id}"` : ''}>
      <rect width="188" height="52" rx="26" fill="${tint}" stroke="${ink}" stroke-opacity=".25"/>
      <circle cx="27" cy="26" r="20" fill="${ink}"/>
      <g transform="translate(15 14)" color="white">${topicIcon(topic.id)}</g>
      <text x="54" y="32" fill="${ink}" font-size="17" font-weight="700">${title}</text>
    </g>
  </g>`;
}

export function graph(lang = 0, live = false) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1296 672" font-family="Inter, Arial, sans-serif" class="feature-graph" ${live?'role="group"':'role="img"'} aria-label="${lang ? 'Orbit · Funktionskarte' : 'Orbit · Feature map'}">
  <title>${lang ? 'Orbit · Funktionskarte' : 'Orbit · Feature map'}</title>
  <defs>
    <radialGradient id="fm-halo"><stop stop-color="#dfdcff"/><stop offset="1" stop-color="#f8f9ff" stop-opacity="0"/></radialGradient>
    <linearGradient id="fm-core" x1="0" y1="0" x2="0.8" y2="1"><stop stop-color="#7662ff"/><stop offset="1" stop-color="#31299f"/></linearGradient>
    <pattern id="fm-dots" width="18" height="18" patternUnits="userSpaceOnUse"><circle cx="9" cy="9" r="1" fill="#8589ae" opacity=".16"/></pattern>
  </defs>
  <rect width="1296" height="672" rx="16" fill="#fafbff"/>
  <rect width="1296" height="672" rx="16" fill="url(#fm-dots)"/>
  <circle cx="648" cy="336" r="315" fill="url(#fm-halo)"/>
  <g fill="none" stroke="#a9a7dc" stroke-opacity=".46" aria-hidden="true">
    <circle cx="648" cy="336" r="106"/>
    <circle cx="648" cy="336" r="152" stroke-dasharray="3 7"/>
    <circle cx="648" cy="336" r="239" stroke-dasharray="2 7"/>
    <circle cx="648" cy="184" r="5" fill="#8574ec" stroke="white"/>
    <circle cx="708" cy="567.35" r="6" fill="#e3934c" stroke="white"/>
    <circle cx="595" cy="427.8" r="4.5" fill="#2cafa1" stroke="white"/>
  </g>
  ${topics.map((topic,i)=>branch(topic,i,lang,live)).join('\n')}
  <g transform="translate(648 336)" aria-hidden="true">
    <circle r="77" fill="white" stroke="#e0e0ff" stroke-width="2"/>
    <circle r="70" fill="url(#fm-core)"/>
    <g transform="translate(0 -18) rotate(-27)">
      <ellipse rx="39" ry="15" fill="none" stroke="white" stroke-width="3.2"/>
      <circle r="8" fill="#c6fcff"/><circle cx="38" r="5.5" fill="#ffda91"/>
    </g>
    <text text-anchor="middle" y="34" fill="white" font-size="31" font-weight="700" letter-spacing="-1">Orbit</text>
  </g>
</svg>`.replace(/^ +\n/gm, '');
}
