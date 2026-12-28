import { bindMarkup, t } from '../i18n/index.js';
import { backdropStyle } from '../core/model.js';

const styles = [
  { id: 'spectrum', name: 'Spectrum', font: 'system-ui', type: 'System sans', palette: ['violet', 'aqua', 'amber', 'coral', 'white'] },
  { id: 'tidepool', name: 'Tidepool', font: 'Trebuchet MS', type: 'Humanist sans', palette: ['aqua', 'white', 'aqua'] },
  { id: 'paper', name: 'Paper & Ink', font: 'Georgia', type: 'Editorial serif', palette: ['white'] },
  { id: 'daybreak', name: 'Daybreak', font: 'Verdana', type: 'Clear sans', palette: ['amber', 'coral', 'white'] },
  { id: 'midnight', name: 'Midnight', font: 'Courier New', type: 'Monospace', palette: ['violet'] },
];

const fontStacks = {
  Arial: 'Arial, sans-serif',
  Georgia: 'Georgia, Times New Roman, serif',
  Verdana: 'Verdana, Arial, sans-serif',
  'Courier New': 'Courier New, Liberation Mono, monospace',
  'Times New Roman': 'Times New Roman, serif',
  'Trebuchet MS': 'Trebuchet MS, Arial, sans-serif',
};

export function styleFontStack(family) {
  return Object.hasOwn(fontStacks, family) ? fontStacks[family] : 'system-ui';
}

// Approximate the lightest and darkest parts of the existing frame gradients.
const backgrounds = {
  violet: ['#251971', '#7060de'],
  aqua: ['#79e1d0', '#c0f7ed'],
  amber: ['#ffc96f', '#fff1bd'],
  coral: ['#ffabae', '#ffe3e3'],
  white: ['#e3e7fa', '#ffffff'],
};

const darkInk = '#26233e';
const lightInk = '#ffffff';
const standardInk = theme => theme === 'violet' ? lightInk : darkInk;
const chartPart = item => item.groupId?.startsWith('chart-') || item.id?.startsWith('plot-');
const plainText = item => item.type === 'text' && !item.locked && !item.runs?.length && !chartPart(item);

function channels(hex) {
  return [1, 3, 5].map(start => parseInt(hex.slice(start, start + 2), 16) / 255);
}

function luminance(channels) {
  const [r, g, b] = channels.map(value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4);
  return .2126 * r + .7152 * g + .0722 * b;
}

function contrast(ink, opacity, theme) {
  if (!/^#[a-f\d]{6}$/i.test(ink)) return Infinity;
  const foreground = channels(ink);
  return Math.min(...(backgrounds[theme] ?? backgrounds.white).map(color => {
    const background = channels(color);
    const blended = luminance(background.map((value, i) => value * (1 - opacity) + foreground[i] * opacity));
    const base = luminance(background);
    return (Math.max(base, blended) + .05) / (Math.min(base, blended) + .05);
  }));
}

function coversText(backing, text) {
  return backing.type === 'shape' && !backing.rotation && !text.rotation && (backing.opacity ?? 100) === 100 &&
    backing.x <= text.x - 8 && backing.y <= text.y - 8 &&
    backing.x + backing.w >= text.x + text.w + 8 && backing.y + backing.h >= text.y + text.h + 8;
}

function extent(item) {
  const { x, y, w, h, rotation } = item;
  if (!rotation) return item;
  const angle = rotation * Math.PI / 180;
  const sine = Math.abs(Math.sin(angle)), cosine = Math.abs(Math.cos(angle));
  const width = w * cosine + h * sine;
  const height = w * sine + h * cosine;
  return { x: x + (w - width) / 2, y: y + (h - height) / 2, w: width, h: height };
}

function overlaps(first, second) {
  const a = extent(first), b = extent(second);
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function frameStyle(frame, targetTheme, font) {
  const items = frame.items ?? [];
  const backings = [];
  const colors = new Map();
  let theme = frame.backdrop ? frame.theme : targetTheme;
  if (theme !== frame.theme) {
    for (const item of items) {
      if (item.type !== 'text') {
        if (item.opacity !== 0) backings.push(item);
        continue;
      }
      if (!item.text || item.opacity === 0 || backings.some(backing => coversText(backing, item))) continue;
      const canAdaptInk = plainText(item) && item.color === standardInk(frame.theme) &&
        !backings.some(backing => overlaps(backing, item));
      const ink = canAdaptInk ? standardInk(theme) : item.color;
      const opacity = (item.opacity ?? 100) / 100;
      const colorPairs = [[item.color, ink], ...(item.runs ?? []).filter(run => run.color).map(run => [run.color, run.color])];
      if (colorPairs.some(([before, after]) =>
        contrast(after, opacity, theme) + .01 < Math.min(4.5, contrast(before, opacity, frame.theme)))) {
        theme = frame.theme;
        colors.clear();
        break;
      }
      if (ink !== item.color) colors.set(item, ink);
    }
  }

  let texts = 0;
  let inks = 0;
  const updated = items.map(item => {
    if (!plainText(item)) return item;
    const color = colors.get(item) ?? item.color;
    if (item.fontFamily === font && item.color === color) return item;
    texts++;
    if (item.color !== color) inks++;
    return { ...item, fontFamily: font, color };
  });
  const changedColor = theme !== frame.theme;
  return {
    frame: changedColor || texts ? { ...frame, theme, items: texts ? updated : items } : frame,
    changedColor,
    keptColor: theme !== targetTheme,
    texts,
    inks,
  };
}

function stylePlan(deck, style, includeFreeText) {
  let index = 0;
  let frameColors = 0;
  let keptColors = 0;
  let textBoxes = 0;
  let freeTextBoxes = 0;
  let adaptedInks = 0;
  const frames = (deck.frames ?? []).map(frame => {
    if (frame.locked || (frame.free && !includeFreeText)) return frame;
    const target = frame.free ? frame.theme : style.palette[index++ % style.palette.length];
    const result = frameStyle(frame, target, style.font);
    frameColors += Number(result.changedColor);
    keptColors += Number(result.keptColor);
    textBoxes += result.texts;
    if (frame.free) freeTextBoxes += result.texts;
    adaptedInks += result.inks;
    return result.frame;
  });
  return {
    deck: frameColors || textBoxes ? { ...deck, frames } : deck,
    frameColors, textBoxes, freeTextBoxes, keptColors, adaptedInks,
  };
}

export function applyStyle(deck, styleId, includeFreeText = false) {
  const style = styles.find(candidate => candidate.id === styleId);
  return style ? stylePlan(deck, style, includeFreeText).deck : deck;
}

function describeCount(count, noun, plural = noun + 's') {
  return t('{0} ' + (count === 1 ? noun : plural), count);
}

function createDialog() {
  const dialog = document.createElement('dialog');
  dialog.className = 'utility-dialog';
  dialog.id = 'deck-styles-dialog';
  dialog.setAttribute('aria-labelledby', 'deck-styles-heading');
  dialog.setAttribute('aria-describedby', 'deck-styles-intro');
  dialog.innerHTML = `
    <div class="styleset-heading">
      <div>
        <h2 id="deck-styles-heading">Deck styles</h2>
        <p id="deck-styles-intro">Preview a palette and typeface for this presentation.</p>
      </div>
      <button id="styleset-close" class="styleset-icon-button" type="button" aria-label="Close deck styles">
        <svg class="icon" aria-hidden="true"><use href="#i-close"/></svg>
      </button>
    </div>
    <div class="styleset-body">
      <fieldset class="styleset-options">
        <legend class="sr-only">Choose a style</legend>
        ${styles.map(style => `
          <label class="styleset-option">
            <input name="orbit-styleset" type="radio" value="${style.id}">
            <span class="styleset-option-palette" aria-hidden="true">
              ${style.palette.slice(0, 3).map(theme => `<span class="theme-${theme}"></span>`).join('')}
            </span>
            <span class="styleset-option-copy"><strong>${style.name}</strong><small>${style.type}</small></span>
            <svg class="icon styleset-check" aria-hidden="true"><use href="#i-check"/></svg>
          </label>
        `).join('')}
      </fieldset>
      <section class="styleset-preview" aria-labelledby="styleset-preview-title">
        <div class="styleset-preview-header">
          <h3 id="styleset-preview-title">Preview</h3>
          <span id="styleset-preview-count"></span>
        </div>
        <ol id="styleset-preview-frames" class="styleset-preview-frames"></ol>
        <div class="styleset-type">
          <span id="styleset-letter" aria-hidden="true">Aa</span>
          <div><strong id="styleset-font"></strong><small>Plain text boxes</small></div>
        </div>
        <label id="styleset-free-toggle" class="styleset-free-toggle" hidden>
          <input id="styleset-include-free" type="checkbox">
          <span>Also change free text fonts</span>
        </label>
        <p id="styleset-impact" role="status" aria-atomic="true"></p>
      </section>
    </div>
    <div class="styleset-footer">
      <span>Apply with one undo step.</span>
      <button id="styleset-cancel" type="button">Cancel</button>
      <button id="styleset-apply" type="button">Apply style</button>
    </div>`;
  document.body.append(dialog);
  bindMarkup(dialog, { live: true });
  return dialog;
}

function populatePreview(dialog, style, plan, includeFreeText) {
  const find = id => dialog.querySelector('#' + id);
  const frames = plan.deck.frames.filter(frame => !frame.free);
  const samples = frames.slice(0, 3);
  const freeSample = plan.deck.frames.find(frame =>
    frame.free && !frame.locked && frame.items?.some(plainText))?.items.find(plainText);
  find('styleset-free-toggle').hidden = !freeSample;
  const previews = find('styleset-preview-frames');
  previews.dataset.count = samples.length;
  previews.replaceChildren(...samples.map(frame => {
    const sample = document.createElement('li');
    const theme = Object.hasOwn(backgrounds, frame.theme) ? frame.theme : 'white';
    sample.className = 'styleset-frame theme-' + theme;
    if (frame.backdrop) sample.style.cssText = backdropStyle(frame.backdrop);
    const title = document.createElement('strong');
    title.textContent = frame.title || t('Untitled frame');
    sample.append(title);
    return sample;
  }));
  if (!samples.length) {
    const empty = document.createElement('li');
    if (includeFreeText && freeSample) {
      empty.className = 'styleset-free-sample';
      const text = document.createElement('span');
      text.style.fontFamily = styleFontStack(style.font);
      text.textContent = freeSample.text || 'Aa';
      empty.append(text);
    } else {
      empty.className = 'styleset-preview-empty';
      empty.textContent = freeSample ? t('Enable free text styling to preview a text box.') : t('Add a frame to use deck styles.');
    }
    previews.append(empty);
  }
  find('styleset-preview-count').textContent = samples.length
    ? (samples.length < frames.length ? t('{0} of {1}', samples.length, describeCount(frames.length, 'frame')) : describeCount(samples.length, 'frame'))
    : includeFreeText && freeSample ? t('Free canvas') : '';
  find('styleset-letter').style.fontFamily = styleFontStack(style.font);
  find('styleset-font').textContent = style.font === 'system-ui' ? t('System sans') : style.font;
  let textChanges = plan.textBoxes ? describeCount(plan.textBoxes, 'text box', 'text boxes') : '';
  if (plan.freeTextBoxes) {
    textChanges += plan.freeTextBoxes === plan.textBoxes
      ? (' ' + t('on the free canvas'))
      : t(', including {0} on the free canvas', plan.freeTextBoxes);
  }
  const changes = [
    plan.frameColors ? describeCount(plan.frameColors, 'frame color') : '',
    textChanges,
  ].filter(Boolean);
  const details = [
    changes.length ? t('Changes {0}.', changes.join(' ' + t('and') + ' ')) : samples.length ? t('This style has no changes to apply.') : '',
    plan.adaptedInks ? t('Standard text colors adapt to the palette.') : '',
    plan.keptColors ? t('Contrast checks excluded {0}.', describeCount(plan.keptColors, 'frame color')) : '',
  ].filter(Boolean);
  find('styleset-impact').textContent = details.join(' ');
}

export function setupStyles({ getDeck, apply, closeMenu, notify }) {
  const trigger = document.getElementById('deck-styles');
  if (!trigger) return;
  let dialog;
  let selected = styles[0];
  const find = id => dialog.querySelector('#' + id);
  function refresh() {
    const deck = getDeck();
    const includeFreeText = find('styleset-include-free').checked;
    const plan = stylePlan(deck, selected, includeFreeText);
    populatePreview(dialog, selected, plan, includeFreeText);
    find('styleset-apply').disabled = deck === plan.deck;
  }
  trigger.addEventListener('click', () => {
    if (!dialog) {
      dialog = createDialog();
      dialog.querySelector('input').checked = true;
      for (const radio of dialog.querySelectorAll('input[type="radio"]')) {
        radio.addEventListener('change', () => {
          selected = styles.find(style => style.id === radio.value);
          refresh();
        });
      }
      find('styleset-include-free').onchange = refresh;
      find('styleset-close').onclick = find('styleset-cancel').onclick = () => dialog.close();
      dialog.addEventListener('close', () => document.getElementById('file-toggle')?.focus());
      find('styleset-apply').onclick = () => {
        const deck = getDeck();
        const nextDeck = applyStyle(deck, selected.id, find('styleset-include-free').checked);
        if (deck === nextDeck) return refresh();
        dialog.close();
        apply(() => { deck.frames = nextDeck.frames; });
        notify(`Applied ${selected.name}.`);
      };
    }
    closeMenu();
    find('styleset-include-free').checked = false;
    refresh();
    dialog.showModal();
    dialog.querySelector('input:checked').focus();
  });
}
