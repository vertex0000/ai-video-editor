// Turns the plan that Claude wrote (checked by src/ai_video_editor/ae.py) into steps that After Effects builds one after the other.
// A step: { who, label, at, end, plan }. who is the agent that is shown, plan is what after-effects/host.jsx gets.
import { retimeText } from "../core.js?v=28";
import { captionPlan, captionLook } from "./plan.js?v=28";
import { lookOf, makeScene, lum } from "./scenes.js?v=28";

/** The parts of the video that stay: [{ from, to, at }], in seconds of the video and of the edit. */
export function keep(length, cuts, fps, from = 0, to = length) {
  const snap = (t) => Math.round(t * fps) / fps, gone = [...cuts].map((c) => [Math.max(from, c.start), Math.min(to, c.end)]).filter(([a, b]) => b > a).sort((a, b) => a[0] - b[0]), out = [];
  let at = 0, t = from;
  const add = (a, b) => { a = snap(a); b = snap(b); if (b - a < 2.5 / fps) return; out.push({ from: a, to: b, at }); at = snap(at + b - a); };
  for (const [a, b] of gone) { if (a > t) add(t, a); t = Math.max(t, b); }
  if (to > t) add(t, to);
  return out;
}
/** A moment of the video, in the edit. Inside a cut it is the moment after it. */
export function moment(parts, t) {
  for (const p of parts) { if (t < p.from) return p.at; if (t <= p.to) return p.at + t - p.from; }
  const l = parts.at(-1);
  return l ? l.at + l.to - l.from : 0;
}

const box = (x, y, w, h, r) => { // eight points, so that a corner can become round
  const k = r * 0.4477, X = x + w, Y = y + h;
  return [[x + r, y, x + k, y, x + r, y], [X - r, y, X - r, y, X - k, y], [X, y + r, X, y + k, X, y + r], [X, Y - r, X, Y - r, X, Y - k], [X - r, Y, X - k, Y, X - r, Y], [x + r, Y, x + r, Y, x + k, Y], [x, Y - r, x, Y - k, x, Y - r], [x, y + r, x, y + r, x, y + k]];
};

/** How a full screen scene comes in and goes. Gives { layer: changes to the scene's layer, extra: layers over it, sound } */
function entrance(kind, { W, H, t, st, u }) {
  const mid = [W / 2, H / 2];
  if (kind === "wipe") {
    const turn = H > W ? -14 : -8, a = (-turn * Math.PI) / 180, h = (H * Math.cos(a) + W * Math.sin(a)) * 1.04, far = H / 2 + h * 0.62 + W * Math.sin(a); // just high enough to cover the picture at one moment
    const bar = (i, color, t0) => ({ k: "rect", name: `Wipe ${i}`, w: Math.hypot(W, H) * 1.25, h, corner: 0, fill: color, in: t0, out: t0 + 0.52, p: [[t0, [mid[0], mid[1] + far]], [t0 + 0.22, mid, "out"], [t0 + 0.5, [mid[0], mid[1] - far], "in"]], r: turn, mb: true });
    return { cut: 0.25, extra: [bar(1, st.accent, t), bar(2, st.bg2, t + 0.04), bar(3, st.dark, t + 0.07)], sound: "whoosh" };
  }
  if (kind === "circle") {
    const far = Math.hypot(W, H) * 0.53, at = (R) => { const c = R * 0.5523, [x, y] = mid; return [[x, y - R, x - c, y - R, x + c, y - R], [x + R, y, x + R, y - c, x + R, y + c], [x, y + R, x + c, y + R, x - c, y + R], [x - R, y, x - R, y + c, x - R, y - c]]; };
    return { cut: 0, layer: { mask: [[t, at(1)], [t + 0.5, at(far), "io"]], s: [[t, [118, 118]], [t + 0.6, [100, 100]]] }, sound: "whoosh" };
  }
  if (kind === "zoom") return { cut: 0, layer: { s: [[t, [185, 185]], [t + 0.42, [100, 100]]], o: [[t, 0], [t + 0.16, 100, "lin"]], fx: [{ t: "blur", v: [[t, 60 * u], [t + 0.36, 0]] }] }, video: "in", sound: "whoosh" };
  if (kind === "fade") return { cut: 0, layer: { o: [[t, 0], [t + 0.5, 100, "io"]], s: [[t, [106, 106]], [t + 0.9, [100, 100]]] }, sound: "" };
  return { cut: 0, layer: { p: [[t, [mid[0], mid[1] + H]], [t + 0.5, mid]], mb: true }, video: "up", sound: "swipe" };
}

const NO_GROUND = new Set(["slam", "label"]); // they lie on the video
/** input: { plan, words, length, from, to, W, H, fps, pictures: { name: { item, w, h, cutout } }, title }. Without a video length is 0. */
export function compose({ plan, words = [], length = 0, from = 0, to = length, W, H, fps, pictures = {}, title = "" }) {
  const snap = (t) => Math.round(t * fps) / fps, u = Math.min(W, H) / 1080, st = lookOf(plan.look), video = length > 0, parts = video ? keep(length, plan.cuts || [], fps, from, to) : [];
  const now = (t) => (video ? snap(moment(parts, t)) : snap(t)), steps = [], sounds = [];

  // when each scene is there
  const scenes = (plan.scenes || []).map((s) => ({ ...s, start: now(s.start), end: now(s.end), times: (s.times || []).map((t) => (t == null ? undefined : now(t))) })).sort((a, b) => a.start - b.start);
  if (!video) { const first = scenes[0].start; for (const s of scenes) { s.start -= first; s.end -= first; s.times = s.times.map((t) => (t === undefined ? t : t - first)); } }
  const all = video ? parts.at(-1).at + parts.at(-1).to - parts.at(-1).from : Math.max(...scenes.map((s) => s.end));
  scenes.forEach((s, i) => {
    const next = scenes[i + 1]?.start ?? all, least = { title: 1.7, slam: 1, label: 2.6, stat: 2.2, cta: 3 }[s.tpl] || 2.6;
    s.end = Math.min(next, Math.max(s.end, s.start + least));
    if (next - s.end < 0.45 || !video) s.end = next; // no flash of the video between two scenes
  });
  const good = scenes.filter((s) => s.end - s.start >= 0.7);
  // without a word from Claude the ground changes from scene to scene, so that neighbours never look the same
  const tones = st.slam && (!plan.look.colors?.bg || plan.look.colors.bg2) ? ["", "second", "dark", "", "accent"] : ["", "dark", "", "accent"];
  let turn = 0, nth = 0;
  for (const [i, s] of good.entries()) {
    const picture = pictures[s.photo];
    if (!s.tone) s.tone = tones[nth % tones.length];
    if (!NO_GROUND.has(s.tpl)) nth++;
    s.made = makeScene({ ...s, tone: NO_GROUND.has(s.tpl) ? "" : s.tone, picture, cutout: picture?.cutout, ...(s.items && { items: s.items.map((o) => (o.photo ? { ...o, picture: pictures[o.photo] } : o)) }) }, st, { W, H, d: s.end - s.start + 0.6, times: s.times.map((t) => (t === undefined ? undefined : t - s.start)) });
    s.after = good[i - 1]?.made.full && s.start - good[i - 1].end < 0.02;
    s.before = good[i + 1] && good[i + 1].start - s.end < 0.02;
    if (s.made.full && (i || video)) s.enter = entrance(st.enter[turn++ % st.enter.length], { W, H, t: s.start, st, u });
  }

  steps.push({ who: "Director", label: "New comp", at: 0, end: 0, plan: { op: "start", name: `AI edit, ${title || plan.look.style}`.slice(0, 60), W, H, fps, seconds: all, bg: st.bg, video, parts } });

  // ---------- the video itself: cuts, camera, colour ----------
  if (video) {
    const F = [W * (plan.focus?.[0] ?? 0.5), H * (plan.focus?.[1] ?? (H > W ? 0.4 : 0.42))], s = [], p = [], fx = [], mask = [], blocked = (t) => good.find((o) => (o.made.full || o.made.box) && t > o.start - 0.02 && t < o.end + 0.02);
    const put = (t, v, e) => { t = snap(Math.max(0, t)); while (s.length && s.at(-1)[0] >= t) s.pop(); s.push([t, [v, v], e]); };
    // slow movement in each part, a jump in size at each cut so that it looks meant, and quick zooms on strong words
    const punches = (plan.zooms || []).map((z) => now(z)).filter((t) => !blocked(t));
    let wide = true;
    put(0, 108);
    if (all > 0.7) put(0.6, 101);
    let size = 101;
    parts.forEach((o, i) => {
      const end = o.at + o.to - o.from;
      if (i) { put(o.at - 1 / fps, size, "lin"); wide = !wide; size = wide ? 101 : 114; put(o.at, size, "lin"); }
      for (const t of punches.filter((x) => x >= o.at + 0.15 && x < end - 0.5)) { put(t - 0.06, size + 1, "lin"); put(t + 0.22, size + 17); const back = Math.min(end - 0.1, t + 1.5); put(back, size + 20, "lin"); size += 2; if (back + 0.4 < end) put(back + 0.38, size, "io"); else size += 18; }
      size = Math.min(130, size + Math.min(6, (end - o.at) * 1.1));
      put(end - 1 / fps, size, "lin");
    });
    p.push([0, F]);
    const full = box(0, 0, W, H, 0);
    for (const o of good) if (o.made.box) { // into the card and back
      const b = o.made.box, k = Math.max(b.w / W, b.h / H) * 1.02, w = b.w / k, h = b.h / k, x = Math.min(W - w, Math.max(0, F[0] - w / 2)), y = Math.min(H - h, Math.max(0, F[1] - h * 0.45)), at = [b.x + (F[0] - x - w / 2) * k, b.y + (F[1] - y - h / 2) * k], small = box(x, y, w, h, b.r / k), last = o.end > all - 0.3;
      const cut = s.filter((q) => q[0] < o.start || q[0] > o.end), was = [...s].reverse().find((q) => q[0] <= o.start)?.[1][0] ?? 101;
      s.splice(0, s.length, ...cut.filter((q) => q[0] < o.start), [o.start, [was, was], "lin"], [snap(o.start + 0.6), [k * 100, k * 100]], ...(last ? [] : [[snap(o.end - 0.45), [k * 100, k * 100], "lin"], [o.end, [101, 101], "io"]]), ...cut.filter((q) => q[0] > o.end));
      p.push([o.start, F, "lin"], [snap(o.start + 0.6), at], ...(last ? [] : [[snap(o.end - 0.45), at, "lin"], [o.end, F, "io"]]));
      mask.push([o.start, full, "lin"], [snap(o.start + 0.6), small], ...(last ? [] : [[snap(o.end - 0.45), small, "lin"], [o.end, full, "io"]]));
    }
    const duo = good.filter((o) => o.made.duo).flatMap((o) => [[o.start - 1 / fps, 0, "lin"], [o.start, 92, "lin"], [o.end - 1 / fps, 92, "lin"], [o.end, 0, "lin"]]);
    fx.push({ t: "grade", v: st.grade });
    if (duo.length) fx.push({ t: "duo", ...good.find((o) => o.made.duo).made.duo, v: duo });
    const blur = good.filter((o) => o.made.duo).flatMap((o) => [[o.start - 1 / fps, 0, "lin"], [o.start, 9 * u, "lin"], [o.end - 1 / fps, 9 * u, "lin"], [o.end, 0, "lin"]]);
    if (blur.length) fx.push({ t: "blur", v: blur });
    steps.push({ who: "Cuts", label: parts.length > 1 ? `${parts.length - 1} cuts` : "The video", at: parts[1]?.at || 0, end: all, plan: { op: "main", layers: [] } });
    // what lies behind the video while it is a card
    good.filter((o) => o.made.under).forEach((o, i) => steps.push({ who: "Motion", label: "Backdrop of the card", at: o.start, end: o.end, plan: { op: "scene", id: `under${i}`, name: `Card backdrop ${i + 1}`, seconds: o.end - o.start, layers: o.made.under, layer: { k: "comp", name: `Card backdrop ${i + 1}`, in: o.start, out: o.end } } }));
    steps.push({ who: "Camera", label: `${punches.length} zooms, ${good.filter((o) => o.made.box).length} cards, colour`, at: punches[0] ?? 0, end: all, plan: { op: "main", layers: [{ k: "video", name: "Video", in: 0, out: all, a: F, p, s, mask: mask.length ? mask : null, fx, mb: true },
      { k: "rect", name: "Vignette", w: W, h: H, fill: "#000000", p: [W / 2, H / 2], o: 34, hole: { x: W / 2, y: H / 2, rx: W * 0.56, ry: H * 0.54, soft: Math.min(W, H) * 0.5 }, in: 0, out: all, hide: good.filter((o) => o.made.box).map((o) => [o.start, o.end]) }] } });
    parts.slice(1).forEach((o, i) => { if (i % 2 === 0 && !blocked(o.at)) sounds.push({ at: o.at, name: "swipe", vol: 0.16 }); });
    punches.forEach((t) => sounds.push({ at: t, name: "whoosh", vol: 0.28 }));
  }

  // ---------- the scenes ----------
  good.forEach((s, i) => {
    const m = s.made, e = s.enter, tail = m.full && s.before ? 0.55 : 0, begin = s.start + (e?.cut || 0), name = `${i + 1} ${s.tpl[0].toUpperCase()}${s.tpl.slice(1)}`, layer = { k: "comp", name, in: snap(begin), out: Math.min(all, snap(s.end + tail)), at: s.start, ...e?.layer };
    if (m.full && !s.before && s.end < all - 0.1) { // back to the video
      const z = s.end - 0.3;
      layer.s = [...(layer.s || [[s.start, [100, 100]]]), [z, [100, 100], "lin"], [s.end, [135, 135], "in"]];
      layer.o = [...(layer.o || [[s.start, 100]]), [z + 0.06, 100, "lin"], [s.end, 0, "lin"]];
      sounds.push({ at: z, name: "swipe", vol: 0.3 });
    }
    if (m.shake !== undefined) { const t = s.start + m.shake, c = [W / 2, H / 2]; layer.p = [[t, c, "lin"], ...[[22, -26], [-18, 16], [10, -9], [-5, 4]].map(([x, y], n) => [t + (n + 1) * 0.045, [c[0] + x * u, c[1] + y * u], "lin"]), [t + 0.24, c, "lin"]]; }
    if (m.over && s.tpl === "slam") layer.o = [[s.end - 0.12, 100, "lin"], [s.end, 0, "lin"]];
    if (m.box && s.end < all - 0.3) layer.o = [[s.end - 0.45, 100, "lin"], [s.end - 0.15, 0, "lin"]];
    steps.push({ who: "Motion", label: `${SAY[s.tpl] || s.tpl}: ${(s.text || s.title || s.value || s.left?.title || s.items?.[0]?.text || "").replace(/[*\n]+/g, " ").trim().slice(0, 40)}`, at: s.start, end: s.end, plan: { op: "scene", id: `scene${i}`, name, seconds: s.end - s.start + 0.6, layers: m.layers, camera: m.camera || null, layer, extra: e?.extra || [] } });
    for (const o of m.sounds || []) if (s.start + o.at < s.end) sounds.push({ ...o, at: s.start + o.at });
    if (e?.sound) sounds.push({ at: s.start, name: e.sound, vol: 0.45 });
  });

  // ---------- captions ----------
  if (video && plan.captions !== false && words.length) {
    let list = words.map((w, i) => ({ ...w, i }));
    for (const f of [...(plan.fixes || [])].sort((a, b) => b.words[0] - a.words[0])) {
      const [a, b] = f.words, old = list.slice(a, b + 1);
      list.splice(a, b - a + 1, ...(f.text.trim() ? retimeText(old.map(({ word, start, end }) => ({ word, start, end })), f.text) : []));
    }
    const gone = (w) => { const m = (w.start + w.end) / 2; return !parts.some((o) => m >= o.from && m <= o.to) || good.some((s) => (s.made.full || s.tpl === "slam") && now(m) >= s.start - 0.05 && now(m) < s.end); };
    const key = new Set(plan.key || []);
    list = list.map((w) => ({ word: w.word, start: now(w.start), end: Math.max(now(w.start) + 2 / fps, now(w.end)), ...(key.has(w.i) && { key: true }), gone: gone(w) }));
    // words on either side of a scene never share a caption: each run is made by itself
    const runs = [];
    let run = null;
    for (const w of list) { if (w.gone) { run = null; continue; } if (!run) runs.push(run = []); run.push(w); }
    const id = plan.look.captions || st.caption, look = captionLook(id), hot = lum(st.accent) > 0.45 || id === "pill" ? st.accent : look.highlight, layers = runs.flatMap((r) => captionPlan(id, r, { highlight: id === "pill" ? (st.bg2 || st.accent) : hot, maxWords: look.maxWords, y: H > W ? 0.74 : 0.86 }, { W, H, fps }).layers);
    if (layers.length) steps.push({ who: "Captions", label: `${list.filter((w) => !w.gone).length} words`, at: runs[0][0].start, end: all, plan: { op: "captions", name: "Captions", seconds: all, layers } });
  }

  // ---------- sound ----------
  sounds.sort((a, b) => a.at - b.at);
  const kept = [];
  for (const s of sounds) { const same = kept.findLast((k) => Math.abs(k.at - s.at) < 0.1); if (!same) kept.push({ ...s }); else if (s.vol > same.vol) Object.assign(same, s); }
  if (plan.sounds !== false && kept.length) steps.push({ who: "Sound", label: `${kept.length} sounds`, at: kept[0].at, end: all, sounds: [...new Set(kept.map((s) => s.name))], plan: { op: "sound", list: kept.map((s) => ({ at: snap(s.at), name: s.name, db: Math.round(200 * Math.log10(s.vol)) / 10 })) } });
  steps.push({ who: "Director", label: "Ready", at: 0, end: all, plan: { op: "end" } });
  return { steps, seconds: all, scenes: good };
}
export const SAY = { title: "Title", slam: "Big word", stat: "Number", list: "List", compare: "Comparison", chart: "Chart", steps: "Steps", chat: "Chat", frame: "Card", label: "Label", photo: "Picture", custom: "Own design", cta: "Button" };
