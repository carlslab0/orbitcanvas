import { t } from '../i18n/index.js';

// Only this in-memory map contains the downloaded bytes. Keep the original
// URL in editable projects and never assign it to an image or audience view.
const pictures = new Map();
let operation;

export function pictureSource(src) {
  return /^data:image\//i.test(src) ? src : pictures.get(src);
}

export function resetLinkedPictures() {
  operation?.abort();
  operation = undefined;
  pictures.clear();
}

async function download(src, limit, signal) {
  const response = await fetch(src, {
    credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', cache: 'no-store',
    signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
  });
  const type = response.headers.get('content-type')?.split(';')[0].trim();
  if (!response.ok || !/^image\/(png|jpeg|webp|gif)$/i.test(type)) {
    await response.body?.cancel();
    throw Error();
  }
  // Check the stream itself. Content-Length can be missing or compressed.
  const reader = response.body.getReader();
  const parts = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      throw Error();
    }
    parts.push(value);
  }
  const data = await new Promise((resolve, reject) => {
    const file = new FileReader();
    file.onload = () => resolve(file.result);
    file.onerror = reject;
    file.readAsDataURL(new Blob(parts, { type }));
  });
  const image = new Image();
  image.src = data;
  await image.decode();
  return { data, size };
}

export function linkedPictureMenu(button, deck, { close, repaint, notify }) {
  const sources = new Set();
  for (const frame of deck.frames) for (const item of frame.items) {
    if (item.type === 'image' && /^https?:/i.test(item.src)) sources.add(item.src);
  }
  button.hidden = !sources.size && !operation;
  if (button.hidden) return;
  const label = button.querySelector('span');
  label.textContent = operation ? t('Block linked pictures') : t('Load linked pictures…');
  button.onclick = async () => {
    if (operation) {
      resetLinkedPictures();
      close();
      repaint();
      return;
    }
    const sites = new Set([...sources].map(src => new URL(src).origin));
    const warning = t('Allow these sites to receive image requests and your IP address? This applies only to these pictures until you switch projects or reload.');
    if (!confirm(warning + '\n\n' + [...sites].join('\n'))) return;
    close();
    operation = new AbortController();
    const { signal } = operation;
    let remaining = 25 * 1024 ** 2;
    notify(t('Loading linked pictures…'));
    for (const src of sources) {
      if (signal.aborted || !remaining) break;
      try {
        const { data, size } = await download(src, Math.min(remaining, 2 * 1024 ** 2), signal);
        if (signal.aborted) return;
        remaining -= size;
        pictures.set(src, data);
      } catch {
        // A failed request leaves a placeholder. Never retry automatically.
      }
    }
    if (signal.aborted) return;
    if (!pictures.size) resetLinkedPictures();
    repaint();
    notify(pictures.size === sources.size ? t('Linked pictures loaded for this project.') :
      t('Some pictures could not be loaded. Replace them with local files.'));
  };
}
