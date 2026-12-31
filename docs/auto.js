// Turns an edit plan written by Claude into clips, captions and graphics. No DOM, so it can be tested in Node.
// The plan is checked by the desktop tool (plan.py) first. All its times are seconds in the original video.
import { uid, cutRange, remapItems, retimeText, splitAtSource } from "./core.js?v=33";

/** The words as heard, with Claude's corrections and the words it wants to stand out. */
export function planWords(words, { fixes = [], key = [], speakers = [], second = [] }) {
  const inside = (list, i) => list.find((o) => i >= o.words[0] && i <= o.words[1]);
  const marked = words.map((w, i) => {
    const who = inside(speakers, i)?.who, tl = inside(second, i)?.text;
    return { ...w, ...(key.includes(i) && { key: true }), ...(who > 1 && { who }), ...(tl && { tl }) };
  });
  for (const { words: [from, to], text } of [...fixes].sort((a, b) => b.words[0] - a.words[0])) { // from the back, so positions stay right
    const old = marked.slice(from, to + 1);
    const next = text.trim() ? retimeText(old, text).map(({ key: _, ...w }) => w) : [];
    for (const k of old.filter((w) => w.key)) { // the corrected word said at that moment keeps the mark
      const mid = (k.start + k.end) / 2, hit = next.findIndex((w) => mid < w.end);
      if (next.length) next[hit < 0 ? next.length - 1 : hit].key = true;
    }
    marked.splice(from, to - from + 1, ...next);
  }
  return marked;
}

/** The clip that a transition at source time t brings in: at a cut close by, or a new cut made there. */
function clipAt(clips, mediaId, t) {
  const near = (list) => list.findIndex((c, i) => i > 0 && t >= list[i - 1].e - 0.4 && t <= c.s + 0.4);
  let i = near(clips);
  if (i < 0) {
    clips = splitAtSource(clips, mediaId, [t]);
    i = near(clips);
  }
  return { clips, i };
}

/**
 * The edit for one video, on a timeline that starts at 0.
 * now: the clips as they are, when the cuts should stay. from: remembers which wish of Claude a graphic came from.
 * jumps: where the picture jumps at a cut, as the times it goes on after.
 * Returns { clips, words, scenes, big, icons, broll, sounds }; the last five still need the editor's own defaults.
 */
export function buildEdit(plan, words, mediaId, duration, now = null, jumps = []) {
  const full = [{ id: uid(), mediaId, s: 0, e: duration }];
  const clips = now || slowDown(moveCamera(easeJumps(cutUp(plan, full, mediaId), jumps), plan.camera || [], mediaId), plan.slow || [], mediaId);
  const place = (kind) => remapItems((plan[kind] || []).map((o) => ({ ...o, from: `${kind}:${JSON.stringify(o)}` })), full, clips);
  return { clips, words: planWords(words, plan), beats: chain(place("beats"), full, clips), scenes: place("scenes"), big: place("big_words"), icons: place("icons"), broll: place("broll"), sounds: place("sounds") };
}

/** Shots follow each other without a gap, and their huge words keep their moment when something before them is cut out. */
function chain(beats, full, clips) {
  const times = new Map(remapItems(beats.filter((b) => b.bigAt).map((b) => ({ from: b.from, start: b.bigAt[0], end: b.bigAt[1] })), full, clips).map((o) => [o.from, o]));
  const marks = new Map(beats.map((b) => [b.from, remapItems((b.marks || []).map((m) => ({ ...m, start: m.t, end: m.t + 0.05 })), full, clips)]));
  return beats.sort((a, b) => a.start - b.start).map(({ bigAt: _b, words: _w, big: _g, ...b }, i, all) => {
    const next = all[i + 1], end = next && next.start - b.end < 0.4 ? next.start : b.end, at = times.get(b.from);
    const own = (marks.get(b.from) || []).map(({ t: _t, word: _n, start, end: _e, ...m }) => ({ ...m, from: Math.max(0, start - b.start) }));
    const flying = b.flying && (remapItems([{ ...b.flying, start: b.flying.t, end: b.flying.t + 0.05 }], full, clips)[0] || null);
    return { ...b, ...(b.marks && { marks: own }), ...(b.flying && { flying: flying && { icon: flying.icon, way: flying.way, from: Math.max(0, flying.start - b.start) } }), end, big: at ? [at.start - b.start, at.end - b.start] : null };
  }).filter((b) => b.end - b.start > 0.1);
}

/** Slow motion: the sound goes on as it is, only the picture runs slower. */
function slowDown(clips, slow, mediaId) {
  if (!slow.length) return clips;
  return splitAtSource(clips, mediaId, slow.flatMap((o) => [o.start, o.end]).sort((a, b) => a - b), 0.2).map((c) => {
    const o = slow.find((q) => (c.s + c.e) / 2 >= q.start && (c.s + c.e) / 2 < q.end);
    return o ? { ...c, slow: { at: o.start, rate: o.rate } } : c;
  });
}

const CLOSER = 1.1;
/** Come closer at one jump and go back at the next: then it looks like a second camera instead of a mistake. */
function easeJumps(clips, jumps) {
  let near = false;
  return clips.map((c, i) => {
    const before = clips[i - 1];
    if (before && jumps.some((t) => Math.abs(t - c.s) < 0.03)) near = !near;
    else if (before && Math.abs(before.e - c.s) > 0.05) near = false; // another shot
    return near ? { ...c, near: CLOSER } : c;
  });
}

/** Slow moves towards the face, or a closer picture for one moment. A move goes on through the cuts inside it. */
function moveCamera(clips, camera, mediaId) {
  if (!camera.length) return clips;
  const edges = camera.flatMap((c) => [c.start, c.end]);
  return splitAtSource(clips, mediaId, [...new Set(edges)].sort((a, b) => a - b), 0.4).map((c) => {
    const o = camera.find((q) => (c.s + c.e) / 2 >= q.start && (c.s + c.e) / 2 < q.end);
    if (!o) return c;
    const [a, b] = o.over || [o.start, o.end], far = 1 + Math.min(0.12, 0.022 * (b - a)), way = { in: [1, far], out: [far, 1], close: [1, 1.04] }[o.move];
    return { ...c, ...(o.move === "close" && { near: 1.2 }), ...(way && { mid: o.at || [0.5, 0.4], push: { a, b, from: way[0], to: way[1] } }), ...(o.dim && { dim: true }) };
  });
}

function cutUp(plan, full, mediaId) {
  let clips = full;
  for (const { start, end } of [...plan.cuts].sort((a, b) => b.start - a.start)) clips = cutRange(clips, start, end); // from the back, so times stay right
  if (!clips.length) clips = full;
  for (const { at, type } of plan.transitions) {
    const hit = clipAt(clips, mediaId, at);
    clips = hit.clips;
    if (hit.i > 0) clips = clips.with(hit.i, { ...clips[hit.i], tr: type });
  }
  return clips;
}

