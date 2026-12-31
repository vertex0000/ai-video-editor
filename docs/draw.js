// Everything that is painted on top of a video frame: captions, big words, and the person cut-out.
import { strongest, isStrong, graphemes } from "./core.js?v=34";
import { ICONS } from "./icons.js?v=34";
import { drawArt, isPicture } from "./art.js?v=34";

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
  oswald: { label: "Oswald", css: "Oswald", weight: 700, light: 500, note: "narrow" },
  archivo: { label: "Archivo Black", css: '"Archivo Black"', weight: 400, light: 400, note: "wide and heavy" },
  playfair: { label: "Playfair Display", css: '"Playfair Display"', weight: 800, light: 500, note: "elegant serif" },
  grotesk: { label: "Space Grotesk", css: '"Space Grotesk"', weight: 700, light: 500, note: "technical" },
  bangers: { label: "Bangers", css: "Bangers", weight: 400, light: 400, note: "comic" },
  marker: { label: "Permanent Marker", css: '"Permanent Marker"', weight: 400, light: 400, note: "rough marker" },
  script: { label: "Pacifico", css: "Pacifico", weight: 400, light: 400, note: "round script" },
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
    if (k === "serif") want.push(`italic 400 40px ${f.css}`); // it has an italic of its own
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
/** The same in another language: a quiet line. y: its middle. plate: how dark the ground under it is, 0 to 1. */
export function drawSecond(ctx, text, W, H, y, plate) {
  const size = Math.min(W, H) * 0.041;
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  setFont(ctx, "inter", size, true);
  const all = text.split(/\s+/), space = ctx.measureText(" ").width, lines = wrap(all, (i) => ctx.measureText(all[i]).width, space, W * 0.8).map((l) => ({ w: l.w, s: l.idx.map((i) => all[i]).join(" ") })), h = size * 1.32;
  lines.forEach((l, i) => {
    const at = y + (i - (lines.length - 1) / 2) * h;
    if (plate) {
      ctx.fillStyle = `rgba(8,9,14,${plate})`;
      ctx.beginPath();
      ctx.roundRect(W / 2 - l.w / 2 - size * 0.6, at - h / 2, l.w + size * 1.2, h, size * 0.3);
      ctx.fill();
    }
    ctx.shadowColor = "rgba(0,0,0,.75)";
    ctx.shadowBlur = size * 0.3;
    ctx.fillStyle = "#f4f4f6";
    ctx.fillText(l.s, W / 2, at);
    ctx.shadowColor = "transparent";
  });
  ctx.restore();
}
export function drawCaption(ctx, cap, look, W, H, t, part = "all") {
  ctx.save();
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  const at = part === "front" ? null : cap.chunk.words.find((w) => w.at)?.at; // this caption was moved by itself
  if (at) look = { ...look, x: at[0], y: at[1], behindY: at[1] };
  ctx.translate(W * ((part === "front" ? look.frontX : look.x) - 0.5), 0);
  const draw = { line: drawLine, stack: drawStack, flow: drawFlow, duo: drawDuo, curve: drawCurve, pill: drawPill, count: drawCount, note: drawNote, custom: drawCustom }[look.layout];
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

/** Dark words on a white pill; the spoken word sits on a coloured pill of its own. */
function drawPill(ctx, cap, look, W, H, t) {
  const size = Math.min(W, H) * look.size * look.scale, list = cap.chunk.words;
  setFont(ctx, look.font, size);
  const text = list.map((w) => wordText(w, look.upper)), widths = text.map((s) => ctx.measureText(s).width);
  const pad = size * 0.32, space = Math.max(size * 0.5, ctx.measureText(" ").width), high = size * 1.75;
  const sheet = (x, y, w, h, color) => { ctx.fillStyle = color; ctx.beginPath(); ctx.roundRect(x, y, w, h, h / 2); ctx.fill(); };
  wrap(list, (i) => widths[i], space, W * 0.8).forEach((l, n, all) => {
    const y = H * look.y + high * 1.06 * (n + 0.5 - all.length / 2);
    let x = (W - l.w) / 2;
    ctx.save();
    ctx.shadowColor = "rgba(40,10,40,0.25)";
    ctx.shadowBlur = size * 0.5;
    ctx.shadowOffsetY = size * 0.12;
    sheet(x - pad * 2, y - high / 2, l.w + pad * 4, high, "#ffffff");
    ctx.restore();
    for (const i of l.idx) {
      const active = i === cap.active, p = active ? fadeIn(t, list[i].start, 0.12) : 1;
      ctx.save();
      ctx.translate(x + widths[i] / 2, y);
      if (active) {
        ctx.scale(0.85 + 0.15 * p, 0.85 + 0.15 * p);
        sheet(-widths[i] / 2 - pad, -size * 0.67, widths[i] + pad * 2, size * 1.34, look.highlight);
      }
      ctx.fillStyle = active ? (isLight(look.highlight) ? "#1a1418" : "#ffffff") : look.color;
      ctx.fillText(text[i], -widths[i] / 2, size * 0.02);
      ctx.restore();
      x += widths[i] + space;
    }
  });
}

/** One big word with the small words tucked around it. */
function drawStack(ctx, cap, look, W, H, t, part) {
  const words = cap.chunk.words, short = Math.min(W, H), maxW = W * 0.86;
  let k = look.quiet ? -1 : strongest(words);
  const little = look.smallFont || look.font, grow = little === "hand" ? 1.45 : 1; // handwriting looks smaller than print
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

  if (k < 0) { // nothing but small words: they stay small
    if (part === "back") return;
    const l = line(words, little, false, look.upper, short * 0.08 * grow * look.scale);
    return paint(l, (W - l.w) / 2, H * (part === "front" ? look.frontY : look.y) + (l.up - l.down) / 2);
  }
  const before = words.slice(0, k), after = words.slice(k + 1);
  if (part === "front") {
    if (after.length) {
      const l = line(after, little, false, look.upper, short * (grow > 1 ? 0.15 : 0.12) * look.scale);
      paint(l, (W - l.w) / 2, H * look.frontY);
    }
    return;
  }
  const upper = look.upper || !!look.keyUpper;
  const key = line([words[k]], look.keyFont || look.font, false, upper, short * (look.keyMax || 0.24) * look.scale);
  const smallSize = Math.max(short * 0.062 * look.scale, Math.min(key.size * 0.4, short * 0.09)) * grow;
  const top = before.length ? line(before, little, true, look.upper, smallSize) : null;
  const low = after.length && part === "all" ? line(after, little, true, look.upper, smallSize) : null;
  const gap = Math.max(key.size * 0.07, smallSize * 0.2), left = (W - key.w) / 2;
  const inside = (x, w) => Math.max(W * 0.05, Math.min(W * 0.95 - w, x));
  // what stands above the big word stays inside the picture
  const base = Math.max(H * (part === "back" ? look.behindY : look.y) + (key.up - key.down) / 2, H * 0.05 + key.up + (top ? gap + top.up + top.down : 0));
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

/** One or two white words, and the rest under them in handwriting. */
function drawNote(ctx, cap, look, W, H, t) {
  const words = cap.chunk.words, short = Math.min(W, H), cut = words.length > 2 ? Math.min(2, words.length - 1) : words.length;
  const rows = [[words.slice(0, cut), look.font, short * 0.088, look.color], [words.slice(cut), "hand", short * 0.135, look.highlight]].filter(([list]) => list.length);
  ctx.textBaseline = "alphabetic";
  rows.forEach(([list, font, high, color], n) => {
    const text = list.map((w) => wordText(w, look.upper));
    let size = high * look.scale;
    setFont(ctx, font, size);
    const wide = ctx.measureText(text.join(" ")).width;
    if (wide > W * 0.84) setFont(ctx, font, size *= (W * 0.84) / wide);
    let x = (W - Math.min(wide, W * 0.84)) / 2;
    const y = H * look.y + short * look.scale * (rows.length > 1 ? (n ? 0.115 : 0) : 0.03);
    ctx.fillStyle = color;
    lightUp(ctx, size, color, n ? look.glow : 0);
    text.forEach((s, i) => {
      const a = fadeIn(t, list[i].start);
      ctx.globalAlpha = a;
      ctx.fillText(s, x, y + (1 - a) * size * 0.2);
      x += ctx.measureText(`${s} `).width;
    });
  });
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

const NUMBERS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, ek: 1, teen: 3, chaar: 4, paanch: 5, "एक": 1, "दो": 2, "तीन": 3, "चार": 4, "पांच": 5, "पाँच": 5 };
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

// ---------- captions made from pasted code (see recipe.js) ----------
const smooth = (p) => 1 - (1 - Math.min(1, Math.max(0, p))) ** 3;
const spring = (p) => { const q = Math.min(1, Math.max(0, p)); return 1 + 2.4 * (q - 1) ** 3 + 1.4 * (q - 1) ** 2; };
function sheet(ctx, x, y, w, h, b) {
  ctx.save();
  ctx.shadowColor = "transparent";
  ctx.globalAlpha *= b.opacity;
  ctx.fillStyle = b.color;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, (Math.min(w, h) / 2) * b.radius);
  ctx.fill();
  ctx.restore();
}

/** The settings of the recipe, with what was changed in the editor on top. */
function customLetters(look) {
  const { recipe: r, start } = look, own = { ...r.text }, key = { ...r.key }, active = { ...r.active };
  if (look.font !== start.font) { own.font = look.font; delete key.font; }
  if (look.color !== start.color) { own.color = look.color; delete own.gradient; }
  let { mark } = r;
  if (look.highlight !== start.highlight && look.paints) { // the colour lies behind the word, so the word has to be readable on it
    const ink = isLight(look.highlight) ? "#101114" : "#ffffff";
    if (look.paints === "mark") mark = { ...mark, color: look.highlight };
    for (const o of [key, active]) {
      if (look.paints === "box" && o.box) { o.box = { ...o.box, color: look.highlight }; o.color = ink; }
      if (look.paints === "mark" && mark.type === "marker" && o.color) o.color = ink;
    }
  } else if (look.highlight !== start.highlight) {
    for (const o of [key, active]) if (o.color || o.gradient) { o.color = look.highlight; delete o.gradient; }
  }
  if (look.upper !== start.upper) { own.upper = look.upper; delete key.upper; }
  if (look.glow !== start.glow) for (const o of [own, key, active]) if (o.glow || o === own) o.glow = { ...o.glow, strength: look.glow * (start.glow ? (o.glow?.strength || 0) / start.glow : 1) };
  return { own, key: { ...own, ...(key.color && !key.gradient ? { gradient: undefined } : {}), ...key }, active, mark };
}

function drawCustom(ctx, cap, look, W, H, t, part) {
  if (part === "front") return; // behind the person all of it is at the back
  const { own, key, active, mark } = customLetters(look), r = { ...look.recipe, mark }, list = cap.chunk.words, short = Math.min(W, H), maxW = W * r.width;
  let k = strongest(list);
  if (k < 0) k = list.reduce((a, w, i) => (w.word.length > list[a].word.length ? i : a), 0);
  const font = (st, size) => {
    setFont(ctx, st.font || "inter", size, st.weight === "normal", st.italic);
    if (st.spacing) ctx.letterSpacing = `${st.spacing * size}px`;
  };
  const items = list.map((w, i) => {
    const turn = r.words?.length && r.words[i % r.words.length]; // a style of its own for the first word, the second, ...
    const st = r.key && i === k ? key : turn ? { ...own, ...(turn.color ? { gradient: undefined } : {}), ...turn } : own, s = wordText(w, st.upper);
    let size = (st.size || 0.08) * short * look.scale;
    font(st, size);
    let wide = ctx.measureText(s).width;
    if (wide > maxW) { size *= maxW / wide; wide = maxW; }
    font(st, size);
    return { w, st: i === cap.active && r.active ? { ...st, ...(active.color && !active.gradient ? { gradient: undefined } : {}), ...active, font: st.font, size: st.size } : st, s, size, wide, space: ctx.measureText(" ").width, i };
  });
  const flow = (from, to) => { // words of any size, broken into lines
    const lines = [];
    let x = 0;
    for (const o of items.slice(from, to)) {
      const gap = x ? Math.max(o.space, 0.18 * o.size) : 0;
      if (!x || x + gap + o.wide > maxW) { lines.push({ all: [o], w: o.wide }); x = o.wide; } else { x += gap + o.wide; lines.at(-1).all.push(o); lines.at(-1).w = x; }
    }
    return lines;
  };
  const lines = r.arrange === "stacked" ? items.map((o) => ({ all: [o], w: o.wide })) : r.arrange === "keyline" ? [...flow(0, k), ...flow(k, k + 1), ...flow(k + 1)] : flow(0);
  for (const l of lines) { l.size = Math.max(...l.all.map((o) => o.size * (o.st.stretch || 1))); l.h = l.size * r.lineGap; }
  const high = lines.reduce((a, l) => a + l.h, 0), wide = Math.max(...lines.map((l) => l.w));
  ctx.translate(W / 2, H * (part === "back" ? look.behindY : look.y));
  ctx.rotate((r.tilt * Math.PI) / 180);
  if (r.box) { const pad = lines[0].size * r.box.pad; sheet(ctx, -wide / 2 - pad * 1.4, -high / 2 - pad, wide + pad * 2.8, high + pad * 2, r.box); }
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  let y = -high / 2;
  for (const l of lines) {
    let x = r.align === "left" ? -wide / 2 : r.align === "right" ? wide / 2 - l.w : -l.w / 2;
    const base = y + l.h / 2 + l.size * 0.35;
    l.all.forEach((o, n) => {
      if (n) x += Math.max(o.space, 0.18 * o.size);
      drawWord(ctx, o, x + o.wide / 2, base, r, font, t, k, cap.active);
      x += o.wide;
    });
    y += l.h;
  }
}
function drawWord(ctx, o, x, y, r, font, t, k, now) {
  const { st, s, size, wide } = o, p = r.enter === "none" ? 1 : (t - o.w.start + 0.03) / r.enterTime;
  if (p <= 0) return;
  const q = smooth(p), fill = st.color || "#ffffff", mid = -size * 0.35;
  ctx.save();
  ctx.globalAlpha *= (st.opacity ?? 1) * (r.enter === "none" || r.enter === "type" ? 1 : q);
  ctx.translate(x, y + mid);
  if (st.tilt) ctx.rotate((st.tilt * Math.PI) / 180);
  if (r.enter === "blur" && p < 1) { ctx.translate(0, (1 - q) * size * 0.12); ctx.filter = `blur(${((1 - q) * size * 0.14).toFixed(1)}px)`; }
  else if (r.enter === "rise") ctx.translate(0, (1 - q) * size * 0.6);
  else if (r.enter === "drop") ctx.translate(0, (q - 1) * size * 0.8);
  else if (r.enter === "slide") ctx.translate((q - 1) * size, 0);
  else if (r.enter === "pop") ctx.scale(0.5 + 0.5 * spring(p), 0.5 + 0.5 * spring(p));
  else if (r.enter === "zoom") ctx.scale(2 - q, 2 - q);
  else if (r.enter === "swing") ctx.rotate((1 - spring(p)) * -0.35);
  if (st.pop) ctx.scale(st.pop, st.pop);
  ctx.scale(1, st.stretch || 1);
  if (st.box) sheet(ctx, -wide / 2 - size * st.box.pad, mid - size * (0.25 + st.box.pad * 0.6), wide + size * st.box.pad * 2, size * (1.2 + st.box.pad * 1.2), st.box);
  const mark = r.mark && o.i === (r.mark.on === "active" ? now : k) ? r.mark : null, m = smooth((t - o.w.start - 0.12) / 0.3), thick = mark && size * mark.width;
  const stroke = () => {
    ctx.save();
    ctx.shadowColor = "transparent";
    ctx.strokeStyle = ctx.fillStyle = mark.color || fill;
    ctx.lineWidth = thick;
    ctx.lineCap = "round";
    ctx.beginPath();
    if (mark.type === "marker") ctx.fillRect(-wide / 2 - size * 0.1, -mid - size * 0.78, (wide + size * 0.2) * m, size * 0.92);
    else if (mark.type === "circle") ctx.ellipse(0, 0, wide / 2 + size * 0.28, size * 0.68, -0.05, -2.2, -2.2 + Math.PI * 2.1 * m);
    else { const at = mark.type === "strike" ? 0 : size * 0.52 + thick / 2; ctx.moveTo(-wide / 2, at); ctx.lineTo(-wide / 2 + wide * m, at); }
    if (m > 0 && mark.type !== "marker") ctx.stroke();
    ctx.restore();
  };
  if (mark?.type === "marker") stroke();
  font(st, size);
  let shown = s;
  if (r.enter === "type" && p < 1) { const parts = graphemes(s); shown = parts.slice(0, Math.ceil(parts.length * p)).join(""); ctx.textAlign = "left"; }
  const at = shown === s ? 0 : -wide / 2, base = -mid;
  if (shown === s) ctx.textAlign = "center";
  if (st.shadow) {
    ctx.shadowColor = alpha(st.shadow.color, st.shadow.opacity);
    ctx.shadowBlur = size * st.shadow.blur;
    ctx.shadowOffsetX = size * st.shadow.x;
    ctx.shadowOffsetY = size * st.shadow.y;
  }
  if (st.outline?.width) {
    ctx.lineJoin = "round";
    ctx.lineWidth = size * st.outline.width * 2;
    ctx.strokeStyle = st.outline.color;
    ctx.strokeText(shown, at, base);
    ctx.shadowColor = "transparent";
  }
  ctx.fillStyle = fill;
  if (st.gradient) {
    const g = ctx.createLinearGradient(0, base - size * 0.75, 0, base + size * 0.05);
    st.gradient.forEach((c, i) => g.addColorStop(i / (st.gradient.length - 1), c));
    ctx.fillStyle = g;
  }
  ctx.fillText(shown, at, base);
  if (st.glow?.strength > 0.03) {
    ctx.shadowOffsetX = ctx.shadowOffsetY = 0;
    ctx.shadowColor = alpha(st.glow.color || fill, 0.4 + st.glow.strength * 0.6);
    ctx.shadowBlur = size * (0.1 + st.glow.strength * 0.5);
    ctx.fillText(shown, at, base);
    if (st.glow.strength > 0.6) ctx.fillText(shown, at, base);
  }
  if (mark && mark.type !== "marker") stroke();
  ctx.restore();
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
  if (isPicture(g.icon)) return drawPicture(ctx, g, t, W, H);
  const u = Math.min(W, H) * 0.27 * g.size, into = Math.min(1, Math.max(0, (t - g.start) / 0.35)), left = Math.min(1, Math.max(0, (g.end - t) / 0.2));
  const back = g.soft ? 1 - (1 - into) ** 3 : 1 + 2.2 * (into - 1) ** 3 + 1.2 * (into - 1) ** 2; // overshoots a little
  const side = g.x < 0.5 ? -1 : 1;
  ctx.save();
  ctx.globalAlpha = Math.min(into * 2, left);
  if (g.soft) { // arrives quietly and stands straight
    ctx.translate(W * g.x, H * g.y + (1 - back) * u * 0.2);
    ctx.scale(0.92 + 0.08 * back, 0.92 + 0.08 * back);
  } else {
    ctx.translate(W * g.x + side * (1 - back) * u, H * g.y + Math.sin((t - g.start) * 1.8) * u * 0.03);
    ctx.rotate(side * 0.11);
    ctx.scale(0.6 + 0.4 * back, 0.6 + 0.4 * back);
  }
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

/** A coloured picture that lands by itself, with a short label under it. It settles once and then stands still. */
function drawPicture(ctx, g, t, W, H) {
  const u = Math.min(W, H) * 0.27 * g.size, into = Math.min(1, Math.max(0, (t - g.start) / (g.soft ? 0.8 : 0.4))), left = Math.min(1, Math.max(0, (g.end - t) / (g.soft ? 0.35 : 0.18)));
  const back = g.soft ? 1 - (1 - into) ** 5 : 1 + 2.4 * (into - 1) ** 3 + 1.4 * (into - 1) ** 2, high = g.text ? u * 0.74 : u * 0.9; // overshoots a little
  ctx.save();
  ctx.globalAlpha = Math.min(into * 3, left);
  ctx.translate(W * g.x, H * g.y);
  ctx.save();
  ctx.translate(0, g.text ? -u * 0.13 : 0);
  if (g.soft) ctx.translate(0, (1 - back) * u * 0.18);
  else ctx.rotate((1 - back) * (g.x < 0.5 ? -0.5 : 0.5));
  const small = g.soft ? 0.88 : 0.35, now = Math.max(0.01, small + (1 - small) * back) * (0.85 + 0.15 * left);
  ctx.scale(now, now);
  ctx.shadowColor = "rgba(0,0,0,0.38)";
  ctx.shadowBlur = g.icon === "drawn" ? 0 : u * 0.12; // a drawing has many shapes, and each would throw a shadow on the others
  ctx.shadowOffsetY = g.icon === "drawn" ? 0 : u * 0.045;
  drawArt(ctx, g, high);
  ctx.restore();
  if (g.text) {
    const a = Math.min(1, Math.max(0, (t - g.start - 0.14) / 0.2));
    let size = u * 0.17;
    setFont(ctx, "inter", size);
    size *= Math.min(1, (u * 1.15) / ctx.measureText(g.text).width);
    setFont(ctx, "inter", size);
    ctx.globalAlpha = Math.min(a, left);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.shadowColor = "rgba(0,0,0,0.6)";
    ctx.shadowBlur = size * 0.35;
    ctx.fillStyle = "#ffffff";
    ctx.fillText(g.text, 0, u * 0.39 + (1 - a) * size * 0.4);
  }
  ctx.restore();
}

// ---------- big word ----------
export function drawBigWord(ctx, g, t, W, H) {
  const text = g.soft ? g.text : g.text.toUpperCase(), big = (px) => (g.soft ? setFont(ctx, "inter", px) : (ctx.font = `400 ${px}px ${BIG_FONT}`));
  if (!text.trim()) return;
  ctx.save();
  big(100);
  const size = Math.min(((W * (g.soft ? 0.86 : 0.94)) / ctx.measureText(text).width) * 100, H * (g.soft ? 0.2 : 0.5)) * g.size;
  big(size);
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  const m = ctx.measureText(text);
  const into = Math.min(1, Math.max(0, (t - g.start) / (g.soft ? 0.9 : 0.22)));
  const left = Math.min(1, Math.max(0, (g.end - t) / (g.soft ? 0.35 : 0.12)));
  const ease = 1 - (1 - into) ** (g.soft ? 5 : 3), from = g.soft ? 0.94 : 1.18;
  ctx.globalAlpha = Math.min(ease, left);
  const over = g.sub ? Math.min(Math.max(size * 0.3, Math.min(W, H) * 0.1), Math.min(W, H) * 0.15) * 1.1 : 0; // room for the words above it
  ctx.translate(W * g.x, over ? Math.max(H * g.y, H * 0.05 + over + (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) / 2) : H * g.y);
  ctx.scale(from + (1 - from) * ease, from + (1 - from) * ease);
  if (into < 1) ctx.filter = `blur(${((1 - ease) * size * 0.05).toFixed(1)}px)`;
  ctx.fillStyle = g.color;
  const base = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
  ctx.fillText(text, 0, base);
  if (g.sub) { // a few handwritten words on top of it
    const font = ctx.font, high = Math.min(Math.max(size * 0.3, Math.min(W, H) * 0.1), Math.min(W, H) * 0.15);
    setFont(ctx, g.soft ? "inter" : "hand", g.soft ? high * 0.6 : high, g.soft);
    ctx.shadowColor = "rgba(0,0,0,0.45)";
    ctx.shadowBlur = high * 0.2;
    ctx.fillText(g.sub, 0, base - m.actualBoundingBoxAscent - high * 0.22, W * 0.9);
    ctx.shadowColor = "transparent";
    ctx.font = font;
    ctx.letterSpacing = "0px";
  }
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
let better = null, betterLoading = null, tried = false; // a slower one with much cleaner edges, for whole shots
const BETTER_MODEL = "https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite"; // Google, Apache-2.0

/** Is it decided which one whole shots get? */
export const fineReady = () => tried;
/** fine: also the one for whole shots. Without it they get the quick one. */
export function loadPerson(fine = false) {
  if (fine) return loadPerson().then(() => (betterLoading ||= makeSegmenter(BETTER_MODEL).then((s) => { better = s; }, (err) => { console.warn(err); betterLoading = null; }).then(() => { tried = true; })));
  loading ||= makeSegmenter(PERSON_MODEL).then((s) => { segmenter = s; }).catch((err) => {
    loading = null; // allow another try
    throw err;
  });
  return loading;
}
async function makeSegmenter(model) {
  const { FilesetResolver, ImageSegmenter } = await import(`${VISION}/vision_bundle.mjs`);
  const files = await FilesetResolver.forVisionTasks(`${VISION}/wasm`);
  const make = (delegate) => ImageSegmenter.createFromOptions(files, {
    baseOptions: { modelAssetPath: model, delegate },
    runningMode: "IMAGE", outputConfidenceMasks: true, outputCategoryMask: false,
  });
  return make("GPU").catch(() => make("CPU"));
}
/** Like findPerson, with the finer AI if it is there. */
export function findFine(frame) {
  if (!better) return findPerson(frame);
  const k = 512 / Math.max(frame.width, frame.height), w = Math.round(frame.width * k), h = Math.round(frame.height * k);
  if (small.width !== w || small.height !== h) { small.width = w; small.height = h; }
  smallCtx.drawImage(frame, 0, 0, w, h);
  let out = null;
  better.segment(small, (r) => {
    const m = r.confidenceMasks[0]; // the background; everything else is the person
    out = { data: m.getAsFloat32Array().map((v) => 1 - v), w: m.width, h: m.height };
  });
  return out;
}

const closeUp = document.createElement("canvas"), closeCtx = closeUp.getContext("2d", { willReadFrequently: true });
closeUp.width = closeUp.height = 256; // what this AI works with
/** Only a part of the frame, [left, top, width, height] in pixels, so that the edge is found much more exactly. Null without the finer AI. */
export function findFineIn(frame, [x, y, w, h]) {
  if (!better || w < 8 || h < 8) return null;
  closeCtx.imageSmoothingQuality = "high";
  closeCtx.drawImage(frame, x, y, w, h, 0, 0, 256, 256);
  let out = null;
  better.segment(closeUp, (r) => { const m = r.confidenceMasks[0]; out = { data: m.getAsFloat32Array().map((v) => 1 - v), w: m.width, h: m.height }; });
  return out;
}

/** Find the person in a frame. Returns { data, w, h } with 0..1 per pixel. */
// The thing at one point of a picture, such as a product
const THING_MODEL = "https://storage.googleapis.com/mediapipe-models/interactive_segmenter/magic_touch/float32/1/magic_touch.tflite";
let thingAI = null, thingLoading = null;
export const thingReady = () => !!thingAI;
/** Never fails: without it the camera moves the whole picture. */
export function loadThing() {
  thingLoading ||= (async () => {
    const { FilesetResolver, InteractiveSegmenterLegacy: Tap } = await import(`${VISION}/vision_bundle.mjs`), files = await FilesetResolver.forVisionTasks(`${VISION}/wasm`);
    thingAI = await Tap.createFromOptions(files, { baseOptions: { modelAssetPath: THING_MODEL, delegate: "CPU" }, outputConfidenceMasks: true, outputCategoryMask: false });
  })().catch((err) => { console.warn(err); thingLoading = null; });
  return thingLoading;
}
export function findThing(frame, [x, y]) {
  const k = 512 / Math.max(frame.width, frame.height), w = Math.round(frame.width * k), h = Math.round(frame.height * k);
  if (small.width !== w || small.height !== h) { small.width = w; small.height = h; }
  smallCtx.drawImage(frame, 0, 0, w, h);
  let out = null;
  thingAI.segment(small, { keypoint: { x, y } }, (r) => { const m = r.confidenceMasks.at(-1); out = { data: m.getAsFloat32Array().slice(), w: m.width, h: m.height }; });
  return out;
}
export function findPerson(frame) {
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
