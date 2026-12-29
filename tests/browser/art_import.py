"""Verify SVG import and the existing illustration editor share a static format."""
import argparse

from playwright.sync_api import expect, sync_playwright


def imported_artwork(page):
    result = page.evaluate("""async () => {
      const {importArtwork, editArt} = await import(document.querySelector('template#portable-help')
        ? 'orbit/zoom/art-editor' : './zoom/art-editor.js');
      const svg = importArtwork('<?xml version="1.0"?><!-- designer export -->' +
        '<svg xmlns="http://www.w3.org/2000/svg" width="64px" height="32px" version="1.1">' +
        '<title>Grüße</title><metadata>ignored</metadata>' +
        '<g fill="red" color="#f0c"><rect width="8" height="8"/>' +
        '<path fill="none" style="fill: currentColor; fill-rule:evenodd; stroke: rgba(0, 0, 255, .5)" ' +
        'd="M8 0H16V8H8Z"/></g><circle cx="32" cy="16" r="8"/></svg>');
      const gradient = importArtwork('<svg width="4mm" height="8mm" viewBox="-20 0 16 32"><defs>' +
        '<linearGradient id="fade" gradientUnits="userSpaceOnUse">' +
        '<stop style="stop-color: rgb(0,255,0)"/></linearGradient></defs>' +
        '<rect width="10" height="8" fill="url(&quot;#fade&quot;)"/></svg>');
      const read = item => atob(item.src.split(',')[1]);
      const img = new Image();
      img.src = svg.src;
      await img.decode();
      const unsupported = ['<image href="https://invalid.example/photo.png"/>', '<script/>',
        '<foreignObject/>', '<animate/>', '<g onload="void 0"/>', '<style/>',
        '<g xmlns:other="urn:other" other:fill="red"/>', '<g xmlns="urn:other"/>',
        '<use href="#external"/>', '<text>unhandled</text>', '<g transform="url(#x)"/>',
        '<rect fill="url(#missing)"/>', '<g fill="url(https://invalid.example/file.svg#color)"/>',
        '<rect style="fill:url(https://invalid.example/external)"/>',
        '<rect fill="url(https://invalid.example/file.svg#color)"/>']
        .map(body => '<svg viewBox="0 0 10 10"><circle r="1"/>' + body + '</svg>');
      unsupported.push('<svg><circle r="1"/></svg>', 'not svg', '<svg viewBox="0 0 0 1"><path/></svg>',
        '<svg viewBox="0 0 10 10"><g display="none"><circle r="1"/></g></svg>',
        '<svg viewBox="0 0 10 10">' + '<g>'.repeat(50) + '<circle r="1"/>' + '</g>'.repeat(50) + '</svg>',
        '<!DOCTYPE svg><svg viewBox="0 0 2 4"><circle r="2"/></svg>');
      for (const xml of unsupported) {
        let failed = false;
        try { importArtwork(xml); } catch { failed = true; }
        if (!failed) throw new Error('Unsupported input accepted: ' + xml);
      }
      // Only the explicit import route may convert inline styles or strip metadata.
      for (const attr of ['style="fill:red"', 'xmlns:x="urn:other" x:fill="red"']) {
        const xml = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><circle r="2" ' + attr + '/></svg>';
        const item = {type:'image', src:'data:image/svg+xml;base64,' + btoa(xml)};
        if (editArt({item, notify:()=>{}})) throw new Error('Unnormalized deck content accepted');
      }
      editArt({item:{...svg,type:'image'}, notify:msg=>{throw new Error(msg)}, apply:()=>{}});
      return [svg.w, svg.h, gradient.w, gradient.h, read(gradient), read(svg)];
    }""")
    assert result[:4] == [320, 160, 160, 320]
    assert 'fill="url(#fade)"' in result[4] and 'stop-color="#00ff00"' in result[4]
    assert all(text not in result[5] for text in ['style=', 'metadata', 'title', '<!--'])
    expect(page.locator('#art-host rect')).to_have_attribute('fill', '#ff0000')
    expect(page.locator('#art-host circle')).to_have_attribute('fill', '#000000')
    path = page.locator('#art-host path')
    expect(path).to_have_attribute('fill-rule', 'evenodd')
    expect(path).to_have_attribute('stroke', '#0000ff80')
    page.click('#art-next')
    page.click('#art-next')
    expect(page.locator('#art-part-colors input')).to_have_count(2)
    page.click('#art-cancel')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url', nargs='?', default='http://127.0.0.1:3000/')
    parser.add_argument('--chromium')
    args = parser.parse_args()
    with sync_playwright() as pw, pw.chromium.launch(executable_path=args.chromium) as browser:
        page = browser.new_page()
        page.goto(args.url)
        imported_artwork(page)
        print('PASS editable SVG import, colors, gradients, size and unsupported content rejection')
