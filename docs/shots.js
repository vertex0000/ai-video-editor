// Whole shots: background, person, type and movement as one composition, the way an editor builds them.
// A shot gets the finished video frame and decides where everything goes. Its text is what is being said, so it needs no captions.
import { FONTS, alpha, findFine, findThing, thingReady, findPerson, fineReady, isLight } from "./draw.js?v=32";

/** The looks: one for the whole video. small and big: the two kinds of type. */
export const KITS = {
  studio: { label: "Studio", accent: "#ffd21f", ink: "#ffffff", base: "#08090c", small: { font: "inter", weight: 600, tight: -0.02 }, big: { font: "archivo", upper: true, tight: -0.03, line: 0.96 } },
  editorial: { label: "Editorial", enter: "blur", accent: "#ffc9a3", ink: "#fbf5ea", base: "#120d0a", small: { font: "inter", weight: 500, tight: -0.02 }, big: { font: "serif", tight: -0.03, line: 0.92, more: 1.18 } },
  clean: { label: "Clean", accent: "#4f8dff", ink: "#ffffff", base: "#0a0c12", small: { font: "inter", weight: 500, tight: -0.03 }, big: { font: "inter", weight: 700, tight: -0.05, line: 0.98, white: true } },
  impact: { label: "Impact", accent: "#ff4b2b", ink: "#ffffff", base: "#0b0707", enter: "zoom", small: { font: "oswald", weight: 500, upper: true, tight: 0.01 }, big: { font: "anton", upper: true, tight: -0.005, line: 1.02, more: 1.12 } },
  luxe: { label: "Luxe", accent: "#e8c98a", ink: "#f8f3ea", base: "#0c0a08", enter: "blur", small: { font: "inter", weight: 500, upper: true, tight: 0.12, size: 0.72 }, big: { font: "playfair", weight: 500, tight: -0.02, line: 1.02 } },
  tech: { label: "Tech", accent: "#6df2c1", ink: "#f2f7f5", base: "#070b0b", enter: "wipe", align: "left", small: { font: "grotesk", weight: 500, tight: -0.01 }, big: { font: "grotesk", weight: 700, tight: -0.05, line: 0.98 } },
  soft: { label: "Soft", accent: "#c9b6ff", ink: "#ffffff", base: "#0d0b14", enter: "blur", small: { font: "poppins", weight: 500, tight: -0.02 }, big: { font: "poppins", weight: 800, tight: -0.045, line: 1, white: true } },
  street: { label: "Street", accent: "#ff8a3c", ink: "#ffffff", base: "#0c0806", enter: "slide", align: "left", small: { font: "oswald", weight: 500, tight: 0 }, big: { font: "bebas", tight: 0.005, line: 0.98, more: 1.18 } },
};
for (const k of Object.values(KITS)) k.small.enter = k.big.enter = k.enter || "rise"; // how the words of this look come in
/** What a shot can be. behind: the big words stand behind the person. */
export const SHOTS = {
  full: { label: "Full picture" },
  product: { label: "On the product" },
  close: { label: "Close" },
  stack: { label: "Words beside" },
  behind: { label: "Word behind" },
  far: { label: "Small under a big word" },
  poster: { label: "Poster" },
  paper: { label: "Photo on paper" },
  number: { label: "Number" },
  split: { label: "Split" },
  duo: { label: "Two colours" },
  frame: { label: "In a frame" },
  end: { label: "Last line" },
};
const LIVE = new Set(["full", "product", "close", "stack", "behind", "far", "number", "end"]); // the same room: one glides into the next

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mix = (a, b, k) => `#${rgb(a).map((v, i) => Math.round(v + (rgb(b)[i] - v) * k).toString(16).padStart(2, "0")).join("")}`;
/** Does this shot cut the person out? */
export const cutsOut = (g) => ["stack", "behind", "far", "poster"].includes(g.design);
/** The 3D camera: the picture in layers at different depths, and a slow camera between them. */
export const CAMERAS = { push: { label: "Slowly closer" }, slide: { label: "Glide sideways" }, focus: { label: "Pull the focus" } };
export const canDepth = (g) => ["full", "product", "close"].includes(g.design);
const layered = (g) => !!(g && CAMERAS[g.cam3d] && isDepth(g.depth) && canDepth(g)); // depth: where the front is, see depthOf
/** How far the layers are apart. p: from 0 to 1 through the shot. */
function apart(g, p) {
  if (!layered(g)) return null;
  const way = g.side === "left" ? -1 : 1;
  return g.cam3d === "push" ? { back: 0.015 * p, front: 0.085 * p, x: 0, soft: 0.0035 * p } : g.cam3d === "slide" ? { back: 0.05 * p, front: 0.07 * p, x: 0.021 * p * way, soft: 0.002 * p } : { back: 0.02 * p, front: 0.045 * p, x: 0, soft: 0.011 * p };
}
/** Where the front is, or null when nothing stands out. As a small picture that is kept with the shot: "18x32:" and a digit for each place. It is the mean of a few moments, so it never flickers. */
export function depthOf(frames, show = null) {
  const wide = frames[0].width > frames[0].height, gw = wide ? 32 : 18, gh = Math.max(4, Math.round((gw * frames[0].height) / frames[0].width)), sum = new Float32Array(gw * gh);
  for (const frame of frames) {
    const n = new Float32Array(gw * gh);
    for (const m of [findPerson(frame), show && thingReady() ? findThing(frame, show) : null]) if (m) {
      const cell = new Float32Array(gw * gh), all = new Float32Array(gw * gh);
      for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) { const i = Math.floor((y * gh) / m.h) * gw + Math.floor((x * gw) / m.w); cell[i] += m.data[y * m.w + x]; all[i]++; }
      for (let i = 0; i < n.length; i++) n[i] = Math.max(n[i], cell[i] / all[i]);
    }
    for (let i = 0; i < n.length; i++) sum[i] += n[i] / frames.length;
  }
  const share = sum.reduce((s, v) => s + v, 0) / sum.length;
  return share < 0.03 || share > 0.86 ? null : `${gw}x${gh}:${Array.from(sum, (v) => Math.round(clamp(v) * 9)).join("")}`;
}
export const isDepth = (d) => typeof d === "string" && /^\d{2}x\d{1,2}:\d{100,2500}$/.test(d);
let lens = null;
/** One picture seen by a camera that moves a little: what is in front moves more, and in between the picture stretches softly. No edge can tear. */
function bend(frame, depth, deep, ax, ay) {
  if (lens === null) {
    const c = document.createElement("canvas"), gl = c.getContext("webgl", { premultipliedAlpha: false }), shader = (type, code) => { const s = gl.createShader(type); gl.shaderSource(s, code); gl.compileShader(s); gl.attachShader(lens.p, s); };
    lens = gl ? { c, gl, p: gl.createProgram(), map: document.createElement("canvas"), soft: document.createElement("canvas"), was: "" } : false;
    if (!gl) return null;
    shader(gl.VERTEX_SHADER, "attribute vec2 c;varying vec2 p;void main(){p=vec2(c.x,-c.y)*.5+.5;gl_Position=vec4(c,0.,1.);}");
    shader(gl.FRAGMENT_SHADER, "precision highp float;varying vec2 p;uniform sampler2D f,s,m;uniform vec2 a;uniform vec4 k;void main(){vec2 q=p;float d=0.;for(int i=0;i<5;i++){d=texture2D(m,q).r;q=a+(p-a-vec2(k.z*mix(-.6,1.,d),0.))/(1.+mix(k.x,k.y,d));}q=clamp(q,.001,.999);gl_FragColor=vec4(mix(texture2D(s,q).rgb,texture2D(f,q).rgb,mix(1.-k.w,1.,smoothstep(.15,.7,d))),1.);}");
    gl.linkProgram(lens.p); gl.useProgram(lens.p);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const at = gl.getAttribLocation(lens.p, "c");
    gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
    ["f", "s", "m"].forEach((name, i) => {
      gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      for (const [key, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, key, v);
      gl.uniform1i(gl.getUniformLocation(lens.p, name), i);
    });
  }
  if (!lens || lens.gl.isContextLost()) return null;
  const { c, gl, p, map, soft: blurred } = lens, { width: W, height: H } = frame, put = (i, image) => { gl.activeTexture(gl.TEXTURE0 + i); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image); };
  if (lens.was !== depth) {
    const [size, digits] = depth.split(":"), [gw, gh] = size.split("x").map(Number), tiny = document.createElement("canvas"), t = tiny.getContext("2d"), px = t.createImageData(gw, gh), q = map.getContext("2d");
    tiny.width = gw; tiny.height = gh;
    for (let i = 0; i < gw * gh; i++) { px.data[i * 4] = px.data[i * 4 + 1] = px.data[i * 4 + 2] = (Number(digits[i]) || 0) * 28.3; px.data[i * 4 + 3] = 255; }
    t.putImageData(px, 0, 0);
    map.width = gw * 8; map.height = gh * 8;
    q.filter = "blur(9px)"; q.imageSmoothingQuality = "high";
    q.drawImage(tiny, -16, -16, map.width + 32, map.height + 32);
    lens.was = depth;
    put(2, map);
  }
  if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
  const strong = clamp(deep.soft * 90); // the blurred background comes in slowly
  fit(blurred, Math.round(W / 4), Math.round(H / 4));
  const b = blurred.getContext("2d");
  b.filter = `blur(${Math.min(W, H) * 0.0024}px)`;
  b.drawImage(frame, 0, 0, blurred.width, blurred.height);
  gl.viewport(0, 0, W, H);
  put(0, frame); put(1, blurred);
  gl.uniform2f(gl.getUniformLocation(p, "a"), ax, ay);
  gl.uniform4f(gl.getUniformLocation(p, "k"), deep.back + 0.004 * strong, deep.front, deep.x, strong);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  return c;
}
const NONE = { back: 0, front: 0, x: 0, soft: 0 };
export const kitFonts = (g) => [KITS[g.kit] || KITS.studio].flatMap((k) => [k.small.font, k.big.font]);
const clamp = (v) => Math.min(1, Math.max(0, v)), lerp = (a, b, p) => a + (b - a) * p;
const land = (p) => (p >= 1 ? 1 : 1 - 2 ** (-10 * clamp(p))); // quick start, long soft landing
const canvas = () => { const c = document.createElement("canvas"); return [c, c.getContext("2d", { willReadFrequently: false })]; };
const fit = (c, w, h) => { if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } };

// ---------- the person ----------
const [guide, guideCtx] = [document.createElement("canvas")].flatMap((c) => [c, c.getContext("2d", { willReadFrequently: true })]);
const [rough, roughCtx] = canvas(), [cut, cutCtx] = canvas(), [fine, fineCtx] = canvas();
/** Mean over a square around every pixel, in two passes. */
function around(a, w, h, r) {
  const b = new Float32Array(a.length), out = new Float32Array(a.length);
  for (let y = 0; y < h; y++) {
    let s = 0;
    for (let x = -r; x < w; x++) {
      if (x + r < w) s += a[y * w + x + r];
      if (x - r - 1 >= 0) s -= a[y * w + x - r - 1];
      if (x >= 0) b[y * w + x] = s / (Math.min(w - 1, x + r) - Math.max(0, x - r) + 1);
    }
  }
  for (let x = 0; x < w; x++) {
    let s = 0;
    for (let y = -r; y < h; y++) {
      if (y + r < h) s += b[(y + r) * w + x];
      if (y - r - 1 >= 0) s -= b[(y - r - 1) * w + x];
      if (y >= 0) out[y * w + x] = s / (Math.min(h - 1, y + r) - Math.max(0, y - r) + 1);
    }
  }
  return out;
}
/** The person cut out of a frame. The edge follows the picture (a guided filter), so hair and shoulders stay sharp. */
const edges = new Map(), MOST = 1500; // the cut-outs that were worked out: key -> alpha
/** Is the cut-out of this moment there already? */
export const hasCut = (key) => edges.has(key);
/** key: the moment, to remember the cut-out. quick: while playing; then a rough one is enough until the fine one is known. */
export function cutFine(frame, key = "", quick = false) {
  const k = 512 / Math.max(frame.width, frame.height), w = Math.round(frame.width * k), h = Math.round(frame.height * k), known = key && edges.get(key);
  if (known) return laid(frame, known, w, h);
  const found = quick ? findPerson(frame) : findFine(frame);
  fit(rough, found.w, found.h);
  const raw = roughCtx.createImageData(found.w, found.h);
  for (let i = 0; i < found.data.length; i++) { raw.data[i * 4] = found.data[i] * 255; raw.data[i * 4 + 3] = 255; }
  roughCtx.putImageData(raw, 0, 0);
  fit(guide, w, h);
  guideCtx.imageSmoothingQuality = "high";
  guideCtx.drawImage(rough, 0, 0, w, h);
  const p = new Float32Array(w * h), I = new Float32Array(w * h), m = guideCtx.getImageData(0, 0, w, h).data;
  for (let i = 0; i < p.length; i++) p[i] = m[i * 4] / 255;
  guideCtx.drawImage(frame, 0, 0, w, h);
  const f = guideCtx.getImageData(0, 0, w, h).data;
  // worked out at half the size and laid on the full one: four times as quick, and the edge is the same
  const hw = w >> 1, hh = h >> 1, Is = new Float32Array(hw * hh), ps = new Float32Array(hw * hh);
  for (let i = 0; i < I.length; i++) I[i] = (f[i * 4] * 0.3 + f[i * 4 + 1] * 0.59 + f[i * 4 + 2] * 0.11) / 255;
  for (let y = 0; y < hh; y++) for (let x = 0; x < hw; x++) {
    const i = y * 2 * w + x * 2, o = y * hw + x;
    Is[o] = (I[i] + I[i + 1] + I[i + w] + I[i + w + 1]) / 4;
    ps[o] = (p[i] + p[i + 1] + p[i + w] + p[i + w + 1]) / 4;
  }
  const r = 3, mul = (a, b) => a.map((v, i) => v * b[i]);
  const mi = around(Is, hw, hh, r), mp = around(ps, hw, hh, r), cov = around(mul(Is, ps), hw, hh, r), va = around(mul(Is, Is), hw, hh, r);
  const a = new Float32Array(ps.length), b = new Float32Array(ps.length);
  for (let i = 0; i < a.length; i++) { a[i] = (cov[i] - mi[i] * mp[i]) / (va[i] - mi[i] * mi[i] + 0.0008); b[i] = mp[i] - a[i] * mi[i]; }
  const ma = around(a, hw, hh, r), mb = around(b, hw, hh, r);
  const at = (m, x, y) => { // between four neighbours
    const fx = Math.min(hw - 1.001, Math.max(0, x / 2 - 0.25)), fy = Math.min(hh - 1.001, Math.max(0, y / 2 - 0.25)), x0 = fx | 0, y0 = fy | 0, u = fx - x0, v = fy - y0, i = y0 * hw + x0;
    return (m[i] * (1 - u) + m[i + 1] * u) * (1 - v) + (m[i + hw] * (1 - u) + m[i + hw + 1] * u) * v;
  };
  const out = new Uint8ClampedArray(w * h);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) { const v = clamp((at(ma, x, y) * I[i] + at(mb, x, y) - 0.42) / 0.42); out[i] = v * v * (3 - 2 * v) * 255; }
  if (key && !quick && fineReady()) {
    if (edges.size >= MOST) edges.delete(edges.keys().next().value);
    edges.set(key, out);
  }
  return laid(frame, out, w, h);
}
function laid(frame, edge, w, h) {
  fit(fine, w, h);
  const img = fineCtx.createImageData(w, h);
  for (let i = 0; i < edge.length; i++) img.data[i * 4 + 3] = edge[i];
  fineCtx.putImageData(img, 0, 0);
  fit(cut, frame.width, frame.height);
  cutCtx.globalCompositeOperation = "copy";
  cutCtx.imageSmoothingQuality = "high";
  cutCtx.drawImage(fine, 0, 0, cut.width, cut.height);
  cutCtx.globalCompositeOperation = "source-in";
  cutCtx.drawImage(frame, 0, 0);
  cutCtx.globalCompositeOperation = "source-over";
  cut.top = 0; // where the head begins, from 0 to 1
  for (let y = 0; y < h; y += 2) {
    let n = 0;
    for (let x = 0; x < w; x += 2) n += edge[y * w + x] > 128;
    if (n > w * 0.02) { cut.top = y / h; break; }
  }
  cut.low = 1; // and where the person ends: behind a table or a blanket that is before the edge of the picture
  for (let y = h - 1; y > h / 2; y -= 2) {
    let n = 0;
    for (let x = 0; x < w; x += 2) n += edge[y * w + x] > 128;
    if (n > w * 0.03) { cut.low = y / h; break; }
  }
  return cut;
}

// ---------- the type ----------
const cased = (s, kind) => (kind.upper ? s.toUpperCase() : s);
function setType(ctx, kind, size) {
  const f = FONTS[kind.font];
  ctx.font = `${f.italic ? "italic " : ""}${kind.weight || f.weight} ${size}px ${f.css}, "Noto Sans Devanagari", Poppins, sans-serif`;
  ctx.letterSpacing = `${(kind.tight || 0) * size}px`;
}
/** Break words over at most `most` lines so that they become as large as they can in this box. */
function largest(ctx, words, kind, w, h, top, most = 3) {
  let best = null;
  setType(ctx, kind, 100);
  const wide = words.map((o) => ctx.measureText(cased(o.text, kind)).width), gap = ctx.measureText(" ").width, n = words.length;
  for (let mask = 0; mask < 1 << Math.min(5, n - 1); mask++) {
    const lines = [[0]];
    for (let i = 1; i < n; i++) if (mask >> (i - 1) & 1) lines.push([i]); else lines.at(-1).push(i);
    if (lines.length > most) continue;
    const width = Math.max(...lines.map((l) => l.reduce((s, i) => s + wide[i], 0) + gap * (l.length - 1)));
    const size = Math.min(top, (w / width) * 100, h / (lines.length * (kind.line || 1)));
    if (!best || size > best.size * 1.04) best = { size, lines };
  }
  return best;
}
/** Small words, wrapped. */
function wrapped(ctx, words, kind, size, w) {
  setType(ctx, kind, size);
  const gap = ctx.measureText(" ").width, lines = [[]];
  let x = 0;
  words.forEach((o, i) => {
    const wide = ctx.measureText(cased(o.text, kind)).width;
    if (x && x + wide > w) { lines.push([]); x = 0; }
    lines.at(-1).push(i);
    x += wide + gap;
  });
  return lines;
}
/** One line of words, each coming in as it is spoken. */
function line(ctx, words, ids, kind, size, x, y, align, color, t, soft) { // soft: true, or how long a word takes
  setType(ctx, kind, size);
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  const gap = ctx.measureText(" ").width, wide = ids.map((i) => ctx.measureText(cased(words[i].text, kind)).width), all = wide.reduce((a, b) => a + b, 0) + gap * (ids.length - 1);
  let at = align === "left" ? x : align === "right" ? x - all : x - all / 2;
  ids.forEach((i, n) => {
    const p = (t - words[i].at + 0.08) / (soft > 1 ? soft - 1 : soft ? 0.42 : 0.3);
    if (p > 0) {
      const q = land(p);
      ctx.save();
      ctx.globalAlpha *= clamp(p * 2.2);
      ctx.fillStyle = typeof color === "function" ? color(i) : color;
      const way = kind.enter, far = (1 - q) * size;
      if (way === "slide") ctx.translate(-far * 0.35, 0);
      else if (way === "zoom") { const k = 1 + (1 - q) * 0.12; ctx.translate(at + wide[n] / 2, y - size * 0.35); ctx.scale(k, k); ctx.translate(-at - wide[n] / 2, size * 0.35 - y); }
      else if (way === "wipe") { ctx.beginPath(); ctx.rect(at - size * 0.1, y - size * 1.1, (wide[n] + size * 0.2) * q, size * 1.5); ctx.clip(); }
      else if (way !== "blur") ctx.translate(0, far * (soft ? 0.12 : 0.3));
      if (p < 1 && (way === "blur" || (soft && way !== "wipe"))) ctx.filter = `blur(${(far * (way === "blur" ? 0.16 : 0.06)).toFixed(1)}px)`;
      ctx.fillText(cased(words[i].text, kind), at, y);
      ctx.restore();
    }
    at += wide[n] + gap;
  });
}
/**
 * The spoken words as a block: small, big, small. box: [left, top, width, height] in pixels.
 * from: "top" | "middle" | "bottom", where the block sits in its box. part: "big" or "small" to draw only those.
 */
function block(ctx, text, kit, box, t, { align = "left", from = "top", top = Infinity, u, color, ink = kit.ink, part = "all", most = 3, smallSize = 0.066, slow = true }) {
  const [x0, y0, w, h] = box, s = smallSize * u * (kit.small.size || 1), x = align === "left" ? x0 : align === "right" ? x0 + w : x0 + w / 2, more = kit.big.more || 1;
  const { pre, big, post } = text, none = !big.length;
  const a = pre.length ? wrapped(ctx, pre, kit.small, none ? s * 1.35 : s, w) : [], c = post.length ? wrapped(ctx, post, kit.small, none ? s * 1.35 : s, w) : [];
  const step = (none ? s * 1.35 : s) * 1.16, room = h - (a.length + c.length) * step;
  const b = none ? null : largest(ctx, big, kit.big, w, Math.max(room, h * 0.3), Math.min(top, u * 0.3) * more, most);
  const tall = b ? b.lines.length * b.size * (kit.big.line || 1) * 0.86 : 0, all = (a.length + c.length) * step + tall + (b ? s * 0.35 : 0);
  let y = y0 + (from === "top" ? 0 : from === "bottom" ? h - all : (h - all) / 2);
  const bigColor = color || (kit.big.white ? ink : kit.accent);
  for (const ids of a) { y += step; if (part !== "big") line(ctx, pre, ids, kit.small, none ? s * 1.35 : s, x, y - step * 0.2, align, ink, t); }
  if (b) {
    y += s * 0.12;
    const cap = b.size * (kit.big.line || 1) * 0.86;
    for (const ids of b.lines) { y += cap; if (part !== "small") line(ctx, big, ids, kit.big, b.size, x, y - cap * 0.06, align, (i) => (!color && kit.big.white && i === big.length - 1 ? kit.accent : bigColor), t, slow); }
    y += s * 0.23;
  }
  for (const ids of c) { y += step; if (part !== "big") line(ctx, post, ids, kit.small, none ? s * 1.35 : s, x, y - step * 0.2, align, ink, t); }
  return y;
}

// ---------- backgrounds ----------
const [mid, midCtx] = canvas();
/** The frame out of focus. */
function soft(ctx, frame, W, H) {
  fit(mid, 108, Math.round((108 * H) / W));
  midCtx.imageSmoothingQuality = "high";
  midCtx.filter = "blur(6px) saturate(1.15)";
  midCtx.drawImage(frame, -8, -8, mid.width + 16, mid.height + 16);
  midCtx.filter = "none";
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(mid, 0, 0, W, H);
}
function shade(ctx, W, H, from, to, a, color = "#000000") {
  const f = ctx.createLinearGradient(0, from * H, 0, to * H);
  f.addColorStop(0, alpha(color, 0));
  f.addColorStop(1, alpha(color, a));
  ctx.fillStyle = f;
  ctx.fillRect(0, Math.min(from, to) * H, W, Math.abs(to - from) * H);
}

// ---------- where the person stands ----------
/** k: size, x: where the face is across, y: how far down it goes at least, dim: how dark the room is, 0 the real one. */
function stand(g, W, H) {
  const tall = H > W, [fx0, fy0, fx1, fy1] = g.face || [0.38, 0.22, 0.62, 0.42], fx = (fx0 + fx1) / 2, fh = fy1 - fy0, side = g.side === "left" ? -1 : 1;
  const near = (part) => Math.min(2.2, Math.max(1, part / fh));
  switch (g.design) {
    case "product": return { k: 1.28, x: 0.5, top: fy0, dim: 0, real: true, thing: g.show || [0.5, 0.6] };
    case "close": return { k: near(tall ? 0.25 : 0.46), x: tall ? 0.5 : 0.5 + side * 0.12, top: tall ? 0.2 : 0.16, dim: 0, real: true };
    case "stack": return { k: tall ? Math.min(1.15, near(0.19)) : near(0.34), x: tall ? 0.5 + side * 0.07 : 0.5 + side * 0.2, top: tall ? 0.42 : 0.2, dim: 0.72 };
    case "behind": return { k: tall ? 1.04 : near(0.28), x: 0.5, top: tall ? 0.36 : 0.42, dim: 0.66 };
    case "far": return { k: tall ? 0.78 : near(0.17), x: 0.5, top: tall ? 0.5 : 0.52, dim: 0.86 };
    case "number": return { k: 1.1, x: 0.5, top: tall ? 0.5 : 0.3, dim: 0.8, hide: true };
    case "end": return { k: 1.05, x: 0.5, top: 0.3, dim: 0.66, hide: true };
    default: return { k: 1, x: fx, top: fy0, dim: 0, real: true };
  }
}
/** How far down the top of the head is, from 0 to 1. */
function crown(g, s) {
  const [, y0, , y1] = g.face || [0, 0.22, 0, 0.42];
  return s.top - (y1 - y0) * s.k * 0.3;
}
const heads = new Map(); // one height for a whole shot, so that the words stand still
/** The same, but seen in the cut-out: hair and a bent head reach higher than the face tells. */
function headTop(g, s, who, W, H) {
  const guess = crown(g, s), key = `${g.start}:${g.end}:${g.design}:${s.top}:${W}`;
  if (!who?.top) return heads.get(key) ?? guess;
  if (!heads.has(key)) {
    if (heads.size > 300) heads.clear();
    const [, y, , h] = rect(g, s, W, H);
    heads.set(key, Math.max(guess - 0.14, Math.min(guess, (y + who.top * h) / H)));
  }
  return heads.get(key);
}
/** From size and place to a rectangle for the frame. The picture always reaches the bottom edge, and all edges in the real room. */
function rect(g, s, W, H) {
  const [fx0, fy0, fx1] = g.face || [0.38, 0.22, 0.62], w = W * s.k, h = H * s.k;
  let x = W * s.x - ((fx0 + fx1) / 2) * w, y = H * s.top - fy0 * h;
  if (s.thing) { x = W * 0.5 - s.thing[0] * w; y = H * 0.56 - s.thing[1] * h; }
  if (s.real) { x = Math.min(0, Math.max(W - w, x)); y = Math.min(0, Math.max(H - h, y)); } else y = Math.max(H - h, y);
  return [x, y, w, h];
}

const [layer, layerCtx] = canvas();
/** Draw the person with this look on their picture. */
function figure(ctx, person, box, { filter = "", fade = 0, outline = null } = {}) {
  const { width: W, height: H } = ctx.canvas;
  fit(layer, W, H);
  layerCtx.clearRect(0, 0, W, H);
  layerCtx.filter = filter || "none";
  layerCtx.drawImage(person, ...box);
  layerCtx.filter = "none";
  const [x, , w] = box;
  layerCtx.globalCompositeOperation = "destination-out"; // arms that the frame cuts off fade away instead of ending in a straight line
  for (const [edge, dir] of [[x, 1], [x + w, -1]]) if (edge > 1 && edge < W - 1) {
    const f = layerCtx.createLinearGradient(edge, 0, edge + dir * w * 0.12, 0);
    f.addColorStop(0, "#000"); f.addColorStop(1, "transparent");
    layerCtx.fillStyle = f;
    layerCtx.fillRect(dir > 0 ? edge - 2 : edge - w * 0.12, 0, w * 0.12 + 2, H);
  }
  if (fade) {
    const f = layerCtx.createLinearGradient(0, H * (1 - fade), 0, H);
    f.addColorStop(0, "transparent"); f.addColorStop(1, "#000");
    layerCtx.fillStyle = f;
    layerCtx.fillRect(0, H * (1 - fade), W, H * fade);
  }
  if (person.low < 0.93) { // no torn edge in the air: the person fades into the dark
    const [, y, , h] = box, end = y + person.low * h, f = layerCtx.createLinearGradient(0, end - h * 0.2, 0, end - h * 0.03);
    f.addColorStop(0, "transparent"); f.addColorStop(1, "#000");
    layerCtx.fillStyle = f;
    layerCtx.fillRect(0, end - h * 0.2, W, H);
  }
  layerCtx.globalCompositeOperation = "source-over";
  ctx.save();
  if (outline) {
    const r = Math.min(W, H) * 0.009;
    ctx.filter = `brightness(0) invert(1)`;
    for (let i = 0; i < 12; i++) ctx.drawImage(layer, Math.cos(i * Math.PI / 6) * r, Math.sin(i * Math.PI / 6) * r);
    ctx.filter = "none";
  }
  ctx.drawImage(layer, 0, 0);
  ctx.restore();
}
/** A part of the frame around the face that has these proportions. */
function around2(frame, g, ratio, much) {
  const { width: W, height: H } = frame, [x0, y0, x1, y1] = g.face || [0.38, 0.22, 0.62, 0.42];
  if (g.show) { // as much as there is, with the face and the thing in it
    const h = Math.min(H, W / ratio), w = h * ratio, see = (a, b) => (g.face ? (a + b) / 2 : b), mx = see((x0 + x1) / 2, g.show[0]), my = see((y0 + y1) / 2, g.show[1]);
    return [Math.min(W - w, Math.max(0, mx * W - w / 2)), Math.min(H - h, Math.max(0, my * H - h / 2)), w, h];
  }
  const h = Math.min(H, (y1 - y0) * H * much, W / ratio), w = h * ratio;
  return [Math.min(W - w, Math.max(0, ((x0 + x1) / 2) * W - w / 2)), Math.min(H - h, Math.max(0, ((y0 + y1) / 2) * H - h * 0.4)), w, h];
}
function card(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }

/** Split what is said into the big words and the small ones before and after. words: [{ text, at }], at from the start of the shot. */
export function textOf(g, words) {
  const len = g.end - g.start, said = words.map(({ word, start }) => ({ text: word, at: start - g.start })), [a, b] = g.big || [1, 0];
  const isBig = (o) => o.at >= a - 0.03 && o.at < b - 0.03, tidy = (o) => ({ ...o, text: o.text.replace(/[,;:]+$/, "").replace(/\.$/, "") });
  const i = said.findIndex(isBig);
  if (i < 0) return { pre: said.map(tidy), big: [], post: [] };
  let j = i;
  while (j < said.length && isBig(said[j])) j++;
  // the huge words come as one phrase, and early enough to be read before the shot is over
  const first = Math.min(said[i].at, Math.max(0.05, len - 0.85));
  return { pre: said.slice(0, i).map((o, n) => ({ ...tidy(o), at: Math.min(o.at, first - 0.06 * (i - n)) })), big: said.slice(i, j).map((o, n) => ({ ...tidy(o), at: Math.min(o.at, first + 0.1 * n) })), post: said.slice(j).map(tidy) };
}

/** Only the big words, as one phrase that comes once and stays. */
function headline(g, words) {
  const { big } = textOf(g, words), at = big.length ? Math.max(0.15, Math.min(big[0].at, g.end - g.start - 1.8)) : 0;
  return { pre: [], big: big.map((o) => ({ ...o, at })), post: [] };
}
/**
 * Draw shot g at time t over the whole picture.
 * frame: canvas with the video as it is now. person(): the cut-out of it, or null. words: spoken in this shot. before: the shot that ended just now.
 * plain: a clip or photo is shown in place of the speaker.
 */
export function drawShot(ctx, g, t, { frame, person, words, before = null, plain = false }) {
  const { width: W, height: H } = ctx.canvas, u = Math.min(W, H), tall = H > W, age = t - g.start, len = g.end - g.start, base = KITS[g.kit] || KITS.studio;
  const kit = { ...base, ...(g.accent && { accent: g.accent }), ...(g.font && { big: { ...base.big, font: g.font } }) }, text = g.calm ? headline(g, words) : textOf(g, words), m = tall ? 0.075 * W : 0.06 * W, design = plain && LIVE.has(g.design) ? "full" : g.design, o = { u, ...(g.calm ? { slow: 1.9 } : {}) };
  const pushOf = (one, a) => 1 + (one.calm ? (one.design === "product" ? 0.07 : 0.045) : 0.035) * clamp(a / Math.max(1.5, one.end - one.start)), push = pushOf(g, age);
  const grown = (b, p, d) => [b[0] - (b[2] * (p - 1)) / 2, b[1] - b[3] * (p - 1) * (d === "product" ? 0.56 : 0.35), b[2] * p, b[3] * p];
  ctx.save();
  ctx.textBaseline = "alphabetic";
  if (LIVE.has(design)) {
    let s = stand({ ...g, design }, W, H), box = rect(g, s, W, H), dim = s.dim;
    const e = clamp(age / 1.5), arrive = g.calm ? e * e * (3 - 2 * e) : land(age / 0.6), glide = before && !plain && !(g.calm && g.fresh) && LIVE.has(before.design) && arrive < 1;
    if (g.calm) box = grown(box, push, design);
    if (glide) {
      const p = stand(before, W, H), from = g.calm ? grown(rect(before, p, W, H), pushOf(before, before.end - before.start), before.design) : rect(before, p, W, H);
      box = box.map((v, i) => lerp(from[i], v, arrive));
      dim = lerp(p.dim, dim, arrive);
    }
    if (!g.calm) box = grown(box, push, design);
    const eased = (p) => { const q = clamp(p); return q * q * (3 - 2 * q); }, last = glide && layered(before) ? apart(before, 1) : null;
    let deep = plain ? null : apart(g, eased(age / Math.max(1.5, len)));
    if (last) deep = Object.fromEntries(Object.entries(deep || NONE).map(([k, v]) => [k, lerp(last[k], v, arrive)])); // nothing jumps between two shots
    const needs = dim > 0.02, map = deep ? (layered(g) ? g.depth : before.depth) : null, who = needs && !plain && !s.hide ? person() : null;
    ctx.fillStyle = kit.base;
    ctx.fillRect(0, 0, W, H);
    if (needs) {
      soft(ctx, frame, W, H);
      ctx.fillStyle = alpha(kit.base, clamp(dim * 1.12));
      ctx.fillRect(0, 0, W, H);
      const f = ctx.createRadialGradient(W * s.x, H * 0.45, 0, W * s.x, H * 0.45, Math.max(W, H) * 0.55); // light from behind
      f.addColorStop(0, alpha("#cdd6e6", 0.16 * clamp(dim * 1.4)));
      f.addColorStop(1, alpha("#cdd6e6", 0));
      ctx.fillStyle = f;
      ctx.fillRect(0, 0, W, H);
    }
    if (!needs || dim < s.dim || before) { // the real room, or the way out of it
      ctx.globalAlpha = needs ? clamp(1 - dim / 0.5) : 1;
      if (ctx.globalAlpha > 0.01) {
        if (deep) ctx.drawImage(bend(frame, map, deep, Math.min(0.65, Math.max(0.35, g.show?.[0] ?? 0.5)), Math.min(0.9, (g.show?.[1] ?? 0.6) + 0.1)) || frame, ...box);
        else ctx.drawImage(frame, ...box);
      }
      ctx.globalAlpha = 1;
    }
    if (design === "behind" || design === "far") {
      const over = headTop({ ...g, design }, s, who, W, H) * H + H * (design === "far" && text.big.length > 1 ? 0.03 : 0.045), y = H * 0.09; // only the feet of the letters go behind the head
      if (tall) block(ctx, { pre: [], big: text.big.length ? text.big : text.pre, post: [] }, kit, [m * 0.6, y, W - m * 1.2, over - y], t - g.start, { ...o, align: "center", from: "bottom", part: "big", top: u * 0.42, most: design === "far" ? 3 : 2 });
      else block(ctx, { pre: [], big: text.big.length ? text.big : text.pre, post: [] }, kit, [m, H * 0.06, W - m * 2, over + H * 0.02], age, { ...o, align: "center", from: "bottom", part: "big", top: u * 0.5, most: 1 });
    }
    if (who) figure(ctx, who, box, { filter: `contrast(1.06) saturate(1.06) brightness(1.02)`, fade: design === "far" ? 0.18 : 0 });
    if (design === "stack") {
      if (tall) block(ctx, text, kit, [m, H * 0.085, W - m * 2, H * 0.3], age, { ...o, align: g.side === "left" ? "right" : "left", from: "bottom", top: u * 0.24 });
      else block(ctx, text, kit, [g.side === "left" ? W * 0.52 : m, H * 0.14, W * 0.42, H * 0.72], age, { ...o, from: "middle", top: u * 0.2 });
    } else if (design === "behind" || design === "far") {
      const rest = leftOver(text, age);
      if (rest.length) { shade(ctx, W, H, 0.6, 1, 0.8, kit.base); block(ctx, { pre: rest, big: [], post: [] }, kit, [m, H * 0.7, W - m * 2, H * (tall ? 0.16 : 0.2)], age, { ...o, align: "center", from: "bottom", smallSize: 0.05 }); }
    } else if (design === "number") block(ctx, text, kit, [m, H * 0.2, W - m * 2, H * 0.52], age, { ...o, align: "center", from: "middle", top: u * 0.5, most: 2, smallSize: 0.07 });
    else if (design === "end") {
      block(ctx, text, kit, [m, H * 0.22, W - m * 2, H * 0.46], age, { ...o, align: "center", from: "middle", top: u * 0.22 });
    } else if (g.calm) { // one quiet headline, always in the same place; without one the picture is alone
      if (text.big.length) {
        const come = clamp((age - text.big[0].at) / 0.8) * clamp((len - age) / 0.35);
        ctx.globalAlpha = come;
        shade(ctx, W, H, g.top ? 0.34 : 0.6, g.top ? 0 : 1, 0.6);
        ctx.globalAlpha = clamp((len - age) / 0.35);
        if (deep) ctx.translate(deep.x * W * 1.7, 0); // the words are nearest
        block(ctx, text, kit, g.top ? [m, H * 0.095, W - m * 2, H * 0.15] : [m, H * 0.7, W - m * 2, H * 0.15], age, { ...o, align: kit.align || "center", from: g.top ? "top" : "bottom", top: u * 0.115, most: 2 });
        ctx.globalAlpha = 1;
      }
    } else { // full and close: the picture carries it, the words stay low
      if (g.top) { shade(ctx, W, H, 0.46, 0, 0.74); block(ctx, text, kit, [m, H * 0.1, W - m * 2, H * 0.24], age, { ...o, align: "center", from: "top", top: u * 0.17, most: 2, smallSize: 0.062 }); } else shade(ctx, W, H, 0.5, 1, 0.78);
      if (!g.top) block(ctx, text, kit, tall ? [m, H * 0.6, W - m * 2, H * 0.24] : [W * 0.14, H * 0.6, W * 0.72, H * 0.32], age, { ...o, align: "center", from: "bottom", top: u * (design === "close" ? 0.19 : 0.15), most: 2, smallSize: 0.062 });
    }
  } else {
    const settle = g.calm ? 1 : 1 + 0.05 * (1 - land(age / 0.5)), a = kit.accent, dark = isLight(a) ? "#101114" : "#ffffff";
    ctx.translate(W / 2, H / 2); ctx.scale(settle, settle); ctx.translate(-W / 2, -H / 2);
    if (design === "poster") {
      ctx.fillStyle = a;
      ctx.fillRect(-9, -9, W + 18, H + 18);
      ctx.fillStyle = alpha(mix(a, "#000000", 0.35), 0.35); // rays
      const cx = W / 2, cy = H * 0.5, n = 14, far = W + H;
      ctx.beginPath();
      for (let i = 0; i < n; i++) { const q = (i / n) * Math.PI * 2 + age * 0.06; ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(q) * far, cy + Math.sin(q) * far); ctx.lineTo(cx + Math.cos(q + Math.PI / n) * far, cy + Math.sin(q + Math.PI / n) * far); }
      ctx.fill();
      const say = text.big.length ? text.big : text.pre;
      const s = { k: (tall ? 1.12 : Math.max(1, Math.min(2, 0.26 / ((g.face?.[3] ?? 0.42) - (g.face?.[1] ?? 0.22))))) * push, x: 0.5, top: tall ? 0.38 : 0.42 }, room = crown(g, s) * H + H * (tall ? 0.045 : 0.1) - H * 0.07;
      block(ctx, { pre: [], big: say, post: [] }, { ...kit, big: { ...kit.big, white: false } }, [m * 0.6, H * 0.07, W - m * 1.2, room], age, { ...o, align: "center", from: "bottom", color: dark, top: u * 0.5, most: tall ? 2 : 1 });
      const who = person();
      if (who) figure(ctx, who, rect(g, s, W, H), { filter: "grayscale(1) contrast(1.35) brightness(1.08)", outline: true });
      const rest = leftOver(text, age);
      if (rest.length) strip(ctx, rest, kit, W, H, age, H * 0.86, "#101114", "#ffffff", u);
    } else if (design === "paper" || design === "frame") {
      const paper = design === "paper", bg = "#f4f1ea";
      if (paper) { ctx.fillStyle = bg; ctx.fillRect(-9, -9, W + 18, H + 18); } else { soft(ctx, frame, W, H); ctx.fillStyle = alpha(kit.base, 0.72); ctx.fillRect(-9, -9, W + 18, H + 18); }
      const w = tall ? W * (paper ? 0.66 : 0.85) : H * (paper ? 0.62 : 0.9), h = tall ? H * (paper ? 0.42 : 0.5) : H * (paper ? 0.74 : 0.6), x = tall ? (W - w) / 2 : g.side === "left" ? m * 1.4 : W - w - m * 1.4, y = tall ? H * (paper ? 0.33 : 0.4) : (H - h) / 2;
      ctx.save();
      ctx.translate(x + w / 2, y + h / 2); ctx.rotate(paper ? (-1.6 * Math.PI) / 180 : 0); ctx.scale(push, push); ctx.translate(-w / 2, -h / 2);
      ctx.shadowColor = "rgba(0,0,0,0.32)"; ctx.shadowBlur = u * 0.07; ctx.shadowOffsetY = u * 0.025;
      card(ctx, 0, 0, w, h, u * (paper ? 0.018 : 0.045)); ctx.fillStyle = "#222"; ctx.fill();
      ctx.shadowColor = "transparent"; ctx.clip();
      if (paper) ctx.filter = "grayscale(1) contrast(1.15)";
      ctx.drawImage(frame, ...around2(frame, g, w / h, plain ? 9 : 3.6), 0, 0, w, h);
      ctx.restore();
      const ink = paper ? "#15161a" : kit.ink, strong = paper ? (isLight(a) ? ink : a) : null;
      if (tall) {
        block(ctx, { pre: text.pre, big: text.big, post: [] }, kit, [m, H * 0.09, W - m * 2, H * (paper ? 0.225 : 0.28)], age, { ...o, align: "center", from: "bottom", ink, color: strong, top: u * 0.24, most: 2 });
        if (text.post.length) block(ctx, { pre: text.post, big: [], post: [] }, kit, [m, H * (paper ? 0.785 : 0.915), W - m * 2, H * 0.08], age, { ...o, align: "center", ink, smallSize: paper ? 0.054 : 0.045 });
      } else block(ctx, text, kit, [g.side === "left" ? x + w + m : m, H * 0.14, W - w - m * 3.6, H * 0.72], age, { ...o, from: "middle", ink, color: strong, top: u * 0.2 });
    } else if (design === "split") {
      const part = land(age / (g.calm ? 1.1 : 0.55)), cutAt = lerp(tall ? H : W, tall ? H * 0.54 : W * 0.52, part), rest = tall ? H * 0.54 : W * 0.52;
      if (tall) { ctx.drawImage(frame, ...around2(frame, g, W / cutAt, plain ? 9 : 4.6 / push), 0, 0, W, cutAt + 2); } else ctx.drawImage(frame, ...around2(frame, g, cutAt / H, plain ? 9 : 4 / push), g.side === "left" ? 0 : W - cutAt, 0, cutAt + 2, H);
      ctx.fillStyle = a;
      if (tall) ctx.fillRect(-9, cutAt, W + 18, H); else ctx.fillRect(g.side === "left" ? cutAt : -9, -9, W - cutAt + 9, H + 18);
      block(ctx, text, kit, tall ? [m, rest + H * 0.045, W - m * 2, H * 0.34] : [g.side === "left" ? rest + m : m, H * 0.12, W - rest - m * 2, H * 0.76], age, { ...o, from: tall ? "top" : "middle", ink: dark, color: dark, top: u * 0.24 });
    } else { // duo
      ctx.filter = "grayscale(1) contrast(1.25)";
      ctx.drawImage(frame, ...rect(g, { ...stand({ ...g, design: "close" }, W, H), k: 1.15 * push }, W, H));
      ctx.filter = "none";
      ctx.globalCompositeOperation = "multiply"; ctx.fillStyle = mix(a, "#ffffff", 0.1); ctx.fillRect(-9, -9, W + 18, H + 18);
      ctx.globalCompositeOperation = "lighten"; ctx.fillStyle = mix(a, "#000000", 0.82); ctx.fillRect(-9, -9, W + 18, H + 18);
      ctx.globalCompositeOperation = "source-over";
      shade(ctx, W, H, 0.4, 1, 0.9, mix(a, "#000000", 0.85));
      block(ctx, text, kit, [m, H * 0.5, W - m * 2, H * 0.38], age, { ...o, align: tall ? "left" : "center", from: "bottom", ink: "#ffffff", color: "#ffffff", top: u * 0.3 });
    }
  }
  ctx.restore();
}
/** The small words where the huge ones stand apart: what is said before them, then what comes after. Together they would make no sense. */
const leftOver = ({ pre, big, post }, age) => (!big.length ? [] : post.length && age >= post[0].at - 0.05 ? post : pre.length > 1 || pre[0]?.text.length > 5 ? pre : []);
/** A strip with the small words, as a label on a poster. */
function strip(ctx, words, kit, W, H, t, y, bg, ink, u) {
  const size = u * 0.05, lines = wrapped(ctx, words, kit.small, size, W * 0.78);
  setType(ctx, kit.small, size);
  const wide = Math.max(...lines.map((l) => ctx.measureText(cased(l.map((i) => words[i].text).join(" "), kit.small)).width)), h = lines.length * size * 1.2 + size * 0.7, p = land((t - words[0].at + 0.1) / 0.4);
  if (p <= 0) return;
  const top = y - h;
  ctx.save();
  ctx.fillStyle = bg;
  card(ctx, W / 2 - (wide / 2 + size * 0.6) * p, top, (wide + size * 1.2) * p, h, size * 0.25);
  ctx.fill(); ctx.clip();
  lines.forEach((ids, i) => line(ctx, words, ids, kit.small, size, W / 2, top + size * 1.3 + i * size * 1.2, "center", ink, t));
  ctx.restore();
}
