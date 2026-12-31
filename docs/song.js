// Music that fits a video: where a song has its main beats, from which place in it a video should start, and how it ends together with the video.
// Only numbers and samples in here, so it can be tried without a page.
import { findBeats } from "./ae/beats.js?v=33";

const STEADY = 0.42; // as in beats.py: below this there is no pulse to cut on
const mean = (a, from, to) => { let s = 0, n = 0; for (let i = Math.max(0, from); i < Math.min(a.length, to); i++) { s += a[i]; n++; } return n ? s / n : 0; };

/** samples: one channel at 16000 a second. Gives { pulse, bpm, beats, bars, loud, end, level }. bars: the main beats, every fourth one. loud: the strength of each half second. */
export function studySong(samples) {
  const found = findBeats(samples), len = samples.length / 16000, small = [], loud = [];
  for (let i = 0; i < samples.length; i += 1600) { let s = 0; const z = Math.min(samples.length, i + 1600); for (let j = i; j < z; j++) s += samples[j] ** 2; small.push(Math.sqrt(s / (z - i))); }
  for (let i = 0; i < small.length; i += 5) loud.push(Math.sqrt(mean(small.map((v) => v * v), i, i + 5)));
  const top = Math.max(...small, 1e-6);
  let last = small.length - 1;
  while (last > 0 && small[last] < top * 0.04) last--;
  const end = Math.min(len, (last + 1) / 10), pulse = found.steady >= STEADY && found.beats.length > 15;
  let first = 0;
  if (pulse) {
    const strong = [0, 1, 2, 3].map((k) => mean(found.power.filter((_, i) => i % 4 === k), 0, 1e9));
    first = strong.indexOf(Math.max(...strong));
  }
  const bars = pulse ? found.beats.filter((_, i) => i % 4 === first) : Array.from({ length: Math.floor(end / 2) }, (_, i) => i * 2);
  return { pulse, bpm: pulse ? found.bpm : 0, beats: pulse ? found.beats : [], bars, loud, end, level: Math.sqrt(mean(loud.map((v) => v * v), 0, 1e9)) };
}

const nearest = (list, t) => { // the list is in order
  let a = 0, z = list.length;
  while (a < z) { const m = (a + z) >> 1; if (list[m] < t) a = m + 1; else z = m; }
  const one = list[a - 1] ?? -1e9, two = list[a] ?? 1e9;
  return t - one < two - t ? one : two;
};
/** How much the song gets stronger at t: 0 is no change. */
const lift = (s, t) => Math.max(0, Math.min(1, (mean(s.loud, Math.round(t * 2), Math.round(t * 2) + 8) - mean(s.loud, Math.round(t * 2) - 8, Math.round(t * 2))) / (s.level || 1)));

/** From which second of the song the video should start. moments: [{ t, w }] in the video, what should fall on a main beat. hero: when the most important thing is shown, or null. */
export function startOf(s, moments, total, hero = null) {
  const most = Math.max(0, s.end - total), points = [...moments, ...(hero == null ? [] : [{ t: hero, w: 3 }])];
  if (!points.length) return 0;
  let best = 0, top = -Infinity;
  const tryOne = (from) => {
    if (from < 0 || from > most + 0.001) return;
    let v = -0.004 * from; // rather its beginning
    for (const { t, w } of points) {
      const p = from + t;
      if (s.pulse) v += w * Math.exp(-(((nearest(s.bars, p) - p) / 0.07) ** 2)) + 0.35 * w * Math.exp(-(((nearest(s.beats, p) - p) / 0.07) ** 2));
    }
    if (hero != null) v += 3 * lift(s, from + hero);
    v -= 6 * Math.max(0, 0.5 - mean(s.loud, Math.round(from * 2), Math.round(from * 2) + 4) / (s.level || 1)); // not a beginning that nobody hears
    if (v > top) { top = v; best = from; }
  };
  tryOne(0);
  for (const b of s.bars) for (const { t } of points) tryOne(b - t);
  return Math.round(best * 1000) / 1000;
}

/** Which pieces of the song play when: [{ at, src, len }]. It jumps only from main beat to main beat, and its real ending comes with the end of the video. */
export function layOut(s, from, total) {
  const out = [], bars = s.bars.filter((b) => b < s.end - 0.5);
  let at = 0, src = Math.min(Math.max(0, from), Math.max(0, s.end - 1));
  const put = (to) => { if (to > src + 0.001) { out.push({ at, src, len: to - src }); at += to - src; } };
  const back = bars.find((b) => b >= Math.min(2, s.end / 6)), last = bars.filter((b) => b <= s.end - Math.min(6, s.end / 4)).at(-1);
  for (let n = 0; n < 60 && total - at > s.end - src + 0.05; n++) { // too short: a part of it comes again
    if (last == null || back == null || last - back < 2) break;
    if (last > src) put(last);
    src = back;
  }
  const left = total - at, tail = Math.min(8, total / 3);
  if (s.end - src > left + 0.05) { // too long: over to its ending
    const near = bars.filter((b) => b >= src - 0.001 && b - src <= left - Math.min(1.5, left / 2));
    const jump = near.length ? near.reduce((a, b) => (Math.abs(b - src - (left - tail)) < Math.abs(a - src - (left - tail)) ? b : a)) : null;
    // a small part of the last echo may be lost, a silent end may not be; so it may also come in at half a bar
    const need = jump == null ? 0 : left - (jump - src), half = bars.slice(1).map((b, i) => (b + bars[i]) / 2);
    const cost = (b, more) => { const quiet = need - (s.end - b); return (quiet >= 0 ? quiet : quiet > -1.2 ? -quiet * 0.6 : 99) + more; };
    const into = jump == null ? null : [...bars.map((b) => [b, cost(b, 0)]), ...half.map((b) => [b, cost(b, 0.4)])].reduce((a, o) => (o[1] < a[1] ? o : a), [null, 90])[0];
    if (into != null && into > jump) { put(jump); src = into; }
  }
  out.push({ at, src, len: Math.min(s.end - src, total - at) });
  return out.filter((p) => p.len > 0.01);
}

/** The main beats (or all beats) as they are heard in the video. */
export const beatsIn = (s, pieces, all = false) => (s.pulse ? pieces.flatMap((p) => (all ? s.beats : s.bars).filter((b) => b >= p.src - 0.02 && b < p.src + p.len - 0.02).map((b) => p.at + b - p.src)) : []);

/** Write the pieces one after the other. channels: Float32Arrays. Gives new ones, all songs equally loud. */
export function writeSong(channels, rate, s, pieces, total, level = 0.12) {
  const size = Math.ceil(total * rate), gain = Math.min(4, level / (s.level || level)), soft = s.pulse ? 0.05 : 1.2;
  return channels.map((from) => {
    const to = new Float32Array(size);
    pieces.forEach((p, n) => {
      const over = n ? Math.min(soft, p.at, p.src) : 0, next = pieces[n + 1], a = Math.round((p.at - over) * rate), src = Math.round((p.src - over) * rate), len = Math.round((p.len + over) * rate), fade = over * rate;
      const out = next ? Math.min(soft, next.at, next.src) * rate : 0;
      for (let i = 0; i < len && a + i < size; i++) {
        if (a + i < 0) continue;
        let k = gain;
        if (i < fade) k *= Math.sin((Math.PI / 2) * (i / fade)); // one goes while the other comes
        if (out && i > len - out) k *= Math.cos((Math.PI / 2) * ((i - len + out) / out));
        to[a + i] += (from[src + i] || 0) * k;
      }
    });
    const begin = (pieces[0]?.src > 0.05 ? 0.25 : 0.01) * rate, stop = Math.min(0.5, total / 4) * rate;
    for (let i = 0; i < begin && i < size; i++) to[i] *= i / begin;
    for (let i = 0; i < stop; i++) to[size - 1 - i] *= i / stop;
    for (let i = 0; i < size; i++) if (Math.abs(to[i]) > 0.9) to[i] = Math.sign(to[i]) * (0.9 + 0.1 * Math.tanh((Math.abs(to[i]) - 0.9) * 10));
    return to;
  });
}

/** Give a pause between two sentences a breath more, so that the next one begins on a beat. Nothing that is said is touched. cuts and words in the time of the video file.
 * grid: { bars, beats } in the time of the finished video. Returns new cuts. */
export function cutsOnBeat(cuts, words, { bars, beats }, most = 0.34) {
  if (!beats.length) return cuts;
  let taken = 0;
  return [...cuts].sort((a, b) => a.start - b.start).map((c) => {
    const at = c.start - taken, quiet = c.start > 0.05 && !words.some((w) => w.end > c.start + 0.02 && w.start < c.end - 0.02), room = quiet ? Math.min(most, c.end - c.start - 0.06) : 0;
    const main = bars.find((b) => b >= at - 0.03), any = beats.find((b) => b >= at - 0.03);
    const more = main != null && main - at <= room ? main - at : any != null && any - at <= Math.min(room, 0.22) ? any - at : 0, start = c.start + Math.max(0, more);
    taken += c.end - start;
    return start === c.start ? c : { ...c, start: Math.round(start * 1000) / 1000 };
  });
}
