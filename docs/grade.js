// Colour grading. A grade is a row of nodes, as in a colour grading program: each one changes the picture that the one before it made,
// everywhere or only in a part of it (a range of colours, a window, the person). It is only numbers, so it can be saved and pasted like the other looks.
// What a node does to a colour is worked out here once for a cube of colours; the graphics card then looks every pixel up in that cube.

// ---------- ready looks ----------
const n = (...nodes) => nodes;
export const GRADES = { // the names start with "colour-" because the library keeps one list of names for all looks
  "colour-teal-orange": { label: "Teal and orange", nodes: n({ contrast: 1.12, boost: 0.15, lift: { r: -0.1, g: 0.02, b: 0.08 }, gain: { r: 0.08, g: 0.01, b: -0.09 }, hueSat: [[30, 0.2], [120, -0.45], [200, 0.25], [300, -0.3]], hueHue: [[30, 0], [110, 0.5], [230, -0.35], [320, 0]] }) },
  "colour-golden": { label: "Golden hour", nodes: n({ temp: 0.45, tint: 0.06, contrast: 1.05, highlights: -0.15, gamma: { r: 0.05, g: 0.01, b: -0.06 }, boost: 0.2 }), glow: 0.25 },
  "colour-clean": { label: "Clean and bright", nodes: n({ exposure: 0.25, contrast: 1.06, shadows: 0.25, highlights: -0.2, boost: 0.25, midDetail: 0.15 }) },
  "colour-cinema": { label: "Soft cinema", nodes: n({ saturation: 0.86, curve: [[0, 0.035], [0.25, 0.21], [0.5, 0.5], [0.75, 0.79], [1, 0.95]], low: { r: -0.03, g: 0.01, b: 0.05 }, high: { r: 0.06, g: 0.02, b: -0.06 } }), grain: 0.15, vignette: 0.2 },
  "colour-moody": { label: "Moody dark", nodes: n({ exposure: -0.35, contrast: 1.18, saturation: 0.72, shadows: -0.15, lift: { r: -0.03, g: 0, b: 0.04 }, hueLum: [[30, 0.1], [120, -0.5], [220, -0.2]] }), vignette: 0.4 },
  "colour-vintage": { label: "Old film", nodes: n({ temp: 0.18, saturation: 0.78, curve: [[0, 0.09], [0.3, 0.3], [0.7, 0.74], [1, 0.92]], curveB: [[0, 0.07], [0.5, 0.47], [1, 0.86]], curveR: [[0, 0.02], [0.5, 0.54], [1, 1]] }), grain: 0.4, vignette: 0.3 },
  "colour-faded": { label: "Faded", nodes: n({ contrast: 0.88, saturation: 0.7, curve: [[0, 0.12], [0.5, 0.53], [1, 0.94]], low: { r: 0, g: 0.02, b: 0.06 } }) },
  "colour-bleach": { label: "Bleach bypass", nodes: n({ contrast: 1.35, saturation: 0.38, highlights: 0.1, midDetail: 0.35 }), grain: 0.2 },
  "colour-mono": { label: "Black and white", nodes: n({ mixer: { mono: true, r: [0.45, 0.42, 0.13] }, contrast: 1.18, midDetail: 0.2 }), grain: 0.15 },
  "colour-night": { label: "Night blue", nodes: n({ exposure: -0.45, temp: -0.42, saturation: 0.75, contrast: 1.1, gamma: { r: -0.05, g: 0, b: 0.1 } }), vignette: 0.35 },
  "colour-miami": { label: "Pink and teal", nodes: n({ contrast: 1.08, boost: 0.35, low: { r: -0.08, g: 0.03, b: 0.12 }, high: { r: 0.12, g: -0.05, b: 0.05 }, hueHue: [[20, -0.2], [100, 0.7], [210, -0.4]] }), glow: 0.35 },
  "colour-neon": { label: "Neon city", nodes: n({ contrast: 1.2, saturation: 1.25, low: { r: 0.02, g: -0.05, b: 0.16 }, high: { r: 0.06, g: -0.02, b: 0.06 }, hueHue: [[50, -0.5], [130, 0.8], [230, 0.2]] }), glow: 0.5, vignette: 0.25 },
  "colour-pastel": { label: "Pastel", nodes: n({ exposure: 0.3, contrast: 0.82, saturation: 0.8, shadows: 0.35, tint: 0.06, high: { r: 0.03, g: 0, b: 0.03 } }) },
  "colour-forest": { label: "Deep green", nodes: n({ temp: 0.08, contrast: 1.1, hueHue: [[60, 0.3], [120, 0.35], [200, 0]], hueSat: [[60, -0.25], [120, -0.3], [230, -0.4]], hueLum: [[120, -0.45], [20, 0.1]], lift: { r: -0.03, g: 0.02, b: 0 } }) },
};

// ---------- what a node can hold, and what each setting is when it is left out ----------
export const ZONES = ["black", "dark", "shadow", "light", "highlight", "specular"];
const ZONE_AT = [0, 0.14, 0.32, 0.56, 0.8, 1];
export const SLIDERS = { // name: [label, from, to, untouched]
  exposure: ["Exposure", -3, 3, 0], temp: ["Temperature", -1, 1, 0], tint: ["Tint", -1, 1, 0], contrast: ["Contrast", 0, 2, 1], pivot: ["Pivot", 0.1, 0.9, 0.435],
  saturation: ["Saturation", 0, 2, 1], boost: ["Colour boost", -1, 1, 0], hue: ["Hue", -180, 180, 0], shadows: ["Shadows", -1, 1, 0], highlights: ["Highlights", -1, 1, 0],
  midDetail: ["Midtone detail", -1, 1, 0], sharpen: ["Sharpen", 0, 1, 0], blur: ["Blur", 0, 1, 0], denoise: ["Noise reduction", 0, 1, 0],
  lowRange: ["Shadows end at", 0.05, 0.6, 0.33], highRange: ["Highlights start at", 0.4, 0.95, 0.55],
};
export const FINISH = { vignette: ["Dark edges", -1, 1, 0], glow: ["Glow", 0, 1, 0], grain: ["Film grain", 0, 1, 0] };
export const val = (o, k) => o[k] ?? (SLIDERS[k] || FINISH[k])[3];

const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a || 1e-6)); return t * t * (3 - 2 * t); };
const luma = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
/** Hue in degrees, and how colourful (0 to 1). */
export function hueOf(r, g, b) {
  const hi = Math.max(r, g, b), d = hi - Math.min(r, g, b);
  if (d < 1e-6) return [0, 0];
  const h = hi === r ? (g - b) / d : hi === g ? 2 + (b - r) / d : 4 + (r - g) / d;
  return [(h * 60 + 360) % 360, d];
}
const apart = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };

/** A smooth line through points that never swings past them, as a function. round: the line closes in a circle of that length. */
export function curve(points, round = 0) {
  let p = [...points].sort((a, b) => a[0] - b[0]).filter((q, i, all) => !i || q[0] - all[i - 1][0] > 1e-4);
  if (round) {
    if (p.length > 1 && p[0][0] + round - p.at(-1)[0] < 1e-4) p.pop();
    p = [-1, 0, 1].flatMap((k) => p.map(([x, y]) => [x + k * round, y]));
  }
  if (p.length < 2) return () => p[0][1];
  const d = p.slice(1).map((q, i) => (q[1] - p[i][1]) / (q[0] - p[i][0]));
  const m = p.map((_, i) => (i === 0 ? d[0] : i === d.length ? d[i - 1] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i])));
  return (x) => {
    if (x <= p[0][0]) return p[0][1];
    if (x >= p.at(-1)[0]) return p.at(-1)[1];
    let i = 0;
    while (x > p[i + 1][0]) i++;
    const h = p[i + 1][0] - p[i][0], t = (x - p[i][0]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * p[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (3 * t2 - 2 * t3) * p[i + 1][1] + (t3 - t2) * h * m[i + 1];
  };
}
/** The same as a table, for speed. Returns null if there is nothing to do. */
function table(points, to = 1, round = 0) {
  if (!points?.length) return null;
  const f = curve(points, round), t = new Float32Array(1025);
  for (let i = 0; i <= 1024; i++) t[i] = f((i / 1024) * to);
  return (x) => { const q = clamp(x / to) * 1024, i = q | 0; return i >= 1024 ? t[1024] : t[i] + (t[i + 1] - t[i]) * (q - i); };
}

export const luts = new Map(); // id -> { name, size, data }: files that were opened; they stay until the page is closed
/** Read a .cube file. */
export function readCube(text, name) {
  let size = 0, lo = [0, 0, 0], hi = [1, 1, 1];
  const data = [];
  for (const line of text.split(/\r?\n/)) {
    const s = line.trim();
    if (/^LUT_1D_SIZE/i.test(s)) throw new Error("This LUT only holds curves (1D). Use a 3D .cube file.");
    if (/^LUT_3D_SIZE/i.test(s)) size = +s.split(/\s+/)[1];
    else if (/^DOMAIN_MIN/i.test(s)) lo = s.split(/\s+/).slice(1, 4).map(Number);
    else if (/^DOMAIN_MAX/i.test(s)) hi = s.split(/\s+/).slice(1, 4).map(Number);
    else if (/^[-+.\d]/.test(s)) { const v = s.split(/\s+/); data.push(+v[0], +v[1], +v[2]); }
  }
  if (!(size >= 2 && size <= 129) || data.length !== size ** 3 * 3 || !data.every(Number.isFinite)) throw new Error("This is not a complete .cube file.");
  return { name, size, lo, hi, data: new Float32Array(data) };
}
function sampleCube({ size, lo, hi, data }, c) {
  const at = c.map((v, i) => clamp((v - lo[i]) / (hi[i] - lo[i] || 1)) * (size - 1)), f = at.map((v) => Math.min(size - 2, Math.floor(v))), k = at.map((v, i) => v - f[i]), out = [0, 0, 0];
  for (let q = 0; q < 8; q++) {
    const a = q & 1, b = (q >> 1) & 1, d = q >> 2, w = (a ? k[0] : 1 - k[0]) * (b ? k[1] : 1 - k[1]) * (d ? k[2] : 1 - k[2]);
    if (!w) continue;
    const i = (f[0] + a + (f[1] + b) * size + (f[2] + d) * size * size) * 3;
    for (let j = 0; j < 3; j++) out[j] += w * data[i + j];
  }
  return out;
}

const wheel = (w) => (w ? ["r", "g", "b"].map((k) => (w[k] || 0) + (w.y || 0)) : null);
/** What a node does to one colour. Returns a function (r, g, b) -> [r, g, b, how much of the node applies]. */
export function colourOf(node) {
  const v = (k) => val(node, k), lift = wheel(node.lift), gamma = wheel(node.gamma), gain = wheel(node.gain), offset = wheel(node.offset), low = wheel(node.low), mid = wheel(node.mid), high = wheel(node.high);
  const ev = 2 ** (v("exposure") / 2.2), temp = v("temp"), tint = v("tint"), white = [ev * (1 + 0.28 * temp + 0.07 * tint), ev * (1 - 0.14 * tint), ev * (1 - 0.28 * temp + 0.07 * tint)];
  const contrast = v("contrast"), pivot = v("pivot"), shadows = v("shadows"), highlights = v("highlights"), sat = v("saturation"), boost = v("boost"), turn = v("hue"), lr = v("lowRange"), hr = Math.max(v("highRange"), lr + 0.05);
  const zones = node.zones && ZONES.map((z) => node.zones[z] || {}), mix = node.mixer;
  const all = table(node.curve), each = [table(node.curveR), table(node.curveG), table(node.curveB)];
  const hh = table(node.hueHue, 360, 360), hs = table(node.hueSat, 360, 360), hl = table(node.hueLum, 360, 360), ls = table(node.lumSat), ss = table(node.satSat);
  const warp = node.warp?.length ? node.warp : null, lut = node.lut && luts.get(node.lut), q = node.qualifier;
  return (r0, g0, b0) => {
    let c = [r0 * white[0], g0 * white[1], b0 * white[2]];
    for (let i = 0; i < 3; i++) {
      let x = c[i];
      if (offset) x += offset[i] * 0.4;
      if (gain) x *= 1 + gain[i] * (gain[i] > 0 ? 1.2 : 0.9);
      if (lift) x += lift[i] * 0.4 * (1 - x);
      if (gamma) x = x > 0 ? x ** (2 ** (-1.4 * gamma[i])) : x;
      c[i] = (x - pivot) * contrast + pivot;
    }
    let L = clamp(luma(...c));
    if (shadows || highlights) {
      const to = clamp(L + shadows * 1.5 * L * (1 - L) ** 3 + highlights * 1.5 * L ** 3 * (1 - L) + highlights * 0.12 * L ** 6), k = L > 0.001 ? to / L : 1;
      c = c.map((x) => x * k);
      L = to;
    }
    if (low || mid || high) {
      const a = 1 - smooth(lr * 0.35, lr * 1.35, L), b = smooth(hr - (1 - hr) * 0.35, hr + (1 - hr) * 0.65, L), m = Math.max(0, 1 - a - b);
      for (let i = 0; i < 3; i++) c[i] += 0.4 * ((low ? low[i] * a : 0) + (mid ? mid[i] * m : 0) + (high ? high[i] * b : 0));
    }
    let k = 1;
    if (zones) {
      L = clamp(luma(...c));
      let i = 0;
      while (i < 4 && L > ZONE_AT[i + 1]) i++;
      const t = smooth(ZONE_AT[i], ZONE_AT[i + 1], L), at = (name, d) => (zones[i][name] ?? d) * (1 - t) + (zones[i + 1][name] ?? d) * t, m = 2 ** (at("exposure", 0) / 2.2);
      c = c.map((x, j) => x * m + 0.3 * at("rgb"[j], 0));
      k *= at("saturation", 1);
    }
    if (mix) {
      const rows = [mix.r || [1, 0, 0], mix.g || [0, 1, 0], mix.b || [0, 0, 1]], of = (o) => o[0] * c[0] + o[1] * c[1] + o[2] * c[2];
      if (mix.mono) { const g = of(mix.r || [0.2126, 0.7152, 0.0722]); c = [g, g, g]; } else c = rows.map(of);
    }
    for (let i = 0; i < 3; i++) {
      if (each[i]) c[i] = each[i](c[i]);
      if (all) c[i] = all(c[i]);
    }
    // everything about hue and saturation: turn and stretch the colour around grey, and keep its brightness
    const [h, s] = hueOf(clamp(c[0]), clamp(c[1]), clamp(c[2])), some = smooth(0, 0.12, s);
    let deg = turn, up = 0;
    L = luma(...c);
    k *= sat;
    if (boost) k *= 1 + boost * (1 - s) ** 1.5;
    if (hh) deg += hh(h) * 60;
    if (hs) k *= Math.max(0, 1 + hs(h));
    if (hl) up += hl(h) * 0.5 * s;
    if (ls) k *= Math.max(0, 1 + ls(clamp(L)));
    if (ss) k *= Math.max(0, 1 + ss(s));
    if (warp) {
      let w = 0, dh = 0, ds = 0;
      for (const p of warp) {
        const near = Math.exp(-((apart(h, p.hue) / 32) ** 2) - ((s - p.sat) / 0.28) ** 2);
        let d = p.toHue - p.hue;
        d = ((d + 540) % 360) - 180;
        w += near; dh += near * d; ds += near * (p.toSat - p.sat);
      }
      const all = Math.max(1, w); // handles close together share a colour
      deg += (dh / all) * some;
      k *= Math.max(0, 1 + ds / all / Math.max(0.08, s));
    }
    let U = (c[2] - L) / 1.8556, V = (c[0] - L) / 1.5748;
    if (deg || k !== 1) {
      const a = (deg * Math.PI) / 180, x = Math.cos(a) * k, y = Math.sin(a) * k;
      [U, V] = [U * x - V * y, U * y + V * x];
      const r = L + V * 1.5748, b = L + U * 1.8556;
      c = [r, (L - 0.2126 * r - 0.0722 * b) / 0.7152, b];
    }
    if (up) c = c.map((x) => x + up);
    c = c.map((x) => clamp(x));
    if (lut) { const o = sampleCube(lut, c), m = node.lutMix ?? 1; c = c.map((x, i) => clamp(x + (o[i] - x) * m)); }
    return [c[0], c[1], c[2], q ? key(q, r0, g0, b0) : 1];
  };
}
/** How well a colour fits the qualifier, 0 to 1. */
export function key(q, r, g, b) {
  const [h, s] = hueOf(r, g, b), L = luma(r, g, b), soft = q.soft ?? 0.15;
  let k = 1;
  if (q.hue) k *= (1 - smooth(q.width ?? 25, (q.width ?? 25) + 5 + soft * 60, apart(h, q.hue[0]))) * smooth(0.01, 0.07, s);
  for (const [range, v] of [[q.sat, s], [q.lum, L]]) if (range) k *= smooth(range[0] - soft * 0.5 - 0.01, range[0], v) * (1 - smooth(range[1], range[1] + soft * 0.5 + 0.01, v));
  return q.invert ? 1 - k : k;
}

const SIZE = 33;
function bake(node) {
  const f = colourOf(node), out = new Float32Array(SIZE ** 3 * 4), e = SIZE - 1;
  for (let b = 0, i = 0; b < SIZE; b++) for (let g = 0; g < SIZE; g++) for (let r = 0; r < SIZE; r++, i += 4) out.set(f(r / e, g / e, b / e), i);
  return out;
}
export const isActive = (g) => !!g && !g.off && (g.nodes.some((o) => !o.off) || Object.keys(FINISH).some((k) => g[k])) && g.strength !== 0;
export const usesPerson = (g) => isActive(g) && g.nodes.some((o) => o.person && !o.off);
const partial = (o) => o.window || o.person;

/** The grade as a .cube file for other programs. Only what works on a whole picture fits in: { text, left: [what does not] }. */
export function toCube(g, name) {
  const left = new Set(), fs = [];
  for (const o of g.nodes) {
    if (o.off) continue;
    if (partial(o)) { left.add("nodes with a window or a person mask"); continue; }
    if (["midDetail", "sharpen", "blur", "denoise"].some((k) => o[k])) left.add("sharpness and detail");
    fs.push(colourOf(o));
  }
  if (Object.keys(FINISH).some((k) => g[k])) left.add("dark edges, glow and grain");
  const e = SIZE - 1, much = g.strength ?? 1, rows = [`TITLE "${name.replace(/["\r\n]/g, "")}"`, `LUT_3D_SIZE ${SIZE}`];
  for (let b = 0; b < SIZE; b++) for (let y = 0; y < SIZE; y++) for (let r = 0; r < SIZE; r++) {
    const from = [r / e, y / e, b / e];
    let c = from;
    for (const f of fs) { const o = f(...c); c = c.map((x, i) => x + (o[i] - x) * o[3]); }
    rows.push(c.map((x, i) => clamp(from[i] + (x - from[i]) * much).toFixed(6)).join(" "));
  }
  return { text: `${rows.join("\n")}\n`, left: [...left] };
}

// ---------- matching ----------
/** The colours of a picture as sorted values, per channel. */
export function measure(canvas) {
  const c = document.createElement("canvas"), k = 160 / Math.max(canvas.width, canvas.height);
  c.width = Math.max(1, Math.round(canvas.width * k));
  c.height = Math.max(1, Math.round(canvas.height * k));
  const g = c.getContext("2d");
  g.drawImage(canvas, 0, 0, c.width, c.height);
  const { data } = g.getImageData(0, 0, c.width, c.height), out = [[], [], []];
  for (let i = 0; i < data.length; i += 4) for (let j = 0; j < 3; j++) out[j].push(data[i + j] / 255);
  return Object.assign(out.map((l) => Float32Array.from(l).sort()), { pixels: out });
}
const at = (sorted, q) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];
const three = ([curveR, curveG, curveB]) => ({ curveR, curveG, curveB });
function line(from, to) {
  const p = [];
  from.forEach((x, i) => { if (!p.length || (x - p.at(-1)[0] > 0.04 && to[i] >= p.at(-1)[1])) p.push([x, to[i]]); });
  if (p[0][0] > 0.04) p.unshift([0, Math.max(0, p[0][1] - p[0][0])]);
  if (p.at(-1)[0] < 0.96) p.push([1, Math.min(1, p.at(-1)[1] + 1 - p.at(-1)[0])]);
  return p.map((q) => q.map((v) => +clamp(v).toFixed(3)));
}
/** A node that gives a picture the colours of another one. */
export function matchTo(own, wanted) {
  const qs = [0.01, 0.2, 0.5, 0.8, 0.99];
  const o = three([0, 1, 2].map((j) => line(qs.map((q) => at(own[j], q)), qs.map((q) => at(wanted[j], q))))), f = colourOf(o);
  const strong = ({ pixels: [r, g, b] }, to = (...c) => c) => { let sum = 0; for (let i = 0; i < r.length; i += 5) sum += hueOf(...to(r[i], g[i], b[i]))[1]; return sum / (r.length / 5); };
  return { ...o, saturation: +clamp(strong(wanted) / Math.max(0.01, strong(own, f)), 0, 1.5).toFixed(2) };
}
/** A node that takes away a colour cast and uses the whole range from black to white. */
export function balance(own) {
  const lo = own.map((l) => at(l, 0.005)), hi = own.map((l) => at(l, 0.995)), top = Math.max(...hi), floor = Math.min(...lo), mid = own.map((l) => at(l, 0.5)), grey = (mid[0] + mid[1] + mid[2]) / 3;
  const whole = (x) => clamp((x - floor) / Math.max(0.35, top - floor)) * 0.96 + 0.015; // a dull picture is not pulled apart all the way
  return three([0, 1, 2].map((j) => line([lo[j], mid[j], hi[j]], [whole(lo[j] * 0.4 + floor * 0.6), whole(mid[j] + (grey - mid[j]) * 0.3), whole(hi[j] * 0.4 + top * 0.6)])));
}

// ---------- drawing ----------
const VERTEX = `#version 300 es
in vec2 p; out vec2 uv; void main() { uv = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }`;
const HEAD = `#version 300 es
precision highp float; precision highp sampler3D;
in vec2 uv; out vec4 o; uniform sampler2D src; uniform vec2 size;
vec3 soft(sampler2D s, float r) { // a wide blur from the smaller copies of the picture
  float l = max(0., log2(r)); vec2 d = r / size; vec3 c = textureLod(s, uv, l).rgb * 2.;
  for (int i = 0; i < 8; i++) { float a = float(i) * .7854 + .4; c += textureLod(s, uv + vec2(cos(a), sin(a)) * d * (i % 2 == 0 ? 1. : 1.8), l).rgb; }
  return c / 10.;
}`;
const NODE = `${HEAD}
uniform sampler3D lut; uniform sampler2D person; uniform int who, shape; uniform vec4 box; uniform vec2 turn; uniform float edge, inside, mid, sharp, blur, noise; uniform bool show;
void main() {
  vec3 from = texture(src, uv).rgb, c = from; vec2 t = 1. / size; float side = min(size.x, size.y);
  if (noise > 0.) {
    vec3 sum = c; float n = 1.;
    for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) { if (x == 0 && y == 0) continue; vec3 q = texture(src, uv + vec2(x, y) * t * side / 720.).rgb, d = q - from; float w = exp(-dot(d, d) / (.0004 + noise * noise * .02)); sum += q * w; n += w; }
    c = mix(c, sum / n, min(1., noise * 2.));
  }
  if (sharp > 0.) { vec2 e = t * side / 900.; vec3 b = (texture(src, uv + vec2(e.x, 0.)).rgb + texture(src, uv - vec2(e.x, 0.)).rgb + texture(src, uv + vec2(0., e.y)).rgb + texture(src, uv - vec2(0., e.y)).rgb) / 4.; c += (from - b) * sharp * 2.5; }
  if (mid != 0.) { vec3 w = vec3(.2126, .7152, .0722); float l = dot(c, w); c += (l - dot(soft(src, side * .02), w)) * mid * 1.1 * smoothstep(0., .3, l) * (1. - smoothstep(.7, 1., l)); }
  if (blur > 0.) c = mix(c, soft(src, 1. + side * .03 * blur), min(1., blur * 8.));
  c = clamp(c, 0., 1.);
  vec4 g = texture(lut, (c * ${SIZE - 1}. + .5) / ${SIZE}.);
  float m = g.a;
  if (shape > 0) {
    vec2 d = (vec2(uv.x, 1. - uv.y) - box.xy) * size / side; d = vec2(d.x * turn.x + d.y * turn.y, d.y * turn.x - d.x * turn.y);
    float f = .004 + edge * .5, k;
    if (shape == 1) { float r = length(d / box.zw); k = 1. - smoothstep(1. - f, 1. + f, r); }
    else if (shape == 2) { vec2 q = abs(d) - box.zw; float r = length(max(q, 0.)) + min(max(q.x, q.y), 0.); k = 1. - smoothstep(-f * .5, f * .5, r); }
    else k = 1. - smoothstep(-f, f, d.y);
    m *= inside > 0. ? k : 1. - k;
  }
  if (who > 0) { float k = smoothstep(.3, .75, texture(person, vec2(uv.x, 1. - uv.y)).r); m *= who == 1 ? k : 1. - k; }
  vec3 done = mix(from, g.rgb, m);
  o = vec4(show ? mix(vec3(.35), from, m) : done, 1.);
}`;
const LAST = `${HEAD}
uniform sampler2D before; uniform float much, vignette, glow, grain, seed, split;
float rand(vec2 q) { q = fract(q * vec2(443.897, 441.423)); q += dot(q, q.yx + 19.19 + seed); return fract((q.x + q.y) * q.x); }
void main() {
  vec3 c = texture(src, uv).rgb, was = texture(before, uv).rgb; float side = min(size.x, size.y);
  if (glow > 0.) { vec3 b = soft(src, side * .035) * .6 + soft(src, side * .1) * .4; b *= smoothstep(.35, .95, max(b.r, max(b.g, b.b))); c = 1. - (1. - c) * (1. - b * glow * .7); }
  if (vignette != 0.) { float r = length((uv - .5) * vec2(1., 1.)) * 1.414; float k = smoothstep(.35, 1.05, r); c = vignette > 0. ? c * (1. - k * vignette * .85) : mix(c, vec3(1.), k * -vignette * .7); }
  if (grain > 0.) { vec2 q = floor(uv * size / max(1., side / 900.)); float l = dot(c, vec3(.2126, .7152, .0722)); c += (rand(q * .0137 + 1.) + rand(q * .0171 + 7.) - 1.) * grain * .22 * (1. - .6 * l); }
  c = mix(was, c, much);
  if (split >= 0.) { c = uv.x < split ? was : c; if (abs(uv.x - split) * size.x < side * .002) c = vec3(1.); }
  o = vec4(clamp(c, 0., 1.), 1.);
}`;

/** A place to grade pictures on the graphics card. Throws if the browser can't. */
export function createGrader() {
  const canvas = document.createElement("canvas"), gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, powerPreference: "high-performance" });
  if (!gl) throw new Error("This browser can't use the graphics card (WebGL 2), so colour grading is off.");
  const fine = !!gl.getExtension("EXT_color_buffer_float"); // more steps between the nodes, against stripes in skies
  const build = (code) => {
    const p = gl.createProgram();
    for (const [type, text] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, code]]) { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(p, s); }
    gl.bindAttribLocation(p, 0, "p");
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(`Colour grading can't start: ${gl.getAttachedShaders(p).map((s) => gl.getShaderInfoLog(s)).join(" ")}`);
    const names = new Map();
    return { p, at: (k) => names.get(k) ?? names.set(k, gl.getUniformLocation(p, k)).get(k) };
  };
  const node = build(NODE), last = build(LAST);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const texture = (kind = gl.TEXTURE_2D) => {
    const t = gl.createTexture();
    gl.bindTexture(kind, t);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) if (k !== gl.TEXTURE_WRAP_R || kind === gl.TEXTURE_3D) gl.texParameteri(kind, k, gl.CLAMP_TO_EDGE);
    gl.texParameteri(kind, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(kind, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    return t;
  };
  const source = texture(), mask = texture(), steps = [0, 1].map(() => ({ tex: texture(), fb: gl.createFramebuffer() }));
  let W = 0, H = 0;
  const cubes = new Map(); // settings of a node -> its cube of colours; the last ones used are kept
  const COLOURLESS = ["window", "track", "person", "off", "midDetail", "sharpen", "blur", "denoise"];
  function cube(o) {
    const id = JSON.stringify(o, (k, v) => (COLOURLESS.includes(k) ? undefined : v));
    let t = cubes.get(id);
    if (t) { cubes.delete(id); cubes.set(id, t); return t; }
    t = texture(gl.TEXTURE_3D);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA16F, SIZE, SIZE, SIZE, 0, gl.RGBA, gl.FLOAT, bake(o));
    cubes.set(id, t);
    if (cubes.size > 24) { const [old, tex] = cubes.entries().next().value; gl.deleteTexture(tex); cubes.delete(old); }
    return t;
  }
  function resize(w, h) {
    if (W === w && H === h) return;
    canvas.width = W = w;
    canvas.height = H = h;
    for (const { tex, fb } of steps) {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, fine ? gl.RGBA16F : gl.RGBA8, w, h, 0, gl.RGBA, fine ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    }
  }
  const bind = (unit, tex, kind = gl.TEXTURE_2D) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(kind, tex); };
  const small = (yes) => { if (yes) gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, yes ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); };

  /**
   * Returns a canvas with the graded picture; use it before the next call.
   * person: { data, w, h } from 0 to 1, or null. place(window, node): where a window is now. show: the number of a node whose part should be seen.
   * split: 0 to 1, the picture as it was on the left of it. seed: changes the grain. upto: only this many nodes.
   */
  function draw(img, g, { person = null, place = (w) => w, show = -1, split = -1, seed = 0, upto = Infinity } = {}) {
    resize(img.width, img.height);
    gl.viewport(0, 0, W, H);
    bind(0, source);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, img);
    let from = source, turn = 0;
    const list = g.nodes.slice(0, show >= 0 ? show + 1 : upto).filter((o, i) => i === show || (!o.off && (!o.person || person)));
    if (person && list.some((o) => o.person)) {
      bind(2, mask);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, person.w, person.h, 0, gl.RED, gl.UNSIGNED_BYTE, Uint8Array.from(person.data, (v) => v * 255));
    }
    gl.useProgram(node.p);
    const put = (p, k, ...v) => gl[`uniform${v.length}f`](p.at(k), ...v), int = (p, k, v) => gl.uniform1i(p.at(k), v);
    list.forEach((o) => {
      const lut = cube(o), w = o.window && place(o.window, o);
      bind(0, from);
      small(o.midDetail || o.blur);
      bind(1, lut, gl.TEXTURE_3D);
      int(node, "src", 0); int(node, "lut", 1); int(node, "person", 2);
      put(node, "size", W, H);
      int(node, "who", !person || !o.person ? 0 : o.person === "in" ? 1 : 2);
      int(node, "shape", w ? { circle: 1, box: 2, gradient: 3 }[w.shape] : 0);
      if (w) {
        const a = (w.rotate * Math.PI) / 180;
        put(node, "box", w.x, w.y, w.w / 2, w.h / 2);
        put(node, "turn", Math.cos(a), Math.sin(a));
        put(node, "edge", w.soft);
        put(node, "inside", w.invert ? 0 : 1);
      }
      put(node, "mid", o.midDetail || 0); put(node, "sharp", o.sharpen || 0); put(node, "blur", o.blur || 0); put(node, "noise", o.denoise || 0);
      int(node, "show", show >= 0 && o === g.nodes[show] ? 1 : 0);
      const to = steps[turn++ % 2];
      gl.bindFramebuffer(gl.FRAMEBUFFER, to.fb);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      from = to.tex;
    });
    const plain = show >= 0 || upto < Infinity, f = (k) => (plain ? 0 : g[k] || 0);
    gl.useProgram(last.p);
    bind(0, from);
    small(f("glow") > 0);
    bind(1, source);
    if (from !== source) small(false);
    int(last, "src", 0); int(last, "before", 1);
    put(last, "size", W, H);
    put(last, "much", plain ? 1 : g.strength ?? 1);
    put(last, "vignette", f("vignette")); put(last, "glow", f("glow")); put(last, "grain", f("grain"));
    put(last, "seed", (seed * 7.13) % 5); put(last, "split", plain ? -1 : split);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return canvas;
  }
  return { draw, lost: () => gl.isContextLost() };
}

const shared = {};
/** One grader for the video and one for small pictures, made when first needed. Null if the browser can't. */
export function grader(name = "small") {
  if (shared[name]?.lost()) shared[name] = undefined;
  if (shared[name] === undefined) try { shared[name] = createGrader(); } catch (err) { console.error(err); shared[name] = null; }
  return shared[name];
}
