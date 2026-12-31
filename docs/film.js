// The finished video, made picture by picture. Nothing runs against the clock, so a slow computer takes longer but drops nothing.
import { ArrayBufferTarget, Muxer } from "./mp4-muxer.js?v=34";

export const FILM_FPS = 30;
const RATE = 48000, PICTURES = ["avc1.640028", "avc1.640033", "avc1.4d0028", "avc1.42E028"], SOUNDS = [["mp4a.40.2", "aac"], ["opus", "opus"]];

/** What this browser can write for a picture of this size, or null when it can't make a film this way. */
export async function filmKind(width, height) {
  if (!globalThis.VideoEncoder || !globalThis.AudioEncoder) return null;
  const size = { width, height, framerate: FILM_FPS, bitrate: width * height > 1.5e6 ? 12e6 : 6e6 }, ok = (E, o) => E.isConfigSupported(o).then((r) => r.supported, () => false);
  let picture = null, sound = null;
  for (const codec of PICTURES) if (!picture && await ok(VideoEncoder, { codec, ...size })) picture = { codec, ...size };
  for (const [codec, name] of SOUNDS) {
    const o = { codec, sampleRate: RATE, numberOfChannels: 2, bitrate: 192000 };
    if (!sound && await ok(AudioEncoder, o)) sound = { ...o, name };
  }
  return picture && sound ? { picture, sound } : null;
}

/** An empty sheet for the sound of a film, to be filled and then rendered. */
export const soundSheet = (seconds) => new OfflineAudioContext(2, Math.max(1, Math.ceil(seconds * RATE)), RATE);

/** kind: from filmKind(). draw(t): puts the picture of a moment on the canvas. sound: an AudioBuffer. on(part): how far it is. going(): false stops it.
    Gives the MP4, or null when it was stopped. */
export async function makeFilm({ canvas, seconds, kind, draw, sound, on, going }) {
  const target = new ArrayBufferTarget(), { name, ...voice } = kind.sound;
  const muxer = new Muxer({ target, fastStart: "in-memory", firstTimestampBehavior: "offset", video: { codec: "avc", width: kind.picture.width, height: kind.picture.height, frameRate: FILM_FPS }, audio: { codec: name, numberOfChannels: 2, sampleRate: RATE } });
  let bad = null;
  const error = (err) => { bad ||= err; };
  const pictures = new VideoEncoder({ output: (c, m) => muxer.addVideoChunk(c, m), error }), sounds = new AudioEncoder({ output: (c, m) => muxer.addAudioChunk(c, m), error });
  try {
    pictures.configure(kind.picture);
    sounds.configure(voice);
    const step = RATE / 10, sides = [0, 1].map((i) => sound.getChannelData(Math.min(i, sound.numberOfChannels - 1)));
    for (let at = 0; at < sound.length; at += step) {
      const n = Math.min(step, sound.length - at), data = new Float32Array(n * 2);
      sides.forEach((s, i) => data.set(s.subarray(at, at + n), i * n));
      const piece = new AudioData({ format: "f32-planar", sampleRate: RATE, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round((at / RATE) * 1e6), data });
      sounds.encode(piece);
      piece.close();
    }
    const all = Math.max(1, Math.round(seconds * FILM_FPS));
    for (let i = 0; i < all; i++) {
      if (bad) throw bad;
      if (!going()) return null;
      await draw(Math.min(seconds - 0.001, i / FILM_FPS + 0.002)); // a touch later, so that rounding never shows the picture before
      const frame = new VideoFrame(canvas, { timestamp: Math.round((i * 1e6) / FILM_FPS), duration: Math.round(1e6 / FILM_FPS) });
      pictures.encode(frame, { keyFrame: i % (FILM_FPS * 2) === 0 });
      frame.close();
      while (pictures.encodeQueueSize > 4 && !bad) await new Promise((r) => setTimeout(r, 4));
      on((i + 1) / all);
    }
    await Promise.all([pictures.flush(), sounds.flush()]);
    if (bad) throw bad;
    muxer.finalize();
    return new Blob([target.buffer], { type: "video/mp4" });
  } finally {
    for (const e of [pictures, sounds]) if (e.state !== "closed") e.close();
  }
}
