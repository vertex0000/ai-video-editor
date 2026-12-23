// Pure logic for the browser editor (no DOM), so it can be tested in Node too.

export const STYLES = {
  punch: {
    label: "Punch", desc: "Big bold words, zoom punch-ins, whoosh on cuts",
    font: "900", size: 0.09, color: "#FFFFFF", highlight: "#FFD21F", outline: 0.018,
    shadow: true, box: false, maxWords: 2, upper: true, pop: 1.22,
    zoom: 1.14, whoosh: true, bigWord: false,
  },
  bigword: {
    label: "Big Word", desc: "One giant word behind you each phrase, clean captions, whoosh",
    font: "800", size: 0.065, color: "#FFFFFF", highlight: "#FF4D6D", outline: 0.01,
    shadow: true, box: false, maxWords: 3, upper: false, pop: 1.1,
    zoom: 1.06, whoosh: true, bigWord: true,
  },
  clean: {
    label: "Clean", desc: "White, black outline, active word yellow",
    font: "800", size: 0.07, color: "#FFFFFF", highlight: "#FFE600", outline: 0.012,
    shadow: true, box: false, maxWords: 3, upper: false, pop: 1.12,
  },
  bold: {
    label: "Bold", desc: "Big UPPERCASE, active word green (Reels look)",
    font: "900", size: 0.085, color: "#FFFFFF", highlight: "#3CFF5A", outline: 0.016,
    shadow: true, box: false, maxWords: 2, upper: true, pop: 1.2,
  },
  minimal: {
    label: "Minimal", desc: "One word at a time, white",
    font: "800", size: 0.075, color: "#FFFFFF", highlight: null, outline: 0.006,
    shadow: true, box: false, maxWords: 1, upper: false, pop: 1.0,
  },
  boxed: {
    label: "Boxed", desc: "White on a dark box, active word yellow",
    font: "700", size: 0.06, color: "#FFFFFF", highlight: "#FFE600", outline: 0,
    shadow: false, box: true, maxWords: 4, upper: false, pop: 1.0,
  },
};

export const ASPECTS = {
  original: null,
  "9:16": [1080, 1920],
  "1:1": [1080, 1080],
  "16:9": [1920, 1080],
};

/** Quiet parts from raw mono samples. Returns [[start, end], ...] in seconds. */
export function detectSilences(samples, sampleRate, thresholdDb = -35, minSilence = 0.5) {
  const win = Math.max(1, Math.round(sampleRate * 0.02)); // 20 ms windows
  const silences = [];
  let runStart = null;
  const nWin = Math.ceil(samples.length / win);
  for (let w = 0; w < nWin; w++) {
    let sum = 0;
    const a = w * win;
    const b = Math.min(samples.length, a + win);
    for (let i = a; i < b; i++) sum += samples[i] * samples[i];
    const rms = Math.sqrt(sum / Math.max(1, b - a));
    const db = 20 * Math.log10(rms + 1e-10);
    const t = a / sampleRate;
    if (db < thresholdDb) {
      if (runStart === null) runStart = t;
    } else if (runStart !== null) {
      if (t - runStart >= minSilence) silences.push([runStart, t]);
      runStart = null;
    }
  }
  const total = samples.length / sampleRate;
  if (runStart !== null && total - runStart >= minSilence) silences.push([runStart, total]);
  return silences;
}

/** Gaps between spoken words longer than minSilence. */
export function silencesFromWords(words, duration, minSilence = 0.5) {
  const out = [];
  let prevEnd = 0;
  for (const w of words) {
    if (w.start - prevEnd >= minSilence) out.push([prevEnd, w.start]);
    prevEnd = Math.max(prevEnd, w.end);
  }
  if (duration - prevEnd >= minSilence) out.push([prevEnd, duration]);
  return out;
}

/** Parts to KEEP, with breathing room (padding) around speech. */
export function keepSegments(silences, duration, padding = 0.15, minKeep = 0.2) {
  const keeps = [];
  let cursor = 0;
  for (const [s, e] of [...silences].sort((x, y) => x[0] - y[0])) {
    if (s > cursor) keeps.push([cursor, s]);
    cursor = Math.max(cursor, e);
  }
  if (cursor < duration) keeps.push([cursor, duration]);
  const merged = [];
  for (const [s0, e0] of keeps) {
    const s = Math.max(0, s0 - padding);
    const e = Math.min(duration, e0 + padding);
    if (merged.length && s <= merged[merged.length - 1][1]) {
      merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], e);
    } else merged.push([s, e]);
  }
  const result = merged.filter(([s, e]) => e - s >= minKeep);
  return result.length ? result : [[0, duration]];
}

/** Move word timings onto the cut timeline. */
export function remapWords(words, segments) {
  const out = [];
  let offset = 0;
  for (const [s, e] of segments) {
    for (const w of words) {
      const mid = (w.start + w.end) / 2;
      if (mid >= s && mid < e) {
        const ns = Math.max(w.start, s) - s + offset;
        const ne = Math.min(w.end, e) - s + offset;
        out.push({ word: w.word, start: ns, end: Math.max(ne, ns + 0.05) });
      }
    }
    offset += e - s;
  }
  return out;
}

/** Whisper chunks -> words. Word-level chunks map 1:1; sentence-level chunks are split evenly. */
export function chunksToWords(chunks, duration, wordLevel) {
  const words = [];
  for (let i = 0; i < chunks.length; i++) {
    const c = chunks[i];
    let [s, e] = c.timestamp || [null, null];
    if (s == null) s = words.length ? words[words.length - 1].end : 0;
    if (e == null) e = i + 1 < chunks.length && chunks[i + 1].timestamp?.[0] != null ? chunks[i + 1].timestamp[0] : duration;
    if (e <= s) e = s + 0.2;
    const text = (c.text || "").trim();
    if (!text) continue;
    if (wordLevel) {
      words.push({ word: text, start: s, end: e });
    } else {
      const toks = text.split(/\s+/);
      const total = toks.reduce((n, t) => n + t.length + 1, 0);
      let t = s;
      for (const tok of toks) {
        const d = ((tok.length + 1) / total) * (e - s);
        words.push({ word: tok, start: t, end: t + d * 0.9 });
        t += d;
      }
    }
  }
  return words;
}

/** Group words into short caption lines. */
export function chunkWords(words, maxWords, maxGap = 0.6) {
  const chunks = [];
  let cur = [];
  for (const w of words) {
    if (cur.length && (cur.length >= maxWords || w.start - cur[cur.length - 1].end > maxGap)) {
      chunks.push(cur);
      cur = [];
    }
    cur.push(w);
    if (/[.?!।]$/.test(w.word.trim())) {
      chunks.push(cur);
      cur = [];
    }
  }
  if (cur.length) chunks.push(cur);
  // when each chunk is shown and which word is active
  return chunks.map((c, i) => {
    const next = chunks[i + 1];
    let end = c[c.length - 1].end + 0.25;
    if (next) end = Math.min(end, next[0].start);
    return { words: c, start: c[0].start, end: Math.max(end, c[0].start + 0.1) };
  });
}

/** Which chunk and active word index to show at output time t (or null). */
export function captionAt(chunks, t) {
  // binary search on start
  let lo = 0, hi = chunks.length - 1, found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (chunks[mid].start <= t) { found = mid; lo = mid + 1; } else hi = mid - 1;
  }
  if (found < 0) return null;
  const c = chunks[found];
  if (t >= c.end) return null;
  let active = 0;
  for (let i = 0; i < c.words.length; i++) if (c.words[i].start <= t) active = i;
  return { chunk: c, active };
}

export function buildSrt(words, maxWords = 4) {
  const fmt = (t) => {
    let ms = Math.round(Math.max(0, t) * 1000);
    const h = Math.floor(ms / 3600000); ms -= h * 3600000;
    const m = Math.floor(ms / 60000); ms -= m * 60000;
    const s = Math.floor(ms / 1000); ms -= s * 1000;
    const p = (n, l = 2) => String(n).padStart(l, "0");
    return `${p(h)}:${p(m)}:${p(s)},${p(ms, 3)}`;
  };
  return chunkWords(words, maxWords)
    .map((c, i) => `${i + 1}\n${fmt(c.start)} --> ${fmt(c.words[c.words.length - 1].end)}\n${c.words.map((w) => w.word).join(" ")}\n`)
    .join("\n");
}

/** Source crop rectangle for a target aspect (centre crop). */
export function cropRect(vw, vh, targetW, targetH) {
  const want = targetW / targetH;
  const have = vw / vh;
  if (have > want) {
    const w = vh * want;
    return [(vw - w) / 2, 0, w, vh];
  }
  const h = vw / want;
  return [0, (vh - h) / 2, vw, h];
}

/** Output canvas size: aspect preset, or the video's own size capped to 1920 on the long side. */
export function outputSize(vw, vh, aspect) {
  if (ASPECTS[aspect]) return ASPECTS[aspect];
  const scale = Math.min(1, 1920 / Math.max(vw, vh));
  const even = (n) => Math.max(2, Math.round((n * scale) / 2) * 2);
  return [even(vw), even(vh)];
}

/** The word to show giant for a phrase: the longest word, ignoring punctuation. */
export function keyWord(chunk) {
  let best = "";
  for (const w of chunk.words) {
    const t = w.word.replace(/[^\p{L}\p{N}']/gu, "");
    if (t.length > best.length) best = t;
  }
  return best.toUpperCase();
}

/** Zoom level at time t: every other phrase punches in, easing over 0.12 s. */
export function zoomAt(chunks, t, amount) {
  if (!amount || amount === 1 || !chunks || !chunks.length) return 1;
  let lo = 0, hi = chunks.length - 1, idx = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (chunks[mid].start <= t) { idx = mid; lo = mid + 1; } else hi = mid - 1;
  }
  if (idx < 0 || idx % 2 === 0) return 1;
  const k = Math.min(1, (t - chunks[idx].start) / 0.12);
  return 1 + (amount - 1) * (1 - Math.pow(1 - k, 3));
}
