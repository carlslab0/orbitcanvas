import { t } from '../i18n/index.js';
import { creativeChoices } from './ai-creative-settings.js';
import { designPalette } from './ai-palettes.js';
import { lookLibrary } from './ai-look-library.js';

export function savedLooks(inReview) {
  const section = inReview ? 'saved-looks' : 'use-saved';
  return `<details id="ai-${section}" class="ai-look-shelf" ${inReview ? '' : 'hidden'}>
    <summary>Saved looks</summary>
    <p>Keep up to 12 designs in this browser. Text, pictures and individual slide edits aren’t saved.</p>
    <div id="ai-${inReview ? 'review' : 'create'}-library"></div>
  </details>`;
}

const style = {auto:'Auto',slides:'Classic slides',zoom:'Zoom map'};
const library = lookLibrary();

function paint(theme) {
  const {dark,accent,light,pop} = designPalette(theme);
  const swatch = document.createElement('span');
  swatch.className = 'ai-palette';
  swatch.setAttribute('aria-hidden','true');
  swatch.style.background = 'linear-gradient(90deg,' + dark + ' 25%,' + accent + ' 25% 50%,' +
    light + ' 50% 75%,' + pop + ' 75%)';
  return swatch;
}

function label(row) {
  const parts = [creativeChoices.direction[row.direction],row.theme,style[row.presentationStyle],row.motion];
  if (row.pace !== 'auto' && row.motion !== 'None') parts.push(creativeChoices.pace[row.pace]);
  return parts.map(part=>t(part)).join(' · ') + ' · #' + row.variation;
}

export function setupShelf(dialog,el,inReview,use) {
  const host = el(inReview ? 'saved-looks' : 'use-saved');
  const list = el(inReview ? 'review-library' : 'create-library');
  const failed = () => t('Saved looks are unavailable. Check storage permissions and free space.');
  function update() {
    list.replaceChildren();
    let rows;
    try { rows = library.list(); }
    catch {
      list.textContent = failed();
      return;
    }
    host.hidden = !inReview && !rows.length;
    if (!rows.length) list.textContent = t('No saved looks yet.');
    for (const row of rows) {
      const item = document.createElement('div');
      const apply = document.createElement('button'), remove = document.createElement('button');
      apply.type = remove.type = 'button';
      apply.dataset.useLook = remove.dataset.removeLook = row.id;
      const name = label(row);
      apply.append(paint(row.theme),document.createTextNode(name));
      apply.onclick = () => {
        use(row);
        host.open = false;
        host.querySelector('summary').focus({preventScroll:true});
      };
      remove.className = 'ai-link';
      remove.textContent = t('Remove');
      remove.setAttribute('aria-label',t('Remove') + ' · ' + name);
      remove.onclick = () => {
        try {
          library.remove(row.id);
          dialog.dispatchEvent(new Event('looks-changed'));
          (host.hidden ? el('mix') : host.querySelector('summary')).focus({preventScroll:true});
        } catch { list.textContent = failed(); }
      };
      item.append(apply,remove);
      list.append(item);
    }
  }
  dialog.addEventListener('looks-changed',update);
  host.ontoggle = () => { if (host.open) update(); };
  update();
  return {
    save(settings) {
      try {
        const row = library.save(settings);
        dialog.dispatchEvent(new Event('looks-changed'));
        return t('Look saved in this browser.') + ' ' + label(row);
      } catch { return failed(); }
    }
  };
}
