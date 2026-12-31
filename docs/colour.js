// The Colour page: a page of its own with the video, its nodes, the tools and the scopes, as in a colour grading program. grade.js does the colours,
// nodes.js says how the nodes are connected, nodeview.js draws them. On a phone it is a section under the video like the others.
import { GRADES, LOGS, SLICES, ZONES, SLIDERS, FINISH, balance, curve, grader, hueOf, isActive, luts, masked, matchTo, measure, outline, readCube, toCube, val } from "./grade.js?v=34";
import { KEYS, MODES, MOST, PENS, TYPES, WINDOWS, addBranch, addFirst, addKeyMixer, addOutside, addSerial, addSplit, remove, settle, wire } from "./nodes.js?v=34";
import { EFFECTS, FX_MOST, argOf } from "./gradefx.js?v=34";
import { nodeView } from "./nodeview.js?v=34";
import { place as scenery } from "./place.js?v=34";
import { uid } from "./core.js?v=34";

const LEFT = { wheels: "Wheels", bars: "Bars", log: "Log", zones: "Zones", mixer: "RGB mixer", detail: "Detail", camera: "Camera" };
const MIDDLE = { curves: "Curves", hue: "Hue curves", slices: "Colour slice", warper: "Warper", effects: "Effects", finish: "Finish", lut: "LUT" };
const MASKS = { window: "Windows", key: "Qualifier", person: "Person", tracker: "Tracker", mask: "Combine" };
const SHAPES = { circle: "Circle", box: "Box", gradient: "Gradient", pen: "Pen" }, JOINS = { add: "Add", subtract: "Take away", overlap: "Only the overlap" };
const DETAILS = ["midDetail", "sharpen", "blur", "denoise"];
const CURVES = { curve: ["All", "#e3e3e3"], curveR: ["Red", "#ff5c5c"], curveG: ["Green", "#4fd06a"], curveB: ["Blue", "#5c9dff"] };
const HUES = { hueHue: "Hue vs hue", hueSat: "Hue vs saturation", hueLum: "Hue vs brightness", lumSat: "Brightness vs saturation", satSat: "Saturation vs saturation" };
const RINGS = [0.3, 0.7]; // the warper has handles at these saturations, every 30 degrees
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const round = (v) => +v.toFixed(3);
const FINISHES = Object.keys(FINISH);

/** A ready or saved look as a grade that can be changed. */
export const gradeFrom = (id) => {
  const { nodes, name: _, kind: __, label: ___, ...rest } = structuredClone(GRADES[id].recipe || GRADES[id]);
  return { look: id, strength: 1, ...rest, nodes };
};
/** Where a window is at one moment: moved, turned and sized along with what was tracked, and with the zoom of the video. */
export function windowAt(w, { mediaId, src, zoom = 1, mid = [0.5, 0.5] }) {
  let { x, y } = w, k = zoom, turn = 0;
  const path = w.track?.[mediaId];
  if (path?.length) {
    let i = path.findIndex((p) => p[0] >= src);
    if (i < 0) i = path.length - 1;
    const b = path[i], a = path[Math.max(0, i - 1)], t = b[0] > a[0] ? clamp((src - a[0]) / (b[0] - a[0])) : 1, mix = (n, plain) => (a[n] ?? plain) + ((b[n] ?? plain) - (a[n] ?? plain)) * t;
    x = mix(1);
    y = mix(2);
    k *= mix(3, 1);
    turn = mix(4, 0);
  }
  return { ...w, x: mid[0] + (x - mid[0]) * zoom, y: mid[1] + (y - mid[1]) * zoom, w: w.w * k, h: w.h * k, rotate: (w.rotate || 0) + turn };
}

// Every round picture of colours is turned as on a vectorscope: red at the top left, yellow at the left, blue at the right.
const TURN = 103;
const spot = (hue, r) => { const a = ((hue + TURN) * Math.PI) / 180; return [Math.cos(a) * r, -Math.sin(a) * r]; };
const hueAt = (x, y) => ((Math.atan2(-y, x) * 180) / Math.PI - TURN + 720) % 360;
function disc(g, R, light, strong = 1) {
  const c = g.createConicGradient(((-TURN) * Math.PI) / 180, 0, 0);
  for (let i = 0; i <= 12; i++) c.addColorStop(i / 12, `hsl(${360 - i * 30} ${strong * 100}% ${light}%)`);
  g.fillStyle = c;
  g.beginPath();
  g.arc(0, 0, R, 0, 7);
  g.fill();
}

/**
 * h, what the editor offers: P() the project, change(fn, key), clip() the one at the playhead, moment() { mediaId, src, zoom }, media() used videos,
 * time() { t, total }, seek(t), thumb(clip) a small picture of it, leave() back to the editor, plain() the frame without a grade, frameAt(mediaId, src, width), input, choice, button, field, say, task, repaint, picture(), view, drag, saveLook(text), share, offered(looks), gone.
 */
export function colourPanel(box, h) {
  const el = (tag, cls, text) => { const o = document.createElement(tag); if (cls) o.className = cls; if (text != null) o.textContent = text; return o; };
  const ui = { node: "1", left: "wheels", mid: "curves", win: 0, curve: "curve", hue: "hueHue", slice: "skin", clip: false, scope: "wave", split: false, show: 0, picking: false, pen: null, still: null, wipe: false };
  let syncs = [], built = null, seen = null, seenAt = 0, kept = null; // kept: a copied grade
  const stills = []; // { id, name, canvas, grade }: they stay until the page is closed

  // ---------- the grade that is being changed ----------
  const BLANK = { strength: 1, nodes: [{ id: "1", from: "source" }] };
  const mine = () => ui.clip || !!h.clip()?.grade;
  const now = () => h.clip()?.grade || h.P().grade || null;
  const graph = () => { const g = now(); return wire(g?.nodes.length ? g : BLANK); };
  const node = () => { const o = graph().all.get(ui.node); return o && !o.type ? o : {}; };
  const mixer = () => { const o = graph().all.get(ui.node); return o?.type ? o : null; };
  const windows = () => node().windows || [];
  const win = () => windows()[ui.win];
  const mediaNow = () => h.moment()?.mediaId;
  /** fn gets the grade, and the picked node if it is not a mixer. */
  function edit(fn, key = "") {
    if (h.busy() || !h.clip()) return;
    h.change(() => {
      const g = structuredClone(now()) || structuredClone(BLANK);
      if (!g.nodes.length) g.nodes.push({});
      settle(g);
      const next = fn(g, g.nodes.find((o) => o.id === ui.node && !o.type) || g.nodes.find((o) => !o.type));
      if (typeof next === "string") ui.node = next;
      put(g);
    }, key && `colour${key}`);
  }
  function put(g) {
    const P = h.P(), { id } = h.clip();
    if (mine()) P.clips = P.clips.map((c) => { if (c.id !== id) return c; const { grade, ...rest } = c; return g ? { ...rest, grade: g } : rest; });
    else P.grade = g;
  }
  const pick = (id) => { ui.node = id; ui.win = 0; ui.show = 0; ui.picking = false; ui.pen = null; render(true); h.repaint(); };
  /** Change one setting of the node; what is back at its start is taken out again. */
  const set = (k, v, plain) => edit((g, o) => { if (v === plain || v == null) delete o[k]; else o[k] = v; }, `${ui.node}${k}`);
  const inside = (k, part, v, key = part) => edit((g, o) => { o[k] = { ...o[k], [part]: v }; if (!v) delete o[k][part]; if (!Object.keys(o[k]).length) delete o[k]; }, `${ui.node}${k}${key}`);

  // ---------- parts of the panel ----------
  const chips = (names, on, pick) => {
    const row = el("div", "chips");
    for (const [k, label] of Object.entries(names)) { const b = el("button", k === on ? "on" : "", label); b.setAttribute("aria-pressed", k === on); b.onclick = () => pick(k); row.append(b); }
    return row;
  };
  function slide(label, get, put, lo, hi, plain, step = (hi - lo) / 200) {
    const i = h.input("range", 0, (v) => put(round(+v)), { min: lo, max: hi, step }), f = h.field(label, i), out = el("output");
    f.classList.add("num");
    f.append(out);
    f.title = "Double-click to reset";
    f.ondblclick = (e) => { e.preventDefault(); put(plain); };
    syncs.push(() => { const v = get(); i.value = v; out.textContent = Math.abs(v) >= 10 ? Math.round(v) : +v.toFixed(2); });
    return f;
  }
  const slider = (k) => { const [label, lo, hi, plain] = SLIDERS[k]; return slide(label, () => val(node(), k), (v) => set(k, v, plain), lo, hi, plain); };
  const check = (label, get, put) => { const i = h.input("checkbox", "on", () => put(i.checked)); syncs.push(() => { i.checked = get(); }); return h.field(label, i, true); };
  function board(w, ht, cls, label) {
    const c = el("canvas", cls), k = 2;
    c.width = w * k;
    c.height = ht * k;
    c.style.aspectRatio = `${w} / ${ht}`;
    c.setAttribute("role", "img");
    c.setAttribute("aria-label", label);
    const g = c.getContext("2d");
    return { c, draw: (fn) => { g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, w, ht); fn(g); }, at: (e) => { const r = c.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * w, ((e.clientY - r.top) / r.height) * ht]; } };
  }
  const dot = (g, x, y, r, fill) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = fill; g.fill(); g.lineWidth = 1.5; g.strokeStyle = "#fff"; g.stroke(); };

  /** One colour wheel: the point in the disc gives the colour, the slider below it the brightness. */
  function wheel(label, get, put, extra) {
    const R = 50, S = 112, w = el("div", "wheel"), b = board(S, S, "", `${label}, colour`), head = el("div", "wheelhead", label), reset = el("button", "link", "Reset"), y = h.input("range", 0, (v) => put({ ...get(), y: round(+v) }), { min: -1, max: 1, step: 0.005 });
    const zero = [0, 120, 240], rgb = () => { const v = get(); return [v.r || 0, v.g || 0, v.b || 0]; };
    const point = () => { let x = 0, q = 0; rgb().forEach((v, i) => { const [a, c] = spot(zero[i], (2 / 3) * v); x += a; q += c; }); return [x, q]; };
    const move = (x, q) => { // keeps what all three have in common
      const far = Math.hypot(x, q), k = far > 1 ? 1 / far : 1, m = rgb().reduce((a, v) => a + v, 0) / 3, a = hueAt(x, q), len = Math.min(1, far);
      const next = zero.map((z) => round(clamp(m + len * Math.cos(((a - z) * Math.PI) / 180), -1, 1)));
      put({ ...get(), r: next[0], g: next[1], b: next[2] });
      return k;
    };
    b.c.tabIndex = 0;
    b.c.setAttribute("role", "application");
    b.c.onpointerdown = (e) => {
      if (e.button) return;
      e.preventDefault();
      b.c.focus({ preventScroll: true });
      const [x0, y0] = b.at(e), [px, py] = point();
      h.drag(e, (ev) => { const [x, q] = b.at(ev), slow = ev.shiftKey ? 0.25 : 0.5; move(px + ((x - x0) / R) * slow, py + ((q - y0) / R) * slow); }); // half speed: small moves matter here
    };
    b.c.onkeydown = (e) => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); const [x, q] = point(); move(x + d[0] * 0.01, q + d[1] * 0.01); } };
    b.c.ondblclick = reset.onclick = () => put(null);
    y.setAttribute("aria-label", `${label}, brightness`);
    head.append(reset);
    w.append(head, b.c, y, ...(extra ? [extra] : []));
    syncs.push(() => {
      const [x, q] = point();
      y.value = get().y || 0;
      reset.hidden = !Object.values(get()).some(Boolean);
      b.draw((g) => {
        g.translate(S / 2, S / 2);
        disc(g, R, 55, 0.85);
        g.fillStyle = "#1b1b1b";
        g.beginPath(); g.arc(0, 0, R - 5, 0, 7); g.fill();
        g.strokeStyle = "#444"; g.lineWidth = 1;
        g.beginPath(); g.moveTo(-R + 5, 0); g.lineTo(R - 5, 0); g.moveTo(0, -R + 5); g.lineTo(0, R - 5); g.stroke();
        dot(g, x * (R - 8), q * (R - 8), 5, "#777");
      });
    });
    return w;
  }
  const wheelOf = (label, k) => wheel(label, () => node()[k] || {}, (v) => set(k, v && Object.fromEntries(Object.entries(v).filter(([, n]) => n)), null));

  /** A line that is bent by its points. read/write: points in 0..1 across and up. */
  function lineEditor({ label, read, write, back, color = "#e3e3e3", round: closed = false, start }) {
    const W = 296, H = closed || start === "flat" ? 150 : 240, pad = 6, b = board(W, H, "line", label);
    const X = (x) => pad + x * (W - pad * 2), Y = (y) => H - pad - y * (H - pad * 2);
    const free = () => read() || (start === "flat" ? [] : [[0, 0], [1, 1]]);
    b.c.onpointerdown = (e) => {
      if (e.button) return;
      e.preventDefault();
      const [px, py] = b.at(e), pts = free().map((p) => [...p]), val = (x, y) => [round(clamp((x - pad) / (W - pad * 2))), round(clamp((H - pad - y) / (H - pad * 2)))];
      let i = pts.findIndex((p) => Math.hypot(X(p[0]) - px, Y(p[1]) - py) < 13);
      if (i < 0) {
        if (pts.length >= 16) return;
        pts.push(val(px, py));
        pts.sort((a, c) => a[0] - c[0]);
        i = pts.findIndex((p) => p[0] === val(px, py)[0]);
        write(pts);
      }
      h.drag(e, (ev) => {
        let [x, y] = val(...b.at(ev));
        const lo = i ? pts[i - 1][0] + 0.01 : 0, hi = i < pts.length - 1 ? pts[i + 1][0] - 0.01 : 1;
        if (start === "flat" && Math.abs(y - 0.5) < 0.02) y = 0.5; // the middle, where nothing changes, is a little sticky
        write(pts.with(i, [round(clamp(x, lo, Math.max(lo, hi))), y]));
      });
    };
    b.c.ondblclick = (e) => {
      const [px, py] = b.at(e), pts = free().filter((p) => Math.hypot(X(p[0]) - px, Y(p[1]) - py) >= 13);
      if (pts.length < free().length) write(pts.length < (start === "flat" ? 1 : 2) ? null : pts);
    };
    syncs.push(() => b.draw((g) => {
      g.fillStyle = "#161616";
      g.fillRect(0, 0, W, H);
      back?.(g, W, H, X, Y);
      g.strokeStyle = "#ffffff1f";
      g.lineWidth = 1;
      g.beginPath();
      for (let i = 1; i < 4; i++) { g.moveTo(X(i / 4), pad); g.lineTo(X(i / 4), H - pad); g.moveTo(pad, Y(i / 4)); g.lineTo(W - pad, Y(i / 4)); }
      g.stroke();
      const pts = free(), f = pts.length ? curve(pts, closed ? 1 : 0) : () => 0.5;
      g.strokeStyle = color;
      g.lineWidth = 2;
      g.beginPath();
      for (let i = 0; i <= 148; i++) g.lineTo(X(i / 148), Y(clamp(f(i / 148))));
      g.stroke();
      pts.forEach((p) => dot(g, X(p[0]), Y(p[1]), 4.5, "#1f6fd6"));
    }));
    return b.c;
  }
  const hint = (text) => el("p", "hint", text);

  // ---------- the tools ----------
  const build = {
    wheels() {
      const d = el("div", "wheels");
      d.append(wheelOf("Lift", "lift"), wheelOf("Gamma", "gamma"), wheelOf("Gain", "gain"), wheelOf("Offset", "offset"));
      return [d, ...["exposure", "temp", "tint", "contrast", "pivot", "saturation", "boost", "hue", "shadows", "highlights", "midDetail"].map(slider)];
    },
    bars: () => [["lift", "Lift"], ["gamma", "Gamma"], ["gain", "Gain"], ["offset", "Offset"]].flatMap(([k, name]) => [el("h3", "", name), ...[["y", "Brightness"], ["r", "Red"], ["g", "Green"], ["b", "Blue"]].map(([c, label]) => slide(label, () => node()[k]?.[c] || 0, (v) => inside(k, c, v), -1, 1, 0))]),
    log() {
      const d = el("div", "wheels");
      d.append(wheelOf("Shadow", "low"), wheelOf("Midtone", "mid"), wheelOf("Highlight", "high"));
      return [d, slider("lowRange"), slider("highRange"), hint("Each wheel only reaches its own part of the brightness.")];
    },
    zones() {
      const names = Object.fromEntries(ZONES.map((z) => [z, z[0].toUpperCase() + z.slice(1)])), z = (ui.zone ||= "shadow"), get = () => node().zones?.[z] || {};
      const put = (v) => edit((g, o) => { const all = { ...o.zones, [z]: v }; if (!v || !Object.keys(v).length) delete all[z]; if (Object.keys(all).length) o.zones = all; else delete o.zones; }, `${ui.node}zone${z}`);
      const one = (k, v, plain) => { const o = { ...get(), [k]: v }; if (v === plain) delete o[k]; put(o); };
      return [
        chips(names, z, (k) => { ui.zone = k; render(true); }),
        wheel(names[z], () => ({ ...get(), y: (get().exposure || 0) / 3 }), (v) => { if (!v) return put(null); const { y, ...o } = v; o.exposure = round((y || 0) * 3); put(Object.fromEntries(Object.entries(o).filter(([k, n]) => (k === "saturation" ? n !== 1 : n)))); }),
        slide("Exposure", () => get().exposure || 0, (v) => one("exposure", v, 0), -3, 3, 0), slide("Saturation", () => get().saturation ?? 1, (v) => one("saturation", v, 1), 0, 2, 1),
        hint("Six steps of brightness, each with its own exposure, as on the HDR palette. The video itself stays in normal range (SDR)."),
      ];
    },
    curves: () => [
      chips(Object.fromEntries(Object.entries(CURVES).map(([k, [name]]) => [k, name])), ui.curve, (k) => { ui.curve = k; render(true); }),
      lineEditor({ label: `Curve, ${CURVES[ui.curve][0]}`, read: () => node()[ui.curve], write: (p) => set(ui.curve, p, null), color: CURVES[ui.curve][1], back: histogram }),
      hint("Click to add a point, drag to move it, double-click to remove it."), h.button("Reset this curve", () => set(ui.curve, null), "btn block"),
    ],
    hue() {
      const k = ui.hue, isHue = k.startsWith("hue"), to = isHue ? 360 : 1;
      return [
        h.choice(HUES, k, (v) => { ui.hue = v; render(true); }),
        lineEditor({
          label: HUES[k], start: "flat", round: isHue, read: () => node()[k]?.map(([x, y]) => [x / to, (y + 1) / 2]), write: (p) => set(k, p?.map(([x, y]) => [round(x * to), round(y * 2 - 1)]), null),
          back: (g, W, H) => {
            const f = g.createLinearGradient(6, 0, W - 6, 0);
            for (let i = 0; i <= 12; i++) f.addColorStop(i / 12, isHue ? `hsl(${i * 30} 75% 45%)` : k === "lumSat" ? `hsl(0 0% ${i * 7}%)` : `hsl(210 ${i * 8}% 42%)`);
            g.globalAlpha = 0.55; g.fillStyle = f; g.fillRect(0, 0, W, H); g.globalAlpha = 1;
          },
        }),
        hint({ hueHue: "Up or down turns that colour into its neighbour.", hueSat: "Up makes that colour stronger, down takes it out.", hueLum: "Up makes that colour lighter, down darker.", lumSat: "Left is dark, right is bright. Down takes colour out there.", satSat: "Left is pale, right is strong colour." }[k]),
        h.button("Reset this curve", () => set(k, null), "btn block"),
      ];
    },
    warper() {
      const S = 296, R = 136, b = board(S, S, "line", "Colour warper"), home = RINGS.flatMap((sat) => Array.from({ length: 12 }, (_, i) => ({ hue: i * 30, sat })));
      const all = () => home.map((p) => node().warp?.find((w) => w.hue === p.hue && w.sat === p.sat) || { ...p, toHue: p.hue, toSat: p.sat });
      const extra = () => (node().warp || []).filter((w) => !home.some((p) => w.hue === p.hue && w.sat === p.sat)); // from pasted code
      const where = (p) => spot(p.toHue, p.toSat * R).map((v) => v + S / 2);
      const near = (e) => { const [x, y] = b.at(e), [far, p] = [...all(), ...extra()].map((q) => [Math.hypot(where(q)[0] - x, where(q)[1] - y), q]).sort((a, c) => a[0] - c[0])[0]; return far > 18 ? null : p; };
      const others = (list, p) => (list || []).filter((w) => w.hue !== p.hue || w.sat !== p.sat);
      b.c.ondblclick = (e) => { const p = near(e); if (p) edit((g, o) => { o.warp = others(o.warp, p); if (!o.warp.length) delete o.warp; }); };
      b.c.onpointerdown = (e) => {
        const p = !e.button && near(e);
        if (!p) return;
        e.preventDefault();
        h.drag(e, (ev) => { const [u, v] = b.at(ev), next = { hue: p.hue, sat: p.sat, toHue: Math.round(hueAt(u - S / 2, v - S / 2)), toSat: round(clamp(Math.hypot(u - S / 2, v - S / 2) / R)) }; edit((g, o) => { o.warp = [...others(o.warp, p), next]; }, `${ui.node}warp${p.hue}${p.sat}`); });
      };
      syncs.push(() => b.draw((g) => {
        g.save();
        g.translate(S / 2, S / 2);
        g.globalAlpha = 0.5;
        disc(g, R, 45);
        g.globalAlpha = 1;
        const f = g.createRadialGradient(0, 0, 0, 0, 0, R);
        f.addColorStop(0, "#777"); f.addColorStop(1, "#7770");
        g.fillStyle = f; g.beginPath(); g.arc(0, 0, R, 0, 7); g.fill();
        g.restore();
        const pts = all();
        g.strokeStyle = "#ffffff66"; g.lineWidth = 1;
        g.beginPath();
        RINGS.forEach((_, r) => { for (let i = 0; i < 12; i++) { const a = where(pts[r * 12 + i]), c = where(pts[r * 12 + ((i + 1) % 12)]), d = r ? where(pts[i]) : [S / 2, S / 2]; g.moveTo(...a); g.lineTo(...c); g.moveTo(...a); g.lineTo(...d); } });
        g.stroke();
        [...pts, ...extra()].forEach((p) => dot(g, ...where(p), 4.5, `hsl(${p.toHue} ${p.toSat * 100}% 50%)`));
      }));
      return [b.c, hint("Pull a point to another colour, or towards the middle for less of it. Double-click puts it back."), h.button("Reset the warper", () => set("warp", null), "btn block")];
    },
    mixer() {
      const plain = { r: [1, 0, 0], g: [0, 1, 0], b: [0, 0, 1] }, mono = !!node().mixer?.mono, grey = [0.2126, 0.7152, 0.0722], row = (k) => node().mixer?.[k] || (mono ? grey : plain[k]);
      const put = (k, i, v) => edit((g, o) => { o.mixer = { ...o.mixer, [k]: row(k).with(i, v) }; }, `${ui.node}mixer${k}${i}`);
      return [
        check("Black and white", () => !!node().mixer?.mono, (v) => set("mixer", v ? { mono: true } : null)),
        ...(mono ? ["r"] : ["r", "g", "b"]).flatMap((k) => [el("h3", "", mono ? "Brightness from" : { r: "Red output", g: "Green output", b: "Blue output" }[k]), ...["Red", "Green", "Blue"].map((name, i) => slide(name, () => row(k)[i], (v) => put(k, i, v), -2, 2, (mono ? grey : plain[k])[i]))]),
        h.button("Reset the mixer", () => set("mixer", null), "btn block"),
      ];
    },
    key() {
      const q = () => node().qualifier, put = (k, v) => edit((g, o) => { o.qualifier = { ...o.qualifier, [k]: v }; if (v == null) delete o.qualifier[k]; }, `${ui.node}key${k}`);
      const pick = h.button(ui.picking === true ? "Now click the colour in the video" : "Pick a colour in the video", () => { ui.picking = !ui.picking; render(true); }, "btn primary block");
      const range = (k, i, label) => slide(label, () => (q()?.[k] || [0, 1])[i], (v) => { const r = [...(q()?.[k] || [0, 1])]; r[i] = v; if (r[0] > r[1]) r[1 - i] = v; put(k, r[0] <= 0 && r[1] >= 1 ? null : r); }, 0, 1, i);
      if (!q()) return [pick, hint("Then this node only changes that range of colours, for example skin, sky or a shirt.")];
      const more = h.button(ui.picking === "more" ? "Now click what is missing" : "Add another spot", () => { ui.picking = ui.picking ? false : "more"; render(true); }, "btn block");
      return [
        pick, more,
        ...(q().hue ? [slide("Colour", () => q()?.hue?.[0] ?? 0, (v) => put("hue", [v]), 0, 360, q().hue[0], 1), slide("Width", () => q()?.width ?? 25, (v) => put("width", v), 3, 120, 25, 1)] : []),
        range("sat", 0, "Saturation from"), range("sat", 1, "Saturation to"), range("lum", 0, "Brightness from"), range("lum", 1, "Brightness to"),
        slide("Softness", () => q()?.soft ?? 0.15, (v) => put("soft", v), 0, 1, 0.15),
        slide("Clean the dark part", () => q()?.clean ?? 0, (v) => put("clean", v || null), 0, 1, 0), slide("Fill the bright part", () => q()?.fill ?? 0, (v) => put("fill", v || null), 0, 1, 0), slide("Blur the edge", () => q()?.blur ?? 0, (v) => put("blur", v || null), 0, 1, 0), slide("Shrink or grow", () => q()?.grow ?? 0, (v) => put("grow", v || null), -1, 1, 0),
        check("Everything except this", () => !!q()?.invert, (v) => put("invert", v || null)), maskCheck(),
        h.button("Remove the qualifier", () => set("qualifier", null), "btn block"),
      ];
    },
    window() {
      const w = win(), all = windows(), pens = all.filter((o) => o.shape === "pen").length;
      const change = (k, plain) => (v) => edit((g, o) => { const q = o.windows[ui.win]; if (v === plain) delete q[k]; else q[k] = v; if ("xy".includes(k)) delete q.track; }, `${ui.node}window${ui.win}${k}`);
      const add = (shape) => {
        if (all.length >= WINDOWS) return h.say(`A node can have ${WINDOWS} windows. Add another node for more.`);
        if (shape === "pen") { if (pens >= PENS) return h.say(`A node can have ${PENS} pen shapes.`); ui.pen = ui.pen ? null : []; render(true); showWindow(); return; }
        edit((g, o) => { o.windows = [...(o.windows || []), { shape, x: 0.5, y: 0.45, w: 0.6, h: 0.6, rotate: 0, soft: 0.3 }]; ui.win = o.windows.length - 1; });
      };
      const row = el("div", "pair shapes");
      for (const [k, label] of Object.entries(SHAPES)) { const b = h.button(`+ ${label}`, () => add(k)); b.classList.toggle("lit", k === "pen" && !!ui.pen); row.append(b); }
      if (ui.pen) return [row, hint("Click around the thing on the video to set points. Click the first point, or press Enter, to close the shape. Escape stops.")];
      if (!w) return [row, hint("A window limits the node to a part of the picture. Several windows can be added together or cut out of each other.")];
      const list = el("div", "winlist");
      all.forEach((o, i) => {
        const line = el("div", i === ui.win ? "on" : ""), b = el("button", "", `${i + 1}. ${SHAPES[o.shape]}${o.join && i ? ` (${JOINS[o.join].toLowerCase()})` : ""}${o.track ? ", tracked" : ""}`), x = el("button", "x", "×");
        b.onclick = () => { ui.win = i; render(true); };
        x.title = x.ariaLabel = `Delete window ${i + 1}`;
        x.onclick = () => { edit((g, q) => { q.windows.splice(i, 1); if (!q.windows.length) delete q.windows; }); ui.win = Math.max(0, Math.min(ui.win, windows().length - 1)); render(true); };
        line.append(b, x);
        list.append(line);
      });
      const pen = w.shape === "pen", size = (k, label) => slide(label, () => win()?.[k] ?? 0, change(k), 0.05, pen ? 3 : 2.5, pen ? 1 : 0.6);
      return [
        row, list,
        h.field("How it joins the others", h.choice(JOINS, w.join || "add", (v) => change("join", "add")(v))),
        ...(w.shape === "gradient" ? [] : [size("w", "Width"), size("h", "Height")]),
        slide("Turn", () => win()?.rotate ?? 0, change("rotate"), -180, 180, 0, 1), slide("Softness", () => win()?.soft ?? 0, change("soft"), 0, 1, pen ? 0.1 : 0.3), slide("Strength", () => win()?.opacity ?? 1, change("opacity", 1), 0, 1, 1),
        slide("Left to right", () => win()?.x ?? 0, change("x"), 0, 1, 0.5), slide("Up and down", () => win()?.y ?? 0, change("y"), 0, 1, 0.45),
        check("Outside instead of inside", () => !!win()?.invert, (v) => change("invert", false)(v)),
        ...(pen ? [check("Round shape", () => !!win()?.smooth, (v) => change("smooth", false)(v)), hint("Drag a point to move it. Click the line to add one, double-click a point to delete it, Alt-click makes it a corner or round.")] : [hint("Drag it on the video. The points on its edge change size, turn and softness.")]),
        maskCheck(),
      ];
    },
    person: () => [
      h.field("This node changes", h.choice({ "": "Everything", in: "Only the person", out: "Only the background" }, node().person || "", (v) => { set("person", v || null); if (v) h.person(); })),
      ...(node().person ? [maskCheck()] : []),
      hint("The AI finds the person in every frame by itself. It only knows people. For a car, a product or the sky use the qualifier, or a window with the tracker."),
    ],
    tracker() {
      const w = win(), track1 = w?.track?.[mediaNow()];
      if (!w || w.shape === "gradient") return [hint("First add a circle, a box or a pen shape in Windows, and put it on a face or an object with clear edges.")];
      return [
        h.button(track1 ? "Track again from here" : "Follow what is in the window", () => h.task(track), "btn primary block"),
        check("Also follow its size and turn", () => !ui.flatTrack, (v) => { ui.flatTrack = !v; }),
        ...(track1 ? [h.button("Stop following", () => edit((g, o) => { delete o.windows[ui.win].track; }), "btn block"), hint(`Tracked for ${(track1.at(-1)[0] - track1[0][0]).toFixed(1)} seconds.`)] : []),
        hint(`This is for window ${ui.win + 1}. It looks forwards and backwards through the clip. Dragging a tracked window moves its whole path.`),
      ];
    },
    mask() {
      const w = graph(), can = [...w.all.values()].filter((o) => o.id !== ui.node && (o.type === "key" || (!o.type && masked(o)))), names = [...w.all.keys()];
      const name = (o) => o.name || (o.type ? "Key mixer" : `Node ${names.indexOf(o.id) + 1}`);
      return [
        slide("Strength of this node", () => node().amount ?? 1, (v) => set("amount", v, 1), 0, 1, 1),
        h.field("Also use the mask of", h.choice({ "": can.length ? "No other node" : "No other node has a mask", ...Object.fromEntries(can.map((o) => [o.id, name(o)])) }, node().keyFrom || "", (v) => { let wrong; edit((g, o) => { if (v) { o.keyFrom = v; settle(g); wrong = !o.keyFrom; } else { delete o.keyFrom; delete o.keyFlip; } }); if (wrong) h.say("That node comes after this one, so its mask can't be used here."); })),
        ...(node().keyFrom ? [check("Everything except that mask", () => !!node().keyFlip, (v) => set("keyFlip", v || null))] : []),
        maskCheck(),
        hint("Window, qualifier, person and the mask of another node work together: the node changes only what is in all of them. To add masks to each other, use a key mixer: pull the blue points of the nodes to it, and its own blue point to the node that should use the result."),
      ];
    },
    detail: () => [...DETAILS.map(slider), hint("With a mask these only change that part, for example a soft background.")],
    camera: () => [
      h.field("Filmed in log", h.choice({ "": "No, normal video", ...Object.fromEntries(Object.entries(LOGS).map(([k, [label]]) => [k, label])) }, node().log || "", (v) => set("log", v || null))),
      hint("Turns flat, grey log video into normal colours. Use it on the first node, and grade in the nodes after it."),
      h.field("This node changes", h.choice({ "": "All of the colour", r: "Only red", g: "Only green", b: "Only blue", light: "Only the brightness", colour: "Only the colour, not the brightness" }, node().only || "", (v) => set("only", v || null))),
    ],
    slices() {
      const k = ui.slice, names = Object.fromEntries(Object.keys(SLICES).map((n) => [n, n[0].toUpperCase() + n.slice(1)])), one = (part) => (v) => edit((g, o) => {
        const all = { ...o.slices, [k]: { ...o.slices?.[k], [part]: v } };
        if (!v) delete all[k][part];
        if (!Object.keys(all[k]).length) delete all[k];
        if (Object.keys(all).length) o.slices = all; else delete o.slices;
      }, `${ui.node}slice${k}${part}`), get = (part) => () => node().slices?.[k]?.[part] || 0, row = chips(names, k, (v) => { ui.slice = v; render(true); });
      [...row.children].forEach((b, i) => { b.style.setProperty("--dot", `hsl(${Object.values(SLICES)[i]} 75% 55%)`); b.classList.add("dotted"); b.classList.toggle("used", !!node().slices?.[Object.keys(SLICES)[i]]); });
      return [row, slide("Hue", get("hue"), one("hue"), -1, 1, 0), slide("Saturation", get("sat"), one("sat"), -1, 1, 0), slide("Density", get("dense"), one("dense"), -1, 1, 0), hint("Density makes a colour deeper and darker, like on film."), h.button("Reset all colours", () => set("slices", null), "btn block")];
    },
    effects() {
      const list = node().fx || [], add = el("select");
      add.append(new Option("Add an effect", ""));
      for (const group of new Set(Object.values(EFFECTS).map((x) => x.group))) { const o = el("optgroup"); o.label = group; for (const [k, x] of Object.entries(EFFECTS)) if (x.group === group) o.append(new Option(x.label, k)); add.append(o); }
      add.setAttribute("aria-label", "Add an effect");
      add.disabled = list.length >= FX_MOST;
      add.onchange = () => { const type = add.value; if (type) edit((g, o) => { o.fx = [...(o.fx || []), { type }]; }); };
      const change = (i, fn, key = "") => edit((g, o) => { fn(o.fx, o.fx[i]); if (!o.fx.length) delete o.fx; }, key && `${ui.node}fx${i}${key}`);
      return [add, ...(list.length ? [] : [hint("Blur, glow, light rays, smooth skin, film and more. They only change what is in the mask of the node.")]), ...list.map((x, i) => {
        const { label, args } = EFFECTS[x.type], d = el("div", `fx${x.off ? " off" : ""}`), head = el("div", "fxhead"), small = (text, title, run, off) => { const b = el("button", "x", text); b.title = b.ariaLabel = `${title}: ${label}`; b.disabled = !!off; b.onclick = run; return b; };
        head.append(small(x.off ? "○" : "●", x.off ? "Switch on" : "Switch off", () => change(i, (all, o) => { if (o.off) delete o.off; else o.off = true; })), el("b", "", label), small("↑", "Earlier", () => change(i, (all) => all.splice(i - 1, 0, ...all.splice(i, 1))), !i), small("×", "Remove", () => change(i, (all) => all.splice(i, 1))));
        d.append(head, ...Object.entries(args).map(([k, a]) => {
          const get = () => { const o = node().fx?.[i]; return o?.type === x.type ? argOf(o, k) : argOf({ type: x.type }, k); };
          if (typeof a[1] === "string") { const c = h.input("color", get(), (v) => change(i, (all, o) => { o[k] = v; }, k)); syncs.push(() => { c.value = get(); }); return h.field(a[0], c, true); }
          return slide(a[0], get, (v) => change(i, (all, o) => { if (v === a[3]) delete o[k]; else o[k] = v; }, k), a[1], a[2], a[3], a[4] || (a[2] - a[1] > 100 ? 1 : (a[2] - a[1]) / 200));
        }));
        return d;
      })];
    },
    finish: () => [...FINISHES.map((k) => { const [label, lo, hi, plain] = FINISH[k]; return slide(label, () => now()?.[k] || 0, (v) => edit((g) => { if (v) g[k] = v; else delete g[k]; }, k), lo, hi, plain); }), hint("These come after all nodes.")],
    lut() {
      const open = el("label", "btn block", "Open a LUT (.cube)"), file = h.input("file", "", () => h.task(async () => {
        const f = file.files[0], id = uid();
        luts.set(id, readCube(await f.text(), f.name));
        h.free();
        edit((g, o) => { o.lut = id; });
      }), { accept: ".cube", className: "sr" });
      open.append(file);
      const lut = luts.get(node().lut);
      return [open, ...(lut ? [hint(`${lut.name} is on this node.`), slide("Strength", () => node().lutMix ?? 1, (v) => set("lutMix", v, 1), 0, 1, 1), h.button("Remove the LUT", () => edit((g, o) => { delete o.lut; delete o.lutMix; }), "btn block")] : []),
        hint("LUTs you open stay until you close the page, and are not kept in saved looks."),
        el("h3", "", "Take this grade with you"), h.button("Download it as a LUT (.cube)", download, "btn block"), hint("Works in After Effects (Apply Color LUT), DaVinci Resolve and Premiere.")];
    },
  };
  const maskCheck = () => h.field("Show the mask", h.choice({ 0: "No", 1: "On grey", 2: "Black and white" }, ui.show, (v) => { ui.show = +v; render(true); h.repaint(); }));

  function download() {
    const g = now();
    if (!isActive(g)) return h.say("There is no grade to download yet.");
    const name = GRADES[g.look]?.label || "My grade", { text, left } = toCube(g, name), a = el("a"), url = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
    a.href = url;
    a.download = `${name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-")}.cube`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    h.say(left.length ? `LUT saved. A LUT can only hold colours, so this was left out: ${left.join(", ")}.` : "LUT saved.");
  }

  // ---------- automatic ----------
  /** A measured correction in front of the other nodes, in place of the one made before. */
  const first = (auto, name) => edit((g, o) => {
    const old = g.nodes.find((q) => q.auto), plain = g.nodes.length === 1 && Object.keys(o).every((k) => ["id", "from", "at"].includes(k)) && o, id = old || plain ? null : addFirst(g), to = old || plain || g.nodes.find((q) => q.id === id);
    for (const k of Object.keys(to)) if (!["id", "from", "at"].includes(k)) delete to[k];
    Object.assign(to, auto, { name, auto: true });
  });
  const drawn = (G, img, g, more) => G.draw(img, g, { person: h.mask(img, g), place: (w) => windowAt(w, h.moment()), ...more });
  /** The frame on screen with its grade, without the match made before. */
  const graded = () => {
    const g = now(), img = h.plain(), G = isActive(g) && grader("video");
    if (!G) return img;
    const own = settle(structuredClone({ ...g, grain: 0 }));
    for (const o of own.nodes.filter((q) => q.match)) remove(own, o.id);
    return drawn(G, img, own);
  };
  /** A match comes after everything else, because the finished pictures have to look alike. */
  const matched = (own, wanted) => edit((g) => { for (const o of g.nodes.filter((q) => q.match)) remove(g, o.id); addSerial(g, g.out, { ...matchTo(own, wanted), name: "Match", match: true }); });
  async function matchClip(id) {
    const P = h.P(), c = P.clips.find((o) => o.id === id), img = await h.frameAt(c.mediaId, (c.s + c.e) / 2, 320), g = c.grade || P.grade, G = isActive(g) && grader();
    const wanted = measure(G ? G.draw(img, { ...g, grain: 0 }) : img);
    await h.back();
    const own = measure(graded());
    h.free();
    ui.clip = true;
    matched(own, wanted);
    return "The colours follow the other clip now.";
  }
  async function matchPicture(file) {
    const img = await createImageBitmap(file).catch(() => { throw new Error("Couldn't open that picture. Try a PNG or JPG."); });
    h.free();
    matched(measure(graded()), measure(img));
    return "The colours follow the picture now. Lower the strength if it is too much.";
  }

  /** Follow what is in the window through the clip, by looking for the same small picture near its last place. */
  async function track() {
    const clip = h.clip(), { mediaId, src } = h.moment(), w = win(), at = windowAt(w, { mediaId, src }), step = 0.1, wide = 200, id = ui.node, index = ui.win, turns = !ui.flatTrack;
    const [reachX, reachY] = w.shape === "pen" ? [0, 1].map((i) => Math.max(...w.points.map((p) => Math.abs(p[i]))) * 2) : [1, 1];
    const grey = async (t) => {
      const c = await h.frameAt(mediaId, t, wide), { data } = c.getContext("2d").getImageData(0, 0, c.width, c.height), out = new Float32Array(c.width * c.height);
      for (let i = 0; i < out.length; i++) out[i] = data[i * 4] * 0.3 + data[i * 4 + 1] * 0.59 + data[i * 4 + 2] * 0.11;
      return { d: out, W: c.width, H: c.height };
    };
    const base = await grey(src), side = Math.min(base.W, base.H), rx = Math.round(clamp(at.w * reachX * side * 0.4, 6, 30)), ry = Math.round(clamp(at.h * reachY * side * 0.4, 6, 30)), every = Math.max(1, Math.round(Math.max(rx, ry) / 9)), reach = Math.round(side * 0.09) + 3;
    const cut = (f, x, y, k = 1, turn = 0) => { // without its brightness, so that a change of light doesn't matter
      const out = [], c = Math.cos((turn * Math.PI) / 180) * k, s = Math.sin((turn * Math.PI) / 180) * k;
      let sum = 0;
      for (let j = -ry; j <= ry; j += every) for (let i = -rx; i <= rx; i += every) {
        const u = clamp(x + i * c - j * s, 0, f.W - 1.001), v = clamp(y + i * s + j * c, 0, f.H - 1.001), a = u | 0, b = v | 0, p = u - a, q = v - b, n = b * f.W + a;
        const g = (f.d[n] * (1 - p) + f.d[n + 1] * p) * (1 - q) + (f.d[n + f.W] * (1 - p) + f.d[n + f.W + 1] * p) * q;
        out.push(g);
        sum += g;
      }
      return out.map((g) => g - sum / out.length);
    };
    const x0 = Math.round(at.x * base.W), y0 = Math.round(at.y * base.H), path = [[round(src), at.x, at.y, 1, 0]], length = clip.e - clip.s;
    if (length > 90) throw new Error("This clip is too long to follow. Split it, 90 seconds is the most.");
    let done = 0, lost = false;
    for (const dir of [1, -1]) {
      let look = cut(base, x0, y0), x = x0, y = y0, vx = 0, vy = 0, size = 1, turn = 0;
      const same = Math.sqrt(look.reduce((a, v) => a + v * v, 0) / look.length);
      if (same < 3) throw new Error("There is nothing clear to follow in the window. Put it on something with edges, like a face.");
      for (let t = src + dir * step; t > clip.s && t < clip.e - 0.03; t += dir * step) {
        const f = await grey(t), cx = Math.round(x + vx), cy = Math.round(y + vy);
        let best = Infinity, bx = x, by = y;
        const miss = (p) => p.reduce((sum, v, n) => sum + (v - look[n]) ** 2, 0) / p.length;
        const test = (i, j) => { if (i < 0 || j < 0 || i >= f.W || j >= f.H) return; const e = miss(cut(f, i, j, size, turn)); if (e < best) { best = e; bx = i; by = j; } };
        for (let j = -reach; j <= reach; j += 3) for (let i = -reach; i <= reach; i += 3) test(cx + i, cy + j);
        const mx = bx, my = by;
        for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) test(mx + i, my + j);
        if (turns) { // only a clear gain counts, so that noise doesn't make it grow or turn
          let bs = size, bt = turn, gain = best * 0.96;
          for (const [s, r] of [[1.02, 0], [0.98, 0], [1.05, 0], [0.95, 0], [1, 2], [1, -2], [1, 5], [1, -5]]) { const e = miss(cut(f, bx, by, size * s, turn + r)); if (e < gain) { gain = e; bs = clamp(size * s, 0.2, 5); bt = turn + r; } }
          if (gain < best * 0.96) { best = gain; size = bs; turn = bt; }
        }
        if (Math.sqrt(best) > same * 1.05) { lost = true; break; }
        vx = (bx - x) * 0.6; vy = (by - y) * 0.6;
        x = bx; y = by;
        const fresh = cut(f, x, y, size, turn);
        look = look.map((v, n) => v * 0.9 + fresh[n] * 0.1);
        path.push([round(t), round(x / f.W), round(y / f.H), round(size), round(turn)]);
        done += step;
        h.say("Following it through the clip", { value: Math.min(1, done / length) });
      }
    }
    path.sort((a, b) => a[0] - b[0]);
    await h.back();
    h.free();
    edit((g) => { // sizes and turns are counted from the window as it was drawn
      const q = g.nodes.find((o) => o.id === id).windows[index], old = w.track?.[mediaId] ? [at.w / w.w, at.rotate - (w.rotate || 0)] : [1, 0];
      q.track = { ...q.track, [mediaId]: path.map(([t, x, y, s, r]) => [t, x, y, round(s * old[0]), round(r + old[1])]) };
    });
    return lost ? "The window follows it, but it was lost in a part of the clip. It stays in its last place there." : "The window follows it now. Press play to check.";
  }

  // ---------- scopes ----------
  const scope = board(296, 104, "scope", "Scope"); // drawn at the same shape on the page
  function histogram(g, W, H) {
    if (!seen) return;
    const bins = new Float32Array(74), d = seen.data;
    for (let i = 0; i < d.length; i += 4) bins[Math.min(73, ((d[i] * 0.2126 + d[i + 1] * 0.7152 + d[i + 2] * 0.0722) / 256) * 74 | 0)]++;
    const top = [...bins].sort((a, b) => b - a)[2] || 1;
    g.fillStyle = "#ffffff1c";
    bins.forEach((v, i) => { const t = Math.min(1, v / top) * H * 0.85; g.fillRect((i / 74) * W, H - t, W / 74 - 0.5, t); });
  }
  function drawScope() {
    if (ui.scope === "off") return;
    scope.draw((g) => {
      const W = 296, H = 104;
      g.fillStyle = "#101010";
      g.fillRect(0, 0, W, H);
      if (!seen) return;
      const { data, width, height } = seen;
      if (ui.scope === "histogram") {
        g.globalCompositeOperation = "lighter";
        ["#c03434", "#2f9e45", "#3568d4"].forEach((color, j) => {
          const bins = new Float32Array(148);
          for (let i = j; i < data.length; i += 4) bins[(data[i] / 256) * 148 | 0]++;
          const top = [...bins].sort((a, b) => b - a)[3] || 1;
          g.fillStyle = color;
          bins.forEach((v, i) => { const t = Math.min(1, v / top) * (H - 6); g.fillRect(i * 2, H - t, 2, t); });
        });
        return;
      }
      const w = W * 2, ht = H * 2, img = new ImageData(w, ht), o = img.data;
      const add = (x, y, r, gr, b) => { if (x < 0 || y < 0 || x >= w || y >= ht) return; const i = ((y | 0) * w + (x | 0)) * 4; o[i] += r; o[i + 1] += gr; o[i + 2] += b; o[i + 3] = 255; };
      const line = (v) => ht - 7 - (v / 255) * (ht - 14);
      for (let y = 0, i = 0; y < height; y++) for (let x = 0; x < width; x++, i += 4) {
        const r = data[i], gr = data[i + 1], b = data[i + 2];
        if (ui.scope === "wave") {
          const at = (x / width) * w;
          for (let k = 0; k < w / width; k++) { add(at + k, line(r), 70, 14, 14); add(at + k, line(gr), 14, 60, 18); add(at + k, line(b), 18, 26, 80); }
        } else if (ui.scope === "parade") {
          const at = (x / width) * (w / 3 - 8) + 4;
          for (let k = 0; k < w / 3 / width; k++) { add(at + k, line(r), 95, 22, 22); add(at + k + w / 3, line(gr), 20, 85, 28); add(at + k + (w / 3) * 2, line(b), 28, 42, 110); }
        } else {
          const L = 0.2126 * r + 0.7152 * gr + 0.0722 * b;
          add(w / 2 + ((b - L) / 255 / 1.8556) * ht * 1.05, ht / 2 - ((r - L) / 255 / 1.5748) * ht * 1.05, 40 + r / 4, 40 + gr / 4, 40 + b / 4);
        }
      }
      const c = document.createElement("canvas");
      c.width = w;
      c.height = ht;
      c.getContext("2d").putImageData(img, 0, 0);
      g.strokeStyle = "#ffffff2e";
      g.lineWidth = 1;
      if (ui.scope === "vector") {
        g.beginPath(); g.arc(W / 2, H / 2, H / 2 - 3, 0, 7); g.stroke();
        for (const [hue, name] of [[0, "R"], [60, "Y"], [120, "G"], [180, "C"], [240, "B"], [300, "M"]]) { const [x, y] = spot(hue, H / 2 - 11); g.fillStyle = `hsl(${hue} 80% 65%)`; g.font = "600 9px sans-serif"; g.textAlign = "center"; g.fillText(name, W / 2 + x, H / 2 + y + 3); }
        const [x, y] = spot(20, H / 2 - 3); // where skin of every tone lies
        g.strokeStyle = "#ffcfa8aa"; g.beginPath(); g.moveTo(W / 2, H / 2); g.lineTo(W / 2 + x, H / 2 + y); g.stroke();
      } else { g.beginPath(); for (let i = 0; i <= 4; i++) { const y = 3.5 + ((H - 7) * i) / 4; g.moveTo(0, y); g.lineTo(W, y); } g.stroke(); }
      g.globalCompositeOperation = "lighter";
      g.drawImage(c, 0, 0, W, H);
    });
  }
  const eye = document.createElement("canvas"), eyeCtx = eye.getContext("2d", { willReadFrequently: true });
  /** The editor calls this with every new picture of the preview. */
  function see(picture, playing) {
    if (!open() || (playing && performance.now() - seenAt < 150)) return;
    seenAt = performance.now();
    const k = 256 / Math.max(picture.width, picture.height);
    eye.width = Math.round(picture.width * k);
    eye.height = Math.round(picture.height * k);
    eyeCtx.drawImage(picture, 0, 0, eye.width, eye.height);
    seen = eyeCtx.getImageData(0, 0, eye.width, eye.height);
    drawScope();
    if (ui.mid === "curves" && !playing) syncs.forEach((f) => f());
    showWindow(playing);
  }

  // ---------- on the preview ----------
  const html = document.documentElement, open = () => box.getClientRects().length > 0, page = () => html.classList.contains("ws") && html.classList.contains("colour-page");
  const svg = (tag, attrs) => { const o = document.createElementNS("http://www.w3.org/2000/svg", tag); for (const [k, v] of Object.entries(attrs)) o.setAttribute(k, v); return o; };
  const frame = svg("svg", { id: "gradeWindow" });
  frame.setAttribute("hidden", "");
  h.view.after(frame);
  const editing = () => open() && !h.exporting() && ["window", "tracker"].includes(ui.mid);
  /** Where a window is on the page: its middle, the length of one short side, and how much larger than drawn it is there. */
  function spotOf(w) {
    const p = h.picture(), side = Math.min(p.w, p.h), at = windowAt(w, h.moment());
    return { p, side, at, cx: p.left + at.x * p.w, cy: p.top + at.y * p.h, a: (at.rotate * Math.PI) / 180, k: at.w / w.w };
  }
  /** A point of the page seen from the window: from its middle, along its own sides, in short sides. */
  const local = ({ cx, cy, a, side }, e) => { const x = (e.clientX - cx) / side, y = (e.clientY - cy) / side; return [x * Math.cos(a) + y * Math.sin(a), y * Math.cos(a) - x * Math.sin(a)]; };
  const penPath = (w, sx, sy) => `${outline(w).map(([a, b, c, d], i) => `${i ? "" : `M${a[0] * sx} ${a[1] * sy}`}C${b[0] * sx} ${b[1] * sy} ${c[0] * sx} ${c[1] * sy} ${d[0] * sx} ${d[1] * sy}`).join("")}Z`;
  const reachOf = (w) => (w.shape === "pen" ? [0, 1].map((i) => Math.max(0.02, ...w.points.map((q) => Math.abs(q[i])))) : [0.5, 0.5]);
  function showWindow(playing = false) {
    const on = editing() && !playing && h.moment() && (ui.pen || windows().length);
    frame.toggleAttribute("hidden", !on);
    if (!on) return;
    const s = h.view.parentElement.getBoundingClientRect(), parts = [];
    windows().forEach((w, i) => {
      const o = spotOf(w), { at, side } = o, W = (at.w * side) / 2, H = (at.h * side) / 2, mineNow = i === ui.win && !ui.pen, soft = w.soft || 0;
      const g = svg("g", { transform: `translate(${o.cx - s.left} ${o.cy - s.top}) rotate(${at.rotate})`, class: `${mineNow ? "on" : ""} ${w.join || ""}` }), add = (tag, attrs) => g.append(svg(tag, attrs));
      const handle = (x, y, kind, extra = "") => add("circle", { cx: x, cy: y, r: 5.5, "data-grip": kind, class: extra });
      const far = Math.hypot(o.p.w, o.p.h);
      if (w.shape === "circle") { add("ellipse", { rx: W, ry: H }); if (mineNow && soft) for (const q of [1 + soft * 0.5, 1 - soft * 0.5]) add("ellipse", { rx: W * q, ry: H * q, class: "soft" }); }
      else if (w.shape === "box") { add("rect", { x: -W, y: -H, width: W * 2, height: H * 2 }); if (mineNow && soft) add("rect", { x: -W - soft * side * 0.25, y: -H - soft * side * 0.25, width: W * 2 + soft * side * 0.5, height: H * 2 + soft * side * 0.5, class: "soft" }); }
      else if (w.shape === "gradient") { add("line", { x1: -far, x2: far }); if (mineNow) for (const q of [-1, 1]) add("line", { x1: -far, x2: far, y1: q * soft * side * 0.5, y2: q * soft * side * 0.5, class: "soft" }); add("path", { d: "M0 0V-26M-5 -20L0 -27L5 -20" }); }
      else { const d = penPath(w, at.w * side, at.h * side); add("path", { d }); if (mineNow) add("path", { d, class: "line", "data-grip": "line" }); }
      if (mineNow) {
        const [rx, ry] = reachOf(w).map((v, j) => v * (j ? at.h : at.w) * side);
        if (w.shape === "gradient") { handle(70, 0, "turn"); handle(0, soft * side * 0.5, "soft", "s"); } else {
          add("line", { y1: -ry, y2: -ry - 24, class: "stem" });
          handle(0, -ry - 24, "turn", "t");
          handle(rx, ry, "both");
          if (w.shape === "pen") w.points.forEach(([x, y, corner], n) => add("rect", { x: x * at.w * side - 4.5, y: y * at.h * side - 4.5, width: 9, height: 9, rx: corner || !w.smooth ? 0 : 4.5, "data-grip": "point", "data-n": n })); else { handle(rx, 0, "w"); handle(0, ry, "h"); handle(w.shape === "circle" ? -W * (1 + soft * 0.5) : -W - soft * side * 0.25, 0, "soft", "s"); }
        }
      }
      parts.push(g);
    });
    if (ui.pen?.length) {
      const p = h.picture(), pts = ui.pen.map(([x, y]) => [p.left - s.left + x * p.w, p.top - s.top + y * p.h]), g = svg("g", { class: "on" });
      g.append(svg("polyline", { points: pts.map((q) => q.join()).join(" ") }), ...pts.map(([x, y], i) => svg("rect", { x: x - 5, y: y - 5, width: 10, height: 10, class: i ? "" : "first" })));
      parts.push(g);
    }
    frame.replaceChildren(...parts);
  }
  const changeWindow = (fn, key) => edit((g, o) => { fn(o.windows[ui.win]); }, `${ui.node}grip${ui.win}${key}`);
  frame.addEventListener("pointerdown", (e) => {
    const grip = e.target.dataset?.grip, w = win();
    if (e.button || !grip || !w || h.busy()) return;
    e.preventDefault();
    e.stopPropagation();
    const o = spotOf(w), [x0, y0] = local(o, e), n = +e.target.dataset.n, [rx, ry] = reachOf(w), tall = o.at.h / w.h;
    if (grip === "line") { // a new point where the line was clicked
      let best = [Infinity, 0];
      outline(w).forEach(([a, b, c, d], i) => { for (let t = 0; t <= 1; t += 0.05) { const u = 1 - t, q = [0, 1].map((j) => u ** 3 * a[j] + 3 * u * u * t * b[j] + 3 * u * t * t * c[j] + t ** 3 * d[j]), far = Math.hypot(q[0] * o.at.w - x0, q[1] * o.at.h - y0); if (far < best[0]) best = [far, i]; } });
      if (w.points.length < 40) changeWindow((q) => q.points.splice(best[1] + 1, 0, [round(x0 / o.at.w), round(y0 / o.at.h)]), "add");
      return;
    }
    if (grip === "point" && e.altKey) return changeWindow((q) => { q.smooth ||= (q.points.forEach((v) => { v[2] = 1; }), true); q.points[n] = q.points[n][2] ? q.points[n].slice(0, 2) : [...q.points[n].slice(0, 2), 1]; }, "corner");
    h.drag(e, (ev) => {
      const [x, y] = local(o, ev), lim = (v) => round(clamp(v, 0.05, w.shape === "pen" ? 3 : 2.5));
      changeWindow((q) => {
        if (grip === "w") q.w = lim(Math.abs(x) / rx / o.k);
        else if (grip === "h") q.h = lim(Math.abs(y) / ry / tall);
        else if (grip === "both") { const k = Math.max(0.05, Math.hypot(x, y) / Math.hypot(x0, y0)); q.w = lim(w.w * k); q.h = lim(w.h * k); }
        else if (grip === "turn") { const turn = (Math.atan2(ev.clientY - o.cy, ev.clientX - o.cx) * 180) / Math.PI + (w.shape === "gradient" ? 0 : 90) - (o.at.rotate - (w.rotate || 0)); q.rotate = Math.round(((turn + 540) % 360) - 180); if (Math.abs(q.rotate % 45) < 2) q.rotate -= q.rotate % 45; }
        else if (grip === "soft") q.soft = round(clamp(w.shape === "circle" ? (Math.abs(x) / (o.at.w / 2) - 1) * 2 : w.shape === "box" ? (Math.abs(x) - o.at.w / 2) * 4 : Math.abs(y) * 2));
        else q.points[n] = [round(x / o.at.w), round(y / o.at.h), ...w.points[n].slice(2)];
      }, grip + (n || 0));
    });
  });
  frame.addEventListener("dblclick", (e) => { if (e.target.dataset?.grip === "point" && win().points.length > 3) changeWindow((q) => q.points.splice(+e.target.dataset.n, 1), "drop"); });
  function closePen() {
    const pts = ui.pen, p = h.picture(), side = Math.min(p.w, p.h), { zoom } = h.moment();
    if (!pts || pts.length < 3) return h.say("A shape needs at least three points.");
    const mid = [0, 1].map((i) => (Math.min(...pts.map((q) => q[i])) + Math.max(...pts.map((q) => q[i]))) / 2);
    ui.pen = null;
    edit((g, o) => {
      o.windows = [...(o.windows || []), { shape: "pen", x: round(0.5 + (mid[0] - 0.5) / zoom), y: round(0.5 + (mid[1] - 0.5) / zoom), w: 1, h: 1, rotate: 0, soft: 0.05, smooth: true, points: pts.map(([x, y]) => [round(((x - mid[0]) * p.w) / side / zoom), round(((y - mid[1]) * p.h) / side / zoom)]) }];
      ui.win = o.windows.length - 1;
    });
    render(true);
  }
  const hits = (w, e) => { // is a press on this window?
    const o = spotOf(w), [x, y] = local(o, e);
    if (w.shape === "gradient") return Math.abs(y) < 0.06;
    if (w.shape === "circle") return Math.hypot(x / o.at.w, y / o.at.h) < 0.55;
    if (w.shape === "box") return Math.abs(x) < o.at.w / 2 && Math.abs(y) < o.at.h / 2;
    return eyeCtx.isPointInPath(new Path2D(penPath(w, 1000, 1000)), (x / o.at.w) * 1000, (y / o.at.h) * 1000);
  };
  /** A press on the preview. Returns true if it was for this page. */
  function press(e) {
    if (!open() || !h.clip() || h.busy()) return false;
    const p = h.picture(), at = (ev) => [(ev.clientX - p.left) / p.w, (ev.clientY - p.top) / p.h], [x, y] = at(e);
    if (x < 0 || y < 0 || x > 1 || y > 1) return page();
    if (ui.pen) {
      const [fx, fy] = ui.pen[0] || [];
      if (ui.pen.length > 2 && Math.hypot((x - fx) * p.w, (y - fy) * p.h) < 12) closePen();
      else if (ui.pen.length < 40) { ui.pen.push([x, y]); showWindow(); }
      return true;
    }
    if (ui.picking) {
      const g = now() || BLANK, img = h.plain(), G = grader("video"), c = document.createElement("canvas"), k = c.getContext("2d");
      c.width = c.height = 7;
      k.drawImage(G ? drawn(G, img, g, { at: ui.node, before: true }) : img, x * img.width - 3, y * img.height - 3, 7, 7, 0, 0, 7, 7);
      const { data } = k.getImageData(0, 0, 7, 7), sum = [0, 0, 0];
      for (let i = 0; i < data.length; i += 4) for (let j = 0; j < 3; j++) sum[j] += data[i + j] / 49 / 255;
      const [hue, sat] = hueOf(...sum), L = sum[0] * 0.2126 + sum[1] * 0.7152 + sum[2] * 0.0722, near = (v, d) => [round(Math.max(0, v - d)), round(Math.min(1, v + d))], old = ui.picking === "more" && node().qualifier;
      ui.picking = false;
      ui.show ||= 1;
      built = null;
      if (old) { // just wide enough for the new spot too
        const q = structuredClone(old), wider = (r, v) => r && [round(Math.min(r[0], v - 0.05 > 0 ? v - 0.05 : 0)), round(Math.max(r[1], Math.min(1, v + 0.05)))];
        if (q.hue && sat > 0.05) { const turn = ((hue - q.hue[0] + 540) % 360) - 180, w = q.width ?? 25, lo = Math.min(-w, turn - 4), hi = Math.max(w, turn + 4); q.hue = [Math.round((q.hue[0] + (lo + hi) / 2 + 360) % 360)]; q.width = Math.round(Math.min(120, (hi - lo) / 2)); }
        if (q.sat) q.sat = wider(q.sat, sat);
        if (q.lum) q.lum = wider(q.lum, L);
        set("qualifier", q);
      } else set("qualifier", sat > 0.08 ? { hue: [Math.round(hue)], width: 20, sat: near(sat, 0.28), lum: near(L, 0.35), soft: 0.2 } : { sat: [0, 0.12], lum: near(L, 0.15), soft: 0.2 });
      return true;
    }
    if (ui.split && !ui.show && Math.abs(x - splitAt) * p.w < 14) {
      e.preventDefault();
      h.drag(e, (ev) => { splitAt = clamp(at(ev)[0], 0.02, 0.98); h.repaint(); });
      return true;
    }
    if (!editing() || !windows().length) return page();
    const i = win() && hits(win(), e) ? ui.win : windows().findLastIndex((w) => hits(w, e));
    if (i < 0) return true;
    e.preventDefault();
    if (i !== ui.win) { ui.win = i; render(true); }
    const w = structuredClone(win()), { zoom } = h.moment();
    h.drag(e, (ev) => {
      const [u, v] = at(ev), dx = (u - x) / zoom, dy = (v - y) / zoom;
      changeWindow((q) => {
        q.x = round(clamp(w.x + dx, -0.2, 1.2));
        q.y = round(clamp(w.y + dy, -0.2, 1.2));
        if (w.track) q.track = Object.fromEntries(Object.entries(w.track).map(([id, path]) => [id, path.map(([t, a, b, ...more]) => [t, round(a + dx), round(b + dy), ...more])]));
      }, "move");
    });
    return true;
  }
  let splitAt = 0.5;

  // ---------- the page ----------
  const part = (name) => { const d = el("div", `cp-${name}`); d.dataset.part = name; return d; };
  const looks = el("div", "templates grades"), bar = part("bar"), gallery = part("gallery"), viewer = part("view"), nodes = part("nodes"), strip = part("clips"), left = part("left"), middle = part("middle"), scopes = part("scopes");
  looks.id = "gradeLooks";
  looks.dataset.folder = "Colour";
  const names = () => [...graph().all.keys()];
  const nodeBar = el("div", "nodebar"), nodeInfo = el("div", "nodeinfo");
  const cards = nodeView({
    grade: graph, picked: () => ui.node, pick, edit, say: h.say, busy: h.busy, drag: h.drag,
    tags: (o) => [o.windows && "window", o.qualifier && "colour", o.person && "person", o.keyFrom && "mask", o.fx && "fx", o.log && "log", o.lut && "LUT"].filter(Boolean),
  });
  /** A new node next to the picked one. */
  function add(kind) {
    if (graph().all.size >= MOST) return h.say(`A grade can have ${MOST} nodes.`);
    const o = graph().all.get(ui.node);
    if (kind === "outside" && !masked(node())) return h.say("Give this node a mask first. The outside node then changes everything else.");
    if (o?.type === "key" && kind !== "key") return h.say("Pick a normal node first.");
    ui.win = 0;
    edit((g) => { // cards that were moved by hand stay; the new ones find their own place
      const next = { serial: () => addSerial(g, ui.node), parallel: () => addBranch(g, ui.node, "parallel"), layer: () => addBranch(g, ui.node, "layer"), outside: () => addOutside(g, ui.node), split: () => addSplit(g, ui.node), key: () => addKeyMixer(g, ui.node) }[kind]();
      for (const q of g.nodes) delete q.at;
      return next;
    });
    render(true);
  }
  const drop = () => { edit((g) => remove(g, ui.node)); ui.win = ui.show = 0; render(true); };
  const flip = () => { if (!mixer()) edit((g, o) => { if (o.off) delete o.off; else o.off = true; }); };
  const flipAll = () => { if (now()) edit((g) => { if (g.off) delete g.off; else g.off = true; }); };
  for (const [k, label, title] of [["serial", "Serial", "A node after this one (Alt+S)"], ["parallel", "Parallel", "A node next to this one, both changes are added (Alt+P)"], ["layer", "Layer", "A node on top of this one (Alt+L)"], ["outside", "Outside", "A node for everything outside the mask of this one (Alt+O)"], ["key", "Key mixer", "Joins the masks of several nodes"], ["split", "Splitter", "Red, green and blue in nodes of their own"]]) { const b = h.button(`+ ${label}`, () => add(k), "tiny"); b.title = title; nodeBar.append(b); }
  const more = el("span", "right"), tidy = h.button("Tidy", () => { edit((g) => { for (const o of g.nodes) delete o.at; }); cards.fit(); }, "tiny"), fit = h.button("Fit", () => cards.fit(), "tiny");
  tidy.title = "Put all nodes in order again";
  fit.title = "Show all nodes";
  more.append(tidy, fit);
  nodeBar.append(more);
  nodes.append(nodeBar, cards.box, nodeInfo);

  /** What every look does to the picture that is on screen, or to a sample before there is a video. */
  function drawLooks() {
    const G = grader(), c = document.createElement("canvas"), g = c.getContext("2d"), clip = h.clip(), img = clip ? h.plain() : scenery(false, 240, 180);
    c.width = 240;
    c.height = 180;
    const k = Math.max(240 / img.width, 180 / img.height);
    g.drawImage(img, (240 - img.width * k) / 2, (180 - img.height * k) * (clip ? 0.3 : 0.5), img.width * k, img.height * k);
    for (const b of looks.children) b.querySelector("canvas").getContext("2d").drawImage(b.dataset.grade && G ? G.draw(c, gradeFrom(b.dataset.grade)) : c, 0, 0);
  }
  function renderLooks() {
    looks.replaceChildren(...[["", { label: "None" }], ...h.offered(GRADES).filter(([k]) => !h.gone.has(k))].map(([k, o]) => {
      const b = el("button"), c = el("canvas");
      c.width = 240;
      c.height = 180;
      b.dataset.grade = k;
      b.append(c, el("span", "", o.label));
      b.onclick = () => use(k);
      return b;
    }));
    drawLooks();
    render(true);
  }
  function use(k) {
    if (h.busy() || !h.clip()) return h.say("Add a video first.");
    ui.win = ui.show = 0;
    ui.node = "1";
    h.change(() => put(k ? gradeFrom(k) : mine() && h.P().grade ? { strength: 1, nodes: [] } : null));
  }
  const lookOf = (g) => (g?.look && GRADES[g.look]?.label) || (isActive(g) ? "Own grade" : "");

  // stills: a picture to compare with, and the grade that made it
  const stillBox = el("div", "stills");
  function grab() {
    if (!h.clip()) return;
    const from = graded(), c = el("canvas"), g = now();
    c.width = Math.round(from.width / 2);
    c.height = Math.round(from.height / 2);
    c.getContext("2d").drawImage(from, 0, 0, c.width, c.height);
    stills.unshift({ id: uid(), name: `Still ${stills.length + 1}`, canvas: c, grade: structuredClone(g) });
    ui.still = stills[0].id;
    render(true);
  }
  function renderStills() {
    const s = stills.find((o) => o.id === ui.still), row = el("div", "pair");
    if (s) {
      const compare = h.button("Compare", () => { ui.wipe = !ui.wipe; ui.split = ui.wipe; render(true); h.repaint(); });
      compare.classList.toggle("lit", ui.wipe);
      row.append(h.button("Use its grade", () => { ui.node = "1"; h.change(() => put(untracked(s.grade))); }), compare, h.button("Delete", () => { stills.splice(stills.indexOf(s), 1); ui.still = null; if (ui.wipe) ui.wipe = ui.split = false; render(true); h.repaint(); }));
    }
    const grabber = h.button("Grab a still", grab, "btn block"), list = el("div", "stillgrid");
    grabber.title = "Keep this picture and its grade until you close the page";
    list.append(...stills.map((o) => { const b = el("button", o.id === ui.still ? "on" : ""); b.append(o.canvas, el("span", "", o.name)); b.onclick = () => { ui.still = o.id === ui.still ? null : o.id; if (!ui.still && ui.wipe) ui.wipe = ui.split = false; render(true); h.repaint(); }; return b; }));
    stillBox.replaceChildren(grabber, list, row);
  }
  /** For another clip: without the paths of what was tracked. */
  const untracked = (g) => { const o = structuredClone(g); for (const q of o?.nodes || []) { delete q.track; for (const w of q.windows || []) delete w.track; } return o; };

  // ---------- small pictures ----------
  let later = 0;
  /** The picture after every node, and the clips with their grades. Waits until nothing changed for a moment. */
  function pictures() {
    clearTimeout(later);
    if (!open() || !h.clip()) return;
    later = setTimeout(() => {
      const G = grader(), g = now() || BLANK, big = h.plain();
      if (!G || h.busy() || h.exporting() || !open()) return;
      const c = document.createElement("canvas"), k = 192 / Math.max(big.width, big.height), person = h.mask(big, g);
      c.width = Math.round(big.width * k);
      c.height = Math.round(big.height * k);
      c.getContext("2d").drawImage(big, 0, 0, c.width, c.height);
      const into = (to, from) => { const t = to.getContext("2d"), q = Math.max(to.width / from.width, to.height / from.height); t.drawImage(from, (to.width - from.width * q) / 2, (to.height - from.height * q) * 0.35, from.width * q, from.height * q); };
      for (const [id, to] of cards.thumbs) into(to, G.draw(c, g, { person, place: (w) => windowAt(w, h.moment()), at: id }));
      for (const b of strip.children) {
        const clip = h.P().clips.find((o) => o.id === b.dataset.clip), t = clip && h.thumb(clip), q = clip && (clip.grade || h.P().grade);
        if (t) into(b.querySelector("canvas"), isActive(q) ? G.draw(t, q, { place: (w) => windowAt(w, { mediaId: clip.mediaId, src: (clip.s + clip.e) / 2 }) }) : t);
      }
    }, 220);
  }

  // ---------- drawing all of it ----------
  const time = el("output"), scrub = h.input("range", 0, (v) => h.seek(+v), { min: 0, step: 0.01 }), slot = el("div", "slot"), player = el("div", "player");
  scrub.setAttribute("aria-label", "Playhead");
  player.append(...[["prevBtn", "Previous cut"], ["playBtn", "Play (Space)"], ["nextBtn", "Next cut"]].map(([id, title]) => { const b = el("button"); b.title = b.ariaLabel = title; b.append(document.getElementById(id).querySelector("svg").cloneNode(true)); b.onclick = () => document.getElementById(id).click(); return b; }), scrub, time);
  viewer.append(slot, player);
  /** The editor calls this when the playhead moves. */
  function tick() {
    if (!page()) return;
    const { t, total, text } = h.time();
    scrub.max = total;
    scrub.value = t;
    time.textContent = text;
    const icon = document.getElementById("playBtn").querySelector("use").getAttribute("href"), own = player.children[1].querySelector("use");
    if (own.getAttribute("href") !== icon) own.setAttribute("href", icon);
    const id = h.clip()?.id;
    for (const b of strip.children) b.classList.toggle("on", b.dataset.clip === id);
  }
  /** The preview is lent from the editor: it is laid over its place on this page. */
  function seat() {
    if (!page()) return;
    const r = slot.getBoundingClientRect();
    Object.assign(h.view.parentElement.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`, zIndex: 6 });
  }
  function enter() { html.classList.add("colour-page"); render(true); seat(); cards.fit(); }

  const palette = (to, groups, key) => {
    const head = el("div", "palettes"), area = el("div", "tool");
    for (const [title, list] of groups) { const row = el("div"); if (title) row.append(el("small", "", title)); row.append(chips(list, ui[key], (k) => { ui[key] = k; ui.picking = false; ui.pen = null; if (!Object.hasOwn(MASKS, ui.mid)) ui.show = 0; render(true); h.repaint(); })); head.append(row); }
    area.classList.add(`t-${ui[key]}`);
    if (mixer()) area.append(hint("This is a mixer. Pick a normal node to use the tools.")); else area.append(...build[ui[key]]());
    const at = to.querySelector(".tool")?.classList.contains(`t-${ui[key]}`) ? to.querySelector(".tool").scrollTop : 0;
    to.replaceChildren(head, area);
    area.scrollTop = at;
  };
  let pictured, drawnGraph = "", drawnClips = ""; // pictured: the video that the small pictures show
  function render(again = false) {
    const g = now();
    // these are also shown in Effects & Presets, which can be open without this page
    if (pictured !== h.clip()?.mediaId) { pictured = h.clip()?.mediaId; setTimeout(drawLooks, pictured ? 300 : 0); } // the first frame needs a moment
    for (const b of looks.children) b.classList.toggle("on", (g?.look || "") === b.dataset.grade && !!(g?.look || !isActive(g)));
    if (!open()) return;
    const w = graph();
    if (!w.all.has(ui.node)) ui.node = [...w.all.values()].findLast((q) => !q.type)?.id ?? "1";
    ui.win = Math.max(0, Math.min(ui.win, windows().length - 1));
    const o = node(), all = [...w.all.values()], shape = JSON.stringify([ui.node, w.out, all.map((q) => [q.id, q.type, q.from, q.keyFrom, q.at, q.off, q.name, !!q.windows, !!q.qualifier, !!q.person, !!q.fx, q.log, q.lut])]);
    if (shape !== drawnGraph || again) { drawnGraph = shape; cards.render(); }
    pictures();
    const clips = JSON.stringify(h.P().clips.map((c) => [c.id, c.s, c.e, !!c.grade, lookOf(c.grade || h.P().grade)]));
    if (clips !== drawnClips) {
      drawnClips = clips;
      strip.replaceChildren(...h.P().clips.map((c, i) => { const b = el("button"), p = el("canvas"); b.dataset.clip = c.id; p.width = 160; p.height = 90; b.append(el("b", "", String(i + 1).padStart(2, "0")), p, el("span", "", `${lookOf(c.grade || h.P().grade) || "No grade"}${c.grade ? " (own)" : ""}`)); b.onclick = () => h.toClip(c.id); return b; }));
    }
    tick();
    const key = JSON.stringify([h.clip()?.id, mine(), ui, shape, isActive(g), g?.off, w.all.get(ui.node)?.mode, windows().map((q) => [q.shape, q.join, !!q.track?.[mediaNow()], !!q.smooth]), !!o.qualifier?.hue, !!o.qualifier, !!o.mixer?.mono, o.only, o.keyFlip, o.fx?.map((x) => [x.type, x.off]), o.slices && Object.keys(o.slices), h.P().clips.length, h.busy(), stills.length, !!kept]);
    if (!again && key === built) { syncs.forEach((f) => f()); return showWindow(); }
    built = key;
    syncs = [];
    const none = !h.clip();
    if (!grader("video")) return bar.replaceChildren(el("p", "hint", "This browser can't use the graphics card (WebGL 2), so colour grading doesn't work here. Try the latest Chrome."));

    // the bar at the top: the whole grade
    const lit = (b, on) => { b.classList.toggle("lit", !!on); b.setAttribute("aria-pressed", !!on); return b; };
    const save = h.button("Save as my look", () => {
      const { look: _, off: _o, nodes: _n, ...rest } = structuredClone(now()), name = GRADES[g.look]?.label, own = settle(untracked(now()));
      h.saveLook(JSON.stringify({ kind: "grade", name: name ? `${name} 2`.slice(0, 24) : "My grade", ...rest, out: own.out, nodes: own.nodes.map(({ lut: _l, lutMix: _m, auto: _a, match: _x, ...q }) => q) }, null, 1));
    }), split = lit(h.button("Before / after", () => { ui.split = !ui.split; ui.wipe = false; render(true); h.repaint(); }), ui.split && !ui.wipe), whole = lit(h.button(g?.off ? "Grade is off" : "Grade is on", flipAll), !g?.off && isActive(g));
    whole.title = "Alt+D";
    save.disabled = split.disabled = !isActive(g);
    whole.disabled = !g;
    const pic = h.input("file", "", () => pic.files[0] && h.task(() => matchPicture(pic.files[0])), { accept: "image/*", className: "sr" }), ask = el("label", "btn", "Match a picture");
    ask.append(pic);
    const others = h.P().clips.map((c, i) => [c.id, `Clip ${i + 1}`]).filter(([id]) => id !== h.clip()?.id), same = others.length && h.choice({ "": "Match a clip", ...Object.fromEntries(others) }, "", (id) => id && h.task(() => matchClip(id)));
    if (same) same.setAttribute("aria-label", "Match this clip to another one");
    const paste = h.button("Paste", () => { ui.node = "1"; h.change(() => put(untracked(kept))); }), copy = h.button("Copy grade", () => { kept = structuredClone(now()); h.say("Copied. Go to another clip, choose Only this clip, and paste."); render(true); });
    copy.disabled = !g;
    paste.disabled = !kept;
    bar.replaceChildren(
      ...(h.P().clips.length > 1 ? [chips({ all: "Whole video", clip: "Only this clip" }, mine() ? "clip" : "all", (k) => {
        if (k === "all" && h.clip().grade) h.change(() => { ui.clip = true; put(null); ui.clip = false; }); // back to the grade of the whole video
        ui.clip = k === "clip";
        render(true);
      })] : []),
      slide("Strength", () => now()?.strength ?? 1, (v) => edit((q) => { q.strength = v; }, "strength"), 0, 1, 1), whole, split, el("span", "gap"),
      h.button("Auto colour", () => first(balance(measure(h.plain())), "Auto")), ask, ...(same ? [same] : []), copy, paste, save, ...(page() ? [h.button("Back to edit", h.leave, "btn primary")] : []),
    );
    renderStills();

    // the picked node
    const m = mixer(), name = h.input("text", w.all.get(ui.node)?.name || "", (v) => edit((q) => { const t = q.nodes.find((n) => n.id === ui.node), s = v.trim().slice(0, 16); if (s) t.name = s; else delete t.name; }, `${ui.node}name`), { placeholder: m ? TYPES[m.type] : `Name of node ${names().indexOf(ui.node) + 1}`, maxLength: 16 });
    name.setAttribute("aria-label", "Name of the node");
    const kind = m && m.type !== "parallel" && h.choice(m.type === "layer" ? MODES : KEYS, m.mode || (m.type === "layer" ? "normal" : "add"), (v) => edit((q) => { q.nodes.find((n) => n.id === ui.node).mode = v; }));
    if (kind) kind.setAttribute("aria-label", "How it mixes");
    const swap = m && m.type !== "key" && h.button(m.type === "layer" ? "Make it parallel" : "Make it a layer mixer", () => edit((q) => { const t = q.nodes.find((n) => n.id === ui.node); t.type = t.type === "layer" ? "parallel" : "layer"; delete t.mode; }));
    nodeInfo.replaceChildren(name, ...(m ? [kind, swap].filter(Boolean) : [lit(h.button(o.off ? "Node is off" : "Node is on", flip), !o.off)]), h.button(w.all.size > 1 ? "Delete" : "Reset", drop));

    palette(left, [["", LEFT]], "left");
    palette(middle, [["", MIDDLE], ["Masks", MASKS]], "mid");
    scopes.replaceChildren(chips({ wave: "Waveform", parade: "Parade", vector: "Vector", histogram: "Histogram", ...(!page() && { off: "Off" }) }, ui.scope, (k) => { ui.scope = k; render(true); drawScope(); }), ...(ui.scope === "off" ? [] : [scope.c]));
    for (const p of [bar, gallery, nodes, left, middle]) for (const c of p.querySelectorAll("button, input, select")) if ((none || h.busy()) && c.textContent !== "Back to edit" && !c.closest(".make")) c.disabled = true; else if (p === nodes || p === gallery) c.disabled = false;
    syncs.forEach((f) => f());
    showWindow();
  }
  const make = box.querySelector(".make"), folded = el("details", "more"), kept2 = el("details", "more");
  folded.open = kept2.open = true;
  folded.append(el("summary", "", "Looks"), make, looks);
  kept2.append(el("summary", "", "Stills"), stillBox);
  gallery.append(folded, kept2);
  box.append(bar, scopes, gallery, viewer, nodes, strip, left, middle);

  addEventListener("keydown", (e) => { // on this page the keys work on nodes, not on the timeline
    if (!page() || document.querySelector("dialog[open]") || e.target.matches("input:not([type=range],[type=checkbox],[type=color],[type=file]), textarea, select")) return;
    const k = e.key.toLowerCase(), alt = e.altKey && !e.ctrlKey && !e.metaKey, code = e.code;
    const act = ui.pen && k === "enter" ? closePen
      : k === "escape" ? () => { ui.pen = null; ui.picking = false; render(true); showWindow(); }
      : ui.pen && k === "backspace" ? () => { ui.pen.pop(); showWindow(); }
      : alt && { KeyS: "serial", KeyP: "parallel", KeyL: "layer", KeyO: "outside" }[code] ? () => add({ KeyS: "serial", KeyP: "parallel", KeyL: "layer", KeyO: "outside" }[code])
      : alt && code === "KeyD" ? flipAll
      : (e.ctrlKey || e.metaKey) && k === "d" ? flip
      : k === "delete" || k === "backspace" ? drop
      : k === "s" && !e.ctrlKey && !e.metaKey ? () => {}
      : null;
    if (!act) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (!h.busy() && h.clip()) act();
  }, true);
  let shown = false;
  new ResizeObserver(() => { // it comes into view, as a page or in its tab
    seat();
    if (open() === shown) return;
    shown = !shown;
    if (shown) render(true);
    showWindow();
    h.repaint();
  }).observe(box);
  new ResizeObserver(seat).observe(slot);
  new MutationObserver(tick).observe(document.getElementById("playBtn"), { subtree: true, childList: true, attributeFilter: ["href"] });

  return {
    render, renderLooks, use, press, see, showWindow, enter, tick,
    /** What the preview shows besides the grade itself. */
    view: () => (open() && !h.exporting() ? { split: ui.split && !ui.show ? splitAt : -1, still: ui.wipe ? stills.find((o) => o.id === ui.still)?.canvas : null, show: ui.show && masked(node()) ? ui.node : null, matte: ui.show === 2 } : {}),
  };
}
