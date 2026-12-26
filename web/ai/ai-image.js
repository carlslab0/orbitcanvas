import { cloudImage, customRouterImage, CLOUD_IMAGE_MODEL, CLOUD_IMAGE_MODELS, CLOUD_PROVIDER, routerBase } from './ai-cloud.js';

export const imageProvider = CLOUD_PROVIDER;
export function imageEstimate(model,count=1) {
  const cost = CLOUD_IMAGE_MODELS.find(item=>item.id===model).estimate * count;
  return '~$' + cost.toFixed(3).replace(/0$/,'');
}
export function imageModelSelect(id) {
  const options = CLOUD_IMAGE_MODELS.map(({id,name}) =>
    '<option value="' + id + '">' + name + ' · ' + imageEstimate(id) + '</option>');
  return '<label>Image model<select id="' + id + '">' + options.join('') + '</select></label>';
}

export const imagePanel = '<div id="ai-image-review" hidden><img alt="Generated image preview">' +
  '<label>Image description<input id="ai-alt" type="text" maxlength="160" autocomplete="off" spellcheck="false" dir="auto"></label>' +
  '<p>Describe the picture for readers using assistive technology. You can resize, crop or replace the picture after inserting it.</p>' +
  '<label>Insert into<select id="ai-image-destination"><option value="current">Current frame or canvas</option>' +
  '<option value="new">New frame in this story</option></select></label></div>';

export const draftImagePanel = '<details id="ai-illustrate">' +
  '<summary>Generate image</summary><p id="ai-image-info"></p>' +
  '<div id="ai-illustration-form">' + imageModelSelect('ai-illustration-model') +
  '<label>Image prompt<textarea id="ai-image-prompt" maxlength="1200" autocomplete="off" spellcheck="false" rows="2" dir="auto" placeholder="An ink drawing of a sapling in a terracotta pot"></textarea></label>' +
  '<div class="ai-line"><button id="ai-image-topic" class="ai-link">Use slide title</button>' +
  '<button id="ai-image-generate" class="secondary-button">Generate image</button></div>' +
  '<div id="ai-image-edit" hidden><label>Image description<input id="ai-image-alt" type="text" dir="auto" maxlength="160" autocomplete="off" spellcheck="false"></label>' +
  '<button class="ai-link" id="ai-image-remove">Restore built-in artwork</button></div></div></details>';

export function imageReady(mode, manual, connection) {
  return (mode === 'cloud' && !manual) ||
    (mode === 'custom' && connection?.baseURL === routerBase && !!connection.key);
}

export async function makeImage(prompt, connection, {signal,onStatus,model = CLOUD_IMAGE_MODEL}) {
  if (!prompt.trim() || prompt.length > 2000) throw Error('Describe the picture in up to 2,000 characters.');
  const controls = {signal,onStatus,model};
  const description = 'Create one original square illustration for a presentation. Center the subject. No captions, lettering or watermarks.\n' + prompt.trim();
  const url = connection ? await customRouterImage(description,{...controls,baseURL:connection.baseURL,key:connection.key}) :
    await cloudImage(description,controls);
  signal.throwIfAborted();
  const image = new Image();
  image.src = url;
  try { await image.decode(); } catch { throw Error('This picture could not be opened. Try generating a new one.'); }
  signal.throwIfAborted();
  const width = image.naturalWidth, height = image.naturalHeight;
  if (!width || !height || width * height > 16777216) throw Error('The image dimensions are unsupported.');
  // Re-encode locally, stripping external metadata and limiting the size of
  // each embedded picture so a series of illustrations fits in one project.
  const canvas = document.createElement('canvas'), scale = Math.min(1,1200/width,1200/height);
  canvas.width = Math.max(1,Math.round(width*scale));
  canvas.height = Math.max(1,Math.round(height*scale));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(image,0,0,canvas.width,canvas.height);
  const src = canvas.toDataURL('image/jpeg',.9);
  if (!src.startsWith('data:image/jpeg;base64,') || src.length > 2000000)
    throw Error('This image is too large to embed. Try a simpler prompt.');
  return {src,w:canvas.width,h:canvas.height,text:''};
}
