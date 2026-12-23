// Loading videos: sound samples, thumbnails, and speech-to-text.
import { chunksToWords, uid } from "./core.js?v=8";

export const once = (el, ev) => new Promise((r) => el.addEventListener(ev, r, { once: true }));

export async function seek(v, t) {
  if (Math.abs(v.currentTime - t) < 0.001 && v.readyState >= 2 && !v.seeking) return;
  const done = once(v, "seeked");
  v.currentTime = t;
  await done;
}

let audioCtx = null;
export const audio = () => (audioCtx ||= new AudioContext());

/** A short swoosh, made on the spot, for the moment of a cut. */
export function whoosh(dest) {
  const audioCtx = audio();
  const t0 = audioCtx.currentTime;
  const len = 0.35;
  const buf = audioCtx.createBuffer(1, Math.ceil(audioCtx.sampleRate * len), audioCtx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const n = audioCtx.createBufferSource();
  n.buffer = buf;
  const bp = audioCtx.createBiquadFilter();
  bp.type = "bandpass"; bp.Q.value = 1.2;
  bp.frequency.setValueAtTime(400, t0);
  bp.frequency.exponentialRampToValueAtTime(3500, t0 + len);
  const g = audioCtx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(0.25, t0 + 0.08);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + len);
  n.connect(bp).connect(g).connect(dest);
  n.start(t0); n.stop(t0 + len);
}

const RATE = 16000;
const THUMB_H = 64;
export const PEAKS_PER_SEC = 50;

function openVideo(url) {
  const v = document.createElement("video");
  v.playsInline = true;
  v.preload = "auto";
  v.src = url;
  return new Promise((resolve, reject) => {
    v.onerror = () => reject(new Error("This browser can't open that video. Try an MP4 file."));
    v.onloadeddata = () => { v.onerror = v.onloadeddata = null; resolve(v); };
    v.load();
  });
}

async function readSound(file) {
  const decoded = await audio().decodeAudioData(await file.arrayBuffer());
  const off = new OfflineAudioContext(1, Math.ceil(decoded.duration * RATE), RATE);
  const node = off.createBufferSource();
  node.buffer = decoded;
  node.connect(off.destination);
  node.start();
  return (await off.startRendering()).getChannelData(0);
}

function loudness(samples) {
  const step = RATE / PEAKS_PER_SEC;
  const peaks = new Float32Array(Math.ceil(samples.length / step));
  for (let i = 0; i < samples.length; i++) {
    const p = (i / step) | 0, v = Math.abs(samples[i]);
    if (v > peaks[p]) peaks[p] = v;
  }
  return peaks;
}

/** Opens a file. Thumbnails and sound keep loading after this returns; onUpdate fires as they arrive. */
export async function loadMedia(file, holder, onUpdate) {
  const url = URL.createObjectURL(file);
  const video = await openVideo(url);
  holder.appendChild(video);
  if (!Number.isFinite(video.duration)) { // recorded WebM files have no length until you seek to the end
    const known = once(video, "durationchange");
    video.currentTime = 1e7;
    await known;
    await seek(video, 0);
  }
  const m = {
    id: uid(), file, name: file.name, video, duration: video.duration, node: null,
    samples: null, sampleRate: RATE, peaks: null, thumbs: [], thumbEvery: 1, poster: null,
    words: null, // words exactly as heard; edited captions live in the project
  };
  m.sound = readSound(file).then((s) => { m.samples = s; m.peaks = loudness(s); onUpdate(); }, () => {});
  m.thumbsReady = makeThumbs(m, url, onUpdate).catch((err) => console.warn("thumbnails", err));
  return m;
}

async function makeThumbs(m, url, onUpdate) {
  const v = await openVideo(url);
  const n = Math.min(90, Math.max(6, Math.ceil(m.duration / 2)));
  m.thumbEvery = m.duration / n;
  for (let i = 0; i < n; i++) {
    await seek(v, Math.min(m.duration - 0.05, (i + 0.5) * m.thumbEvery));
    const c = document.createElement("canvas");
    c.height = THUMB_H;
    c.width = Math.max(1, Math.round((THUMB_H * v.videoWidth) / v.videoHeight));
    c.getContext("2d").drawImage(v, 0, 0, c.width, c.height);
    m.thumbs.push(c);
    if (i === 1) { // a sharper one for the library
      m.poster = document.createElement("canvas");
      m.poster.width = 320;
      m.poster.height = Math.round((320 * v.videoHeight) / v.videoWidth);
      m.poster.getContext("2d").drawImage(v, 0, 0, 320, m.poster.height);
    }
    onUpdate();
  }
  v.removeAttribute("src");
  v.load();
}

/** Average colour difference between two pictures, 0..1, looked at very small. */
const tiny = document.createElement("canvas");
tiny.width = 16;
tiny.height = 9;
const tinyCtx = tiny.getContext("2d", { willReadFrequently: true });
function shrink(img) {
  tinyCtx.drawImage(img, 0, 0, 16, 9);
  return tinyCtx.getImageData(0, 0, 16, 9).data;
}
function difference(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) if (i % 4 < 3) sum += Math.abs(a[i] - b[i]);
  return sum / (16 * 9 * 3 * 255);
}

/** Times where the picture changes at once, such as a cut to another shot. */
export async function findScenes(m) {
  if (m.scenes) return m.scenes;
  await m.thumbsReady;
  const small = m.thumbs.map(shrink), times = [], limit = 0.14;
  const v = await openVideo(m.video.src);
  for (let i = 1; i < small.length && times.length < 40; i++) {
    if (difference(small[i - 1], small[i]) < limit) continue;
    // narrow it down; a pan or a slow change shows no sudden jump at the end of this
    let lo = (i - 0.5) * m.thumbEvery, hi = lo + m.thumbEvery, a = small[i - 1], b = small[i];
    while (hi - lo > 0.02) {
      const mid = (lo + hi) / 2;
      await seek(v, mid);
      const c = shrink(v);
      if (difference(a, c) > difference(c, b)) { hi = mid; b = c; } else { lo = mid; a = c; }
    }
    if (difference(a, b) >= limit * 0.8) times.push(lo); // just before the change, so the old clip never shows the new shot
  }
  v.removeAttribute("src");
  v.load();
  return (m.scenes = times);
}

let worker = null;

/** Speech to words. onStatus(text, 0..1 or null). */
export function transcribe(m, model, language, onStatus) {
  worker ||= new Worker(new URL("./whisper-worker.js?v=8", import.meta.url), { type: "module" });
  const files = {};
  return new Promise((resolve, reject) => {
    worker.onmessage = ({ data }) => {
      if (data.type === "progress" && data.data.status === "progress" && data.data.total) {
        files[data.data.file] = [data.data.loaded, data.data.total];
        const [l, t] = Object.values(files).reduce((a, [x, y]) => [a[0] + x, a[1] + y], [0, 0]);
        onStatus(`Downloading the speech AI, ${Math.round((l / t) * 100)}%`, l / t);
      } else if (data.type === "loaded") {
        onStatus(`Listening to ${m.name}`, null);
      } else if (data.type === "result") {
        resolve(chunksToWords(data.chunks, m.duration, data.wordLevel));
      } else if (data.type === "error") reject(new Error(data.message));
    };
    worker.onerror = (e) => {
      worker = null;
      reject(new Error(e.message || "The speech AI couldn't start. Check your internet and try again."));
    };
    const copy = new Float32Array(m.samples); // the original stays here for pause detection
    worker.postMessage({ audio: copy, model, language }, [copy.buffer]);
  });
}
