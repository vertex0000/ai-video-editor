// Pure logic for the browser editor (no DOM), so it can be tested in Node too.

// Every style can be recoloured and resized in the editor; these are its starting values.
// layout: how the words are arranged (see draw.js). font: a key of FONTS in draw.js.
const style = (label, layout, font, highlight, maxWords, more = {}) => ({
  label, layout, font, highlight, maxWords, color: "#ffffff", upper: false, glow: 0.4, zoom: 1, whoosh: false, ...more,
});

export const STYLES = {
  stack: style("Stack", "stack", "inter", "#d4f53c", 5),
  tall: style("Tall", "stack", "inter", "#ffffff", 5, { keyFont: "anton", keyUpper: true, keyMax: 0.42, glow: 0.5 }),
  headline: style("Headline", "stack", "inter", "#ffffff", 5, { keyFont: "anton", keyUpper: true, keyMax: 0.5, smallFont: "hand", glow: 0.1 }),
  note: style("Note", "note", "inter", "#e85bd0", 4, { glow: 0.1 }),
  strike: style("Strike", "stack", "inter", "#f03a35", 4, { strike: true, glow: 0.1 }),
  steel: style("Steel", "stack", "inter", "#e4e6e9", 4, { keyUpper: true, metal: true, glow: 0.1 }),
  neon: style("Neon", "flow", "inter", "#2fe07a", 5, { glow: 1 }),
  duo: style("Duo", "duo", "exo", "#ff2a2a", 5, { upper: true, glow: 0 }),
  curve: style("Curve", "curve", "serif", "#f4e61e", 8, { color: "#f4e61e", glow: 0 }),
  count: style("Count", "count", "inter", "#d4f53c", 6, { glow: 0.2 }),
  punch: style("Punch", "line", "montserrat", "#ffd21f", 2, { size: 0.09, outline: 0.018, pop: 1.22, upper: true, glow: 0, zoom: 1.14, whoosh: true }),
  bigword: style("Soft", "line", "montserrat", "#ff4d6d", 3, { size: 0.065, outline: 0.01, pop: 1.1, glow: 0, zoom: 1.06, whoosh: true }),
  clean: style("Clean", "line", "montserrat", "#ffe600", 3, { size: 0.07, outline: 0.012, pop: 1.12, glow: 0 }),
  bold: style("Bold", "line", "montserrat", "#3cff5a", 2, { size: 0.085, outline: 0.016, pop: 1.2, upper: true, glow: 0 }),
  minimal: style("Minimal", "line", "montserrat", "#ffffff", 1, { size: 0.075, outline: 0.006, pop: 1, glow: 0 }),
  pill: style("Pill", "pill", "montserrat", "#ff3f9e", 3, { color: "#33272e", size: 0.058, glow: 0, y: 0.88 }),
  boxed: style("Boxed", "line", "montserrat", "#ffe600", 4, { size: 0.06, outline: 0, box: true, pop: 1, glow: 0 }),
};

export const ASPECTS = {
  original: null,
  "9:16": [1080, 1920],
  "1:1": [1080, 1080],
  "16:9": [1920, 1080],
};

const cutter = globalThis.Intl?.Segmenter && new Intl.Segmenter();
/** The letters of a text as people see them, so that Hindi signs stay with their letter. */
export const graphemes = (s) => (cutter ? Array.from(cutter.segment(s), (o) => o.segment) : [...s]);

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

// ---------- timeline ----------
// A clip is { id, mediaId, s, e, tr }: the part s..e (seconds) of one source video.
// tr is the transition that brings it in ("" or missing for a plain cut).
// Clips play one after another, so a clip's place on the timeline is the sum of the ones before it.

let nextId = 1;
export const uid = () => `i${nextId++}`;
/** After opening a kept project: new ids must not repeat the ones in it. */
export const skipIds = (json) => { for (const [, n] of json.matchAll(/"i(\d+)\\*"/g)) nextId = Math.max(nextId, +n + 1); };

export const clipsLength = (clips) => clips.reduce((n, c) => n + (c.e - c.s), 0);
export const clipStart = (clips, i) => clipsLength(clips.slice(0, i));

/** Timeline time -> which clip, and where in its source video. */
export function locate(clips, t) {
  let offset = 0;
  for (let i = 0; i < clips.length; i++) {
    const len = clips[i].e - clips[i].s;
    if (t < offset + len || i === clips.length - 1) {
      return { i, clip: clips[i], offset, src: clips[i].s + Math.min(Math.max(0, t - offset), len) };
    }
    offset += len;
  }
  return null;
}

/** Split the clip under t into two. Returns the same array if t is too close to an edge. */
export function splitAt(clips, t, minLen = 0.1) {
  const at = locate(clips, t);
  if (!at || at.src - at.clip.s < minLen || at.clip.e - at.src < minLen) return clips;
  const out = [...clips];
  out.splice(at.i, 1, { ...at.clip, e: at.src }, { ...at.clip, id: uid(), s: at.src, tr: "" });
  return out;
}

/** Split one video's clips at these source times (used for scene changes). */
export function splitAtSource(clips, mediaId, times, minLen = 0.3) {
  return clips.flatMap((c) => {
    if (c.mediaId !== mediaId) return [c];
    const cuts = times.filter((t) => t - c.s >= minLen && c.e - t >= minLen);
    return [c.s, ...cuts].map((s, i) => ({ ...c, id: i ? uid() : c.id, s, e: cuts[i] ?? c.e, tr: i ? "" : c.tr }));
  });
}

/** Remove a..b (timeline seconds); what follows moves left. */
export function cutRange(clips, a, b, minLen = 0.05) {
  const out = [];
  let offset = 0;
  for (const c of clips) {
    const len = c.e - c.s;
    const from = Math.max(0, a - offset), to = Math.min(len, b - offset);
    if (to <= from) out.push(c);
    else {
      if (from >= minLen) out.push({ ...c, e: c.s + from });
      if (len - to >= minLen) out.push({ ...c, id: uid(), s: c.s + to, tr: "" });
    }
    offset += len;
  }
  return out;
}

/** Keep only the parts of one video's clips that fall inside segments (source seconds). */
export function keepInClips(clips, mediaId, segments, minLen = 0.1) {
  return clips.flatMap((c) => {
    if (c.mediaId !== mediaId) return [c];
    return segments
      .map(([s, e]) => [Math.max(s, c.s), Math.min(e, c.e)])
      .filter(([s, e]) => e - s >= minLen)
      .map(([s, e], i) => ({ ...c, id: i ? uid() : c.id, s, e, tr: i ? "" : c.tr }));
  });
}

/** After the clips change, keep graphics on the same moment of the video. Drops ones whose moment is gone. */
export function remapItems(items, oldClips, newClips) {
  const total = clipsLength(newClips);
  const find = (t) => {
    const at = locate(oldClips, t);
    if (!at) return null;
    let offset = 0, hit = null, next = null;
    for (const c of newClips) {
      if (c.mediaId === at.clip.mediaId) {
        if (at.src >= c.s && at.src <= c.e) {
          if (hit === null || c.id === at.clip.id) hit = offset + at.src - c.s;
        } else if (next === null && c.s > at.src) next = offset;
      }
      offset += c.e - c.s;
    }
    return { hit, near: hit ?? next ?? total };
  };
  return items.flatMap((g) => {
    const len = g.end - g.start;
    const [a, m, b] = [g.start, g.start + len / 2, g.end - 0.01].map(find);
    if (!a || [a, m, b].every((p) => p.hit === null)) return [];
    const start = Math.min(a.near, Math.max(0, total - 0.2));
    const span = b.near + 0.01 - start;
    return [{ ...g, start, end: Math.min(total, start + (span >= 0.2 && span <= len ? span : len)) }];
  });
}

/** Every video's words placed on the timeline. mediaId and index point back to the source word. */
export function timelineWords(clips, wordsByMedia) {
  const out = [];
  let offset = 0;
  for (const c of clips) {
    (wordsByMedia[c.mediaId] || []).forEach((w, index) => {
      const mid = (w.start + w.end) / 2;
      if (mid < c.s || mid >= c.e) return;
      const start = Math.max(w.start, c.s) - c.s + offset;
      const end = Math.min(w.end, c.e) - c.s + offset;
      out.push({ word: w.word, start, end: Math.max(end, start + 0.05), mediaId: c.mediaId, index, ...(w.key && { key: true }), ...(w.at && { at: w.at }), ...(w.who && { who: w.who }), ...(w.tl && { tl: w.tl }) });
    });
    offset += c.e - c.s;
  }
  return out;
}

/** Put new caption text over existing words: same count keeps timings, otherwise the time is shared by length. */
export function retimeText(words, text) {
  const toks = text.trim().split(/\s+/).filter(Boolean);
  if (toks.length === words.length) return words.map((w, i) => ({ ...w, word: toks[i] }));
  const start = words[0].start, span = words[words.length - 1].end - start;
  const total = toks.reduce((n, t) => n + t.length + 1, 0);
  let t = start;
  return toks.map((word) => {
    const d = ((word.length + 1) / total) * span;
    const w = { word, start: t, end: t + d, ...(words[0].who && { who: words[0].who }), ...(words[0].tl && { tl: words[0].tl }) };
    t += d;
    return w;
  });
}

const SMALL_WORDS = new Set((
  "about after again also always anything because been before being could does doing down even every everything from have here into just "
  + "like more most much only other over really same some something such than that their them then there these they thing things "
  + "this those through very want were what when where which while will with would your youre dont cant its yeah okay "
  + "aapko aapka apna apne apni agar aisa aise aisi bhai bahut bhi hain hota hoti hote hum humne isko iska iske jaise "
  + "jab kaise karna karne karo karte karta kiya koi kuch kyun kyunki lekin matlab mein mera mere meri nahi nahin "
  + "abhi aapke aapki chahiye gaya gaye gayi hamesha humara humare humari humein inke inki iski ismein jahan jaisa jaisi jismein jiska jiske "
  + "kabhi kahan kisi liye main maine mujhe phir sabhi sabse tumhara tumhein unhe unhone unke unki uske uski usmein waise wahan wahi yahi "
  + "raha rahe rahi sakta sakte sirf tha the thi toh tumhe unka usko uske wala wale wali waisa yahan yeh "
  + "और लेकिन क्योंकि आपको अपने अपना नहीं करना करते करता होता होती बहुत मतलब जैसे कैसे कुछ सिर्फ यहाँ"
).split(" "));

export const bare = (word) => word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{M}\p{N}%]+$/gu, "");

/** Does this word carry meaning, rather than being filler? */
export function isStrong(word) {
  const text = bare(word);
  return /\p{N}/u.test(text) || text.length >= 4 && !SMALL_WORDS.has(text.toLowerCase().replace(/['’]/g, ""));
}

/** Index of the word that carries the phrase: the one Claude marked, else the longest that isn't filler, or -1. */
export function strongest(words) {
  const marked = words.findIndex((w) => w.key);
  if (marked >= 0) return marked;
  let best = -1, len = 0;
  words.forEach((w, i) => {
    const text = bare(w.word);
    if (!isStrong(w.word)) return;
    if (text.length > len) { best = i; len = text.length; }
  });
  return best;
}

/** One big word per spoken phrase. */
export function pickBigWords(words) {
  return chunkWords(words, 7).flatMap((phrase) => {
    const i = strongest(phrase.words);
    return i >= 0 && phrase.end - phrase.start >= 0.5
      ? [{ text: bare(phrase.words[i].word), start: phrase.start, end: phrase.end }] : [];
  });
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
    if (w.cap) continue; // a caption changed by hand keeps its own words, see below
    if (cur.length && (cur.length >= maxWords || w.start - cur[cur.length - 1].end > maxGap || (w.who || 1) !== (cur[0].who || 1))) {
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
  const own = Map.groupBy(words.filter((w) => w.cap), (w) => w.cap);
  if (own.size) chunks.push(...own.values());
  if (own.size) chunks.sort((a, b) => a[0].start - b[0].start);
  // when each chunk is shown and which word is active
  return chunks.map((c, i) => {
    const next = chunks[i + 1];
    const { cap: id, capEnd, size } = c[0];
    let end = capEnd ?? c[c.length - 1].end + 0.25;
    if (next) end = Math.min(end, next[0].start);
    return { words: c, start: c[0].start, end: Math.max(end, c[0].start + 0.1), ...(id && { id }), ...(size && { size }) };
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

/** Source crop rectangle for a target aspect. focus: what stays in the middle, 0 to 1 from the left, as far as the picture reaches. */
export function cropRect(vw, vh, targetW, targetH, focus = 0.5) {
  const want = targetW / targetH;
  const have = vw / vh;
  if (have > want) {
    const w = vh * want;
    return [Math.max(0, Math.min(vw - w, vw * focus - w / 2)), 0, w, vh];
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
