"""Opt-in OpenRouter smoke test for the actual standalone build and anonymous test deck.

Run with a restricted OPENROUTER_API_KEY, a trusted freshly built Orbit.html, and
--live. Each case sends one request, except "illustrated" which sends one text
request and one image request. Images cost additional credits.
Credentials stay in the test transport, outside the document, fixtures and logs.
"""
import argparse
import json
import os
from pathlib import Path
import re
import sys
from playwright.sync_api import sync_playwright, expect
from ai_animate import deck
from ai_editor import load
from ai_editor_cloud import select
from chapters import save

ROOT = Path(__file__).resolve().parents[2]
BASE = 'https://openrouter.ai/api/v1/'
MODELS = {'image':'microsoft/mai-image-2.7-flash', 'gemini':'google/gemini-3.1-flash-lite-image'}
CASES = ['image','gemini','process','diagram','chart','animate','draft','illustrated']
MARKER = 'synthetic-browser-placeholder'


def exercise(browser, path, key, case, model):
    with browser.new_context(service_workers='block', viewport=dict(width=1420,height=960)) as context:
        page = context.new_page()
        page.set_default_timeout(10000)
        expected = MODELS.get(case, model)
        target = BASE + ('images' if case in MODELS else 'chat/completions')
        calls, errors, status = [], [], []
        allowed = 1
        context.on('weberror', lambda _: errors.append('page error'))
        page.on('response', lambda r: status.append(r.status) if r.url == target and r.request.method == 'POST' else None)

        def only_case(route):
            req = route.request
            if req.url == target and req.method == 'OPTIONS':
                return route.continue_()
            if req.url != target or req.method != 'POST' or len(calls) >= allowed or req.redirected_from:
                errors.append('unexpected request')
                return route.abort()
            headers = req.headers
            content = req.post_data_json
            if (content['model'] != expected or headers.get('authorization') != 'Bearer ' + MARKER
                    or content.get('provider',{}).get('data_collection') != 'deny'
                    or content.get('provider',{}).get('allow_fallbacks') is not False
                    or any(v in req.post_data for v in ['PRIVATE_SOURCE_CELL','Private detail',MARKER])):
                errors.append('invalid outgoing data')
                return route.abort()
            calls.append(expected)
            return route.continue_(headers={**headers, 'authorization':'Bearer ' + key})

        context.route(re.compile('^https?://'), only_case)
        page.goto(path.resolve(strict=True).as_uri())
        expect(page.locator('#deck-name')).to_be_enabled()
        load(page,deck())
        page.click('#fit')
        page.locator('#world .frame').first.click(position=dict(x=16,y=16))
        original = save(page)
        page.click('#open-ai')
        select(page, 'mode', 'cloud')
        expect(page.locator('#ai-provider-name')).to_have_text('OpenRouter')
        page.click('#ai-model-options > summary')
        page.fill('#ai-router-model',model)
        page.click('#ai-use-key')
        expect(page.locator('#ai-provider-name')).to_have_text('OpenRouter · API key')
        expect(page.locator('#ai-url')).to_have_value(BASE[:-1])
        page.fill('#ai-key',MARKER)
        page.click('#ai-next')
        task = 'draft' if case in ('draft','illustrated') else 'image' if case in MODELS else 'animate' if case=='animate' else 'visual'
        select(page,'task',task)
        if case in MODELS:
            page.select_option('#ai-image-model',expected)
            text = 'One small red sailboat on a calm lake, paper cutout illustration on indigo.'
        elif case == 'animate':
            for box in page.locator('#ai-animate-stops input').all():
                box.check()
            text = ('Trace the first objects from the left over 750 ms, stagger by 120 ms. '
                    'Make the second stop a smooth camera with bend -180, duration 1250 ms and pullback 35. '
                    'Use a wide move to the third, then cut to the final stop.')
        elif task == 'draft':
            select(page,'format','slides')
            page.select_option('#ai-count','3')
            text = 'A 3-slide story about solar energy for students. Go from sunlight to powering a lamp.'
        else:
            page.select_option('#ai-visual-kind',case)
            if case == 'chart':
                page.fill('#ai-visual-data','Region,Visits\nPRIVATE_SOURCE_CELL,12\nWest,20\nSouth,8')
            text = dict(process='A seed to harvest flow, from planting to watering to harvest.',
                        diagram='Explain the four seasons around the central idea of a year.',
                        chart='Compare visits by region, as a bar chart.')[case]
        page.fill('#ai-text',text)
        assert not calls and not errors
        page.click('#ai-next')
        try:
            page.wait_for_selector('#ai-review:visible, #ai-error:not(:empty)',timeout=140000)
            if page.is_visible('#ai-error') or len(calls)!=1 or errors:
                raise RuntimeError('No valid review')
            print('REVIEW',case,'HTTP',status,flush=True)
            if case in MODELS:
                image = page.locator('#ai-image-review img')
                assert image.evaluate('img=>img.naturalWidth>100 && img.naturalHeight>100')
                page.fill('#ai-alt','Sailboat on a lake')
                if case == 'gemini':
                    page.select_option('#ai-image-destination','new')
            elif case == 'animate':
                rows=page.locator('#ai-animate-list > div')
                expect(rows).to_have_count(4)
                rows.nth(1).locator('button').first.click()
                print('MOTION requested bend -180, received',int(page.input_value('#ai-animate-bend')),flush=True)
                page.click('#ai-animate-play')
                page.wait_for_timeout(450)
                assert page.locator('#ai-animate-preview .frame').count()>0
            elif task == 'draft':
                expect(page.locator('#ai-result-title')).to_contain_text('3 slides')
                expect(page.locator('#ai-preview .frame')).to_be_visible()
                assert len(calls)==1
                if case == 'draft':
                    print('PASS draft review')
                    return
                page.select_option('#ai-layout','hero')
                page.click('#ai-illustrate summary')
                page.fill('#ai-image-prompt','A small rooftop solar panel in morning light. Clean papercut artwork.')
                assert len(calls)==1 and not errors
                target, expected, allowed = BASE+'images', MODELS['image'], 2
                page.click('#ai-image-generate')
                page.wait_for_selector('#ai-preview .item-image img, #ai-error:not(:empty)',timeout=140000)
                assert len(calls)==2 and not page.is_visible('#ai-error')
                assert page.locator('#ai-preview .item-image img').evaluate('async img=>{await img.decode(); return img.naturalWidth>100;}')
                page.fill('#ai-image-alt','A rooftop solar panel in morning light.')
                if page.is_visible('#ai-destination'):
                    page.select_option('#ai-destination','current')
            else:
                expect(page.locator('#ai-visual-preview .frame')).to_be_visible()
                expect(page.locator('#ai-visual-type')).to_have_value('bar' if case=='chart' else case)
            page.click('#ai-next')
            if case == 'illustrated':
                page.click('#chapters-apply',timeout=20000)
            expect(page.locator('#orbit-ai')).to_have_count(0)
            approved = save(page)
            assert approved != original and MARKER not in json.dumps(approved)
            if case in MODELS:
                assert len(approved['frames']) == len(original['frames']) + (case == 'gemini')
                item = approved['frames'][-1 if case == 'gemini' else 0]['items'][-1]
                assert item['type']=='image' and item['src'].startswith('data:image/jpeg;base64,')
                assert item['text'] == 'Sailboat on a lake'
            elif case == 'illustrated':
                assert len(approved['frames'])==len(original['frames'])+3
                item, = [i for i in approved['frames'][-3]['items'] if i['type']=='image']
                assert item['src'].startswith('data:image/jpeg;base64,') and item['text']=='A rooftop solar panel in morning light.'
            elif case == 'animate':
                assert approved['story'][0]['effects'] and approved['story'][1]['transition']['bend'] == -180
                assert approved['story'][1]['transition']['duration'] == 1250
            else:
                assert len(approved['frames'])==len(original['frames'])+1 and len(approved['frames'][-1]['items'])>3
            page.click('#undo')
            assert save(page)==original
            # Reopen the exact file in another empty context.
            with browser.new_context(offline=True,service_workers='block') as empty:
                again = empty.new_page()
                again.goto(path.resolve().as_uri())
                expect(again.locator('#deck-name')).to_be_enabled()
                load(again,approved)
                assert save(again)==approved
            assert not errors and len(calls)==allowed
            print('PASS',case,'HTTP',status,'insert/apply, undo, offline reopen',flush=True)
        except Exception as failure:
            # Never include arbitrary page text, server replies, auth headers or
            # stack traces from browser automation in the report.
            category = 'validation'
            msg = (page.locator('#ai-error').text_content() or '') if page.locator('#ai-error').count() else ''
            for term in ('budget','usable image','usable animation','invalid visual','timed out','connection','denied','too large','private'):
                if term in msg.lower():
                    category=term
                    break
            print('FAIL',case,'HTTP',status,'attempts',len(calls),type(failure).__name__,
                  'line',failure.__traceback__.tb_lineno,category,errors[:1],flush=True)
            raise


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('path',type=Path)
    parser.add_argument('--live',action='store_true')
    parser.add_argument('--engine',choices=['chromium','webkit','firefox'],default='chromium')
    parser.add_argument('--model',default='openai/gpt-4.1-mini')
    parser.add_argument('--cases',nargs='+',choices=CASES,default=['process','animate','image'])
    args=parser.parse_args()
    secret=os.environ.pop('OPENROUTER_API_KEY','') if args.live else ''
    if not secret:
        sys.exit('SKIP Requires --live and OPENROUTER_API_KEY')
    sys.path.insert(0,str(ROOT))
    from tools.portable import build
    if args.path.read_text(encoding='utf-8') != build():
        sys.exit('Use a freshly built standalone file matching this source.')
    failed = False
    with sync_playwright() as pw:
        browser = getattr(pw,args.engine).launch()
        for case in dict.fromkeys(args.cases):
            try:
                exercise(browser,args.path,secret,case,args.model)
            except Exception:
                print('FAILED',case,flush=True)
                failed = True
        browser.close()
    sys.exit(1 if failed else 0)
