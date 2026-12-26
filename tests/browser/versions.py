"""Local version history with retention, rollback and tab conflicts.

Use --live to exercise the real five-minute interval over at least 70 minutes.
The default advances only Date.now() in the retention test.
"""
import argparse
import json
import time
from playwright.sync_api import sync_playwright,expect
from library_e2e import menu, open_library, card

ROWS = '#versions-list .version-row'
LABEL = 'Personal milestone <img src=x>'


def boot(ctx,url):
    page=ctx.new_page()
    page.set_default_timeout(12000)
    page.goto(url)
    expect(page.locator('#deck-name')).to_be_enabled()
    return page


def rename(page,title):
    page.fill('#deck-name',title)
    page.press('#deck-name','Enter')
    expect(page.locator('#save-status')).to_have_text('Saved locally')


def history(page):
    menu(page,'history-open')
    expect(page.locator('#version-save')).to_be_enabled()
    return page.locator(ROWS)


def named(page,label=LABEL):
    page.fill('#version-label',label)
    page.click('#version-save')
    expect(page.locator(ROWS).filter(has_text=label)).to_have_count(1)
    expect(page.locator('#version-save')).to_be_enabled()


def action(row,name):
    row.locator('[data-version-action='+name+']').click()


def snapshot(page,row):
    with page.expect_download() as save:
        action(row,'download')
    file=save.value
    assert file.suggested_filename.endswith('.orbit'), file.suggested_filename
    doc=json.loads(file.path().read_bytes())
    file.delete()
    return doc


def close(page):
    page.click('#versions-close')
    expect(page.locator('#versions-dialog')).to_be_hidden()


def check(ctx,url):
    page=boot(ctx,url)
    original=page.input_value('#deck-name')
    rows=history(page)
    expect(rows).to_have_count(0)
    named(page)
    expect(rows.locator('img')).to_have_count(0)
    doc=snapshot(page,rows.first)
    assert doc['title']==original and LABEL not in json.dumps(doc)
    close(page)
    rename(page,'Edited after checkpoint')
    page.reload()
    expect(page.locator('#deck-name')).to_have_value('Edited after checkpoint')
    page.set_viewport_size(dict(width=320,height=660))
    rows=history(page)
    expect(rows).to_have_count(1)
    assert page.locator('#versions-dialog').evaluate('d=>d.scrollWidth<=d.clientWidth+1')
    action(rows.first,'copy')
    expect(page.locator('#deck-name')).to_have_value(original+' (restored)')
    expect(history(page)).to_have_count(0)
    close(page)
    page.set_viewport_size(dict(width=1260,height=800))
    open_library(page)
    card(page,'Edited after checkpoint').locator('[data-action=open]').click()
    expect(page.locator('#deck-name')).to_have_value('Edited after checkpoint')
    rows=history(page)
    assert snapshot(page,rows.first)==doc
    action(rows.first,'remove')
    page.keyboard.press('Escape')
    expect(rows).to_have_count(1)
    action(rows.first,'remove')
    action(rows.first,'confirm')
    expect(rows).to_have_count(0)
    close(page)
    print('PASS Local version, safe text, download, restore as isolated copy, original intact, cancel and remove')


def quota(ctx,url):
    page=boot(ctx,url)
    original=page.input_value('#deck-name')
    rename(page,'Version one')
    rows=history(page)
    assert snapshot(page,rows.first)['title']==original
    named(page,'Please keep')
    close(page)
    page.evaluate("""() => {
      const put=IDBObjectStore.prototype.put;
      window.deny=1;
      IDBObjectStore.prototype.put=function(value,key){
        if (this.name==='decks' && typeof key==='number' && window.deny-->0)
          throw new DOMException('Full','QuotaExceededError');
        return put.apply(this,arguments);
      };
    }""")
    rename(page,'Retry')
    rows=history(page)
    expect(rows).to_have_count(1)
    expect(rows.first).to_contain_text('Please keep')
    assert snapshot(page,rows.first)['title']=='Version one'
    close(page)
    other=boot(ctx,url)
    expect(other.locator('#deck-name')).to_have_value('Retry')
    other_rows=history(other)
    rename(page,'Changed in first tab')
    other.fill('#version-label','Stale')
    other.click('#version-save')
    expect(other.locator('#versions-error')).to_contain_text('Another tab')
    expect(other_rows).to_have_count(1)
    close(other)
    other.close()
    print('PASS Quota retry preserves named version and stale tab cannot create a mislabelled snapshot')


def retention(ctx,url,live):
    page=boot(ctx,url)
    start=time.monotonic()
    rows=history(page)
    named(page,'Baseline')
    close(page)
    if not live:
        page.evaluate('() => {window.skew=0; const real=Date.now.bind(Date); Date.now=()=>real()+skew}')
    for turn in range(1,15):
        if live:
            # Exercise real autosaves while waiting for the next checkpoint.
            for pulse in range(5):
                rename(page,f'Draft {turn}-{pulse}')
                page.wait_for_timeout(60400)
        else:
            rename(page,f'Draft {turn}-4')
            page.evaluate('window.skew+=302000')
        rename(page,f'After version {turn}')
        rename(page,f'Minor revision {turn}')
        rows=history(page)
        expect(rows).to_have_count(min(turn,12)+1)
        expect(rows.last).to_contain_text('Baseline')
        assert snapshot(page,rows.first)['title']==f'Draft {turn}-4'
        close(page)
        if live and turn%3==0:
            page.reload()
            expect(page.locator('#deck-name')).to_have_value(f'Minor revision {turn}')
        print(f'{time.monotonic()-start:.1f}s · {turn} version boundaries',flush=True)
    rows=history(page)
    assert snapshot(page,rows.nth(11))['title']=='Draft 3-4'
    assert snapshot(page,rows.last)['title'] != 'Draft 1-4'
    print('PASS Retention keeps the 12 most recent automatic versions and the named baseline')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url',nargs='?',default='http://127.0.0.1:3000/')
    parser.add_argument('--live',action='store_true')
    parser.add_argument('--engine',choices=['chromium','firefox','webkit'],default='chromium')
    args=parser.parse_args()
    with sync_playwright() as pw:
        browser=getattr(pw,args.engine).launch()
        for test in (check,quota,retention):
            with browser.new_context(viewport=dict(width=1320,height=880),reduced_motion='reduce') as context:
                if args.url.startswith('file:'):
                    for pattern in ['http://**/*','https://**/*']:
                        context.route(pattern,lambda r:r.abort())
                errors=[]
                context.on('weberror',lambda e: errors.append(str(e.error)[:130]))
                if test is retention:
                    test(context,args.url,args.live)
                else:
                    test(context,args.url)
                assert not errors,errors[:2]
        browser.close()
