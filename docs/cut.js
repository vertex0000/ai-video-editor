// The person cut out of a frame, clean enough to stand in front of something else: whole, with a steady edge, and without the light of the old
// background on hair and shoulders. Used by the shots (see shots.js).
import { findFineIn, findPerson, findThing, fineReady, thingReady } from "./draw.js?v=33";

const SIZE = 640, MOST = 1500; // the longer side it is worked out at; cut-outs that are kept
const clamp = (v) => Math.min(1, Math.max(0, v));
const canvas = (read) => { const c = document.createElement("canvas"); return [c, c.getContext("2d", { willReadFrequently: read })]; };
const fit = (c, w, h) => { if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } };
const [guide, guideCtx] = canvas(true), [cut, cutCtx] = canvas(false), [fine, fineCtx] = canvas(false), [rim, rimCtx] = canvas(false);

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

/** Where the person is, roughly: [left, top, right, bottom] from 0 to 1, or null. */
function whereIs({ data, w, h }) {
  let l = w, t = h, r = -1, b = -1;
  for (let y = 0; y < h; y++) {
    let n = 0, a = w, z = -1;
    for (let x = 0; x < w; x++) if (data[y * w + x] > 0.5) { n++; if (x < a) a = x; z = x; }
    if (n < w * 0.015) continue; // a few stray dots are nobody
    l = Math.min(l, a); r = Math.max(r, z); t = Math.min(t, y); b = y;
  }
  return r < 0 ? null : [l / w, t / h, (r + 1) / w, (b + 1) / h];
}
/** The parts that the finer AI looks at closely: the whole person, then the head, where the hair is. In pixels of the frame. */
function closeUps([l, t, r, b], W, H) {
  const px = (x0, y0, x1, y1) => { const a = Math.max(0, Math.round(x0 * W)), c = Math.max(0, Math.round(y0 * H)); return [a, c, Math.min(W, Math.round(x1 * W)) - a, Math.min(H, Math.round(y1 * H)) - c]; };
  const pw = (r - l) * 0.12 + 0.02, ph = (b - t) * 0.08 + 0.03;
  return px(l - pw, t - ph, r + pw, b + ph);
}
function headOf({ data, w, h }, [, t, , b], W, H) { // around the middle of the uppermost part of the person
  const y0 = Math.floor(t * h), y1 = Math.min(h, Math.ceil((t + (b - t) * 0.16) * h) + 1);
  let s = 0, n = 0;
  for (let y = y0; y < y1; y++) for (let x = 0; x < w; x++) if (data[y * w + x] > 0.5) { s += x; n++; }
  if (!n) return null;
  const cx = (s / n / w) * W, side = Math.min(W, H, Math.max(H * (b - t) * 0.52, 96)), x = Math.max(0, Math.min(W - side, cx - side / 2)), y = Math.max(0, Math.min(H - side, t * H - side * 0.14));
  return [x, y, side, side].map(Math.round);
}
/** Lay a mask of a part of the frame into the whole one; edge: how much of its rim goes over softly into what is there. */
function put(into, w, h, k, mask, [bx, by, bw, bh], edge) {
  const near = edge ? around(into, w, h, 7) : null; // the closer look only corrects the edge, it finds nobody new
  const x0 = Math.max(0, Math.floor(bx * k)), y0 = Math.max(0, Math.floor(by * k)), x1 = Math.min(w, Math.ceil((bx + bw) * k)), y1 = Math.min(h, Math.ceil((by + bh) * k));
  const wide = w / k, tall = h / k, open = [bx > 1, by > 1, bx + bw < wide - 1, by + bh < tall - 1];
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const u = ((x + 0.5) / k - bx) / bw, v = ((y + 0.5) / k - by) / bh, fx = Math.min(mask.w - 1.001, Math.max(0, u * mask.w - 0.5)), fy = Math.min(mask.h - 1.001, Math.max(0, v * mask.h - 0.5)), ix = fx | 0, iy = fy | 0, a = fx - ix, b = fy - iy, i = iy * mask.w + ix;
    const p = (mask.data[i] * (1 - a) + mask.data[i + 1] * a) * (1 - b) + (mask.data[i + mask.w] * (1 - a) + mask.data[i + mask.w + 1] * a) * b, o = y * w + x;
    if (!edge) { into[o] = p; continue; }
    const s = clamp(Math.min(open[0] ? u : 1, open[1] ? v : 1, open[2] ? 1 - u : 1, open[3] ? 1 - v : 1) / edge);
    into[o] += (p - into[o]) * s * clamp(Math.min(near[o], 1 - near[o]) * 12);
  }
}
/** Close holes in the person and leave out crumbs beside them. */
function whole(p, w, h) {
  const seen = new Int32Array(p.length), stack = new Int32Array(p.length), sizes = [0], rims = [false], kinds = [false];
  for (let i = 0; i < p.length; i++) {
    if (seen[i]) continue;
    const kind = p[i] > 0.5, id = sizes.length;
    let top = 0, n = 0, rimmed = false;
    stack[top++] = i;
    seen[i] = id;
    while (top) {
      const j = stack[--top], x = j % w, y = (j / w) | 0;
      n++;
      if (!x || !y || x === w - 1 || y === h - 1) rimmed = true;
      if (x && !seen[j - 1] && p[j - 1] > 0.5 === kind) { seen[j - 1] = id; stack[top++] = j - 1; }
      if (x < w - 1 && !seen[j + 1] && p[j + 1] > 0.5 === kind) { seen[j + 1] = id; stack[top++] = j + 1; }
      if (y && !seen[j - w] && p[j - w] > 0.5 === kind) { seen[j - w] = id; stack[top++] = j - w; }
      if (y < h - 1 && !seen[j + w] && p[j + w] > 0.5 === kind) { seen[j + w] = id; stack[top++] = j + w; }
    }
    sizes.push(n); rims.push(rimmed); kinds.push(kind);
  }
  const main = Math.max(0, ...sizes.filter((_, i) => kinds[i]));
  const change = sizes.map((n, i) => (kinds[i] ? (n < main * 0.06 ? -1 : 0) : !rims[i] && n < main * 0.012 ? 1 : 0)); // a gap between arm and body is larger than a hole
  for (let i = 0; i < p.length; i++) { const c = change[seen[i]]; if (c) p[i] = c > 0 ? 1 : 0; }
}

const kept = new Map(); // key -> { x, y, w, h, data }: only the part with the person, to save memory
/** Is the cut-out of this moment there already? */
export const hasCut = (key) => kept.has(key);
function keep(key, a, w, h) {
  let l = w, t = h, r = 0, b = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (a[y * w + x]) { if (x < l) l = x; if (x >= r) r = x + 1; if (y < t) t = y; b = y + 1; }
  const one = { x: l, y: t, w: Math.max(0, r - l), h: Math.max(0, b - t) };
  one.data = new Uint8ClampedArray(one.w * one.h);
  for (let y = 0; y < one.h; y++) one.data.set(a.subarray((t + y) * w + l, (t + y) * w + l + one.w), y * one.w);
  if (kept.size >= MOST) kept.delete(kept.keys().next().value);
  kept.set(key, one);
}
function bring(key, w, h) {
  const one = kept.get(key), a = new Uint8ClampedArray(w * h);
  for (let y = 0; y < one.h; y++) a.set(one.data.subarray(y * one.w, (y + 1) * one.w), (one.y + y) * w + one.x);
  return a;
}

let last = null; // the moment before this one: { key, light, edge }
/**
 * The person of a frame on a canvas of the same size; top and low say where they begin and end, from 0 to 1.
 * key: the moment, to remember the cut-out. quick: while playing; then a rough one is enough until the fine one is known.
 * before: the key of the moment before, for an edge that doesn't tremble.
 */
export function cutFine(frame, key = "", quick = false, before = "") {
  const k = SIZE / Math.max(frame.width, frame.height), w = Math.round(frame.width * k), h = Math.round(frame.height * k);
  fit(guide, w, h);
  guideCtx.imageSmoothingQuality = "high";
  guideCtx.drawImage(frame, 0, 0, w, h);
  const pic = guideCtx.getImageData(0, 0, w, h).data;
  if (key && kept.has(key)) return laid(frame, pic, bring(key, w, h), w, h);
  const rough = findPerson(frame), at = whereIs(rough), p = new Float32Array(w * h), close = !quick && fineReady();
  if (at) {
    const all = [0, 0, frame.width, frame.height], body = close ? closeUps(at, frame.width, frame.height) : null, mask = close ? findFineIn(frame, body) : null;
    if (mask) {
      put(p, w, h, k, mask, body, 0);
      const head = headOf(rough, at, frame.width, frame.height), more = head && head[2] < Math.max(body[2], body[3]) * 0.8 ? findFineIn(frame, head) : null;
      if (more) put(p, w, h, k, more, head, 0.18);
    } else put(p, w, h, k, rough, all, 0);
    whole(p, w, h);
  }
  return finish(frame, pic, p, w, h, key, close, before);
}
/** From a rough mask to the finished cut-out. sure: it is worth remembering. */
function finish(frame, pic, p, w, h, key, sure, before) {
  const light = new Float32Array(w * h);
  for (let i = 0; i < light.length; i++) light[i] = (pic[i * 4] * 0.3 + pic[i * 4 + 1] * 0.59 + pic[i * 4 + 2] * 0.11) / 255;
  const edge = sharpen(around(around(p, w, h, 2), w, h, 1), light, w, h); // smoothed first: the AI answers in small squares
  if (last && before && last.key === before && last.edge.length === edge.length) for (let i = 0; i < edge.length; i++) { // where the picture stands still, the edge does too
    const d = (light[i] - last.light[i]) / 0.035;
    edge[i] += (last.edge[i] - edge[i]) * 0.65 * Math.exp(-d * d);
  }
  if (key && sure) {
    keep(key, edge, w, h);
    last = { key, light, edge };
  }
  return laid(frame, pic, edge, w, h);
}
/** How much of the picture a mask covers, and its middle: { share, at: [x, y] }, or null when it is nothing that could stand in front of words. */
function sizeOf({ data, w, h }) {
  let n = 0, sx = 0, sy = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (data[y * w + x] > 0.5) { n++; sx += x; sy += y; }
  const share = n / (w * h);
  return share < 0.03 || share > 0.6 ? null : { share, at: [sx / n / w, sy / n / h] };
}
/** What stands out in a clip: "person", or [x, y] of the thing at this point, or null. frames: a few moments of it; it has to be there in all of them, in about the same size. */
export function standsOut(frames, point = null) {
  const same = (list) => list.every(Boolean) && Math.max(...list.map((o) => o.share)) < 2.5 * Math.min(...list.map((o) => o.share));
  const seen = frames.map((f) => sizeOf(findPerson(f)));
  if (same(seen)) { // the quick AI also takes a dog or a monkey for somebody; the finer one only knows people
    const fine = fineReady() && sizeOf(findFineIn(frames[0], [0, 0, frames[0].width, frames[0].height]) || findPerson(frames[0]));
    if (!fineReady() || (fine && fine.share > seen[0].share * 0.6)) return "person";
    point ||= seen[0].at;
  }
  if (!point || !thingReady()) return null;
  let at = point;
  return same(frames.map((f) => { const o = sizeOf(findThing(f, at)); if (o) at = o.at; return o; })) ? point : null;
}
const trails = new Map(); // key of a moment -> where the thing was in it
/** Like cutFine for the subject of a clip: "person" or the thing at a point. Null when it isn't known, for example while playing. */
export function cutSubject(frame, what, key, quick = false, before = "") {
  if (what === "person") return cutFine(frame, key, quick, before);
  const k = SIZE / Math.max(frame.width, frame.height), w = Math.round(frame.width * k), h = Math.round(frame.height * k);
  if (!kept.has(key) && (quick || !thingReady())) return null;
  fit(guide, w, h);
  guideCtx.imageSmoothingQuality = "high";
  guideCtx.drawImage(frame, 0, 0, w, h);
  const pic = guideCtx.getImageData(0, 0, w, h).data;
  if (kept.has(key)) return laid(frame, pic, bring(key, w, h), w, h);
  const mask = findThing(frame, trails.get(before) || what), size = sizeOf(mask), p = new Float32Array(w * h);
  if (!size) return null;
  if (trails.size > 3000) trails.clear();
  trails.set(key, size.at);
  put(p, w, h, k, mask, [0, 0, frame.width, frame.height], 0);
  whole(p, w, h);
  return finish(frame, pic, p, w, h, key, true, before);
}
/** The edge follows the picture (a guided filter), so hair and shoulders stay sharp. */
function sharpen(p, I, w, h) {
  // worked out at half the size and laid on the full one: four times as quick, and the edge is the same
  const hw = w >> 1, hh = h >> 1, Is = new Float32Array(hw * hh), ps = new Float32Array(hw * hh);
  for (let y = 0; y < hh; y++) for (let x = 0; x < hw; x++) {
    const i = y * 2 * w + x * 2, o = y * hw + x;
    Is[o] = (I[i] + I[i + 1] + I[i + w] + I[i + w + 1]) / 4;
    ps[o] = (p[i] + p[i + 1] + p[i + w] + p[i + w + 1]) / 4;
  }
  const r = 2, mul = (a, b) => a.map((v, i) => v * b[i]);
  const mi = around(Is, hw, hh, r), mp = around(ps, hw, hh, r), cov = around(mul(Is, ps), hw, hh, r), va = around(mul(Is, Is), hw, hh, r);
  const a = new Float32Array(ps.length), b = new Float32Array(ps.length);
  for (let i = 0; i < a.length; i++) { a[i] = (cov[i] - mi[i] * mp[i]) / (va[i] - mi[i] * mi[i] + 0.0025); b[i] = mp[i] - a[i] * mi[i]; }
  const ma = around(a, hw, hh, r), mb = around(b, hw, hh, r);
  const at = (m, x, y) => { // between four neighbours
    const fx = Math.min(hw - 1.001, Math.max(0, x / 2 - 0.25)), fy = Math.min(hh - 1.001, Math.max(0, y / 2 - 0.25)), x0 = fx | 0, y0 = fy | 0, u = fx - x0, v = fy - y0, i = y0 * hw + x0;
    return (m[i] * (1 - u) + m[i + 1] * u) * (1 - v) + (m[i + hw] * (1 - u) + m[i + hw + 1] * u) * v;
  };
  const v = new Float32Array(w * h), out = new Uint8ClampedArray(w * h);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) v[i] = clamp((at(ma, x, y) * I[i] + at(mb, x, y) - 0.4) / 0.4);
  around(v, w, h, 1).forEach((q, i) => { const s = clamp((q - 0.12) / 0.86); out[i] = s * s * (3 - 2 * s) * 255; }); // no steps along the edge, and no rim of the old room
  return out;
}
/** What the edge would look like without the old background: the colour of the person next to it, where the background shines through. */
function clean(pic, edge, w, h) {
  const n = w * h, inside = new Float32Array(n), outside = new Float32Array(n), a = new Float32Array(n);
  for (let i = 0; i < n; i++) { a[i] = edge[i] / 255; inside[i] = edge[i] > 247 ? 1 : 0; outside[i] = edge[i] < 6 ? 1 : 0; }
  const r = Math.max(3, Math.round(Math.max(w, h) * 0.011)), near = around(a, w, h, 2), wi = around(inside, w, h, r), wo = around(outside, w, h, r), img = rimCtx.createImageData(w, h);
  const band = new Float32Array(n);
  for (let i = 0; i < n; i++) band[i] = edge[i] && wi[i] > 0.01 && wo[i] > 0.01 ? clamp((1 - near[i]) / 0.3) : 0;
  for (let c = 0; c < 3; c++) {
    const v = new Float32Array(n);
    for (let i = 0; i < n; i++) v[i] = pic[i * 4 + c];
    const fi = around(v.map((q, i) => q * inside[i]), w, h, r), fo = around(v.map((q, i) => q * outside[i]), w, h, r);
    for (let i = 0; i < n; i++) if (band[i]) {
      const F = fi[i] / wi[i], B = fo[i] / wo[i], q = Math.max(0.25, a[i]), own = Math.min(255, Math.max(0, (v[i] - (1 - q) * B) / q));
      img.data[i * 4 + c] = own + (F - own) * (0.35 + 0.55 * (1 - a[i]));
    }
  }
  for (let i = 0; i < n; i++) img.data[i * 4 + 3] = band[i] * 255;
  fit(rim, w, h);
  rimCtx.putImageData(img, 0, 0);
}
function laid(frame, pic, edge, w, h) {
  fit(fine, w, h);
  const img = fineCtx.createImageData(w, h);
  for (let i = 0; i < edge.length; i++) img.data[i * 4 + 3] = edge[i];
  fineCtx.putImageData(img, 0, 0);
  clean(pic, edge, w, h);
  fit(cut, frame.width, frame.height);
  cutCtx.globalCompositeOperation = "copy";
  cutCtx.imageSmoothingQuality = "high";
  cutCtx.drawImage(fine, 0, 0, cut.width, cut.height);
  cutCtx.globalCompositeOperation = "source-in";
  cutCtx.drawImage(frame, 0, 0);
  cutCtx.globalCompositeOperation = "source-atop";
  cutCtx.drawImage(rim, 0, 0, cut.width, cut.height);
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

const [bare, bareCtx] = canvas(false), [fill, fillCtx] = canvas(false), [patch, patchCtx] = canvas(false);
/** The frame as if nobody was in it: the place of the person is filled with what is around. Good enough for a dark or soft background. */
export function emptyRoom(frame, who) {
  const w = 96, h = Math.max(8, Math.round((96 * frame.height) / frame.width)), W = frame.width, H = frame.height;
  fit(fill, w, h); fit(patch, w, h); fit(bare, W, H);
  // the hole, a little larger than the person
  patchCtx.globalCompositeOperation = "copy";
  patchCtx.drawImage(who, 0, 0, w, h);
  const seen = patchCtx.getImageData(0, 0, w, h);
  for (let i = 3; i < seen.data.length; i += 4) seen.data[i] = Math.max(0, Math.min(255, (seen.data[i] - 40) * 2)); // a faint veil around the person is no hole
  patchCtx.putImageData(seen, 0, 0);
  patchCtx.filter = "blur(3px)";
  patchCtx.drawImage(patch, 0, 0);
  patchCtx.filter = "none";
  patchCtx.globalCompositeOperation = "source-over";
  for (let i = 0; i < 3; i++) patchCtx.drawImage(patch, 0, 0);
  fillCtx.globalCompositeOperation = "copy";
  fillCtx.drawImage(frame, 0, 0, w, h);
  fillCtx.globalCompositeOperation = "destination-out";
  fillCtx.drawImage(patch, 0, 0);
  fillCtx.globalCompositeOperation = "destination-over"; // the colours around flow in, from near to far
  for (const r of [3, 6, 12, 24, 48]) { fillCtx.filter = `blur(${r}px)`; for (let i = 0; i < 3; i++) fillCtx.drawImage(fill, 0, 0); }
  fillCtx.filter = "none";
  patchCtx.globalCompositeOperation = "source-in";
  patchCtx.drawImage(fill, 0, 0);
  bareCtx.imageSmoothingQuality = "high";
  bareCtx.drawImage(frame, 0, 0);
  bareCtx.drawImage(patch, 0, 0, W, H);
  return bare;
}
