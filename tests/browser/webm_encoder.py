"""Exercise Orbit's local WebCodecs module, Chromium seeking, FFmpeg and ffprobe.

Run python3 tests/browser/webm_encoder.py with Playwright's Chromium, ffmpeg and ffprobe available.
This harness needs no server, microphone, codecs from a remote site or example project.
"""
import array
import base64
import json
from pathlib import Path
import subprocess
import tempfile

from playwright.sync_api import sync_playwright


MODULE = Path(__file__).resolve().parents[2] / 'web/export/webm.js'
ENCODE = """async ({frames, channels, seeks}) => {
  const {createWebM, supportsWebM} = window.codec;
  if (!await supportsWebM(channels > 0)) throw Error('WebCodecs unavailable');
  const canvas = document.createElement('canvas');
  canvas.width = 320; canvas.height = 180;
  const context = canvas.getContext('2d');
  const total = frames.reduce((sum, frame) => sum + frame[0], 0);
  let audio;
  if (channels) {
    audio = new AudioBuffer({numberOfChannels:channels, sampleRate:48000, length:total*48});
    for (let channel = 0; channel < channels; channel++) {
      const samples = audio.getChannelData(channel);
      for (let i=0; i<samples.length; i++) samples[i] = .25 * Math.sin(2*Math.PI*440*(channel+1)*i/48000);
    }
  }
  const encoder = await createWebM({width:320,height:180,fps:24,audio});
  let time = 0;
  for (const [duration, color, keyframe] of frames) {
    context.fillStyle = color;
    context.fillRect(0,0,320,180);
    await encoder.add(canvas, time, duration, keyframe);
    time += duration;
  }
  const blob = await encoder.finish();
  if (blob.type !== 'video/webm') throw Error('Missing WebM MIME type');
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  document.body.append(video);
  // A detached, paused video can fire seeked while drawImage still reads
  // the previous surface. Wait for the compositor to present each frame,
  // including the initial frame, before measuring its actual pixel color.
  const painted = () => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error('Timed out waiting for video frame')), 5000);
    video.requestVideoFrameCallback(() => { clearTimeout(timer); resolve(); });
  });
  const wait = event => new Promise((resolve, reject) => {
    const timer = setTimeout(()=>reject(Error('Timed out waiting for '+event)),5000);
    video.addEventListener(event, () => { clearTimeout(timer); resolve(); }, {once:true});
    video.onerror = () => reject(Error(video.error.message));
  });
  const loading = Promise.all([wait('loadeddata'), painted()]);
  video.src = URL.createObjectURL(blob);
  await loading;
  const colors = [];
  for (const t of seeks) {
    const done = Promise.all([wait('seeked'), painted()]);
    video.currentTime = t;
    await done;
    context.drawImage(video,0,0);
    colors.push([...context.getImageData(160,90,1,1).data].slice(0,3));
  }
  const duration = video.duration, seekable = video.seekable.length ? video.seekable.end(0) : 0;
  URL.revokeObjectURL(video.src);
  video.removeAttribute('src');
  video.load();
  video.remove();
  const data = await new Promise(resolve => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.readAsDataURL(blob);
  });
  return {duration,seekable,colors,data};
}"""

GUARDS = """async () => {
  const {createWebM} = window.codec;
  const canvas = document.createElement('canvas');
  canvas.width = 320; canvas.height = 180;
  canvas.getContext('2d').fillRect(0,0,320,180);
  const settings = {width:320, height:180, fps:24};
  async function rejected(action, name) {
    try { await action(); } catch(error) {
      if (error.name === name && error.message) return;
      throw error;
    }
    throw Error('Expected '+name);
  }
  const controller = new AbortController();
  const cancelled = await createWebM({...settings,signal:controller.signal});
  await cancelled.add(canvas,0,100);
  controller.abort();
  await rejected(() => cancelled.finish(), 'AbortError');
  await rejected(() => createWebM({...settings,signal:controller.signal}), 'AbortError');
  const active = await createWebM(settings);
  await active.add(canvas,0,40);
  const finishing = active.finish();
  active.cancel();
  active.cancel();
  await rejected(() => finishing, 'AbortError');
  await rejected(() => active.add(canvas,40,40), 'AbortError');
  const empty = await createWebM(settings);
  await rejected(() => empty.finish(), 'Error');
  const repeat = await createWebM(settings);
  await repeat.add(canvas,0,100);
  await rejected(() => repeat.add(canvas,0,100), 'Error');
  await rejected(() => createWebM({...settings, audio:new AudioBuffer({length:4410,sampleRate:44100})}), 'Error');
}"""


def decode(path, stream, *args):
    return subprocess.check_output(['ffmpeg', '-v', 'error', '-threads', '1', '-i', str(path),
                                    '-map', '0:' + stream, '-threads', '1', *args, 'pipe:1'], timeout=20)


def render(page, path, frames, channels, seeks):
    result = page.evaluate(ENCODE, dict(frames=frames, channels=channels, seeks=list(seeks)))
    path.write_bytes(base64.b64decode(result['data']))
    expected = sum(frame[0] for frame in frames) / 1000
    # Chromium can report the last raw Opus timestamp before its 6.5 ms
    # decoder delay is subtracted. Check the actual file and samples exactly below.
    tolerance = .0066 if channels else .001
    assert abs(result['duration'] - expected) < tolerance, (result['duration'], expected)
    assert abs(result['seekable'] - expected) < tolerance, (result['seekable'], expected)
    for t, rgb in zip(seeks, result['colors']):
        assert rgb[seeks[t]] > 185 and sum(rgb) - rgb[seeks[t]] < 105, (t, rgb)
    report = json.loads(subprocess.check_output(
        ['ffprobe', '-v', 'error', '-show_streams', '-show_packets', '-show_format', '-of', 'json', str(path)],
        timeout=20))
    video = report['streams'][0]
    assert video['codec_name'] == 'vp8' and (video['width'], video['height']) == (320, 180)
    assert video['avg_frame_rate'] == '24/1', video['avg_frame_rate']
    assert abs(float(report['format']['duration']) - expected) < .001
    packets = [packet for packet in report['packets'] if packet['codec_type'] == 'video']
    assert len(packets) == len(frames)
    pixels = decode(path, 'v', '-vf', 'scale=1:1', '-pix_fmt', 'rgb24', '-fps_mode', 'passthrough',
                    '-enc_time_base', '1:1000', '-f', 'rawvideo')
    assert len(pixels) == len(frames)*3
    time, previous_key = 0, -2000
    for index, (packet, (ms, color, key)) in enumerate(zip(packets, frames)):
        assert packet['pts'] == time and packet['duration'] == ms, (index, packet)
        if key or time - previous_key >= 2000:
            assert 'K' in packet['flags']
        if 'K' in packet['flags']:
            previous_key = time
        actual = pixels[index*3:index*3+3]
        assert all(abs(a-b) < 14 for a, b in zip(actual, bytes.fromhex(color[1:]))), (index, color, actual)
        time += ms
    if not channels:
        assert len(report['streams']) == 1
        return
    audio = report['streams'][1]
    assert audio['codec_name'] == 'opus' and audio['channels'] == channels and audio['sample_rate'] == '48000'
    # CodecDelay shifts Opus timestamps back by 6.5 ms. An audio packet may
    # therefore appear a few milliseconds before a video packet at a shared boundary.
    ordered = [int(p['pts']) for p in report['packets']]
    assert all(t2 >= t1 - 8 for t1, t2 in zip(ordered, ordered[1:]))
    samples = array.array('f', decode(path, 'a', '-f', 'f32le'))
    assert len(samples) == time * 48 * channels, (len(samples), time * 48 * channels)
    for channel in range(channels):
        track = samples[channel::channels]
        middle = track[12000:60000]
        crossings = sum(a < 0 <= b for a, b in zip(middle, middle[1:]))
        assert abs(crossings - 440 * (channel+1)) <= 2, crossings
        assert max(track[:960]) > .15 and max(track[-960:]) > .15


def run(page, directory):
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)[:200]))
    page.on('request', lambda req: errors.append(req.url[:100]) if req.url.startswith('http') else None)
    harness = directory / 'test.html'
    harness.write_text('<!doctype html><meta charset="utf-8"><title>Encoder</title>', encoding='utf-8')
    page.goto(harness.as_uri())
    source = 'data:text/javascript;base64,' + base64.b64encode(MODULE.read_bytes()).decode()
    page.evaluate('async source => { window.codec = await import(source); }', source)
    red, green, blue = '#ef2020', '#20ef20', '#2020ef'
    render(page, directory / 'holds.webm',
           [(1000, red, False), (42, red, True), (41, red, False), (125, red, False),
            (30000, green, True), (2292, blue, True)], 0, {32.5: 2, 1.5: 1, 25.3: 1, .2: 0})
    print('PASS Silent VP8, variable durations, 30-second hold and forward/backward seeking')
    for channels, tail in [(1, 369), (2, 404)]:
        render(page, directory / f'audio{channels}.webm',
               [(1007, red, True), (638, green, True), (tail, blue, True)], channels,
               {1.8: 2, .3: 0, 1.45: 1})
    print('PASS Opus mono and stereo, interleaving and decoded sample count including final partial packet')
    render(page, directory / 'motion.webm',
           [(40, [red, green, blue][i % 3], i in (0, 20)) for i in range(90)], 0, {})
    print('PASS All 90 frames survive encoder backpressure')
    page.evaluate(GUARDS)
    assert not errors, errors
    print('PASS AbortSignal and explicit cancellation, invalid inputs and offline operation')


if __name__ == '__main__':
    with sync_playwright() as pw, tempfile.TemporaryDirectory() as work:
        browser = pw.chromium.launch()
        try:
            run(browser.new_page(offline=True), Path(work))
        finally:
            browser.close()
