import { language, t } from '../i18n/index.js';
import { topics } from './feature-topics.js';
import { graph, topicIcon, color } from './feature-graph.js';

const fold = text => text.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();

// Both layouts share a selection. The map can only open known editor controls
// on explicit request. Looking around never reads or changes a presentation.
export function openFeatureMap(icon) {
  const lang = language === 'de' ? 1 : 0;
  const dialog = document.createElement('dialog');
  dialog.className = 'utility-dialog';
  dialog.id = 'feature-map';
  dialog.setAttribute('aria-labelledby', 'fm-heading');
  dialog.innerHTML = `
    <header>
      <h2 id="fm-heading">${icon('topic')}${t('Feature map')}</h2>
      <label>${icon('search')}<input type="search" autocomplete="off" placeholder="${t('Search features')}"
        aria-label="${t('Search features')}"><span id="fm-count"></span></label>
      <button class="icon-button" aria-label="${t('Close')}">${icon('close')}</button>
    </header>
    <div class="fm-body">${graph(lang,true)}<div class="fm-tree"></div></div>
    <footer>
      <span class="fm-symbol"></span>
      <div role="status"><strong></strong><p></p></div>
      <button class="primary-button" hidden><span></span>${icon('arrow-right')}</button>
    </footer>`;
  const find = selector => dialog.querySelector(selector);
  const search = find('input');
  const launch = find('footer button');
  // Don't summon an on-screen keyboard before the visitor has seen the map.
  if (matchMedia('(pointer: coarse)').matches) find('header button').autofocus = true;
  const entries = new Map();
  for (const topic of topics) {
    const group = document.createElement('section');
    group.style.setProperty('--branch', color(topic.id));
    group.innerHTML = `<h3>${topicIcon(topic.id)}<span></span></h3>`;
    group.querySelector('span').textContent = topic.title[lang];
    topic.tools.forEach((tool,i) => {
      const key = topic.id + '-' + i;
      const label = tool.label[lang];
      const mobile = document.createElement('button');
      mobile.dataset.tool = key;
      mobile.textContent = label;
      group.append(mobile);
      const leaf = find(`[data-tool="${key}"]`);
      const words = fold([...topic.title, ...tool.label, ...tool.tip].join(' '));
      entries.set(key, {key, topic, tool, label, words, leaf, mobile});
    });
    find('.fm-tree').append(group);
  }

  let selected, matches;
  function select(entry) {
    selected = entry;
    for (const item of entries.values()) {
      for (const node of [item.leaf,item.mobile]) {
        node.setAttribute('aria-pressed',String(item === selected));
        node.tabIndex = item === selected ? 0 : -1;
      }
    }
    const topic = entry?.topic;
    find('footer').style.setProperty('--branch',topic ? color(topic.id) : 'var(--accent)');
    find('.fm-symbol').innerHTML = topic ? topicIcon(topic.id) : icon('search');
    find('footer strong').textContent = topic ? topic.title[lang] + ' · ' + entry.label : t('No matching features');
    find('footer p').textContent = entry ? entry.tool.tip[lang] : t('Try another term or clear the search.');
    const id = entry?.tool.button;
    const control = id && document.getElementById(id);
    const mapOnly = ['topics-tool','free-canvas','add-stop','draw-view'].includes(id);
    launch.hidden = !control || control.disabled || control.hidden ||
      (mapOnly && document.body.dataset.editorView === 'slides');
    launch.querySelector('span').textContent = control?.getAttribute('aria-label') ||
      control?.textContent.trim() || t('Open tool');
    launch.onclick = () => {
      if (!control?.isConnected || control.disabled || control.hidden) return;
      dialog.close();
      dialog.remove();
      control.click();
    };
  }
  function filter() {
    const query = fold(search.value.trim());
    const words = query.split(/\s+/);
    matches = [];
    for (const entry of entries.values()) {
      const match = words.every(word => entry.words.includes(word));
      entry.mobile.hidden = !match;
      entry.leaf.classList.toggle('fm-muted',!match);
      entry.leaf.setAttribute('aria-disabled',String(!match));
      if (match) matches.push(entry);
    }
    for (const [i, topic] of topics.entries()) {
      const empty = !matches.some(e => e.topic === topic);
      find('.fm-tree').children[i].hidden = empty;
      find(`[data-topic="${topic.id}"]`).classList.toggle('fm-inactive',empty);
    }
    find('#fm-count').textContent = t(matches.length === 1 ? '{0} result' : '{0} results',matches.length);
    find('.fm-body').scrollTop = 0;
    const preferred = query ? matches.find(e => e.tool.label.some(label => fold(label).includes(query)))
      : entries.get(matchMedia('(max-width: 980px), (pointer: coarse)').matches ? 'start-0' : 'zoom-0');
    select(preferred || matches[0]);
  }
  function focusEntry(entry) {
    if (!entry) return;
    select(entry);
    const node = entry.mobile.offsetWidth ? entry.mobile : entry.leaf;
    node.focus({preventScroll:true});
    node.scrollIntoView({block:'nearest'});
  }
  search.oninput = filter;
  find('.fm-body').onclick = event => {
    const target = event.target.closest('[data-tool],[data-branch]');
    if (!target) return;
    const entry = matches.find(e => e.key === target.dataset.tool || e.topic.id === target.dataset.branch);
    if (entry) select(entry);
  };
  dialog.onkeydown = event => {
    event.stopPropagation();
    const item = entries.get(event.target.dataset.tool);
    if (event.target === search && ['Enter','ArrowDown'].includes(event.key)) {
      event.preventDefault();
      focusEntry(selected);
    } else if (item && ['Enter',' '].includes(event.key)) {
      event.preventDefault();
      select(item);
      if (!launch.hidden) launch.focus();
    } else if (item && ['ArrowDown','ArrowUp','ArrowLeft','ArrowRight'].includes(event.key)) {
      event.preventDefault();
      const direction = ['ArrowUp','ArrowLeft'].includes(event.key) ? -1 : 1;
      focusEntry(matches[(matches.indexOf(item)+direction+matches.length) % matches.length]);
    }
  };
  find('header button').onclick = () => dialog.close();
  dialog.onclose = () => dialog.remove();
  filter();
  document.body.append(dialog);
  dialog.showModal();
}
