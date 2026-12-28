// Colour grading. A grade is made of nodes, as in a colour grading program: each one changes the picture that it gets from another one (nodes.js),
// everywhere or only in a part of it (a range of colours, windows, the person). It is only numbers, so it can be saved and pasted like the other looks.
// What a node does to a colour is worked out here once for a cube of colours; the graphics card then looks every pixel up in that cube.

import { MODES, KEYS, SOURCE, WINDOWS, base, inputs, order, wire } from "./nodes.js?v=28";
import { EFFECTS, argsOf, argOf, codeOf } from "./gradefx.js?v=28";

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
/** Colours that can be changed one by one, and where they lie on the colour circle. */
export const SLICES = { red: 0, skin: 25, yellow: 55, green: 120, cyan: 180, blue: 225, magenta: 300 };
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

// ---------- video that was filmed flat (log) ----------
const mul = (a, b) => a.map((row) => b[0].map((_, j) => row.reduce((sum, v, k) => sum + v * b[k][j], 0)));
function inverse([[a, b, c], [d, e, f], [g, h, i]]) {
  const A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, D = a * A + b * B + c * C;
  return [[A, c * h - b * i, b * f - c * e], [B, a * i - c * g, c * d - a * f], [C, b * g - a * h, a * e - b * d]].map((row) => row.map((v) => v / D));
}
/** From red, green and blue of a camera to XYZ. p: x and y of its red, green and blue; white is always D65. */
function toXYZ(p) {
  const m = [0, 1, 2].map((row) => [0, 2, 4].map((j) => { const x = p[j], y = p[j + 1]; return [x / y, 1, (1 - x - y) / y][row]; }));
  const white = [0.3127 / 0.329, 1, (1 - 0.3127 - 0.329) / 0.329], k = inverse(m).map((row) => row.reduce((sum, v, i) => sum + v * white[i], 0));
  return m.map((row) => row.map((v, i) => v * k[i]));
}
const FROM_XYZ = inverse(toXYZ([0.64, 0.33, 0.3, 0.6, 0.15, 0.06]));
/** name: [label, from the value in the file to light (0.18 is middle grey), the colours of the camera]. The formulas are the ones the makers publish. */
export const LOGS = {
  slog3: ["Sony S-Log3 (S-Gamut3.Cine)", (v) => (v >= 171.2102946929 / 1023 ? 10 ** ((v * 1023 - 420) / 261.5) * 0.19 - 0.01 : ((v * 1023 - 95) * 0.01125) / (171.2102946929 - 95)), [0.766, 0.275, 0.225, 0.8, 0.089, -0.087]],
  clog3: ["Canon C-Log3 (Cinema Gamut)", (v) => 0.9 * (v < 0.097465473 ? -(10 ** ((0.12783901 - v) / 0.36726845) - 1) / 14.98325 : v <= 0.15277891 ? (v - 0.12512219) / 1.9754798 : (10 ** ((v - 0.12240537) / 0.36726845) - 1) / 14.98325), [0.74, 0.27, 0.17, 1.14, 0.08, -0.1]],
  vlog: ["Panasonic V-Log (V-Gamut)", (v) => (v < 0.181 ? (v - 0.125) / 5.6 : 10 ** ((v - 0.598206) / 0.241514) - 0.00873), [0.73, 0.28, 0.165, 0.84, 0.1, -0.03]],
  logc3: ["ARRI LogC3 (Wide Gamut 3)", (v) => (v > 5.367655 * 0.010591 + 0.092809 ? (10 ** ((v - 0.385537) / 0.24719) - 0.052272) / 5.555556 : (v - 0.092809) / 5.367655), [0.684, 0.313, 0.221, 0.848, 0.0861, -0.102]],
  dlog: ["DJI D-Log (D-Gamut)", (v) => (v <= 0.14 ? (v - 0.0929) / 6.025 : (10 ** (3.89616 * v - 2.27752) - 0.0108) / 0.9892), [0.71, 0.31, 0.21, 0.88, 0.09, -0.08]],
  hlg: ["HLG (iPhone and others, BT.2020)", (v) => 3.5 * (v <= 0.5 ? (v * v) / 3 : (Math.exp((v - 0.55991073) / 0.17883277) + 0.28466892) / 12), [0.708, 0.292, 0.17, 0.797, 0.131, 0.046]],
};
/** Light to what a normal screen shows; very bright parts are pressed together instead of cut off. */
const screen = (x) => { x = Math.max(0, x); return (x <= 0.6 ? x : 0.6 + 0.4 * (1 - Math.exp(-(x - 0.6) / 0.64))) ** (1 / 2.4); };
function flat(name) {
  const [, light, colours] = LOGS[name], m = mul(FROM_XYZ, toXYZ(colours));
  return (r, g, b) => { const c = [light(r), light(g), light(b)]; return m.map((row) => screen(row[0] * c[0] + row[1] * c[1] + row[2] * c[2])); };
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
  const warp = node.warp?.length ? node.warp : null, lut = node.lut && luts.get(node.lut), q = node.qualifier, slices = node.slices && Object.entries(SLICES).map(([k, h]) => [h, node.slices[k] || {}]), unlog = node.log && flat(node.log), only = node.only;
  return (r0, g0, b0) => {
    const own = [r0, g0, b0];
    if (unlog) [r0, g0, b0] = unlog(r0, g0, b0);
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
    if (slices) {
      let i = slices.length - 1;
      while (slices[i][0] > h) i--;
      const [a, p] = slices[i], [b, n] = slices[(i + 1) % slices.length], t = smooth(0, 1, (h - a) / ((b - a + 360) % 360)), at = (name) => (p[name] || 0) * (1 - t) + (n[name] || 0) * t;
      deg += at("hue") * 30;
      k *= 1 + at("sat");
      up -= at("dense") * 0.4 * s;
    }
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
    if (only === "light" || only === "colour") { // the brightness of one and the colour of the other
      const [a, b] = only === "light" ? [own, c] : [c, own], d = luma(...b) - luma(...a);
      c = a.map((x) => clamp(x + d));
    } else if (only) c = own.map((x, i) => (only === "rgb"[i] ? c[i] : x));
    return [c[0], c[1], c[2], q ? key(q, ...own) : 1];
  };
}
/** How well a colour fits the qualifier, 0 to 1. */
export function key(q, r, g, b) {
  const [h, s] = hueOf(r, g, b), L = luma(r, g, b), soft = q.soft ?? 0.15;
  let k = 1;
  if (q.hue) k *= (1 - smooth(q.width ?? 25, (q.width ?? 25) + 5 + soft * 60, apart(h, q.hue[0]))) * smooth(0.01, 0.07, s);
  for (const [range, v] of [[q.sat, s], [q.lum, L]]) if (range) k *= smooth(range[0] - soft * 0.5 - 0.01, range[0], v) * (1 - smooth(range[1], range[1] + soft * 0.5 + 0.01, v));
  if (q.clean || q.fill) k = clamp((k - (q.clean || 0) * 0.6) / Math.max(0.05, 1 - (q.clean || 0) * 0.6 - (q.fill || 0) * 0.6));
  return q.invert ? 1 - k : k;
}
/** Has a node a mask, that is, does it change only a part of the picture? */
export const masked = (o) => !!(o.windows?.length || o.window || o.qualifier || o.person || o.keyFrom);

const SIZE = 33;
const COLOURS = ["exposure", "temp", "tint", "contrast", "pivot", "saturation", "boost", "hue", "shadows", "highlights", "lowRange", "highRange", "lift", "gamma", "gain", "offset", "low", "mid", "high", "zones", "curve", "curveR", "curveG", "curveB", "hueHue", "hueSat", "hueLum", "lumSat", "satSat", "warp", "mixer", "slices", "lut", "lutMix", "log", "only", "qualifier"];
const colourId = (o) => JSON.stringify(COLOURS.map((k) => (k === "qualifier" && o[k] ? { ...o[k], blur: undefined, grow: undefined } : o[k])));
const baked = new Map(); // the last cubes, for the video and the small pictures together
function bakedOf(o, id) {
  const got = baked.get(id) || bake(o);
  baked.delete(id);
  baked.set(id, got);
  if (baked.size > 40) baked.delete(baked.keys().next().value);
  return got;
}
function bake(node) {
  const f = colourOf(node), out = new Float32Array(SIZE ** 3 * 4), e = SIZE - 1;
  for (let b = 0, i = 0; b < SIZE; b++) for (let g = 0; g < SIZE; g++) for (let r = 0; r < SIZE; r++, i += 4) out.set(f(r / e, g / e, b / e), i);
  return out;
}
const does = (o) => !o.off && !o.type;
export const isActive = (g) => !!g && !g.off && (g.nodes.some(does) || Object.keys(FINISH).some((k) => g[k])) && g.strength !== 0;
export const usesPerson = (g) => isActive(g) && g.nodes.some((o) => o.person && !o.off);

const mixRGB = { // how a layer mixer puts a picture b over a picture a; the same as in the shader
  normal: (a, b) => b, add: (a, b) => a + b, screen: (a, b) => 1 - (1 - a) * (1 - b), multiply: (a, b) => a * b, overlay: (a, b) => (a < 0.5 ? 2 * a * b : 1 - 2 * (1 - a) * (1 - b)),
  soft: (a, b) => (1 - 2 * b) * a * a + 2 * b * a, darken: Math.min, lighten: Math.max, difference: (a, b) => Math.abs(a - b),
};
function layer(mode, a, b) {
  if (mode === "colour" || mode === "light") { const [x, y] = mode === "light" ? [a, b] : [b, a], d = luma(...y) - luma(...x); return x.map((v) => clamp(v + d)); }
  return a.map((v, i) => clamp((mixRGB[mode] || mixRGB.normal)(v, b[i])));
}
/** The grade as a .cube file for other programs. Only what works on a whole picture fits in: { text, left: [what does not] }. */
export function toCube(g, name) {
  const left = new Set(), { all, out } = wire(g), list = order(all, out), fs = new Map();
  for (const o of list) {
    if (o.type || o.off) continue;
    if (o.windows || o.person || o.keyFrom) { left.add("nodes with a window, a person mask or a mask from another node"); continue; }
    if (["midDetail", "sharpen", "blur", "denoise"].some((k) => o[k])) left.add("sharpness and detail");
    if (o.fx?.some((x) => !x.off)) left.add("effects");
    fs.set(o.id, colourOf(o));
  }
  if (Object.keys(FINISH).some((k) => g[k])) left.add("dark edges, glow and grain");
  const e = SIZE - 1, much = g.strength ?? 1, rows = [`TITLE "${name.replace(/["\r\n]/g, "")}"`, `LUT_3D_SIZE ${SIZE}`];
  const run = (from) => {
    const got = new Map([[SOURCE, { c: from, m: 1 }]]), of = (id) => got.get(id);
    for (const o of list) {
      if (o.type === "key") got.set(o.id, { c: from, m: 1 });
      else if (o.type === "parallel") { const b = of(base(all, o)).c; got.set(o.id, { c: b.map((v, i) => clamp(v + o.from.reduce((sum, id) => sum + of(id).c[i] - v, 0))), m: 1 }); }
      else if (o.type) {
        const [first, ...rest] = o.from.map(of);
        got.set(o.id, { c: rest.reduce((a, b) => (b.skip ? a : layer(o.mode, a, b.full || b.c).map((v, i) => a[i] + (v - a[i]) * b.m)), first?.c || from), m: 1 });
      } else {
        const f = fs.get(o.id), a = of(o.from).c;
        if (!f) { got.set(o.id, { ...of(o.from), skip: true }); continue; }
        const r = f(...a), m = r[3] * (o.amount ?? 1), full = r.slice(0, 3);
        got.set(o.id, { c: a.map((v, i) => v + (full[i] - v) * m), full, m });
      }
    }
    return of(out).c;
  };
  for (let b = 0; b < SIZE; b++) for (let y = 0; y < SIZE; y++) for (let r = 0; r < SIZE; r++) {
    const from = [r / e, y / e, b / e], c = run(from);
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

// ---------- shapes drawn with the pen ----------
// The points of a shape are measured from its middle, in short sides of the picture. [x, y, 1] is a corner; without the 1 a smooth shape is round there.
/** How far the picture of a shape reaches from its middle: room for the soft edge too. */
export const penSize = (w) => Math.max(0.05, ...w.points.flatMap(([x, y]) => [Math.abs(x), Math.abs(y)])) * 1.15 + (w.soft || 0) * 0.35 + 0.02;
/** The outline as curves: [from, handle, handle, to] for each part. */
export function outline({ points, smooth }) {
  const n = points.length, near = (i) => points[(i + n) % n];
  const pull = (i, way) => { const [x, y, corner] = near(i); if (!smooth || corner || n < 3) return [x, y]; const a = near(i - 1), b = near(i + 1); return [x + (way * (b[0] - a[0])) / 6, y + (way * (b[1] - a[1])) / 6]; };
  return points.map((p, i) => [[p[0], p[1]], pull(i, 1), pull(i + 1, -1), near(i + 1).slice(0, 2)]);
}
function penPicture(w) {
  const N = 768, c = document.createElement("canvas"), g = c.getContext("2d"), S = penSize(w), at = ([x, y]) => [((x / S) * 0.5 + 0.5) * N - 4 * N, ((y / S) * 0.5 + 0.5) * N];
  c.width = c.height = N;
  g.fillStyle = "#000";
  g.fillRect(0, 0, N, N);
  g.shadowColor = g.fillStyle = "#fff"; // only the shadow of the shape is in the picture: a soft edge that every browser can draw
  g.shadowOffsetX = 4 * N;
  g.shadowBlur = ((w.soft || 0) * 0.2 * N) / S;
  g.beginPath();
  outline(w).forEach(([a, b, d, e], i) => { if (!i) g.moveTo(...at(a)); g.bezierCurveTo(...at(b), ...at(d), ...at(e)); });
  g.fill();
  return c;
}

// ---------- drawing ----------
const VERTEX = `#version 300 es
in vec2 p; out vec2 uv; void main() { uv = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }`;
const HEAD = `#version 300 es
precision highp float; precision highp sampler3D;
in vec2 uv; out vec4 o; uniform sampler2D src; uniform vec2 size;
vec3 soft(sampler2D s, float r) { // a wide blur from the smaller copies of the picture
  float l = max(0., log2(r / 2.)), n = 0.; vec3 c = vec3(0.);
  for (int i = 0; i < 24; i++) { float k = (float(i) + .5) / 24., a = float(i) * 2.39996, w = exp(-2. * k); c += textureLod(s, uv + vec2(cos(a), sin(a)) * sqrt(k) * r * 1.9 / size, l).rgb * w; n += w; }
  return c / n;
}`;
const NODE = `${HEAD}
uniform sampler3D lut; uniform sampler2D person, matte, keyed, pen0, pen1, pen2, pen3; uniform int who, count, useKey, useMatte; uniform float mid, sharp, blur, noise, amount, matteBlur, matteGrow; uniform bool whole, keep; uniform int show;
uniform vec4 box[${WINDOWS}], how[${WINDOWS}]; uniform ivec4 what[${WINDOWS}];
float pen(int i, vec2 p) { if (p.x < 0. || p.y < 0. || p.x > 1. || p.y > 1.) return 0.; return (i == 0 ? texture(pen0, p) : i == 1 ? texture(pen1, p) : i == 2 ? texture(pen2, p) : texture(pen3, p)).r; }
float window(int i) { // box: middle and half size. how: cos, sin, softness, strength. what: shape, how it joins, turned round, pen
  vec2 d = (vec2(uv.x, 1. - uv.y) - box[i].xy) * size / min(size.x, size.y); d = vec2(d.x * how[i].x + d.y * how[i].y, d.y * how[i].x - d.x * how[i].y);
  float f = .004 + how[i].z * .5, k;
  if (what[i].x == 1) k = 1. - smoothstep(1. - f, 1. + f, length(d / box[i].zw));
  else if (what[i].x == 2) { vec2 q = abs(d) - box[i].zw; k = 1. - smoothstep(-f * .5, f * .5, length(max(q, 0.)) + min(max(q.x, q.y), 0.)); }
  else if (what[i].x == 3) k = 1. - smoothstep(-f, f, d.y);
  else k = pen(what[i].w, d / box[i].zw * .5 + .5);
  return (what[i].z == 1 ? 1. - k : k) * how[i].w;
}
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
  if (useMatte > 0) { // the mask of the colours, blurred and made larger or smaller
    float r = side * .04 * matteBlur * matteBlur + side * .012 * abs(matteGrow), s = 0.;
    for (int i = 0; i < 16; i++) { float a = float(i) * 2.39996; s += textureLod(matte, uv + vec2(cos(a), sin(a)) * sqrt((float(i) + .5) / 16.) * r / size, max(0., log2(r / 3.))).a; }
    m = s / 16.;
    if (matteGrow != 0.) { float at = .5 - matteGrow * .42; m = smoothstep(at - .08 - matteBlur * .3, at + .08 + matteBlur * .3, m); }
  }
  if (count > 0) {
    float k = what[0].y == 0 ? 0. : 1.;
    for (int i = 0; i < ${WINDOWS}; i++) { if (i >= count) break; float w = window(i); k = what[i].y == 0 ? max(k, w) : what[i].y == 1 ? k * (1. - w) : k * w; }
    m *= k;
  }
  if (who == 3) m = 0.; else if (who > 0) { float k = smoothstep(.3, .75, texture(person, vec2(uv.x, 1. - uv.y)).r); m *= who == 1 ? k : 1. - k; }
  if (useKey > 0) { float k = texture(keyed, uv).a; m *= useKey == 1 ? k : 1. - k; }
  m *= amount;
  vec3 done = keep ? from : whole ? g.rgb : mix(from, g.rgb, m);
  o = show == 1 ? vec4(mix(vec3(.35), from, m), 1.) : show == 2 ? vec4(vec3(m), 1.) : vec4(done, m);
}`;
/** Puts what the effects made back into the picture, where the mask is. */
const BACK = `${HEAD}
uniform sampler2D before; void main() { vec4 c = texture(src, uv); o = vec4(mix(texture(before, uv).rgb, c.rgb, c.a), c.a); }`;
const MIX = `${HEAD}
uniform sampler2D next, first; uniform int way, mode; uniform bool under;
const vec3 L = vec3(.2126, .7152, .0722);
vec3 over(vec3 a, vec3 b) {
  if (mode == 1) return a + b; if (mode == 2) return 1. - (1. - a) * (1. - b); if (mode == 3) return a * b;
  if (mode == 4) return mix(2. * a * b, 1. - 2. * (1. - a) * (1. - b), step(.5, a)); if (mode == 5) return (1. - 2. * b) * a * a + 2. * b * a;
  if (mode == 6) return min(a, b); if (mode == 7) return max(a, b); if (mode == 8) return abs(a - b); if (mode == 9) return b + dot(a - b, L); if (mode == 10) return a + dot(b - a, L);
  return b;
}
void main() {
  vec4 a = texture(src, uv), b = texture(next, uv);
  if (way == 0) { o = vec4(a.rgb + b.rgb - texture(first, uv).rgb, 1.); return; } // parallel: every change is added
  if (way == 1) { float m = b.a; vec3 c = b.rgb; if (under && m > .004) c = clamp((b.rgb - texture(first, uv).rgb * (1. - m)) / m, 0., 1.); o = vec4(mix(a.rgb, clamp(over(a.rgb, c), 0., 1.), m), 1.); return; } // layer: the later one lies on top
  float k = mode == 0 ? max(a.a, b.a) : mode == 1 ? a.a * b.a : a.a * (1. - b.a); o = vec4(vec3(k), k); // masks
}`;
const LAST = `${HEAD}
uniform sampler2D before, still; uniform bool wipe; uniform float much, vignette, glow, grain, seed, split;
float rand(vec2 q) { q = fract(q * vec2(443.897, 441.423)); q += dot(q, q.yx + 19.19 + seed); return fract((q.x + q.y) * q.x); }
void main() {
  vec3 c = texture(src, uv).rgb, was = texture(before, uv).rgb; float side = min(size.x, size.y);
  if (glow > 0.) { vec3 b = soft(src, side * .035) * .6 + soft(src, side * .1) * .4; b *= smoothstep(.35, .95, max(b.r, max(b.g, b.b))); c = 1. - (1. - c) * (1. - b * glow * .7); }
  if (vignette != 0.) { float r = length((uv - .5) * vec2(1., 1.)) * 1.414; float k = smoothstep(.35, 1.05, r); c = vignette > 0. ? c * (1. - k * vignette * .85) : mix(c, vec3(1.), k * -vignette * .7); }
  if (grain > 0.) { vec2 q = floor(uv * size / max(1., side / 900.)); float l = dot(c, vec3(.2126, .7152, .0722)); c += (rand(q * .0137 + 1.) + rand(q * .0171 + 7.) - 1.) * grain * .22 * (1. - .6 * l); }
  c = mix(was, c, much);
  if (split >= 0.) { c = uv.x < split ? (wipe ? texture(still, uv).rgb : was) : c; if (abs(uv.x - split) * size.x < side * .002) c = vec3(1.); }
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
  const node = build(NODE), last = build(LAST), late = {}, program = (k, code) => (late[k] ||= build(code())); // the others are made when they are first needed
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
  const source = texture(), mask = texture(), other = texture(), steps = []; // steps: places for the pictures of the nodes, used again and again
  let W = 0, H = 0;
  const cubes = new Map(), pens = new Map(); // settings of a node -> its cube of colours; points of a shape -> its picture. The last ones used are kept
  function kept(map, id, most, fill) {
    let t = map.get(id);
    if (t) { map.delete(id); map.set(id, t); return t; }
    t = fill();
    map.set(id, t);
    if (map.size > most) { const [old, tex] = map.entries().next().value; gl.deleteTexture(tex); map.delete(old); }
    return t;
  }
  const cube = (o, id = colourId(o)) => kept(cubes, id, 32, () => {
    const t = texture(gl.TEXTURE_3D);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA16F, SIZE, SIZE, SIZE, 0, gl.RGBA, gl.FLOAT, bakedOf(o, id));
    return t;
  });
  const shape = (w) => kept(pens, JSON.stringify([w.points, w.smooth, w.soft]), 16, () => {
    const t = texture();
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, penPicture(w));
    return t;
  });
  function resize(w, h) {
    if (W === w && H === h) return;
    canvas.width = W = w;
    canvas.height = H = h;
    steps.forEach(fit);
  }
  function fit({ tex, fb }) {
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, fine ? gl.RGBA16F : gl.RGBA8, W, H, 0, gl.RGBA, fine ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  }
  /** A free place for a picture. */
  function room() {
    let s = steps.find((q) => !q.busy);
    if (!s) { gl.activeTexture(gl.TEXTURE15); s = { // away from the pictures that are about to be read
      tex: texture(), fb: gl.createFramebuffer() }; steps.push(s); fit(s); gl.bindTexture(gl.TEXTURE_2D, null); }
    s.busy = true;
    return s;
  }
  const bind = (unit, tex, kind = gl.TEXTURE_2D) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(kind, tex); };
  const small = (yes) => { if (yes) gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, yes ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); };

  const put = (p, k, ...v) => gl[`uniform${v.length}f`](p.at(k), ...v), int = (p, k, v) => gl.uniform1i(p.at(k), v);
  const finish = (to) => { gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.fb : null); gl.drawArrays(gl.TRIANGLES, 0, 3); return to; };
  /** Sets the program and its pictures: { name in the shader: texture }. */
  function start(p, pictures, blurred = []) {
    gl.useProgram(p.p);
    Object.entries(pictures).forEach(([k, tex], i) => { bind(i, tex); small(blurred.includes(k)); int(p, k, i); });
    put(p, "size", W, H);
  }

  /** One corrector. from: the picture it gets, keyTex: the mask of another node. */
  function correct(o, from, keyTex, { person, place, time }, extra = {}) {
    const q = o.qualifier, fx = extra.show || extra.keep ? [] : (o.fx || []).filter((x) => !x.off && EFFECTS[x.type]), lut = cube(o), fuzzy = q && (q.blur || q.grow), windows = (o.windows || []).slice(0, WINDOWS).map((w) => [w, place(w, o)]);
    const common = (more) => {
      const pictures = { src: from.tex, person: mask, keyed: keyTex || source, ...more };
      let drawn = 0;
      const shapes = windows.map(([w]) => (w.shape === "pen" ? drawn++ : 0)), penned = windows.filter(([w]) => w.shape === "pen").slice(0, 4);
      penned.forEach(([w], i) => { pictures[`pen${i}`] = shape(w); });
      for (let i = penned.length; i < 4; i++) pictures[`pen${i}`] = mask;
      start(node, { ...pictures, matte: more?.matte || mask }, [...(o.midDetail || o.blur ? ["src"] : []), ...(more?.matte ? ["matte"] : [])]);
      const unit = Object.keys(pictures).length + 1;
      bind(unit, lut, gl.TEXTURE_3D);
      int(node, "lut", unit);
      return shapes;
    };
    const plain = (yes) => { put(node, "mid", yes ? 0 : o.midDetail || 0); put(node, "sharp", yes ? 0 : o.sharpen || 0); put(node, "blur", yes ? 0 : o.blur || 0); put(node, "noise", yes ? 0 : o.denoise || 0); };
    let matte = null;
    if (fuzzy) { // first only the mask of the colours, to blur it
      common();
      plain(false);
      for (const k of ["who", "count", "useKey", "useMatte", "show", "keep"]) int(node, k, 0);
      int(node, "whole", 1);
      put(node, "amount", 1);
      matte = finish(room());
    }
    const shapes = common(matte ? { matte: matte.tex } : undefined);
    plain(false);
    int(node, "useMatte", matte ? 1 : 0);
    put(node, "matteBlur", q?.blur || 0); put(node, "matteGrow", q?.grow || 0);
    int(node, "who", !o.person ? 0 : !person ? 3 : o.person === "in" ? 1 : 2);
    int(node, "useKey", !keyTex ? 0 : o.keyFlip ? 2 : 1);
    int(node, "count", windows.length);
    windows.forEach(([w, now], i) => {
      const a = (now.rotate * Math.PI) / 180, grow = w.shape === "pen" ? penSize(w) * 2 : 1;
      put(node, `box[${i}]`, now.x, now.y, (now.w / 2) * grow, (now.h / 2) * grow);
      put(node, `how[${i}]`, Math.cos(a), Math.sin(a), w.soft ?? 0, w.opacity ?? 1);
      gl.uniform4i(node.at(`what[${i}]`), { circle: 1, box: 2, gradient: 3, pen: 4 }[w.shape], { subtract: 1, overlap: 2 }[w.join] || 0, w.invert ? 1 : 0, shapes[i]);
    });
    put(node, "amount", o.amount ?? 1);
    int(node, "show", extra.show || 0); int(node, "keep", extra.keep ? 1 : 0); int(node, "whole", fx.length ? 1 : 0);
    let to = finish(room());
    if (matte) matte.busy = false;
    for (const x of fx) {
      const p = program(x.type, () => codeOf(x.type, HEAD));
      start(p, { src: to.tex }, ["src"]);
      put(p, "time", time);
      for (const [k, a] of Object.entries(argsOf(x.type))) { const v = argOf(x, k); if (typeof a[1] === "string") put(p, k, ...[1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16) / 255)); else put(p, k, v); }
      const next = finish(room());
      to.busy = false;
      to = next;
    }
    if (!fx.length) return to;
    start(program("back", () => BACK), { src: to.tex, before: from.tex });
    const done = finish(room());
    to.busy = false;
    return done;
  }

  /**
   * Returns a canvas with the graded picture; use it before the next call.
   * person: { data, w, h } from 0 to 1, or null. place(window, node): where a window is now. seed: which picture of the video it is, 24 for a second.
   * show: the id of a node whose mask should be seen; matte: as black and white. at: the id of a node, for the picture as it is after it; before: or before it.
   * split: 0 to 1, the picture as it was (or still, another picture) on the left of it.
   */
  function draw(img, g, { person = null, place = (w) => w, show = null, matte = false, at = null, before = false, split = -1, still = null, seed = 0 } = {}) {
    const { all, out } = wire(g), looked = show && all.get(show), plain = !!looked || at != null;
    let target = looked ? show : at ?? out;
    if (before && all.has(target)) target = inputs(all.get(target))[0] ?? SOURCE;
    resize(img.width, img.height);
    gl.viewport(0, 0, W, H);
    for (const s of steps) s.busy = false;
    bind(0, source);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, img);
    const list = order(all, target), given = { person, place, time: seed / 24 };
    bind(0, mask);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    if (person && list.some((o) => o.person)) {
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, person.w, person.h, 0, gl.RED, gl.UNSIGNED_BYTE, Uint8Array.from(person.data, (v) => v * 255));
    }
    // a node that is off, or waits for the person AI, hands its picture on
    const asked = new Set(list.flatMap((o) => (o.type === "key" ? o.from : o.keyFrom ? [o.keyFrom] : []))), idle = (o) => !o.type && (o.off || (o.person && !person)) && o.id !== show;
    const skips = new Map();
    for (const o of list) if (idle(o) || (o.type && o.type !== "key" && !o.from.length)) skips.set(o.id, o.type ? SOURCE : o.from);
    const real = (id) => { while (skips.has(id)) id = skips.get(id); return id; };
    const reads = (o) => (o.type === "parallel" ? [...o.from.map(real), real(base(all, o))] : o.type === "layer" ? o.from.map(real).flatMap((id) => { const q = all.get(id); return q && !q.type ? [id, real(q.from)] : [id]; }) : o.type ? [] : [real(o.from)]);
    const until = new Map(), keysUntil = new Map(); // the last step that needs a picture
    list.forEach((o, i) => { if (!skips.has(o.id)) for (const id of reads(o)) until.set(id, i); for (const id of o.type === "key" ? o.from : [o.keyFrom]) if (id) keysUntil.set(id, i); });
    until.set(real(target), Infinity);
    const got = new Map([[SOURCE, { tex: source }]]), keys = new Map(), of = (id) => got.get(real(id));
    list.forEach((o, i) => {
      const keyTex = (id) => (keys.get(id) || got.get(id))?.tex;
      if (o.type === "key") {
        let acc = null;
        for (const id of o.from) {
          const next = keyTex(id);
          start(program("mix", () => MIX), { src: acc?.tex || next, next, first: source });
          int(late.mix, "way", 2); int(late.mix, "mode", acc ? Math.max(0, Object.keys(KEYS).indexOf(o.mode)) : 0);
          const to = finish(room());
          if (acc) acc.busy = false;
          acc = to;
        }
        if (acc) keys.set(o.id, acc);
        else if (asked.has(o.id)) keys.set(o.id, { tex: source }); // nothing is connected: everything
      } else if (o.type && !skips.has(o.id)) {
        const start0 = of(base(all, o)), parallel = o.type === "parallel";
        let acc = parallel ? start0 : of(o.from[0]);
        for (const id of o.from.slice(parallel ? 0 : 1)) {
          const own = real(id), q = all.get(own), next = got.get(own);
          if (parallel ? next === start0 : next === of(o.from[0]) || next === start0) continue;
          const under = !parallel && q && !q.type;
          start(program("mix", () => MIX), { src: acc.tex, next: next.tex, first: parallel ? start0.tex : under ? of(q.from).tex : source });
          int(late.mix, "way", parallel ? 0 : 1); int(late.mix, "mode", Math.max(0, Object.keys(MODES).indexOf(o.mode))); int(late.mix, "under", under ? 1 : 0);
          const to = finish(room());
          if (acc.own) acc.busy = false;
          acc = Object.assign(to, { own: true });
        }
        if (acc.own) { acc.own = false; got.set(o.id, acc); } else { skips.set(o.id, parallel ? base(all, o) : o.from[0]); if (until.has(o.id)) until.set(real(o.id), Math.max(until.get(o.id), until.get(real(o.id)) ?? 0)); }
      } else if (!o.type) {
        const from = of(o.from), k = o.keyFrom && keyTex(o.keyFrom);
        if (!skips.has(o.id)) got.set(o.id, correct(o, from, k, given, looked === o ? { show: matte ? 2 : 1 } : {}));
        else if (asked.has(o.id)) keys.set(o.id, correct(o, from, k, given, { keep: true }));
      }
      for (const [id, s] of got) if (id !== SOURCE && (until.get(id) ?? -1) <= i && (keysUntil.get(id) ?? -1) <= i) { s.busy = false; got.delete(id); }
      for (const [id, s] of keys) if ((keysUntil.get(id) ?? -1) <= i) { s.busy = false; keys.delete(id); }
    });
    const from = of(target) || got.get(SOURCE), f = (k) => (plain ? 0 : g[k] || 0);
    if (still) { bind(0, other); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, still); }
    start(last, { src: from.tex, still: still ? other : source, ...(from.tex !== source && { before: source }) }, f("glow") > 0 ? ["src"] : []);
    if (from.tex === source) int(last, "before", 0);
    int(last, "wipe", still ? 1 : 0);
    put(last, "much", plain ? 1 : g.strength ?? 1);
    put(last, "vignette", f("vignette")); put(last, "glow", f("glow")); put(last, "grain", f("grain"));
    put(last, "seed", (seed * 7.13) % 5); put(last, "split", looked ? -1 : split);
    finish(null);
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
