"""Deck styles model, keyboard interaction, undo, and offline checks."""
from pathlib import Path
import re
import subprocess
import sys


ROOT = Path(__file__).resolve().parents[2]
MODEL_CHECK = """
import assert from 'node:assert/strict';
import { applyStyle, styleFontStack } from './web/canvas/stylesets.js';
import { chartItems } from './web/canvas/charts.js';
import { createBlankDeck, newConnection, newFrame, newItem, newStop, parseDeck } from './web/core/model.js';

const deck = createBlankDeck();
const canvas = newFrame({ free: true });
canvas.items.push(newItem('text', { text: 'Free canvas' }));
const editable = newFrame();
const ordinary = newItem('text', { text: 'Ordinary', x: 10, y: 8 });
const video = newItem('video', { src: 'data:video/mp4;base64,AAAA', x: 56, y: 99 });
editable.items.push(ordinary, video);
const protectedFrame = newFrame({ theme: 'white' });
const locked = newItem('text', { text: 'Locked', locked: true });
const colored = newItem('text', { text: 'Colored', color: '#432042' });
const rich = newItem('text', { text: 'Rich text', runs: [{ start: 0, end: 4, color: '#342011' }] });
protectedFrame.items.push(locked, colored, rich);
const chartFrame = newFrame({ w: 800, h: 450 });
const chart = chartItems({
  title: 'Field survey', type: 'bar', color: '#6447db',
  rows: [{ label: 'East', value: 3 }, { label: 'West', value: 5 }],
});
chartFrame.items.push(...chart);
deck.frames.push(canvas, editable, protectedFrame, chartFrame);
deck.story.push(newStop({ type: 'frame', frameId: editable.id }));
deck.connections.push(newConnection(editable.id, protectedFrame.id));

assert.equal(styleFontStack('Trebuchet MS'), 'Trebuchet MS, Arial, sans-serif');
assert.equal(styleFontStack('system-ui'), 'system-ui');
const baseline = JSON.stringify(deck);
const styled = applyStyle(deck, 'midnight');
assert.equal(JSON.stringify(deck), baseline);
assert.equal(styled.frames[0], canvas);
assert.equal(styled.frames[1].theme, 'violet');
assert.equal(styled.frames[1].items[0].fontFamily, 'Courier New');
assert.equal(styled.frames[1].items[0].color, '#ffffff');
assert.equal(styled.frames[1].items[1], video);
assert.equal(styled.frames[2].theme, 'white');
assert.equal(styled.frames[2].items[0], locked);
assert.equal(styled.frames[2].items[1].color, '#432042');
assert.equal(styled.frames[2].items[2], rich);
assert.equal(styled.frames[3].items, chartFrame.items);
assert.equal(styled.story, deck.story);
assert.equal(styled.connections, deck.connections);
assert.equal(applyStyle(styled, 'midnight'), styled);
assert.equal(applyStyle(styled, 'undefined-preset'), styled);
const blank = createBlankDeck();
assert.equal(applyStyle(blank, 'paper'), blank);
const paper = applyStyle(styled, 'paper');
assert.equal(paper.frames[1].items[0].color, '#26233e');
assert.equal(paper.frames[1].items[0].fontFamily, 'Georgia');
assert.equal(parseDeck(JSON.stringify(paper)).frames[1].items[0].fontFamily, 'Georgia');

const freeOnly = { ...blank, frames: [canvas] };
assert.equal(applyStyle(freeOnly, 'paper'), freeOnly);
const restyledCanvas = applyStyle(freeOnly, 'paper', true).frames[0];
assert.deepEqual(restyledCanvas, {
  ...canvas, items: [{ ...canvas.items[0], fontFamily: 'Georgia' }],
});
"""


def run_model():
    subprocess.run(['node', '--input-type=module', '-e', MODEL_CHECK], cwd=ROOT, check=True)
    print('PASS Pure styling, default ink, contrast, preservation, idempotence and JSON roundtrip')


def run_browser(url):
    from playwright.sync_api import expect, sync_playwright

    def open_styles(page):
        page.click('#file-toggle')
        page.click('#deck-styles')
        return page.locator('#deck-styles-dialog')

    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        errors = []
        context = browser.new_context(viewport={'width': 1440, 'height': 900}, reduced_motion='reduce')
        page = context.new_page()
        page.set_default_timeout(5500)
        page.on('pageerror', lambda error: errors.append(str(error)))
        if url.startswith('file:'):
            context.set_offline(True)
        page.goto(url)
        expect(page.locator('#offline-state')).to_contain_text(
            'Offline editor' if url.startswith('file:') else 'Ready offline', timeout=15000)
        context.set_offline(True)
        page.reload()
        page.click('#add-text')
        page.fill('#item-text', 'A useful heading')
        page.locator('#item-text').blur()

        frame = page.locator('#viewport .frame:not(.free-layer)').first
        text = frame.locator('.item-text')
        assert 'theme-violet' in frame.get_attribute('class')
        expect(text).to_have_text('A useful heading')
        dialog = open_styles(page)
        expect(dialog).to_be_visible()
        expect(dialog.get_by_role('radio')).to_have_count(5)
        first = dialog.get_by_role('radio', name='Spectrum System sans')
        expect(first).to_be_focused()
        page.keyboard.press('ArrowDown')
        expect(dialog.get_by_role('radio', name='Tidepool Humanist sans')).to_be_checked()
        expect(dialog.locator('#styleset-font')).to_have_text('Trebuchet MS')
        expect(dialog.locator('#styleset-preview-frames li').first).to_have_class('styleset-frame theme-aqua')
        assert 'theme-violet' in frame.get_attribute('class')
        page.keyboard.press('Escape')
        expect(dialog).to_be_hidden()
        expect(page.locator('#file-toggle')).to_be_focused()
        assert 'theme-violet' in frame.get_attribute('class')

        open_styles(page)
        dialog.get_by_text('Daybreak', exact=True).click()
        expect(dialog.locator('#styleset-impact')).to_contain_text('1 text box')
        dialog.locator('#styleset-apply').click()
        expect(dialog).to_be_hidden()
        assert 'theme-amber' in frame.get_attribute('class')
        expect(text).to_have_css('font-family', re.compile(r'^Verdana(?:,|$)'))
        expect(text).to_have_css('color', 'rgb(38, 35, 62)')
        page.click('#undo')
        assert 'theme-violet' in frame.get_attribute('class')
        expect(text).to_have_css('color', 'rgb(255, 255, 255)')
        assert not text.evaluate('element => getComputedStyle(element).fontFamily').startswith('Verdana')
        page.click('#redo')
        assert 'theme-amber' in frame.get_attribute('class')
        page.reload()
        assert 'theme-amber' in frame.get_attribute('class')
        expect(text).to_have_css('font-family', re.compile(r'^Verdana(?:,|$)'))
        open_styles(page)
        expect(dialog.locator('#styleset-apply')).to_be_enabled()
        dialog.get_by_text('Daybreak', exact=True).click()
        expect(dialog.locator('#styleset-apply')).to_be_disabled()
        dialog.locator('#styleset-cancel').click()

        page.set_viewport_size({'width': 390, 'height': 844})
        open_styles(page)
        bounds = dialog.bounding_box()
        assert bounds and bounds['x'] >= 0 and bounds['x'] + bounds['width'] <= 391
        dialog.get_by_text('Paper & Ink', exact=True).click()
        expect(dialog.locator('#styleset-font')).to_have_text('Georgia')
        dialog.locator('#styleset-cancel').click()
        assert 'theme-amber' in frame.get_attribute('class')
        page.set_viewport_size({'width': 1440, 'height': 900})
        page.click('#templates')
        page.click('[data-use-template="0"]')
        expect(page.locator('#template-dialog')).to_be_hidden()
        free_text = page.locator('#viewport .free-layer .item-text')
        assert free_text.count() > 0
        heading = free_text.first
        before = heading.evaluate('element => ({ font: element.style.fontFamily, color: element.style.color })')
        open_styles(page)
        checkbox = dialog.get_by_role('checkbox', name='Also change free text fonts')
        expect(checkbox).not_to_be_checked()
        expect(dialog.locator('#styleset-apply')).to_be_disabled()
        checkbox.check()
        expect(dialog.locator('#styleset-preview-count')).to_have_text('Free canvas')
        expect(dialog.locator('.styleset-free-sample')).not_to_be_empty()
        expect(dialog.locator('#styleset-apply')).to_be_enabled()
        dialog.locator('#styleset-apply').click()
        expect(heading).to_have_css('font-family', re.compile(r'^Georgia(?:,|$)'))
        assert heading.evaluate('element => element.style.color') == before['color']
        page.click('#undo')
        assert heading.evaluate('element => element.style.fontFamily') == before['font']
        open_styles(page)
        expect(checkbox).not_to_be_checked()
        expect(dialog.locator('#styleset-apply')).to_be_disabled()
        browser.close()
        assert not errors, errors
    print('PASS Offline keyboard preview, cancel, apply, one-step undo and mobile dialog')
    print('PASS Gallery template opt-in updates free text fonts only and resets on reopen')


if __name__ == '__main__':
    run_model()
    if '--model-only' not in sys.argv:
        run_browser(sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:3000/')
