import { t } from '../i18n/index.js';

// Sniff the actual bytes and assign a raster MIME before handing the blob to
// the image decoder. The original bytes and metadata never enter a deck.
async function decodePhoto(file, maxEdge, preserveAlpha, convert) {
  if (file.size > 25 * 1024 * 1024) throw Error(t('Choose a photo under 25 MB.'));
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const starts = (...signature) => signature.every((n, i) => bytes[i] === n);
  const mime = starts(255, 216, 255) ? 'image/jpeg'
    : starts(137, 80, 78, 71, 13, 10, 26, 10) ? 'image/png'
    : starts(82, 73, 70, 70) && String.fromCharCode(...bytes.slice(8)) === 'WEBP' ? 'image/webp' : '';
  if (!mime) throw Error(t('Choose a JPEG, PNG or WebP photo.'));
  const url = URL.createObjectURL(file.slice(0, file.size, mime));
  const image = new Image();
  const canvas = document.createElement('canvas');
  try {
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = () => reject(Error(t('Could not read that photo. Try a different file.')));
      image.src = url;
    });
    const w = image.naturalWidth, h = image.naturalHeight;
    if (!w || !h || w * h > 50000000) throw Error(t('Choose a photo up to 50 megapixels.'));
    const ratio = Math.min(1, maxEdge / Math.max(w, h));
    canvas.width = Math.max(1, Math.round(w * ratio));
    canvas.height = Math.max(1, Math.round(h * ratio));
    const alpha = preserveAlpha && mime !== 'image/jpeg';
    const context = canvas.getContext('2d', { alpha });
    if (!context) throw Error(t('Could not resize the photo. Try a smaller file.'));
    if (!alpha) {
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
    }
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return convert(canvas, context, alpha);
  } finally {
    URL.revokeObjectURL(url);
    image.removeAttribute('src');
    canvas.width = canvas.height = 0;
  }
}

// Trace the resized pixels directly, without introducing compression artifacts.
export function readPhotoPixels(file, maxEdge) {
  return decodePhoto(file, maxEdge, true, (canvas, context) =>
    context.getImageData(0, 0, canvas.width, canvas.height));
}

export function readPhoto(file,{maxEdge=2048,maxLength=4200000,preserveAlpha=false}={}) {
  return decodePhoto(file, maxEdge, preserveAlpha, (canvas, context, alpha) => {
    for (const quality of [.86, .7, .52]) {
      // Browsers without WebP encoding return PNG. Both preserve cutouts.
      const data = canvas.toDataURL(alpha ? 'image/webp' : 'image/jpeg', quality);
      const valid = alpha ? /^data:image\/(webp|png);base64,/.test(data) : data.startsWith('data:image/jpeg;base64,');
      if (valid && data.length < maxLength)
        return {src:data,w:canvas.width,h:canvas.height};
    }
    throw Error(t('Could not fit that photo in the deck. Try a smaller image.'));
  });
}
