// Everything that is painted on top of a video frame: captions, big words, and the person cut-out.
import { strongest } from "./core.js?v=7";

const VISION = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0";
const PERSON_MODEL = "https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite";

const CAPTION_FONT = 'Montserrat, Poppins, "Arial Black", Arial, sans-serif'; // Poppins covers Hindi
const STACK_FONT = '"Inter Tight", Poppins, "Helvetica Neue", Arial, sans-serif';
const DUO_FONT = '"Exo 2", Poppins, "Arial Black", Arial, sans-serif';
const BIG_FONT = 'Anton, Poppins, Impact, sans-serif';

/** Load the fonts these texts need (canvas text does not trigger font loading by itself). */
export function loadFonts(text = "Aa") {
  if (!document.fonts) return Promise.resolve();
  const fonts = ["700 40px Montserrat", "800 40px Montserrat", "900 40px Montserrat", "400 40px Anton", "800 40px Poppins",
    "500 40px 'Inter Tight'", "700 40px 'Inter Tight'", "italic 800 40px 'Exo 2'"];
  return Promise.all(fonts.map((f) => document.fonts.load(f, text).catch(() => {})));
}

// ---------- captions ----------
export function drawCaption(ctx, cap, st, W, H, opts) {
  if (!cap) return;
  const short = Math.min(W, H);
  const size = Math.round(short * st.size);
  ctx.font = `${st.font} ${size}px ${CAPTION_FONT}`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  const words = cap.chunk.words.map((w) => (st.upper ? w.word.toUpperCase() : w.word));
  const space = ctx.measureText(" ").width;
  const widths = words.map((w) => ctx.measureText(w).width);
  const maxW = W * 0.86;

  const lines = [];
  let cur = [], curW = 0;
  words.forEach((_, i) => {
    const add = (cur.length ? space : 0) + widths[i];
    if (cur.length && curW + add > maxW) { lines.push(cur); cur = []; curW = 0; }
    curW += (cur.length ? space : 0) + widths[i];
    cur.push(i);
  });
  if (cur.length) lines.push(cur);

  const lineH = size * 1.3;
  const blockH = lines.length * lineH;
  const centerY = opts.position === "top" ? H * 0.16 : opts.position === "middle" ? H * 0.5 : H * (H > W ? 0.72 : 0.84);
  const hl = st.highlight ? opts.highlight || st.highlight : null;

  lines.forEach((idxs, li) => {
    const lineW = idxs.reduce((a, i) => a + widths[i], 0) + space * (idxs.length - 1);
    let x = (W - lineW) / 2;
    const y = centerY - blockH / 2 + lineH * (li + 0.5);
    if (st.box) {
      const pad = size * 0.35;
      ctx.fillStyle = "rgba(0,0,0,0.68)";
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x - pad, y - lineH / 2, lineW + pad * 2, lineH, size * 0.25);
      else ctx.rect(x - pad, y - lineH / 2, lineW + pad * 2, lineH);
      ctx.fill();
    }
    for (const i of idxs) {
      const active = i === cap.active;
      const scale = active ? st.pop : 1;
      ctx.save();
      ctx.translate(x + widths[i] / 2, y);
      if (scale !== 1) ctx.scale(scale, scale);
      const dx = -widths[i] / 2;
      if (st.outline > 0) {
        if (st.shadow) {
          ctx.shadowColor = "rgba(0,0,0,0.55)";
          ctx.shadowBlur = size * 0.15;
          ctx.shadowOffsetY = size * 0.05;
        }
        ctx.lineJoin = "round";
        ctx.lineWidth = Math.max(2, short * st.outline);
        ctx.strokeStyle = "#000";
        ctx.strokeText(words[i], dx, 0);
        ctx.shadowColor = "transparent";
      } else if (st.shadow) {
        ctx.shadowColor = "rgba(0,0,0,0.6)";
        ctx.shadowBlur = size * 0.15;
      }
      ctx.fillStyle = active && hl ? hl : st.color;
      ctx.fillText(words[i], dx, 0);
      ctx.restore();
      x += widths[i] + space;
    }
  });
}

const fadeIn = (t, start, len = 0.14) => Math.min(1, Math.max(0, (t - start) / len + 0.15));

/**
 * One big coloured word with the small words tucked around it.
 * part "all" draws everything at centre height y. For the look behind a person, "back" draws the big
 * word and what comes before it, and "front" draws the words after it, to go over the body.
 */
export function drawStack(ctx, cap, st, W, H, opts, t, y, part = "all") {
  const words = cap.chunk.words, short = Math.min(W, H), maxW = W * 0.86;
  let k = strongest(words);
  if (k < 0) k = words.reduce((a, w, i) => (w.word.length > words[a].word.length ? i : a), 0);

  const fit = (text, weight, size) => {
    ctx.font = `${weight} ${size}px ${STACK_FONT}`;
    ctx.letterSpacing = `${-0.045 * size}px`;
    const w = ctx.measureText(text).width;
    return w > maxW ? (size * maxW) / w : size;
  };
  const line = (list, weight, size, scale = 1) => { // measured and ready to draw
    const text = list.map((w) => w.word).join(" ");
    const s = fit(text, weight, size) * scale;
    fit(text, weight, s);
    const m = ctx.measureText(text);
    return { list, weight, size: s, w: m.width, up: m.actualBoundingBoxAscent, down: m.actualBoundingBoxDescent };
  };
  const paint = (l, x, base, color, glow) => {
    fit("", l.weight, l.size);
    const space = ctx.measureText(" ").width;
    ctx.fillStyle = color;
    ctx.shadowColor = glow || "rgba(0,0,0,0.5)";
    ctx.shadowBlur = glow ? l.size * 0.28 : l.size * 0.2;
    for (const w of l.list) {
      ctx.globalAlpha = fadeIn(t, w.start);
      ctx.fillText(w.word, x, base);
      x += ctx.measureText(w.word).width + space;
    }
  };

  ctx.save();
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  const before = words.slice(0, k), after = words.slice(k + 1);
  if (part === "front") {
    if (after.length) {
      const l = line(after, 700, short * 0.12);
      paint(l, (W - l.w) / 2, H * 0.66, st.color);
    }
    ctx.restore();
    return;
  }

  const key = line([words[k]], 700, short * 0.24);
  const smallSize = Math.max(short * 0.062, key.size * 0.4);
  const top = before.length ? line(before, 500, smallSize) : null;
  const low = after.length && part === "all" ? line(after, 500, smallSize) : null;
  const gap = key.size * 0.07;
  const left = (W - key.w) / 2;
  const inside = (x, w) => Math.max(W * 0.07, Math.min(W * 0.93 - w, x));
  const base = y + (key.up - key.down) / 2;
  if (top) paint(top, inside(left + key.size * 0.06, top.w), base - key.up - gap - top.down, st.color);
  if (low) paint(low, inside(left + key.w - low.w - key.size * 0.04, low.w), base + key.down + gap + low.up, st.color);
  // the big word lands with a small pop
  const pop = 0.9 + 0.1 * (1 - (1 - fadeIn(t, words[k].start, 0.2)) ** 3);
  ctx.translate(W / 2, base);
  ctx.scale(pop, pop);
  paint(key, -key.w / 2, 0, opts.highlight, `${opts.highlight}99`);
  ctx.restore();
}

/** Two slanted lines, the second in colour. */
export function drawDuo(ctx, cap, st, W, H, opts, t, y) {
  const words = cap.chunk.words, up = (list) => list.map((w) => w.word.toUpperCase()).join(" ");
  let cut = 0, best = Infinity; // split where the two lines come out closest in length
  for (let i = 1; i < words.length; i++) {
    const d = Math.abs(up(words.slice(0, i)).length - up(words.slice(i)).length);
    if (d < best) { best = d; cut = i; }
  }
  const lines = [words.slice(0, cut), words.slice(cut)].filter((l) => l.length);
  ctx.save();
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  const font = (s) => { ctx.font = `italic 800 ${s}px ${DUO_FONT}`; };
  let size = Math.min(W, H) * 0.115;
  font(size);
  size *= Math.min(1, (W * 0.86) / Math.max(...lines.map((l) => ctx.measureText(up(l)).width)));
  font(size);
  const space = ctx.measureText(" ").width;
  lines.forEach((l, i) => {
    const w = ctx.measureText(up(l)).width, ly = y + (i - (lines.length - 1) / 2) * size * 1.02;
    let x = (W - w) / 2;
    if (i === lines.length - 1) {
      const g = ctx.createLinearGradient(x, 0, x + w, 0);
      g.addColorStop(0, opts.highlight);
      g.addColorStop(0.5, `color-mix(in srgb, ${opts.highlight} 62%, white)`);
      g.addColorStop(1, opts.highlight);
      ctx.fillStyle = g;
    } else ctx.fillStyle = st.color;
    ctx.shadowColor = "rgba(0,0,0,0.6)";
    ctx.shadowBlur = size * 0.22;
    for (const word of l) {
      const a = fadeIn(t, word.start), text = word.word.toUpperCase();
      ctx.globalAlpha = a;
      ctx.fillText(text, x - (1 - a) * size * 0.25, ly); // slides in from the left
      x += ctx.measureText(text).width + space;
    }
  });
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
  ctx.translate(W / 2, H * g.y);
  ctx.scale(1.18 - 0.18 * ease, 1.18 - 0.18 * ease);
  ctx.fillStyle = g.color;
  const base = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
  ctx.fillText(text, 0, base);
  if (g.echo) { // outlined repeats that fade away below
    const alpha = ctx.globalAlpha, step = (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) * 1.08;
    ctx.strokeStyle = g.color;
    ctx.lineWidth = Math.max(1.5, size * 0.008);
    [0.5, 0.28, 0.14].forEach((a, i) => {
      ctx.globalAlpha = alpha * a;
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

/** The person alone, cut out of the frame, on a transparent canvas of the same size. */
export function cutOutPerson(frame) {
  const { data, w, h } = findPerson(frame);
  if (mask.width !== w || mask.height !== h) { mask.width = w; mask.height = h; }
  const img = maskCtx.createImageData(w, h);
  for (let i = 0; i < data.length; i++) {
    const v = Math.min(1, Math.max(0, (data[i] - 0.3) / 0.45)); // tighten the soft edge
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
