import { language, t } from '../i18n/index.js';
import { chapterHeading, chapterPositions, normalizeHeadingRule } from './chapter-headings.js';

// The planner and section inspector edit detached drafts. In particular,
// typing into a template never records a series of per-slide undo steps.
export function headingControls(initial, change) {
  const box = document.createElement('div');
  box.className = 'chapter-heading-controls';
  box.innerHTML = `
    <label>${t('Small heading')}
      <select class="chapter-heading-mode">
        <option value="de">FOLIE / 01</option>
        <option value="en">SLIDE / 01</option>
        <option value="custom">${t('Custom template')}</option>
        <option value="none">${t('No small heading')}</option>
      </select>
    </label>
    <label>${t('Numbering')}
      <select class="chapter-numbering">
        <option value="continuous">${t('Continuous')}</option>
        <option value="restart">${t('Start at 01')}</option>
      </select>
    </label>
    <label class="chapter-template">${t('Heading template')}
      <input maxlength="160" dir="auto" required>
      <small>${t('{chapter} inserts the chapter name. {n} inserts the number.')}</small>
    </label>`;
  const mode = box.querySelector('.chapter-heading-mode');
  const numbering = box.querySelector('.chapter-numbering');
  const template = box.querySelector('input');
  const hint = box.querySelector('small');
  const help = hint.textContent;
  mode.value = initial?.mode ?? language;
  numbering.value = initial?.restart ? 'restart' : 'continuous';
  template.value = initial?.template ?? t('{chapter} / {n}');
  function read() {
    template.parentElement.hidden = mode.value !== 'custom';
    numbering.parentElement.hidden = mode.value === 'none';
    template.disabled = template.parentElement.hidden;
    const invalid = !template.disabled && !template.value.trim();
    template.setAttribute('aria-invalid', String(invalid));
    hint.textContent = invalid ? t('Enter a template or choose “No small heading”.') : help;
    return { mode: mode.value, restart: numbering.value === 'restart', template: template.value };
  }
  read();
  mode.onchange = numbering.onchange = template.oninput = () => change(read());
  return box;
}

export function sectionHeadingEditor(container, deck, section, mutate) {
  const rows = [...chapterPositions(deck).values()].filter(row => row.section === section);
  const managed = rows.filter(row => row.frame.generatedEyebrow != null);
  const count = t('{0} automatic · {1} unchanged (custom or imported)', managed.length, rows.length - managed.length);
  const example = document.createElement('p');
  example.className = 'inspector-hint';
  example.setAttribute('role', 'status');
  const apply = document.createElement('button');
  apply.className = 'secondary-button';
  apply.textContent = t('Apply to chapter');
  let draft = section.headingRule ?? { mode: language };
  function preview(value) {
    draft = normalizeHeadingRule(value);
    apply.disabled = !draft || JSON.stringify(draft) === JSON.stringify(section.headingRule);
    const heading = draft && managed.length ? chapterHeading(draft, managed[0]) || t('No small heading') : '';
    example.textContent = count + (heading ? ' · ' + heading : '');
    if (!managed.length) example.textContent += ' · ' + t('Applies to new slides in this section.');
  }
  apply.onclick = () => mutate(() => { section.headingRule = draft; });
  container.replaceChildren(headingControls(draft, preview), example, apply);
  preview(draft);
  return () => preview(draft);
}
