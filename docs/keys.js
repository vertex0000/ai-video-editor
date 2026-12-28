// Keyframes: numbers that change over time. An object keeps them in keys, by the name of the number:
// { x: 0.5, keys: { x: [{ t: 0, v: 0.2 }, { t: 1, v: 0.8, ease: true }] } }. t is in seconds from the start of the object.
// A number without keyframes stays as it is. No DOM, so it can be tested in Node.

export const BASE = { rotate: 0, opacity: 1, scale: 1 }; // what these are when nothing is said
const NEAR = 1 / 60; // two keyframes can't be closer than half a frame
const PAIR = { x: "y", y: "x" }; // a position is one keyframe

export const hasKeys = (o) => Object.values(o?.keys || {}).some((list) => list.length);
export const keysOf = (o, k) => o.keys?.[k] || [];
export const keyNear = (o, k, t) => keysOf(o, k).find((key) => Math.abs(key.t - t) < NEAR);

/** The way from one keyframe to the next; one with ease starts or stops softly. */
function way(a, b, p) {
  if (a.ease && b.ease) return p * p * (3 - 2 * p);
  if (a.ease) return p * p * (2 - p);
  if (b.ease) return p * (1 + p - p * p);
  return p;
}
export function valueAt(o, k, t) {
  const list = keysOf(o, k);
  if (!list.length) return o[k] ?? BASE[k];
  const i = list.findIndex((key) => key.t > t);
  if (i === 0) return list[0].v;
  if (i < 0) return list.at(-1).v;
  const a = list[i - 1], b = list[i];
  return a.v + (b.v - a.v) * way(a, b, (t - a.t) / (b.t - a.t));
}
/** The object as it is at time t. */
export function moved(o, t) {
  if (!hasKeys(o)) return o;
  const now = { ...o };
  for (const k of Object.keys(o.keys)) if (o.keys[k].length) now[k] = valueAt(o, k, t);
  return now;
}

export function putKey(o, k, t, v) {
  const old = keyNear(o, k, t);
  if (old) { old.v = v; return; }
  o.keys = { ...o.keys, [k]: [...keysOf(o, k), { t, v }].sort((a, b) => a.t - b.t) };
}
/** Take the keyframes at these times away. When the last one goes, the number stays as it was there. */
export function dropKeys(o, k, times) {
  const was = keysOf(o, k), left = was.filter((key) => !times.some((t) => Math.abs(key.t - t) < NEAR));
  if (was.length && !left.length) return stopKeys(o, k, was[0].t);
  if (was.length) o.keys = { ...o.keys, [k]: left };
}
/** No more keyframes; the number stays as it is at time t. */
export function stopKeys(o, k, t) {
  o[k] = valueAt(o, k, t);
  const { [k]: _, ...rest } = o.keys || {};
  if (Object.keys(rest).length) o.keys = rest; else delete o.keys;
}
/** Change settings at time t. A number that has keyframes gets its new value in the one at t, which is made if there is none. */
export function setNow(o, next, t) {
  const all = { ...next };
  for (const [k, other] of Object.entries(PAIR)) if (k in next && !(other in next) && keysOf(o, k).length) all[other] = valueAt(o, other, t);
  for (const [k, v] of Object.entries(all)) {
    if (keysOf(o, k).length && typeof v === "number") putKey(o, k, t, v); else o[k] = v;
  }
}
/** Move the keyframes at these times by d; the others stay, unless one lands on them. from: how the list was before the drag. */
export function shiftKeys(from, times, d) {
  const hot = (key) => times.some((t) => Math.abs(key.t - t) < NEAR), moving = from.filter(hot).map((key) => ({ ...key, t: key.t + d }));
  return [...from.filter((key) => !hot(key) && !moving.some((m) => Math.abs(m.t - key.t) < NEAR)), ...moving].sort((a, b) => a.t - b.t);
}
/** All keyframes later or earlier, for the second part of something that was split, or a layer that moved. */
export function slideKeys(o, d) {
  if (o.keys) o.keys = Object.fromEntries(Object.entries(o.keys).map(([k, list]) => [k, list.map((key) => ({ ...key, t: key.t + d }))]));
}
