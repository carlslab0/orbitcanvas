"""Check slide counts, one-draft image limits and manual handoff with intercepted OpenRouter traffic."""
import argparse
import json

from playwright.sync_api import expect, sync_playwright

from ai_draft_exit import discard
from ai_cloud import mock_openrouter
from ai_create import mock_images
from ai_editor import load
from ai_editor_cloud import connect
from ai_history import enable_history, history, reuse
from chapters import save
from publish import SECRET, fixture


HERBS = ('Basil', 'Thyme', 'Mint', 'Rosemary', 'Sage', 'Chives', 'Oregano')


def draft(page, mock, count, limit):
    topic = f'Grow {count} herbs in a classroom garden'
    page.fill('#ai-text', topic)
    page.select_option('#ai-count', str(count))
    beats = page.locator('#ai-beats li')
    expect(beats).to_have_count(count)
    sequence = beats.all_inner_texts()
    assert len(set(sequence)) == count and all(sequence)
    mode = page.locator('#ai-picture-mode')
    expect(mode).to_have_value('review')
    mode.select_option('auto')
    for selector in ('#ai-picture-hint', '#ai-next'):
        expect(page.locator(selector)).to_contain_text(f'{limit} images')
        expect(page.locator(selector)).to_contain_text(f'$0.0{limit}')

    # Deliberately offer more eligible pictures than the author approved.
    slides = [dict(title=name, layout='editorial', detail=f'Plant {name.lower()} in a pot.',
                   imagePrompt=f'Watercolor of {name.lower()} in a terracotta pot') for name in HERBS[:count]]
    slides[0].update(layout='hero', chapter='Planting')
    slides[count // 2].update(layout='section', chapter='Care')
    mock.answer = json.dumps(dict(slides=slides))
    before = len(mock.images)
    page.click('#ai-next')
    expect(page.locator('#ai-picture-title')).to_contain_text(f'{limit} images ready')
    expect(page.locator('#ai-next')).to_be_visible()
    expect(page.locator('#ai-result-title')).to_contain_text(f'{count} slides')
    expect(page.locator('#ai-count-warning')).to_be_hidden()
    prompt = mock.prompts[-1]
    assert topic in prompt and f'Build exactly {count} slides' in prompt
    assert ' → '.join(sequence) in prompt and f'Use at most {limit} original pictures' in prompt
    assert SECRET not in prompt
    images = mock.images[before:]
    assert len(images) == limit
    assert len({body['prompt'] for body in images}) == limit
    assert all(any(body['prompt'].endswith(slide['imagePrompt']) for slide in slides) for body in images)
    page.click('#ai-back')
    expect(mode).to_have_value('review')
    print('PASS', count, 'slides and story beats,', limit, 'automatic images and one-time consent')
    return topic


def restore_and_handoff(page, mock, topic):
    sent = mock.requests.copy()
    records = history(page)
    assert sorted(row['count'] for row in records) == [4, 6, 7]
    assert all('autoImages' not in row for row in records)
    page.select_option('#ai-count', '3')
    page.select_option('#ai-picture-mode', 'auto')
    reuse(page, topic)
    expect(page.locator('#ai-count')).to_have_value('7')
    expect(page.locator('#ai-beats li')).to_have_count(7)
    expect(page.locator('#ai-picture-mode')).to_have_value('review')

    # A local outline owns its count independently of the restored brief.
    page.click('#ai-from-outline')
    source = '\n'.join(f'Private note on {name}' for name in HERBS[:4])
    page.fill('#ai-source', source)
    expect(page.locator('#ai-source-count')).to_have_text('4 slides')
    page.click('#ai-next')
    expect(page.locator('#ai-result-title')).to_contain_text('4 slides')
    expect(page.locator('#ai-count-warning')).to_be_hidden()
    page.click('#ai-back')
    page.click('#ai-back')
    assert history(page) == records

    page.select_option('#ai-picture-mode', 'auto')
    if page.locator('#ai-providers:not([open])').count():
        page.click('#ai-providers > summary')
    page.check('#ai-manual')
    expect(page.locator('#ai-picture-options')).to_be_hidden()
    page.click('#ai-next')
    expect(page.locator('#ai-handoff')).to_be_visible()
    prompt = page.input_value('#ai-clipboard')
    assert topic in prompt and 'Build exactly 7 slides' in prompt
    assert all(value not in prompt for value in ('Private note', SECRET, 'imagePrompt'))
    page.fill('#ai-paste', mock.answer)
    page.click('#ai-next')
    expect(page.locator('#ai-result-title')).to_contain_text('7 slides')
    expect(page.locator('#ai-count-warning')).to_be_hidden()
    expect(page.locator('#ai-picture-plan')).to_be_hidden()
    assert mock.requests == sent
    print('PASS History restores seven slides. Local outlines and pasted image proposals send no requests.')


def exercise(browser, url):
    with browser.new_context(locale='en-US', service_workers='block', reduced_motion='reduce',
                             viewport=dict(width=1366, height=820)) as context:
        context.set_default_timeout(7500)
        mock = mock_openrouter(context, url)
        mock_images(context, mock)
        page = context.new_page()
        page.goto(url)
        mock.image = page.evaluate("""() => {
            const canvas = document.createElement('canvas');
            canvas.width = canvas.height = 32;
            canvas.getContext('2d').fillRect(0, 0, 32, 32);
            return {media_type:'image/png', b64_json:canvas.toDataURL().split(',')[1]};
        }""")
        load(page, fixture())
        original = save(page)
        page.click('#open-ai')
        enable_history(page)
        expect(page.locator('#ai-count')).to_have_value('5')
        expect(page.locator('#ai-count option')).to_have_text(['3', '4', '5', '6', '7', '8'])
        page.click('#ai-customize > summary')
        page.click('#ai-story-outline > summary')
        connect(page)
        for count, limit in ((4, 2), (6, 3), (7, 3)):
            topic = draft(page, mock, count, limit)
        restore_and_handoff(page, mock, topic)
        discard(page)
        assert save(page) == original
        assert len(mock.auth) == 1 and len(mock.prompts) == 3 and len(mock.images) == 8
        assert not mock.errors, mock.errors


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url', nargs='?', default='http://127.0.0.1:3000/')
    parser.add_argument('--engine', choices=['chromium', 'firefox', 'webkit'], default='chromium')
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = getattr(pw, args.engine).launch()
        exercise(browser, args.url)
        browser.close()
