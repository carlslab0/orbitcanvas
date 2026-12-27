"""Change Chromium's motion preference during an offline draft preview."""
import argparse
import re

from playwright.sync_api import expect, sync_playwright

from ai_draft_exit import discard
from ai_cloud import mock_openrouter
from ai_editor import load
from publish import fixture


def exercise(browser, url):
    with browser.new_context(locale='en-US', service_workers='block', reduced_motion='no-preference',
                             viewport=dict(width=1366, height=820)) as context:
        context.set_default_timeout(6500)
        mock = mock_openrouter(context, url)
        page = context.new_page()
        errors = []
        page.on('pageerror', lambda error: errors.append(error))
        page.clock.install()
        page.goto(url)
        load(page, fixture())
        context.set_offline(True)
        page.click('#open-ai')
        page.click('#ai-from-outline')
        page.click('#ai-load-sample')
        page.click('#ai-next')
        expect(page.locator('#ai-review')).to_be_visible()

        # Start directly on the first slide, with four distinct click groups.
        page.select_option('#ai-delivery', 'slides')
        page.select_option('#ai-layout', 'process')
        points = ['Board', 'Sit', 'Ride', 'Disembark']
        page.fill('#ai-points', '\n'.join(points))
        page.select_option('#ai-animation', 'rise')
        page.click('#ai-draft-caption')
        page.select_option('#ai-draft-sequence', 'click')
        page.select_option('#ai-draft-order', 'reverse')
        page.fill('#ai-draft-revealMs', '5000')
        page.locator('#ai-draft-revealMs').blur()
        expect(page.locator('#ai-draft-caption')).to_contain_text('5000 ms')

        # Freeze the scheduler while Chromium delivers real media-query changes.
        page.clock.pause_at(page.evaluate('new Date(Date.now() + 1000).toISOString()'))
        page.click('#ai-play-draft')
        player = page.locator('#ai-draft-player')
        caption = page.locator('#ai-draft-progress')
        current = player.locator('.frame.is-current')
        shown = current.locator('.item-text:not(.effect-hidden)').filter(
            has_text=re.compile('^(' + '|'.join(points) + ')$'))
        running = """node => node.getAnimations({subtree:true}).some(a =>
            a.playState === 'running' && a.effect.target.orbitEffect === a)"""
        expect(page.locator('#ai-draft-position')).to_have_text('Stop 1 of 5')
        expect(caption).to_contain_text('4 clicks')
        normal = caption.inner_text()
        expect(shown).to_have_text(['Disembark'])
        assert current.evaluate(running)

        page.emulate_media(reduced_motion='reduce')
        expect(caption).to_contain_text('Reduced motion is on.')
        assert not current.evaluate(running)
        expect(shown).to_have_text(['Disembark'])
        expect(shown).to_have_css('opacity', '1')
        page.clock.run_for(600)
        expect(shown).to_have_text(['Ride', 'Disembark'])
        assert not current.evaluate(running)

        page.emulate_media(reduced_motion='no-preference')
        expect(caption).to_have_text(normal)
        expect(shown).to_have_text(['Ride', 'Disembark'])
        page.clock.run_for(600)
        expect(shown).to_have_text(['Sit', 'Ride', 'Disembark'])
        assert current.evaluate(running)

        # Keep a reference so removing the dialog alone cannot hide a leaked timer.
        dialog = page.locator('#orbit-ai').element_handle()
        discard(page)
        expect(page.locator('#orbit-ai')).to_have_count(0)
        snapshot = """dialog => ['#ai-draft-position', '#ai-draft-progress', '#ai-draft-player']
            .map(selector => dialog.querySelector(selector).innerHTML)"""
        closed = dialog.evaluate(snapshot)
        page.emulate_media(reduced_motion='reduce')
        page.clock.run_for(12000)
        assert dialog.evaluate(snapshot) == closed
        assert not errors, errors
        assert not mock.requests and not mock.auth and not mock.exchanges and not mock.errors
        print('PASS Live reduced motion preserves draft click order and closing stops playback.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url', nargs='?', default='http://127.0.0.1:3000/')
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        exercise(browser, args.url)
        browser.close()
