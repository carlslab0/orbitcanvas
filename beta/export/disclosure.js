import { t } from '../i18n/index.js';
import { pictureSource } from '../canvas/linked-pictures.js';

// Interactive audience HTML includes originals, even on frames outside the route.
export function mediaDisclosure(deck) {
  let images = 0, clips = 0;
  let backgrounds = Number(deck.backdrop?.kind === 'photo');
  for (const frame of deck.frames) {
    if (frame.backdrop?.kind === 'photo') backgrounds++;
    for (const item of frame.items) {
      if (!item.src) continue;
      if (item.type === 'image' && pictureSource(item.src) && (item.zoom != null || item.cropX != null ||
          item.cropY != null || item.mask)) images++;
      if ((item.type === 'audio' || item.type === 'video') && (item.clipStart || item.clipEnd)) clips++;
    }
  }
  const sources = [
    images && t(images === 1 ? '{0} cropped or masked image' : '{0} cropped or masked images', images),
    backgrounds && t(backgrounds === 1 ? '{0} background photo' : '{0} background photos', backgrounds),
    clips && t(clips === 1 ? '{0} trimmed clip' : '{0} trimmed clips', clips),
  ].filter(Boolean);
  return sources.length ? (t('Originals included for') + ' ') + sources.join(', ') +
    t('. Recipients can recover hidden areas or trimmed sections. Replace sensitive files first.') : '';
}
