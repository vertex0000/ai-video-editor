// Real 3D graphics: thick letters, a phone or laptop that shows the video, a card with a photo, bars and icons, under one studio light.
// Everything is worked out from the time alone, so that the preview, the stills and the export show the same.
import { FONTS, isLight } from "./draw.js?v=34";
import { drawArt } from "./art.js?v=34";
import { ICONS } from "./icons.js?v=34";

export const MATERIALS = { metal: "Metal", gloss: "Gloss", glass: "Glass", matte: "Matte" };
export const MOVES3D = { orbit: "Round it slowly", push: "Slowly closer", rise: "From below", still: "Stand still" };
export const DEVICES = { phone: "Phone", laptop: "Laptop", tablet: "Tablet" };

let T3 = null, loading = null, bench = null, broken = false;
export const ready3d = () => !!bench;
/** Get the 3D part of the editor; only videos that use it load it. */
export const load3d = () => (loading ||= import("./three.js?v=34").then((m) => { T3 = m; bench = studio(); }).catch((err) => { console.warn("3D:", err.message || err); broken = true; }));
export const no3d = () => broken; // for example without a graphics card

const clamp = (v) => Math.min(1, Math.max(0, v)), lerp = (a, b, p) => a + (b - a) * p;
const land = (p) => (p >= 1 ? 1 : 1 - 2 ** (-10 * clamp(p))), glide = (p) => { const q = clamp(p); return q * q * (3 - 2 * q); };
const VIEW = 26; // degrees: a long lens looks calm and expensive

/** The renderer, the light and the reflections. All scenes share them. */
function studio() {
  const canvas = document.createElement("canvas"), gl = new T3.WebGLRenderer({ canvas, alpha: true, antialias: true, premultipliedAlpha: true });
  gl.outputColorSpace = T3.SRGBColorSpace;
  gl.toneMapping = T3.NeutralToneMapping;
  gl.shadowMap.enabled = true;
  gl.shadowMap.type = T3.PCFShadowMap;
  gl.setClearColor(0, 0);
  const room = new T3.Scene(), wall = new T3.Mesh(new T3.BoxGeometry(20, 20, 20), new T3.MeshBasicMaterial({ color: 0x23262e, side: T3.BackSide }));
  room.add(wall);
  const lamp = (x, y, z, w, h, power) => { // a soft box, as in a photo studio
    const m = new T3.Mesh(new T3.PlaneGeometry(w, h), new T3.MeshBasicMaterial({ color: new T3.Color(power, power, power), side: T3.DoubleSide }));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    room.add(m);
  };
  lamp(-6, 6, 5, 6, 5, 9); // the main one, from the upper left
  lamp(8, 2, 3, 2, 9, 4);
  lamp(0, 9, -2, 12, 3, 5);
  lamp(-8, -2, -4, 2, 8, 2);
  lamp(0, -8, 6, 12, 2, 0.9);
  // what flat metal faces see: a wide screen behind the camera, bright above and dark at the horizon
  const sky = document.createElement("canvas"), sq = sky.getContext("2d");
  sky.width = 8; sky.height = 256;
  const shade = sq.createLinearGradient(0, 0, 0, 256);
  for (const [at, v] of [[0, 255], [0.36, 235], [0.47, 120], [0.53, 70], [0.6, 165], [1, 60]]) shade.addColorStop(at, `rgb(${v},${v},${v})`);
  sq.fillStyle = shade;
  sq.fillRect(0, 0, 8, 256);
  const front = new T3.Mesh(new T3.PlaneGeometry(16, 11), new T3.MeshBasicMaterial({ map: new T3.CanvasTexture(sky), side: T3.DoubleSide }));
  front.material.color.setScalar(1.7);
  front.position.set(0, 1.5, 9);
  front.rotation.z = 0.12;
  room.add(front);
  const pm = new T3.PMREMGenerator(gl), env = pm.fromScene(room, 0.03).texture;
  pm.dispose();
  return { gl, canvas, env };
}

// ---------- shapes out of anything that can be drawn ----------
/** The outlines of what is drawn on a canvas, as closed loops of points in pixels. Works for every script and every icon. */
function outlines(c) {
  const { width: w, height: h } = c, data = c.getContext("2d").getImageData(0, 0, w, h).data, a = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : data[(y * w + x) * 4 + 3] / 255), LEVEL = 0.5;
  const next = new Map(), key = (x, y, side) => (y * (w + 2) + x) * 2 + side; // side 0: the edge to the right of a point, 1: the edge below it
  const spot = new Map();
  const cross = (x, y, side) => {
    const k = key(x + 1, y + 1, side);
    if (!spot.has(k)) { const p = a(x, y), q = side ? a(x, y + 1) : a(x + 1, y), f = (LEVEL - p) / (q - p); spot.set(k, side ? [x, y + f] : [x + f, y]); }
    return k;
  };
  for (let y = -1; y < h; y++) for (let x = -1; x < w; x++) {
    const n = (a(x, y) >= LEVEL ? 8 : 0) | (a(x + 1, y) >= LEVEL ? 4 : 0) | (a(x + 1, y + 1) >= LEVEL ? 2 : 0) | (a(x, y + 1) >= LEVEL ? 1 : 0);
    if (!n || n === 15) continue;
    const top = () => cross(x, y, 0), left = () => cross(x, y, 1), right = () => cross(x + 1, y, 1), low = () => cross(x, y + 1, 0), go = (p, q) => next.set(p, q);
    // the filled side always lies on the same hand
    if (n === 1) go(left(), low()); else if (n === 2) go(low(), right()); else if (n === 3) go(left(), right()); else if (n === 4) go(right(), top());
    else if (n === 5) { go(left(), top()); go(right(), low()); } else if (n === 6) go(low(), top()); else if (n === 7) go(left(), top()); else if (n === 8) go(top(), left());
    else if (n === 9) go(top(), low()); else if (n === 10) { go(top(), right()); go(low(), left()); } else if (n === 11) go(top(), right()); else if (n === 12) go(right(), left());
    else if (n === 13) go(right(), low()); else if (n === 14) go(low(), left());
  }
  const loops = [];
  while (next.size) {
    const [first] = next.keys(), loop = [];
    for (let k = first; next.has(k);) { loop.push(spot.get(k)); const to = next.get(k); next.delete(k); k = to; }
    if (loop.length > 8) loops.push(fewer(loop, 0.22));
  }
  return loops;
}
/** Leave out the points that lie on a straight line. */
function fewer(loop, off) {
  const keep = new Uint8Array(loop.length), far = Math.floor(loop.length / 2);
  keep[0] = keep[far] = 1;
  const work = [[0, far], [far, loop.length]];
  while (work.length) {
    const [i, j] = work.pop(), p = loop[i], q = loop[j % loop.length], dx = q[0] - p[0], dy = q[1] - p[1], len = Math.hypot(dx, dy) || 1e-6;
    let most = off, at = -1;
    for (let k = i + 1; k < j; k++) { const d = Math.abs((loop[k][0] - p[0]) * dy - (loop[k][1] - p[1]) * dx) / len; if (d > most) { most = d; at = k; } }
    if (at > 0) { keep[at] = 1; work.push([i, at], [at, j]); }
  }
  return loop.filter((_, i) => keep[i]);
}
const area = (l) => l.reduce((s, p, i) => { const q = l[(i + 1) % l.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
const inside = ([x, y], l) => { let hit = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) if (l[i][1] > y !== l[j][1] > y && x < ((l[j][0] - l[i][0]) * (y - l[i][1])) / (l[j][1] - l[i][1]) + l[i][0]) hit = !hit; return hit; };
/** What is on a canvas as a solid body. k: units for each pixel. The middle of the canvas is at 0, 0. */
function solid(c, k, deep, bevel) {
  const loops = outlines(c).filter((l) => Math.abs(area(l)) > 6), sign = Math.sign(area(loops.reduce((a, b) => (Math.abs(area(a)) > Math.abs(area(b)) ? a : b), loops[0] || [[0, 0]]))) || 1;
  const at = ([x, y]) => new T3.Vector2((x + 0.5 - c.width / 2) * k, (c.height / 2 - y - 0.5) * k), outer = loops.filter((l) => area(l) * sign > 0), holes = loops.filter((l) => area(l) * sign < 0);
  const shapes = outer.map((l) => {
    const s = new T3.Shape(l.map(at));
    for (const o of holes) if (inside(o[0], l) && !outer.some((m) => m !== l && Math.abs(area(m)) < Math.abs(area(l)) && inside(o[0], m))) s.holes.push(new T3.Path(o.map(at)));
    return s;
  });
  const g = new T3.ExtrudeGeometry(shapes, { depth: deep, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.5, bevelOffset: 0, bevelSegments: 3, curveSegments: 1, steps: 1 });
  const p = g.attributes.position, uv = g.attributes.uv; // the picture itself lies on the front
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / (c.width * k) + 0.5, p.getY(i) / (c.height * k) + 0.5);
  g.translate(0, 0, -deep / 2);
  const soft = T3.toCreasedNormals(g, 0.6), n = soft.attributes.normal, q = soft.attributes.position;
  soft.groups = g.groups;
  for (const caps of g.groups) if (caps.materialIndex === 0) for (let i = caps.start; i < caps.start + caps.count; i++) n.setXYZ(i, 0, 0, q.getZ(i) > 0 ? 1 : -1); // the front stays perfectly flat
  return soft;
}

// ---------- things ----------
const mixed = (hex, other, k) => new T3.Color(hex).lerp(new T3.Color(other), k);
function stuff(kind, color) {
  const set = { metal: { color: mixed(color, "#ffffff", 0.18), metalness: 1, roughness: 0.2, envMapIntensity: 1.15 }, gloss: { color, metalness: 0, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.08 }, matte: { color, metalness: 0, roughness: 0.62 },
    glass: { color: mixed(color, "#ffffff", 0.2), metalness: 0.1, roughness: 0.05, clearcoat: 1, transparent: true, opacity: 0.8, envMapIntensity: 1.3 } }[kind] || {};
  return new T3.MeshPhysicalMaterial({ envMap: bench.env, ...set });
}
/** Light bands over a flat front, as polished metal has them. They lie on the picture of the letters, see solid(). */
function sheen(m) {
  const c = paper(4, 256), q = c.getContext("2d"), f = q.createLinearGradient(0, 40, 0, 200);
  for (const [at, v] of [[0, 255], [0.34, 214], [0.5, 118], [0.56, 150], [0.72, 246], [1, 150]]) f.addColorStop(at, `rgb(${v},${v},${v})`);
  q.fillStyle = f;
  q.fillRect(0, 0, 4, 256);
  const shiny = m.clone();
  shiny.map = picture(c);
  return shiny;
}
const picture = (c) => { const t = new T3.CanvasTexture(c); t.colorSpace = T3.SRGBColorSpace; t.anisotropy = 8; return t; };
const body = (geometry, material) => { const m = new T3.Mesh(geometry, material); m.castShadow = m.receiveShadow = true; return m; };
const paper = (w, h) => { const c = document.createElement("canvas"); c.width = Math.ceil(w); c.height = Math.ceil(h); return c; };

/** From line to line, in letter sizes. Hindi has signs above and below its letters. */
const rowOf = (text) => (/[\u0900-\u097f]/.test(text) ? 1.36 : 1.05);
/** Words as large as they fit: which of them share a line. */
function rows(text, room, setWidth) {
  const given = text.split("\n").map((l) => l.trim()).filter(Boolean);
  if (given.length > 1) return given;
  const w = text.trim().split(/\s+/), wide = w.map(setWidth), gap = 0.26;
  let best = null;
  for (let mask = 0; mask < 1 << Math.min(6, w.length - 1); mask++) {
    const lines = [[0]];
    for (let i = 1; i < w.length; i++) if (mask >> (i - 1) & 1) lines.push([i]); else lines.at(-1).push(i);
    const size = Math.min(room.w / Math.max(...lines.map((l) => l.reduce((s, i) => s + wide[i], gap * (l.length - 1)))), room.h / (lines.length * rowOf(text)));
    if (!best || size > best.size * 1.03) best = { size, lines };
  }
  return best.lines.map((l) => l.map((i) => w[i]).join(" "));
}
function letters(g, room, look) {
  const f = FONTS[g.font] || FONTS.archivo, PX = 220, font = `${f.weight} ${PX}px ${f.css}, "Noto Sans Devanagari", Poppins, sans-serif`, probe = paper(8, 8).getContext("2d");
  probe.font = font;
  const wide = (s) => probe.measureText(s).width / PX, group = new T3.Group(), lines = rows(g.upper ? g.text.toUpperCase() : g.text, room, wide), gap = 0.26;
  const size = Math.min(room.most || 0.42, room.w / Math.max(...lines.map((l) => { const w = l.split(/\s+/); return w.reduce((s, x) => s + wide(x), gap * (w.length - 1)); })), room.h / (lines.length * rowOf(g.text))), k = size / PX;
  const main = stuff(look.material, look.color), plain = stuff(look.material === "glass" ? "gloss" : look.material, look.ink), front = (m) => (look.material === "metal" ? [sheen(m), m] : m), tops = [front(plain), front(main)];
  const words = [];
  lines.forEach((l, row) => {
    const list = l.split(/\s+/), all = list.reduce((s, x) => s + wide(x), gap * (list.length - 1)) * size;
    let x = -all / 2;
    for (const s of list) {
      const w = wide(s) * size, c = paper(w / k + PX * 0.5, PX * 1.9), q = c.getContext("2d");
      q.font = font; q.textAlign = "center"; q.textBaseline = "alphabetic"; q.fillText(s, c.width / 2, PX * 1.3);
      const m = body(solid(c, k, size * 0.2, size * 0.018), lines.length > 1 && row < lines.length - 1 ? tops[0] : tops[1]), hold = new T3.Group();
      m.position.y = size * 0.02; // the letters' middle in the middle of the row
      hold.add(m);
      hold.position.set(x + w / 2, ((lines.length - 1) / 2 - row) * size * rowOf(g.text), 0);
      words.push(hold);
      group.add(hold);
      x += w + gap * size;
    }
  });
  group.userData.move = (age) => words.forEach((o, i) => {
    const p = land((age - 0.1 - i * 0.13) / 0.95), y = o.userData.y ??= o.position.y;
    o.visible = age > 0.1 + i * 0.13;
    o.position.y = y - (1 - p) * size * 0.75;
    o.position.z = -(1 - p) * 0.6;
    o.rotation.x = (1 - p) * 1.1;
  });
  group.userData.low = -(lines.length * size * rowOf(g.text)) / 2 + size * 0.1;
  return group;
}
function rounded(w, h, r) {
  const s = new T3.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0); s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2);
  s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI); s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
  const g = new T3.ShapeGeometry(s, 10), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) - x) / w, (p.getY(i) - y) / h);
  return g;
}
/** A flat picture that keeps its own colours. px: the canvas that is drawn on. */
function screen(w, h, r) {
  const c = paper(w * 1300, h * 1300), t = picture(c), m = new T3.Mesh(rounded(w, h, r), new T3.MeshBasicMaterial({ map: t, toneMapped: false }));
  m.userData.fill = (img) => {
    if (!img) return;
    const q = c.getContext("2d"), put = (k) => q.drawImage(img, (c.width - img.width * k) / 2, (c.height - img.height * k) / 2, img.width * k, img.height * k), sx = c.width / img.width, sy = c.height / img.height, most = Math.max(sx, sy), least = Math.min(sx, sy);
    q.imageSmoothingQuality = "high";
    if (most / least < 1.7) put(most); else { // an upright video on a wide screen: whole, on its own soft background
      q.filter = `blur(${c.width / 28}px) brightness(0.6)`;
      put(most * 1.1);
      q.filter = "none";
      put(least);
    }
    t.needsUpdate = true;
  };
  return m;
}
function device(g, room, look) {
  const group = new T3.Group(), turn = new T3.Group(), shell = stuff("metal", "#3a3d45"), dark = new T3.MeshPhysicalMaterial({ color: "#050608", roughness: 0.12, clearcoat: 1, envMap: bench.env });
  group.add(turn);
  let glass, low;
  if (g.device === "laptop") {
    const w = Math.min(0.86 * room.w, 1.15), h = w * 0.64, lid = new T3.Group();
    turn.add(Object.assign(body(new T3.RoundedBoxGeometry(w, 0.028, w * 0.68, 4, 0.013), shell)));
    const keys = new T3.Mesh(rounded(w * 0.86, w * 0.3, 0.012), new T3.MeshStandardMaterial({ color: "#15171c", roughness: 0.7 })), pad = new T3.Mesh(rounded(w * 0.3, w * 0.17, 0.01), new T3.MeshStandardMaterial({ color: "#2c2f36", roughness: 0.45, metalness: 0.6 }));
    keys.rotation.x = pad.rotation.x = -Math.PI / 2;
    keys.position.set(0, 0.0148, -w * 0.12);
    pad.position.set(0, 0.0148, w * 0.21);
    turn.add(keys, pad);
    lid.position.set(0, 0.014, -w * 0.33);
    const back = body(new T3.RoundedBoxGeometry(w, h, 0.02, 4, 0.0095), shell), face = new T3.Mesh(rounded(w * 0.985, h * 0.975, 0.016), dark);
    glass = screen(w * 0.95, h * 0.92, 0.008);
    back.position.y = face.position.y = glass.position.y = h / 2;
    face.position.z = 0.0104; glass.position.z = 0.0112;
    lid.add(back, face, glass);
    turn.add(lid);
    turn.position.y = -h * 0.42;
    group.userData.move = (age) => { lid.rotation.x = lerp(Math.PI / 2, -0.2, glide((age - 0.1) / 1.5)); turn.rotation.y = lerp(-0.5, -0.16, land(age / 2.4)); };
    low = -h * 0.42 - 0.014;
  } else {
    const h = g.device === "tablet" ? Math.min(room.h, 0.95) : Math.min(room.h, 1.18), w = h * (g.device === "tablet" ? 0.75 : 0.485), r = g.device === "tablet" ? 0.045 : 0.07;
    turn.add(body(new T3.RoundedBoxGeometry(w, h, 0.05, 8, 0.0245), shell));
    const s = new T3.ExtrudeGeometry(new T3.Shape(rounded(w, h, r).attributes.position.count ? outline(w, h, r) : []), { depth: 0.032, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.009, bevelSegments: 5, bevelOffset: -0.008, curveSegments: 1 });
    s.translate(0, 0, -0.016);
    turn.children[0].geometry = T3.toCreasedNormals(s, 0.5);
    const face = new T3.Mesh(rounded(w * 0.97, h * 0.985, r * 0.92), dark);
    glass = screen(w * 0.925, h * 0.963, r * 0.8);
    face.position.z = 0.0254; glass.position.z = 0.0262;
    turn.add(face, glass);
    group.userData.move = (age) => { const p = land((age - 0.05) / 1.5); turn.rotation.set(lerp(0.35, 0.03, p), lerp(-1.25, -0.3, p), lerp(0.12, 0.02, p)); turn.position.y = lerp(-0.7, 0, p); };
    low = -h / 2;
  }
  group.userData.fill = glass.userData.fill;
  group.userData.low = low;
  return group;
}
function outline(w, h, r) {
  const pts = [];
  for (const [cx, cy, from] of [[w / 2 - r, h / 2 - r, 0], [r - w / 2, h / 2 - r, 1], [r - w / 2, r - h / 2, 2], [w / 2 - r, r - h / 2, 3]]) for (let i = 0; i <= 12; i++) { const q = ((from + i / 12) * Math.PI) / 2; pts.push(new T3.Vector2(cx + Math.cos(q) * r, cy + Math.sin(q) * r)); }
  return pts;
}
function card(g, room, look, image) {
  const group = new T3.Group(), shape = Math.min(1.5, Math.max(0.62, image ? image.width / image.height : 0.8)), h = Math.min(room.h, (room.w * 0.86) / shape, 0.98), w = h * shape, turn = new T3.Group();
  const s = new T3.ExtrudeGeometry(new T3.Shape(outline(w, h, 0.05)), { depth: 0.036, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.007, bevelSegments: 4, bevelOffset: -0.006, curveSegments: 1 });
  s.translate(0, 0, -0.018);
  turn.add(body(T3.toCreasedNormals(s, 0.5), stuff(look.material === "matte" ? "matte" : "gloss", look.light ? "#ffffff" : look.color)));
  const front = screen(w * 0.965, h * 0.965, 0.04);
  front.position.z = 0.0256;
  front.userData.fill(image);
  turn.add(front);
  group.add(turn);
  group.userData.move = (age, len) => { const p = land((age - 0.05) / 1.7); turn.rotation.set(lerp(0.3, 0.02, p), lerp(-1.15, -0.34, p) + 0.3 * glide((age - 0.8) / Math.max(1, len - 1.4)), 0); turn.position.y = lerp(-0.45, 0, p); };
  group.userData.low = -h / 2;
  return group;
}
function bars(g, room, look) {
  const list = String(g.values || "").split(",").map((v) => parseFloat(v.replace(/[^\d.-]/g, ""))).filter(Number.isFinite).slice(0, 7), most = Math.max(...list, 1e-6), group = new T3.Group(), n = list.length || 1, step = Math.min(0.24, (room.w * 0.92) / n), high = Math.min(room.h * 0.86, 0.78);
  const main = stuff(look.material, look.color), plain = stuff(look.material === "glass" ? "glass" : "matte", look.light ? "#c9ccd6" : "#4a4f5c"), all = list.map((v, i) => {
    const h = Math.max(0.03, (Math.max(0, v) / most) * high), hold = new T3.Group(), m = body(new T3.RoundedBoxGeometry(step * 0.7, h, step * 0.7, 5, Math.min(0.02, h * 0.3)), i === n - 1 ? main : plain);
    m.position.y = h / 2;
    hold.add(m);
    hold.position.set((i - (n - 1) / 2) * step, -high / 2, 0);
    group.add(hold);
    return { hold, h, v };
  });
  const grown = (age, i) => land((age - 0.15 - i * 0.14) / 1.15);
  group.rotation.y = -0.38;
  group.rotation.x = 0.1;
  group.userData.move = (age) => all.forEach(({ hold }, i) => { hold.scale.y = Math.max(0.001, grown(age, i)); });
  group.userData.marks = (age) => all.map(({ hold, h, v }, i) => ({ at: new T3.Vector3(0, h + 0.055 / Math.max(0.05, grown(age, i)), 0).applyMatrix4(hold.matrixWorld), text: Math.round(v * grown(age, i) * (v % 1 ? 10 : 1)) / (v % 1 ? 10 : 1), show: clamp((age - 0.3 - i * 0.14) / 0.4), main: i === n - 1 }));
  group.userData.low = -high / 2;
  return group;
}
function thing(g, room, look) {
  const PX = 420, c = paper(PX * 1.1, PX * 1.1), q = c.getContext("2d"), size = Math.min(room.w * 0.6, room.h * 0.82, 0.6), k = size / PX, colourful = /^(emoji|logo):|^drawn$/.test(g.icon);
  q.translate(c.width / 2, c.height / 2);
  q.lineWidth = 2; q.strokeStyle = q.fillStyle = colourful ? "#ffffff" : look.color; q.lineCap = q.lineJoin = "round";
  if (ICONS[g.icon]) { // a line icon becomes a bent tube of the same thickness
    q.save(); q.scale(PX / 24, PX / 24); q.translate(-12, -12); q.lineWidth = 2.5;
    for (const d of ICONS[g.icon]) q.stroke(new Path2D(d));
    q.restore();
  } else drawArt(q, { ...g, color: look.color }, PX);
  const side = stuff(look.material, colourful ? look.color : look.color), front = colourful ? new T3.MeshPhysicalMaterial({ map: picture(c), roughness: 0.35, clearcoat: 0.6, envMap: bench.env, envMapIntensity: 0.55 }) : look.material === "metal" ? sheen(side) : side;
  const group = new T3.Group(), turn = new T3.Group(), geo = solid(c, k, size * (colourful ? 0.13 : 0.1), size * 0.014);
  turn.add(body(geo, [front, side]));
  group.add(turn);
  group.userData.move = (age) => { const p = land((age - 0.05) / 1.6); turn.rotation.y = lerp(-2.4, 0, p) + 0.32 * Math.sin(age * 0.8) * p; turn.position.y = lerp(-0.4, 0, p) + 0.012 * Math.sin(age * 1.3); turn.scale.setScalar(lerp(0.6, 1, p)); };
  group.userData.low = -size / 2 - 0.03;
  return group;
}

const MAKE = { text3d: letters, device3d: device, card3d: card, bars3d: bars, object3d: thing };
const built = new Map(); // the last scenes, ready to be drawn at any time
function sceneOf(g, room, look, image, frame) {
  const key = JSON.stringify([g.tpl, g.text, g.font, g.upper, g.values, g.icon, g.draw, g.device, g.image, look, room, image?.width]);
  let s = built.get(key);
  if (!s) {
    const what = MAKE[g.tpl](g, room, look, image || frame), world = new T3.Scene(), sun = new T3.DirectionalLight(0xffffff, 2.1), floor = new T3.Mesh(new T3.PlaneGeometry(8, 8), new T3.ShadowMaterial({ opacity: look.light ? 0.2 : 0.5 }));
    sun.position.set(-1.6, 2.8, 2.6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.radius = 7;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.004;
    Object.assign(sun.shadow.camera, { left: -1.6, right: 1.6, top: 1.6, bottom: -1.6, near: 0.5, far: 8 });
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = what.userData.low - 0.02;
    floor.receiveShadow = true;
    world.add(what, sun, new T3.AmbientLight(0xffffff, 0.35), floor);
    s = { world, what };
    built.set(key, s);
    if (built.size > 6) {
      const [old, gone] = built.entries().next().value;
      built.delete(old);
      gone.world.traverse((o) => { o.geometry?.dispose(); for (const m of [o.material].flat()) { m?.map?.dispose(); m?.dispose(); } });
    }
  }
  return s;
}

/** Draw a 3D scene. What is on ctx is the video at this moment. over: it stays in sight under the scene. */
export function draw3d(ctx, g, t, W, H, image, bare = false) {
  const age = (t - g.start) * (g.speed || 1), len = (g.end - g.start) * (g.speed || 1), u = Math.min(W, H), light = isLight(g.bg), tall = H > W * 1.1, words = g.tpl === "text3d" ? "" : g.text || "", over = g.over && g.tpl !== "device3d";
  let frame = null;
  if (!bare && (g.tpl === "device3d" && !image || (g.tpl === "card3d" && !image))) { frame = paper(W, H); frame.getContext("2d").drawImage(ctx.canvas, 0, 0, W, H); }
  const come = clamp(age / 0.4) * clamp((len - age) / 0.35);
  ctx.save();
  if (!bare) {
    ctx.globalAlpha *= come;
    if (over) { ctx.fillStyle = "rgba(0,0,0,0.42)"; ctx.fillRect(0, 0, W, H); } else {
      ctx.fillStyle = g.bg;
      ctx.fillRect(0, 0, W, H);
      const f = ctx.createRadialGradient(W * 0.42, H * 0.36, 0, W * 0.5, H * 0.5, Math.max(W, H) * 0.62); // the light of the studio on the wall
      f.addColorStop(0, light ? "rgba(255,255,255,0.75)" : `${g.color}40`);
      if (light) { f.addColorStop(0.6, "rgba(255,255,255,0)"); f.addColorStop(0.6, "rgba(0,0,0,0)"); } // straight from white to black would be grey in between
      f.addColorStop(1, light ? "rgba(0,0,0,0.07)" : "rgba(0,0,0,0.25)");
      ctx.fillStyle = f;
      ctx.fillRect(0, 0, W, H);
    }
  }
  if (bench) {
    const view = H / u, room = { w: (W / u) * 0.88, h: Math.min(view * 0.7, tall ? (words ? 0.98 : 1.24) : 0.62), most: 0.5 }, look = { material: MATERIALS[g.material] ? g.material : "gloss", color: g.color, ink: light ? "#16181d" : "#f4f5f8", light };
    const { world, what } = sceneOf(g, room, look, image, frame), { gl, canvas } = bench, data = what.userData;
    if (canvas.width !== W || canvas.height !== H) gl.setSize(W, H, false);
    if (data.fill && (image || frame)) data.fill(image || frame);
    const eye = new T3.PerspectiveCamera(VIEW, W / H, 0.1, 30), far = view / 2 / Math.tan((VIEW * Math.PI) / 360), lift = words && !tall ? -0.06 : words ? 0.05 : 0;
    const at = (a) => {
      data.move?.(a, len);
      const p = glide(a / Math.max(1, len * 0.8)), way = g.cam3d || "orbit", side = way === "orbit" ? lerp(-0.3, 0.2, p) : way === "push" ? -0.12 : 0, up = way === "rise" ? lerp(-0.12, 0.2, p) : 0.14, d = far * (way === "push" ? lerp(1.2, 0.98, p) : way === "still" ? 1.04 : lerp(1.12, 1.03, p));
      eye.position.set(Math.sin(side) * d * Math.cos(up), Math.sin(up) * d, Math.cos(side) * Math.cos(up) * d);
      eye.lookAt(0, 0, 0);
      eye.setViewOffset(W, H, (0.5 - (g.x ?? 0.5)) * W, (0.5 - (g.y ?? 0.5) + lift) * H, W, H);
      what.scale.setScalar(g.size || 1);
      gl.render(world, eye);
    };
    const blurry = age < 0.75 ? [0, 0.014, 0.028] : [0]; // while it comes in, a trace of the way it took
    blurry.forEach((back, i) => { at(Math.max(0, age - back)); ctx.save(); ctx.globalAlpha *= 1 / (i + 1); ctx.drawImage(canvas, 0, 0, W, H); ctx.restore(); });
    if (data.marks) {
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (const m of data.marks(age)) {
        const v = m.at.project(eye);
        ctx.save();
        ctx.globalAlpha *= m.show;
        ctx.font = `700 ${u * (m.main ? 0.06 : 0.044)}px "Inter Tight", Poppins, sans-serif`;
        ctx.fillStyle = m.main ? (light ? "#111318" : g.color) : light ? "#5b606c" : "#c3c8d4";
        ctx.fillText(String(m.text), (v.x + 1) / 2 * W, (1 - v.y) / 2 * H);
        ctx.restore();
      }
    }
  }
  const ink = over || !light ? "#ffffff" : "#111318", say = (text, y, size, weight, a, late) => {
    if (!text) return;
    ctx.font = `${weight} ${size}px "Inter Tight", "Noto Sans Devanagari", Poppins, sans-serif`;
    const w = ctx.measureText(text).width, p = land((age - late) / 0.9);
    if (w > W * 0.86) ctx.font = ctx.font.replace(/[\d.]+px/, `${(size * W * 0.86) / w}px`);
    ctx.save();
    ctx.globalAlpha *= a * clamp((age - late) / 0.45);
    ctx.fillStyle = ink;
    ctx.fillText(text, W / 2, y + (1 - p) * size * 0.4);
    ctx.restore();
  };
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.letterSpacing = "0px";
  if (words) say(words.replace(/\s*\n\s*/g, " "), H * (tall ? 0.155 : 0.1), u * (tall ? 0.085 : 0.075), 700, 1, 0.35);
  say(g.sub || "", H * (tall ? 0.835 : 0.91), u * (tall ? 0.05 : 0.045), 500, 0.78, 0.7);
  ctx.restore();
}
