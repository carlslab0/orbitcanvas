"""Decode exported videos and sample the reveals, motion, audio and cuts.

Requires Playwright Chromium, NumPy, ffmpeg and ffprobe.
"""
import argparse
from io import BytesIO
import json
from pathlib import Path
import subprocess
import tempfile
import wave

import numpy as np
from playwright.sync_api import sync_playwright,expect


def fixture():
    frames,steps=[],[]
    for i,color in enumerate(['#ea3535','#2652dc','#edc637']):
        key=f'f{i}'
        frames.append(dict(id=key,x=2000*i,y=0,w=960,h=540,title='',
                           backdrop=dict(kind='solid',color=color),items=[]))
        steps.append(dict(type='stop',id=f's{i}',notes='PRIVATE_TALK_NOTES',
                          target=dict(type='frame',frameId=key),transition=dict(travel='cut')))
    frames[0]['items']=[dict(type='shape',id='box',x=330,y=120,w=300,h=300,color='#24c986')]
    steps[0]['effects']=[dict(kind='fade-in',itemId='box',id='reveal',duration=600,delay=200)]
    steps[1]['transition']=dict(travel='wide',easing='linear',duration=1000)
    return dict(title='Movie',version=8,frames=frames,story=steps,
                backdrop=dict(kind='solid',color='#19172b'))


def tone():
    buf=BytesIO()
    with wave.open(buf,'wb') as sound:
        sound.setparams((1,2,44100,0,'NONE','not compressed'))
        t=np.arange(44100*2)/44100
        sound.writeframes((np.sin(t*440*np.pi*2)*12000).astype('<i2').tobytes())
    return buf.getvalue()


def inspect(path,audio,duration):
    assert b'PRIVATE_TALK_NOTES' not in path.read_bytes()
    info=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_format','-show_streams',
                                            '-of','json',str(path)],timeout=25))
    video=next(s for s in info['streams'] if s['codec_type']=='video')
    assert (video['codec_name'],video['width'],video['height'])==('vp8',1280,720)
    assert abs(float(info['format']['duration'])-duration)<.04,info['format']
    streams=[s for s in info['streams'] if s['codec_type']=='audio']
    assert len(streams)==int(audio)
    def decode(*params):
        return subprocess.check_output(['ffmpeg','-v','error','-threads','2','-i',str(path),*params,'-'],
                                       timeout=45)
    if audio:
        assert streams[0]['codec_name']=='opus'
        samples=np.frombuffer(decode('-vn','-ar','48000','-ac','1','-f','s16le'),dtype='<i2')
        assert abs(len(samples)/48000-duration)<.06,len(samples)
        assert np.abs(samples[:48000]).mean()>2000 and np.abs(samples[144000:]).mean()<2
    raw=decode('-an','-vf','fps=20,scale=160:90','-pix_fmt','rgb24','-f','rawvideo')
    return np.frombuffer(raw,dtype='uint8').reshape(-1,90,160,3).astype(int)


def verify(path):
    frames=inspect(path,True,5.8)
    def center(time):
        return frames[round(time*20),45,80]
    def near(time,rgb):
        assert np.max(np.abs(center(time)-np.array(rgb)))<19,(time,center(time),rgb)
    red,green,blue,yellow=(234,53,53),(36,201,134),(38,82,220),(237,198,55)
    near(.5,red)
    near(1.1,red)
    mid=center(1.45)
    assert 60 < mid[0] < 205 and 67 < mid[1] < 180,mid
    near(2.4,green)
    # Both stops are visible halfway through the pullback.
    wide=frames[66]
    mask=((wide[:,:,2]>160)&(wide[:,:,0]<100))
    assert mask[:,80:].sum()>400 and mask[:,:80].sum()==0
    assert (wide[:,0:80,0]>145).sum()>220
    near(4.5,blue)
    near(4.75,blue)
    near(4.85,yellow)
    near(5.5,yellow)
    print('PASS Duration, VP8, Opus, resampling, padding, reveal delay, fade, wide path and cut')


def export(page,work,name):
    with page.expect_download(timeout=90000) as downloaded:
        page.click('#export-save')
    path=work/name
    downloaded.value.save_as(path)
    downloaded.value.delete()
    expect(page.locator('#export-dialog')).to_have_count(0)
    return path


def test(browser,url,work):
    with browser.new_context(viewport=dict(width=1420,height=920),reduced_motion='reduce') as context:
        errors=[]
        context.on('weberror',lambda e: errors.append(str(e.error)[:180]))
        if url.startswith('file:'):
            for pattern in ['http://**/*','https://**/*']:
                context.route(pattern,lambda r:r.abort())
        page=context.new_page()
        page.set_default_timeout(12000)
        page.goto(url)
        expect(page.locator('#deck-name')).to_be_enabled()
        page.set_input_files('#import-file',dict(name='movie.orbit.json',mimeType='application/json',
                                                buffer=json.dumps(fixture()).encode()))
        expect(page.locator('#deck-name')).to_have_value('Movie')
        page.click('#open-export')
        page.select_option('#export-format','webm')
        page.select_option('#export-seconds','1')
        expect(page.locator('#export-save')).to_be_enabled()
        expect(page.locator('#export-message')).to_contain_text('0:06')
        page.click('#export-save')
        page.click('#export-cancel')
        expect(page.locator('#export-message')).to_contain_text('Video cancelled',timeout=20000)
        page.set_input_files('#export-audio',dict(name='broken.wav',mimeType='audio/wav',buffer=b'bad'))
        page.click('#export-save')
        expect(page.locator('#export-message')).to_contain_text('Cannot open this soundtrack')
        page.set_input_files('#export-audio',dict(name='score.wav',mimeType='audio/wav',buffer=tone()))
        path=export(page,work,'movie.webm')
        verify(path)
        page.set_viewport_size(dict(width=375,height=700))
        page.click('#file-toggle')
        page.click('#export-options')
        page.select_option('#export-format','webm')
        page.select_option('#export-inclusion','custom')
        page.fill('#export-range','3')
        assert page.locator('#export-dialog').evaluate('d=>d.clientWidth+1>=d.scrollWidth')
        expect(page.locator('#export-message')).to_contain_text('0:03')
        path=export(page,work,'cut.webm')
        frames=inspect(path,False,3)
        assert np.max(np.abs(frames[10,45,80]-[237,198,55]))<19
        print('PASS Cancel, failed soundtrack recovery, private notes, phone layout and silent single stop')
        page.set_viewport_size(dict(width=1420,height=920))
        deck=fixture()
        deck.update(title='Trails',frames=deck['frames'][:1],story=deck['story'][:1])
        deck['frames'][0]['items'][0].update(x=440,y=230,w=80,h=80)
        deck['story'][0]['effects']=[
            dict(kind='fade-in',itemId='box',id='arrive',motion='path',path=[[180,-150],[360,0]],duration=1000),
            dict(kind='fade-out',itemId='box',id='leave',motion='path',path=[[-180,150],[-360,0]],duration=1000)]
        page.set_input_files('#import-file',dict(name='moves.orbit.json',mimeType='application/json',
                                                buffer=json.dumps(deck).encode()))
        expect(page.locator('#deck-name')).to_have_value('Trails')
        page.click('#open-export')
        page.select_option('#export-format','webm')
        page.select_option('#export-seconds','1')
        path=export(page,work,'path.webm')
        frames=inspect(path,False,5)
        for t,expected in [(1.5,(104,25)),(2.5,(80,45)),(3.5,(56,65))]:
            frame=frames[round(t*20)]
            y,x=np.where((frame[:,:,1]>155)&(frame[:,:,0]<86))
            assert len(x)>35 and abs(x.mean()-expected[0])<4 and abs(y.mean()-expected[1])<4,(
                t,len(x),x.mean(),y.mean())
        assert not errors,errors[:2]
        print('PASS Video contains the entrance and exit paths at the expected positions')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url',nargs='?',default='http://127.0.0.1:3000/')
    parser.add_argument('--out',type=Path)
    args=parser.parse_args()
    with sync_playwright() as pw,tempfile.TemporaryDirectory() as work:
        browser=pw.chromium.launch()
        if args.out:
            args.out.mkdir(exist_ok=True,parents=True)
        test(browser,args.url,args.out or Path(work))
        browser.close()
