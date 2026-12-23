// Everything that is painted on top of a video frame: captions, big words, and the person cut-out.
import { strongest, isStrong } from "./core.js?v=9";
import { ICONS } from "./icons.js?v=9";

const VISION = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0";
const PERSON_MODEL = "https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite";

/** Fonts to choose from. Poppins follows each one because it also covers Hindi. */
export const FONTS = {
  inter: { label: "Inter Tight", css: '"Inter Tight"', weight: 700, light: 500, tight: -0.045 },
  montserrat: { label: "Montserrat", css: "Montserrat", weight: 800, light: 700 },
  poppins: { label: "Poppins", css: "Poppins", weight: 800, light: 800 },
  anton: { label: "Anton", css: "Anton", weight: 400, light: 400 },
  bebas: { label: "Bebas Neue", css: '"Bebas Neue"', weight: 400, light: 400 },
  exo: { label: "Exo italic", css: '"Exo 2"', weight: 800, light: 800, italic: true },
  serif: { label: "Instrument Serif", css: '"Instrument Serif"', weight: 400, light: 400 },
  hand: { label: "Caveat (handwritten)", css: "Caveat", weight: 700, light: 700 },
};
const BIG_FONT = 'Anton, Poppins, Impact, sans-serif';

/** Load the fonts these texts need (canvas text does not trigger font loading by itself). */
export function loadFonts(text = "Aa", keys = Object.keys(FONTS)) {
  if (!document.fonts) return Promise.resolve();
  const want = ["400 40px Anton", "500 40px Poppins", "800 40px Poppins"];
  for (const k of keys) {
    const f = FONTS[k];
    for (const w of [f.weight, f.light]) want.push(`${f.italic ? "italic " : ""}${w} 40px ${f.css}`);
  }
  return Promise.all([...new Set(want)].map((f) => document.fonts.load(f, text).catch(() => {})));
}

// ---------- captions ----------
// A "look" is a caption style with the editor's changes applied:
// { layout, font, color, highlight, upper, glow 0..1, scale, y 0..1, ... }

export function setFont(ctx, key, size, light = false, italic = false) {
  const f = FONTS[key];
  ctx.font = `${f.italic || italic ? "italic " : ""}${light ? f.light : f.weight} ${size}px ${f.css}, Poppins, Arial, sans-serif`;
  ctx.letterSpacing = `${(f.tight || 0) * size}px`;
}
const fadeIn = (t, start, len = 0.14) => Math.min(1, Math.max(0, (t - start) / len + 0.15));
export const alpha = (hex, a) => hex + Math.round(Math.min(1, Math.max(0, a)) * 255).toString(16).padStart(2, "0");
const wordText = (w, upper) => (upper ? w.word.toUpperCase() : w.word);

export const isLight = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return (r * 0.299 + g * 0.587 + b * 0.114) / 255 > 0.55;
};
/** Glow in the text's own colour, or a soft dark shadow that keeps it readable. */
function lightUp(ctx, size, color, glow) {
  ctx.shadowColor = glow > 0.05 ? alpha(color, 0.35 + glow * 0.6) : isLight(color) ? "rgba(0,0,0,0.5)" : "rgba(255,255,255,0.5)";
  ctx.shadowBlur = size * (glow > 0.05 ? 0.12 + glow * 0.4 : 0.2);
}

/** Break words into lines no wider than maxW. measure(i) gives a word's width. */
function wrap(words, measure, space, maxW) {
  const lines = [];
  let cur = [], w = 0;
  words.forEach((_, i) => {
    const add = measure(i) + (cur.length ? space : 0);
    if (cur.length && w + add > maxW) { lines.push({ idx: cur, w }); cur = []; w = 0; }
    w += measure(i) + (cur.length ? space : 0);
    cur.push(i);
  });
  if (cur.length) lines.push({ idx: cur, w });
  return lines;
}

/**
 * Paint one caption. part is "all", or for a stack behind the person: "back" for the big word and what
 * comes before it (at look.behindY), then "front" for the words after it, over the body.
 */
export function drawCaption(ctx, cap, look, W, H, t, part = "all") {
  ctx.save();
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  const at = part === "front" ? null : cap.chunk.words.find((w) => w.at)?.at; // this caption was moved by itself
  if (at) look = { ...look, x: at[0], y: at[1], behindY: at[1] };
  ctx.translate(W * ((part === "front" ? look.frontX : look.x) - 0.5), 0);
  const draw = { line: drawLine, stack: drawStack, flow: drawFlow, duo: drawDuo, curve: drawCurve, count: drawCount }[look.layout];
  draw(ctx, cap, look, W, H, t, part);
  ctx.restore();
}

/** Plain lines with the spoken word highlighted. */
function drawLine(ctx, cap, look, W, H, t) {
  const short = Math.min(W, H), size = Math.round(short * look.size * look.scale);
  setFont(ctx, look.font, size);
  const words = cap.chunk.words.map((w) => wordText(w, look.upper));
  const space = ctx.measureText(" ").width, widths = words.map((w) => ctx.measureText(w).width);
  const lines = wrap(words, (i) => widths[i], space, W * 0.86), lineH = size * 1.3;
  lines.forEach((l, n) => {
    let x = (W - l.w) / 2;
    const y = H * look.y + lineH * (n + 0.5 - lines.length / 2);
    if (look.box) {
      const pad = size * 0.35;
      ctx.fillStyle = "rgba(0,0,0,0.68)";
      ctx.beginPath();
      ctx.roundRect(x - pad, y - lineH / 2, l.w + pad * 2, lineH, size * 0.25);
      ctx.fill();
    }
    for (const i of l.idx) {
      const active = i === cap.active, color = active ? look.highlight : look.color;
      ctx.save();
      ctx.translate(x + widths[i] / 2, y);
      if (active) ctx.scale(look.pop, look.pop);
      if (look.outline > 0) {
        ctx.shadowColor = "rgba(0,0,0,0.55)";
        ctx.shadowBlur = size * 0.15;
        ctx.shadowOffsetY = size * 0.05;
        ctx.lineJoin = "round";
        ctx.lineWidth = Math.max(2, short * look.outline);
        ctx.strokeStyle = "#000";
        ctx.strokeText(words[i], -widths[i] / 2, 0);
        ctx.shadowColor = "transparent";
      }
      if (active && look.glow > 0.05) lightUp(ctx, size, color, look.glow);
      ctx.fillStyle = color;
      ctx.fillText(words[i], -widths[i] / 2, 0);
      ctx.restore();
      x += widths[i] + space;
    }
  });
}

/** One big word with the small words tucked around it. */
function drawStack(ctx, cap, look, W, H, t, part) {
  const words = cap.chunk.words, short = Math.min(W, H), maxW = W * 0.86;
  let k = strongest(words);
  if (k < 0) k = words.reduce((a, w, i) => (w.word.length > words[a].word.length ? i : a), 0);
  ctx.textBaseline = "alphabetic";

  const line = (list, font, light, upper, size) => {
    const text = list.map((w) => wordText(w, upper)).join(" ");
    setFont(ctx, font, size, light);
    const wide = ctx.measureText(text).width;
    if (wide > maxW) setFont(ctx, font, size *= maxW / wide, light);
    const m = ctx.measureText(text);
    return { list, font, light, upper, size, w: m.width, up: m.actualBoundingBoxAscent, down: m.actualBoundingBoxDescent };
  };
  const paint = (l, x, base) => {
    setFont(ctx, l.font, l.size, l.light);
    const space = ctx.measureText(" ").width;
    ctx.fillStyle = look.color;
    lightUp(ctx, l.size, look.color, 0);
    for (const w of l.list) {
      ctx.globalAlpha = fadeIn(t, w.start);
      ctx.fillText(wordText(w, l.upper), x, base);
      x += ctx.measureText(wordText(w, l.upper)).width + space;
    }
  };

  const before = words.slice(0, k), after = words.slice(k + 1);
  if (part === "front") {
    if (after.length) {
      const l = line(after, look.font, false, look.upper, short * 0.12 * look.scale);
      paint(l, (W - l.w) / 2, H * look.frontY);
    }
    return;
  }
  const upper = look.upper || !!look.keyUpper;
  const key = line([words[k]], look.keyFont || look.font, false, upper, short * (look.keyMax || 0.24) * look.scale);
  const smallSize = Math.max(short * 0.062 * look.scale, Math.min(key.size * 0.4, short * 0.09));
  const top = before.length ? line(before, look.font, true, look.upper, smallSize) : null;
  const low = after.length && part === "all" ? line(after, look.font, true, look.upper, smallSize) : null;
  const gap = Math.max(key.size * 0.07, smallSize * 0.2), left = (W - key.w) / 2;
  const inside = (x, w) => Math.max(W * 0.05, Math.min(W * 0.95 - w, x));
  const base = H * (part === "back" ? look.behindY : look.y) + (key.up - key.down) / 2;
  if (top) paint(top, inside(left + key.size * 0.05, top.w), base - key.up - gap - top.down);
  if (low) paint(low, inside(left + key.w - low.w - key.size * 0.04, low.w), base + key.down + gap + low.up);

  const start = words[k].start, a = fadeIn(t, start, 0.2);
  const pop = 0.9 + 0.1 * (1 - (1 - a) ** 3); // the big word lands with a small pop
  ctx.translate(W / 2, base);
  ctx.scale(pop, pop);
  ctx.globalAlpha = fadeIn(t, start);
  setFont(ctx, key.font, key.size);
  lightUp(ctx, key.size, look.highlight, look.glow);
  ctx.fillStyle = look.highlight;
  if (look.metal) {
    const g = ctx.createLinearGradient(0, -key.up, 0, key.down);
    g.addColorStop(0, look.highlight);
    g.addColorStop(1, `color-mix(in srgb, ${look.highlight} 55%, #55595f)`);
    ctx.fillStyle = g;
  }
  ctx.fillText(wordText(words[k], upper), -key.w / 2, 0);
  if (look.strike) { // a quick hand-drawn line through the word
    const p = Math.min(1, Math.max(0, (t - start - 0.25) / 0.2)), x0 = -key.w * 0.54, x1 = x0 + key.w * 1.08 * p;
    if (p) {
      const y0 = -key.up * 0.62, slope = (key.up * 0.36) / (key.w * 1.08);
      ctx.shadowColor = "rgba(0,0,0,0.4)";
      ctx.shadowBlur = key.size * 0.05;
      ctx.fillStyle = look.color;
      ctx.beginPath(); // thick in the middle, thin at the ends
      ctx.moveTo(x0, y0);
      ctx.quadraticCurveTo((x0 + x1) / 2, y0 + (slope * (x1 - x0)) / 2 - key.size * 0.05, x1, y0 + slope * (x1 - x0));
      ctx.quadraticCurveTo((x0 + x1) / 2, y0 + (slope * (x1 - x0)) / 2 + key.size * 0.05, x0, y0);
      ctx.fill();
    }
  }
}

/** Words in a row: quiet ones small and slanted, strong ones big and glowing. */
function drawFlow(ctx, cap, look, W, H, t) {
  const size = Math.min(W, H) * 0.115 * look.scale, list = cap.chunk.words;
  const key = strongest(list), big = list.map((w, i) => isStrong(w.word) || (key < 0 && i === list.length - 1));
  const font = (i) => setFont(ctx, look.font, big[i] ? size : size * 0.72, !big[i], !big[i]);
  const text = list.map((w) => wordText(w, look.upper));
  const widths = text.map((s, i) => { font(i); return ctx.measureText(s).width; });
  const space = size * 0.2, lines = wrap(list, (i) => widths[i], space, W * 0.8);
  ctx.textBaseline = "alphabetic";
  lines.forEach((l, n) => {
    let x = (W - l.w) / 2;
    const y = H * look.y + size * (1.08 * (n + 0.5 - lines.length / 2) + 0.3);
    for (const i of l.idx) {
      const color = big[i] ? look.highlight : look.color, a = fadeIn(t, list[i].start);
      font(i);
      ctx.globalAlpha = a;
      ctx.fillStyle = color;
      lightUp(ctx, size, color, big[i] ? look.glow : look.glow * 0.3);
      ctx.fillText(text[i], x, y + (1 - a) * size * 0.15);
      if (big[i] && look.glow > 0.6) ctx.fillText(text[i], x, y); // a second pass makes the glow stronger
      x += widths[i] + space;
    }
  });
}

/** Two lines, the second in colour. */
function drawDuo(ctx, cap, look, W, H, t) {
  const words = cap.chunk.words, join = (list) => list.map((w) => wordText(w, look.upper)).join(" ");
  let cut = 0, best = Infinity; // split where the two lines come out closest in length
  for (let i = 1; i < words.length; i++) {
    const d = Math.abs(join(words.slice(0, i)).length - join(words.slice(i)).length);
    if (d < best) { best = d; cut = i; }
  }
  const lines = [words.slice(0, cut), words.slice(cut)].filter((l) => l.length);
  let size = Math.min(W, H) * 0.115 * look.scale;
  setFont(ctx, look.font, size);
  size *= Math.min(1, (W * 0.86) / Math.max(...lines.map((l) => ctx.measureText(join(l)).width)));
  setFont(ctx, look.font, size);
  const space = ctx.measureText(" ").width;
  lines.forEach((l, i) => {
    const w = ctx.measureText(join(l)).width, y = H * look.y + (i - (lines.length - 1) / 2) * size * 1.02;
    let x = (W - w) / 2;
    const last = i === lines.length - 1;
    ctx.fillStyle = look.color;
    if (last) {
      const g = ctx.createLinearGradient(x, 0, x + w, 0);
      g.addColorStop(0, look.highlight);
      g.addColorStop(0.5, `color-mix(in srgb, ${look.highlight} 62%, white)`);
      g.addColorStop(1, look.highlight);
      ctx.fillStyle = g;
    }
    lightUp(ctx, size, look.highlight, last ? look.glow : 0);
    for (const word of l) {
      const a = fadeIn(t, word.start), text = wordText(word, look.upper);
      ctx.globalAlpha = a;
      ctx.fillText(text, x - (1 - a) * size * 0.25, y); // slides in from the left
      x += ctx.measureText(text).width + space;
    }
  });
}

/** Lines bent into a gentle arch. Whole words are tilted, so Hindi letters stay joined. */
function drawCurve(ctx, cap, look, W, H, t) {
  const size = Math.min(W, H) * 0.125 * look.scale, list = cap.chunk.words;
  setFont(ctx, look.font, size);
  const text = list.map((w) => wordText(w, look.upper)), widths = text.map((s) => ctx.measureText(s).width);
  const space = ctx.measureText(" ").width, lines = wrap(list, (i) => widths[i], space, W * 0.72);
  const bend = (size * 0.75) / (W * 0.4) ** 2;
  lines.forEach((l, n) => {
    let x = -l.w / 2;
    const y = H * look.y + (n + 0.5 - lines.length / 2) * size * 0.98;
    for (const i of l.idx) {
      const mid = x + widths[i] / 2, a = fadeIn(t, list[i].start);
      ctx.save();
      ctx.translate(W / 2 + mid, y + bend * mid * mid);
      ctx.rotate(Math.atan(2 * bend * mid));
      ctx.scale(0.85 + 0.15 * a, 0.85 + 0.15 * a);
      ctx.globalAlpha = a;
      const color = i === cap.active ? look.highlight : look.color;
      ctx.fillStyle = color;
      lightUp(ctx, size, color, look.glow);
      ctx.fillText(text[i], -widths[i] / 2, 0);
      ctx.restore();
      x += widths[i] + space;
    }
  });
}

const NUMBERS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, "एक": 1, "दो": 2, "तीन": 3, "चार": 4, "पांच": 5, "पाँच": 5 };
/** "3", "50%", "₹500", "three" -> what to show big, or null. */
export function numberIn(word) {
  const digits = word.match(/[₹$€£]?[\d०-९][\d०-९.,]*[%xX+KkMm]?/);
  if (digits) return digits[0].replace(/[.,]+$/, "");
  const n = NUMBERS[word.toLowerCase().replace(/[^\p{L}\p{M}]/gu, "")];
  return n ? String(n) : null;
}

/** A huge number with the rest of the phrase beside it. Phrases without a number become a stack. */
function drawCount(ctx, cap, look, W, H, t, part) {
  const words = cap.chunk.words, k = words.findIndex((w) => numberIn(w.word));
  const rest = words.filter((_, i) => i !== k);
  if (k < 0 || !rest.length) return drawStack(ctx, cap, look, W, H, t, part);
  const short = Math.min(W, H), num = numberIn(words[k].word);
  let big = short * 0.4 * look.scale;
  setFont(ctx, "anton", big);
  const wide = ctx.measureText(num).width;
  if (wide > W * 0.42) setFont(ctx, "anton", big *= (W * 0.42) / wide);
  const nw = ctx.measureText(num).width, m = ctx.measureText(num);

  const size = short * 0.085 * look.scale, room = W * 0.86 - nw - size * 0.5, key = strongest(rest);
  const font = (i) => setFont(ctx, look.font, i === key ? size * 1.25 : size * 0.8, i !== key);
  const text = rest.map((w) => wordText(w, look.upper));
  const widths = text.map((s, i) => { font(i); return ctx.measureText(s).width; });
  // the strong word gets a line of its own
  const groups = [rest.slice(0, Math.max(0, key)), key < 0 ? rest : [rest[key]], key < 0 ? [] : rest.slice(key + 1)].filter((g) => g.length);
  const lines = groups.flatMap((g) => {
    const from = rest.indexOf(g[0]);
    return wrap(g, (i) => widths[from + i], size * 0.2, room).map((l) => ({ idx: l.idx.map((i) => i + from), w: l.w }));
  });
  const heights = lines.map((l) => (l.idx.includes(key) ? size * 1.35 : size));
  const textW = Math.max(...lines.map((l) => l.w)), x0 = (W - nw - size * 0.5 - textW) / 2, y0 = H * look.y;

  const a = fadeIn(t, words[k].start, 0.2);
  setFont(ctx, "anton", big);
  ctx.textBaseline = "alphabetic";
  ctx.globalAlpha = a;
  const g = ctx.createLinearGradient(0, y0 - big * 0.4, 0, y0 + big * 0.45);
  g.addColorStop(0, look.highlight);
  g.addColorStop(1, `color-mix(in srgb, ${look.highlight} 45%, black)`);
  ctx.fillStyle = g;
  lightUp(ctx, big, look.highlight, look.glow);
  ctx.fillText(num, x0, y0 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2 + (1 - a) * big * 0.2);
  ctx.textBaseline = "middle";
  let y = y0 - heights.reduce((p, h) => p + h, 0) / 2;
  lines.forEach((l, n) => {
    let x = x0 + nw + size * 0.5;
    y += heights[n] / 2;
    for (const i of l.idx) {
      const color = i === key ? look.highlight : look.color;
      font(i);
      ctx.globalAlpha = fadeIn(t, rest[i].start);
      ctx.fillStyle = color;
      lightUp(ctx, size, color, 0);
      ctx.fillText(text[i], x, y);
      x += widths[i] + size * 0.2;
    }
    y += heights[n] / 2;
  });
}

// ---------- icon card ----------
const iconPaths = {};
export function iconPath(name) {
  if (!iconPaths[name]) {
    iconPaths[name] = new Path2D();
    for (const d of ICONS[name] || ICONS.star) iconPaths[name].addPath(new Path2D(d));
  }
  return iconPaths[name];
}
/** A small tilted glass card with an icon and a label. g.x and g.y are its centre. */
export function drawCard(ctx, g, t, W, H) {
  const u = Math.min(W, H) * 0.27 * g.size, into = Math.min(1, Math.max(0, (t - g.start) / 0.35)), left = Math.min(1, Math.max(0, (g.end - t) / 0.2));
  const back = 1 + 2.2 * (into - 1) ** 3 + 1.2 * (into - 1) ** 2; // overshoots a little
  const side = g.x < 0.5 ? -1 : 1;
  ctx.save();
  ctx.globalAlpha = Math.min(into * 2, left);
  ctx.translate(W * g.x + side * (1 - back) * u, H * g.y + Math.sin((t - g.start) * 1.8) * u * 0.03);
  ctx.rotate(side * 0.11);
  ctx.scale(0.6 + 0.4 * back, 0.6 + 0.4 * back);
  ctx.shadowColor = alpha(g.color, 0.45);
  ctx.shadowBlur = u * 0.18;
  const fill = ctx.createLinearGradient(0, -u / 2, 0, u / 2);
  fill.addColorStop(0, "#2b2e31");
  fill.addColorStop(1, "#121314");
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(-u / 2, -u / 2, u, u, u * 0.2);
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.strokeStyle = alpha(g.color, 0.75);
  ctx.lineWidth = u * 0.014;
  ctx.stroke();
  const k = (u * 0.42) / 24;
  ctx.save();
  ctx.translate(-12 * k, -u * (g.text ? 0.34 : 0.21));
  ctx.scale(k, k);
  ctx.strokeStyle = g.color;
  ctx.lineWidth = 2;
  ctx.lineCap = ctx.lineJoin = "round";
  ctx.stroke(iconPath(g.icon));
  ctx.restore();
  if (g.text) {
    let size = u * 0.155;
    setFont(ctx, "inter", size);
    size *= Math.min(1, (u * 0.84) / ctx.measureText(g.text).width);
    setFont(ctx, "inter", size);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#fff";
    ctx.fillText(g.text, 0, u * 0.29);
  }
  ctx.restore();
}

// ---------- big word ----------
export function drawBigWord(ctx, g, t, W, H) {
  const text = g.text.toUpperCase();
  if (!text.trim()) return;
  ctx.save();
  ctx.font = `400 100px ${BIG_FONT}`;
  const size = Math.min(((W * 0.94) / ctx.measureText(text).width) * 100, H * 0.5) * g.size;
  ctx.font = `400 ${size}px ${BIG_FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  const m = ctx.measureText(text);
  const into = Math.min(1, Math.max(0, (t - g.start) / 0.22));
  const left = Math.min(1, Math.max(0, (g.end - t) / 0.12));
  const ease = 1 - (1 - into) ** 3;
  ctx.globalAlpha = Math.min(ease, left);
  ctx.translate(W * g.x, H * g.y);
  ctx.scale(1.18 - 0.18 * ease, 1.18 - 0.18 * ease);
  ctx.fillStyle = g.color;
  const base = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
  ctx.fillText(text, 0, base);
  if (g.echo) { // outlined repeats that fade away below
    const solid = ctx.globalAlpha, step = (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) * 1.08;
    ctx.strokeStyle = g.color;
    ctx.lineWidth = Math.max(1.5, size * 0.008);
    [0.5, 0.28, 0.14].forEach((a, i) => {
      ctx.globalAlpha = solid * a;
      ctx.strokeText(text, 0, base + step * (i + 1));
    });
  }
  ctx.restore();
}

// ---------- person cut-out ----------
let segmenter = null;
let loading = null;
const small = document.createElement("canvas"), smallCtx = small.getContext("2d", { willReadFrequently: true });
const mask = document.createElement("canvas"), maskCtx = mask.getContext("2d");
const person = document.createElement("canvas"), personCtx = person.getContext("2d");

export const personReady = () => !!segmenter;

export function loadPerson() {
  loading ||= (async () => {
    const { FilesetResolver, ImageSegmenter } = await import(`${VISION}/vision_bundle.mjs`);
    const files = await FilesetResolver.forVisionTasks(`${VISION}/wasm`);
    const make = (delegate) => ImageSegmenter.createFromOptions(files, {
      baseOptions: { modelAssetPath: PERSON_MODEL, delegate },
      runningMode: "IMAGE", outputConfidenceMasks: true, outputCategoryMask: false,
    });
    segmenter = await make("GPU").catch(() => make("CPU"));
  })().catch((err) => {
    loading = null; // allow another try
    throw err;
  });
  return loading;
}

/** Find the person in a frame. Returns { data, w, h } with 0..1 per pixel. */
function findPerson(frame) {
  const k = 256 / Math.max(frame.width, frame.height);
  const w = Math.round(frame.width * k), h = Math.round(frame.height * k);
  if (small.width !== w || small.height !== h) { small.width = w; small.height = h; }
  smallCtx.drawImage(frame, 0, 0, w, h);
  let out = null;
  segmenter.segment(small, (r) => {
    const m = r.confidenceMasks[0];
    out = { data: m.getAsFloat32Array().slice(), w: m.width, h: m.height };
  });
  return out;
}

/**
 * The person alone, cut out of the frame, on a transparent canvas of the same size.
 * tight trims the edge more, for when a new background would show a rim of the old one.
 */
export function cutOutPerson(frame, tight = false) {
  const from = tight ? 0.62 : 0.3, span = tight ? 0.33 : 0.45;
  const { data, w, h } = findPerson(frame);
  if (mask.width !== w || mask.height !== h) { mask.width = w; mask.height = h; }
  const img = maskCtx.createImageData(w, h);
  for (let i = 0; i < data.length; i++) {
    const v = Math.min(1, Math.max(0, (data[i] - from) / span)); // tighten the soft edge
    img.data[i * 4 + 3] = v * v * (3 - 2 * v) * 255;
  }
  maskCtx.putImageData(img, 0, 0);
  if (person.width !== frame.width || person.height !== frame.height) {
    person.width = frame.width;
    person.height = frame.height;
  }
  personCtx.globalCompositeOperation = "copy";
  personCtx.imageSmoothingQuality = "high";
  personCtx.drawImage(mask, 0, 0, person.width, person.height);
  personCtx.globalCompositeOperation = "source-in";
  personCtx.drawImage(frame, 0, 0);
  return person;
}

/** How far down the frame the head starts (0..1), or null if nobody is found. */
export function headTop(frame) {
  const { data, w, h } = findPerson(frame);
  for (let y = 0; y < h; y++) {
    let n = 0;
    for (let x = 0; x < w; x++) if (data[y * w + x] > 0.6) n++;
    if (n > w * 0.06) return y / h;
  }
  return null;
}
