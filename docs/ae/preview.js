// Draws the steps of compose.js on a canvas, to look at a design without After Effects. It follows After Effects' rules for easing,
// parents, text animators and the camera. Not exact: turning in depth is drawn flat, and glows differ a little.
import { cssFont, width, shown, tight } from "./scenes.js?v=33";

const EASE = { out: [0.05, 0.12], io: [0.7, 0.3], in: [0.8, 0.92] };
/** After Effects' curve between two keys that both stand still: a cubic bezier from (0,0) to (1,1). */
function ease(x, name = "out") {
  const e = EASE[name];
  if (!e) return name === "hold" ? 0 : x;
  let lo = 0, hi = 1, t = x;
  for (let i = 0; i < 22; i++) { t = (lo + hi) / 2; const v = 3 * (1 - t) ** 2 * t * e[0] + 3 * (1 - t) * t * t * e[1] + t ** 3; if (v < x) lo = t; else hi = t; }
  return 3 * (1 - t) * t * t + t ** 3;
}
const blend = (a, b, k) => (Array.isArray(a) ? a.map((v, i) => blend(v, b[i] ?? 0, k)) : a + (b - a) * k);
export const isKeys = (v) => Array.isArray(v) && Array.isArray(v[0]);
export function value(v, t) {
  if (!isKeys(v)) return v;
  if (t <= v[0][0]) return v[0][1];
  for (let i = 1; i < v.length; i++) if (t < v[i][0]) return blend(v[i - 1][1], v[i][1], ease((t - v[i - 1][0]) / (v[i][0] - v[i - 1][0]), v[i][2]));
  return v.at(-1)[1];
}
const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
const two = (v) => (Array.isArray(v) ? v : [v, v]);

function place(l, all, t, size) {
  const p = value(l.p ?? [size[0] / 2, size[1] / 2], t), s = two(value(l.s ?? 100, t)).map((v) => v / 100), r = (value(l.r ?? 0, t) * Math.PI) / 180, a = l.a || (l.k === "comp" || l.k === "video" ? [size[0] / 2, size[1] / 2] : l.k === "photo" ? [l.w / 2, l.h / 2] : [0, 0]);
  const cx = Math.cos((value(l.ry ?? 0, t) * Math.PI) / 180), cy = Math.cos((value(l.rx ?? 0, t) * Math.PI) / 180), c = Math.cos(r), n = Math.sin(r);
  let m = mul([c, n, -n, c, p[0], p[1]], [s[0] * cx, 0, 0, s[1] * cy, 0, 0]);
  m = mul(m, [1, 0, 0, 1, -a[0], -a[1]]);
  let z = p[2] || 0;
  const up = l.parent && all.find((o) => o.name === l.parent);
  if (up) { const q = place({ ...up, a: null }, all, t, size); m = mul(q.m, m); z += q.z; }
  return { m, z };
}
function outline(ctx, l) {
  ctx.beginPath();
  if (l.k === "rect") ctx.roundRect(-l.w / 2, -l.h / 2, l.w, l.h, l.corner || 0);
  else if (l.k === "ellipse") ctx.ellipse(0, 0, l.w / 2, l.h / 2, 0, -Math.PI / 2, Math.PI * 1.5);
  else for (const { pts, closed } of l.paths) trace(ctx, pts, closed);
}
function trace(ctx, pts, closed) {
  const q = pts.map((v) => (v.length > 2 ? v : [v[0], v[1], v[0], v[1], v[0], v[1]]));
  ctx.moveTo(q[0][0], q[0][1]);
  for (let i = 1; i < q.length + (closed ? 1 : 0); i++) { const a = q[i - 1], b = q[i % q.length]; ctx.bezierCurveTo(a[4], a[5], b[2], b[3], b[0], b[1]); }
  if (closed) ctx.closePath();
}
function trimmed(ctx, l, t) {
  const to = value(l.trim, t) / 100, start = l.trimFrom ? value(l.trimFrom, t) / 100 : 0;
  if (to <= start) return;
  const every = l.k === "path" ? l.paths.map((p) => ({ ...l, paths: [p] })) : [l];
  for (const one of every) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "path"), d = [];
    if (one.k === "path") { const { pts, closed } = one.paths[0], q = pts.map((v) => (v.length > 2 ? v : [v[0], v[1], v[0], v[1], v[0], v[1]])); d.push(`M${q[0][0]} ${q[0][1]}`); for (let i = 1; i < q.length + (closed ? 1 : 0); i++) { const a = q[i - 1], b = q[i % q.length]; d.push(`C${a[4]} ${a[5]} ${b[2]} ${b[3]} ${b[0]} ${b[1]}`); } } else d.push(`M0 ${-one.h / 2}A${one.w / 2} ${one.h / 2} 0 1 1 -0.01 ${-one.h / 2}`);
    svg.setAttribute("d", d.join(""));
    const long = svg.getTotalLength();
    ctx.setLineDash([long * (to - start), long * 2]);
    ctx.lineDashOffset = -long * start;
    ctx.stroke(new Path2D(d.join("")));
  }
  ctx.setLineDash([]);
}
function letters(ctx, l, t) {
  const says = l.count ? shown(l.count, value([[l.count.t, 0], [l.count.t + l.count.dur, l.count.to]], t)) : l.text, close = tight(l.key, l.light) * l.size;
  ctx.font = cssFont(l.key, l.light, l.size);
  ctx.letterSpacing = `${close}px`;
  ctx.lineJoin = "round";
  const whole = width(says, l.key, l.size, l.light), x0 = l.align === "center" ? -whole / 2 : 0, words = says.split(" "), out = [];
  let used = "";
  words.forEach((w, n) => {
    const by = l.anims?.[0]?.by;
    (by === "chars" ? [...w] : [w]).forEach((part) => { out.push({ part, x: x0 + width(used, l.key, l.size, l.light), n }); used += part; });
    used += " ";
  });
  out.forEach((o, i) => {
    let k = 0;
    const a = l.anims?.[0];
    if (a) { const off = Math.min(1, Math.max(0, (t - a.t) / a.dur)) * 2 - 1; k = Math.min(1, Math.max(0, (i + 0.5) / out.length - off)) ** 1.6; }
    const f = a?.from || {}, w = width(o.part, l.key, l.size, l.light), mark = l.marks?.find((m) => o.n >= m.first && o.n < m.last);
    ctx.save();
    ctx.translate(o.x + w / 2 + (f.x || 0) * l.size * k, (f.y || 0) * l.size * k);
    ctx.rotate(((f.rotate || 0) * k * Math.PI) / 180);
    if (f.opacity !== undefined) ctx.globalAlpha *= 1 - k * (1 - f.opacity / 100);
    if (f.blur && k > 0.02) ctx.filter = `blur(${f.blur * l.size * k * 0.4}px)`;
    ctx.textAlign = "left";
    if (l.stroke) { ctx.strokeStyle = l.stroke.color; ctx.lineWidth = l.stroke.w * (l.hollow ? 1 : 1); ctx.strokeText(o.part, -w / 2, 0); }
    if (!l.hollow) { ctx.fillStyle = l.tint || mark?.color || l.color; ctx.fillText(o.part, -w / 2, 0); }
    ctx.restore();
  });
}
const canvas = (W, H) => Object.assign(document.createElement("canvas"), { width: W, height: H });

function paint(ctx, layers, t, W, H, more) {
  const Z = more.camera, cam = Z && value(Z.p, t);
  let list = layers.map((l, i) => ({ l, i, ...place(l, layers, t, [W, H]) }));
  // layers in depth next to each other in the list are drawn from far to near
  const runs = [];
  for (const o of list) { if (o.l.three && runs.at(-1)?.[0].l.three) runs.at(-1).push(o); else runs.push([o]); }
  list = runs.flatMap((r) => (r[0].l.three ? r.sort((a, b) => b.z - a.z || a.i - b.i) : r));
  for (const { l, m, z } of list) {
    if (l.k === "null" || t < (l.in || 0) - 1e-6 || (l.out !== undefined && t >= l.out)) continue;
    const alpha = value(l.o ?? 100, t) / 100;
    if (alpha <= 0) continue;
    let M = m;
    if (cam && l.three) { const k = Z.zoom / Math.max(1, z - cam[2]); M = mul([k, 0, 0, k, W / 2 - cam[0] * k, H / 2 - cam[1] * k], m); }
    const c = canvas(W, H), g = c.getContext("2d");
    g.setTransform(...M);
    if (l.mask) { g.beginPath(); trace(g, value(l.mask, t), true); g.clip(); }
    const inner = t - (l.at ?? l.in ?? 0);
    if (l.k === "comp") g.drawImage(more.comp(l, inner), 0, 0);
    else if (l.k === "video") g.drawImage(more.video(t), 0, 0, W, H);
    else if (l.k === "photo") { const q = more.photo?.(l); if (q) g.drawImage(q, 0, 0, l.w, l.h); } else if (l.k === "text") letters(g, l, t);
    else if (l.hole) { const h = l.hole, f = g.createRadialGradient(0, 0, 0.55, 0, 0, 1.35); f.addColorStop(0, "#0000"); f.addColorStop(1, "#000"); g.setTransform(h.rx, 0, 0, h.ry, h.x, h.y); g.fillStyle = f; g.fillRect(-3, -3, 6, 6); } else {
      const ramp = l.fx?.find((f) => f.t === "ramp");
      outline(g, l);
      if (l.fill) { g.fillStyle = l.fill; if (ramp) { g.setTransform(1, 0, 0, 1, 0, 0); const f = g.createLinearGradient(...ramp.from, ...ramp.to); f.addColorStop(0, ramp.a); f.addColorStop(1, ramp.b); g.fillStyle = f; } g.fill(); g.setTransform(...M); }
      if (l.line) { g.strokeStyle = l.line.color; g.lineWidth = l.line.w; g.lineCap = g.lineJoin = "round"; if (l.trim) trimmed(g, l, t); else g.stroke(); }
    }
    ctx.save();
    ctx.globalAlpha = alpha;
    let pic = c;
    for (const f of l.fx || []) {
      if (f.t === "blur" && value(f.v, t) > 0.5) { const n = canvas(W, H), q = n.getContext("2d"); q.filter = `blur(${value(f.v, t) * 0.4}px)`; q.drawImage(pic, 0, 0); pic = n; }
      if (f.t === "grade") { const n = canvas(W, H), q = n.getContext("2d"); q.filter = `brightness(${1 + f.v[0] / 150}) contrast(${1 + f.v[1] / 130}) saturate(${1 + f.v[2] / 90})`; q.drawImage(pic, 0, 0); pic = n; }
      if (f.t === "duo" && value(f.v, t) > 1) { const n = canvas(W, H), q = n.getContext("2d"), a = value(f.v, t) / 100; q.filter = "grayscale(1)"; q.drawImage(pic, 0, 0); q.filter = "none"; q.globalCompositeOperation = "multiply"; q.fillStyle = f.light; q.fillRect(0, 0, W, H); q.globalCompositeOperation = "lighten"; q.fillStyle = f.dark; q.fillRect(0, 0, W, H); q.globalCompositeOperation = "source-over"; q.globalAlpha = 1 - a; q.drawImage(pic, 0, 0); pic = n; }
      if (f.t === "extrude" || f.t === "shadow" || f.t === "glow") {
        const n = canvas(W, H), q = n.getContext("2d"), one = canvas(W, H), w = one.getContext("2d");
        w.drawImage(pic, 0, 0); w.globalCompositeOperation = "source-in"; w.fillStyle = f.color; w.fillRect(0, 0, W, H);
        if (f.t === "extrude") for (let i = 15; i > 0; i--) q.drawImage(one, (f.d * i / 15) * 0.707, (f.d * i / 15) * 0.707);
        else { q.globalAlpha = f.a / 100; q.filter = `blur(${f.r * 0.45}px)`; q.drawImage(one, 0, f.d || 0); q.globalAlpha = 1; q.filter = "none"; }
        q.drawImage(pic, 0, 0);
        pic = n;
      }
    }
    ctx.drawImage(pic, 0, 0);
    ctx.restore();
  }
}
/** video(t): the picture of the cut video at a time of the edit. Gives draw(ctx, t). */
export function preview(steps, { W, H, video, photo }) {
  const main = [], comps = new Map();
  let bg = "#000";
  for (const { plan } of steps) {
    if (plan.op === "start") bg = plan.bg;
    if (plan.op === "main") main.push(...plan.layers);
    if (plan.op === "scene") { const l = { ...plan.layer, id: plan.id }; comps.set(plan.id, plan); main.push(l, ...(plan.extra || [])); }
  }
  const comp = (l, t) => { const c = canvas(W, H), p = comps.get(l.id); paint(c.getContext("2d"), p.layers, t, W, H, { camera: p.camera, photo }); return c; };
  return (ctx, t) => { ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H); paint(ctx, main, t, W, H, { comp, video, photo }); };
}
