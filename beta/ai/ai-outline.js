import { t } from '../i18n/index.js';
import { outlineSource } from '../story/chapters.js';
import { creativeDirection, directSlides } from './ai-direction.js';

// Keep the author's outline as the review source. The model reply parser
// would treat consecutive titles as a title/detail pair and add chapters.
export function outlinePlan(outline, request = {}) {
  outline = typeof outline === 'string' ? outline.replace(/\r\n?/g, '\n') : '';
  const rows = outlineSource(outline);
  if (rows.length > 12) throw Error(t('Use up to 12 slides in one AI draft.'));
  // The designer caps details at 600 UTF-16 units even if the plain outline
  // has room for more. Keep the original text available for correction.
  const dense = rows.findIndex(row => row.frame.items[0]?.text.length > 600);
  if (dense !== -1)
    throw Error(t('Split the details of slide') + ' ' + (dense+1) + ' ' + t('across more slides.'));

  const plan = creativeDirection({...request, text:outline, table:null, localOutline:true});
  const specs = rows.map(() => ({}));
  directSlides(rows,specs,plan,outline);
  return {outline,specs,...plan};
}
