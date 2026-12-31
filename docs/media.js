// Loading videos: sound samples, thumbnails, and speech-to-text.
import { chunksToWords, uid } from "./core.js?v=33";
import { hinglishWords } from "./hinglish.js?v=33";

export const once = (el, ev) => new Promise((r) => el.addEventListener(ev, r, { once: true }));

export async function seek(v, t) {
  if (Math.abs(v.currentTime - t) < 0.001 && v.readyState >= 2 && !v.seeking) return;
  const done = once(v, "seeked");
  v.currentTime = t;
  await Promise.race([done, new Promise((r) => setTimeout(r, 6000))]); // a video that was swapped meanwhile never says that it is there
}

let audioCtx = null;
export const audio = () => (audioCtx ||= new AudioContext());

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
  // the whole sound of a very long video wouldn't fit in memory; the desktop tool listens to it by itself
  const long = m.duration > 1800 && location.hostname === "127.0.0.1";
  m.sound = (long ? Promise.reject(new Error("long")) : readSound(file)).then((s) => { m.samples = s; m.peaks = loudness(s); onUpdate(); }, () => {});
  makeThumbs(m, url, onUpdate).catch((err) => console.warn("thumbnails", err));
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

let worker = null;

// The new speech library needs a browser from 2022 or later; After Effects 2024 has an older one.
const OLD = !("structuredClone" in globalThis);
/** What to say when Hindi was heard by one of the small speech AIs, which often get it wrong. */
export let hindiTip = "";
/** The speech AI sometimes gets stuck and writes one word over and over; three in a row can really be said. */
const noLoops = (words) => words.filter((w, i) => i < 3 || [1, 2, 3].some((k) => words[i - k].word !== w.word));
/** Speech to words. onStatus(text, 0..1 or null). */
export function transcribe(m, model, language, onStatus) {
  worker ||= new Worker(new URL(OLD ? "./whisper-old.js?v=33" : "./whisper-worker.js?v=33", import.meta.url), { type: "module" });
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
        hindiTip = data.language === "hi" && ["tiny", "base"].includes(data.size) ? " For Hindi, the quality \"Automatic\" hears much better." : "";
        resolve(hinglishWords(noLoops(chunksToWords(data.chunks, m.duration, data.wordLevel))));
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
