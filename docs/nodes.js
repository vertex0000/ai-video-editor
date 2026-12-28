// How the nodes of a grade are connected. A grade has a list of nodes; each one says where its picture comes from:
//   a corrector: { id, from: "source" or an id, keyFrom: the id of a node whose mask it also uses, keyFlip: true for everything but that mask }
//   a mixer:     { id, type: "parallel" | "layer" | "key", from: [ids] }
// and grade.out is the node whose picture is the result. All of it may be left out: then every node works on the one before it, as in a simple list.

export const SOURCE = "source", MOST = 24;
export const TYPES = { parallel: "Parallel mixer", layer: "Layer mixer", key: "Key mixer" };
export const MODES = { normal: "Normal", add: "Add", screen: "Screen", multiply: "Multiply", overlay: "Overlay", soft: "Soft light", darken: "Darken", lighten: "Lighten", difference: "Difference", colour: "Colour only", light: "Brightness only" };
export const KEYS = { add: "Add them", overlap: "Only where they overlap", subtract: "First without the others" };
export const WINDOWS = 6, PENS = 4; // the most in one node

export const inputs = (o) => (o.type ? o.from : [o.from]);
/** The nodes whose picture this one uses. A key mixer only uses masks. */
const pictures = (o) => (o.type === "key" ? [] : inputs(o));

/** Fill in everything that was left out. Changes the list that it gets. */
function normal(nodes) {
  const ids = new Set();
  for (const o of nodes) {
    let id = o.id == null || o.id === SOURCE || ids.has(String(o.id)) ? null : String(o.id);
    for (let i = 1; id === null; i++) if (!ids.has(String(i)) && !nodes.some((q) => String(q.id) === String(i))) id = String(i);
    ids.add(o.id = id);
  }
  const known = (id) => id === SOURCE || ids.has(id);
  nodes.forEach((o, i) => {
    const before = nodes.slice(0, i).findLast((q) => q.type !== "key")?.id ?? SOURCE;
    if (o.type) o.from = [...new Set((Array.isArray(o.from) ? o.from : [o.from ?? before]).map(String))].filter((id) => known(id) && !(o.type === "key" && id === SOURCE));
    else o.from = known(String(Array.isArray(o.from) ? o.from[0] : o.from)) ? String(Array.isArray(o.from) ? o.from[0] : o.from) : before;
    if (o.keyFrom != null && (o.type || !ids.has(o.keyFrom = String(o.keyFrom)))) delete o.keyFrom;
    if (o.window) { o.windows = [{ ...o.window, ...(o.track && { track: o.track }) }, ...(o.windows || [])]; }
    delete o.window;
    delete o.track;
    if (o.windows && !o.windows.length) delete o.windows;
  });
  // no node can wait for itself
  const all = new Map(nodes.map((o) => [o.id, o]));
  for (const o of nodes) {
    const bad = (id) => id === o.id || needs(all, id).has(o.id) || (o.type !== "key" && all.get(id)?.type === "key");
    if (o.type) o.from = o.from.filter((id) => !bad(id)); else if (bad(o.from)) o.from = SOURCE;
    if (o.keyFrom && (o.keyFrom === o.id || needs(all, o.keyFrom).has(o.id))) delete o.keyFrom;
  }
  return all;
}
/** Every node that this one waits for. */
function needs(all, id, seen = new Set()) {
  const o = all.get(id);
  for (const next of o ? [...inputs(o), o.keyFrom] : []) if (next && next !== SOURCE && !seen.has(next)) { seen.add(next); needs(all, next, seen); }
  return seen;
}
const outOf = (g, all, nodes) => (g.out === SOURCE || (all.has(g.out) && all.get(g.out).type !== "key") ? g.out : nodes.findLast((o) => o.type !== "key")?.id ?? SOURCE);

const wired = new WeakMap();
/** { all: Map of id -> node, out }, for reading. */
export function wire(g) {
  let w = wired.get(g.nodes);
  if (!w || w.asked !== g.out) {
    const nodes = structuredClone(g.nodes), all = normal(nodes);
    w = { all, out: outOf(g, all, nodes), asked: g.out };
    wired.set(g.nodes, w);
  }
  return w;
}
/** The same written into the grade itself, before it is changed. */
export function settle(g) {
  const all = normal(g.nodes);
  g.out = outOf(g, all, g.nodes);
  return g;
}

/** Where the picture of a node came from, step by step back to the source. Past a mixer it goes on where the branches began. */
function way(all, id) {
  const out = [id];
  while (id !== SOURCE) { const o = all.get(id); id = o.type ? base(all, o) : o.from; out.push(id); }
  return out;
}
/** The picture that all branches of a mixer began with. */
export function base(all, mixer) {
  const [first, ...rest] = pictures(mixer).map((id) => way(all, id));
  return first?.find((id) => rest.every((w) => w.includes(id))) ?? SOURCE;
}
/** The nodes to work out, in order, for the picture of one of them. */
export function order(all, target) {
  const out = [], seen = new Set([SOURCE]);
  const visit = (id) => {
    if (seen.has(id) || !all.has(id)) return;
    seen.add(id);
    const o = all.get(id);
    for (const next of [...inputs(o), o.keyFrom]) if (next) visit(next);
    out.push(o);
  };
  visit(target);
  return out;
}
/** Is a node part of the result? */
export const used = (w) => new Set(order(w.all, w.out).map((o) => o.id));

// ---------- changing it. Each of these gets a settled grade, and returns the id of the node to go on with ----------
const get = (g, id) => g.nodes.find((o) => o.id === id);
const make = (g, node) => {
  let i = 1;
  while (get(g, String(i))) i++;
  const o = { ...node, id: String(i) };
  g.nodes.push(o);
  return o;
};
/** Everything that used the picture of one node uses that of another one. */
function relink(g, from, to, except = []) {
  for (const o of g.nodes) {
    if (except.includes(o) || o.type === "key") continue;
    if (o.type) { if (o.from.includes(from)) o.from = [...new Set(o.from.map((id) => (id === from ? to : id)))]; } else if (o.from === from) o.from = to;
  }
  if (g.out === from) g.out = to;
}
export function addSerial(g, id, node = {}) {
  const o = make(g, { ...node, from: id });
  relink(g, id, o.id, [o]);
  return o.id;
}
/** In front of everything. */
export function addFirst(g, node = {}) {
  const o = make(g, { ...node, from: SOURCE });
  relink(g, SOURCE, o.id, [o]);
  return o.id;
}
/** A second way next to a node; both come together in a mixer. */
export function addBranch(g, id, type, node = {}) {
  const o = get(g, id), own = o.type === type ? o : g.nodes.find((m) => m.type === type && m.from.includes(id));
  const start = o.type ? base(new Map(g.nodes.map((q) => [q.id, q])), o) : o.from, fresh = make(g, { ...node, from: start });
  if (own) { own.from.splice(own === o ? own.from.length : own.from.indexOf(id) + 1, 0, fresh.id); return fresh.id; }
  const m = make(g, { type, from: [id, fresh.id] });
  relink(g, id, m.id, [m, fresh]);
  return fresh.id;
}
/** The next node works on everything that this one leaves alone. */
export const addOutside = (g, id) => addSerial(g, id, { keyFrom: id, keyFlip: true, name: "Outside" });
/** Red, green and blue each in a node of its own, and together again after them. */
export function addSplit(g, id) {
  const three = [["r", "Red"], ["g", "Green"], ["b", "Blue"]].map(([only, name]) => make(g, { only, name, from: id })), m = make(g, { type: "parallel", from: three.map((o) => o.id) });
  relink(g, id, m.id, [...three, m]);
  return three[0].id;
}
export const addKeyMixer = (g, id) => make(g, { type: "key", mode: "add", from: id && get(g, id)?.type !== "parallel" && get(g, id)?.type !== "layer" ? [id] : [] }).id;

export function remove(g, id) {
  const o = get(g, id), all = new Map(g.nodes.map((q) => [q.id, q])), before = o.type === "key" ? SOURCE : inputs(o)[0] ?? SOURCE;
  for (const m of g.nodes) if (m.type && m.from.includes(id) && (m.type === "key" || o.type || before === base(all, m))) m.from = m.from.filter((q) => q !== id);
  g.nodes = g.nodes.filter((q) => q !== o);
  relink(g, id, before);
  for (const q of g.nodes) if (q.keyFrom === id) { delete q.keyFrom; delete q.keyFlip; }
  for (const m of g.nodes.filter((q) => (q.type === "parallel" || q.type === "layer") && q.from.length < 2)) { g.nodes = g.nodes.filter((q) => q !== m); relink(g, m.id, m.from[0] ?? SOURCE); } // a mixer with one branch left does nothing
  if (!g.nodes.some((q) => !q.type)) { g.nodes = [{ id: "1", from: SOURCE }]; g.out = "1"; }
  return get(g, before)?.id ?? g.nodes.find((q) => !q.type).id;
}
/** Draw a line from a node to another one ("out" is the result). port: "in" or "key". Returns what is wrong, or "". */
export function connect(g, from, to, port) {
  const a = get(g, from), b = get(g, to), all = new Map(g.nodes.map((q) => [q.id, q]));
  if (port === "in" && a?.type === "key") return "A key mixer gives a mask. Connect it to the blue point of a node.";
  if (to === "out") { g.out = from; return ""; }
  if (from === to || needs(all, from).has(to)) return "That would go round in a circle.";
  if (port === "key" || b.type === "key") {
    if (!a || a.type === "parallel" || a.type === "layer") return "Only a node with a mask can give its mask.";
    if (b.type === "key") { if (!b.from.includes(from)) b.from.push(from); } else b.keyFrom = from;
  } else if (b.type) { if (!b.from.includes(from)) b.from.push(from); } else b.from = from;
  return "";
}
export function disconnect(g, from, to, port) {
  const b = get(g, to);
  if (!b) return;
  if (port === "key" && !b.type) { delete b.keyFrom; delete b.keyFlip; } else if (b.type) b.from = b.from.filter((id) => id !== from); else b.from = SOURCE;
}

/** Where to draw each node: { id: [column, row] }. The result is one column after the last. */
export function places(w) {
  const at = {}, col = new Map([[SOURCE, 0]]);
  const depth = (id) => { if (!col.has(id)) { const o = w.all.get(id); col.set(id, 1 + Math.max(0, ...[...inputs(o), o.keyFrom].filter(Boolean).map(depth))); } return col.get(id); };
  let low = 0;
  const taken = new Set(), put = (id, row) => {
    if (id === SOURCE || at[id]) return;
    const o = w.all.get(id), x = depth(id);
    while (taken.has(`${x} ${row}`)) row++;
    taken.add(`${x} ${row}`);
    at[id] = [x, row];
    low = Math.max(low, row);
    if (o.type !== "key") inputs(o).forEach((next, i) => put(next, row + i));
  };
  put(w.out, 0);
  for (const id of w.all.keys()) if (!at[id]) put(id, low + 1);
  return { at, columns: 1 + Math.max(0, ...col.values()) };
}
