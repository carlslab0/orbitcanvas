"""Export the included First flight story, decode it and verify random access.

With --repeats N, create one long continuous show with N distinct sections.
Use --out first-flight.webm to retain the exported file.
"""
import argparse
from copy import deepcopy
import json
from pathlib import Path
import subprocess
import tempfile
import time

from playwright.sync_api import sync_playwright,expect


def stops(nodes):
    for node in nodes:
        if node['type']=='section':
            yield from stops(node['children'])
        else:
            yield node


def show(count):
    example=json.loads(subprocess.check_output(['node','examples/flightpath.mjs']))
    original=example['story']
    if count>1:
        steps=list(stops(original))
        example['story']=[]
        for i in range(count):
            scene=deepcopy(steps)
            for s in scene:
                if i:
                    s['id']+=f'-{i}'
                    for effect in s['effects']:
                        effect['id']+=f'-{i}'
            example['story'].append(dict(type='section',id='section-'+str(i),title='Pass '+str(i),children=scene))
    return example


def sample(player,time):
    return player.evaluate("""async seconds => {
      const video=document.querySelector('video');
      const loaded=new Promise((resolve,reject) => {
        video.onseeked=resolve;
        video.onerror=()=>reject(Error('Video seek failed'));
      });
      video.currentTime=seconds;
      await loaded;
      // 'seeked' fires as soon as the demuxer moves. A compositor may still
      // have the previous frame queued until the next display refresh.
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      const canvas=document.createElement('canvas');
      canvas.width=48;canvas.height=27;
      const ctx=canvas.getContext('2d');
      ctx.drawImage(video,0,0,48,27);
      return Array.from(ctx.getImageData(0,0,48,27).data);
    }""",time)


def test(browser,url,destination,count,hold):
    example=show(count)
    with browser.new_context(viewport=dict(width=1480,height=930)) as context:
        errors=[]
        context.on('weberror',lambda e: errors.append(str(e.error)[:130]))
        if url.startswith('file:'):
            for pattern in ['http://**/*','https://**/*']:
                context.route(pattern,lambda r:r.abort())
        page=context.new_page()
        page.goto(url)
        expect(page.locator('#deck-name')).to_be_enabled()
        page.set_input_files('#import-file',dict(name='Show.orbit.json',mimeType='application/json',
                                                buffer=json.dumps(example).encode()))
        expect(page.locator('#deck-name')).to_have_value(example['title'])
        page.click('#open-export')
        page.select_option('#export-format','webm')
        page.select_option('#export-seconds',str(hold))
        expect(page.locator('#export-save')).to_be_enabled()
        expected=page.inner_text('#export-message').split()[-1]
        m,s=map(int,expected.split(':'))
        start=time.monotonic()
        page.on('console',lambda msg:print(msg.text,flush=True) if msg.text.startswith('Orbit video') else None)
        page.evaluate("""() => {
            const status = document.getElementById('export-message');
            let last;
            new MutationObserver(()=>{
              const val=status.textContent;
              if (last!==val && val.endsWith('0%')) console.log('Orbit video · '+val);
              last=val;
            }).observe(status,{childList:true});
        }""")
        with page.expect_download(timeout=1000*(180+120*count)) as files:
            page.click('#export-save')
        files.value.save_as(destination)
        files.value.delete()
        print(f'PASS Exported {count*6} stops in {time.monotonic()-start:.1f}s · {destination.stat().st_size} bytes')
        result=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_format','-show_streams',
                                                   '-of','json',str(destination)],timeout=30))
        video=result['streams'][0]
        duration=float(result['format']['duration'])
        assert (video['codec_name'],video['width'],video['height'])==('vp8',1280,720)
        assert 0<=m*60+s-duration<1.001,(duration,m,s)
        # Decode every packet, including variable-duration hold frames.
        frames=subprocess.check_output(['ffmpeg','-xerror','-loglevel','error','-threads','2','-i',str(destination),
            '-vf','scale=48:27','-pix_fmt','rgba','-fps_mode','passthrough','-enc_time_base','1:1000',
            '-f','rawvideo','-'],timeout=60+30*count)
        frame_size=48*27*4
        assert len(frames)%frame_size==0
        stamps=json.loads(subprocess.check_output(['ffprobe','-v','error','-select_streams','v:0','-show_packets',
            '-show_entries','packet=pts_time,duration_time','-of','json',str(destination)],timeout=35))['packets']
        assert len(frames)//frame_size==len(stamps)
        for previous,next_frame in zip(stamps,stamps[1:]):
            assert float(next_frame['pts_time'])>float(previous['pts_time'])
            assert abs(float(previous['pts_time'])+float(previous['duration_time'])-float(next_frame['pts_time']))<.002
        print('PASS Decoded',len(stamps),'frames with strictly increasing continuous timestamps',flush=True)
        page.close()
        player=context.new_page()
        player.set_content('<input type="file"><video preload="auto" muted></video>')
        player.set_input_files('input',destination)
        player.evaluate("""() => {
            const blob=document.querySelector('input').files[0];
            document.querySelector('video').src=URL.createObjectURL(blob);
        }""")
        player.wait_for_function('document.querySelector("video")?.readyState>=2')
        duration2=player.locator('video').evaluate('v=>v.duration')
        assert abs(duration2-duration)<.1,(duration2,duration)
        early=sample(player,hold/2)
        final=sample(player,duration-.2)
        def distance(first,second):
            return sum(abs(a-b) for a,b in zip(first,second))/len(first)
        print('Browser endpoint difference',round(distance(early,final),2),
              'Decoded difference',round(distance(frames[:frame_size],frames[-frame_size:]),2),flush=True)
        assert distance(frames[:frame_size],frames[-frame_size:])>8
        assert distance(early,final)>8
        assert distance(early,frames[:frame_size])<8
        assert distance(final,frames[-frame_size:])<8
        cycle=(duration+1.06)/count
        for i in [*range(count-1,-1,-1),0,count-1]:
            actual=sample(player,i*cycle+hold/2+.03*(i%3))
            assert distance(early,actual)<3,(i,distance(early,actual))
        assert not errors,errors[:1]
        print(f'PASS Decoded {duration:.3f}s · verified {count+4} random-access seeks')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url',nargs='?',default='http://127.0.0.1:3000/')
    parser.add_argument('--repeats',type=int,default=1)
    parser.add_argument('--hold',type=int,choices=[1,2,3,5,8,10],default=3)
    parser.add_argument('--out',type=Path)
    args=parser.parse_args()
    with sync_playwright() as pw,tempfile.TemporaryDirectory() as work:
        browser=pw.chromium.launch()
        test(browser,args.url,args.out or Path(work)/'show.webm',args.repeats,args.hold)
        browser.close()
