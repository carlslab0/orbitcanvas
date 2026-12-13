// The input is the same presentation viewport shown to the audience.
// Keep the browser's own text layout, effects, crops, gradients and SVG paths.
async function snapshot({ html, width, height, className = '' }, css) {
  const stage = document.createElement('div');
  stage.className = 'presentation ' + className;
  stage.style.cssText = 'position:relative;width:100%;height:100%';
  const style = document.createElement('style');
  style.textContent = css;
  const viewport = document.createElement('div');
  viewport.className = 'viewport';
  viewport.innerHTML = html;
  viewport.querySelectorAll('.frame-jump').forEach(button => button.remove());
  stage.append(style, viewport);

  // Serialize HTML as XHTML so embedded images and inline SVG are valid XML.
  const content = new XMLSerializer().serializeToString(stage);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
    <foreignObject width="100%" height="100%">${content}</foreignObject></svg>`;
  const image = new Image();
  image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.getContext('2d').drawImage(image, 0, 0);
  return canvas.toDataURL('image/jpeg', 0.96);
}

// Minimal PDF 1.4 writer for full-page JPEGs. Use byte offsets, including
// the raw JPEG streams, when building the cross-reference table.
function slidePdf(images, width, height) {
  const parts = [];
  const offsets = [0];
  let length = 0;
  function append(bytes) {
    parts.push(bytes);
    length += bytes.length;
  }
  function object(dictionary, stream) {
    offsets.push(length);
    append(`${offsets.length - 1} 0 obj\n<< ${dictionary}`);
    if (stream) {
      append(` /Length ${stream.length} >>\nstream\n`);
      append(stream);
      append('\nendstream');
    } else append(' >>');
    append('\nendobj\n');
  }
  const w = width * .75;
  const h = height * .75;
  const pages = images.map((_, i) => (4 + 2 * i) + ' 0 R').join(' ');
  append('%PDF-1.4\n');
  append(new Uint8Array([37, 225, 226, 227, 228, 10]));
  object('/Type /Catalog /Pages 2 0 R');
  object(`/Type /Pages /Count ${images.length} /Kids [${pages}] /MediaBox [0 0 ${w} ${h}]`);
  object('', `q\n${w} 0 0 ${h} 0 0 cm\n/Slide Do\nQ`);
  images.forEach((url, i) => {
    object(`/Type /Page /Parent 2 0 R /Contents 3 0 R /Resources << /XObject << /Slide ${5 + 2 * i} 0 R >> >>`);
    const bytes = Uint8Array.from(atob(url.split(',')[1]), c => c.charCodeAt(0));
    object(`/Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode`, bytes);
  });
  const start = length;
  append(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  for (const offset of offsets.slice(1)) append(String(offset).padStart(10, '0') + ' 00000 n \n');
  append(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`);
  return new Blob(parts, { type: 'application/pdf' });
}

export async function loadVendor(file) {
  await new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = new URL('./assets/' + file, import.meta.url);
    script.onload = resolve;
    script.onerror = () => reject(new Error('Cannot load the PowerPoint exporter.'));
    document.head.append(script);
  });
}

async function powerpoint(images) {
  if (!window.JSZip) await loadVendor('jszip.min.js');
  if (!window.PptxGenJS) await loadVendor('pptxgen.min.js');
  const deck = new window.PptxGenJS();
  deck.layout = 'LAYOUT_WIDE';
  deck.author = 'Orbit';
  deck.company = 'Orbit';
  images.forEach((data, i) => {
    deck.addSlide().addImage({ data, x: 0, y: 0, w: '100%', h: '100%', altText: 'Story stop ' + (i + 1) });
  });
  return deck.write({ outputType: 'blob' });
}

export async function exportSlides(format, slides, title) {
  if (!slides.length) throw new Error('Add a story stop before exporting.');
  const sheet = document.getElementById('portable-styles')?.sheet ?? [...document.styleSheets].find(sheet => sheet.href?.endsWith('/styles.css'));
  if (!sheet) throw new Error('The presentation styles are missing.');
  const css = [...sheet.cssRules].map(rule => rule.cssText).join('\n');
  const images = [];
  for (const slide of slides) images.push(await snapshot(slide, css));
  const blob = format === 'pptx' ? await powerpoint(images) : slidePdf(images, slides[0].width, slides[0].height);
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = (title || 'Orbit').replace(/[\\/:*?"<>|]/g, '-') + '.' + format;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
