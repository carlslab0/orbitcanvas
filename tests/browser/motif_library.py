"""Local image conversion, library persistence and independent deck copies."""
from base64 import b64decode
from playwright.sync_api import expect
from art_import import imported_artwork


def raster(page, kind):
    data = page.evaluate("""kind => {
      const canvas = document.createElement('canvas');
      canvas.width = 120;
      canvas.height = 80;
      const ctx = canvas.getContext('2d');
      if (kind === 'jpeg') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0,0,120,80);
      }
      ctx.fillStyle = '#dc154a';
      ctx.fillRect(10,10,40,40);
      ctx.fillStyle = '#066fcc';
      ctx.fillRect(70,20,40,50);
      return canvas.toDataURL('image/'+kind).split(',')[1];
    }""", kind)
    return dict(name='Logo.' + ('jpg' if kind == 'jpeg' else kind),
                mimeType='image/' + kind, buffer=b64decode(data))


def check_transparent_preview(preview):
    assert preview.evaluate("""async img => {
      await img.decode();
      const ctx = document.createElement('canvas').getContext('2d');
      ctx.drawImage(img, 0, 0, 120, 80);
      return !ctx.getImageData(0,0,1,1).data[3] && ctx.getImageData(25,25,1,1).data[3] === 255;
    }""")


def exercise(browser, url):
    errors = []
    page = browser.new_page(locale='de-DE', viewport={'width': 1366, 'height': 850})
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(url)
    expect(page.locator('#file-toggle')).to_be_enabled()
    imported_artwork(page)
    page.click('#illustrations')
    page.click('.iz-start-import')
    upload = page.locator('#iz-import-file')
    preview = page.locator('.iz-import-preview img')
    upload.set_input_files(dict(name='untrusted.svg', mimeType='image/svg+xml',
                                buffer=b'<svg viewBox="0 0 2 2"><circle r="2"/><script/></svg>'))
    expect(page.locator('.iz-import-message')).to_contain_text('nicht unterstützt')
    upload.set_input_files(dict(name='blank.svg', mimeType='image/svg+xml',
                                buffer=b'<svg viewBox="0 0 2 2"><circle cx="10" cy="10" r="2"/></svg>'))
    expect(page.locator('.iz-import-message')).to_contain_text('keine sichtbaren Formen')
    upload.set_input_files(dict(name='broken.png', mimeType='image/png', buffer=b'\x89PNG\r\n\x1a\n'))
    expect(page.locator('.iz-import-message')).to_contain_text('Foto nicht lesen')
    expect(page.locator('.iz-drop')).to_be_enabled()
    expect(page.locator('.iz-use')).to_be_disabled()
    webp = raster(page, 'webp')
    assert webp['buffer'][:4] == b'RIFF' and webp['buffer'][8:12] == b'WEBP'
    assert 'image/webp' in upload.get_attribute('accept')
    upload.set_input_files(webp)
    expect(preview).to_be_visible()
    source = preview.get_attribute('src')
    assert source.startswith('data:image/svg+xml;base64,')
    xml = b64decode(source.split(',')[1])
    assert xml.count(b'<path ') >= 2 and b'<image' not in xml
    check_transparent_preview(preview)
    upload.set_input_files(raster(page, 'png'))
    expect(preview).to_be_visible()
    expect(page.locator('#iz-import-name')).to_have_value('Logo')
    page.fill('#iz-import-name', 'Blöcke <A>')
    source = preview.get_attribute('src')
    assert source.startswith('data:image/svg+xml;base64,')
    xml = b64decode(source.split(',')[1])
    assert xml.count(b'<path ') == 2 and b'<image' not in xml
    page.click('.iz-save')
    expect(page.locator('.iz-card-name')).to_have_text(['Blöcke <A>'])
    page.click('.iz-fav')
    page.click('.iz-motif')
    image = page.locator('#world .item-image img')
    expect(image).to_have_attribute('src', source)
    page.click('#edit-illustration')
    expect(page.locator('#art-host path')).to_have_count(2)
    page.click('[data-art-style=lagoon]')
    page.click('#art-apply')
    expect(image).not_to_have_attribute('src', source)
    edited = image.get_attribute('src')
    expect(page.locator('#save-status')).to_contain_text('Lokal gespeichert')
    page.reload()
    expect(image).to_have_attribute('src', edited)
    page.click('#illustrations')
    for category in ('recent', 'favorites', 'imports'):
        page.click(f'[data-category={category}]')
        expect(page.locator('.iz-thumb img')).to_have_attribute('src', source)
    page.fill('#iz-search', 'blocke')
    expect(page.locator('.iz-motif')).to_have_count(1)
    page.once('dialog', lambda dialog: dialog.accept())
    page.click('.iz-remove')
    expect(page.locator('.iz-motif')).to_have_count(0)
    page.click('#art-library .iz-close')
    expect(image).to_have_attribute('src', edited)

    page.click('#illustrations')
    page.click('.iz-start-import')
    upload.set_input_files(raster(page, 'jpeg'))
    expect(preview).to_be_visible()
    original = preview.get_attribute('src')
    page.select_option('#iz-colors', '4')
    page.check('#iz-cutout')
    expect(preview).not_to_have_attribute('src', original)
    check_transparent_preview(preview)
    page.click('.iz-use')
    expect(image).to_have_count(2)
    page.click('#replace-illustration')
    page.locator('#art-library').evaluate("""dialog => {
      const transfer = new DataTransfer();
      transfer.items.add(new File(['<svg viewBox="0 0 8 8"><circle cx="4" cy="4" r="3" fill="red"/></svg>'],
        'Kreis.svg', {type:'image/svg+xml'}));
      dialog.dispatchEvent(new DragEvent('drop', {dataTransfer:transfer, bubbles:true, cancelable:true}));
    }""")
    expect(preview).to_be_visible()
    expect(page.locator('.iz-raster')).to_be_hidden()
    page.set_viewport_size({'width':375, 'height':720})
    assert page.locator('#art-import').evaluate('d => d.scrollWidth <= d.clientWidth')
    page.click('.iz-use')
    page.set_viewport_size({'width':1366, 'height':850})
    expect(image).to_have_count(2)
    page.click('#edit-illustration')
    expect(page.locator('#art-host circle')).to_have_attribute('fill', '#ff0000')
    page.click('#art-cancel')
    page.click('#illustrations')
    page.click('[data-category=imports]')
    expect(page.locator('.iz-card-name')).to_have_text(['Kreis','Logo'])
    page.context.close()
    assert not errors, errors
    print('PASS editable PNG, JPG, WebP and SVG imports, local library, search, deletion and replacement')
