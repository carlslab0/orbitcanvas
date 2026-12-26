// WebCodecs produces elementary VP8 and Opus packets. WebM stores those packets
// in timestamped Matroska clusters, with a cue index pointing at video keyframes.
const videoConfig = (width, height, framerate) => ({
  codec: 'vp8', width, height, framerate, latencyMode: 'quality',
  bitrate: Math.round(Math.max(300000, Math.min(40000000, width * height * framerate * .2))),
});
const audioConfig = numberOfChannels => ({
  codec: 'opus', numberOfChannels, sampleRate: 48000, bitrate: numberOfChannels === 1 ? 64000 : 128000,
});

export async function supportsWebM(withAudio = false) {
  try {
    if (!globalThis.VideoFrame || !globalThis.VideoEncoder ||
        !(await VideoEncoder.isConfigSupported(videoConfig(1280, 720, 24))).supported) return false;
    return !withAudio || Boolean(globalThis.AudioData && globalThis.AudioEncoder &&
      (await AudioEncoder.isConfigSupported(audioConfig(2))).supported);
  } catch {
    return false;
  }
}

// EBML integers are big-endian. Size fields include a leading length marker,
// and the all-ones value at each width is reserved for unknown sizes.
function uint(value, width = 1) {
  while (value >= 256 ** width) width++;
  const result = new Uint8Array(width);
  for (let i = width - 1; i >= 0; i--) {
    result[i] = value % 256;
    value = Math.floor(value / 256);
  }
  return result;
}

function size(value) {
  let width = 1;
  while (value >= 128 ** width - 1) width++;
  const bytes = uint(value, width);
  bytes[0] |= 128 >> (width - 1);
  return bytes;
}

function real(value) {
  const buf = new Uint8Array(8);
  new DataView(buf.buffer).setFloat64(0, value);
  return buf;
}

function join(parts) {
  const output = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    output.set(part, offset);
    offset += part.length;
  }
  return output;
}

const text = value => new TextEncoder().encode(value);
const element = (id, ...parts) => join([uint(id), size(parts.reduce((n, p) => n + p.length, 0)), ...parts]);
const integer = (id, value) => element(id, uint(value));

function tracks(width, height, fps, opus) {
  const video = element(0xae, integer(0xd7, 1), integer(0x73c5, 1), integer(0x83, 1),
    integer(0x9c, 0), element(0x86, text('V_VP8')), integer(0x23e383, Math.round(1e9 / fps)),
    element(0xe0, integer(0xb0, width), integer(0xba, height)));
  if (!opus) return element(0x1654ae6b, video);
  const sound = element(0xae, integer(0xd7, 2), integer(0x73c5, 2), integer(0x83, 2),
    integer(0x9c, 0), element(0x86, text('A_OPUS')), element(0x63a2, opus.header),
    integer(0x56aa, Math.round(opus.skip * 1e9 / 48000)), integer(0x56bb, 80000000),
    element(0xe1, element(0xb5, real(48000)), integer(0x9f, opus.channels)));
  return element(0x1654ae6b, video, sound);
}

function block(packet, base, previous) {
  const offset = packet.time - base;
  const simple = packet.audio && !packet.padding;
  const head = Uint8Array.of(packet.audio ? 0x82 : 0x81, offset >> 8, offset, simple ? 0x80 : 0);
  if (simple) return element(0xa3, head, packet.data);
  const body = element(0xa1, head, packet.data);
  if (packet.audio) return element(0xa0, body, element(0x75a2, uint(packet.padding, 8)));
  // Explicit BlockDuration covers still frames, including a long final hold.
  // A BlockGroup is a keyframe when it has no signed ReferenceBlock offset.
  const fields = [body, integer(0x9b, packet.duration)];
  if (!packet.key) fields.push(element(0xfb, uint(2 ** 32 + previous - packet.time, 4)));
  return element(0xa0, ...fields);
}

function indexes(cues, infoLength, tracksLength) {
  // Fixed-width positions allow calculating the index's own size in one pass.
  const seek = (id, pos) => element(0x4dbb, element(0x53ab, uint(id)), element(0x53ac, uint(pos, 8)));
  const head = pos => element(0x114d9b74, seek(0x1549a966, pos), seek(0x1654ae6b, pos + infoLength),
    seek(0x1c53bb6b, pos + infoLength + tracksLength));
  const seekHead = head(head(0).length);
  const cueList = start => element(0x1c53bb6b, join(cues.map(({ time, offset }) =>
    element(0xbb, integer(0xb3, time), element(0xb7, integer(0xf7, 1), element(0xf1, uint(start + offset, 8)))))));
  const first = seekHead.length + infoLength + tracksLength + cueList(0).length;
  return { seekHead, cueTable: cueList(first) };
}

async function mux(width, height, fps, duration, packets, opus, check) {
  const header = element(0x1a45dfa3, integer(0x4286, 1), integer(0x42f7, 1), integer(0x42f2, 4),
    integer(0x42f3, 8), element(0x4282, text('webm')), integer(0x4287, 4), integer(0x4285, 2));
  const info = element(0x1549a966, integer(0x2ad7b1, 1000000), element(0x4489, real(duration)),
    element(0x4d80, text('Orbit')), element(0x5741, text('Orbit')));
  const streams = tracks(width, height, fps, opus);
  const clusters = [], cues = [];
  let base, previous, parts, length = 0;
  function seal() {
    const bytes = parts.reduce((total, part) => total + part.length, 0);
    const blob = new Blob([uint(0x1f43b675), size(bytes), ...parts]);
    length += blob.size;
    clusters.push(blob);
  }
  // For equal times put the video keyframe first, so cues always point
  // directly at its cluster. Relative block timecodes are signed 16-bit.
  packets.sort((a, b) => a.time - b.time || Number(a.audio) - Number(b.audio));
  for (let i = 0; i < packets.length; i++) {
    if (i && i % 512 === 0) {
      await new Promise(resolve => setTimeout(resolve, 0));
      check();
    }
    const packet = packets[i];
    if (!parts || packet.key || packet.time - base > 32767) {
      if (parts) seal();
      base = packet.time;
      if (packet.key) cues.push({ time: base, offset: length });
      parts = [integer(0xe7, base)];
    }
    parts.push(block(packet, base, previous));
    if (!packet.audio) previous = packet.time;
    packets[i] = null;
  }
  seal();
  const { seekHead, cueTable } = indexes(cues, info.length, streams.length);
  const total = seekHead.length + info.length + streams.length + cueTable.length + length;
  return new Blob([header, uint(0x18538067), size(total), seekHead, info, streams, cueTable, ...clusters],
    { type: 'video/webm' });
}

const cancelled = () => new DOMException('Video export cancelled.', 'AbortError');

export async function createWebM({ width, height, fps, signal, audio }) {
  if (signal?.aborted) throw cancelled();
  if (![width, height].every(n => Number.isInteger(n) && n > 0) || !Number.isFinite(fps) || fps < 1 || fps > 1000) {
    throw Error('Choose a valid video size and frame rate.');
  }
  if (audio && (audio.sampleRate !== 48000 || ![1, 2].includes(audio.numberOfChannels) ||
      typeof audio.copyFromChannel !== 'function')) throw Error('Use 48 kHz mono or stereo audio.');
  const supported = await supportsWebM(Boolean(audio));
  if (signal?.aborted) throw cancelled();
  if (!supported) throw Error(audio ? 'This browser cannot encode WebM audio. Try a silent video.' :
    'This browser cannot encode VP8 video. Try a current Chromium browser.');

  const packets = [], pending = new Map(), waiting = new Set();
  let video, sound, failure, finishing = false, closed = false;
  let last = -1, duration = 0, nextKey = 0, bytes = 0;
  function release(error) {
    if (closed) return;
    closed = true;
    failure = error;
    signal?.removeEventListener('abort', cancel);
    for (const encoder of [video, sound]) if (encoder && encoder.state !== 'closed') encoder.close();
    for (const wake of waiting) wake();
    packets.length = 0;
    pending.clear();
    audio = null;
  }
  function cancel() { release(cancelled()); }
  function check() { if (failure) throw failure; }
  function open() {
    check();
    if (finishing || closed) throw Error('This video export has already finished.');
  }
  function failed(message) {
    release(Error(message));
    check();
  }
  async function drain(encoder) {
    while (encoder.encodeQueueSize >= 4) {
      await new Promise(resolve => {
        function wake() {
          encoder.removeEventListener('dequeue', wake);
          waiting.delete(wake);
          resolve();
        }
        waiting.add(wake);
        encoder.addEventListener('dequeue', wake);
      });
      check();
    }
  }
  function store(chunk, packet) {
    bytes += chunk.byteLength;
    if (bytes > 512 * 1024 * 1024) return release(Error('This video is too large. Export fewer stops.'));
    packet.data = new Uint8Array(chunk.byteLength);
    chunk.copyTo(packet.data);
    packets.push(packet);
  }
  signal?.addEventListener('abort', cancel, { once: true });
  const videoError = 'Cannot encode this video. Try a smaller export or a different browser.';
  try {
    video = new VideoEncoder({
      output(chunk) {
        const packet = pending.get(chunk.timestamp);
        if (!packet) return release(Error(videoError));
        pending.delete(chunk.timestamp);
        packet.key = chunk.type === 'key';
        store(chunk, packet);
      },
      error: () => release(Error(videoError)),
    });
    video.configure(videoConfig(width, height, fps));
  } catch { failed(videoError); }

  async function add(canvas, timeMs, durationMs, keyframe = false) {
    open();
    const time = Math.round(timeMs), end = Math.round(timeMs + durationMs);
    if (!Number.isFinite(timeMs) || !Number.isFinite(durationMs) || timeMs < 0 ||
        time <= last || !Number.isSafeInteger(end * 1000) || end <= time) {
      failed('Video frames need increasing timestamps and positive durations.');
    }
    if (canvas.width !== width || canvas.height !== height) failed('Video frames must all match the export size.');
    const keyFrame = keyframe || time >= nextKey || end - time >= 1000;
    if (keyFrame) nextKey = time + 2000;
    last = time;
    duration = end;
    const timestamp = time * 1000;
    pending.set(timestamp, { time, duration: end - time, audio: false });
    try {
      const frame = new VideoFrame(canvas, { timestamp, duration: (end - time) * 1000 });
      try { video.encode(frame, { keyFrame }); } finally { frame.close(); }
      await drain(video);
      check();
    } catch { failed(videoError); }
  }

  async function encodeAudio() {
    const channels = audio.numberOfChannels;
    const error = 'Cannot encode this soundtrack. Try exporting without audio.';
    let header, tail, origin;
    sound = new AudioEncoder({
      output(chunk, metadata) {
        const description = metadata?.decoderConfig?.description;
        if (description) header = ArrayBuffer.isView(description)
          ? new Uint8Array(description.buffer, description.byteOffset, description.byteLength)
          : new Uint8Array(description);
        origin ??= chunk.timestamp;
        tail = { audio: true, time: Math.round((chunk.timestamp - origin) / 1000), duration: (chunk.duration ?? 20000) / 1000 };
        store(chunk, tail);
      },
      error: () => release(Error(error)),
    });
    sound.configure(audioConfig(channels));
    // AudioData uses whole channel planes. Feed 100 ms at a time, keeping
    // transient memory bounded even for a long stereo soundtrack.
    for (let offset = 0; offset < audio.length; offset += 4800) {
      const count = Math.min(4800, audio.length - offset);
      const data = new Float32Array(count * channels);
      for (let c = 0; c < channels; c++) audio.copyFromChannel(data.subarray(c * count, (c + 1) * count), c, offset);
      const frame = new AudioData({ format: 'f32-planar', sampleRate: 48000, numberOfChannels: channels,
        numberOfFrames: count, timestamp: Math.round(offset * 1e6 / 48000), data });
      try { sound.encode(frame); } finally { frame.close(); }
      await drain(sound);
      check();
    }
    await sound.flush();
    check();
    sound.close();
    if (!header || header.length < 19 || header[9] !== channels || !tail) failed(error);
    const skip = header[10] + 256 * header[11];
    // OpusHead pre-skip accounts for codec lookahead. Remove only the
    // extra samples produced by flushing the last partial packet.
    const extra = (tail.time + tail.duration) * 48 - skip - audio.length;
    tail.padding = Math.max(0, Math.round(extra * 1e9 / 48000));
    return { header, skip, channels };
  }

  async function finish() {
    open();
    finishing = true;
    if (last < 0) failed('Add at least one frame to the video.');
    try {
      await video.flush();
      check();
      video.close();
      if (pending.size || !packets[0]?.key) failed(videoError);
      const opus = audio ? await encodeAudio() : null;
      const blob = await mux(width, height, fps, duration, packets, opus, check);
      check();
      release();
      return blob;
    } catch { failed('Cannot finish this video. Try a shorter export or remove the soundtrack.'); }
  }
  return { add, finish, cancel };
}
