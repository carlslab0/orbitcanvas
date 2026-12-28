import { t } from '../i18n/index.js';
const languages = [
  'Afrikaans', 'Albanian', 'Arabic', 'Armenian', 'Azerbaijani', 'Basque', 'Bengali',
  'Bulgarian', 'Catalan', 'Chinese (Simplified)', 'Chinese (Traditional)', 'Croatian',
  'Czech', 'Danish', 'Dutch', 'English', 'Estonian', 'Filipino', 'Finnish', 'French',
  'French (Canada)', 'Galician', 'Georgian', 'German', 'Greek', 'Gujarati', 'Hebrew',
  'Hindi', 'Hungarian', 'Icelandic', 'Indonesian', 'Irish', 'Italian', 'Japanese',
  'Kannada', 'Korean', 'Latvian', 'Lithuanian', 'Malay', 'Malayalam', 'Marathi',
  'Norwegian', 'Persian', 'Polish', 'Portuguese (Brazil)', 'Portuguese (Portugal)',
  'Punjabi', 'Romanian', 'Russian', 'Serbian', 'Slovak', 'Slovenian', 'Spanish',
  'Spanish (Latin America)', 'Swahili', 'Swedish', 'Tamil', 'Telugu', 'Thai',
  'Turkish', 'Ukrainian', 'Urdu', 'Vietnamese', 'Welsh'
];

export const revisionOptions = `
  <div id="ai-revision-options" hidden>
    <div class="ai-revision-row">
      <label>Action<select id="ai-action">
        <option value="improve">Improve wording</option>
        <option value="translate">Translate</option>
        <option value="shorten">Shorten</option>
        <option value="custom">Custom instructions</option>
      </select></label>
      <label hidden>Translate to<select id="ai-target-language">
        ${languages.map(name => '<option>' + name + '</option>').join('')}
        <option value="custom">Other language…</option>
      </select></label>
      <label hidden>Language or region<input id="ai-custom-language" type="text" dir="auto"
        placeholder="e.g. Swiss German" maxlength="64" autocomplete="off"></label>
      <label>Scope<select id="ai-revision-scope">
        <option value="all">Whole deck</option>
        <option value="selected">Selected frames</option>
        <option value="custom">Choose frames…</option>
      </select></label>
    </div>
    <div id="ai-revision-frames" role="group" aria-label="Choose frames to revise" hidden></div>
    <div class="ai-revision-checks">
      <label><input id="ai-include-structure" type="checkbox" checked>
        <span>Deck and story titles, connection labels</span></label>
      <label><input id="ai-include-notes" type="checkbox" autocomplete="off">
        Private speaker notes (active story)</label>
    </div>
    <p>Locked objects and charts stay unchanged. Edits to shared frames appear in every route that uses them.</p>
  </div>`;

export function setupRevisionOptions(el, {deck, selection = [], refresh}) {
  const action = el('action'), target = el('target-language'), custom = el('custom-language');
  const scope = el('revision-scope'), list = el('revision-frames');
  const structure = el('include-structure'), notes = el('include-notes');
  const selected = new Set(selection);
  const ids = deck.frames.filter(frame => selected.has(frame.id)).map(frame => frame.id);
  const selectedOption = scope.querySelector('[value=selected]');
  selectedOption.disabled = !ids.length;
  selectedOption.textContent = ids.length === 1 ? t('Selected frame') : t('Selected frames (') + ids.length + ')';
  let number = 0;
  const checks = deck.frames.map(frame => {
    const row = document.createElement('label'), box = document.createElement('input');
    const name = document.createElement('span');
    box.type = 'checkbox';
    box.value = frame.id;
    name.dir = 'auto';
    name.textContent = frame.free ? t('Free canvas') : ++number + '. ' + (frame.title || t('Untitled frame'));
    row.append(box, name);
    list.append(row);
    return box;
  });

  function sync() {
    target.parentElement.hidden = action.value !== 'translate';
    custom.parentElement.hidden = action.value !== 'translate' || target.value !== 'custom';
    list.hidden = scope.value !== 'custom';
    structure.nextElementSibling.textContent = scope.value === 'all' ?
      t('Deck and story titles, connection labels') : t('Story stop titles for these frames');
  }
  function read() {
    return {
      action:action.value,
      target:target.value === 'custom' ? custom.value.trim() : target.value,
      frameIds:scope.value === 'all' ? undefined : scope.value === 'selected' ?
        [...ids] : checks.filter(box => box.checked).map(box => box.value),
      notes:notes.checked, structure:structure.checked
    };
  }
  function restore(entry) {
    action.value = ['improve','translate','shorten','custom'].includes(entry.action) ? entry.action : 'improve';
    const language = action.value === 'translate' && entry.target || 'German';
    target.value = languages.includes(language) ? language : 'custom';
    custom.value = target.value === 'custom' ? language : '';
    // History never grants access to notes or carries frame IDs across decks.
    scope.value = 'all';
    notes.checked = false;
    structure.checked = true;
    for (const box of checks) box.checked = false;
    sync();
  }
  restore({});
  el('revision-options').addEventListener('change', () => {
    sync();
    refresh();
  });
  custom.addEventListener('input', refresh);
  return {read, restore};
}
