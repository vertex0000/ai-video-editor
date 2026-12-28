// The picture of the nodes on the Colour page: every node is a card, with lines from left to right. Green points carry the picture, blue ones a mask.
import { SOURCE, TYPES, connect, disconnect, inputs, places, used } from "./nodes.js?v=21";

const el = (tag, cls = "", text) => Object.assign(document.createElement(tag), { className: cls, ...(text != null && { textContent: text }) });
const svg = (tag, attrs) => { const o = document.createElementNS("http://www.w3.org/2000/svg", tag); for (const [k, v] of Object.entries(attrs)) o.setAttribute(k, v); return o; };
const CARD = [112, 86], STEP = [156, 112], MIXER = [44, 64];

/**
 * h: grade() the connected nodes (wire) , picked(), pick(id), edit(fn, key) with a settled grade, say(text), tags(node) small words under a node, drag.
 * Returns { box, render(), fit(), thumbs: Map of id -> canvas }.
 */
export function nodeView(h) {
  const box = el("div", "graph"), world = el("div", "world"), lines = svg("svg", { class: "wires" }), thumbs = new Map();
  let view = { x: 0, y: 0, k: 1 }, at = {}, end = [0, 0], first = [0, 0], shape = "", touched = false;
  box.tabIndex = -1;
  world.append(lines);
  box.append(world);

  const sizeOf = (o) => (o.type ? MIXER : CARD);
  function place(w) {
    const auto = places(w);
    at = {};
    for (const [id, o] of w.all) { const [c, r] = auto.at[id], [, tall] = sizeOf(o); at[id] = o.at || [c * STEP[0] - 80, r * STEP[1] + (CARD[1] - tall) / 2]; }
    const all = [...w.all].map(([id, o]) => [at[id][0] + sizeOf(o)[0], at[id][1]]);
    first = [0, CARD[1] / 2 - 10];
    end = [Math.max(...all.map((p) => p[0])) + 56, CARD[1] / 2 - 10];
  }
  /** Where a line starts or ends. port: out, in, kout, kin; i of n for a mixer with several. */
  function point(id, port, i = 0, n = 1) {
    if (id === SOURCE) return [first[0] + 20, first[1] + 10];
    if (id === "out") return [end[0], end[1] + 10];
    const o = h.grade().all.get(id), [x, y] = at[id], [w, tall] = sizeOf(o), mask = port[0] === "k" || o.type === "key";
    const down = o.type && port === "in" ? (tall * (i + 0.5)) / n : o.type ? tall / 2 : mask ? tall - 14 : 24;
    return [port.endsWith("out") ? x + w : x, y + down];
  }
  const path = ([x, y], [u, v]) => { const d = Math.max(24, Math.abs(u - x) / 2); return `M${x} ${y}C${x + d} ${y} ${u - d} ${v} ${u} ${v}`; };
  function wires(w) {
    const list = [], live = used(w);
    for (const [id, o] of w.all) {
      inputs(o).forEach((from, i, all) => list.push({ from, to: id, port: "in", key: o.type === "key", a: point(from, o.type === "key" ? "kout" : "out"), b: point(id, "in", i, all.length), live: live.has(id) }));
      if (o.keyFrom) list.push({ from: o.keyFrom, to: id, port: "key", key: true, a: point(o.keyFrom, "kout"), b: point(id, "kin"), live: live.has(id) });
    }
    list.push({ from: w.out, to: "out", port: "in", a: point(w.out, "out"), b: point("out", "in"), live: true });
    return list;
  }
  const move = () => { world.style.transform = `translate(${view.x}px, ${view.y}px) scale(${view.k})`; };
  function draw() {
    const w = h.grade();
    lines.replaceChildren(...wires(w).map((l) => svg("path", { d: path(l.a, l.b), class: `${l.key ? "key" : ""}${l.live ? "" : " loose"}` })));
    for (const c of world.querySelectorAll("[data-node]")) { const p = c.dataset.node === SOURCE ? first : c.dataset.node === "out" ? end : at[c.dataset.node]; c.style.left = `${p[0]}px`; c.style.top = `${p[1]}px`; }
  }

  function render() {
    const w = h.grade(), live = used(w), was = shape;
    place(w);
    const cards = [...w.all].map(([id, o], i) => {
      const b = el("div", `node${o.type ? ` mixer ${o.type}` : ""}${id === h.picked() ? " on" : ""}${o.off ? " off" : ""}${live.has(id) ? "" : " loose"}`), name = o.name || (o.type ? TYPES[o.type] : `Node ${id}`);
      b.dataset.node = id;
      b.tabIndex = 0;
      b.setAttribute("role", "button");
      b.setAttribute("aria-pressed", id === h.picked());
      b.setAttribute("aria-label", `${name}${o.off ? ", off" : ""}`);
      b.title = o.type ? name : "";
      b.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); h.pick(id); } };
      if (o.type) b.append(el("b", "", { parallel: "+", layer: "≡", key: "K" }[o.type]), el("small", "", { parallel: "Parallel", layer: "Layer", key: "Key" }[o.type]));
      else {
        if (!thumbs.has(id)) thumbs.set(id, Object.assign(el("canvas"), { width: 160, height: 90 }));
        const head = el("div", "nodehead"), tags = el("div", "tags");
        head.append(el("b", "", String(i + 1)), el("span", "", o.name || ""));
        tags.append(...h.tags(o).map((t) => el("i", "", t)));
        b.append(head, thumbs.get(id), tags);
      }
      const port = (kind, label, i = 0, n = 1) => { const p = el("i", `port ${kind}`), [x, y] = point(id, kind, i, n); p.dataset.port = kind; p.title = label; p.style.left = `${x - at[id][0]}px`; p.style.top = `${y - at[id][1]}px`; b.append(p); };
      if (o.type) { const n = Math.max(1, o.from.length); for (let i = 0; i < n; i++) port("in", o.type === "key" ? "Mask in" : "Picture in", i, n); port(o.type === "key" ? "kout" : "out", o.type === "key" ? "Mask out" : "Picture out"); } else { port("in", "Picture in"); port("out", "Picture out"); port("kin", "Mask in"); port("kout", "Mask out"); }
      return b;
    });
    const dot = (id, label, kind) => { const b = el("div", "end"), p = el("i", `port ${kind}`); b.dataset.node = id; b.title = label; p.dataset.port = kind; b.append(p); return b; };
    world.replaceChildren(lines, dot(SOURCE, "The video", "out"), dot("out", "The result", "in"), ...cards);
    for (const id of thumbs.keys()) if (!w.all.has(id)) thumbs.delete(id);
    draw();
    shape = [...w.all.keys()].join();
    if (was !== shape && !touched) fit(); else if (was !== shape) seen(h.picked());
  }
  /** All of it in view. */
  function fit() {
    const w = box.clientWidth, t = box.clientHeight;
    if (!w || !t) return;
    const xs = [first[0], end[0] + 24], ys = [0, CARD[1]];
    for (const [id, [x, y]] of Object.entries(at)) { const s = sizeOf(h.grade().all.get(id)); xs.push(x, x + s[0]); ys.push(y, y + s[1]); }
    const [l, r, u, d] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)], k = Math.max(0.35, Math.min(1.15, (w - 28) / (r - l), (t - 28) / (d - u)));
    view = { k, x: (w - (r + l) * k) / 2, y: (t - (d + u) * k) / 2 };
    touched = false;
    move();
  }
  /** Moves the view if a node is out of it. */
  function seen(id) {
    if (!at[id]) return;
    const [x, y] = at[id], l = x * view.k + view.x, t = y * view.k + view.y, r = l + CARD[0] * view.k, b = t + CARD[1] * view.k;
    if (l < 0 || t < 0 || r > box.clientWidth || b > box.clientHeight) fit();
  }

  const toWorld = (e) => { const r = box.getBoundingClientRect(); return [(e.clientX - r.left - view.x) / view.k, (e.clientY - r.top - view.y) / view.k]; };
  /** Pull a line from a point to another one. */
  function pull(e, from, key, loose) {
    const start = point(from, key ? "kout" : "out"), wire = svg("path", { class: `pull${key ? " key" : ""}` });
    lines.append(wire);
    let moved = !!loose;
    const show = (ev) => { moved ||= Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) > 4; wire.setAttribute("d", path(start, toWorld(ev))); last = ev; };
    let last = e;
    show(e);
    h.drag(e, show, () => {
      wire.remove();
      const hit = document.elementFromPoint(last.clientX, last.clientY)?.closest?.("[data-node]"), id = hit?.dataset.node, port = hit && document.elementFromPoint(last.clientX, last.clientY).dataset?.port;
      if (!moved) return draw();
      const same = loose && id === loose.to && (port === "kin") === (loose.port === "key");
      if (same || (id && id === from) || id === SOURCE) return draw();
      let wrong = "";
      h.edit((g) => { if (loose && loose.to !== "out") disconnect(g, from, loose.to, loose.port); if (id) wrong = connect(g, from, id, key || port === "kin" ? "key" : "in"); });
      if (wrong) h.say(wrong);
    });
  }
  box.addEventListener("pointerdown", (e) => {
    if (e.button || h.busy()) return;
    const card = e.target.closest("[data-node]"), port = e.target.dataset.port, id = card?.dataset.node;
    e.preventDefault();
    if (port) {
      if (port === "out" || port === "kout") return pull(e, id, port === "kout");
      const w = h.grade(), o = w.all.get(id), k = [...card.querySelectorAll(".port.in")].indexOf(e.target), mask = port === "kin" || o?.type === "key", from = port === "kin" ? o.keyFrom : id === "out" ? w.out : inputs(o)[k];
      if (from) pull(e, from, mask, { to: id, port: port === "kin" ? "key" : "in" });
      return;
    }
    if (id && id !== SOURCE && id !== "out") {
      h.pick(id);
      box.querySelector(`[data-node="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
      const [x0, y0] = at[id];
      let moving = false;
      h.drag(e, (ev) => {
        const dx = ev.clientX - e.clientX, dy = ev.clientY - e.clientY;
        if (!moving && Math.hypot(dx, dy) < 5) return;
        moving = true;
        at[id] = [Math.round(x0 + dx / view.k), Math.round(y0 + dy / view.k)];
        draw();
      }, () => { if (moving) { const all = structuredClone(at); touched = true; h.edit((g) => { for (const o of g.nodes) o.at = all[o.id]; }); } });
      return;
    }
    const { x, y } = view;
    box.classList.add("panning");
    h.drag(e, (ev) => { touched = true; view.x = x + ev.clientX - e.clientX; view.y = y + ev.clientY - e.clientY; move(); }, () => box.classList.remove("panning"));
  });
  box.addEventListener("dblclick", (e) => { if (!e.target.closest("[data-node]")) fit(); });
  box.addEventListener("wheel", (e) => {
    e.preventDefault();
    const [x, y] = toWorld(e), k = Math.max(0.25, Math.min(2.5, view.k * Math.exp(-e.deltaY / 500)));
    view = { k, x: view.x + x * (view.k - k), y: view.y + y * (view.k - k) };
    touched = true;
    move();
  }, { passive: false });
  new ResizeObserver(() => { if (!touched) fit(); }).observe(box);
  return { box, render, fit, thumbs };
}
