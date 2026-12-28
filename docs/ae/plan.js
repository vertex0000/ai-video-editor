// Makes the plans that After Effects builds: a motion scene, a set of captions, or a transition between two layers.
import { STYLES, chunkWords, captionAt } from "../core.js?v=21";
import { drawCaption } from "../draw.js?v=21";
import { TEMPLATES, background, colours, drawScene } from "../scenes.js?v=21";
import { TRANSITIONS, drawTransition } from "../transitions.js?v=21";
import { mine } from "../recipe.js?v=21";
import { shared } from "../library.js?v=21";
import { Recorder, record, colour, thin, r2, r4, parts, apply } from "./record.js?v=21";

const rgb = (css) => colour(css).slice(0, 3).map(r4);
const still = (v) => [[0, v]];
/** A layer that covers its place without any movement of its own. */
const block = (name, color, w, h, x, y, end, more = {}) => ({
  kind: "shape", name, in: 0, out: end, position: still([r2(x), r2(y)]), scale: still([100, 100]), rotation: still(0), opacity: still(100), color: still(rgb(color)),
  paths: [{ closed: true, keys: still([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([a, b]) => [a, b, a, b, a, b].map(r2))) }], ...more,
});

/** The backdrop. It is built by hand, because hundreds of dots would be hundreds of shapes. */
function backdrop(g, W, H, end) {
  const th = colours(g), u = Math.min(W, H), step = u / 12, out = [];
  out.push(block("Background", g.bg, W, H, W / 2, H / 2, end, g.bg2 ? { fade: { from: still([0, 0]), to: still([0, H]), a: rgb(g.bg), b: rgb(g.bg2) } } : {}));
  if (g.back === "rays" || g.back === "beach") {
    const all = record((ctx, t) => background(ctx, th, g.back, t, W, H * 1.5, g.bg2), { W, H, fps: 5, start: 0, end });
    out.push(...all.layers.slice(1)); // the first one is the plain colour that is already there
  } else if (g.back === "glow") {
    const big = Math.max(W, H), k = th.light ? 0.5 : 1, R = big * (th.light ? 0.45 : 0.34), r = R * 0.42, c = 0.5523 * r;
    const ring = [[0, -r, -c, -r, c, -r], [r, 0, r, -c, r, c], [0, r, c, r, -c, r], [-r, 0, -r, c, -r, -c]].map((p) => p.map(r2));
    // After Effects may stop a blur at the edge of its shape, which makes it square. Two specks far outside make that edge wide enough.
    const far = r + R * 0.85, room = [-far, far].map((v) => ({ closed: true, keys: still([[v, v], [v + 1, v], [v + 1, v + 1], [v, v + 1]].map(([x, y]) => [x, y, x, y, x, y].map(r2))) }));
    [[0.12, 0.06, th.glow[0], 0.6], [0.95, 0.5, th.glow[0], 0.5], [0.35, 0.68, th.glow[1], 0.4]].forEach(([x, y, css, a], i) => {
      const spots = [];
      for (let t = 0; t <= end + 0.01; t += 0.25) spots.push([r4(t), [r2(W * (x + 0.08 * Math.sin(t * 0.7 + i * 2))), r2(H * 1.5 * (y + 0.05 * Math.cos(t * 0.6 + i)))]]);
      out.push({ ...block(`Glow ${i + 1}`, css, 1, 1, 0, 0, end), paths: [{ closed: true, keys: still(ring) }, ...room], position: thin(spots, 1.5), opacity: still(r2(a * k * 85)), blur: r2(R * 0.55) });
    });
  } else if (g.back === "grid" || g.back === "dots") {
    const nx = Math.ceil(W / step) + 1, ny = Math.ceil(H / step) + 2, x0 = (W % step) / 2, move = (x, y) => [[0, [r2(x), r2(y)]], [r4(end), [r2(x), r2(y + end * step * 0.25)]]];
    if (g.back === "dots") {
      const r = step * 0.05, dot = block("Dots", th.ink, r * 2, r * 2, 0, 0, end, { opacity: still(13), position: move(x0, -step * Math.ceil(end * 0.25)), repeat: { nx, ny: ny + Math.ceil(end * 0.25), dx: r2(step), dy: r2(step) } });
      const c = 0.5523 * r;
      dot.paths = [{ closed: true, keys: still([[0, -r, -c, -r, c, -r], [r, 0, r, -c, r, c], [0, r, c, r, -c, r], [-r, 0, -r, c, -r, -c]].map((p) => p.map(r2))) }];
      out.push(dot);
    } else {
      const w = Math.max(1, step * 0.015);
      out.push(block("Grid, upright", th.ink, w, H, x0, H / 2, end, { opacity: still(7), repeat: { nx, ny: 1, dx: r2(step), dy: 0 } }));
      out.push(block("Grid, sideways", th.ink, W, w, W / 2, 0, end, { opacity: still(7), position: move(W / 2, -step * Math.ceil(end * 0.25)), repeat: { nx: 1, ny: ny + Math.ceil(end * 0.25), dx: 0, dy: r2(step) } }));
    }
  }
  return out;
}

/** Everything a scene can be given, with what its template starts with. */
export function sceneSettings(id) {
  const { look, start } = TEMPLATES[id];
  return { text: "", sub: "", lines: "", values: "", icon: "star", ...look, ...structuredCopy(start) };
}
const structuredCopy = (o) => JSON.parse(JSON.stringify(o));

export function scenePlan(id, settings, { W, H, fps, seconds }) {
  const end = Math.round(seconds * fps) / fps, tpl = TEMPLATES[id];
  const g = { x: 0.5, y: 0.5, size: 1, tilt: 0, ...sceneSettings(id), ...settings, tpl: id, start: 0, end };
  const o = { W, H, fps, start: 0, end, sheet: true, alpha: (t) => Math.min(1, Math.max(0, (end - t) / 0.2)) };
  let layers = [], sheet = null;
  if (tpl.recipe) { // one item at a time, so that each is a layer whatever comes and goes around it
    let nth = 0;
    for (const item of tpl.recipe.items) {
      const texts = item.type === "text" ? [g.texts?.[nth++] ?? item.text] : [];
      const one = record((ctx, t) => drawScene(ctx, { ...g, texts, recipe: { items: [item] } }, t, W, H, null, true), o);
      layers.push(...one.layers);
      sheet = one.sheet || sheet;
    }
  } else ({ layers, sheet } = record((ctx, t) => drawScene(ctx, g, t, W, H, null, true), o));
  return { type: "scene", name: tpl.label, W, H, fps, seconds: end, layers: [...backdrop(g, W, H, end), ...layers], sheet, fadeOut: 0.2 };
}

export function captionLook(id, change = {}) {
  const st = STYLES[id];
  return { ...st, highlight: st.highlight, color: st.color, scale: 1, x: 0.5, y: st.y || 0.72, behindY: 0.3, frontX: 0.5, frontY: 0.66, ...change };
}
/** words: [{ word, start, end }, ...] in seconds. */
export function captionPlan(id, words, change, { W, H, fps }) {
  const look = captionLook(id, change), chunks = chunkWords(words, Math.round(change.maxWords) || STYLES[id].maxWords), layers = [];
  for (const c of chunks) {
    const start = Math.round(c.start * fps) / fps, end = Math.max(start + 1 / fps, Math.round(c.end * fps) / fps);
    layers.push(...record((ctx, t) => {
      const cap = captionAt([c], Math.min(c.end - 0.001, Math.max(c.start, t)));
      drawCaption(ctx, cap, look, W, H, t);
    }, { W, H, fps, start, end }).layers);
  }
  return { type: "captions", name: `Captions, ${STYLES[id].label}`, W, H, fps, seconds: r4(Math.max(...chunks.map((c) => c.end)) + 0.1), layers };
}
/** Words that were typed by hand get an even pace. */
export function spread(text, from = 0, each = 0.38) {
  return text.trim().split(/\s+/).filter(Boolean).map((word, i) => ({ word, start: from + i * each, end: from + (i + 1) * each }));
}

// ---------- transitions ----------
const old = document.createElement("canvas");
/** Follows the pictures through the small canvases that transitions use for blurring. */
function follow(fn, frame) {
  const C = CanvasRenderingContext2D.prototype, draw = C.drawImage, from = new Map([[old, "old"]]);
  let first = true;
  C.drawImage = function (img, ...n) {
    const to = this.canvas;
    if (img === frame) { from.set(to, first ? "new" : "both"); first = false; } else if (from.has(img)) from.set(to, from.get(img));
    try { return draw.call(this, img, ...n); } catch { return undefined; }
  };
  try { fn(from); } finally { C.drawImage = draw; }
}
export function transitionPlan(id, { W, H, fps, seconds, color }) {
  const n = Math.max(3, Math.round(seconds * fps)), recipe = mine.get(id) || shared.get(id), keep = { old: [], new: [] }, masks = [], front = [], frames = [];
  if (old.width !== W || old.height !== H) { old.width = W; old.height = H; }
  const rest = { x: 0, y: 0, scale: 100, rotate: 0, opacity: 100, blur: [0, 0] };
  for (let f = 0; f <= n; f++) {
    const p = Math.min(0.99999, f / n), ctx = new Recorder(W, H), t = f / fps, list = [];
    follow((from) => {
      const draw = ctx.drawImage;
      ctx.drawImage = function (img, ...a) { draw.call(this, img, ...a); if (a.length < 5) { const l = this.pictures.at(-1); l.who = from.get(img); l.small = img === old ? null : [img.width / W, img.height / H]; } };
      drawTransition(ctx, id, old, p, W, H, color, recipe);
    }, ctx.canvas);
    list.push(...ctx.pictures);
    const both = list.filter((o) => o.who === "both" && o.small && Math.min(...o.small) < 0.98 && o.alpha === 1).at(-1), smear = both ? both.small.map((k) => (k < 0.98 && k > 0 ? 1.4 / k : 0)) : [0, 0];
    const state = (who) => {
      const all = list.filter((o) => o.who === who), o = all.reduce((a, b) => (a && a.alpha >= b.alpha ? a : b), null);
      if (!o) return null;
      const [x, y, w, h] = o.box, c = apply(o.m, [x + w / 2, y + h / 2]), m = parts(o.m), blur = o.small && Math.min(...o.small) < 0.5 ? o.small.map((k) => 1 / k) : [0, 0];
      return { x: r2(c[0] - W / 2), y: r2(c[1] - H / 2), scale: r2((m.scale[0] * w * 100) / W), rotate: r2(m.turn), opacity: r2(o.alpha * 100), blur: blur.map((v, i) => r2(Math.min(400, v + smear[i]))), clip: o.clips[0]?.subs || null, nth: list.indexOf(o) };
    };
    const a = state("old"), b = state("new"), bare = { ...rest, blur: smear.map(r2) };
    const was = keep.old.at(-1)?.[1];
    keep.old.push([r4(t), a && f < n ? a : { ...(was || bare), opacity: 0 }]);
    keep.new.push([r4(t), f < n ? b || bare : rest]);
    if (b?.clip || a?.clip) masks.push([r4(t), b?.clip || a.clip]);
    if (a && b && f < n) front.push(a.nth > b.nth);
    frames.push(ctx);
  }
  const tracks = (list) => ({
    move: thin(list.map(([t, s]) => [t, [s.x, s.y]]), 0.5), scale: thin(list.map(([t, s]) => [t, s.scale]), 0.1), rotate: thin(list.map(([t, s]) => [t, s.rotate]), 0.05),
    opacity: thin(list.map(([t, s]) => [t, s.opacity]), 0.5), blurX: thin(list.map(([t, s]) => [t, s.blur[0]]), 0.5), blurY: thin(list.map(([t, s]) => [t, s.blur[1]]), 0.5),
  });
  // colours that sweep or flash over the pictures; what is painted before the pictures lies behind them
  const length = n / fps, paint = (behind) => record((ctx, t) => {
    const done = frames[Math.round(t * fps)], first = done.pictures[0]?.after ?? 0;
    ctx.ops = done.ops.filter((_, i) => (i < first) === behind);
  }, { W, H, fps, start: 0, end: length }).layers;
  const count = Math.max(0, ...masks.map(([, s]) => s.length));
  const edge = Array.from({ length: Math.min(60, count) }, (_, i) => thin(masks.map(([t, subs]) => [t, (subs[i] || subs[0]).p.map((q) => (subs[i] ? q : q.map((v, k) => subs[0].p[0][k % 2]))).map((q) => q.map(r2))]), 0.6));
  return { type: "transition", name: TRANSITIONS[id], W, H, fps, seconds: r4(length), old: tracks(keep.old), new: tracks(keep.new), masks: edge, oldOnTop: front.filter(Boolean).length > front.length / 2 || (!front.length && keep.old.some(([, s]) => s.opacity > 0)), behind: paint(true), over: paint(false) };
}
