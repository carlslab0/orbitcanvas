"""Ask Orbit help, mock generation and navigation with external requests blocked."""
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright
from ai_editor import MODEL, open_ai, reply
from frame_sets import download


def exercise(browser, url, mobile):
    context = browser.new_context(viewport=dict(width=375, height=812) if mobile else dict(width=1340, height=860),
                                  has_touch=mobile, reduced_motion='reduce', service_workers='block')
    context.set_default_timeout(7000)
    errors, external = [], []
    context.on('weberror', lambda event: errors.append(str(event.error)))

    def route(request):
        target = urlsplit(request.request.url)
        if target.scheme in ('http', 'https') and target.netloc != urlsplit(url).netloc:
            external.append(target.netloc)
            return request.abort()
        request.continue_()

    context.route('**/*', route)
    page = context.new_page()
    page.add_init_script(MODEL + """
      Object.defineProperty(navigator, 'gpu', {value: undefined, configurable: true});
    """)
    page.goto(url)
    expect(page.locator('#world .frame-title').first).to_have_text('Beyond the Horizon')
    if page.locator('#welcome-dismiss').is_visible():
        page.click('#welcome-dismiss')
    original = download(page)
    context.set_offline(True)

    open_ai(page, 'ask')
    expect(page.locator('#ai-help-matches')).to_contain_text('Available offline')
    expect(page.locator('#ai-next')).to_be_disabled()
    question = 'How do I create a linked chart from a table?'
    page.fill('#ai-text', question)
    expect(page.locator('#ai-help-matches summary').first).to_have_text('Create linked chart')
    assert page.evaluate('aiTest.prompts.length') == 0
    assert page.locator('#orbit-ai').evaluate('(d) => d.scrollWidth <= d.clientWidth + 1')
    answer = '1. Select the table.\n2. Choose Create linked chart.\n<button id="new-deck">New presentation</button>'
    reply(page, answer)
    expect(page.locator('#ai-answer')).to_be_visible()
    assert page.locator('#ai-answer').text_content() == answer
    expect(page.locator('#ai-answer *')).to_have_count(0)
    expect(page.locator('#ai-next')).to_have_text('Done')
    prompt = page.evaluate('aiTest.prompts[0]')
    assert question in prompt and 'Create linked chart' in prompt and 'Edit table' in prompt
    assert 'Beyond the Horizon' not in prompt and 'Make it real' not in prompt
    assert 'Invitation links' not in prompt and len(prompt) < 4000
    page.click('#ai-next')
    expect(page.locator('#orbit-ai')).to_have_count(0)
    assert download(page) == original

    # The static guide still works when neither local engine is available.
    page.evaluate("LanguageModel.availability = async () => 'unavailable'")
    if page.locator('#open-ai').is_visible():
        page.click('#open-ai')
    else:
        page.click('#file-toggle')
        page.click('#menu-ai')
    page.locator('label:has(input[name=ai-task][value=ask])').click()
    page.fill('#ai-text', 'Chart')
    expect(page.locator('#ai-next')).to_be_disabled()
    row = page.locator('#ai-help-matches details').first
    expect(row.locator('summary')).to_have_text('Chart')
    row.locator('summary').click()
    expect(row).to_contain_text('CSV')
    expect(row.locator('button')).to_contain_text('chart', ignore_case=True)
    row.locator('button').click()
    expect(page.locator('#orbit-ai')).to_have_count(0)
    expect(page.locator('#chart-form')).to_be_visible()
    page.click('#chart-close')
    assert download(page) == original
    assert page.evaluate('aiTest.prompts.length === 1 && aiTest.destroyed === 1')
    context.close()
    assert not errors, errors[:2]
    assert not external, external
    print('PASS Ask Orbit offline guide, navigation, local answer and unchanged deck', 'mobile' if mobile else 'desktop')


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = getattr(pw, sys.argv[2] if len(sys.argv) > 2 else 'chromium').launch()
        for mobile in (False, True):
            exercise(browser, sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:3000/', mobile)
        browser.close()
