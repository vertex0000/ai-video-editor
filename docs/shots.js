// Whole shots: background, person, type and movement as one composition, the way an editor builds them.
// A shot gets the finished video frame and decides where everything goes. Its text is what is being said, so it needs no captions.
import { FONTS, alpha, findThing, thingReady, findPerson, isLight } from "./draw.js?v=34";
import { hasKeys, moved } from "./keys.js?v=34";
import { drawItems } from "./scenes.js?v=34";
import { drawArt, isPicture } from "./art.js?v=34";
import { emptyRoom } from "./cut.js?v=34";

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
  glow: { label: "Creator glow", accent: "#e9ff4a", ink: "#ffffff", base: "#090a07", enter: "zoom", small: { font: "inter", weight: 700, tight: -0.03 }, big: { font: "script", line: 1.12, more: 1.12, glow: 1, tilt: -4, first: true, lift: 0.03 } },
  neon: { label: "Creator bold", accent: "#4dffa6", ink: "#ffffff", base: "#060a09", enter: "zoom", small: { font: "montserrat", weight: 700, tight: -0.03 }, big: { font: "montserrat", weight: 900, upper: true, tight: -0.05, line: 0.94, glow: 0.7 } },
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
  chest: { label: "Key word on the chest" },
  round: { label: "In a circle" },
};
const LIVE = new Set(["full", "product", "close", "chest", "stack", "behind", "far", "number", "end"]); // the same room: one glides into the next

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mix = (a, b, k) => `#${rgb(a).map((v, i) => Math.round(v + (rgb(b)[i] - v) * k).toString(16).padStart(2, "0")).join("")}`;
/** Does this shot cut the person out? */
export const cutsOut = (g) => ["stack", "behind", "far", "poster"].includes(g.design) || (LIVE.has(g.design) && !!g.layers?.some((o) => (o.behind && !o.off) || (o.type === "person" && !untouched(o))));
/** What stands behind the person where the room isn't seen as it is. A shot without this is from before there was a choice: "soft". */
export const ROOMS = { real: { label: "The real room, darker" }, soft: { label: "Out of focus" }, dark: { label: "Black" } };
/** The layers of a shot. The words have one for each part, or one for a single word, by its place in the speech (see wordId). */
export const LAYERS = { room: "Background", person: "Person", words: "Words" };
export const WORDS = { pre: "Words before", big: "Big words", post: "Words after" };
const HAS_FIGURE = new Set(["full", "product", "close", "chest", "stack", "behind", "far", "poster", "paper", "frame", "round", "split"]);
export const isOwn = (o) => o.type === "words" && !Object.hasOwn(WORDS, o.part);
export const wordId = (w, n) => `w${w.index === undefined ? n : `${w.mediaId}:${w.index}`}`;
/** Is a layer still where the design put it? */
const untouched = (o) => !o.x && !o.y && !o.rotate && !o.off && !o.at && o.until === undefined && (o.scale ?? 1) === 1 && (o.opacity ?? 1) === 1 && !hasKeys(o);
const PLAIN = [{ type: "room" }, { type: "person" }, ...Object.keys(WORDS).map((part) => ({ type: "words", part }))].map((o) => ({ ...o, x: 0, y: 0, at: 0 }));
/** What a shot is made of, the one at the back first. It has layers of its own once somebody changed one. */
export const layersOf = (g) => g.layers || PLAIN;
/** What this layer shows in this shot: its words, or a name; empty if this design has nothing for it now. */
export function nameOfLayer(g, o, words) {
  if (o.type === "room") return LAYERS.room;
  if (o.type === "person") return HAS_FIGURE.has(g.design) ? (["paper", "frame", "round", "split"].includes(g.design) ? "Picture" : LAYERS.person) : "";
  if (o.type !== "words") return null;
  const text = g.calm ? headline(g, words) : textOf(g, words), all = [...text.pre, ...text.big, ...text.post], single = new Set((g.layers || []).filter(isOwn).map((q) => q.part));
  return (isOwn(o) ? all.filter((w) => w.id === o.part) : text[o.part].filter((w) => !single.has(w.id))).map((w) => w.text).join(" ");
}
/** The ids of the words that a layer shows now. */
export const wordsOfLayer = (g, o, words) => { const single = new Set(layersOf(g).filter(isOwn).map((q) => q.part)); return (isOwn(o) ? [] : textOf(g, words)[o.part]).map((w) => w.id).filter((id) => !single.has(id)); };
/** Something drawn on top of a shot: marks a place, or says a number. at: [x, y] from 0 to 1 in a picture of W by H. from: when it comes, in seconds of the shot. */
export const MARKS = { ring: "Circle around a thing", line: "Line under or to a thing", label: "Small label", number: "Number", flock: "Things flying behind the person" };
/** Where the things of a flock fly to. */
export const FLIGHTS = { up: "Up", down: "Down", out: "Out from the middle" };
export function markOf(kind, { at: [px, py] = [0.5, 0.5], text = "", from = 0, size = 1, kit = "studio" }, W, H) {
  const u = Math.min(W, H), x = ((px - 0.5) * W) / u, y = ((py - 0.5) * H) / u, k = KITS[kit] || KITS.studio, base = { x, y, at: Math.max(0, from), opacity: 1, rotate: 0, loop: "none", glow: 0, shadow: 0 };
  if (kind === "ring") return { ...base, type: "ring", size: 0.3 * size, thick: 0.008, value: 1, enter: "grow", time: 0.7, color: "main" };
  if (kind === "line") return { ...base, type: "line", x: x - 0.13 * size, x2: x + 0.13 * size, y2: y, thick: 0.012, enter: "grow", time: 0.5, color: "main" };
  if (kind === "flock") return { type: "flock", icon: "emoji:money-with-wings", behind: true, x: 0, y: 0, at: Math.max(0, from), opacity: 1, rotate: 0, count: 14, size: 0.15 * size, speed: 1, way: "up" };
  if (kind === "number") return { ...base, type: "text", text: text || "100", font: k.big.font, size: 0.2 * size, weight: "bold", align: "center", enter: "count", time: 1, color: "main", shadow: 0.5, w: 0.9 };
  return { ...base, type: "text", text: text || "Label", font: k.small.font, size: 0.05 * size, weight: "bold", align: "center", enter: "rise", time: 0.45, color: "ink", shadow: 0.8, w: 0.8 };
}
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
export const kitFonts = (g) => [KITS[g.kit] || KITS.studio].flatMap((k) => [k.small.font, k.big.font]).concat((g.layers || []).map((o) => o.font).filter(Boolean));
export { cutFine, cutSubject, hasCut, standsOut } from "./cut.js?v=34";
const clamp = (v) => Math.min(1, Math.max(0, v)), lerp = (a, b, p) => a + (b - a) * p;
const land = (p) => (p >= 1 ? 1 : 1 - 2 ** (-10 * clamp(p))); // quick start, long soft landing
const canvas = () => { const c = document.createElement("canvas"); return [c, c.getContext("2d", { willReadFrequently: false })]; };
const fit = (c, w, h) => { if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } };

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
/** Put what is drawn next where its layer wants it: moved, turned and scaled around its own middle. */
function place(ctx, o, cx, cy, u) {
  if (!o.x && !o.y && !o.rotate && (o.scale ?? 1) === 1) return;
  ctx.translate(cx + (o.x || 0) * u, cy + (o.y || 0) * u);
  if (o.rotate) ctx.rotate((o.rotate * Math.PI) / 180);
  ctx.scale(o.scale ?? 1, o.scale ?? 1);
  ctx.translate(-cx, -cy);
}
const going = (o, age) => (o.until === undefined ? 1 : clamp((o.until - age) / 0.22));
/** What the layers of a shot say about a word: null when it isn't shown. Undefined for a shot without layers of its own. */
function typist(g, age, u) {
  if (!g.layers) return undefined;
  const now = new Map(g.layers.filter((o) => o.type === "words").map((o) => [o.part, moved(o, age)])), seen = (o) => (!o || o.off || age < (o.at || 0) - 0.08 || age > (o.until ?? Infinity) ? null : o);
  return { u, age, of: (word) => seen(now.get(word.id) || now.get(word.part)) };
}
/** The light around a glowing word: something dark first, so that it is read on a white shirt too. */
function shine(ctx, text, x, y, size, much) {
  const light = ctx.fillStyle;
  ctx.shadowOffsetX = ctx.shadowOffsetY = 0;
  for (const [colour, a, wide] of [["#000000", 0.6, 0.3], [light, 0.6 * much, 0.42], [light, 0.75 * much, 0.13]]) {
    ctx.shadowColor = alpha(colour, a); ctx.shadowBlur = size * wide;
    ctx.fillText(text, x, y);
  }
  ctx.shadowColor = "transparent";
}
/** One line of words, each coming in as it is spoken. how: see typist(), with back: are these the ones behind the person? mid: the middle of the block. */
function line(ctx, words, ids, kind, size, x, y, align, color, t, soft, how, mid) { // soft: true, or how long a word takes
  setType(ctx, kind, size);
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  const gap = ctx.measureText(" ").width, wide = ids.map((i) => ctx.measureText(cased(words[i].text, kind)).width), all = wide.reduce((a, b) => a + b, 0) + gap * (ids.length - 1);
  let next = align === "left" ? x : align === "right" ? x - all : x - all / 2;
  ids.forEach((i, n) => {
    const at = next, own = how?.of(words[i]);
    next += wide[n] + gap;
    if (how && (!own || (own.behind ?? how.natural) !== how.back)) return;
    const p = (t - Math.max(words[i].at, own?.at || 0) + 0.08) / (soft > 1 ? soft - 1 : soft ? 0.42 : 0.3);
    if (p > 0) {
      const q = land(p);
      ctx.save();
      ctx.globalAlpha *= clamp(p * 2.2) * (own ? (own.opacity ?? 1) * going(own, how.age) : 1);
      if (own) place(ctx, own, ...(isOwn(own) ? [at + wide[n] / 2, y - size * 0.35] : mid), how.u);
      ctx.fillStyle = own?.color || (typeof color === "function" ? color(i) : color);
      const way = kind.enter, far = (1 - q) * size;
      if (way === "slide") ctx.translate(-far * 0.35, 0);
      else if (way === "zoom") { const k = 1 + (1 - q) * 0.12; ctx.translate(at + wide[n] / 2, y - size * 0.35); ctx.scale(k, k); ctx.translate(-at - wide[n] / 2, size * 0.35 - y); }
      else if (way === "wipe") { ctx.beginPath(); ctx.rect(at - size * 0.1, y - size * 1.1, (wide[n] + size * 0.2) * q, size * 1.5); ctx.clip(); }
      else if (way !== "blur") ctx.translate(0, far * (soft ? 0.12 : 0.3));
      if (p < 1 && (way === "blur" || (soft && way !== "wipe"))) ctx.filter = `blur(${(far * (way === "blur" ? 0.16 : 0.06)).toFixed(1)}px)`;
      if (kind.glow && isLight(ctx.fillStyle)) shine(ctx, cased(words[i].text, kind), at, y, size, kind.glow);
      ctx.fillText(cased(words[i].text, kind), at, y);
      ctx.restore();
    }
  });
}
/** The middle of some lines across, for their layer to turn and grow around. */
function middle(ctx, words, lines, kind, size, x, align) {
  setType(ctx, kind, size);
  const gap = ctx.measureText(" ").width, w = Math.max(...lines.map((ids) => ids.reduce((sum, i) => sum + ctx.measureText(cased(words[i].text, kind)).width, gap * (ids.length - 1))));
  return align === "left" ? x + w / 2 : align === "right" ? x - w / 2 : x;
}
/**
 * The spoken words as a block: small, big, small. box: [left, top, width, height] in pixels.
 * from: "top" | "middle" | "bottom", where the block sits in its box. part: "big" or "small" to draw only those.
 */
function block(ctx, text, kit, box, t, { align = "left", from = "top", top = Infinity, u, color, ink = kit.ink, part = "all", most = 3, smallSize = 0.066, slow = true, how, loose, apart: wide = false }) {
  const [x0, y0, w, h] = box, s = smallSize * u * (kit.small.size || 1), x = align === "left" ? x0 : align === "right" ? x0 + w : x0 + w / 2, more = kit.big.more || 1;
  const { pre, big, post } = text, none = !big.length, size = none ? s * 1.35 : s;
  const a = pre.length ? wrapped(ctx, pre, kit.small, size, w) : [], c = post.length ? wrapped(ctx, post, kit.small, size, w) : [];
  const step = size * 1.16, room = h - (a.length + c.length) * step;
  const b = none ? null : largest(ctx, big, kit.big, w, Math.max(room, h * 0.3), Math.min(top, u * 0.3) * more, most);
  const tall = b ? b.lines.length * b.size * (kit.big.line || 1) * 0.86 : 0, all = (a.length + c.length) * step + tall + (b ? s * 0.35 : 0), hangs = loose && b && c.length && !kit.big.upper && b.lines.at(-1).some((i) => /[gjpqy]/.test(big[i].text)) ? b.size * 0.13 : 0; // a "g" would hang into the small line below
  let y = y0 + (from === "top" ? 0 : from === "bottom" ? h - all - hangs : (h - all - hangs) / 2);
  const bigColor = color || (kit.big.white ? ink : kit.accent), mid = (words, lines, kind, z, high) => how && lines.length && [middle(ctx, words, lines, kind, z, x, align), y + high / 2];
  // apart: what is said before begins where the big words begin, and what comes after ends where they end
  const span = (words, lines, kind, z) => { setType(ctx, kind, z); const gap = ctx.measureText(" ").width; return Math.max(0, ...lines.map((ids) => ids.reduce((sum, i) => sum + ctx.measureText(cased(words[i].text, kind)).width, gap * (ids.length - 1)))); };
  const reach = wide && b && align === "center" ? span(big, b.lines, kit.big, b.size) : 0, edge = (words, lines, way) => (reach && lines.length && span(words, lines, kit.small, size) < reach * 0.92 ? [x + (way === "left" ? -reach / 2 : reach / 2), way] : [x, align]);
  const [ax, away] = edge(pre, a, "left"), [cx, cway] = edge(post, c, "right");
  let at = mid(pre, a, kit.small, size, a.length * step);
  for (const ids of a) { y += step; if (part !== "big") line(ctx, pre, ids, kit.small, size, ax, y - step * 0.2, away, ink, t, false, how, at); }
  if (b) {
    y += s * 0.12;
    at = mid(big, b.lines, kit.big, b.size, tall);
    const cap = b.size * (kit.big.line || 1) * 0.86;
    if (kit.big.tilt) { ctx.save(); ctx.translate(x, y + tall / 2); ctx.rotate((kit.big.tilt * Math.PI) / 180); ctx.translate(-x, -y - tall / 2); }
    for (const ids of b.lines) { y += cap; if (part !== "small") line(ctx, big, ids, kit.big, b.size, x, y - cap * 0.06, align, (i) => (!color && kit.big.white && i === big.length - 1 ? kit.accent : bigColor), t, slow, how, at); }
    if (kit.big.tilt) ctx.restore();
    y += s * 0.23 + hangs;
  }
  at = mid(post, c, kit.small, size, c.length * step);
  for (const ids of c) { y += step; if (part !== "big") line(ctx, post, ids, kit.small, size, cx, y - step * 0.2, cway, ink, t, false, how, at); }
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

const keep = (map, key, make) => { if (!map.has(key)) { if (map.size > 300) map.clear(); map.set(key, make()); } return map.get(key); };
const [tiny, tinyCtx] = [document.createElement("canvas")].flatMap((c) => [c, c.getContext("2d", { willReadFrequently: true })]);
const lights = new Map(), spots = new Map(); // one answer for a whole shot, so that nothing flickers
/** How much darker a picture has to get so that a person and words stand out in front of it. A bright room more than a dark one. */
const dimOf = (key, frame, to) => keep(lights, key, () => {
  fit(tiny, 16, 16);
  tinyCtx.drawImage(frame, 0, 0, 16, 16);
  const d = tinyCtx.getImageData(0, 0, 16, 16).data;
  let sum = 0;
  for (let i = 0; i < d.length; i += 4) sum += (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / 255;
  return Math.min(0.66, Math.max(0.24, to / Math.max(0.05, sum / 256)));
});
/** Where a picture has room for words: the side and the end where the least is going on. band: how far down a line can stand behind the subject and still be read, or null. */
const spotOf = (key, frame, subject, clear) => keep(spots, key, () => {
  fit(tiny, 48, 48);
  tinyCtx.clearRect(0, 0, 48, 48);
  tinyCtx.drawImage(frame, 0, 0, 48, 48);
  const d = tinyCtx.getImageData(0, 0, 48, 48).data, busy = { top: 0, bottom: 0, left: 0, right: 0 };
  let own = null;
  if (subject) { tinyCtx.clearRect(0, 0, 48, 48); tinyCtx.drawImage(subject, 0, 0, 48, 48); own = tinyCtx.getImageData(0, 0, 48, 48).data; }
  const at = (x, y) => { const i = (y * 48 + x) * 4; return (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / 255; };
  for (let y = 0; y < 47; y++) for (let x = 0; x < 47; x++) {
    const v = Math.abs(at(x, y) - at(x + 1, y)) + Math.abs(at(x, y) - at(x, y + 1)) + at(x, y) * 0.03 + (own ? (own[(y * 48 + x) * 4 + 3] / 255) * 0.25 : 0) + (clear && Math.hypot(x / 47 - clear[0], y / 47 - clear[1]) < 0.16 ? 0.6 : 0);
    if (y < 17) busy.top += v; else if (y > 29) busy.bottom += v;
    if (x < 23) busy.left += v; else if (x > 24) busy.right += v;
  }
  let band = null;
  if (own) for (let y = 3, best = 1; y < 25; y++) { // about a tenth of the line hidden looks deep; more, and nobody can read it
    let hid = 0;
    for (let v = y; v < y + 11; v++) for (let x = 3; x < 45; x++) hid += own[(v * 48 + x) * 4 + 3] / 255 / 462;
    if (hid < 0.16 && Math.abs(hid - 0.09) < best) { best = Math.abs(hid - 0.09); band = [y / 48, 11 / 48]; }
  }
  return { y: busy.top < busy.bottom ? "top" : "bottom", x: busy.left < busy.right ? "left" : "right", band };
});
const [stage, stageCtx] = canvas(), [half, halfCtx] = canvas();
/** Everything outside of box fades away where the picture ends before the edge of the canvas. */
function feather(c, [x, y, w, h], W, H, much = 0.12) {
  c.save();
  c.globalCompositeOperation = "destination-out";
  for (const [edge, dir] of [[x, 1], [x + w, -1]]) if (edge > 1 && edge < W - 1) {
    const f = c.createLinearGradient(edge, 0, edge + dir * w * much, 0);
    f.addColorStop(0, "#000"); f.addColorStop(1, "transparent");
    c.fillStyle = f;
    c.fillRect(dir > 0 ? edge - 2 : edge - w * much, 0, w * much + 2, H);
  }
  if (y > 1) {
    const f = c.createLinearGradient(0, y, 0, y + h * much);
    f.addColorStop(0, "#000"); f.addColorStop(1, "transparent");
    c.fillStyle = f;
    c.fillRect(0, y - 2, W, h * much + 2);
  }
  c.restore();
}
/** The real picture behind the person, as dark as it needs to be, with its own lamps and windows still in it. level: how much of that is there, from 0 to 1. */
function realRoom(ctx, picture, box, level, key, kit, W, H, to = 0.18, around = null) {
  const k = 0.5, w = Math.round(W * k), h = Math.round(H * k), small = box.map((v) => v * k), whole = box[0] <= 1 && box[1] <= 1 && box[0] + box[2] >= W - 1; // at half the size: the room is a little soft, and it is quick
  fit(stage, w, h);
  stageCtx.imageSmoothingQuality = "high";
  if (!whole) soft(stageCtx, around?.() || picture, w, h); // without a second, blurred person
  if (whole) stageCtx.drawImage(picture, ...small);
  else {
    fit(half, w, h);
    halfCtx.clearRect(0, 0, w, h);
    halfCtx.drawImage(picture, ...small);
    feather(halfCtx, small, w, h, 0.2);
    stageCtx.drawImage(half, 0, 0);
  }
  ctx.save();
  ctx.imageSmoothingQuality = "high";
  ctx.filter = `brightness(${lerp(1, dimOf(key, picture, to), level).toFixed(3)}) saturate(${lerp(1, 0.88, level).toFixed(3)}) contrast(${lerp(1, 1.05, level).toFixed(3)})`;
  ctx.drawImage(stage, 0, 0, W, H);
  ctx.filter = "none";
  const f = ctx.createRadialGradient(W / 2, H * 0.48, Math.min(W, H) * 0.35, W / 2, H * 0.48, Math.hypot(W, H) * 0.56);
  f.addColorStop(0, alpha(kit.base, 0));
  f.addColorStop(1, alpha(kit.base, 0.62 * level));
  ctx.fillStyle = f;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}
const [sheet, sheetCtx] = canvas();
/** Draw a layer that isn't words: draw(ctx) puts it where the design wants it. o: the layer, null if the shot has none like it any more, undefined for a shot without layers of its own. */
function lay(ctx, o, age, cx, cy, W, H, draw) {
  if (o === undefined) return draw(ctx);
  if (!o || o.off || age < (o.at || 0) || age > (o.until ?? Infinity)) return;
  const a = (o.opacity ?? 1) * (o.at ? clamp((age - o.at) / 0.3) : 1) * going(o, age), u = Math.min(W, H);
  if (a <= 0) return;
  if (a >= 1) { ctx.save(); place(ctx, o, cx, cy, u); draw(ctx); ctx.restore(); return; }
  fit(sheet, W, H);
  sheetCtx.save();
  sheetCtx.clearRect(0, 0, W, H);
  place(sheetCtx, o, cx, cy, u);
  draw(sheetCtx);
  sheetCtx.restore();
  ctx.save();
  ctx.globalAlpha *= a;
  ctx.drawImage(sheet, 0, 0);
  ctx.restore();
}

// ---------- new angles ----------
/** How often a shot of the real picture jumps to another angle, in seconds. */
export const PACES = { 0: "One angle", 2.6: "Every 3 seconds", 1.8: "Every 2 seconds", 1.3: "Very often" };
export const canCut = (g) => ["full", "product", "close", "chest"].includes(g.design) && !g.calm;
const NEAR = [1, 1.2, 1.08, 1.32];
/** The angles of a shot: [{ at, k }], each beginning with a word. The picture comes nearer or goes back at once, like another camera. */
export function anglesOf(g, words) {
  const first = Math.round(g.start * 10) % NEAR.length, out = [{ at: 0, k: g.pace && canCut(g) ? NEAR[first] : 1 }];
  if (!g.pace || !canCut(g)) return out;
  for (const w of words) {
    const at = w.start - g.start - 0.04;
    if (at - out.at(-1).at >= g.pace * 0.8 && g.end - g.start - at > 0.7) out.push({ at, k: NEAR[(first + out.length) % NEAR.length] });
  }
  return out;
}
/** The box of the picture at this moment, seen from the angle it has now. */
function angled(g, words, age, box, W, H) {
  const { at, k } = anglesOf(g, words).findLast((o) => age >= o.at - 0.001) || { at: 0, k: 1 }, [x0, y0, x1, y1] = g.face || [0.4, 0.36, 0.6, 0.48];
  const much = Math.max(1, Math.min(k, (0.4 * H) / ((y1 - y0) * box[3]))) * (1 + 0.03 * (1 - land((age - at) / 0.4))), px = Math.min(W, Math.max(0, box[0] + ((x0 + x1) / 2) * box[2])), py = Math.min(H, Math.max(0, box[1] + ((y0 + y1) / 2) * box[3]));
  return [px - (px - box[0]) * much, py - (py - box[1]) * much, box[2] * much, box[3] * much];
}

// ---------- many small things in the air ----------
const dice = (n) => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); }; // the same at every look, so that nothing jumps
function fly(ctx, o, W, H, u, age) {
  const t = age - (o.at || 0), n = Math.min(40, Math.max(1, Math.round(o.count || 14))), speed = o.speed || 1;
  if (o.off || t <= 0 || age > (o.until ?? Infinity) || !isPicture(o.icon)) return;
  ctx.save();
  ctx.globalAlpha *= clamp(t / 0.22) * going(o, age) * (o.opacity ?? 1);
  place(ctx, o, W / 2, H / 2, u);
  for (let i = 0; i < n; i++) {
    const a = dice(i + 1), b = dice(i + 51), near = 0.55 + 0.75 * dice(i + 101), size = (o.size || 0.15) * u * near;
    let x, y;
    if (o.way === "out") {
      const q = 1 - 2 ** (-3.2 * speed * Math.max(0, t - a * 0.2)), turn = ((i + b * 0.7) / n) * Math.PI * 2, far = (0.3 + 0.4 * near) * q;
      x = W / 2 + Math.cos(turn) * far * W * 0.85; y = H * 0.42 + Math.sin(turn) * far * H * 0.6 + 0.05 * u * t * t;
    } else {
      const f = ((t * speed * near) / 2.6 + b) % 1;
      x = ((i * 0.618 + a * 0.12) % 1) * W + Math.sin(t * 1.4 + a * 6) * 0.03 * u; y = o.way === "down" ? -size + f * (H + size * 2) : H + size - f * (H + size * 2);
    }
    ctx.save();
    if (o.behind) ctx.globalAlpha *= clamp((H * 0.76 - y) / (H * 0.14)); // down there the person fades away, and it would be seen through them
    ctx.translate(x, y);
    ctx.rotate(Math.sin(t * (1 + a) + b * 6) * 0.45);
    ctx.scale(0.72 + 0.28 * Math.cos(t * (1.6 + b) + a * 6), 1); // as if it turned in the air
    drawArt(ctx, { icon: o.icon }, size);
    ctx.restore();
  }
  ctx.restore();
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
function figure(ctx, person, box, { W, H, filter = "", fade = 0, outline = null }) {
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
  const len = g.end - g.start, said = words.map((w, n) => ({ text: w.word, at: w.start - g.start, id: wordId(w, n) })), [a, b] = g.big || [1, 0];
  const isBig = (o) => o.at >= a - 0.03 && o.at < b - 0.03, tidy = (o) => ({ ...o, text: o.text.replace(/[,;:]+$/, "").replace(/\.$/, "") });
  const i = said.findIndex(isBig);
  if (i < 0) return { pre: said.map((o) => ({ ...tidy(o), part: "pre" })), big: [], post: [] };
  let j = i;
  while (j < said.length && isBig(said[j])) j++;
  // the huge words come as one phrase, and early enough to be read before the shot is over
  const first = Math.min(said[i].at, Math.max(0.05, len - 0.85));
  return { pre: said.slice(0, i).map((o, n) => ({ ...tidy(o), part: "pre", at: Math.min(o.at, first - 0.06 * (i - n)) })), big: said.slice(i, j).map((o, n) => ({ ...tidy(o), part: "big", at: Math.min(o.at, first + 0.1 * n) })), post: said.slice(j).map((o) => ({ ...tidy(o), part: "post" })) };
}

/** Only the big words, as one phrase that comes once and stays. */
function headline(g, words) {
  const { big } = textOf(g, words), at = big.length ? Math.max(0.15, Math.min(big[0].at, g.end - g.start - 1.8)) : 0;
  return { pre: [], big: big.map((o) => ({ ...o, at })), post: [] };
}
/** Words and marks in a clip that covers the whole picture: every design keeps its way of setting type, but finds its place in this clip. */
function inClip(g, design, text, kit, spot, { W, H, u, m, tall, age, o }) {
  const calls = [], add = (back, draw, shadeIt) => calls.push({ back, draw, shade: shadeIt }), top = spot.y === "top";
  if (design === "behind" || design === "far") {
    const words = { pre: [], big: text.big.length ? text.big : text.pre, post: [] }, deep = !!spot.band;
    const box = deep ? [m * 0.6, spot.band[0] * H, W - m * 1.2, spot.band[1] * H] : [m * 0.6, top ? H * 0.09 : H * 0.42, W - m * 1.2, H * 0.36];
    add(deep, (ctx, how) => block(ctx, words, kit, box, age, { ...o, how, align: "center", from: deep ? "middle" : top ? "top" : "bottom", part: "big", top: u * (tall ? 0.42 : 0.5), most: tall ? 2 : 1 }), deep ? null : (ctx) => shade(ctx, W, H, top ? 0.55 : 0.35, top ? 0 : 1, 0.6, kit.base));
    const rest = leftOver(text, age);
    if (rest.length) add(false, (ctx, how) => block(ctx, { pre: rest, big: [], post: [] }, kit, [m, H * 0.72, W - m * 2, H * (tall ? 0.14 : 0.18)], age, { ...o, how, align: "center", from: "bottom", smallSize: 0.05 }), (ctx) => shade(ctx, W, H, 0.6, 1, 0.75, kit.base));
  } else if (design === "stack") {
    const left = spot.x === "left";
    if (tall) add(false, (ctx, how) => block(ctx, text, kit, [m, H * (top ? 0.085 : 0.54), W - m * 2, H * 0.32], age, { ...o, how, align: g.side === "left" ? "right" : "left", from: top ? "top" : "bottom", top: u * 0.26 }), (ctx) => shade(ctx, W, H, top ? 0.52 : 0.42, top ? 0 : 1, 0.72, kit.base));
    else add(false, (ctx, how) => block(ctx, text, kit, [left ? m : W * 0.5, H * 0.14, W * 0.5 - m, H * 0.72], age, { ...o, how, align: left ? "left" : "right", from: "middle", top: u * 0.24 }), (ctx) => {
      const f = ctx.createLinearGradient(left ? W * 0.68 : W * 0.32, 0, left ? 0 : W, 0);
      f.addColorStop(0, alpha(kit.base, 0)); f.addColorStop(1, alpha(kit.base, 0.72));
      ctx.fillStyle = f;
      ctx.fillRect(0, 0, W, H);
    });
  } else if (design === "number" || design === "end") {
    const n = design === "number";
    add(false, (ctx, how) => block(ctx, text, kit, n ? [m, H * 0.2, W - m * 2, H * 0.52] : [m, H * 0.22, W - m * 2, H * 0.46], age, { ...o, how, align: "center", from: "middle", ...(n ? { top: u * 0.5, most: 2, smallSize: 0.07 } : { top: u * 0.22 }) }), (ctx) => { ctx.fillStyle = alpha(kit.base, 0.5); ctx.fillRect(0, 0, W, H); });
  } else add(false, (ctx, how) => block(ctx, text, kit, top ? [m, H * 0.09, W - m * 2, H * 0.26] : tall ? [m, H * 0.6, W - m * 2, H * 0.26] : [W * 0.12, H * 0.58, W * 0.76, H * 0.34], age, { ...o, how, align: "center", from: top ? "top" : "bottom", top: u * 0.19, most: 2, smallSize: 0.062 }), (ctx) => shade(ctx, W, H, top ? 0.48 : 0.48, top ? 0 : 1, 0.76, kit.base));
  return calls;
}
/**
 * Draw shot g at time t over the whole picture.
 * frame: canvas with the video as it is now. person(): the cut-out of it, or null. words: spoken in this shot. before: the shot that ended just now.
 * plain: a clip or photo is shown in place of the speaker. inside: then the words are set into it; stands: something stands out in the clip, and subject() is that, cut out, or null while it isn't known; clear: a point in the clip that no word should cover.
 * room: a clip to put behind the person in place of the room. bare: only what its layers draw, to find out where they are. size: when ctx has another scale.
 */
export function drawShot(ctx, g, t, { frame, person, words, before = null, plain = false, inside = false, stands = false, subject = () => null, clear = null, room = null, bare = false, size = [ctx.canvas.width, ctx.canvas.height] }) {
  const [W, H] = size, u = Math.min(W, H), tall = H > W, age = t - g.start, len = g.end - g.start, base = KITS[g.kit] || KITS.studio, own = (part) => g.layers?.find((o) => o.type === "words" && o.part === part);
  const face = (kind, ...from) => { const f = from.find(Boolean); return f ? { ...kind, font: f } : kind; };
  const kit = { ...base, ...(g.accent && { accent: g.accent }), small: face(base.small, own("pre")?.font, own("post")?.font), big: face(base.big, own("big")?.font, g.font) }, text = capital(g.calm ? headline(g, words) : textOf(g, words), kit), m = tall ? 0.075 * W : 0.06 * W, within = plain && inside && LIVE.has(g.design), design = plain && LIVE.has(g.design) && !within ? "full" : g.design, o = { u, loose: !!g.room, ...(g.calm ? { slow: 1.9 } : {}) };
  const pushOf = (one, a) => 1 + (one.calm ? (one.design === "product" ? 0.07 : 0.045) : 0.035) * clamp(a / Math.max(1.5, one.end - one.start)), push = pushOf(g, age);
  const grown = (b, p, d) => [b[0] - (b[2] * (p - 1)) / 2, b[1] - b[3] * (p - 1) * (d === "product" ? 0.56 : 0.35), b[2] * p, b[3] * p];
  // the layers of this shot, if somebody changed them
  const layer = (type) => { if (!g.layers) return undefined; const one = g.layers.find((q) => q.type === type); return one ? moved(one, age) : null; }, how = typist(g, age, u), says = !how || text.pre.concat(text.big, text.post).some((w) => how.of(w));
  const more = (g.layers || []).filter((q) => !Object.hasOwn(LAYERS, q.type)), extras = (c, back) => {
    const items = more.filter((q) => q.type !== "flock" && !!q.behind === back);
    if (!items.length) return;
    c.save();
    c.translate(W / 2, H / 2);
    c.textAlign = "center"; c.textBaseline = "middle";
    drawItems(c, { items }, { color: kit.accent, tpl: "shot" }, { ink: kit.ink, soft: mix(kit.ink, kit.base, 0.35), panel: mix(kit.base, "#ffffff", 0.1), base: kit.base, on: isLight(kit.accent) ? "#101114" : "#ffffff" }, u, age);
    c.restore();
  };
  /** calls: { back, draw(ctx, how), shade(ctx) }; back: the design has these words behind the person. */
  const say = (calls, back) => {
    for (const q of more) if (q.type === "flock" && !!q.behind === back) fly(ctx, moved(q, age), W, H, u, age); // farther away than the words
    for (const c of calls) {
      if (c.back === back && c.shade && says && !bare) c.shade(ctx);
      ctx.save();
      if (g.room && LIVE.has(design) && !back) { ctx.shadowColor = "rgba(0,0,0,0.5)"; ctx.shadowBlur = u * 0.022; ctx.shadowOffsetY = u * 0.002; } // read on a white shirt too
      if (how) c.draw(ctx, { ...how, natural: c.back, back }); else if (c.back === back) c.draw(ctx);
      ctx.restore();
    }
    extras(ctx, back);
  };
  ctx.save();
  ctx.textBaseline = "alphabetic";
  if (within) {
    const box = grown([0, 0, W, H], push, design), deep = design === "behind" || design === "far" || more.some((o) => o.behind) || !!g.layers?.some((o) => o.behind || (o.type === "person" && !untouched(o)));
    const name = `${g.start}:${g.end}:${W}:${stands}`, who = stands && (deep || !spots.has(name)) ? subject() : null, spot = spotOf(who || !stands || spots.has(name) ? name : `${name}?`, frame, who, clear); // "?": what the clip shows isn't known yet
    const calls = inClip(g, design, text, kit, spot, { W, H, u, m, tall, age, o });
    lay(ctx, layer("room"), age, W / 2, H / 2, W, H, (c) => c.drawImage(frame, ...box));
    if (spot.band && !bare && says) { ctx.fillStyle = alpha(kit.base, 0.26); ctx.fillRect(0, 0, W, H); } // the words in the distance need a calmer ground
    say(calls, true);
    if (who && deep) lay(ctx, layer("person"), age, W / 2, H / 2, W, H, (c) => c.drawImage(who, ...box));
    say(calls, false);
  } else if (LIVE.has(design)) {
    let s = stand({ ...g, design }, W, H), box = rect(g, s, W, H), dim = s.dim;
    const e = clamp(age / 1.5), arrive = g.calm ? e * e * (3 - 2 * e) : land(age / 0.6), glide = before && !plain && !(g.calm && g.fresh) && !g.pace && !before.pace && LIVE.has(before.design) && arrive < 1;
    if (g.calm) box = grown(box, push, design);
    if (glide) {
      const p = stand(before, W, H), from = g.calm ? grown(rect(before, p, W, H), pushOf(before, before.end - before.start), before.design) : rect(before, p, W, H);
      box = box.map((v, i) => lerp(from[i], v, arrive));
      dim = lerp(p.dim, dim, arrive);
    }
    if (!g.calm) box = grown(box, push, design);
    if (g.pace && s.real) box = angled({ ...g, design }, words, age, box, W, H);
    const eased = (p) => { const q = clamp(p); return q * q * (3 - 2 * q); }, last = glide && layered(before) ? apart(before, 1) : null;
    let deep = plain ? null : apart(g, eased(age / Math.max(1.5, len)));
    if (last) deep = Object.fromEntries(Object.entries(deep || NONE).map(([k, v]) => [k, lerp(last[k], v, arrive)])); // nothing jumps between two shots
    const needs = dim > 0.02 || (!!room && !s.hide && s.dim > 0), map = deep ? (layered(g) ? g.depth : before.depth) : null, alone = !s.dim && cutsOut(g), who = (needs || alone) && !plain && !s.hide ? person() : null;
    const one = layer("person"), gone = who && one !== undefined && (!one || !untouched(one)), ground = g.room || "soft"; // gone: the person isn't where the camera saw them
    const [cx, cy] = [box[0] + box[2] * (g.face ? (g.face[0] + g.face[2]) / 2 : 0.5), box[1] + box[3] * 0.6];
    if (!bare) { ctx.fillStyle = kit.base; ctx.fillRect(0, 0, W, H); }
    if (!bare) lay(ctx, layer("room"), age, W / 2, H / 2, W, H, (c) => {
      const view = gone && !room ? emptyRoom(frame, who) : frame, level = clamp(dim / 0.66), key = `${g.start}:${g.end}:${W}:${room ? "clip" : ""}`;
      if (needs && (room || ground === "real")) {
        if (room) realRoom(c, room, grown([0, 0, W, H], push), Math.max(level, 0.6), key, kit, W, H, 0.24);
        else realRoom(c, view, box, level, key, kit, W, H, 0.18, () => who && !gone && emptyRoom(frame, who));
      } else if (needs && ground === "soft") {
        soft(c, view, W, H);
        c.fillStyle = alpha(kit.base, clamp(dim * 1.12));
        c.fillRect(0, 0, W, H);
      }
      if (needs) {
        const f = c.createRadialGradient(W * s.x, H * 0.45, 0, W * s.x, H * 0.45, Math.max(W, H) * 0.55); // light from behind
        f.addColorStop(0, alpha("#cdd6e6", (ground === "soft" && !room ? 0.16 : 0.09) * clamp(dim * 1.4)));
        f.addColorStop(1, alpha("#cdd6e6", 0));
        c.fillStyle = f;
        c.fillRect(0, 0, W, H);
      }
      if (!needs || (ground !== "real" && !room && (dim < s.dim || before))) { // the real room, or the way out of it
        const a = needs ? clamp(1 - dim / 0.5) : 1;
        if (a > 0.01) {
          c.save();
          c.globalAlpha *= a;
          c.drawImage((deep && !gone && bend(view, map, deep, Math.min(0.65, Math.max(0.35, g.show?.[0] ?? 0.5)), Math.min(0.9, (g.show?.[1] ?? 0.6) + 0.1))) || view, ...box);
          c.restore();
        }
      }
    });
    const calls = [], add = (back, draw, shadeIt) => calls.push({ back, draw, shade: shadeIt });
    if (design === "behind" || design === "far") {
      const over = headTop({ ...g, design }, s, who, W, H) * H + H * ((design === "far" && text.big.length > 1 ? 0.03 : 0.045) - (kit.big.lift || 0)), y = H * 0.09, words = { pre: [], big: text.big.length ? text.big : text.pre, post: [] }; // only the feet of the letters go behind the head
      add(true, (c, how) => (tall ? block(c, words, kit, [m * 0.6, y, W - m * 1.2, over - y], t - g.start, { ...o, how, align: "center", from: "bottom", part: "big", top: u * 0.42, most: design === "far" ? 3 : 2 })
        : block(c, words, kit, [m, H * 0.06, W - m * 2, over + H * 0.02], age, { ...o, how, align: "center", from: "bottom", part: "big", top: u * 0.5, most: 1 })));
      const rest = leftOver(text, age);
      if (rest.length) add(false, (c, how) => block(c, { pre: rest, big: [], post: [] }, kit, [m, H * 0.7, W - m * 2, H * (tall ? 0.16 : 0.2)], age, { ...o, how, align: "center", from: "bottom", smallSize: 0.05 }), (c) => shade(c, W, H, 0.6, 1, 0.8, kit.base));
    } else if (design === "stack") {
      add(false, (c, how) => (tall ? block(c, text, kit, [m, H * 0.085, W - m * 2, H * 0.3], age, { ...o, how, align: g.side === "left" ? "right" : "left", from: "bottom", top: u * 0.24 })
        : block(c, text, kit, [g.side === "left" ? W * 0.52 : m, H * 0.14, W * 0.42, H * 0.72], age, { ...o, how, from: "middle", top: u * 0.2 })));
    } else if (design === "number") add(false, (c, how) => block(c, text, kit, [m, H * 0.2, W - m * 2, H * 0.52], age, { ...o, how, align: "center", from: "middle", top: u * 0.5, most: 2, smallSize: 0.07 }));
    else if (design === "chest") { // below the face, where the eye already is
      const still = rect(g, s, W, H), chin = g.face ? (still[1] + g.face[3] * still[3]) / H : 0.42, y = Math.min(0.62, Math.max(0.42, chin + (tall ? 0.045 : 0.06)));
      add(false, (c, how) => block(c, text, kit, [m, H * y, W - m * 2, H * (tall ? 0.27 : 0.34)], age, { ...o, how, align: "center", from: "top", top: u * 0.27, most: 2, smallSize: 0.064, apart: true }), (c) => { shade(c, W, H, y - 0.1, y + 0.16, 0.5, kit.base); shade(c, W, H, 1.02, y + 0.16, 0.5, kit.base); });
    } else if (design === "end") add(false, (c, how) => block(c, text, kit, [m, H * 0.22, W - m * 2, H * 0.46], age, { ...o, how, align: "center", from: "middle", top: u * 0.22 }));
    else if (g.calm) { // one quiet headline, always in the same place; without one the picture is alone
      if (text.big.length) add(false, (c, how) => {
        c.save();
        c.globalAlpha *= clamp((len - age) / 0.35);
        if (deep) c.translate(deep.x * W * 1.7, 0); // the words are nearest
        block(c, text, kit, g.top ? [m, H * 0.095, W - m * 2, H * 0.15] : [m, H * 0.7, W - m * 2, H * 0.15], age, { ...o, how, align: kit.align || "center", from: g.top ? "top" : "bottom", top: u * 0.115, most: 2 });
        c.restore();
      }, (c) => {
        c.save();
        c.globalAlpha *= clamp((age - text.big[0].at) / 0.8) * clamp((len - age) / 0.35);
        shade(c, W, H, g.top ? 0.34 : 0.6, g.top ? 0 : 1, 0.6);
        c.restore();
      });
    } else if (g.top) add(false, (c, how) => block(c, text, kit, [m, H * 0.1, W - m * 2, H * 0.24], age, { ...o, how, align: "center", from: "top", top: u * 0.17, most: 2, smallSize: 0.062 }), (c) => shade(c, W, H, 0.46, 0, 0.74)); // full and close: the picture carries it, the words stay low
    else add(false, (c, how) => block(c, text, kit, tall ? [m, H * 0.6, W - m * 2, H * 0.24] : [W * 0.14, H * 0.6, W * 0.72, H * 0.32], age, { ...o, how, align: "center", from: "bottom", top: u * (design === "close" ? 0.19 : 0.15), most: 2, smallSize: 0.062 }), (c) => shade(c, W, H, g.room && tall ? 0.42 : 0.5, 1, g.room && tall ? 0.95 : 0.78));
    say(calls, true);
    if (who) lay(ctx, one, age, cx, cy, W, H, (c) => figure(c, who, box, { W, H, filter: alone ? "" : `contrast(1.06) saturate(1.06) brightness(1.02)`, fade: design === "far" ? 0.18 : 0 }));
    say(calls, false);
  } else {
    const settle = g.calm ? 1 : 1 + 0.05 * (1 - land(age / 0.5)), a = kit.accent, dark = isLight(a) ? "#101114" : "#ffffff", back = (draw) => !bare && lay(ctx, layer("room"), age, W / 2, H / 2, W, H, draw), calls = [], add = (behind, draw) => calls.push({ back: behind, draw });
    ctx.translate(W / 2, H / 2); ctx.scale(settle, settle); ctx.translate(-W / 2, -H / 2);
    if (!bare && g.layers) { ctx.fillStyle = kit.base; ctx.fillRect(-9, -9, W + 18, H + 18); } // where a layer was moved away
    if (design === "poster") {
      back((c) => {
        c.fillStyle = a;
        c.fillRect(-9, -9, W + 18, H + 18);
        c.fillStyle = alpha(mix(a, "#000000", 0.35), 0.35); // rays
        const cx = W / 2, cy = H * 0.5, n = 14, far = W + H;
        c.beginPath();
        for (let i = 0; i < n; i++) { const q = (i / n) * Math.PI * 2 + age * 0.06; c.moveTo(cx, cy); c.lineTo(cx + Math.cos(q) * far, cy + Math.sin(q) * far); c.lineTo(cx + Math.cos(q + Math.PI / n) * far, cy + Math.sin(q + Math.PI / n) * far); }
        c.fill();
      });
      const big = text.big.length ? text.big : text.pre;
      const s = { k: (tall ? 1.12 : Math.max(1, Math.min(2, 0.26 / ((g.face?.[3] ?? 0.42) - (g.face?.[1] ?? 0.22))))) * push, x: 0.5, top: tall ? 0.38 : 0.42 }, room = crown(g, s) * H + H * (tall ? 0.045 : 0.1) - H * 0.07;
      add(true, (c, how) => block(c, { pre: [], big, post: [] }, { ...kit, big: { ...kit.big, white: false } }, [m * 0.6, H * 0.07, W - m * 1.2, room], age, { ...o, how, align: "center", from: "bottom", color: dark, top: u * 0.5, most: tall ? 2 : 1 }));
      const rest = leftOver(text, age);
      if (rest.length) add(false, (c, how) => strip(c, rest, kit, W, H, age, H * 0.86, "#101114", "#ffffff", u, how));
      say(calls, true);
      const who = person();
      if (who) lay(ctx, layer("person"), age, W / 2, H * 0.62, W, H, (c) => figure(c, who, rect(g, s, W, H), { W, H, filter: "grayscale(1) contrast(1.35) brightness(1.08)", outline: true }));
      say(calls, false);
    } else if (design === "paper" || design === "frame" || design === "round") {
      const paper = design === "paper", round = design === "round", bg = "#f4f1ea";
      back((c) => {
        if (paper) { c.fillStyle = bg; c.fillRect(-9, -9, W + 18, H + 18); }
        else if (g.room === "real") realRoom(c, frame, [-W * 0.04, -H * 0.04, W * 1.08, H * 1.08], 1, `${g.start}:${g.end}:${W}:frame`, kit, W, H, 0.12);
        else { soft(c, frame, W, H); c.fillStyle = alpha(kit.base, g.room === "dark" ? 1 : 0.72); c.fillRect(-9, -9, W + 18, H + 18); }
      });
      const w = round ? (tall ? W * 0.74 : H * 0.7) : tall ? W * (paper ? 0.66 : 0.85) : H * (paper ? 0.62 : 0.9), h = round ? w : tall ? H * (paper ? 0.42 : 0.5) : H * (paper ? 0.74 : 0.6), x = tall ? (W - w) / 2 : g.side === "left" ? m * 1.4 : W - w - m * 1.4, y = tall ? H * (paper ? 0.33 : round ? 0.44 : 0.4) : (H - h) / 2;
      const ink = paper ? "#15161a" : kit.ink, strong = paper ? (isLight(a) ? ink : a) : null;
      if (tall) {
        add(false, (c, how) => block(c, { pre: text.pre, big: text.big, post: [] }, kit, [m, H * 0.09, W - m * 2, H * (paper ? 0.225 : round ? 0.26 : 0.28)], age, { ...o, how, align: "center", from: "bottom", ink, color: strong, top: u * 0.24, most: 2 }));
        if (text.post.length) add(false, (c, how) => block(c, { pre: text.post, big: [], post: [] }, kit, [m, H * (paper ? 0.785 : round ? 0.89 : 0.915), W - m * 2, H * 0.08], age, { ...o, how, align: "center", ink, smallSize: paper ? 0.054 : 0.045 }));
      } else add(false, (c, how) => block(c, text, kit, [g.side === "left" ? x + w + m : m, H * 0.14, W - w - m * 3.6, H * 0.72], age, { ...o, how, from: "middle", ink, color: strong, top: u * 0.2 }));
      say(calls, true);
      lay(ctx, layer("person"), age, x + w / 2, y + h / 2, W, H, (c) => {
        c.save();
        c.translate(x + w / 2, y + h / 2); c.rotate(paper ? (-1.6 * Math.PI) / 180 : 0); c.scale(push, push); c.translate(-w / 2, -h / 2);
        c.shadowColor = "rgba(0,0,0,0.32)"; c.shadowBlur = u * 0.07; c.shadowOffsetY = u * 0.025;
        card(c, 0, 0, w, h, round ? w / 2 : u * (paper ? 0.018 : 0.045)); c.fillStyle = "#222"; c.fill();
        c.shadowColor = "transparent"; c.clip();
        if (paper) c.filter = "grayscale(1) contrast(1.15)";
        c.drawImage(frame, ...around2(frame, g, w / h, plain ? 9 : round ? 3 : 3.6), 0, 0, w, h);
        c.restore();
        if (round) { // a line that is drawn around it
          const p = land((age - 0.1) / 0.8);
          c.save();
          c.translate(x + w / 2, y + h / 2); c.scale(push, push); c.rotate(-Math.PI / 2 + age * 0.12);
          c.strokeStyle = a; c.lineWidth = u * 0.009; c.lineCap = "round";
          c.beginPath(); c.arc(0, 0, w / 2 + u * 0.03, 0, Math.PI * 1.86 * p); c.stroke();
          c.restore();
        }
      });
      say(calls, false);
    } else if (design === "split") {
      const part = land(age / (g.calm ? 1.1 : 0.55)), cutAt = lerp(tall ? H : W, tall ? H * 0.54 : W * 0.52, part), rest = tall ? H * 0.54 : W * 0.52;
      if (g.layers) back((c) => { c.fillStyle = a; c.fillRect(-9, -9, W + 18, H + 18); });
      add(false, (c, how) => block(c, text, kit, tall ? [m, rest + H * 0.045, W - m * 2, H * 0.34] : [g.side === "left" ? rest + m : m, H * 0.12, W - rest - m * 2, H * 0.76], age, { ...o, how, from: tall ? "top" : "middle", ink: dark, color: dark, top: u * 0.24 }));
      say(calls, true);
      lay(ctx, layer("person"), age, tall ? W / 2 : g.side === "left" ? cutAt / 2 : W - cutAt / 2, tall ? cutAt / 2 : H / 2, W, H, (c) => {
        if (tall) c.drawImage(frame, ...around2(frame, g, W / cutAt, plain ? 9 : 4.6 / push), 0, 0, W, cutAt + 2); else c.drawImage(frame, ...around2(frame, g, cutAt / H, plain ? 9 : 4 / push), g.side === "left" ? 0 : W - cutAt, 0, cutAt + 2, H);
      });
      if (!g.layers) { ctx.fillStyle = a; if (tall) ctx.fillRect(-9, cutAt, W + 18, H); else ctx.fillRect(g.side === "left" ? cutAt : -9, -9, W - cutAt + 9, H + 18); }
      say(calls, false);
    } else { // duo
      back((c) => {
        c.filter = "grayscale(1) contrast(1.25)";
        c.drawImage(frame, ...rect(g, { ...stand({ ...g, design: "close" }, W, H), k: 1.15 * push }, W, H));
        c.filter = "none";
        c.globalCompositeOperation = "multiply"; c.fillStyle = mix(a, "#ffffff", 0.1); c.fillRect(-9, -9, W + 18, H + 18);
        c.globalCompositeOperation = "lighten"; c.fillStyle = mix(a, "#000000", 0.82); c.fillRect(-9, -9, W + 18, H + 18);
        c.globalCompositeOperation = "source-over";
        shade(c, W, H, 0.4, 1, 0.9, mix(a, "#000000", 0.85));
      });
      add(false, (c, how) => block(c, text, kit, [m, H * 0.5, W - m * 2, H * 0.38], age, { ...o, how, align: tall ? "left" : "center", from: "bottom", ink: "#ffffff", color: "#ffffff", top: u * 0.3 }));
      say(calls, true);
      say(calls, false);
    }
  }
  ctx.restore();
}
/** Handwriting begins with a capital letter. */
const capital = (text, kit) => (kit.big.first && text.big.length ? { ...text, big: text.big.map((o, i) => (i ? o : { ...o, text: o.text[0].toUpperCase() + o.text.slice(1) })) } : text);
/** The small words where the huge ones stand apart: what is said before them, then what comes after. Together they would make no sense. */
const leftOver = ({ pre, big, post }, age) => (!big.length ? [] : post.length && age >= post[0].at - 0.05 ? post : pre.length > 1 || pre[0]?.text.length > 5 ? pre : []);
/** A strip with the small words, as a label on a poster. */
function strip(ctx, words, kit, W, H, t, y, bg, ink, u, how) {
  const size = u * 0.05, lines = wrapped(ctx, words, kit.small, size, W * 0.78);
  setType(ctx, kit.small, size);
  const wide = Math.max(...lines.map((l) => ctx.measureText(cased(l.map((i) => words[i].text).join(" "), kit.small)).width)), h = lines.length * size * 1.2 + size * 0.7, p = land((t - words[0].at + 0.1) / 0.4);
  const own = how?.of({ part: words[0].part });
  if (p <= 0 || (how && (!own || (own.behind ?? how.natural) !== how.back))) return;
  const top = y - h;
  ctx.save();
  if (own) { ctx.globalAlpha *= (own.opacity ?? 1) * going(own, how.age); place(ctx, own, W / 2, top + h / 2, u); }
  const single = how && { ...how, natural: false, back: false, of: (w) => { const o = how.of(w); return o && (isOwn(o) ? { ...o, behind: false } : { color: own.color }); } }; // the label moves as one, a single word in it by itself
  ctx.fillStyle = bg;
  card(ctx, W / 2 - (wide / 2 + size * 0.6) * p, top, (wide + size * 1.2) * p, h, size * 0.25);
  ctx.fill(); ctx.clip();
  lines.forEach((ids, i) => line(ctx, words, ids, kit.small, size, W / 2, top + size * 1.3 + i * size * 1.2, "center", ink, t, false, single, null));
  ctx.restore();
}
