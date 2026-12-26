import { linkTarget } from './reading.js';

// PDF dictionaries are ASCII. Encode text strings as UTF-16BE, including
// surrogate pairs. URI actions instead use the percent-encoded ASCII URL.
const hex = n => n.toString(16).padStart(4, '0');
const unicode = s => s.split('').map(c => hex(c.charCodeAt(0))).join('');
const string = text => '<feff' + unicode(text) + '>';
const number = n => +n.toFixed(3);
const uri = url => '<' + [...url].map(c => c.charCodeAt(0).toString(16).padStart(2, '0')).join('') + '>';

function writer() {
  const objects = new Map();
  function reserve() {
    const ref = objects.size + 1 + ' 0 R';
    objects.set(ref, null);
    return ref;
  }
  function put(ref, dictionary, stream) {
    objects.set(ref, { dictionary, stream });
    return ref;
  }
  function add(dictionary, stream) { return put(reserve(), dictionary, stream); }
  function finish(root, info) {
    const parts = ['%PDF-1.7\n', new Uint8Array([37, 225, 226, 227, 228, 10])];
    let length = parts[0].length + parts[1].length;
    const offsets = [];
    function append(bytes) {
      parts.push(bytes);
      length += bytes.length;
    }
    for (const { dictionary, stream } of objects.values()) {
      offsets.push(length);
      append(`${offsets.length} 0 obj\n<< ${dictionary}`);
      if (stream) {
        append(` /Length ${stream.length} >>\nstream\n`);
        append(stream);
        append('\nendstream');
      } else append(' >>');
      append('\nendobj\n');
    }
    const start = length;
    append(`xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n`);
    for (const offset of offsets) append(String(offset).padStart(10, '0') + ' 00000 n \n');
    append(`trailer\n<< /Size ${offsets.length + 1} /Root ${root} /Info ${info} >>\nstartxref\n${start}\n%%EOF\n`);
    return new Blob(parts, { type: 'application/pdf' });
  }
  return { reserve, put, add, finish };
}

// The stage raster paints the glyphs. A non-painting text layer (Tr 3) uses
// the measured browser line boxes for selection and a Unicode map for copy.
function textLayer(pdf) {
  const ref = pdf.reserve(), ids = new Map(), widths = [], pairs = [];
  function draw(line, height) {
    // Preserve proportional advances. Different font runs may give one
    // Unicode character several widths, so allocate separate CIDs for them.
    const sy = (line.bottom - line.top) * .75;
    const total = line.widths.reduce((sum, width) => sum + width, 0);
    const scale = 1000 * (line.right - line.left) * .75 / (sy * total);
    const codes = [...line.text].map((char, index) => {
      const advance = Math.round(line.widths[index] * scale);
      const key = char + ':' + advance;
      if (!ids.has(key)) {
        const id = ids.size + 1;
        if (id > 65535) throw new Error('Too many distinct characters. Export fewer stops at a time.');
        ids.set(key, id);
        widths.push(advance);
        pairs.push('<' + hex(id) + '> <' + unicode(char) + '>\n');
      }
      return hex(ids.get(key));
    });
    const y = height - line.bottom * .75 + sy * .21;
    return `BT /Text 1 Tf 3 Tr ${number(sy)} 0 0 ${number(sy)} ${number(.75 * line.left)} ${number(y)} Tm <${codes.join('')}> Tj ET\n`;
  }
  function finish() {
    let map = '/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n' +
      '/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n' +
      '/CMapName /OrbitUnicode def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n';
    for (let i = 0; i < pairs.length; i += 100) {
      const chunk = pairs.slice(i, i + 100);
      map += chunk.length + ' beginbfchar\n' + chunk.join('') + 'endbfchar\n';
    }
    map += 'endcmap\nCMapName currentdict /CMap defineresource pop\nend\nend';
    const descriptor = pdf.add('/Type /FontDescriptor /FontName /OrbitText /Flags 4 /FontBBox [-665 -325 2000 1040] ' +
      '/ItalicAngle 0 /Ascent 790 /Descent -210 /CapHeight 716 /StemV 80');
    const cid = pdf.add('/Type /Font /Subtype /CIDFontType2 /BaseFont /OrbitText /DW 1000 /CIDToGIDMap /Identity ' +
      (widths.length ? '/W [1 [' + widths.join(' ') + ']] ' : '') +
      '/CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor ' + descriptor);
    pdf.put(ref, `/Type /Font /Subtype /Type0 /BaseFont /OrbitText /Encoding /Identity-H /DescendantFonts [${cid}] /ToUnicode ${pdf.add('', map)}`);
  }
  return { ref, draw, finish };
}

export function taggedPdf(pages, width, height, title) {
  const pdf = writer(), font = textLayer(pdf);
  const catalog = pdf.reserve(), tree = pdf.reserve(), document = pdf.reserve(), structure = pdf.reserve();
  const toc = pdf.reserve(), bookmarks = pages.map(() => pdf.reserve());
  const sections = [], refs = pages.map(() => pdf.reserve()), parents = Array(pages.length);
  const w = width * .75, h = height * .75;
  const rectangle = r => [r.left * .75, h - r.bottom * .75, r.right * .75, h - r.top * .75].map(number);
  const paint = `q ${w} 0 0 ${h} 0 0 cm /Slide Do Q\n`;
  const dest = i => `[${refs[i]} /Fit]`;
  pages.forEach((page, i) => {
    const pg = refs[i], marked = [], annotations = [], section = pdf.reserve();
    const bytes = Uint8Array.from(atob(page.image.split(',')[1]), c => c.charCodeAt(0));
    const image = pdf.add(`/Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode`, bytes);
    let stream = '/Artifact BMC\n' + paint + 'EMC\n';
    function element(parent, type, children, attributes = '') {
      const ref = pdf.reserve();
      const kids = children(ref).filter(Boolean);
      return pdf.put(ref, `/Type /StructElem /S /${type} /P ${parent} /Pg ${pg} /K [${kids.join(' ')}] ${attributes}`);
    }
    function content(parent, type, command) {
      const id = marked.push(parent) - 1;
      stream += `/${type} << /MCID ${id} >> BDC\n${command}EMC\n`;
      return String(id);
    }
    function leaf(parent, block, type, attrs = '') {
      const target = linkTarget(block, pages);
      function body(ref) {
        if (block.kind === 'link') return [];
        if (block.kind === 'figure') {
          // Expose the actual image region as a tagged graphic, without
          // including a second copy of the image or any uncropped source.
          const [x, y, right, top] = rectangle(block.box);
          const clip = `q ${x} ${y} ${number(right - x)} ${number(top - y)} re W n\n`;
          return [element(ref, 'Figure', figure => [content(figure, 'Figure', clip + paint + 'Q\n')],
            `/Alt ${string(block.text)} /A << /O /Layout /BBox [${[x, y, right, top].join(' ')}] >>`)];
        }
        return [content(ref, target ? 'Link' : type, block.lines.map(line => font.draw(line, h)).join(''))];
      }
      if (!target) return block.kind === 'link' ? null : element(parent, type, body, attrs);
      return element(parent, type, container => [element(container, 'Link', ref => {
        const action = target.href ? `/A << /S /URI /URI ${uri(target.href)} >>` : '/Dest ' + dest(target.page);
        const key = parents.push(ref) - 1;
        const annotation = pdf.add(`/Type /Annot /Subtype /Link /P ${pg} /Rect [${rectangle(block.box).join(' ')}] ` +
          `/Border [0 0 0] /F 4 /Contents ${string(target.label)} /StructParent ${key} ${action}`);
        annotations.push(annotation);
        return [...body(ref), `<< /Type /OBJR /Pg ${pg} /Obj ${annotation} >>`];
      }, '/Alt ' + string(target.label))], attrs);
    }
    function table(block) {
      const scope = name => '/A << /O /Table /Scope /' + name + ' >>';
      return element(section, 'Table', ref => {
        const caption = leaf(ref, block.title, 'Caption');
        const header = block.headers.some(Boolean) && element(ref, 'TR', row => block.headers.map((cell, j) =>
          cell ? leaf(row, cell, 'TH', scope('Column')) : j ? null : element(row, 'TD', () => [])));
        return [caption, header, ...block.rows.map(cells => element(ref, 'TR', row =>
          cells.map((cell, j) => j ? leaf(row, cell, 'TD') : leaf(row, cell, 'TH', scope('Row')))))];
      });
    }
    let heading = false;
    const blocks = page.blocks.map(block => {
      if (block.kind === 'table') return table(block);
      const role = block.kind === 'title' ? (heading ? 'H2' : 'H1') : 'P';
      if (role === 'H1') heading = true;
      return leaf(section, block, role);
    }).filter(Boolean);
    parents[i] = '[' + marked.join(' ') + ']';
    sections.push(pdf.put(section, `/Type /StructElem /S /Sect /T ${string(page.title)} /P ${document} /Pg ${pg} /K [${blocks.join(' ')}]`));
    pdf.put(pg, `/Type /Page /Parent ${tree} /Contents ${pdf.add('', stream)} /StructParents ${i} /Tabs /S ` +
      `/Annots [${annotations.join(' ')}] /Resources << /XObject << /Slide ${image} >> /Font << /Text ${font.ref} >> >>`);
    pdf.put(bookmarks[i], `/Title ${string(page.title)} /Parent ${toc} /Dest ${dest(i)}` +
      (i ? ' /Prev ' + bookmarks[i - 1] : '') + (bookmarks[i + 1] ? ' /Next ' + bookmarks[i + 1] : ''));
  });
  font.finish();
  pdf.put(tree, `/Type /Pages /Count ${pages.length} /Kids [${refs.join(' ')}] /MediaBox [0 0 ${w} ${h}]`);
  pdf.put(toc, `/Type /Outlines /First ${bookmarks[0]} /Last ${bookmarks.at(-1)} /Count ${pages.length}`);
  pdf.put(document, `/Type /StructElem /S /Document /P ${structure} /K [${sections.join(' ')}]`);
  const nums = parents.map((value, i) => i + ' ' + value).join(' ');
  pdf.put(structure, `/Type /StructTreeRoot /K [${document}] /ParentTree ${pdf.add('/Nums [' + nums + ']')} /ParentTreeNextKey ${parents.length}`);
  pdf.put(catalog, `/Type /Catalog /Pages ${tree} /Lang (en) /MarkInfo << /Marked true >> /StructTreeRoot ${structure} ` +
    `/Outlines ${toc} /ViewerPreferences << /DisplayDocTitle true >>`);
  return pdf.finish(catalog, pdf.add('/Title ' + string(title) + ' /Creator (Orbit)'));
}
