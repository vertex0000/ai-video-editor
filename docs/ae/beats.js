// Finds the beats of a piece of music: where the sound suddenly changes, how regular that is, and the steady row of beats that fits best.
const RATE = 16000, N = 512, HOP = 160; // 100 looks a second

function spectrum(re, im) { // a plain FFT, in place
  for (let i = 1, j = 0; i < N; i++) {
    let bit = N >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= N; len <<= 1) {
    const a = (-2 * Math.PI) / len;
    for (let k = 0; k < len / 2; k++) {
      const c = Math.cos(a * k), s = Math.sin(a * k);
      for (let i = k; i < N; i += len) {
        const j = i + len / 2, x = re[j] * c - im[j] * s, y = re[j] * s + im[j] * c;
        re[j] = re[i] - x; im[j] = im[i] - y;
        re[i] += x; im[i] += y;
      }
    }
  }
}
/** How much new sound begins at each look. */
function onsets(samples) {
  const n = Math.max(0, Math.floor((samples.length - N) / HOP)), out = new Float32Array(n), before = new Float32Array(N / 2), re = new Float32Array(N), im = new Float32Array(N);
  const shape = Float32Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
  for (let f = 0; f < n; f++) {
    for (let i = 0; i < N; i++) { re[i] = samples[f * HOP + i] * shape[i]; im[i] = 0; }
    spectrum(re, im);
    let sum = 0;
    for (let i = 1; i < N / 2; i++) {
      const v = Math.log1p(4 * Math.hypot(re[i], im[i]));
      if (f && v > before[i]) sum += (v - before[i]) * (i < 8 ? 4 : i < 64 ? 1 : 0.15); // drums over cymbals
      before[i] = v;
    }
    out[f] = sum;
  }
  // only what stands out from its surroundings counts
  const wide = 40, clean = new Float32Array(n);
  let run = 0, size = 0;
  for (let i = -wide; i < n; i++) {
    if (i + wide < n) { run += out[i + wide]; size++; }
    if (i - wide - 1 >= 0) { run -= out[i - wide - 1]; size--; }
    if (i >= 0) clean[i] = Math.max(0, out[i] - run / size);
  }
  const power = Math.sqrt(clean.reduce((a, v) => a + v * v, 0) / Math.max(1, n));
  return power > 1e-3 ? clean.map((v) => v / power) : null;
}

/** samples: sound at 16000 a second. Gives { bpm, beats: [seconds, ...], power: how strongly each one sounds, steady: how alike the sound is from beat to beat }. */
export function findBeats(samples) {
  const on = onsets(samples), n = on ? on.length : 0;
  if (n < 300) return { bpm: 0, beats: [], power: [], steady: 0 };
  let gap = 0, best = -Infinity;
  const same = (lag) => { let s = 0; for (let i = lag; i < n; i++) s += on[i] * on[i - lag]; return s / (n - lag); };
  for (let lag = 30; lag <= 100; lag++) { // 60 to 200 beats a minute, with a liking for about 120
    const score = (same(lag) + 0.5 * same(lag * 2)) * Math.exp(-0.5 * (Math.log2(lag / 50) / 0.9) ** 2);
    if (score > best) { best = score; gap = lag; }
  }
  const sum = new Float32Array(n), from = new Int32Array(n).fill(-1);
  for (let i = 0; i < n; i++) {
    let top = 0;
    for (let j = Math.max(0, i - gap * 2); j <= i - Math.round(gap / 2); j++) {
      const v = sum[j] - 100 * Math.log((i - j) / gap) ** 2;
      if (v > top) { top = v; from[i] = j; }
    }
    sum[i] = on[i] + top;
  }
  let at = n - 1;
  for (let i = Math.max(0, n - gap * 2); i < n; i++) if (sum[i] > sum[at]) at = i;
  const beats = [], power = [];
  for (; at >= 0; at = from[at]) { beats.unshift((at * HOP + N / 2) / RATE); power.unshift(on[at]); }
  return { bpm: beats.length > 1 ? Math.round((60 * (beats.length - 1)) / (beats.at(-1) - beats[0])) : 0, beats, power, steady: same(gap) };
}
