import german from './de.js';

// English source messages double as fallback keys. Never look up deck content.
export const languages = [
  { code: 'en', name: 'English', messages: { 'Stop generation': 'Stop', 'Polish text': 'Polish' } },
  { code: 'de', name: 'Deutsch', messages: german },
];

const storageKey = 'orbitcanvas.infinitezoom.orbit.ui.language';
const supported = code => languages.find(entry => entry.code === code);

export function resolveLanguage(choice, preferences = []) {
  if (supported(choice)) return choice;
  for (const tag of preferences) {
    const code = String(tag).toLowerCase().split(/[-_]/)[0];
    if (supported(code)) return code;
  }
  return 'en';
}

function preference() {
  if (typeof window === 'undefined') return 'auto';
  try {
    const saved = globalThis.localStorage?.getItem(storageKey);
    if (supported(saved)) return saved;
  } catch { /* Storage can be disabled, including in file: tabs. */ }
  return 'auto';
}

function systemLanguages() {
  const browser = globalThis.navigator;
  return browser?.languages?.length ? browser.languages : [browser?.language];
}

let choice = preference();
export let language = resolveLanguage(choice, systemLanguages());
let messages = supported(language).messages;

// Keep this function self-contained. The standalone player embeds it with a
// subset of the active dictionary. Arguments are inserted only after lookup.
export function t(key, ...args) {
  const text = Object.hasOwn(messages, key) ? messages[key] : key;
  return args.length ? text.replace(/\{(\d+)\}/g, (_, i) => args[i]) : text;
}

export function playerLanguage(script) {
  const subset = Object.fromEntries(Object.entries(messages).filter(([key]) => script.includes(key)));
  return 'const language = ' + JSON.stringify(language) + ';\nconst messages = ' + JSON.stringify(subset).replaceAll('<', '\\u003c') + ';\n' + t + '\n';
}

// Bind only the original, trusted markup, before inserting any project data.
// Retaining the source also lets a live switch skip fields taken over by JS.
const persistent = new Set();

export function bindMarkup(root, { live = false, rendered = false } = {}) {
  const sources = rendered ? new Map(Object.entries(messages).map(([key, text]) => [text, key])) : null;
  const bindings = [];
  function bind(node, name) {
    const original = node[name];
    const source = original.trim();
    const key = sources?.get(source) ?? source;
    if (!key || !languages.some(entry => Object.hasOwn(entry.messages, key))) return;
    let last = original;
    bindings.push(() => {
      if (node[name] !== last) return;
      last = original.replace(source, () => t(key));
      node[name] = last;
    });
  }
  function visit(element) {
    if (element.matches('svg, script, style, template, [translate=no]')) return;
    // The browser otherwise uses the translated caption as the option value.
    if (element.matches('option:not([value])')) element.setAttribute('value', element.value);
    for (const attr of ['title','placeholder','aria-label','aria-description','alt','data-touch-label']) {
      const node = element.getAttributeNode(attr);
      if (node) bind(node, 'value');
    }
    if (element.matches('textarea')) return;
    for (const child of element.childNodes) {
      if (child.nodeType === 3) bind(child, 'data');
      else if (child.nodeType === 1) visit(child);
    }
  }
  visit(root);
  const refresh = () => bindings.forEach(update => update());
  if (live) persistent.add(refresh);
  if (!rendered) refresh();
  return refresh;
}

export function setupLanguage(select, onChange) {
  const refresh = bindMarkup(document.documentElement);
  const automatic = new Option('', 'auto');
  select.replaceChildren(automatic, ...languages.map(({ code, name }) => {
    const option = new Option(name, code);
    option.lang = code;
    return option;
  }));
  function apply() {
    const previous = language;
    const preferences = systemLanguages();
    language = resolveLanguage(choice, preferences);
    messages = supported(language).messages;
    document.documentElement.lang = language;
    automatic.textContent = t('System ({0})', supported(resolveLanguage('auto', preferences)).name);
    select.value = choice;
    if (previous !== language) {
      refresh();
      for (const update of persistent) update();
      onChange();
    }
  }
  apply();
  select.addEventListener('change', () => {
    choice = select.value;
    try {
      if (choice === 'auto') localStorage.removeItem(storageKey);
      else localStorage.setItem(storageKey, choice);
    } catch { /* Keep the choice in this tab. */ }
    apply();
  });
  window.addEventListener('languagechange', apply);
}
