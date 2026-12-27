"""Run Create slides from a standalone file with intercepted OpenRouter, then reopen offline."""
import argparse
import json
from pathlib import Path

from playwright.sync_api import sync_playwright, expect

from ai_cloud import KEY, mock_openrouter
from ai_create import DEFAULT_IMAGE, mock_images, verify_image_request
from ai_editor import load
from ai_editor_cloud import TOPIC, select
from ai_smart_draft import SLIDES
from chapters import save
from publish import fixture


def exercise(browser, path):
    url = path.resolve().as_uri()
    with browser.new_context(locale='en-US', service_workers='block', reduced_motion='no-preference',
                             viewport=dict(width=1440, height=920)) as context:
        context.set_default_timeout(10000)
        mock = mock_openrouter(context)
        mock_images(context, mock)
        context.route('file://**', lambda route: route.continue_())
        context.on('weberror', lambda event: mock.errors.append(str(event.error)))
        page = context.new_page()
        page.goto(url)
        load(page, fixture())
        original = save(page)
        mock.image = page.evaluate("""() => {
            const c = document.createElement('canvas');
            c.width = c.height = 64;
            const g = c.getContext('2d');
            g.fillStyle = '#206940';
            g.fillRect(0,0,64,64);
            return {media_type:'image/png', b64_json:c.toDataURL().split(',')[1]};
        }""")
        mock.answer = json.dumps(dict(theme='Botanical', arrangement='map', slides=SLIDES))
        page.click('#open-ai')
        select(page, 'mode', 'cloud')
        page.click('#ai-use-key')
        page.fill('#ai-key', KEY)
        page.click('#ai-next')
        page.fill('#ai-text', TOPIC)
        page.select_option('#ai-picture-mode', 'auto')
        page.click('#ai-next')
        expect(page.locator('#ai-picture-title')).to_contain_text('2 images ready', timeout=15000)
        assert len(mock.prompts) == 1 and len(mock.images) == 2
        for image, i in zip(mock.images, [0, 2]):
            verify_image_request(image, SLIDES[i]['imagePrompt'], DEFAULT_IMAGE)
        page.click('#ai-play-draft')
        expect(page.locator('#ai-draft-position')).to_have_text('Stop 2 of 6', timeout=12000)
        expect(page.locator('#ai-draft-progress')).to_contain_text('930 ms')
        expect(page.locator('#ai-draft-player .frame.is-current .item-image img')).to_be_visible()
        page.click('#ai-play-draft')
        if page.is_visible('#ai-destination'):
            page.select_option('#ai-destination', 'current')
        page.click('#ai-next')
        page.click('#chapters-apply')
        expect(page.locator('#orbit-ai')).to_have_count(0)
        draft = save(page)
        assert KEY not in json.dumps(draft)
        assert len([item for f in draft['frames'] for item in f['items'] if item['type'] == 'image']) == 2
        assert draft['story'][-2]['children'][0]['transition']['duration'] == 930
        assert draft['story'][-2]['children'][0]['effects']
        page.click('#undo')
        assert save(page) == original
        assert not mock.errors, mock.errors
        print('PASS Standalone OpenRouter draft, two approved images, native playback, export and Undo.')
    with browser.new_context(locale='en-US', service_workers='block', offline=True) as context:
        page = context.new_page()
        page.goto(url)
        load(page, draft)
        expect(page.locator('#world .item-image img')).to_have_count(2)
        assert save(page) == draft
        print('PASS Import in a fresh offline profile preserves the entire saved presentation.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('path', type=Path)
    parser.add_argument('--engine', choices=['chromium', 'firefox', 'webkit'], default='chromium')
    args = parser.parse_args()
    with sync_playwright() as pw:
        with getattr(pw, args.engine).launch() as browser:
            exercise(browser, args.path)
