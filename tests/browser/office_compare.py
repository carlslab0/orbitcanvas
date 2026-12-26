"""Optional stress test using real LibreOffice rendering.

Install playwright, pymupdf, numpy and Pillow. Use a single-file editor, e.g.
python tests/browser/office_compare.py dist/Orbit.html --rounds 2 --engine firefox
The log includes the seed of each design for reproducing visual differences.
"""
import argparse
import json
from pathlib import Path
import random
import subprocess
from tempfile import TemporaryDirectory
import time
from zipfile import ZipFile

import fitz
import numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright, expect
from editable_slides import download, fixture


def variety(page, seed):
    if not seed:
        return fixture(page)
    rng = random.Random(seed)
    make_colors = ['#d5284e', '#e7aa3c', '#4438d4', '#118466', '#e66225', '#151f40']
    themes = ['violet', 'white', 'amber', 'aqua', 'coral']
    fonts = ['Arial', 'Georgia', 'Courier New', 'Verdana', 'Times New Roman', 'Trebuchet MS']
    marks = ['star', 'triangle', 'diamond', 'heart', 'hexagon', 'chevron', 'octagon', 'pentagon',
             'parallelogram', 'trapezoid', 'plus', 'bidirectional', 'ring', 'bolt']
    photo = next(x for x in fixture(page)['frames'][0]['items'] if x['type'] == 'image')
    frames, story = [], []
    for i, theme in enumerate(themes):
        suffix = '-' + str(i)
        group = 'group' + suffix
        frame = dict(id='frame' + suffix, theme=theme, x=i*1500, y=rng.randint(-350, 350), w=960,
                     h=540, title=rng.choice(['New ideas', 'Summer • 2026', 'Where next?', 'The team']),
                     eyebrow=f'Case {seed} / {i+1}', items=[])
        frame['headings'] = {'title': dict(x=6+(seed%5),y=18,width=70,size=44+(seed%12),
                                          align=['left','center','right'][(seed+i)%3],
                                          bold=bool(seed%2),italic=bool((seed+i)%2))}
        frames.append(frame)
        story.append(dict(type='stop', id='go'+suffix, target=dict(type='frame', frameId=frame['id']),
                          notes='PRIVATE NOTES'))
        def add(kind, x, y, w, h, **attrs):
            obj = dict(id=f'item-{len(frame["items"])}{suffix}', type=kind, x=x, y=y, w=w, h=h,
                       color=rng.choice(make_colors), opacity=rng.randint(50, 100))
            obj.update(attrs)
            frame['items'].append(obj)
        add('text', 60, 238, 496, 114, text='Shapes & symbols\nExplore 01', fontSize=rng.randint(17, 34),
            fontFamily=rng.choice(fonts), weight=rng.choice([400, 700]), opacity=100,
            align=rng.choice(['left','center','right']), valign=rng.choice(['top', 'middle', 'bottom']),
            color='#ffffff' if not i else '#151f40')
        add('shape', 60, 384, rng.randrange(52, 118), 62, groupId=group, rotation=rng.randrange(-35, 36))
        add('circle', 207, 380, 65, 65, groupId=group)
        add('arrow', 308, 387, 102, 52, direction=rng.choice(['left','right','up','down']),
            rotation=rng.randrange(-45,46))
        add('line', 450, 413, 125, rng.randrange(3, 9), rotation=rng.randrange(-30,31))
        add('drawing', 613, 366, 90, 90, variant=marks[(seed*5+i)%len(marks)], strokeWidth=rng.randint(1,6))
        add('image', 735, 235, 138, 195, src=photo['src'], cropX=rng.randint(0,100), zoom=rng.randint(100,155),
            flipX=bool(seed%2), flipY=bool(seed%3), rotation=rng.randrange(-15,16),
            mask=['round','oval','diamond','hexagon','arch'][(seed+i)%5],
            filter=['mono','sepia','vivid','warm','cool'][(seed+2*i)%5],
            brightness=75+seed%51,contrast=60+seed%75,cropY=rng.randint(0,100))
    story.append(dict(id='wide', type='stop', target=dict(type='wide', frameIds=[f['id'] for f in frames])))
    story.append(dict(id='zoom', type='stop', target=dict(type='object', frameId='frame-1',itemId='item-2-1')))
    return dict(title='Comparison '+str(seed), version=8, frames=frames, story=story)


def pixels(page):
    pix = page.get_pixmap(matrix=fitz.Matrix(640 / page.rect.width, 360 / page.rect.height))
    return np.frombuffer(pix.samples, dtype=np.uint8).reshape((pix.height, pix.width, 3))[:360, :640]


def compare(browser, url, work, seed, output):
    context = browser.new_context(viewport={'width': 1440, 'height': 930}, reduced_motion='reduce')
    context.route('http://**/*', lambda route: route.abort())
    context.route('https://**/*', lambda route: route.abort())
    page = context.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)[:150]))
    page.set_default_timeout(16000)
    page.goto(url)
    deck = variety(page, seed)
    page.set_input_files('#import-file', dict(name='compare.orbit.json', mimeType='application/json',
                                               buffer=json.dumps(deck).encode()))
    expect(page.locator('#deck-name')).to_have_value(deck['title'])
    pptx = download(page, work, 'pptx-editable')
    pdf = download(page, work, 'pdf')
    assert not errors, errors[:2]
    context.close()
    with ZipFile(pptx) as z:
        assert all(b'PRIVATE NOTES' not in z.read(name) for name in z.namelist())
        assert not z.testzip()
        assert b'<p:grpSp>' in z.read('ppt/slides/slide1.xml')
    converted = work / 'rendered'
    converted.mkdir(exist_ok=True)
    subprocess.run(['soffice', '-env:UserInstallation='+ (work/'profile').as_uri(),
                    '--headless', '--convert-to', 'pdf', '--outdir', converted, pptx],
                   stdout=subprocess.PIPE, stderr=subprocess.PIPE, check=True, timeout=60)
    values = []
    with fitz.open(converted/(pptx.stem+'.pdf')) as editable, fitz.open(pdf) as flat:
        assert len(flat) == len(editable) == len(deck['story'])
        for i, page in enumerate(editable):
            assert 'PRIVATE NOTES' not in page.get_text()
            a, b = pixels(flat[i]), pixels(page)
            difference = np.abs(a.astype(np.float32) - b)
            score = difference.mean()/255
            values.append(round(float(score)*100, 2))
            if output and (not seed or score >= 0.045):
                output.mkdir(exist_ok=True, parents=True)
                Image.fromarray(np.hstack((a,b))).save(output / f'compare-{seed}-{i+1}.png')
    return values


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('file', type=Path)
    parser.add_argument('--engine', choices=['chromium','firefox','webkit'], default='chromium')
    parser.add_argument('--rounds', type=int, default=1)
    parser.add_argument('--first', type=int, default=0)
    parser.add_argument('--output', type=Path)
    opts = parser.parse_args()
    start = time.monotonic()
    with sync_playwright() as pw, TemporaryDirectory() as work:
        browser = getattr(pw, opts.engine).launch()
        count = 0
        for seed in range(opts.first, opts.first+opts.rounds):
            values = compare(browser, opts.file.resolve(strict=True).as_uri(), Path(work), seed, opts.output)
            count += len(values)
            print(f'{time.monotonic()-start:.1f}s {opts.engine} seed={seed} slides={count} mean channel error % {values}',
                  flush=True)
            assert max(values) < 14, (seed, values)
        browser.close()
        print(f'PASS {count} slides compared across {opts.rounds} decks')
