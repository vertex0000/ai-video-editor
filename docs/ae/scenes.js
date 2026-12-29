// The designed scenes of the After Effects agents. A scene is only data: layers with keyframes, text animators, effects and a camera.
// after-effects/host.jsx builds them as real layers, preview.js draws them for checking the design without After Effects.
//
// A layer: { k: kind, name, p, s, r, o, ... }. A value that moves is a list of keys: [[seconds, value, ease], ...], where ease is
// how it arrives at that key: "out" (fast, then soft; the usual), "io" (soft on both sides), "in", "lin", "hold".
import { FONTS } from "../draw.js?v=29";
import { ICONS } from "../icons.js?v=29";
import { svgPath } from "./record.js?v=29";

// ---------- the looks. The same names are in src/ai_video_editor/ae.py ----------
export const LOOKS = {
  pop: { bg: "#10c9b7", bg2: "#ff5cb4", ink: "#ffffff", dark: "#1d0f35", accent: "#ffe03d", card: "#ffffff", cardInk: "#1d0f35", big: "anton", small: "montserrat", upper: true, slam: true, extrude: true, lean: -5, back: "rays", enter: ["wipe", "zoom", "push"], caption: "pill", grade: [8, 18, 26] },
  bold: { bg: "#ffd21f", bg2: "#ff4b2b", ink: "#141210", dark: "#141210", accent: "#e8301c", card: "#141210", cardInk: "#ffffff", big: "archivo", small: "inter", upper: true, slam: true, lean: 0, back: "stripes", enter: ["push", "wipe"], caption: "boxed", grade: [4, 22, 14] },
  clean: { bg: "#f3efe7", bg2: "#e4ddcf", ink: "#17150f", dark: "#17150f", accent: "#ff5a1f", card: "#ffffff", cardInk: "#17150f", big: "inter", alt: "serif", small: "inter", back: "rings", enter: ["push", "circle"], caption: "clean", grade: [3, 10, 8] },
  night: { bg: "#080b14", bg2: "#141c35", ink: "#f2f6ff", dark: "#04060c", accent: "#59f0b5", card: "#131a2c", cardInk: "#f2f6ff", big: "grotesk", small: "grotesk", glow: true, back: "glow", enter: ["zoom", "circle"], caption: "neon", grade: [-3, 20, 4] },
  luxe: { bg: "#15110c", bg2: "#2b2115", ink: "#f5ebda", dark: "#0c0906", accent: "#dfb15b", card: "#221a10", cardInk: "#f5ebda", big: "playfair", alt: "serif", small: "inter", slow: true, back: "gold", enter: ["fade", "zoom"], caption: "minimal", grade: [-2, 16, -10] },
};

/** The look of one edit: Claude starts from one of the looks above and changes what it wants. */
export function lookOf({ style, colors = {}, motion, depth, enter, font, small, accentFont, ...more }) {
  const st = { lean: 0, ...LOOKS[style], ...colors, ...more };
  if (font) { st.big = font; if (!accentFont) delete st.alt; }
  if (small) st.small = small;
  if (accentFont) st.alt = accentFont;
  if (motion) { st.slam = motion === "slam"; st.slow = motion === "blur"; }
  if (depth) { st.extrude = depth === "extrude"; st.glow = depth === "glow"; }
  if (enter?.length) st.enter = enter;
  if (colors.bg) {
    const light = lum(st.bg) > 0.55;
    if (!colors.dark && lum(st.dark) > 0.3) st.dark = "#121212";
    if (!colors.ink || Math.abs(lum(st.ink) - lum(st.bg)) < 0.3) st.ink = light ? st.dark : "#ffffff";
    if (!colors.bg2) st.bg2 = mix(st.bg, light ? "#000000" : "#ffffff", 0.14);
    if (!colors.card) { st.card = light || st.slam ? "#ffffff" : mix(st.bg, "#ffffff", 0.09); }
  }
  if (Math.abs(lum(st.cardInk) - lum(st.card)) < 0.4) st.cardInk = lum(st.card) > 0.5 ? "#141414" : "#ffffff";
  if (Math.abs(lum(st.accent) - lum(st.bg)) < 0.12) st.accent = lum(st.bg) > 0.5 ? mix(st.accent, "#000000", 0.45) : mix(st.accent, "#ffffff", 0.45);
  return st;
}
/** The same look on another ground, for scenes that should stand out from their neighbours. */
function toned(st, tone) {
  const o = ground(st, tone);
  if (Math.abs(lum(o.card) - lum(o.bg)) < 0.07) Object.assign(o, st.slam ? { card: "#ffffff", cardInk: "#141414" } : { card: mix(o.bg, lum(o.bg) > 0.5 ? "#000000" : "#ffffff", 0.1) });
  return o;
}
function ground(st, tone) {
  if (tone === "accent") { const bg = st.accent, ink = lum(bg) > 0.55 ? st.dark : "#ffffff"; return { ...st, bg, bg2: mix(bg, st.dark, 0.25), ink: st.extrude ? "#ffffff" : ink, accent: lum(bg) > 0.55 && !st.extrude ? mix(st.dark, bg, 0.12) : "#ffffff" }; }
  if (tone === "dark") return { ...st, bg: st.dark, bg2: mix(st.dark, st.accent, 0.25), ink: "#ffffff", accent: lum(st.accent) < 0.25 ? mix(st.accent, "#ffffff", 0.5) : st.accent };
  if (tone === "second") { const bg = st.bg2; return { ...st, bg, bg2: st.bg, ink: st.extrude ? "#ffffff" : lum(bg) > 0.55 ? st.dark : "#ffffff" }; }
  return { ...st };
}

// ---------- small helpers ----------
const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
export const lum = (c) => { const [r, g, b] = hex(c); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };
const mix = (a, b, k) => `#${hex(a).map((v, i) => Math.round(v * (1 - k) + hex(b)[i] * k).toString(16).padStart(2, "0")).join("")}`;
const pen = document.createElement("canvas").getContext("2d");
const WEIGHT = { 400: "Regular", 500: "Medium", 700: "Bold", 800: "ExtraBold" };
export const cssFont = (key, light, size) => { const f = FONTS[key]; return `${f.italic ? "italic " : ""}${light ? f.light : f.weight} ${size}px ${f.css}, Poppins, Arial, sans-serif`; };
/** Big words stand close together, small ones need air. */
export const tight = (key, light) => (FONTS[key].tight || 0) * (light ? 0.2 : 0.8);
export function width(text, key, size, light) {
  pen.font = cssFont(key, light, 100);
  pen.letterSpacing = `${tight(key, light) * 100}px`;
  return (pen.measureText(text).width * size) / 100;
}
const wrap = (text, key, size, max, light) => {
  const out = [""];
  for (const w of text.split(/\s+/)) { const next = out.at(-1) ? `${out.at(-1)} ${w}` : w; if (width(next, key, size, light) > max && out.at(-1)) out.push(w); else out[out.length - 1] = next; }
  return out;
};
/** Breaks a text into lines that fit, as big as possible. */
function block(text, key, { max, w, h, rows = 9, light, gap = 1.12, whole: nearly = 0.62 }) {
  const whole = text.split("\n").map((l) => l.trim()), one = Math.min(max, h / (whole.length * gap), ...whole.map((l) => w / width(l, key, 1, light)));
  for (let size = max; size > 12; size *= 0.94) {
    if (one > size * nearly) return { lines: whole, size: one }; // a line that nearly fits is better than a broken one
    const lines = text.split("\n").flatMap((l) => wrap(l.trim(), key, size, w, light));
    if (lines.length <= rows && lines.length * size * gap <= h && lines.every((l) => width(l, key, size, light) <= w)) return { lines, size };
  }
  return { lines: [text.replace(/\n/g, " ")], size: Math.min(max, (w / width(text, key, 1, light)) || 12) };
}
const MIDDLE = 0.36; // capitals are about 0.72 of the size high, so this is how far their middle is above the line they stand on
/** One line of text. p is the middle of its letters (or their left side). */
const text = (name, t, key, size, color, p, more = {}) => {
  const f = FONTS[key], weight = more.light ? f.light : f.weight;
  return { k: "text", name, text: t, key, light: !!more.light, font: `${f.css.replace(/["' ]/g, "")}-${WEIGHT[weight]}${f.italic ? "Italic" : ""}`.replace("RegularItalic", "Italic"), family: f.css.replace(/"/g, ""), size, track: Math.round(tight(key, more.light) * 1000), width: width(t, key, size, more.light), color, align: "center", p, a: [0, -size * MIDDLE], ...more };
};
const rect = (name, w, h, r, fill, p, more = {}) => ({ k: "rect", name, w, h, corner: Math.min(r, w / 2, h / 2), fill, p, ...more });
const round = (name, d, fill, p, more = {}) => ({ k: "ellipse", name, w: d, h: d, fill, p, ...more });
const line = (name, pts, color, w, more = {}) => ({ k: "path", name, paths: [{ pts, closed: false }], line: { color, w }, p: [0, 0], ...more });
const icon = (name, id, size, color, p, more = {}) => ({ k: "path", name, paths: (id === "x" ? ["M18 6 6 18", "m6 6 12 12"] : ICONS[id] || ICONS.star).flatMap(svgPath).map((s) => ({ closed: s.closed, pts: s.p.map((q) => q.map((v) => ((v - 12) * size) / 24)) })), line: { color, w: size / 11 }, p, ...more });
const group = (name, p, more = {}) => ({ k: "null", name, p, ...more });

const up = (at, by, from, dur) => ({ by, t: at, dur, from });
const pop = (at, to = 100) => [[at, [0, 0]], [at + 0.22, [to * 1.09, to * 1.09]], [at + 0.36, [to * 0.98, to * 0.98], "io"], [at + 0.48, [to, to], "io"]];
const show = (at, len = 0.12, to = 100) => [[at, 0], [at + len, to, "lin"]];
const rise = (p, at, by, len = 0.55) => [[at, [p[0], p[1] + by]], [at + len, p]];
/** A layer that moves in is also seen only from then on. */
const from = (l, at) => ({ ...l, in: Math.max(0, at) });
const plain = (t) => t.replace(/\*/g, "");
/** "GTA 6 *ONLINE*": the words between the stars get the accent. A line with stars around all of it is one accent line. */
const accented = (l) => /^\*.*\*$/.test(l.trim());

// ---------- backdrops ----------
function backdrop(st, { W, H, u, d }, bg = st.bg, bg2 = st.bg2) {
  const out = [rect("Background", W, H, 0, bg, [W / 2, H / 2], { fx: [{ t: "ramp", a: mix(bg, "#ffffff", lum(bg) > 0.3 ? 0.18 : 0.03), b: mix(bg, st.dark, 0.17), from: [W / 2, 0], to: [W / 2, H] }] })];
  const R = Math.hypot(W, H) * 0.75, turn = (by) => [[0, 0], [d, by * d, "lin"]];
  if (st.back === "rays") {
    const paths = Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * Math.PI * 2, b = a + Math.PI / 14; return { closed: true, pts: [[0, 0], [Math.cos(a) * R, Math.sin(a) * R], [Math.cos(b) * R, Math.sin(b) * R]].map(([x, y]) => [x, y, x, y, x, y]) }; });
    out.push({ k: "path", name: "Rays", paths, fill: "#ffffff", p: [W / 2, H * 0.56], o: 17, r: turn(9) });
  } else if (st.back === "stripes") {
    for (let i = 0; i < 3; i++) out.push(rect(`Stripe ${i + 1}`, R * 2, u * 150, 0, i === 1 ? st.accent : "#ffffff", [[0, [W * 0.5 - u * 260, H * (0.12 + i * 0.4)]], [d, [W * 0.5 + u * 260, H * (0.12 + i * 0.4)], "lin"]], { r: -24, o: i === 1 ? 20 : 26 }));
  } else if (st.back === "rings") {
    [[0.92, 0.1, 620], [0.02, 0.9, 900]].forEach(([x, y, size], i) => [1, 0.72, 0.44].forEach((k, n) => out.push({ k: "ellipse", name: `Ring ${i * 3 + n + 1}`, w: size * u * k, h: size * u * k, line: { color: st.accent, w: u * 3 }, p: [W * x, H * y], o: 34 - n * 7, s: [[0, [70, 70]], [d + 0.6, [112 + n * 6, 112 + n * 6]]] })));
  } else if (st.back !== "plain") {
    const spots = st.back === "gold" ? [[0.85, 0.12, 0.62, st.accent, 26], [0.1, 0.92, 0.7, st.accent, 15]] : [[0.12, 0.12, 0.8, st.accent, 26], [0.95, 0.55, 0.9, "#4b6bff", 34], [0.2, 0.95, 0.7, st.accent, 16]];
    spots.forEach(([x, y, size, color, o], i) => out.push(round(`Glow ${i + 1}`, size * W * 0.8, color, [[0, [W * x, H * y]], [d, [W * (x + (i % 2 ? -0.12 : 0.12)), H * (y + 0.05)], "lin"]], { o, fx: [{ t: "blur", v: 420 * u }] })));
    if (st.back === "glow") for (let i = 0; i < 26; i++) { // dust in the depth: the camera makes it move
      const a = (i * 137.5) % 360, x = W * (0.5 + 0.62 * Math.cos(a) * ((i % 7) / 7 + 0.3)), y = H * (0.5 + 0.62 * Math.sin(a * 1.7) * ((i % 5) / 5 + 0.3));
      out.push(round(`Dust ${i + 1}`, u * (4 + (i % 4) * 2), i % 3 ? st.ink : st.accent, [x, y, -420 + (i % 9) * 110], { three: true, o: 35 + (i % 4) * 12 }));
    }
  }
  return out;
}

/** The big words of a scene, line by line. Gives { layers, top, bottom, end } */
function heading(st, F, words, { y, h, w = F.w, max = 260, at = 0.12, x = F.W / 2, rows = 4, align = "center", three = true, color }) {
  const { u } = F, raw = st.upper ? words.toUpperCase() : words, parts = raw.split("\n").filter((l) => l.trim()), uniform = !st.slam;
  let lines = parts.flatMap((l) => {
    const key = accented(l) && st.alt ? st.alt : st.big, b = block(plain(l), key, { max: max * u, w: w * 0.98, h: h / parts.length + (parts.length > 1 ? h * 0.12 : 0), rows, gap: 1.02, whole: st.slam ? 0.62 : 0.8 });
    return b.lines.map((t) => ({ t, key, size: b.size, hot: accented(l), marks: l.match(/\*([^*]+)\*/g)?.map(plain) || [] }));
  });
  const size = Math.min(...lines.map((l) => l.size));
  lines = lines.map((l) => ({ ...l, size: uniform ? size * (l.hot && st.alt === "serif" ? 1.14 : 1) : Math.min(l.size, size * 1.9) }));
  const lead = (l) => l.size * (st.big === "anton" ? 1.07 : 1.04), total = lines.reduce((s, l) => s + lead(l), 0), layers = [], squeeze = Math.min(1, h / total);
  let top = y - (total * squeeze) / 2;
  const first = top;
  lines.forEach((l, i) => {
    const s = l.size * squeeze, t0 = at + i * (st.slow ? 0.28 : st.slam ? 0.16 : 0.14), cy = top + (lead(l) * squeeze) / 2;
    const p = [align === "center" ? x : x - w / 2, cy, 0].slice(0, three ? 3 : 2), col = color || (l.hot ? st.accent : st.ink), fx = [];
    top += lead(l) * squeeze;
    if (st.extrude) fx.push({ t: "extrude", color: st.dark, d: s * 0.075, angle: 135 });
    if (st.glow && l.hot) fx.push({ t: "glow", color: st.accent, r: s * 0.45, a: 65 });
    const more = { align, three, fx, stroke: st.extrude ? { color: st.dark, w: s * 0.035 } : null };
    if (l.marks.length && !l.hot) more.marks = l.marks.flatMap((m) => { const all = l.t.split(" "), part = m.trim().split(/\s+/), n = all.findIndex((_, k) => part.every((v, j) => all[k + j] === v)); return n < 0 ? [] : [{ first: n, last: n + part.length, color: st.accent }]; });
    if (st.slam) layers.push(from(text(`Title ${i + 1}`, l.t, l.key, s, col, p, { ...more, r: [[t0, i % 2 ? 7 : -7], [t0 + 0.26, st.lean, "out"]], s: [[t0, [235, 235]], [t0 + 0.2, [93, 93], "in"], [t0 + 0.32, [104, 104], "io"], [t0 + 0.44, [100, 100], "io"]], o: show(t0, 0.07), mb: true }), t0));
    else if (st.slow) layers.push(from(text(`Title ${i + 1}`, l.t, l.key, s, col, p, { ...more, anims: [up(t0, "chars", { opacity: 0, blur: 0.22, y: 0.12 }, 1.15)], s: [[t0, [104, 104]], [t0 + 2.4, [100, 100]]] }), t0));
    else layers.push(from(text(`Title ${i + 1}`, l.t, l.key, s, col, p, { ...more, anims: [up(t0, st.glow ? "chars" : "words", st.glow ? { opacity: 0, blur: 0.35, y: 0.35 } : { opacity: 0, y: 0.95, blur: 0.12, rotate: 6 }, 0.85)] }), t0));
  });
  return { layers, top: first, bottom: top, end: at + lines.length * 0.16 + 0.4 };
}
/** The small line over or under a title: a tag in the loud looks, spaced capitals in the calm ones. */
function tag(st, F, words, y, at, more = {}) {
  if (!words) return [];
  const { u, W } = F, x = more.x ?? W / 2, t = st.slam ? words.toUpperCase() : words, size = Math.min(56 * u, (F.w * 0.84) / width(t, st.small, 1)), w = width(t, st.small, size) + size * 1.5, z = more.flat ? [] : [0];
  if (st.slam) {
    const g = `Tag ${Math.round(at * 100)}`;
    return [from(group(g, [x, y, ...z], { three: !more.flat, r: st.lean * 0.6, s: pop(at) }), at), from(rect("Tag", w, size * 1.75, size * (st.extrude ? 0.88 : 0.12), st.dark, [0, 0, ...z], { parent: g, three: !more.flat }), at), from(text("Tag words", t, st.small, size, lum(st.dark) > 0.5 ? st.dark : "#ffffff", [0, 0, ...z], { parent: g, three: !more.flat }), at)];
  }
  return [from(text("Small words", t, st.small, size * 0.92, st.ink, [x, y, ...z], { light: true, three: !more.flat, o: 82, anims: [up(at, "words", { opacity: 0, y: 0.6 }, 0.7)] }), at)];
}
const punchy = (st) => [{ t: "shadow", color: st.dark, a: lum(st.bg) > 0.4 ? 26 : 55, d: 16, r: 46 }];

const number = (v) => { const m = /^([^\d-]*)(-?[\d,]*\.?\d+)(.*)$/s.exec(v.trim()); return m && { pre: m[1], to: +m[2].replace(/,/g, ""), dec: (m[2].split(".")[1] || "").length, commas: /,/.test(m[2]) ? (/,\d\d,\d{3}/.test(m[2]) ? "in" : "us") : "", post: m[3] }; };

// ---------- the scenes ----------
// Each gets the plan's entry, the look, and the frame { W, H, u, w, d }. at(i, usual) is when the i-th item is said, in the scene's own time.
export const SCENES = {
  /** Full screen title. */
  title(s, st, F, at) {
    const { W, H, u } = F, tall = H > W, extra = (s.icon ? 1 : 0) + (s.small ? 0.5 : 0), y = H * (tall ? 0.48 : 0.47 + extra * 0.09), head = heading(st, F, s.text, { y, h: H * (tall ? 0.46 : 0.62 - extra * 0.16), max: tall ? 330 : 250, at: 0.14 });
    const layers = [...head.layers], out = [{ at: 0.3, name: st.slam ? "boom" : "whoosh", vol: 0.5 }];
    if (s.sub) layers.push(...tag(st, F, s.sub, head.bottom + 70 * u, head.end - 0.1));
    if (s.small) layers.push(...tag(st, F, s.small, head.top - 70 * u, 0.1));
    if (s.icon) layers.push(...badge(st, F, s.icon, [W / 2, head.top - (s.small ? 230 : 150) * u], 0.25));
    if (!st.slam) layers.push(line("Underline", [[-F.w * 0.18, 0], [F.w * 0.18, 0]], st.accent, 7 * u, { p: [W / 2, head.bottom + (s.sub ? 140 : 50) * u, 0], three: true, trim: [[head.end - 0.1, 0], [head.end + 0.5, 100]] }));
    return { layers, sounds: out, camera: st.slam ? "hit" : "push" };
  },
  /** One or two words slammed over the video, which turns into two colours for that moment. */
  slam(s, st, F) {
    const { W, H, u } = F, head = heading({ ...st, slam: true, extrude: st.extrude, ink: "#ffffff" }, F, s.text, { y: H * 0.45, h: H * 0.5, max: 420, at: 0.04, three: false, color: "#ffffff" });
    const echo = head.layers.slice(0, 1).map((l) => ({ ...l, name: "Echo", fx: [], stroke: { color: st.accent, w: 4 * u }, hollow: true, marks: null, s: [[0.26, [100, 100]], [0.95, [165, 165]]], o: [[0.26, 80], [0.95, 0, "lin"]], r: st.lean, in: 0.26 }));
    return { layers: [...echo, ...head.layers], over: true, duo: { dark: st.dark, light: lum(st.accent) > 0.45 ? st.accent : mix(st.accent, "#ffffff", 0.45) }, sounds: [{ at: 0.2, name: "boom", vol: 0.6 }], shake: 0.2 };
  },
  /** A number that counts up. */
  stat(s, st, F) {
    const { W, H, u } = F, n = number(s.value) || { pre: "", to: 0, dec: 0, commas: "", post: s.value }, say = shown(n, n.to), key = st.big, size = Math.min(430 * u, (F.w * 0.94) / width(say, key, 1)), y = H * 0.46, stop = Math.min(1.5, F.d * 0.55), layers = [];
    const R = H > W ? W * 0.41 : H * 0.29;
    if (!st.slam) {
      layers.push({ k: "ellipse", name: "Ring, back", w: R * 2, h: R * 2, line: { color: st.ink, w: 8 * u }, p: [W / 2, y, 60], three: true, o: 12 });
      layers.push({ k: "ellipse", name: "Ring", w: R * 2, h: R * 2, line: { color: st.accent, w: 20 * u }, p: [W / 2, y, 60], three: true, trim: [[0.1, 0], [stop + 0.1, n.post.trim() === "%" ? Math.min(100, n.to) : 100, "out"]], fx: st.glow ? [{ t: "glow", color: st.accent, r: 46 * u, a: 70 }] : [] });
    }
    const fit = st.slam ? size : Math.min(size, (R * 1.55) / width(say, key, 1));
    layers.push(from(text("Number", say, key, fit, st.slam ? st.ink : st.ink, [W / 2, y, 0], { three: true, count: { ...n, t: 0.12, dur: stop - 0.12 }, r: st.slam ? st.lean : 0, fx: st.extrude ? [{ t: "extrude", color: st.dark, d: fit * 0.075, angle: 135 }] : [], stroke: st.extrude ? { color: st.dark, w: fit * 0.03 } : null, s: [[0.1, [70, 70]], [stop, [100, 100]], [stop + 0.1, [113, 113]], [stop + 0.34, [100, 100], "io"]], o: show(0.1), mb: true }), 0.1));
    if (s.label) layers.push(...tag(st, F, s.label, y + (st.slam ? fit * 0.62 + 40 * u : R + 90 * u), 0.45));
    if (s.small) layers.push(...tag(st, F, s.small, y - (st.slam ? fit * 0.62 + 40 * u : R + 90 * u), 0.3));
    layers.push(...burst(st, F, [W / 2, y], stop, st.slam ? fit * 1.05 : R * 1.12));
    return { layers, camera: "push", sounds: [{ at: 0.1, name: "riser", vol: 0.25, len: stop }, { at: stop, name: "ding", vol: 0.45 }] };
  },
  /** Cards that come in one after the other as they are said. */
  list(s, st, F, at) {
    const { W, H, u } = F, tall = H > W, items = s.items.slice(0, 5), n = items.length, w = Math.min(F.w, 930 * u), room = H * (tall ? 0.52 : 0.6), h = Math.min(tall ? 215 * u : 170 * u, (room / n) * 0.84), gap = Math.min(h * 1.17, room / n), layers = [], sounds = [];
    const head = s.title ? heading(st, F, s.title, { y: H * (tall ? 0.21 : 0.17), h: H * (tall ? 0.17 : 0.2), max: 200, at: 0.08, rows: 2 }) : null;
    layers.push(...(head?.layers || []));
    const y0 = (head ? H * (tall ? 0.59 : 0.62) : H * 0.5) - ((n - 1) * gap) / 2, size = Math.min(h * 0.36, ...items.map((o) => (w - h * 1.55) / width(plain(o.text), st.small, 1)));
    items.forEach((o, i) => {
      const t = at(i, 0.3 + i * 0.35), g = `Card ${i + 1}`, y = y0 + i * gap, x = W / 2;
      layers.push(from(group(g, [[t, [x + F.w * 0.5, y + 60 * u, -260]], [t + 0.6, [x, y, 0]]], { three: true, ry: [[t, -52], [t + 0.7, 0]], r: st.extrude ? (i % 2 ? 1.2 : -1.2) : 0 }), t));
      layers.push(from(rect(`${g}, face`, w, h, st.slam ? 22 * u : h * 0.28, st.card, [0, 0, 0], { parent: g, three: true, o: show(t, 0.1), fx: punchy(st), mb: true }), t));
      layers.push(from(rect(`${g}, badge`, h * 0.66, h * 0.66, st.slam ? 14 * u : h * 0.33, st.accent, [-w / 2 + h * 0.55, 0, 0], { parent: g, three: true, s: pop(t + 0.18) }), t + 0.18));
      const on = lum(st.accent) > 0.55 ? st.dark : "#ffffff", bp = [-w / 2 + h * 0.55, 0, 0];
      layers.push(from(o.icon ? icon(`${g}, icon`, o.icon, h * 0.38, on, bp, { parent: g, three: true, trim: [[t + 0.28, 0], [t + 0.7, 100]] }) : text(`${g}, number`, String(i + 1), st.big, h * 0.4, on, bp, { parent: g, three: true, s: pop(t + 0.2) }), t + 0.2));
      layers.push(from(text(`${g}, words`, plain(o.text), st.small, size, st.cardInk, [-w / 2 + h * 1.1, 0, 0], { align: "left", parent: g, three: true, anims: [up(t + 0.2, "words", { opacity: 0, x: 0.8 }, 0.5)] }), t + 0.2));
      sounds.push({ at: t + 0.05, name: st.slam ? "pop" : "swipe", vol: 0.35 });
    });
    return { layers, sounds, camera: "drift" };
  },
  /** Two sides: the losing one is struck through, the winning one lights up. */
  compare(s, st, F, at) {
    const { W, H, u } = F, tall = H > W, layers = [], w = tall ? F.w : F.w * 0.47, h = tall ? H * 0.27 : H * 0.56, t2 = Math.max(0.7, at(1, Math.min(1.3, F.d * 0.4))), good = "#19c37d", bad = "#ff4d4d";
    [s.left, s.right].forEach((side, i) => {
      const t = i ? t2 : 0.12, g = i ? "Right side" : "Left side", p = tall ? [W / 2, H * (i ? 0.66 : 0.34), 0] : [W * (i ? 0.745 : 0.255), H * 0.5, 0], face = i ? st.accent : st.card, ink = i ? (lum(st.accent) > 0.55 ? st.dark : "#ffffff") : st.cardInk;
      layers.push(from(group(g, [[t, [p[0], p[1] + 340 * u, -200]], [t + 0.6, p]], { three: true, rx: [[t, 48], [t + 0.7, 0]], s: i ? 100 : [[t2, [100, 100]], [t2 + 0.45, [92, 92]]], r: st.extrude ? (i ? 1.6 : -1.6) : 0 }), t));
      layers.push(from(rect(`${g}, face`, w, h, 40 * u, face, [0, 0, 0], { parent: g, three: true, o: i ? show(t, 0.1) : [[t, 0], [t + 0.1, 100, "lin"], [t2, 100, "lin"], [t2 + 0.4, 72, "lin"]], fx: punchy(st), mb: true }), t));
      const up1 = st.upper ? (v) => v.toUpperCase() : (v) => v, x0 = -w * 0.5 + 52 * u;
      const c = block(up1(plain(side.title)), st.big, { max: 190 * u, w: Math.min(w * 0.68, w - 290 * u), h: h * (side.sub ? 0.42 : 0.62), rows: 3, gap: 1.05 }), y0 = -((c.lines.length - 1) * c.size * 1.05) / 2 - (side.sub ? 38 * u : 0);
      c.lines.forEach((l, k) => layers.push(from(text(`${g}, title ${k + 1}`, l, st.big, c.size, ink, [x0, y0 + k * c.size * 1.05, 0], { align: "left", parent: g, three: true, anims: [up(t + 0.18, "words", { opacity: 0, y: 0.7 }, 0.5)] }), t + 0.18)));
      if (side.sub) { const sub = block(plain(side.sub), st.small, { max: 52 * u, w: Math.min(w * 0.7, w - 270 * u), h: h * 0.3, rows: 2, light: true }); sub.lines.forEach((l, k) => layers.push(from(text(`${g}, words ${k + 1}`, l, st.small, sub.size, ink, [x0, y0 + c.lines.length * c.size * 1.05 - c.size * 0.35 + 34 * u + k * sub.size * 1.2, 0], { light: true, align: "left", parent: g, three: true, o: 84, anims: [up(t + 0.35, "words", { opacity: 0, y: 0.5 }, 0.5)] }), t + 0.35))); }
      const mark = [w * 0.5 - 120 * u, 0, 0], mt = i ? t + 0.5 : t2;
      layers.push(from(round(`${g}, mark`, 140 * u, i ? good : bad, mark, { parent: g, three: true, s: pop(mt) }), mt));
      layers.push(from(icon(`${g}, sign`, i ? "check" : "x", 86 * u, "#ffffff", mark, { parent: g, three: true, trim: [[mt + 0.12, 0], [mt + 0.45, 100]] }), mt + 0.12));
    });
    return { layers, camera: "drift", sounds: [{ at: 0.2, name: "whoosh", vol: 0.35 }, { at: t2, name: "wrong", vol: 0.25 }, { at: t2 + 0.5, name: "ding", vol: 0.45 }] };
  },
  /** Bars that grow to their numbers. */
  chart(s, st, F, at) {
    const { W, H, u } = F, tall = H > W, layers = [], items = s.items.slice(0, 5).map((o) => ({ ...o, n: number(String(o.value)) || { pre: "", to: 0, dec: 0, commas: "", post: "" } })), n = items.length, top = Math.max(...items.map((o) => Math.abs(o.n.to))) || 1, w = Math.min(F.w, 960 * u), base = H * (tall ? 0.76 : 0.84), high = H * (tall ? 0.4 : 0.42), step = w / n, bw = step * 0.66, best = items.findIndex((o) => Math.abs(o.n.to) === top), sounds = [];
    if (s.title) layers.push(...heading(st, F, s.title, { y: H * (tall ? 0.19 : 0.17), h: H * 0.15, max: 200, at: 0.08, rows: 2 }).layers);
    layers.push(line("Floor", [[-w / 2, 0], [w / 2, 0]], st.ink, 5 * u, { p: [W / 2, base, 0], three: true, o: 40, trim: [[0.15, 0], [0.7, 100]] }));
    const vs = Math.min(100 * u, ...items.map((o) => (step * 0.94) / width(shown(o.n, o.n.to), st.big, 1))), ls = Math.min(50 * u, ...items.map((o) => (step * 0.95) / width(plain(o.text), st.small, 1)));
    items.forEach((o, i) => {
      const t = at(i, 0.35 + i * 0.22), x = W / 2 - w / 2 + step * (i + 0.5), h = Math.max(20 * u, (high * Math.abs(o.n.to)) / top), hot = i === best, ink = hot ? st.accent : st.slam ? "#ffffff" : mix(st.ink, st.bg, 0.55);
      layers.push(from(rect(`Bar ${i + 1}`, bw, h, Math.min(22 * u, h / 2), ink, [x, base, 0], { three: true, a: [0, h / 2], s: [[t, [100, 0]], [t + 0.55, [100, 105]], [t + 0.75, [100, 100], "io"]], fx: hot && st.glow ? [{ t: "glow", color: st.accent, r: 60 * u, a: 60 }] : punchy(st) }), t));
      layers.push(from(text(`Value ${i + 1}`, shown(o.n, o.n.to), st.big, vs, st.ink, [[t, [x, base - 50 * u, 0]], [t + 0.55, [x, base - h * 1.05 - vs * 0.75, 0]], [t + 0.75, [x, base - h - vs * 0.75, 0], "io"]], { three: true, count: { ...o.n, t, dur: 0.6 }, o: show(t), fx: st.extrude ? [{ t: "extrude", color: st.dark, d: vs * 0.08, angle: 135 }] : [] }), t));
      layers.push(from(text(`Name ${i + 1}`, plain(o.text), st.small, ls, st.ink, [x, base + 58 * u, 0], { three: true, anims: [up(t, "words", { opacity: 0, y: 0.6 }, 0.45)] }), t));
      sounds.push({ at: t + 0.1, name: hot ? "ding" : "pop", vol: 0.32 });
    });
    return { layers, sounds, camera: "drift" };
  },
  /** Steps along a line that draws itself. */
  steps(s, st, F, at) {
    const { W, H, u } = F, tall = H > W, items = s.items.slice(0, 4), n = items.length, layers = [], sounds = [], ts = items.map((_, i) => at(i, 0.3 + i * 0.5));
    if (s.title) layers.push(...heading(st, F, s.title, { y: H * (tall ? 0.19 : 0.17), h: H * 0.15, max: 200, at: 0.08, rows: 2 }).layers);
    const pts = items.map((_, i) => (tall ? [W * 0.5 - F.w / 2 + 90 * u, H * (0.36 + (0.46 * i) / Math.max(1, n - 1))] : [W * 0.5 - F.w / 2 + 140 * u + ((F.w - 280 * u) * i) / Math.max(1, n - 1), H * 0.55])), part = (i) => (i / Math.max(1, n - 1)) * 100;
    if (n > 1) {
      layers.push(line("Track", pts, st.ink, 10 * u, { p: [0, 0, 0], three: true, o: 16, trim: [[0.2, 0], [0.9, 100]] }));
      layers.push(line("Way", pts, st.accent, 10 * u, { p: [0, 0, 0], three: true, trim: ts.map((t, i) => [Math.max(0.05, t), part(i), "io"]), fx: st.glow ? [{ t: "glow", color: st.accent, r: 40 * u, a: 70 }] : [] }));
    }
    const max = tall ? F.w - 230 * u : (F.w / n) * 0.92, on = lum(st.accent) > 0.55 ? st.dark : "#ffffff";
    items.forEach((o, i) => {
      const t = ts[i], p = [...pts[i], 0], b = block(plain(o.text), st.small, { max: 78 * u, w: max, h: 200 * u, rows: 2, gap: 1.15 });
      layers.push(from(round(`Pulse ${i + 1}`, 150 * u, st.accent, p, { three: true, s: [[t, [60, 60]], [t + 0.7, [190, 190]]], o: [[t, 60], [t + 0.7, 0, "lin"]] }), t));
      layers.push(from(round(`Stop ${i + 1}`, 134 * u, st.accent, p, { three: true, s: pop(t), fx: punchy(st) }), t));
      layers.push(from(o.icon ? icon(`Icon ${i + 1}`, o.icon, 70 * u, on, p, { three: true, trim: [[t + 0.15, 0], [t + 0.6, 100]] }) : text(`Number ${i + 1}`, String(i + 1), st.big, 72 * u, on, p, { three: true, s: pop(t + 0.06) }), t + 0.06));
      b.lines.forEach((l, k) => { const y = tall ? p[1] + (k - (b.lines.length - 1) / 2) * b.size * 1.15 : p[1] + 130 * u + k * b.size * 1.15; layers.push(from(text(`Step ${i + 1}, line ${k + 1}`, l, st.small, b.size, st.ink, tall ? [p[0] + 120 * u, y, 0] : [p[0], y, 0], { align: tall ? "left" : "center", three: true, anims: [up(t + 0.1, "words", { opacity: 0, x: tall ? 0.7 : 0, y: tall ? 0 : 0.6, blur: 0.1 }, 0.5)] }), t + 0.1)); });
      sounds.push({ at: t, name: "pop", vol: 0.35 });
    });
    return { layers, sounds, camera: "drift" };
  },
  /** Chat messages. Those that start with > are answers. */
  chat(s, st, F, at) {
    const { W, H, u } = F, items = s.items.slice(0, 5), w = Math.min(F.w, 900 * u), layers = [], sounds = [], left = (W - w) / 2, made = items.map((o) => { const mine = /^>/.test(o.text), b = block(plain(o.text.replace(/^>\s*/, "")), st.small, { max: 64 * u, w: w * 0.74, h: H * 0.2, rows: 4, gap: 1.22, light: true }); return { mine, ...b, bw: Math.max(...b.lines.map((l) => width(l, st.small, b.size, true))) + 76 * u, bh: b.lines.length * b.size * 1.22 + 64 * u }; });
    const head = s.title ? heading(st, F, s.title, { y: H * 0.17, h: H * 0.13, max: 190, at: 0.08, rows: 2 }) : null, total = made.reduce((a, o) => a + o.bh + 30 * u, -30 * u);
    layers.push(...(head?.layers || []));
    let y = Math.max(H * (head ? 0.56 : 0.5) - total / 2, H * (head ? 0.27 : 0.08));
    made.forEach((o, i) => {
      const t = at(i, 0.3 + i * 0.7), g = `Message ${i + 1}`, x = o.mine ? left + w - o.bw / 2 : left + o.bw / 2, cy = y + o.bh / 2, face = o.mine ? st.accent : st.card, ink = o.mine ? (lum(st.accent) > 0.55 ? st.dark : "#ffffff") : st.cardInk;
      y += o.bh + 30 * u;
      layers.push(from(group(g, rise([x, cy, 0], t, 70 * u, 0.4), { three: true, s: pop(t) }), t));
      layers.push(from(rect(`${g}, bubble`, o.bw, o.bh, Math.min(o.bh / 2, 44 * u), face, [0, 0, 0], { parent: g, three: true, fx: punchy(st) }), t));
      o.lines.forEach((l, k) => layers.push(from(text(`${g}, line ${k + 1}`, l, st.small, o.size, ink, [-o.bw / 2 + 38 * u, (k - (o.lines.length - 1) / 2) * o.size * 1.22, 0], { light: true, align: "left", parent: g, three: true }), t)));
      sounds.push({ at: t, name: o.mine ? "swipe" : "pop", vol: 0.4 });
    });
    return { layers, sounds, camera: "push" };
  },
  /** The video shrinks into a card, with words beside it. */
  frame(s, st, F, at) {
    const { W, H, u } = F, tall = H > W, box = tall ? { x: W / 2, y: H * 0.665, w: F.w, h: H * 0.5, r: 56 * u } : { x: W * 0.72, y: H * 0.5, w: W * 0.42, h: H * 0.78, r: 44 * u };
    const room = tall ? { x: W / 2, y: H * (s.items?.length ? 0.17 : 0.22), h: H * (s.items?.length ? 0.18 : 0.26), w: F.w } : { x: W * 0.265, y: H * (s.items?.length ? 0.32 : 0.48), h: H * 0.42, w: W * 0.4 };
    const head = heading(st, F, s.text, { ...room, max: 230, at: 0.25, align: tall ? "center" : "left", three: false }), layers = [...head.layers], sounds = [{ at: 0.02, name: "whoosh", vol: 0.4 }];
    const chips = (s.items || []).slice(0, 3).map((o) => plain(o.text)), wide = tall ? F.w : room.w, size = Math.min(54 * u, (wide - chips.length * 86 * u) / Math.max(1, (tall ? chips.reduce((a, t) => a + width(t, st.small, 1), 0) : Math.max(0, ...chips.map((t) => width(t, st.small, 1)))))), ws = chips.map((t) => width(t, st.small, size) + 66 * u), row = ws.reduce((a, b) => a + b + 20 * u, -20 * u);
    chips.forEach((t0, i) => {
      const t = at(i, 0.7 + i * 0.3), w = ws[i], g = `Chip ${i + 1}`, p = tall ? [W / 2 - row / 2 + ws.slice(0, i).reduce((a, b) => a + b + 20 * u, 0) + w / 2, H * 0.335] : [room.x - room.w / 2 + w / 2, H * 0.62 + i * 116 * u];
      layers.push(from(group(g, p, { s: pop(t) }), t), from(rect(`${g}, face`, w, 96 * u, 48 * u, i % 2 ? st.accent : st.card, [0, 0], { parent: g, fx: punchy(st) }), t), from(text(`${g}, words`, t0, st.small, size, i % 2 ? (lum(st.accent) > 0.55 ? st.dark : "#ffffff") : st.cardInk, [0, 0], { parent: g }), t));
      sounds.push({ at: t, name: "pop", vol: 0.3 });
    });
    const under = [...backdrop(st, F), rect("Card shadow", box.w * 0.96, box.h * 0.96, box.r, st.dark, [box.x, box.y + 34 * u], { o: [[0.25, 0], [0.7, 45, "lin"]], fx: [{ t: "blur", v: 70 * u }] })];
    if (st.slam) under.push(rect("Card edge", box.w + 26 * u, box.h + 26 * u, box.r + 13 * u, st.extrude ? "#ffffff" : st.dark, [box.x, box.y], { r: [[0.15, 0], [0.6, 1.4]], s: [[0.1, [180, 180]], [0.6, [100, 100]]] }));
    return { layers, under, box, sounds };
  },
  /** A name or a fact in the corner, over the video. */
  label(s, st, F) {
    const { W, H, u } = F, tall = H > W, x = tall ? (W - F.w) / 2 : W * 0.06, y = H * (tall ? 0.2 : 0.78), t = st.upper ? s.text.toUpperCase() : s.text, size = Math.min(112 * u, (F.w * 0.8) / width(plain(t), st.big, 1)), sub = s.sub && Math.min(56 * u, (F.w * 0.8) / width(s.sub, st.small, 1, true)), w = Math.max(width(plain(t), st.big, size), s.sub ? width(s.sub, st.small, sub, true) : 0) + 100 * u, h = size * 1.1 + (s.sub ? sub * 1.5 : 0) + 56 * u, d = F.d, out = (v, to) => [[d - 0.4, v, "lin"], [d - 0.05, to, "in"]];
    return { over: true, layers: [
      group("Label", [[0, [x - w - 80 * u, y]], [0.5, [x, y]], ...out([x, y], [x - w - 80 * u, y])], { mb: true }),
      rect("Plate", w, h, st.slam ? 10 * u : 30 * u, st.card, [w / 2, 0], { parent: "Label", fx: punchy(st), mb: true }),
      rect("Edge", 16 * u, h, st.slam ? 0 : 8 * u, st.accent, [8 * u, 0], { parent: "Label", s: [[0.25, [100, 0]], [0.6, [100, 100]]] }),
      text("Name", plain(t), st.big, size, st.cardInk, [50 * u, s.sub ? -sub * 0.75 : 0], { align: "left", parent: "Label", anims: [up(0.2, "words", { opacity: 0, y: 0.8 }, 0.5)] }),
      ...(s.sub ? [text("Words", s.sub, st.small, sub, st.cardInk, [50 * u, size * 0.62], { light: true, align: "left", parent: "Label", o: 80, anims: [up(0.32, "words", { opacity: 0, y: 0.6 }, 0.5)] })] : []),
    ], sounds: [{ at: 0.05, name: "swipe", vol: 0.4 }] };
  },
  /** A picture of the user, large, with a title. */
  photo(s, st, F) {
    const { W, H, u } = F, p = s.picture, tall = H > W, max = tall ? [W * (s.cutout ? 1.02 : 0.84), H * 0.58] : [W * 0.5, H * 0.82], k = Math.min(max[0] / p.w, max[1] / p.h) * 100, h = (p.h * k) / 100, w = (p.w * k) / 100, at = tall ? [W / 2, s.cutout ? H - h / 2 : H * 0.64, 0] : [W * 0.72, s.cutout ? H - h / 2 : H * 0.5, 0];
    const head = heading(st, F, s.text, { y: H * (tall ? 0.2 : 0.46), x: tall ? W / 2 : W * 0.26, w: tall ? F.w : W * 0.42, h: H * (tall ? 0.24 : 0.5), max: 270, at: 0.3 }), size = [k, k], layers = [];
    if (!s.cutout) layers.push(from(rect("Picture edge", w + 34 * u, h + 34 * u, 14 * u, "#ffffff", [[0.08, [at[0], at[1] + H * 0.7, 40]], [0.7, [at[0], at[1], 40]]], { three: true, r: [[0.08, 14], [0.8, -2.5]], fx: punchy(st), mb: true }), 0.08));
    layers.push(from({ k: "photo", name: "Picture", item: p.item, w: p.w, h: p.h, p: [[0.08, [at[0], at[1] + H * 0.7, 30]], [0.7, at.with(2, 30)]], three: true, r: [[0.08, s.cutout ? 8 : 14], [0.8, s.cutout ? 0 : -2.5]], s: [[0.08, size.map((v) => v * 1.12)], [0.8, size], [Math.max(1, F.d), size.map((v) => v * 1.06), "lin"]], fx: s.cutout ? punchy(st) : [], mb: true }, 0.08));
    layers.push(...head.layers, ...tag(st, F, s.sub, head.bottom + 60 * u, head.end, { x: tall ? W / 2 : W * 0.26 }));
    return { layers, camera: st.slam ? "hit" : "push", sounds: [{ at: 0.1, name: "whoosh", vol: 0.45 }, { at: 0.5, name: st.slam ? "boom" : "pop", vol: 0.4 }] };
  },
  /** A scene that Claude lays out by itself. x, y and w are in hundredths of the picture. */
  custom(s, st, F, at) {
    const { W, H, u } = F, layers = [], sounds = [], C = { ink: st.ink, accent: st.accent, second: st.bg2, card: st.card, dark: st.dark, white: "#ffffff" };
    s.items.slice(0, 12).forEach((o, i) => {
      const t = at(i, 0.15 + i * 0.16), x = (W * o.x) / 100, y = (H * o.y) / 100, z = (o.depth || 0) * 110 * u, p = [x, y, z], w = (W * (o.w ?? 80)) / 100, h = (H * (o.h ?? 10)) / 100, name = `${i + 1} ${o.kind}`, turn = o.turn ?? 0, far = { left: [-W, 0], right: [W, 0], rise: [0, 160 * u], fall: [0, -H * 0.7] }[o.motion];
      const color = C[o.color] || st.ink, move = { three: true, r: turn, mb: true, o: show(t, 0.1) };
      if (o.motion === "slam") Object.assign(move, { r: [[t, turn - 10], [t + 0.28, turn]], s: [[t, [230, 230]], [t + 0.2, [93, 93], "in"], [t + 0.34, [104, 104], "io"], [t + 0.46, [100, 100], "io"]] });
      else if (o.motion === "pop") move.s = pop(t);
      else if (o.motion === "spin") Object.assign(move, { s: pop(t), ry: [[t, -120], [t + 0.8, 0]] });
      const place = far ? [[t, [x + far[0], y + far[1], z]], [t + 0.6, p]] : p;
      const words = (size) => {
        const key = { big: st.big, small: st.small, accent: st.alt || st.big }[o.font] || st.big, raw = st.upper && key === st.big ? o.text.toUpperCase() : o.text, b = block(plain(raw), key, { max: size, w, h: H * 0.6, rows: 5, gap: 1.06 }), lead = b.size * 1.06;
        b.lines.forEach((l, k) => {
          const yy = y + (k - (b.lines.length - 1) / 2) * lead, soft = !o.motion || o.motion === "blur" || o.motion === "rise";
          layers.push(from(text(`${name}, line ${k + 1}`, l, key, b.size, color, soft ? [x - (o.align === "left" ? w / 2 : 0), yy, z] : far ? [[t, [x + far[0], yy + far[1], z]], [t + 0.6 + k * 0.05, [x, yy, z]]] : [x, yy, z], { ...move, ...(soft && { o: 100, align: o.align === "left" ? "left" : "center", anims: [up(t + k * 0.1, st.slow || o.motion === "blur" ? "chars" : "words", o.motion === "blur" ? { opacity: 0, blur: 0.3 } : { opacity: 0, y: 0.9, blur: 0.1 }, 0.75)] }), light: o.font === "small" && size < 60 * u, fx: st.extrude && key === st.big ? [{ t: "extrude", color: st.dark, d: b.size * 0.07, angle: 135 }] : st.glow && o.color === "accent" ? [{ t: "glow", color: st.accent, r: b.size * 0.45, a: 60 }] : [], stroke: st.extrude && key === st.big ? { color: st.dark, w: b.size * 0.03 } : null }), t));
        });
      };
      if (o.kind === "text") words((o.size || 5) * 38 * u);
      else if (o.kind === "number") {
        const n = number(o.text) || { pre: "", to: 0, dec: 0, commas: "", post: o.text }, say = shown(n, n.to), size = Math.min((o.size || 7) * 38 * u, w / width(say, st.big, 1));
        layers.push(from(text(name, say, st.big, size, color, place, { ...move, count: { ...n, t, dur: 1 }, fx: st.extrude ? [{ t: "extrude", color: st.dark, d: size * 0.07, angle: 135 }] : [], stroke: st.extrude ? { color: st.dark, w: size * 0.03 } : null }), t));
      } else if (o.kind === "icon") layers.push(from(icon(name, o.icon, (o.size || 5) * 40 * u, color, place, { ...move, trim: [[t, 0], [t + 0.6, 100]] }), t));
      else if (o.kind === "box") layers.push(from(rect(name, w, h, (o.round ?? 20) * u, color, place, { ...move, fx: punchy(st) }), t));
      else if (o.kind === "circle") layers.push(from({ ...round(name, w, o.outline ? null : color, place, move), ...(o.outline && { line: { color, w: 9 * u }, trim: [[t, 0], [t + 0.8, 100]] }) }, t));
      else if (o.kind === "line") layers.push(from(line(name, [[-w / 2, 0], [w / 2, 0]], color, (o.size || 1) * 6 * u, { ...move, o: 100, p, trim: [[t, 0], [t + 0.6, 100]] }), t));
      else if (o.kind === "photo" && o.picture) {
        const q = o.picture, k = Math.min(w / q.w, (o.h ? h : H) / q.h) * 100, pw = (q.w * k) / 100, ph = (q.h * k) / 100, sized = move.s ? move.s.map(([a, v, e]) => [a, v.map((b) => (b * k) / 100), e].filter((b) => b !== undefined)) : [k, k];
        if (!q.cutout) layers.push(from(rect(`${name}, edge`, pw + 26 * u, ph + 26 * u, 12 * u, "#ffffff", place, { ...move, fx: punchy(st) }), t));
        layers.push(from({ k: "photo", name, item: q.item, w: q.w, h: q.h, p: place, ...move, s: sized }, t));
      }
      if (["slam", "pop", "left", "right", "fall", "spin"].includes(o.motion)) sounds.push({ at: t, name: o.motion === "slam" ? "boom" : o.motion === "pop" || o.motion === "spin" ? "pop" : "swipe", vol: 0.32 });
    });
    return { layers, sounds, camera: ["push", "drift", "hit"].includes(s.camera) ? s.camera : "push" };
  },
  /** The end: a button that a mouse pointer presses. */
  cta(s, st, F) {
    const { W, H, u } = F, head = heading(st, F, s.text, { y: H * 0.38, h: H * 0.3, max: 230, at: 0.1 }), t = st.upper ? s.button.toUpperCase() : s.button, size = Math.min(72 * u, (F.w * 0.72) / width(t, st.small, 1)), w = width(t, st.small, size) + 130 * u, h = size * 2.1, y = Math.max(H * 0.62, head.bottom + h), hit = Math.min(F.d - 0.7, 1.55), on = lum(st.accent) > 0.55 ? st.dark : "#ffffff", layers = [...head.layers];
    const pts = [[0, 0], [0, 118], [27, 92], [45, 134], [66, 125], [48, 84], [86, 84]].map(([a, b]) => [a * u, b * u]).map(([a, b]) => [a, b, a, b, a, b]);
    layers.push(from({ ...rect("Ring", w, h, h / 2, null, [W / 2, y, 0]), line: { color: st.accent, w: 8 * u }, three: true, s: [[hit, [100, 100]], [hit + 0.7, [135, 175]]], o: [[hit, 90], [hit + 0.7, 0, "lin"]] }, hit));
    layers.push(from(group("Button", [W / 2, y, 0], { three: true, s: [...pop(0.65), [hit - 0.08, [100, 100], "lin"], [hit, [90, 90], "in"], [hit + 0.14, [107, 107]], [hit + 0.32, [100, 100], "io"]] }), 0.65));
    layers.push(from(rect("Button, face", w, h, h / 2, st.accent, [0, 0, 0], { parent: "Button", three: true, fx: st.glow ? [{ t: "glow", color: st.accent, r: 70 * u, a: 65 }] : punchy(st) }), 0.65), from(text("Button, words", t, st.small, size, on, [0, 0, 0], { parent: "Button", three: true }), 0.65));
    layers.push(from({ k: "path", name: "Pointer", paths: [{ closed: true, pts }], fill: "#ffffff", line: { color: "#111111", w: 7 * u }, p: [[0.75, [W * 1.05, H * 0.98, -40]], [hit - 0.1, [W / 2 + w * 0.26, y + h * 0.05, -40], "io"]], three: true, s: [[hit - 0.08, [100, 100]], [hit, [80, 80], "in"], [hit + 0.2, [100, 100]]], fx: punchy(st), mb: true }, 0.75));
    if (s.sub) layers.push(...tag({ ...st, slam: false }, F, s.sub, y + h * 1.15, 0.95));
    layers.push(...burst(st, F, [W / 2, y], hit, w * 0.62));
    return { layers, camera: "push", sounds: [{ at: 0.65, name: "pop", vol: 0.4 }, { at: hit, name: "click", vol: 0.7 }, { at: hit + 0.08, name: "sparkle", vol: 0.35 }] };
  },
};
function badge(st, F, id, p, t) {
  const { u } = F, on = lum(st.accent) > 0.55 ? st.dark : "#ffffff";
  return [from(rect("Badge", 170 * u, 170 * u, st.slam ? 40 * u : 85 * u, st.accent, [...p, 0], { three: true, s: pop(t), r: [[t, -40], [t + 0.5, st.lean || 0]], fx: punchy(st) }), t), from(icon("Icon", id, 96 * u, on, [...p, 0], { three: true, r: st.lean || 0, trim: [[t + 0.15, 0], [t + 0.75, 100]] }), t + 0.15)];
}
/** Short lines that fly out from a place at the moment something lands. */
function burst(st, F, [x, y], t, R) {
  const { u } = F, all = Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * Math.PI * 2 + 0.2, c = Math.cos(a), s = Math.sin(a) * 0.8; return { closed: false, pts: [[c * R, s * R], [c * (R + 130 * u), s * (R + 130 * u)]] }; });
  return [from({ k: "path", name: "Burst", paths: all, line: { color: st.slam ? "#ffffff" : st.accent, w: 11 * u }, p: [x, y, 20], three: true, trim: [[t, 0], [t + 0.35, 100]], trimFrom: [[t + 0.08, 0], [t + 0.5, 100]], each: true }, t)];
}
/** A number the way people write it. The expression in host.jsx does the same. */
export function shown(n, v) {
  let [a, b] = Math.abs(v).toFixed(n.dec).split(".");
  if (n.commas === "in" && a.length > 3) a = `${a.slice(0, -3).replace(/\B(?=(\d\d)+(?!\d))/g, ",")},${a.slice(-3)}`; else if (n.commas) a = a.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${n.pre}${v < 0 ? "-" : ""}${a}${b ? `.${b}` : ""}${n.post}`;
}

/** The frame that scenes are designed in: u is one pixel of a 1080 wide phone video. */
export const frameOf = (W, H, d) => { const u = Math.min(W, H) / 1080; return { W, H, u, d, w: H > W ? W * 0.86 : Math.min(W * 0.8, 1560 * u) }; };

/** Everything about one scene: its layers, camera, sounds and what it does to the video. at: when each item is said, in the scene's time. */
export function makeScene(s, base, { W, H, d, times = [] }) {
  const F = frameOf(W, H, d), st = toned(base, s.tone);
  let last = 0;
  const at = (i, usual) => { last = Math.min(Math.max(times[i] ?? usual, i ? last + 0.18 : 0.12), Math.max(0.12, d - 0.5)); return last; };
  const made = SCENES[s.tpl](s, st, F, at), full = !made.over && !made.box, Z = W * 1.4, mid = [W / 2, H / 2];
  const camera = full && { zoom: Z, target: mid, p: made.camera === "hit" ? [[0, [...mid, -Z * 1.12]], [0.34, [...mid, -Z], "in"], [0.42, [mid[0] + 14 * F.u, mid[1] - 18 * F.u, -Z], "lin"], [0.5, [mid[0] - 10 * F.u, mid[1] + 9 * F.u, -Z], "lin"], [0.6, [...mid, -Z], "lin"], [Math.max(0.9, d), [...mid, -Z * 0.93], "lin"]]
    : made.camera === "drift" ? [[0, [mid[0] - 90 * F.u, mid[1] + 30 * F.u, -Z * 1.05]], [d, [mid[0] + 60 * F.u, mid[1] - 20 * F.u, -Z * 0.99], "lin"]]
      : [[0, [...mid, -Z * 1.1]], [Math.min(1.1, d * 0.6), [...mid, -Z], "out"], [d, [...mid, -Z * 0.95], "lin"]] };
  return { ...made, full, camera, layers: full ? [...backdrop(st, F), ...made.layers] : made.layers };
}
