// Movable panels and workspaces for a computer screen, as in After Effects.
//
// The panels stay where they are in the page; this file only decides where each one is shown. On a phone it does nothing
// and the normal page layout is used.
//
// Tools that only pick looks have no panel of their own: Effects & Presets (aelook.js) holds all looks.
//
// A layout is { tree, floats }. A tree node is either
//   a group: { tabs: ["captions", "presets"], on: "presets" }, or
//   a stacked group, which also has { stack: true, open: ["presets"] }: names under each other that open in place, or
//   a split: { dir: "row" | "col", kids: [node, node, ...] }.
// A node inside a split also has a size: { px: 270 } stays that size when the window changes, { fr: 1 } shares the rest.
// A float is { x, y, w, h, tree }: a window above the others.
//
// Every <section data-panel="x"> in #panel is found by itself, with its name from the rail, so a new tool needs nothing here.

const $ = (id) => document.getElementById(id);
const el = (tag, cls = "", text = "") => Object.assign(document.createElement(tag), { className: cls, textContent: text });
const phone = matchMedia("(max-width: 760px)");
const BAR = 28, GAP = 3, TOP = 18, MIN = { row: 120, col: 72 }, KEY = "ai-video-editor-workspace";

// ---------- the panels ----------
const LOCAL = location.hostname === "127.0.0.1"; // here Claude can edit, so its panel comes first
const LOOKS = ["motion", "text", "sounds"]; // all of it is in Effects & Presets
const NAMES = { auto: "Claude Settings", word: "Big Words", pauses: "Transitions" }; // else the name in the tool row, or the title in the page
const PANELS = {}; // id -> { name, node, tool, side }
function findPanels() {
  for (const s of document.querySelectorAll("#panel > section[data-panel]")) {
    const id = s.dataset.panel;
    s.classList.add("dock");
    if (LOOKS.includes(id) || id === "color") continue; // Colour is a page of its own (colour.js)
    const rail = document.querySelector(`#rail [data-tab="${id}"]`);
    PANELS[id] = { name: NAMES[id] || rail?.dataset.name || s.querySelector("h2")?.textContent || id, node: s, tool: true, side: "right" };
  }
  Object.assign(PANELS.library, { tool: false, side: "left" });
  PANELS.chat = { name: "Claude", node: $("chat"), side: "left" };
  PANELS.stage = { name: "Composition", node: $("stage"), side: "top" };
  PANELS.props = { name: "Effect Controls", node: $("props"), side: "right" };
  PANELS.timeline = { name: "Timeline", node: document.querySelector(".timeline"), side: "bottom" };
  for (const p of Object.values(PANELS)) p.node.classList.add("dock");
}
const nameOf = (id) => (id === "stage" || id === "timeline" ? compName(id) : (id === "props" && $("props").querySelector("h2")?.textContent ? `Effect Controls: ${$("props").querySelector("h2").textContent}` : PANELS[id].name));
const compName = (id) => { const n = $("stage").dataset.name || "(none)"; return id === "stage" ? `Composition ${n}` : n; };

// ---------- the workspaces that come with the editor ----------
const group = (tabs, size, on = tabs[0]) => ({ tabs, on, ...size });
const split = (dir, kids, size) => ({ dir, kids, ...size });
const px = (n) => ({ px: n }), fr = (n) => ({ fr: n });
const TIMELINE = 360, LOOK = 2;
const narrow = () => innerWidth <= 1180;
const left = () => px(narrow() ? 210 : 270), right = () => px(narrow() ? 250 : 320);
const tools = () => Object.keys(PANELS).filter((id) => PANELS[id].tool);
const stack = (tabs, open, size) => ({ ...group(tabs.filter((id) => PANELS[id]), size, open[0]), stack: true, open });
const side = (...ids) => ids.filter((id) => PANELS[id]);
const project = () => split("col", [group(["library"], fr(1)), group(["chat"], fr(1))], left());
const main = (...kids) => split("col", [split("row", kids, fr(1)), group(["timeline"], px(TIMELINE))], fr(1));
const BUILT_IN = {
  Default: () => {
    const top = [group(["library", "props"], left()), group(["stage"], fr(1))];
    // where Claude edits, its chat needs the height, so the timeline ends beside it
    if (LOCAL) return split("row", [main(...top), split("col", [group(["chat"], fr(2)), stack(side("presets", "music", "character", "align", "agents"), ["presets"], fr(1))], right())]);
    return main(...top, stack(side("presets", "music", "character", "align", "info", "captions", "autocut", "pauses", "chat"), ["presets"], right()));
  },
  Standard: () => main(project(), group(["stage"], fr(1)), split("col", [group(side("presets", "character", "align"), fr(1)), group(["props"], fr(1))], right())),
  Animation: () => main(group(["presets", "library"], right()), group(["stage"], fr(1)), group(["props"], right())),
  Minimal: () => main(group(["stage"], fr(1))),
  "All Panels": () => split("row", [main(project(), group(["stage"], fr(1))), stack(["props", ...tools()], ["props", "presets"], right())]),
};

// ---------- what is kept in this browser ----------
let name = "Default";
let now = {}; // workspace -> how it is arranged at the moment
let saved = {}; // workspace -> what "Reset" goes back to, when it isn't the built-in layout
let was = {}; // closed panel -> where it was
let layout = null, max = null, focused = null, on = false;
const rects = new Map(); // node -> its place on the page
const parts = new Map(); // group -> its elements

const copy = (o) => JSON.parse(JSON.stringify(o));
const names = () => [...new Set([...Object.keys(BUILT_IN), ...Object.keys(saved)])];
const original = (n) => (saved[n] ? copy(saved[n]) : { tree: BUILT_IN[n](), floats: [] });
function keep() {
  now[name] = layout;
  try { localStorage.setItem(KEY, JSON.stringify({ name, now, saved, was, claudeFirst: LOCAL, look: LOOK })); } catch { /* private window: it lasts until the page is closed */ }
}
/** Drops what this version of the editor doesn't know, so an old or broken layout can't break the page. */
function clean(l) {
  const seen = new Set();
  const size = (n) => (n.px > 0 ? px(n.px) : fr(n.fr > 0 ? n.fr : 1));
  const node = (n) => {
    if (Array.isArray(n?.tabs)) {
      const tabs = n.tabs.filter((id) => Object.hasOwn(PANELS, id) && !seen.has(id) && seen.add(id));
      const g = group(tabs, size(n), tabs.includes(n.on) ? n.on : tabs[0]);
      return n.stack ? { ...g, stack: true, open: (Array.isArray(n.open) ? n.open : []).filter((id) => tabs.includes(id)) } : g;
    }
    return Array.isArray(n?.kids) ? split(n.dir === "row" ? "row" : "col", n.kids.map(node).filter(Boolean), size(n)) : null;
  };
  const out = { tree: prune(node(l?.tree)), floats: [] };
  for (const f of Array.isArray(l?.floats) ? l.floats : []) {
    const tree = prune(node(f.tree));
    if (tree && [f.x, f.y, f.w, f.h].every(Number.isFinite)) out.floats.push({ x: f.x, y: f.y, w: f.w, h: f.h, tree });
  }
  return out;
}
function load() {
  let data = {};
  try { data = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* nothing kept, or not readable */ }
  for (const [from, to] of [[data.saved, saved], [data.now, now]]) {
    for (const [n, l] of Object.entries(from || {})) if (to === saved || Object.hasOwn(BUILT_IN, n) || Object.hasOwn(saved, n)) to[n] = clean(l);
  }
  was = data.was || {};
  if (data.look !== LOOK) { now = {}; was = {}; } // arranged for the timeline before it had a row for each layer
  if (LOCAL && !data.claudeFirst) delete now.Default; // arranged before the chat had its place there
  if (names().includes(data.name)) name = data.name;
  layout = now[name] || original(name);
}

// ---------- the tree ----------
const roots = () => [layout, ...layout.floats];
const leaves = (n) => (!n ? [] : n.tabs ? [n] : n.kids.flatMap(leaves));
const groups = () => roots().flatMap((r) => leaves(r.tree));
const groupOf = (id) => groups().find((g) => g.tabs.includes(id));
function parentOf(node) {
  const look = (n) => (!n || n.tabs ? null : n.kids.includes(node) ? n : n.kids.map(look).find(Boolean));
  return roots().map((r) => look(r.tree)).find(Boolean) || null;
}
const sizeOf = (n) => (n.px ? px(n.px) : fr(n.fr || 1));
function resize(n, size) { delete n.px; delete n.fr; return Object.assign(n, size); }
function replace(old, node) {
  const p = parentOf(old);
  if (p) p.kids[p.kids.indexOf(old)] = node;
  else for (const r of roots()) if (r.tree === old) r.tree = node;
}
/** Removes empty groups, and splits with one part left. */
function prune(n) {
  if (!n) return null;
  if (n.tabs) return n.tabs.length ? n : null;
  n.kids = n.kids.map(prune).filter(Boolean);
  if (n.kids.length > 1) return n;
  return n.kids[0] ? resize(n.kids[0], sizeOf(n)) : null;
}
function tidy() {
  for (const r of roots()) r.tree = prune(r.tree);
  layout.floats = layout.floats.filter((f) => f.tree);
}
function take(ids) {
  for (const g of groups()) {
    const at = g.tabs.indexOf(g.on);
    g.tabs = g.tabs.filter((id) => !ids.includes(id));
    if (!g.tabs.includes(g.on)) g.on = g.tabs[Math.min(at, g.tabs.length - 1)];
    if (!g.stack) continue;
    const some = g.open.length > 0;
    g.open = g.open.filter((id) => g.tabs.includes(id));
    if (some && !g.open.length && g.on) g.open = [g.on]; // the space doesn't stay empty
  }
}
const SIDES = { left: ["row", false], right: ["row", true], top: ["col", false], bottom: ["col", true] };
/** Puts a new group next to a node. Without sizes, the two share the node's space. */
function beside(node, fresh, side, sizes) {
  const [dir, after] = SIDES[side], p = parentOf(node);
  if (p?.dir === dir) {
    const s = sizeOf(node), half = s.px ? px(s.px / 2) : fr(s.fr / 2);
    if (sizes) resize(fresh, sizes[0]); else { resize(node, half); resize(fresh, half); }
    p.kids.splice(p.kids.indexOf(node) + (after ? 1 : 0), 0, fresh);
    return;
  }
  const s = split(dir, [], sizeOf(node));
  replace(node, s);
  resize(fresh, sizes?.[0] || fr(1));
  resize(node, sizes?.[1] || fr(1));
  s.kids = after ? [node, fresh] : [fresh, node];
}

// ---------- open and close ----------
function close(id) {
  const g = groupOf(id);
  if (!g) return;
  const p = parentOf(g), i = p?.kids.indexOf(g), next = p && (p.kids[i + 1] || p.kids[i - 1]);
  if (g.tabs.length > 1) was[id] = { with: g.tabs.filter((t) => t !== id), at: g.tabs.indexOf(id) };
  else if (next) was[id] = { near: leaves(next).flatMap((l) => l.tabs), side: Object.keys(SIDES).find((s) => SIDES[s][0] === p.dir && SIDES[s][1] === !p.kids[i + 1]), sizes: [sizeOf(g), sizeOf(next)] };
  else delete was[id];
  take([id]);
  changed();
}
/** A new group from (some of) the panels of another one. */
const partOf = (from, ids) => ({
  ...group([...ids], fr(1), ids.includes(from?.on) ? from.on : ids[0]),
  ...(from?.stack && ids.length > 1 && { stack: true, open: from.open.filter((id) => ids.includes(id)) }),
});
/** Shows a panel: in front if it is open, else where it was, else next to panels of its kind. */
function open(id) {
  let g = groupOf(id);
  if (!g) {
    const back = was[id] || {}, p = PANELS[id];
    g = (back.with && groups().find((o) => o.tabs.some((t) => back.with.includes(t)))) || null;
    const near = !g && back.near && biggest((n) => leaves(n).every((l) => l.tabs.every((t) => back.near.includes(t))));
    if (!g && !near && p.tool) g = groups().find((o) => o.tabs.some((t) => PANELS[t].tool)) || groupOf("props");
    if (g) g.tabs.splice(back.at ?? g.tabs.length, 0, id);
    else {
      g = group([id], fr(1));
      if (near) beside(near, g, back.side, back.sizes);
      else if (layout.tree) beside(layout.tree, g, p.side, [p.side === "left" ? left() : p.side === "right" ? right() : p.side === "bottom" ? px(TIMELINE) : fr(1), fr(1)]);
      else layout.tree = g;
    }
    max = null;
  }
  g.on = id;
  if (g.stack && !g.open.includes(id)) { // what was opened first closes when there is no room for one more
    const room = Math.max(1, Math.floor(((rects.get(g)?.h || 600) - g.tabs.length * BAR) / 150));
    g.open = [...g.open, id].slice(-room);
  }
  if (max && max !== g) max = null;
  focused = g;
  changed();
}
function biggest(test) {
  const look = (n) => (!n ? null : test(n) ? n : n.tabs ? null : n.kids.map(look).find(Boolean));
  return roots().map((r) => look(r.tree)).find(Boolean);
}
function floatOut(ids, x, y) {
  const r = rects.get(groupOf(ids[0])) || { w: 340, h: 400 };
  const w = Math.min(r.w, 460), h = Math.min(r.h + TOP, 460), g = partOf(groupOf(ids[0]), ids);
  take(ids);
  layout.floats.push({ x: x ?? r.x + 30, y: y ?? r.y + 30, w: Math.max(260, w), h: Math.max(200, h), tree: g });
  focused = g;
  changed();
}
function changed() {
  max = max && groups().includes(max) && max.tabs.length ? max : null;
  tidy();
  if (!groups().includes(focused)) focused = null;
  keep();
  render();
}
function use(n) {
  document.documentElement.classList.remove("colour-page");
  name = n;
  layout = now[n] || original(n);
  max = focused = null;
  changed();
}
function reset() {
  delete now[name];
  use(name);
}

// ---------- showing it ----------
const host = el("div", "docks");
function render() {
  if (!on) return;
  const back = document.activeElement?.dataset?.dockTab;
  host.replaceChildren();
  parts.clear();
  if (!layout.tree) host.append(el("p", "dock-none", "All panels are closed. Open one from the Window menu, or reset the workspace there."));
  layout.floats.forEach((f) => host.append(floatWindow(f)));
  for (const g of groups()) {
    const bar = el("div", "dock-bar"), strip = el("div", "dock-tabs"), more = el("button", "dock-more", "»"), frame = el("div", "dock-frame");
    strip.setAttribute("role", "tablist");
    more.title = "All panels in this group";
    more.setAttribute("aria-label", more.title);
    more.onclick = () => menu(more, g.tabs.map((id) => ({ label: nameOf(id), on: id === g.on, run: () => open(id) })));
    for (const id of g.tabs) strip.append(tabFor(g, id));
    bar.append(strip, more);
    bar.addEventListener("pointerdown", (e) => { if (!e.target.closest("button, .dock-tab")) dragPanels(e, g, [...g.tabs]); });
    bar.addEventListener("dblclick", (e) => { if (!isStacked(g) && !e.target.closest(".dock-x, .dock-menu, .dock-more, .dock-add")) maximize(g); });
    parts.set(g, { bar, strip, more, frame });
    host.append(bar, frame);
  }
  for (const r of roots()) dividers(r.tree);
  const front = place();
  if (back) host.querySelector(`[data-dock-tab="${back}"]`)?.focus();
  for (const b of $("rail").children) b.classList.toggle("on", front.has(b.dataset.tab));
  spaces();
}
/** The tabs of motion graphics that are open, beside the tab of the timeline; filled in app.js. */
export const compSlot = Object.assign(document.createElement("span"), { className: "comp-open" });
function tabFor(g, id) {
  const t = el("div", "dock-tab"), b = el("button", "dock-name", nameOf(id));
  b.dataset.dockTab = id;
  if (id === "stage" || id === "timeline") t.classList.add("comp-tab");
  b.setAttribute("role", "tab");
  b.onclick = () => {
    if (!isStacked(g)) { if (g.on !== id) open(id); return; }
    if (!g.open.includes(id)) return open(id);
    g.open = g.open.filter((o) => o !== id);
    changed();
  };
  const x = el("button", "dock-x", "×");
  x.title = "Close panel";
  x.setAttribute("aria-label", `Close ${PANELS[id].name}`);
  x.onclick = () => close(id);
  const m = el("button", "dock-menu", "≡");
  m.title = "Panel menu";
  m.setAttribute("aria-label", `${PANELS[id].name} panel menu`);
  m.onclick = () => panelMenu(m, g, id);
  t.append(x, b, m);
  if (id === "timeline") t.append(compSlot);
  if (id === "library") { // its own title, with this button, is hidden here
    const add = el("label", "dock-add", "+");
    add.htmlFor = "file";
    add.title = "Add a video";
    t.append(add);
  }
  t.addEventListener("pointerdown", (e) => { if (!e.target.closest(".dock-x, .dock-menu, .dock-add")) dragPanels(e, g, [id]); });
  t.addEventListener("contextmenu", (e) => { e.preventDefault(); panelMenu({ x: e.clientX, y: e.clientY }, g, id); });
  return t;
}
/** A stacked group that is too low for its names shows them as tabs until there is room again. */
const isStacked = (g) => !!g.stack && (rects.get(g)?.h ?? 0) - g.tabs.length * BAR >= 60;
const panelMenu = (at, g, id) => menu(at, [
  { label: "Close Panel", run: () => close(id) },
  { label: "Undock Panel", run: () => floatOut([id]) },
  { label: "Close Other Panels in Group", off: g.tabs.length < 2, run: () => { g.tabs.filter((t) => t !== id).forEach(close); } },
  null,
  { label: "Stacked Panel Group", on: !!g.stack, run: () => { if (g.stack) { delete g.stack; delete g.open; } else Object.assign(g, { stack: true, open: [g.on] }); changed(); } },
  { label: max === g ? "Restore Panel Group Size" : "Maximize Panel Group", key: "`", run: () => maximize(g) },
]);
function maximize(g) {
  max = max === g ? null : g;
  focused = g;
  render();
}

function area() {
  const y = $("rail").getBoundingClientRect().bottom + GAP;
  return { x: GAP, y, w: innerWidth - 2 * GAP, h: innerHeight - y - GAP };
}
function sizes(kids, total, min) {
  const fixed = kids.reduce((s, k) => s + (k.px || 0), 0), flex = kids.filter((k) => !k.px), shares = flex.reduce((s, k) => s + k.fr, 0);
  const room = flex.length ? Math.max(0, total - Math.min(min * flex.length, total)) : total;
  const shrink = fixed && (!flex.length || fixed > room) ? room / fixed : 1, rest = total - fixed * shrink;
  return kids.map((k) => (k.px ? k.px * shrink : (rest * k.fr) / shares));
}
function measure(n, r) {
  if (!n) return;
  rects.set(n, r);
  if (n.tabs) return;
  const row = n.dir === "row", all = sizes(n.kids, (row ? r.w : r.h) - GAP * (n.kids.length - 1), MIN[n.dir]);
  let at = row ? r.x : r.y;
  n.kids.forEach((k, i) => {
    measure(k, row ? { ...r, x: at, w: all[i] } : { ...r, y: at, h: all[i] });
    at += all[i] + GAP;
  });
}
const put = (node, { x, y, w, h }, z) => Object.assign(node.style, { left: `${x}px`, top: `${y}px`, width: `${Math.max(0, w)}px`, height: `${Math.max(0, h)}px`, zIndex: z });
let seams = []; // the strips between panels: { node, split, i, z }
const page = () => document.documentElement.classList.contains("colour-page"); // it lies over all panels
/** Puts everything where the layout says. Runs on every step of a resize, so it makes no new elements. */
function place() {
  if (!on) return null;
  if (page()) return new Set();
  const a = area();
  rects.clear();
  measure(layout.tree, a);
  layout.floats.forEach((f, i) => {
    f.w = Math.min(f.w, a.w);
    f.h = Math.min(f.h, a.h);
    f.x = Math.max(a.x, Math.min(f.x, a.x + a.w - f.w));
    f.y = Math.max(a.y, Math.min(f.y, a.y + a.h - f.h));
    measure(f.tree, { x: f.x + 1, y: f.y + TOP, w: f.w - 2, h: f.h - TOP - 1 });
    put(windows.get(f), f, 20 + 2 * i);
    windows.get(f).hidden = !!max;
  });
  if (max) rects.set(max, a);
  const shown = new Set();
  roots().forEach((r, i) => {
    const z = i ? 19 + 2 * i : 1;
    for (const g of leaves(r.tree)) {
      const { bar, strip, more, frame } = parts.get(g), q = rects.get(g), hide = max && max !== g;
      for (const n of [bar, frame]) n.hidden = hide;
      frame.classList.toggle("on", g === focused);
      if (hide) continue;
      const stacked = isStacked(g), seen = stacked ? g.tabs.filter((id) => g.open.includes(id)) : [g.on];
      const each = stacked ? (q.h - g.tabs.length * BAR) / Math.max(1, seen.length) : q.h - BAR;
      put(bar, stacked ? q : { ...q, h: BAR }, z);
      put(frame, q, z);
      bar.classList.toggle("stacked", stacked);
      let y = q.y;
      g.tabs.forEach((id, i) => {
        const tab = strip.children[i], up = seen.includes(id);
        tab.classList.toggle("on", up);
        tab.firstElementChild.nextElementSibling.setAttribute(stacked ? "aria-expanded" : "aria-selected", up);
        tab.style.marginBottom = stacked && up ? `${each}px` : "";
        if (stacked || !i) y += BAR;
        if (!up) return;
        put(PANELS[id].node, { ...q, y, h: each }, z);
        shown.add(id);
        if (stacked) y += each;
      });
      more.hidden = true;
      if (stacked) continue;
      more.hidden = strip.scrollWidth <= strip.clientWidth + 1;
      strip.scrollLeft = 0;
      if (!more.hidden) { const t = strip.querySelector(".on"); strip.scrollLeft = Math.max(0, t.offsetLeft + t.offsetWidth - strip.clientWidth); }
    }
  });
  for (const [id, p] of Object.entries(PANELS)) p.node.classList.toggle("shown", shown.has(id));
  for (const s of seams) {
    const q = rects.get(s.split.kids[s.i]), row = s.split.dir === "row";
    s.node.hidden = !!max;
    put(s.node, row ? { x: q.x + q.w - 2, y: q.y, w: GAP + 4, h: q.h } : { x: q.x, y: q.y + q.h - 2, w: q.w, h: GAP + 4 }, s.z);
  }
  return shown;
}
function dividers(tree) {
  if (tree === layout.tree) seams = [];
  const z = tree === layout.tree ? 2 : 20 + 2 * layout.floats.findIndex((f) => f.tree === tree) + 1;
  const walk = (n) => {
    if (!n || n.tabs) return;
    n.kids.slice(1).forEach((_, i) => {
      const node = el("div", `dock-seam ${n.dir}`);
      node.addEventListener("pointerdown", (e) => dragSeam(e, n, i));
      seams.push({ node, split: n, i, z });
      host.append(node);
    });
    n.kids.forEach(walk);
  };
  walk(tree);
}
const windows = new Map();
function floatWindow(f) {
  const w = el("div", "dock-window"), x = el("button", "dock-x", "×"), corner = el("i");
  windows.set(f, w);
  x.title = "Close window";
  x.setAttribute("aria-label", x.title);
  x.onclick = () => leaves(f.tree).flatMap((g) => g.tabs).forEach(close);
  w.append(x, corner);
  w.addEventListener("pointerdown", (e) => {
    if (e.button || e.target === x) return;
    const { x: x0, y: y0, w: w0, h: h0 } = f, size = e.target === corner;
    follow(e, (ev) => {
      const dx = ev.clientX - e.clientX, dy = ev.clientY - e.clientY;
      if (size) Object.assign(f, { w: Math.max(220, w0 + dx), h: Math.max(140, h0 + dy) });
      else Object.assign(f, { x: x0 + dx, y: y0 + dy });
      place();
    }, keep);
  });
  return w;
}

// ---------- dragging ----------
function follow(e, move, done, cancel = done) {
  e.preventDefault();
  const end = (fn) => (ev) => {
    if (ev.type === "keydown") { if (ev.key !== "Escape") return; ev.preventDefault(); ev.stopImmediatePropagation(); }
    off.abort();
    fn(ev);
  };
  const off = new AbortController(), o = { signal: off.signal, capture: true };
  addEventListener("pointermove", (ev) => { if (ev.pointerId === e.pointerId) move(ev); }, o);
  addEventListener("pointerup", end(done), o);
  addEventListener("pointercancel", end(cancel), o);
  addEventListener("blur", end(cancel), { signal: off.signal });
  addEventListener("keydown", end(cancel), o);
}
function dragSeam(e, n, i) {
  if (e.button) return;
  const side = n.dir === "row" ? "w" : "h", at = n.dir === "row" ? "clientX" : "clientY";
  const [a, b] = [n.kids[i], n.kids[i + 1]], a0 = rects.get(a)[side], both = a0 + rects.get(b)[side], min = Math.min(MIN[n.dir], both / 2);
  for (const k of n.kids) if (k.px) k.px = rects.get(k)[side]; // what is on the screen now, also when it was squeezed
  const shares = (a.fr || 0) + (b.fr || 0);
  document.body.classList.add("dock-moving", n.dir);
  follow(e, (ev) => {
    const size = Math.max(min, Math.min(both - min, a0 + ev[at] - e[at]));
    if (a.px) a.px = size;
    if (b.px) b.px = both - size;
    if (a.fr && b.fr) { a.fr = (shares * size) / both; b.fr = shares - a.fr; }
    place();
  }, () => { document.body.classList.remove("dock-moving", n.dir); keep(); });
}

const over = document.createElementNS("http://www.w3.org/2000/svg", "svg"), ghost = el("div", "dock-ghost");
over.setAttribute("class", "dock-over");
const inside = (e, r) => e.clientX >= r.x && e.clientX < r.x + r.w && e.clientY >= r.y && e.clientY < r.y + r.h;
/** Where the panels would land: { how, target, at } and the shapes to draw. */
function landing(e, from, ids) {
  const a = area();
  if (!inside(e, a)) return null;
  if (!layout.tree || leaves(layout.tree).every((g) => g.tabs.every((t) => ids.includes(t)))) return null;
  const f = [...layout.floats].reverse().find((w) => inside(e, w));
  if (!f) { // the edges of the whole window
    const x = e.clientX - a.x, y = e.clientY - a.y, t = 10;
    const how = x < t ? "left" : x > a.w - t ? "right" : y < 5 ? "top" : y > a.h - t ? "bottom" : null;
    const strip = { left: [a.x, a.y, 14, a.h], right: [a.x + a.w - 14, a.y, 14, a.h], top: [a.x, a.y, a.w, 14], bottom: [a.x, a.y + a.h - 14, a.w, 14] }[how];
    if (how) { const [l, u, w, h] = strip; return { how, target: layout.tree, shapes: [[`${l},${u} ${l + w},${u} ${l + w},${u + h} ${l},${u + h}`, "edge"]] }; }
  }
  const g = leaves((f || layout).tree).find((n) => inside(e, rects.get(n)));
  if (!g || (g === from && ids.length === g.tabs.length)) return null; // onto itself
  const { x, y, w, h } = rects.get(g);
  const tabs = [...parts.get(g).strip.children], places = tabs.map((t) => t.getBoundingClientRect()), poly = (l, t, r, b) => `${l},${t} ${r},${t} ${r},${b} ${l},${b}`;
  if (isStacked(g)) {
    const i = places.findIndex((r) => e.clientY >= r.top && e.clientY < r.bottom);
    if (i >= 0) {
      const after = e.clientY > places[i].top + BAR / 2, line = after ? places[i].bottom - 1 : places[i].top;
      return { how: "tab", target: g, at: i + after, shapes: [[poly(x, y, x + w, y + h), "on"], [poly(x, line, x + w, line + 3), "line"]] };
    }
  } else if (e.clientY < y + BAR) {
    const i = places.findIndex((r) => e.clientX < r.left + r.width / 2), line = Math.min(x + w - 3, i < 0 ? places.at(-1).right : Math.max(x, places[i].left));
    return { how: "tab", target: g, at: i < 0 ? tabs.length : i, shapes: [[poly(x, y, x + w, y + BAR), "on"], [poly(line, y, line + 3, y + BAR), "line"]] };
  }
  const X = [x, x + w / 3, x + (2 * w) / 3, x + w], Y = [y + BAR, y + BAR + (h - BAR) / 3, y + BAR + (2 * (h - BAR)) / 3, y + h];
  const u = (e.clientX - X[0]) / (X[3] - X[0]), v = (e.clientY - Y[0]) / (Y[3] - Y[0]), near = { left: u, right: 1 - u, top: v, bottom: 1 - v };
  const side = Object.keys(near).reduce((p, c) => (near[c] < near[p] ? c : p));
  const how = near[side] > 1 / 3 ? "tab" : side;
  if (how === "tab" && g === from) return null;
  const P = (i, j) => `${X[i]},${Y[j]}`;
  const zones = {
    left: `${P(0, 0)} ${P(1, 1)} ${P(1, 2)} ${P(0, 3)}`, right: `${P(3, 0)} ${P(2, 1)} ${P(2, 2)} ${P(3, 3)}`,
    top: `${P(0, 0)} ${P(3, 0)} ${P(2, 1)} ${P(1, 1)}`, bottom: `${P(0, 3)} ${P(3, 3)} ${P(2, 2)} ${P(1, 2)}`, tab: `${P(1, 1)} ${P(2, 1)} ${P(2, 2)} ${P(1, 2)}`,
  };
  return { how, target: g, at: g.tabs.length, shapes: Object.entries(zones).map(([k, s]) => [s, k === how ? "on" : ""]) };
}
function dragPanels(e, from, ids) {
  if (e.button) return;
  if (focused !== from) focus(from);
  if (max) return;
  let moving = false, to = null;
  const stop = () => {
    over.remove();
    ghost.remove();
    document.body.classList.remove("dock-moving", "grab");
    // the press that ends a drag must not also count as a click on a tab
    if (moving) { const eat = (ev) => { ev.preventDefault(); ev.stopPropagation(); }; addEventListener("click", eat, { capture: true, once: true }); setTimeout(() => removeEventListener("click", eat, true)); }
  };
  follow(e, (ev) => {
    if (!moving) {
      if (Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 6) return;
      moving = true;
      ghost.textContent = ids.map(nameOf).join(", ");
      document.body.append(over, ghost);
      document.body.classList.add("dock-moving", "grab");
    }
    ghost.style.transform = `translate(${ev.clientX + 12}px, ${ev.clientY + 14}px)`;
    to = ev.ctrlKey || ev.metaKey ? null : landing(ev, from, ids);
    over.replaceChildren(...(to?.shapes || []).map(([points, cls]) => {
      const s = document.createElementNS("http://www.w3.org/2000/svg", "polygon");
      s.setAttribute("points", points);
      s.setAttribute("class", cls);
      return s;
    }));
  }, (ev) => {
    stop();
    if (!moving) return;
    if (ev.ctrlKey || ev.metaKey) return floatOut(ids, ev.clientX - 40, ev.clientY - 8);
    if (to) drop(from, ids, to);
  }, stop);
}
function drop(from, ids, { how, target, at }) {
  const fresh = partOf(from, ids);
  if (how === "tab") {
    const before = target.tabs.slice(0, at).filter((id) => !ids.includes(id)).length, was = target.open;
    take(ids);
    target.tabs.splice(before, 0, ...ids);
    target.on = fresh.on;
    if (target.stack) target.open = from === target ? was : [...target.open, fresh.on].slice(-2);
    focused = target;
  } else {
    const whole = target === layout.tree && !target.tabs;
    take(ids);
    tidy(); // first, because this can change which node is the whole window
    beside(whole ? layout.tree : target, fresh, how, whole ? [px(how === "left" || how === "right" ? 300 : 220), fr(1)] : undefined);
    focused = fresh;
  }
  changed();
}
function focus(g) {
  const f = layout.floats.findIndex((w) => leaves(w.tree).includes(g));
  if (f >= 0) layout.floats.push(...layout.floats.splice(f, 1)); // to the front
  focused = g;
  place();
}

// ---------- menus ----------
let opened = null;
export function menu(at, items) {
  opened?.close();
  const box = el("div", "dock-list"), off = new AbortController(), from = at instanceof Element ? at : null;
  box.setAttribute("role", "menu");
  for (const it of items) {
    if (!it) { box.append(el("hr")); continue; }
    if (!it.run) { box.append(el("p", "", it.label)); continue; }
    const b = el("button", it.on ? "on" : "", it.label);
    b.setAttribute("role", "on" in it ? "menuitemcheckbox" : "menuitem");
    if ("on" in it) b.setAttribute("aria-checked", !!it.on);
    if (it.key) b.append(el("kbd", "", it.key));
    b.disabled = !!it.off;
    b.onclick = () => { shut(); it.run(); };
    box.append(b);
  }
  document.body.append(box);
  const r = from ? from.getBoundingClientRect() : { left: at.x, bottom: at.y, top: at.y };
  const h = box.offsetHeight, y = r.bottom + 2 + h > innerHeight ? Math.max(4, Math.min(r.top - h, innerHeight - h - 4)) : r.bottom + 2;
  Object.assign(box.style, { left: `${Math.max(4, Math.min(r.left, innerWidth - box.offsetWidth - 4))}px`, top: `${y}px` });
  const all = [...box.querySelectorAll("button:not(:disabled)")];
  all[0]?.focus({ preventScroll: true });
  const shut = () => { off.abort(); box.remove(); from?.setAttribute("aria-expanded", "false"); opened = null; };
  opened = { from, close: shut };
  from?.setAttribute("aria-expanded", "true");
  box.addEventListener("keydown", (e) => {
    e.stopPropagation(); // the editor's own shortcuts wait
    const i = all.indexOf(document.activeElement), to = { ArrowDown: all[(i + 1) % all.length], ArrowUp: all[(i - 1 + all.length) % all.length], Home: all[0], End: all.at(-1) }[e.key];
    if (to) { e.preventDefault(); to.focus(); }
    if (e.key === "Escape" || e.key === "Tab") { e.preventDefault(); shut(); from?.focus(); }
  });
  box.addEventListener("keyup", (e) => e.stopPropagation());
  addEventListener("pointerdown", (e) => { if (!box.contains(e.target) && !from?.contains(e.target)) shut(); }, { signal: off.signal, capture: true });
  addEventListener("resize", shut, { signal: off.signal });
}
export const toggleMenu = (b, items) => { if (opened?.from === b) opened.close(); else menu(b, items()); };

const same = () => JSON.stringify(layout) === JSON.stringify(original(name));
const spaceItems = () => [
  { label: `Reset “${name}” to Saved Layout`, off: same(), run: reset },
  { label: "Save Changes to this Workspace", off: same(), run: () => { saved[name] = copy(layout); keep(); render(); } },
  { label: "Save as New Workspace…", run: askName },
  ...(!saved[name] ? [] : BUILT_IN[name]
    ? [{ label: `Bring Back the Original “${name}”`, run: () => { delete saved[name]; reset(); } }]
    : [{ label: `Delete “${name}”`, run: () => { delete saved[name]; delete now[name]; use("Default"); } }]),
];
/** Open, and not behind another panel of its group. */
const inSight = (id) => { const g = groupOf(id); return !!g && (isStacked(g) ? g.open.includes(id) : g.on === id); };
const windowItems = () => [
  { label: "Workspace" },
  ...names().map((n) => ({ label: n, on: n === name, run: () => use(n) })),
  null,
  ...spaceItems(),
  null,
  { label: "Panels" },
  ...Object.keys(PANELS).sort((a, b) => PANELS[a].name.localeCompare(PANELS[b].name)).map((id) => ({ label: PANELS[id].name, on: !!groupOf(id), run: () => { document.documentElement.classList.remove("colour-page"); if (inSight(id)) close(id); else open(id); } })),
];

/** The workspace names at the right end of the tools. */
const bar = el("div", "spaces");
function spaces() {
  bar.replaceChildren(...names().map((n) => {
    const b = el("button", n === name ? "on" : "", n);
    b.setAttribute("aria-pressed", n === name);
    b.onclick = () => (n === name ? toggleMenu(b, spaceItems) : use(n));
    if (n === name) { b.append(el("span", "", "≡")); b.title = "Workspace menu"; }
    return b;
  }));
  const b = bar.querySelector(".on");
  bar.scrollLeft = b.offsetLeft - 20;
}

const ask = el("dialog");
ask.innerHTML = `<form method="dialog"><h2>New workspace</h2><label class="f">Name<input type="text" maxlength="30" required></label><div class="pair"><button class="btn primary">Save</button><button class="btn" type="button">Cancel</button></div></form>`;
function askName() {
  const [form, input] = [ask.querySelector("form"), ask.querySelector("input")];
  input.value = "";
  input.oninput = () => input.setCustomValidity(names().includes(input.value.trim()) ? "There is already a workspace with this name." : input.value.trim() ? "" : "Give it a name.");
  input.oninput();
  form.onsubmit = () => {
    const n = input.value.trim();
    saved[n] = copy(layout);
    now[n] = copy(layout);
    now[name] = layout;
    use(n);
  };
  ask.querySelector("[type=button]").onclick = () => ask.close();
  ask.showModal();
}

// ---------- start ----------
function sync() {
  const should = !phone.matches;
  if (should === on) return;
  on = should;
  document.documentElement.classList.toggle("ws", on);
  if (on) return render();
  opened?.close();
  host.replaceChildren();
  for (const { node } of Object.values(PANELS)) {
    node.classList.remove("shown");
    for (const k of ["left", "top", "width", "height", "zIndex"]) node.style[k] = "";
  }
  for (const b of $("rail").children) b.classList.toggle("on", b.dataset.tab === document.body.dataset.tab);
}
/** For the tools in the rail: brings that panel to the front, and opens it if it was closed. */
export function openPanel(id, showFolder) {
  if (!on) return;
  if (LOOKS.includes(id)) { open("presets"); showFolder(id); } else if (PANELS[id]) open(id);
}

/** After the Colour page. */
export const placePanels = () => { if (on) place(); };

export function startPanels() {
  findPanels();
  load();
  document.body.append(host, ask);
  $("rail").after(bar);
  $("windowBtn").onclick = () => toggleMenu($("windowBtn"), windowItems);
  addEventListener("resize", place);
  phone.addEventListener("change", sync);
  new MutationObserver(() => { const b = host.querySelector('[data-dock-tab="props"]'); if (b && b.textContent !== nameOf("props")) { b.textContent = nameOf("props"); place(); } }).observe($("props"), { childList: true });
  new MutationObserver(() => { for (const id of ["stage", "timeline"]) { const b = host.querySelector(`[data-dock-tab="${id}"]`); if (b) b.textContent = nameOf(id); } place(); }).observe($("stage"), { attributeFilter: ["data-name"] });
  let mouse = null;
  addEventListener("pointermove", (e) => { mouse = e; }, { passive: true });
  addEventListener("pointerdown", (e) => {
    const g = on && groups().find((o) => o.tabs.some((id) => PANELS[id].node.contains(e.target)));
    if (g && g !== focused) focus(g);
  }, true);
  addEventListener("keydown", (e) => { // ` makes the panel under the mouse as large as the window, and back
    if (!on || page() || e.key !== "`" || e.ctrlKey || e.metaKey || e.altKey || document.querySelector("dialog[open]") || e.target.matches("input:not([type=range],[type=checkbox],[type=color],[type=file]), textarea, select")) return;
    const g = max || (mouse && [...groups()].reverse().find((o) => inside(mouse, rects.get(o)))) || focused;
    if (g) { e.preventDefault(); maximize(g); }
  });
  sync();
}
