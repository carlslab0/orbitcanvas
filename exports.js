// The input is the same presentation viewport shown to the audience.
// Keep the browser's own text layout, effects, crops, gradients and SVG paths.
export async function slideCanvas({ html, width, height, className = '' }, css, scale = 1) {
  const stage = document.createElement('div');
  stage.className = 'presentation ' + className;
  stage.style.cssText = `position:relative;width:${width}px;height:${height}px;transform-origin:0 0;transform:scale(${scale})`;
  const style = document.createElement('style');
  style.textContent = css;
  const viewport = document.createElement('div');
  viewport.className = 'viewport';
  viewport.innerHTML = html;
  viewport.querySelectorAll('.frame-jump').forEach(button => button.remove());
  stage.append(style, viewport);

  return rasterStage(stage, width, height, scale);
}

// Video can reuse the same parsed DOM, serializer, image and pixel buffer for
// thousands of consecutive frames. A slide export uses a one-shot surface.
export async function rasterStage(stage, width, height, scale = 1, {
  image = new Image(), canvas = document.createElement('canvas'), serializer = new XMLSerializer(),
} = {}) {
  // Serialize HTML as XHTML so embedded images and inline SVG are valid XML.
  const content = serializer.serializeToString(stage);
  // Keep the 1280 × 720 layout. Scale vectors and glyphs before rasterization.
  // Scaling inside the foreignObject keeps WebKit's viewport and transforms
  // in the same coordinate system, including for large PNG exports.
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width * scale}" height="${height * scale}">
    <foreignObject width="100%" height="100%">${content}</foreignObject></svg>`;
  image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  await image.decode();
  if (canvas.width !== width * scale) canvas.width = width * scale;
  if (canvas.height !== height * scale) canvas.height = height * scale;
  const context = canvas.getContext('2d');
  context.clearRect(0,0,canvas.width,canvas.height);
  // WebKit can resolve the SVG decode before nested CSS background
  // images are painted. Rasterize at the final size first. Switching sizes
  // would start a fresh layout of the SVG and its embedded assets.
  if (content.includes('data:image/')) {
    context.drawImage(image, 0, 0);
    context.getImageData(0, 0, 1, 1);
    await new Promise(resolve => {
      const fallback = setTimeout(resolve, 150);
      requestAnimationFrame(() => requestAnimationFrame(() => {
        clearTimeout(fallback);
        resolve();
      }));
    });
    context.clearRect(0, 0, canvas.width, canvas.height);
  }
  context.drawImage(image, 0, 0);
  image.removeAttribute('src');
  return canvas;
}

export function slideStyles() {
  const sheet = document.getElementById('portable-styles')?.sheet ?? [...document.styleSheets].find(sheet => sheet.href?.endsWith('/styles.css'));
  if (!sheet) throw new Error('The presentation styles are missing.');
  return [...sheet.cssRules].map(rule => rule.cssText).join('\n');
}

async function snapshot(slide, css) {
  return (await slideCanvas(slide, css)).toDataURL('image/jpeg', 0.96);
}

export async function slidePng(slide, scale = 1) {
  if (![1, 1.5, 3].includes(scale)) throw new Error('Choose HD, Full HD or 4K.');
  const canvas = await slideCanvas(slide, slideStyles(), scale);
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Cannot create a PNG.')), 'image/png');
  });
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

async function powerpointDeck() {
  if (!window.JSZip) await loadVendor('jszip.min.js');
  if (!window.PptxGenJS) await loadVendor('pptxgen.min.js');
  const deck = new window.PptxGenJS();
  deck.layout = 'LAYOUT_WIDE';
  deck.author = 'Orbit';
  deck.company = 'Orbit';
  return deck;
}

async function powerpoint(images) {
  const deck = await powerpointDeck();
  images.forEach((data, i) => {
    deck.addSlide().addImage({ data, x: 0, y: 0, w: '100%', h: '100%', altText: 'Story stop ' + (i + 1) });
  });
  return deck.write({ outputType: 'blob' });
}

export async function exportSlides(format, slides, title, { scale = 1, fixedSlides } = {}) {
  const reports = [];
  if (!slides.length) throw new Error('Add a story stop before exporting.');
  let blob, suffix = '.' + format;
  if (format === 'png') {
    const [slide] = slides;
    blob = await slidePng(slide, scale);
  } else if (format === 'pptx-editable') {
    const { editableSlides } = await import('./editable.js');
    const css = slideStyles();
    blob = await editableSlides(await powerpointDeck(), slides, slide => snapshot(slide, css), { reports, fixedSlides });
    suffix = '-editable.pptx';
  } else {
    const css = slideStyles();
    const inspect = format === 'pptx' ? (await import('./editable.js')).fixedSlideReport : null;
    const images = [];
    let width, height;
    for (const slide of slides) {
      width ??= slide.width;
      height ??= slide.height;
      if (inspect) reports.push({ number: reports.length + 1, rows: await inspect(slide) });
      images.push(await snapshot(slide, css));
    }
    blob = format === 'pptx' ? await powerpoint(images) : slidePdf(images, width, height);
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = (title || 'Orbit').replace(/[\\/:*?"<>|]/g, '-') + suffix;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  return reports;
}
