// Everything that is painted on top of a video frame: captions, big words, and the person cut-out.

const VISION = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0";
const PERSON_MODEL = "https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite";

const CAPTION_FONT = 'Montserrat, Poppins, "Arial Black", Arial, sans-serif'; // Poppins covers Hindi
const BIG_FONT = 'Anton, Poppins, Impact, sans-serif';

/** Load the fonts these texts need (canvas text does not trigger font loading by itself). */
export function loadFonts(text = "Aa") {
  if (!document.fonts) return Promise.resolve();
  const fonts = ["700 40px Montserrat", "800 40px Montserrat", "900 40px Montserrat", "400 40px Anton", "800 40px Poppins"];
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
  ctx.fillText(text, 0, (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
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
