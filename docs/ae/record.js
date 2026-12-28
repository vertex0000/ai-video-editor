// Turns the editor's own drawing into After Effects layers.
// A stand-in for a canvas context writes down every shape and text that a look paints, frame by frame. What is painted by the
// same line of code in every frame becomes one layer, and its changes become keyframes. So a look that is added to the editor
// reaches After Effects without any extra work. The result (a "plan") is only data; after-effects/host.jsx builds the layers.

// ---------- Path2D that remembers its shape (the icons are made of these) ----------
const Native = globalThis.Path2D;
class KnownPath extends Native {
  constructor(d) { super(d); this.parts = typeof d === "string" ? [d] : d?.parts ? [...d.parts] : []; }
  addPath(p, m) { super.addPath(p, m); this.parts.push(...(p.parts || [])); }
}
globalThis.Path2D = KnownPath;

// ---------- matrices [a, b, c, d, e, f], as in canvas ----------
const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
const apply = (m, [x, y]) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
function invert(m) {
  const d = m[0] * m[3] - m[1] * m[2];
  return Math.abs(d) < 1e-12 ? null : [m[3] / d, -m[1] / d, -m[2] / d, m[0] / d, (m[2] * m[5] - m[3] * m[4]) / d, (m[1] * m[4] - m[0] * m[5]) / d];
}
const clamp = (v) => Math.min(1, Math.max(0, v));

// ---------- colours ----------
const dot = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
const seen = new Map();
/** Any CSS colour -> [r, g, b, a], each 0 to 1. */
export function colour(css) {
  if (seen.has(css)) return seen.get(css);
  const mixed = /^color-mix\(in srgb, (.+?) (\d+)%, (.+)\)$/.exec(css); // older versions of After Effects can't read this one
  let out;
  if (mixed) {
    const a = colour(mixed[1]), b = colour(mixed[3]), k = mixed[2] / 100;
    out = a.map((v, i) => v * k + b[i] * (1 - k));
  } else {
    const hex = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(css);
    if (hex) out = [0, 2, 4].map((i) => parseInt(hex[1].slice(i, i + 2), 16) / 255).concat(hex[2] ? parseInt(hex[2], 16) / 255 : 1);
    else {
      dot.clearRect(0, 0, 1, 1);
      dot.fillStyle = "#000";
      dot.fillStyle = css;
      const m = /rgba?\(([^)]+)\)/.exec(dot.fillStyle);
      if (m) { const v = m[1].split(",").map(Number); out = [v[0] / 255, v[1] / 255, v[2] / 255, v[3] ?? 1]; } else out = colour(dot.fillStyle);
    }
  }
  seen.set(css, out);
  return out;
}

// ---------- paths, kept as cubic curves: { p: [[x, y, inX, inY, outX, outY], ...], closed } ----------
function arcPoints(cx, cy, rx, ry, turn, from, to, ccw) {
  let sweep = to - from;
  if (!ccw && sweep >= Math.PI * 2) sweep = Math.PI * 2; else if (ccw && sweep <= -Math.PI * 2) sweep = -Math.PI * 2;
  else if (!ccw && sweep < 0) sweep = (sweep % (Math.PI * 2)) + Math.PI * 2; else if (ccw && sweep > 0) sweep = (sweep % (Math.PI * 2)) - Math.PI * 2;
  const whole = Math.abs(sweep) > Math.PI * 2 - 1e-6, n = 4, step = sweep / n, k = (4 / 3) * Math.tan(step / 4), c = Math.cos(turn), s = Math.sin(turn);
  const at = (x, y) => [cx + x * rx * c - y * ry * s, cy + x * rx * s + y * ry * c], out = [];
  for (let i = 0; i <= n; i++) { // always the same number of points, so that a growing arc can be animated
    const a = from + step * i, x = Math.cos(a), y = Math.sin(a);
    out.push([...at(x, y), ...at(x + y * k, y - x * k), ...at(x - y * k, y + x * k)]);
  }
  out[0][2] = out[0][0]; out[0][3] = out[0][1];
  out[n][4] = out[n][0]; out[n][5] = out[n][1];
  if (whole) { out[0][2] = out[n][2]; out[0][3] = out[n][3]; out.pop(); }
  return { points: out, whole };
}
class Pen {
  constructor() { this.subs = []; this.cur = null; }
  move(x, y) { this.cur = { p: [[x, y, x, y, x, y]], closed: false }; this.subs.push(this.cur); }
  line(x, y) { if (!this.cur) return this.move(x, y); if (this.cur.closed) this.move(...this.cur.p[0]); this.cur.p.push([x, y, x, y, x, y]); }
  curve(a, b, c, d, x, y) { if (!this.cur) this.move(a, b); const l = this.cur.p.at(-1); l[4] = a; l[5] = b; this.cur.p.push([x, y, c, d, x, y]); }
  quad(a, b, x, y) { const [px, py] = this.cur ? this.cur.p.at(-1) : [a, b]; this.curve(px + (a - px) * 2 / 3, py + (b - py) * 2 / 3, x + (a - x) * 2 / 3, y + (b - y) * 2 / 3, x, y); }
  close() { if (this.cur) this.cur.closed = true; }
  arc(cx, cy, rx, ry, turn, from, to, ccw) {
    const { points, whole } = arcPoints(cx, cy, rx, ry, turn, from, to, ccw);
    if (this.cur && !this.cur.closed) {
      const [first, ...rest] = points;
      this.line(first[0], first[1]);
      this.cur.p.at(-1)[4] = first[4]; this.cur.p.at(-1)[5] = first[5];
      this.cur.p.push(...rest);
    } else { this.cur = { p: points, closed: whole }; this.subs.push(this.cur); }
  }
  rect(x, y, w, h) { this.move(x, y); this.line(x + w, y); this.line(x + w, y + h); this.line(x, y + h); this.close(); }
  round(x, y, w, h, r) {
    if (w < 0) { x += w; w = -w; }
    if (h < 0) { y += h; h = -h; }
    let rr = Array.isArray(r) ? r : [r]; // one, two or four corners
    rr = rr.length === 1 ? [rr[0], rr[0], rr[0], rr[0]] : rr.length === 2 ? [rr[0], rr[1], rr[0], rr[1]] : rr;
    const fit = Math.min(1, w / Math.max(1e-9, rr[0] + rr[1], rr[2] + rr[3]), h / Math.max(1e-9, rr[0] + rr[3], rr[1] + rr[2])), k = 0.4477;
    const [a, b, c, d] = rr.map((v) => Math.max(0, v * fit)), X = x + w, Y = y + h;
    this.cur = { closed: true, p: [
      [x + a, y, x + a * k, y, x + a, y], [X - b, y, X - b, y, X - b * k, y], [X, y + b, X, y + b * k, X, y + b], [X, Y - c, X, Y - c, X, Y - c * k],
      [X - c, Y, X - c * k, Y, X - c, Y], [x + d, Y, x + d, Y, x + d * k, Y], [x, Y - d, x, Y - d * k, x, Y - d], [x, y + a, x, y + a, x, y + a * k],
    ] };
    this.subs.push(this.cur);
  }
}
/** The path data of an SVG (the icons), drawn with a pen. */
function svg(d, pen) {
  const take = d.match(/[a-z]|[-+]?(?:\d*\.\d+|\d+\.?)(?:e[-+]?\d+)?/gi) || [];
  let i = 0, cmd = "", x = 0, y = 0, sx = 0, sy = 0, lx = 0, ly = 0, last = "";
  const num = () => parseFloat(take[i++]);
  // the two flags of an arc may be written without a space: "a1 1 0 011 1"
  const flag = () => { const t = take[i]; if (t.length > 1 && /^[01]/.test(t) && t[1] !== ".") { take[i] = t.slice(1); return +t[0]; } if (/^[01]\./.test(t)) { take[i] = t.slice(1); return +t[0]; } i++; return +t; };
  while (i < take.length) {
    if (/[a-z]/i.test(take[i])) cmd = take[i++];
    const rel = cmd === cmd.toLowerCase(), c = cmd.toUpperCase(), ox = rel ? x : 0, oy = rel ? y : 0;
    if (c === "Z") { pen.close(); x = sx; y = sy; }
    else if (c === "M") { x = num() + ox; y = num() + oy; pen.move(x, y); sx = x; sy = y; cmd = rel ? "l" : "L"; }
    else if (c === "L") { x = num() + ox; y = num() + oy; pen.line(x, y); }
    else if (c === "H") { x = num() + ox; pen.line(x, y); }
    else if (c === "V") { y = num() + oy; pen.line(x, y); }
    else if (c === "C" || c === "S") {
      const a = c === "C" ? [num() + ox, num() + oy] : /[CS]/.test(last) ? [2 * x - lx, 2 * y - ly] : [x, y];
      lx = num() + ox; ly = num() + oy; x = num() + ox; y = num() + oy;
      pen.curve(...a, lx, ly, x, y);
    } else if (c === "Q" || c === "T") {
      if (c === "Q") { lx = num() + ox; ly = num() + oy; } else if (/[QT]/.test(last)) { lx = 2 * x - lx; ly = 2 * y - ly; } else { lx = x; ly = y; }
      x = num() + ox; y = num() + oy;
      pen.quad(lx, ly, x, y);
    } else if (c === "A") {
      let rx = Math.abs(num()), ry = Math.abs(num());
      const turn = (num() * Math.PI) / 180, large = flag(), sweep = flag(), X = num() + ox, Y = num() + oy;
      const cs = Math.cos(turn), sn = Math.sin(turn), dx = (x - X) / 2, dy = (y - Y) / 2, u = cs * dx + sn * dy, v = -sn * dx + cs * dy;
      if (!rx || !ry) pen.line(X, Y);
      else if (u || v) {
        const grow = (u / rx) ** 2 + (v / ry) ** 2;
        if (grow > 1) { rx *= Math.sqrt(grow); ry *= Math.sqrt(grow); }
        const k = Math.sqrt(Math.max(0, (rx * rx * ry * ry - rx * rx * v * v - ry * ry * u * u) / (rx * rx * v * v + ry * ry * u * u))) * (large === sweep ? -1 : 1);
        const p = (k * rx * v) / ry, q = (-k * ry * u) / rx, cx = cs * p - sn * q + (x + X) / 2, cy = sn * p + cs * q + (y + Y) / 2;
        const from = Math.atan2((v - q) / ry, (u - p) / rx), to = Math.atan2((-v - q) / ry, (-u - p) / rx);
        const { points } = arcPoints(cx, cy, rx, ry, turn, from, to, !sweep);
        pen.cur.p.at(-1)[4] = points[0][4]; pen.cur.p.at(-1)[5] = points[0][5];
        pen.cur.p.push(...points.slice(1));
      }
      x = X; y = Y;
    } else throw new Error(`Unknown path command ${cmd}`);
    last = c;
  }
}
const mapSubs = (subs, m) => subs.map((s) => ({ closed: s.closed, p: s.p.map((q) => [...apply(m, [q[0], q[1]]), ...apply(m, [q[2], q[3]]), ...apply(m, [q[4], q[5]])]) }));

// ---------- the stand-in for a canvas context ----------
class Fade {
  constructor(...line) { this.line = line; this.stops = []; }
  addColorStop(at, css) { this.stops.push([at, colour(css)]); }
}
const KEEP = ["globalAlpha", "fillStyle", "strokeStyle", "lineWidth", "lineCap", "lineJoin", "shadowColor", "shadowBlur", "shadowOffsetX", "shadowOffsetY", "textAlign", "textBaseline", "font", "letterSpacing"];
const real = document.createElement("canvas").getContext("2d"), SPACED = "letterSpacing" in real;
/** The line of code that called, so that the same line is the same layer in every frame. */
function caller() {
  const lines = new Error().stack.split("\n").slice(1), out = [];
  for (const l of lines) { if (l.includes("record.js")) { if (out.length) break; continue; } out.push((/([\w-]+\.js)[^:]*:(\d+:\d+)/.exec(l) || [, l.trim(), ""]).slice(1).join(":")); }
  return out.join("<");
}

const blank = document.createElement("canvas");
function sharedCanvas(W, H) { if (blank.width !== W || blank.height !== H) { blank.width = W; blank.height = H; } return blank; }

class Recorder {
  constructor(W, H) {
    this.canvas = sharedCanvas(W, H);
    this.pictures = [];
    Object.assign(this, { globalAlpha: 1, fillStyle: "#000000", strokeStyle: "#000000", lineWidth: 1, lineCap: "butt", lineJoin: "miter", shadowColor: "transparent", shadowBlur: 0, shadowOffsetX: 0, shadowOffsetY: 0, textAlign: "start", textBaseline: "alphabetic", font: "10px sans-serif", letterSpacing: "0px" });
    this.m = [1, 0, 0, 1, 0, 0];
    this.clips = [];
    this.scope = { id: "", seen: {} };
    this.stack = [];
    this.pen = new Pen();
    this.ops = [];
    Error.stackTraceLimit = 14;
  }
  key(kind) { const at = `${kind}@${caller()}`, n = this.scope.seen[at] = (this.scope.seen[at] || 0) + 1; return `${this.scope.id}/${at}#${n}`; }
  save() {
    this.stack.push({ ...Object.fromEntries(KEEP.map((k) => [k, this[k]])), m: this.m, clips: this.clips, scope: this.scope });
    this.scope = { id: this.key("s"), seen: {} };
  }
  restore() { const s = this.stack.pop(); if (s) Object.assign(this, s); }
  translate(x, y) { this.m = mul(this.m, [1, 0, 0, 1, x, y]); }
  scale(x, y) { this.m = mul(this.m, [x, 0, 0, y, 0, 0]); }
  rotate(a) { this.m = mul(this.m, [Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0]); }
  transform(...n) { this.m = mul(this.m, n); }
  setTransform(...n) { this.m = n.length === 6 ? n : [1, 0, 0, 1, 0, 0]; }
  // paths are kept in the coordinates of the video, because the matrix may change while one is drawn
  beginPath() { this.pen = new Pen(); }
  add(fn) { const p = new Pen(); fn(p); this.pen.subs.push(...mapSubs(p.subs, this.m)); this.pen.cur = this.pen.subs.at(-1); }
  moveTo(x, y) { this.pen.move(...apply(this.m, [x, y])); }
  lineTo(x, y) { this.pen.line(...apply(this.m, [x, y])); }
  quadraticCurveTo(a, b, x, y) { this.pen.quad(...apply(this.m, [a, b]), ...apply(this.m, [x, y])); }
  bezierCurveTo(a, b, c, d, x, y) { this.pen.curve(...apply(this.m, [a, b]), ...apply(this.m, [c, d]), ...apply(this.m, [x, y])); }
  closePath() { this.pen.close(); }
  arc(x, y, r, a, b, ccw) { this.ellipse(x, y, r, r, 0, a, b, ccw); }
  ellipse(x, y, rx, ry, turn, a, b, ccw) {
    const joins = this.pen.cur && !this.pen.cur.closed && this.pen.cur.p.length;
    const p = new Pen();
    p.arc(x, y, rx, ry, turn, a, b, ccw);
    const [sub] = mapSubs(p.subs, this.m);
    if (joins) {
      const [first, ...rest] = sub.p, l = this.pen.cur.p.at(-1);
      if (Math.hypot(l[0] - first[0], l[1] - first[1]) > 0.01) { this.pen.line(first[0], first[1]); }
      this.pen.cur.p.at(-1)[4] = first[4]; this.pen.cur.p.at(-1)[5] = first[5];
      this.pen.cur.p.push(...rest);
      if (sub.closed) { const f = [...first]; f[4] = f[0]; f[5] = f[1]; this.pen.cur.p.push(f); }
    } else { this.pen.subs.push(sub); this.pen.cur = sub; }
  }
  rect(x, y, w, h) { this.add((p) => p.rect(x, y, w, h)); }
  roundRect(x, y, w, h, r = 0) { this.add((p) => p.round(x, y, w, h, r)); }
  clip() { this.clips = [...this.clips, { subs: this.pen.subs, early: !this.ops.length && !this.clips.length }]; }
  createLinearGradient(x0, y0, x1, y1) { return new Fade([x0, y0], [x1, y1]); }
  createRadialGradient(x0, y0, r0, x1, y1, r1) { const f = new Fade([x0, y0], [x1 + r1, y1]); f.round = true; return f; }
  measureText(s) { real.font = this.font; if (SPACED) real.letterSpacing = this.letterSpacing; real.textAlign = this.textAlign; real.textBaseline = this.textBaseline; const m = real.measureText(s); return SPACED ? m : { width: m.width + parseFloat(this.letterSpacing) * [...s].length, actualBoundingBoxAscent: m.actualBoundingBoxAscent, actualBoundingBoxDescent: m.actualBoundingBoxDescent }; }
  /** Pictures themselves are not in the plan, but a transition needs to know where its two shots are (see plan.js). */
  drawImage(img, x, y, w = img.width, h = img.height, ...part) { if (!part.length) this.pictures.push({ img, m: this.m, box: [x, y, w, h], alpha: this.globalAlpha, clips: this.clips, after: this.ops.length }); }
  clearRect() {}

  op(kind, style, more) {
    const paint = { alpha: this.globalAlpha };
    if (style instanceof Fade) {
      const s = style.stops, a = s.reduce((n, [, c]) => n + c[3], 0) / s.length;
      const first = s[0][1], last = s.at(-1)[1], same = first.slice(0, 3).every((v, i) => Math.abs(v - last[i]) < 0.01);
      paint.alpha *= a; // a fade in transparency becomes its average: After Effects can't be given one by a script
      paint.color = [0, 1, 2].map((i) => (first[i] + last[i]) / 2);
      if (same) paint.color = first.slice(0, 3);
      else if (!style.round) paint.fade = { from: apply(this.m, style.line[0]), to: apply(this.m, style.line[1]), a: first.slice(0, 3), b: last.slice(0, 3) };
    } else { const c = colour(style); paint.alpha *= c[3]; paint.color = c.slice(0, 3); }
    const sh = colour(this.shadowColor);
    if (sh[3] > 0.01 && (this.shadowBlur > 0.2 || this.shadowOffsetX || this.shadowOffsetY)) paint.shadow = { color: sh.slice(0, 3), alpha: sh[3], blur: this.shadowBlur, x: this.shadowOffsetX, y: this.shadowOffsetY };
    this.ops.push({ key: this.key(kind), kind, m: this.m, clips: this.clips, ...paint, ...more });
  }
  fill(path) { this.shape(false, path); }
  stroke(path) { this.shape(true, path); }
  shape(line, path) {
    let subs = this.pen.subs;
    if (path instanceof KnownPath) { const p = new Pen(); for (const d of path.parts) svg(d, p); subs = mapSubs(p.subs, this.m); }
    subs = subs.filter((s) => s.p.length > 1 || line);
    if (subs.length) this.op("shape", line ? this.strokeStyle : this.fillStyle, { subs: line ? subs : subs.map((s) => ({ ...s, closed: true })), line: line ? { width: this.lineWidth, cap: this.lineCap, join: this.lineJoin } : null });
  }
  fillRect(x, y, w, h) { const p = new Pen(); p.rect(x, y, w, h); this.op("shape", this.fillStyle, { subs: mapSubs(p.subs, this.m), line: null }); }
  fillText(s, x, y) { this.text(s, x, y, null); }
  strokeText(s, x, y) { this.text(s, x, y, { width: this.lineWidth }); }
  text(s, x, y, line) {
    s = String(s);
    if (!s.trim()) return;
    const wide = this.measureText(s), keep = this.textBaseline;
    this.textBaseline = "alphabetic";
    const low = this.measureText(s);
    this.textBaseline = keep;
    const base = y + low.actualBoundingBoxAscent - wide.actualBoundingBoxAscent; // from the middle of the letters to the line they stand on
    const f = /^(italic )?(\d+) ([\d.]+)px (.+)$/.exec(this.font) || [];
    const size = parseFloat(f[3]) || 10;
    let css = (f[4] || "Arial").split(",")[0].replace(/"/g, ""), weight = +f[2] || 400;
    if (/[\u0900-\u097f]/.test(s) && css !== "Poppins") { css = "Poppins"; weight = weight < 700 ? 500 : 800; } // the only one with Hindi letters, as in the editor
    this.op("text", line ? this.strokeStyle : this.fillStyle, { text: s, at: [x, base], width: wide.width, align: { center: "center", right: "right", end: "right" }[this.textAlign] || "left", font: { css, weight, italic: !!f[1], size, spacing: Math.round((parseFloat(this.letterSpacing) / size) * 1000) }, line });
  }
}

// ---------- from frames to layers ----------
const r2 = (v) => Math.round(v * 100) / 100, r4 = (v) => Math.round(v * 1e4) / 1e4;
const flat = (v) => (typeof v === "number" ? [v] : v.flat(3).map((n) => (typeof n === "boolean" ? +n : n)));
/** Fewest keys that stay within `off` of every frame. list: [[time, value], ...]. A value is a number or a (nested) list of numbers. */
function thin(list, off) {
  const nums = list.map(([, v]) => flat(v));
  if (nums.every((n) => n.length === nums[0].length && n.every((v, i) => Math.abs(v - nums[0][i]) <= off / 2))) return [list[0]];
  const keep = new Set([0, list.length - 1]), todo = [[0, list.length - 1]];
  while (todo.length) {
    const [a, b] = todo.pop();
    let worst = 0, at = -1;
    for (let i = a + 1; i < b; i++) {
      const k = (list[i][0] - list[a][0]) / (list[b][0] - list[a][0]);
      let d = 0;
      if (nums[i].length !== nums[a].length || nums[a].length !== nums[b].length) d = Infinity;
      else for (let n = 0; n < nums[i].length; n++) d = Math.max(d, Math.abs(nums[i][n] - (nums[a][n] + (nums[b][n] - nums[a][n]) * k)));
      if (d > worst) { worst = d; at = i; }
    }
    if (worst > off) { keep.add(at); todo.push([a, at], [at, b]); }
  }
  return [...keep].sort((a, b) => a - b).map((i) => list[i]);
}
/** Only the moments at which something that can't be blended changes. */
const steps = (list) => list.filter(([, v], i) => !i || JSON.stringify(v) !== JSON.stringify(list[i - 1][1]));

function parts(m) {
  const sx = Math.hypot(m[0], m[1]) || 1e-6, d = m[0] * m[3] - m[1] * m[2];
  return { scale: [sx, d / sx], turn: (Math.atan2(m[1], m[0]) * 180) / Math.PI };
}
const FONT_NAMES = { 400: "Regular", 500: "Medium", 700: "Bold", 800: "ExtraBold" };
const psName = (f) => `${f.css.replace(/ /g, "")}-${f.italic ? (f.weight === 400 ? "Italic" : `${FONT_NAMES[f.weight]}Italic`) : FONT_NAMES[f.weight] || "Regular"}`;

/** paint(ctx, t) is called for every frame from start to end. Gives the layers, the first at the back. */
export function record(paint, { W, H, fps, start, end, alpha = () => 1, sheet = false }) {
  const tracks = new Map(), order = [], shade = [], n = Math.max(1, Math.round((end - start) * fps));
  for (let f = 0; f < n; f++) {
    const t = start + f / fps, ctx = new Recorder(W, H);
    paint(ctx, t);
    const by = alpha(t) || 1;
    // an outline and its text, or the same text twice for a stronger glow, are one layer in After Effects
    const ops = [];
    for (const o of ctx.ops) {
      const l = ops.at(-1);
      if (o.kind === "text" && l?.kind === "text" && l.text === o.text && Math.hypot(l.at[0] - o.at[0], l.at[1] - o.at[1]) < 0.01 && l.m.every((v, i) => Math.abs(v - o.m[i]) < 1e-6)) {
        const line = l.line ? { ...l.line, color: l.line.color || l.color } : null;
        ops[ops.length - 1] = { ...o, key: l.key, line, shadow: o.shadow || l.shadow };
      } else ops.push(o);
    }
    let before = -1;
    for (const o of ops) {
      if (!tracks.has(o.key)) { tracks.set(o.key, []); order.splice(before + 1, 0, o.key); }
      before = order.indexOf(o.key);
      o.alpha = clamp(o.alpha / by);
      const own = sheet && o.clips[0]?.early ? o.clips.slice(1) : o.clips; // the first one belongs to the whole scene
      tracks.get(o.key).push([t, { ...o, clips: own }]);
    }
    if (sheet) shade.push([t, ops[0]?.clips[0]?.early ? ops[0].clips[0].subs[0] : null]);
  }
  const layers = order.map((key) => layer(tracks.get(key), fps, end)).filter(Boolean);
  return { layers, sheet: sheetOf(shade, W, H, start, fps) };
}
const packed = (s, m = [1, 0, 0, 1, 0, 0], c = [0, 0]) => s.p.map((q) => [...apply(m, [q[0], q[1]]), ...apply(m, [q[2], q[3]]), ...apply(m, [q[4], q[5]])].map((v, i) => r2(v - c[i % 2])));
function sheetOf(shade, W, H, start, fps) {
  const on = shade.filter(([, s]) => s);
  if (!on.length) return null;
  const pen = new Pen();
  pen.round(0, 0, W, H, 0);
  return thin([...on.map(([t, s]) => [r4(t), packed(s)]), [r4(on.at(-1)[0] + 1 / fps), packed(pen.subs[0])]], 0.6);
}

function layer(all, fps, end) {
  const list = all.filter(([, o]) => o.alpha > 0.004);
  if (!list.length) return null;
  const first = list[0][1], last = list.at(-1)[1], from = list[0][0], to = Math.min(end, list.at(-1)[0] + 1 / fps);
  const out = { kind: first.kind, in: r4(from), out: r4(to) }, T = (t) => r4(t);
  const same = (get, off) => thin(list.map(([t, o]) => [T(t), get(o)]), off);
  // the same angle can be written as 179 or -181: keep turning the same way
  let turn = null;
  const angles = list.map(([t, o]) => { let a = parts(o.m).turn; if (turn != null) a += Math.round((turn - a) / 360) * 360; turn = a; return [T(t), r2(a)]; });
  out.rotation = thin(angles, 0.05);
  out.opacity = same((o) => r2(o.alpha * 100), 0.6);
  const colours = steps(list.map(([t, o]) => [T(t), o.color.map(r4)]));

  let origin; // where the middle of the layer is, in the coordinates of its own drawing
  if (first.kind === "text") {
    origin = (o) => o.at;
    out.name = last.text;
    out.scale = same((o) => parts(o.m).scale.map((v) => r2(v * 100)), 0.15);
    const one = (o) => ({ text: o.text, font: psName(o.font), family: o.font.css, size: r2(o.font.size), spacing: o.font.spacing, align: o.align, color: o.color.map(r4), width: r2(o.width), line: o.line ? { width: r2(o.line.width), color: (o.line.color || o.color).map(r4) } : null });
    out.doc = steps(list.map(([t, o]) => [T(t), one(o)]));
  } else {
    // the shape without its movement: if that stays the same, only position, scale and rotation need keys
    const local = list.map(([, o]) => mapSubs(o.subs, invert(o.m) || [1, 0, 0, 1, 0, 0]));
    const mid = local.map((subs) => { const xs = subs.flatMap((s) => s.p.map((q) => q[0])), ys = subs.flatMap((s) => s.p.map((q) => q[1])); return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2]; });
    list.forEach(([, o], i) => { o.mid = mid[i]; });
    origin = (o) => o.mid;
    out.scale = same((o) => parts(o.m).scale.map((v) => r2(v * 100)), 0.15);
    const count = Math.max(...local.map((s) => s.length));
    out.paths = Array.from({ length: count }, (_, n) => {
      const keys = local.map((subs, i) => [T(list[i][0]), packed(subs[Math.min(n, subs.length - 1)], undefined, mid[i])]);
      return { closed: local[0][Math.min(n, local[0].length - 1)].closed, keys: thin(keys, 0.35) };
    });
    out.color = thin(colours.length > 1 ? list.map(([t, o]) => [T(t), o.color.map(r4)]) : colours, 0.01);
    out.line = first.line && { width: same((o) => r2(o.line.width), 0.05), cap: first.line.cap, join: first.line.join };
    out.name = first.line ? "Line" : "Shape";
  }
  out.position = same((o) => apply(o.m, origin(o)).map(r2), 0.3);
  const fade = list.filter(([, o]) => o.fade);
  if (fade.length) {
    const f = fade.at(-1)[1].fade, keys = (k) => thin(fade.map(([t, o]) => [T(t), o.fade[k].map(r2)]), 0.8);
    out.fade = { from: keys("from"), to: keys("to"), a: f.a.map(r4), b: f.b.map(r4) };
  }
  const lit = list.filter(([, o]) => o.shadow);
  if (lit.length) {
    const s = lit.reduce((a, [, o]) => (o.shadow.alpha > a.alpha ? o.shadow : a), lit[0][1].shadow), on = steps(list.map(([t, o]) => [T(t), o.shadow ? r2(o.shadow.alpha * 100) : 0]));
    out.shadow = { color: s.color.map(r4), alpha: on, blur: r2(s.blur), x: r2(s.x), y: r2(s.y) };
  }
  // what is cut off by another shape becomes a mask, in the coordinates of the layer
  const cuts = first.clips.length;
  if (cuts) out.masks = first.clips.map((_, n) => thin(list.map(([t, o]) => {
    const c = o.clips[Math.min(n, o.clips.length - 1)], back = invert(o.m) || [1, 0, 0, 1, 0, 0], at = origin(o);
    return [T(t), packed(mapSubs([c.subs[0]], back)[0], undefined, at)];
  }), 0.4));
  return out;
}

/** An icon's outline as cubic curves. */
export function svgPath(d) { const pen = new Pen(); svg(d, pen); return pen.subs; }
export { Recorder, thin, r2, r4, parts, apply };
