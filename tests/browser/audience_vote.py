"""Presenter control, voter recovery and local-only recap against serve.py --db."""
import argparse
from playwright.sync_api import expect, sync_playwright
from detours import talk
from navigator import SECRET, HIDDEN, prepare


def exercise(pw, url, engine):
    browser = getattr(pw, engine).launch()
    errors, traffic = [], []

    def window(phone=False):
        ctx = browser.new_context(reduced_motion='reduce', service_workers='block',
                                   viewport=dict(width=390, height=800) if phone else dict(width=1280, height=720))
        ctx.set_default_timeout(7000)
        ctx.on('weberror', lambda event: errors.append(str(event.error)[:150]))
        ctx.on('request', lambda req: traffic.append(req.post_data_json) if '/api/live' in req.url else None)
        return ctx.new_page()

    host, voter, second = window(), window(True), window(True)
    deck = talk()
    deck['story'].append(dict(deck['story'][-1], id='repeat-last', effects=[]))
    prepare(host, url, deck)
    host.click('#present')
    host.keyboard.press('ArrowRight')
    host.keyboard.press('ArrowRight')
    host.click('#presenter-toggle')
    with host.expect_popup() as event:
        host.click('#audience-open')
    projector = event.value
    expect(projector.locator('.frame.is-current')).to_have_attribute('data-frame-id', 'scene-1')
    host.click('#live-tools summary')
    expect(host.locator('#live-open')).to_be_disabled()
    expect(host.locator('#live-choices label').last).to_have_text('Idea 4 · stop 5')
    for i in [1, 2]:
        host.check(f'#live-choices input[value="{i}"]')
    assert not traffic
    host.click('#live-open')
    expect(host.locator('#live-code')).to_be_visible()
    code = host.text_content('#live-code')
    assert len(code) == 7
    labels = [talk()['story'][1]['title'], 'Idea 3']
    assert traffic[0] == dict(op='open', labels=labels), traffic
    assert code not in projector.content() and SECRET not in projector.content()

    def join(page):
        page.goto(url + 'vote.html#' + code)
        page.click('#vote-join button')
        expect(page.locator('#vote-options button')).to_have_text(labels)
        expect(page.locator('img')).to_have_count(0)
        assert page.evaluate('document.body.scrollWidth <= innerWidth')
        assert all(text not in page.content() for text in [SECRET, HIDDEN, 'Idea 1', 'Idea 4', 'New horizons'])

    join(voter)
    join(second)
    choice = voter.locator('#vote-options button').last
    counts = host.locator('#live-counts strong')
    choice.click()
    second.locator('#vote-options button').first.click()
    expect(counts).to_have_text(['1 vote', '1 vote'])
    second.locator('#vote-options button').last.click()
    expect(counts).to_have_text(['0 votes', '2 votes'])
    expect(host.locator('#presentation-progress')).to_have_text('1 / 5')
    expect(projector.locator('.frame.is-current')).to_have_attribute('data-frame-id', 'scene-1')
    voter.context.set_offline(True)
    expect(choice).to_be_disabled()
    voter.context.set_offline(False)
    expect(choice).to_be_enabled()
    voter.reload()
    join(voter)
    expect(choice).to_have_attribute('aria-pressed', 'true')
    choice.click()
    expect(voter.locator('#vote-info')).to_contain_text('recorded')
    expect(counts).to_have_text(['0 votes', '2 votes'])
    host.context.set_offline(True)
    confirm = host.locator('#live-counts button').last
    expect(confirm).to_be_disabled()
    expect(choice).to_be_disabled(timeout=12500)
    expect(voter.locator('#vote-info')).to_contain_text('Speaker disconnected')
    host.context.set_offline(False)
    expect(choice).to_be_enabled()
    expect(confirm).to_be_enabled()
    confirm.click()
    expect(host.locator('#presentation-progress')).to_have_text('3 / 5')
    expect(projector.locator('.frame.is-current')).to_have_attribute('data-frame-id', 'scene-3')
    expect(voter.locator('#vote-info')).to_contain_text('poll ended')
    host.click('#return-story')
    expect(host.locator('#presentation-effect-progress')).to_have_text('Effects 2 / 2')
    print('PASS two voters, rejoin, disconnect, speaker confirmation and Return', engine, flush=True)

    for i in [1, 2]:
        host.check(f'#live-choices input[value="{i}"]')
    host.click('#live-open')
    expect(host.locator('#live-code')).to_be_visible()
    host.context.set_offline(True)
    host.keyboard.press('ArrowLeft')
    expect(host.locator('#presentation-effect-progress')).to_have_text('Effects 1 / 2')
    host.keyboard.press('ArrowRight')
    host.keyboard.press('ArrowRight')
    expect(host.locator('#presentation-progress')).to_have_text('2 / 5')
    expect(host.locator('#live-room')).to_be_hidden()
    host.click('#live-review')
    expect(host.locator('#live-visits label')).to_have_text(['Idea 1', 'Idea 3', 'Idea 1', labels[0]])
    host.locator('#live-visits input').last.uncheck()
    with host.expect_download() as download:
        host.click('#live-download')
    assert download.value.path().read_text() == '1. Idea 1\n2. Idea 3\n3. Idea 1\n'
    assert all(text not in str(traffic) for text in [SECRET, HIDDEN, 'Idea 1', 'Idea 4', 'New horizons'])
    host.click('#exit-presentation')
    expect(host.locator('#live-visits label')).to_have_count(0)
    assert not errors, errors
    browser.close()
    print('PASS offline continuation, visited-only recap and privacy', engine, flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url')
    parser.add_argument('--engine', choices=['chromium', 'firefox', 'webkit'], default='chromium')
    args = parser.parse_args()
    with sync_playwright() as pw:
        exercise(pw, args.url, args.engine)
