// Sound effects. The built-in ones are made by the page itself, so there is nothing to download or license.
import { audio } from "./media.js?v=34";
import { uid } from "./core.js?v=34";

const RATE = 44100;

/** One tone that slides from f[0] to f[1] and fades away. */
function tone(ac, { f, at = 0, len, vol = 1, type = "sine", slide = len }) {
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f[0], at);
  if (f[1]) o.frequency.exponentialRampToValueAtTime(f[1], at + slide);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, at + len);
  o.connect(g).connect(ac.destination);
  o.start(at);
  o.stop(at + len);
}
/** Filtered noise. peak: how far in (0 to 1) it is loudest. */
function noise(ac, { f, at = 0, len, vol = 1, type = "bandpass", q = 1.2, peak = 0.02 }) {
  const buf = ac.createBuffer(1, Math.ceil(RATE * len), RATE), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const n = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain();
  n.buffer = buf;
  b.type = type;
  b.Q.value = q;
  b.frequency.setValueAtTime(f[0], at);
  b.frequency.exponentialRampToValueAtTime(f[1] || f[0], at + len);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + len * peak);
  g.gain.exponentialRampToValueAtTime(0.0001, at + len);
  n.connect(b).connect(g).connect(ac.destination);
  n.start(at);
}
const metal = (ac, base, len, at = 0, vol = 1) => [[1, 1], [2, 0.5], [2.99, 0.35], [4.17, 0.22], [5.43, 0.12]]
  .forEach(([k, v]) => tone(ac, { f: [base * k], at, len: len / k ** 0.6, vol: vol * v }));

/** Soft notes that swell and fade, for music. */
function chord(ac, notes, at, len, vol) {
  for (const [i, f] of notes.entries()) for (const off of [-1.5, 1.5]) {
    const o = ac.createOscillator(), b = ac.createBiquadFilter(), g = ac.createGain();
    o.type = "triangle";
    o.frequency.value = f;
    o.detune.value = off * (3 + i);
    b.type = "lowpass";
    b.frequency.value = 900;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(vol, at + len * 0.3);
    g.gain.setValueAtTime(vol, at + len * 0.6);
    g.gain.linearRampToValueAtTime(0.0001, at + len);
    o.connect(b).connect(g).connect(ac.destination);
    o.start(at);
    o.stop(at + len);
  }
}
const CHORDS = [[130.8, 196, 246.9, 329.6], [110, 164.8, 196, 261.6], [87.3, 174.6, 220, 329.6], [98, 146.8, 246.9, 293.7]];

/** name: { label, len: seconds, make, file }. file: a recording in sfx/ (see its CREDITS.txt); make is there for when it can't be loaded. loop: music that starts again. plan.py lists the same names for Claude. */
export const SOUNDS = {
  whoosh: { label: "Whoosh", len: 0.42, file: "whoosh", make: (ac) => noise(ac, { f: [400, 3500], len: 0.35, peak: 0.25 }) },
  swipe: { label: "Swipe", len: 0.2, make: (ac) => noise(ac, { f: [2500, 7000], len: 0.18, peak: 0.3, q: 0.8 }) },
  drop: { label: "Water drop", len: 0.4, make: (ac) => {
    tone(ac, { f: [420, 1500], len: 0.16, slide: 0.09 });
    tone(ac, { f: [700, 1900], at: 0.13, len: 0.14, slide: 0.07, vol: 0.35 });
  } },
  pop: { label: "Pop", len: 0.12, file: "pop", make: (ac) => tone(ac, { f: [260, 900], len: 0.1, slide: 0.06 }) },
  click: { label: "Click", len: 0.09, file: "click", make: (ac) => { noise(ac, { f: [3200], len: 0.03 }); tone(ac, { f: [1900, 900], len: 0.03, vol: 0.5 }); } },
  ding: { label: "Ding", len: 1.1, make: (ac) => { tone(ac, { f: [1760], len: 1.05 }); tone(ac, { f: [3520], len: 0.6, vol: 0.3 }); } },
  bell: { label: "Bell", len: 2, make: (ac) => metal(ac, 620, 1.95) },
  cash: { label: "Money", len: 0.95, make: (ac) => {
    noise(ac, { f: [5000, 3000], len: 0.07, vol: 0.5 });
    metal(ac, 1480, 0.4, 0.08, 0.7);
    metal(ac, 1975, 0.75, 0.18);
  } },
  sparkle: { label: "Sparkle", len: 0.9, make: (ac) => [1568, 2093, 2637, 3136, 4186].forEach((f, i) => tone(ac, { f: [f], at: i * 0.06, len: 0.55, vol: 0.7 })) },
  shutter: { label: "Camera", len: 0.2, make: (ac) => { noise(ac, { f: [2600], len: 0.05 }); noise(ac, { f: [1700], at: 0.09, len: 0.07 }); } },
  typing: { label: "Typing", len: 0.8, make: (ac) => [0, 0.11, 0.2, 0.34, 0.43, 0.55, 0.7].forEach((at, i) => noise(ac, { f: [1800 + (i * 577) % 1300], at, len: 0.035, vol: 0.6 + (i % 3) * 0.2 })) },
  boom: { label: "Boom", len: 1.4, make: (ac) => { tone(ac, { f: [130, 34], len: 1.35, slide: 0.5 }); noise(ac, { f: [300, 60], len: 0.5, type: "lowpass", vol: 0.5 }); } },
  riser: { label: "Riser", len: 2.01, file: "riser", make: (ac) => { noise(ac, { f: [250, 6000], len: 1.55, peak: 0.93, q: 2 }); } },
  wrong: { label: "Wrong", len: 0.5, make: (ac) => [0, 0.2].forEach((at) => tone(ac, { f: [165, 150], at, len: 0.22, type: "sawtooth" })) },
  "music-calm": { label: "Music: calm", len: 16, loop: true, make: (ac) => CHORDS.forEach((c, i) => chord(ac, c, i * 4, i < 3 ? 4.8 : 4, 0.2)) },
  "music-beat": { label: "Music: light beat", len: 19.2, loop: true, make: (ac) => {
    CHORDS.forEach((c, i) => chord(ac, c, i * 4.8, i < 3 ? 5.4 : 4.8, 0.1));
    for (let n = 0; n < 32; n++) { // 100 beats a minute
      const at = n * 0.6;
      if (n % 2 === 0) tone(ac, { f: [110, 45], at, len: 0.28, slide: 0.12, vol: 0.55 }); else noise(ac, { f: [1800, 1200], at, len: 0.12, vol: 0.14 });
      noise(ac, { f: [8000], at: at + 0.3, len: 0.05, vol: 0.07 });
      const c = CHORDS[Math.floor(n / 8)];
      tone(ac, { f: [c[[1, 3, 2, 3][n % 4]] * 2], at, len: 0.5, vol: 0.12, type: "triangle" });
    }
  } },
};

Object.assign(SOUNDS, Object.fromEntries([ // recorded, see sfx/CREDITS.txt; the second part is what is played when the file can't be loaded
  ["swoosh", "Low swoosh", 0.35, "whoosh"], ["impact", "Film impact", 4, "boom"], ["thud", "Soft thud", 0.53, "boom"], ["drum", "Dull drum", 0.66, "boom"], ["tick", "Small tick", 0.13, "click"], ["glass", "Glass tap", 0.28, "ding"],
  ["chime", "Two notes", 0.54, "ding"], ["softbell", "Soft bell", 0.76, "bell"], ["triangle", "Triangle", 4, "bell"], ["plop", "Plop", 0.24, "pop"], ["blip", "Digital blip", 0.22, "click"], ["glitch", "Glitch", 2.99, "typing"],
  ["powerup", "Power up", 1.11, "sparkle"], ["keyboard", "Fast typing", 3.8, "typing"],
].map(([k, label, len, other]) => [k, { label, len, file: k, make: SOUNDS[other].make }])));

const within = (v, lo, hi, other) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : other);
/** A sound that Claude made up for this video. made: { label, layers }, only numbers and names, checked here again. */
export function addMadeSound(name, made) {
  if (SOUNDS[name] || !/^made-\w+$/.test(name) || !Array.isArray(made?.layers)) return;
  const layers = made.layers.slice(0, 12).filter((o) => ["tone", "noise", "metal"].includes(o?.type)).map((o) => ({
    type: o.type, f: [within(o.from, 25, 14000, 600), within(o.to, 25, 14000, within(o.from, 25, 14000, 600))], at: within(o.at, 0, 2.5, 0), len: within(o.len, 0.02, 2.5, 0.3), vol: within(o.vol, 0.02, 1, 0.8),
    peak: within(o.peak, 0.01, 0.98, 0.02), q: within(o.q, 0.3, 12, 1.2), wave: ["sine", "triangle", "square", "sawtooth"].includes(o.wave) ? o.wave : "sine",
  }));
  if (!layers.length) return;
  SOUNDS[name] = { label: String(made.label || "New sound").slice(0, 40), len: Math.max(...layers.map((o) => o.at + o.len)) + 0.02, make: (ac) => {
    for (const { type, f, at, len, vol, peak, q, wave } of layers) {
      if (type === "tone") tone(ac, { f, at, len, vol, type: wave });
      else if (type === "metal") metal(ac, f[0], len, at, vol);
      else noise(ac, { f, at, len, vol, q, peak });
    }
  } };
}

const ready = new Map(); // name -> AudioBuffer
const loading = new Map();
export const isReady = (name) => ready.has(name);
export const bufferOf = (name) => ready.get(name);
/** Take in a song (see music.js). It is not in the list of effects. */
export function keepSound(name, label, buf) {
  SOUNDS[name] = { label, len: buf.duration, song: true };
  ready.set(name, buf);
}
/** Make a built-in sound. It is kept, so this is only slow once. */
export function loadSound(name) {
  if (!SOUNDS[name]?.make) return Promise.resolve();
  if (!loading.has(name)) loading.set(name, (async () => {
    const { len, make, file } = SOUNDS[name], ac = new OfflineAudioContext(1, Math.ceil(len * RATE), RATE);
    let buf = null;
    if (file) try {
      const got = await fetch(new URL(`./sfx/${file}.ogg`, import.meta.url));
      if (got.ok) buf = await ac.decodeAudioData(await got.arrayBuffer());
    } catch (err) { console.warn(`The sound ${file} is made here instead: ${err.message}`); }
    if (!buf) { make(ac); buf = await ac.startRendering(); }
    const d = buf.getChannelData(0);
    let top = 0;
    for (const v of d) top = Math.max(top, Math.abs(v));
    for (let i = 0; i < d.length; i++) d[i] *= 0.9 / (top || 1); // all equally loud, so one volume suits all
    ready.set(name, buf);
  })());
  return loading.get(name);
}
export const loadSounds = () => Promise.all(Object.keys(SOUNDS).map(loadSound));

/** A built-in sound as a WAV file in base64, for After Effects. */
export async function soundFile(name) {
  await loadSound(name);
  const d = ready.get(name).getChannelData(0), out = new DataView(new ArrayBuffer(44 + d.length * 2)), put = (at, text) => [...text].forEach((c, i) => out.setUint8(at + i, c.charCodeAt(0)));
  put(0, "RIFF"); out.setUint32(4, 36 + d.length * 2, true); put(8, "WAVEfmt "); out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 1, true);
  out.setUint32(24, RATE, true); out.setUint32(28, RATE * 2, true); out.setUint16(32, 2, true); out.setUint16(34, 16, true); put(36, "data"); out.setUint32(40, d.length * 2, true);
  for (let i = 0; i < d.length; i++) out.setInt16(44 + i * 2, Math.max(-1, Math.min(1, d[i])) * 32767, true);
  const bytes = new Uint8Array(out.buffer);
  let text = "";
  for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(text);
}

/** Add a sound file of the person. It stays until the page is closed, like their videos. */
export const soundFiles = new Map(); // name -> its file, to keep it with a chat
export async function addSoundFile(file, name = `file-${uid()}`) {
  const buf = await audio().decodeAudioData(await file.arrayBuffer());
  soundFiles.set(name, file);
  SOUNDS[name] = { label: file.name.replace(/\.[^.]+$/, "").slice(0, 60), len: buf.duration };
  ready.set(name, buf);
  return name;
}

/** Play a sound into dest, from a point in it and for at most len seconds. at: when, in a sound that isn't played but made. Returns a function that stops it. */
export function playSound(name, dest, { vol = 0.5, from = 0, len = Infinity, loop = false, buf = ready.get(name), at } = {}) {
  if (!buf || (from >= buf.duration && !loop)) return () => {};
  const ac = dest.context, n = ac.createBufferSource(), g = ac.createGain(), t = at ?? ac.currentTime, end = t + (loop ? Math.min(len, 36000) : Math.min(len, buf.duration - from));
  n.buffer = buf;
  n.loop = loop;
  g.gain.setValueAtTime(from ? 0 : vol, t);
  if (from) g.gain.linearRampToValueAtTime(vol, t + 0.01); // no click when it starts in the middle
  g.gain.setValueAtTime(vol, Math.max(t + 0.01, end - 0.03));
  g.gain.linearRampToValueAtTime(0, Math.max(t + 0.02, end));
  n.connect(g).connect(dest);
  n.start(t, loop ? from % buf.duration : from);
  n.stop(end + 0.01);
  return () => { try { n.stop(); } catch { /* it had ended */ } };
}
