import { createWebM } from '../export/webm.js';

// Always author a new stream. A playback range or a seek in the recipient's
// player would still leave the original samples and metadata in the file.
function bounds(player, duration) {
  const start = Number(player.dataset.clipStart ?? 0);
  const end = Number(player.dataset.clipEnd ?? duration);
  if (!Number.isFinite(duration) || !(start >= 0 && start < end && end <= duration + .0005)) {
    throw Error('Check the clip range.');
  }
  return [start, Math.min(end, duration)];
}

async function audioClip(player, src) {
  const bytes = Uint8Array.from(atob(src.split(',')[1]), c => c.charCodeAt(0));
  const audio = await new OfflineAudioContext(2, 1, 48000).decodeAudioData(bytes.buffer);
  const [start, end] = bounds(player, audio.duration);
  const rate = audio.sampleRate, channels = audio.numberOfChannels;
  const first = Math.ceil(start * rate), length = Math.floor(end * rate) - first;
  const size = length * channels * 2;
  if (length < 1 || channels > 2 || size > 64 * 1024 * 1024) throw Error('Choose a shorter mono or stereo clip.');
  const wav = new DataView(new ArrayBuffer(44 + size));
  function tag(offset, text) {
    for (let i = 0; i < text.length; i++) wav.setUint8(offset + i, text.charCodeAt(i));
  }
  tag(0, 'RIFF');
  wav.setUint32(4, size + 36, true);
  tag(8, 'WAVEfmt ');
  wav.setUint32(16, 16, true);
  wav.setUint16(20, 1, true);
  wav.setUint16(22, channels, true);
  wav.setUint32(24, rate, true);
  wav.setUint32(28, rate * 2 * channels, true);
  wav.setUint16(32, 2 * channels, true);
  wav.setUint16(34, 16, true);
  tag(36, 'data');
  wav.setUint32(40, size, true);
  for (let c = 0; c < channels; c++) {
    const samples = audio.getChannelData(c);
    for (let i = 0; i < length; i++) {
      const sample = Math.max(-1, Math.min(1, samples[first + i]));
      wav.setInt16(44 + (i * channels + c) * 2, sample * 32767, true);
    }
  }
  return new Blob([wav], { type: 'audio/wav' });
}

function waitFor(video, event, signal) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(fail, 7000);
    const listeners = new AbortController();
    function finish(done) {
      clearTimeout(timeout);
      listeners.abort();
      done();
    }
    function fail() { finish(() => reject(Error('Could not decode this video.'))); }
    video.addEventListener(event, () => finish(resolve), { signal: listeners.signal });
    video.addEventListener('error', fail, { signal: listeners.signal });
    signal.addEventListener('abort', fail, { signal: listeners.signal });
  });
}

// Sample a paused decoder. currentTime reports the requested seek, which can
// point into a frame that began BEFORE the cut. Check the decoded frame's own
// presentation timestamp and skip that frame as well. Never use the poster.
async function silentClip(player, src, signal) {
  const video = document.createElement('video');
  let stream;
  try {
    video.muted = true;
    video.src = src;
    await waitFor(video, 'loadeddata', signal);
    const [start, end] = bounds(player, video.duration);
    const fps = 20, duration = Math.floor((end - start) * 1000);
    if (duration < 1 || duration > 180000) throw Error('Choose a clip up to three minutes.');
    const ratio = Math.min(1, 1280 / video.videoWidth, 720 / video.videoHeight);
    const canvas = document.createElement('canvas');
    const width = canvas.width = Math.max(1, Math.round(video.videoWidth * ratio));
    const height = canvas.height = Math.max(1, Math.round(video.videoHeight * ratio));
    const context = canvas.getContext('2d', {alpha:false});
    stream = await createWebM({ width, height, fps, signal });
    let count = 0;
    for (let t = 0; t < duration; t += 1000 / fps) {
      signal.throwIfAborted();
      video.currentTime = start + t / 1000;
      await waitFor(video, 'seeked', signal);
      const frame = new VideoFrame(video);
      try {
        if (!Number.isSafeInteger(frame.timestamp)) throw Error('No frame timestamp.');
        if (frame.timestamp < Math.ceil(start * 1e6) || frame.timestamp >= Math.floor(end * 1e6)) {
          context.fillStyle = '#17142d';
          context.fillRect(0, 0, width, height);
        } else {
          context.drawImage(frame, 0, 0, width, height);
          count++;
        }
      } finally { frame.close(); }
      await stream.add(canvas, t, Math.min(duration - t, 1000 / fps));
    }
    if (!count) throw Error('No complete frames in the selected range.');
    return await stream.finish();
  } finally {
    stream?.cancel();
    video.removeAttribute('src');
    video.load();
  }
}

export async function encodeClip(player, src, signal) {
  const audio = player.localName === 'audio';
  if (!src.startsWith('data:' + player.localName + '/') || !src.includes(';base64,')) throw Error('Embedded clips only.');
  const output = audio ? await audioClip(player, src) : await silentClip(player, src, signal);
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(output);
  });
}
