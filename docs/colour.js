// The Colour section: the controls for a grade (see grade.js), the scopes, and the windows on the preview.
import { GRADES, ZONES, SLIDERS, FINISH, balance, curve, grader, hueOf, isActive, luts, matchTo, measure, readCube, toCube, val } from "./grade.js?v=20";
import { place as scenery } from "./place.js?v=20";
import { uid } from "./core.js?v=20";

const TOOLS = { wheels: "Wheels", bars: "Bars", log: "Log", zones: "Zones", curves: "Curves", hue: "Hue curves", warper: "Warper", mixer: "Mixer", key: "Qualifier", window: "Window", detail: "Detail", finish: "Finish", lut: "LUT" };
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
/** Where a window is at one moment: moved along with what was tracked, and with the zoom of the video. */
export function windowAt(w, node, { mediaId, src, zoom = 1 }) {
  let { x, y } = w;
  const path = node.track?.[mediaId];
  if (path?.length) {
    let i = path.findIndex((p) => p[0] >= src);
    if (i < 0) i = path.length - 1;
    const b = path[i], a = path[Math.max(0, i - 1)], t = b[0] > a[0] ? clamp((src - a[0]) / (b[0] - a[0])) : 1;
    x = a[1] + (b[1] - a[1]) * t;
    y = a[2] + (b[2] - a[2]) * t;
  }
  return { ...w, x: 0.5 + (x - 0.5) * zoom, y: 0.5 + (y - 0.5) * zoom, w: w.w * zoom, h: w.h * zoom };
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
 * plain() the frame without a grade, frameAt(mediaId, src, width), input, choice, button, field, say, task, repaint, picture(), view, drag, saveLook(text), share, offered(looks), gone.
 */
export function colourPanel(box, h) {
  const el = (tag, cls, text) => { const o = document.createElement(tag); if (cls) o.className = cls; if (text != null) o.textContent = text; return o; };
  const ui = { node: 0, tool: "wheels", curve: "curve", hue: "hueHue", clip: false, scope: "wave", split: false, mask: false, picking: false };
  let syncs = [], built = null, seen = null, seenAt = 0;

  // ---------- the grade that is being changed ----------
  const mine = () => ui.clip || !!h.clip()?.grade;
  const now = () => h.clip()?.grade || h.P().grade || null;
  const blank = () => ({ strength: 1, nodes: [{}] });
  const node = () => now()?.nodes[ui.node] || {};
  function edit(fn, key = "") {
    if (h.busy() || !h.clip()) return;
    h.change(() => {
      const g = structuredClone(now()) || blank();
      if (!g.nodes.length) g.nodes.push({});
      ui.node = Math.min(ui.node, g.nodes.length - 1);
      fn(g, g.nodes[ui.node]);
      put(g);
    }, key && `colour${key}`);
  }
  function put(g) {
    const P = h.P(), { id } = h.clip();
    if (mine()) P.clips = P.clips.map((c) => { if (c.id !== id) return c; const { grade, ...rest } = c; return g ? { ...rest, grade: g } : rest; });
    else P.grade = g;
  }
  /** Change one setting of the node; what is back at its start is taken out again. */
  const set = (k, v, plain) => edit((g, o) => { if (v === plain || v == null) delete o[k]; else o[k] = v; }, `${ui.node}${k}`);
  const inside = (k, part, v, key = part) => edit((g, o) => { o[k] = { ...o[k], [part]: v }; if (!v && !["w", "h", "soft", "rotate", "x", "y"].includes(part) && k !== "qualifier") delete o[k][part]; if (!Object.keys(o[k]).length) delete o[k]; }, `${ui.node}${k}${key}`);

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
      const pick = h.button(ui.picking ? "Now click the colour in the video" : "Pick a colour in the video", () => { ui.picking = !ui.picking; render(true); }, "btn primary block");
      const range = (k, i, label) => slide(label, () => (q()?.[k] || [0, 1])[i], (v) => { const r = [...(q()?.[k] || [0, 1])]; r[i] = v; if (r[0] > r[1]) r[1 - i] = v; put(k, r[0] <= 0 && r[1] >= 1 ? null : r); }, 0, 1, i);
      if (!q()) return [pick, hint("Then this node only changes that range of colours, for example skin, sky or a shirt.")];
      return [
        pick,
        ...(q().hue ? [slide("Colour", () => q()?.hue?.[0] ?? 0, (v) => put("hue", [v]), 0, 360, q().hue[0], 1), slide("Width", () => q()?.width ?? 25, (v) => put("width", v), 3, 120, 25, 1)] : []),
        range("sat", 0, "Saturation from"), range("sat", 1, "Saturation to"), range("lum", 0, "Brightness from"), range("lum", 1, "Brightness to"),
        slide("Softness", () => q()?.soft ?? 0.15, (v) => put("soft", v), 0, 1, 0.15), check("Everything except this", () => !!q()?.invert, (v) => put("invert", v || null)), maskCheck(),
        h.button("Remove the qualifier", () => set("qualifier", null), "btn block"),
      ];
    },
    window() {
      const w = () => node().window, start = (shape) => edit((g, o) => { delete o.track; o.window = shape ? { x: 0.5, y: 0.45, w: 0.6, h: 0.6, rotate: 0, soft: 0.3, ...o.window, shape } : undefined; if (!shape) delete o.window; });
      const place = (k) => (v) => edit((g, o) => { o.window = { ...o.window, [k]: v }; if ("xy".includes(k)) delete o.track; }, `${ui.node}window${k}`);
      const out = [
        chips({ "": "None", circle: "Circle", box: "Box", gradient: "Gradient" }, w()?.shape || "", start),
        h.field("Person", h.choice({ "": "Everything", in: "Only the person", out: "Only the background" }, node().person || "", (v) => { set("person", v || null); if (v) h.person(); })),
      ];
      if (w()) out.push(
        hint("Drag it on the video."),
        slide("Left to right", () => w()?.x ?? 0, place("x"), 0, 1, 0.5), slide("Up and down", () => w()?.y ?? 0, place("y"), 0, 1, 0.45),
        ...(w().shape === "gradient" ? [] : [slide("Width", () => w()?.w ?? 0, place("w"), 0.05, 2.5, 0.6), slide("Height", () => w()?.h ?? 0, place("h"), 0.05, 2.5, 0.6)]),
        slide("Turn", () => w()?.rotate ?? 0, place("rotate"), -180, 180, 0, 1), slide("Softness", () => w()?.soft ?? 0, place("soft"), 0, 1, 0.3),
        check("Outside instead of inside", () => !!w()?.invert, (v) => place("invert")(v)),
      );
      if (w() || node().person) out.push(maskCheck());
      if (w() && w().shape !== "gradient") {
        const { mediaId } = h.moment() || {}, tracked = node().track?.[mediaId];
        out.push(el("h3", "", "Tracker"), h.button(tracked ? "Track again from here" : "Follow what is in the window", () => h.task(track), "btn block"), ...(tracked ? [h.button("Stop following", () => edit((g, o) => { delete o.track; }), "btn block")] : []), hint("Put the window on a face or an object with clear edges first."));
      }
      return out;
    },
    detail: () => [...["midDetail", "sharpen", "blur", "denoise"].map(slider), hint("With a window or a qualifier these only change that part, for example a soft background.")],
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
  const maskCheck = () => check("Show what is chosen", () => ui.mask, (v) => { ui.mask = v; h.repaint(); });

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
  /** Puts a measured correction in front of the other nodes, in place of the one made before. */
  const first = (auto, name) => edit((g) => { const o = { ...auto, name, auto: true }; if (g.nodes[0]?.auto) g.nodes[0] = o; else if (g.nodes.length === 1 && !Object.keys(g.nodes[0]).length) g.nodes = [o]; else { g.nodes.unshift(o); ui.node++; } });
  /** The frame on screen with its grade, without the match made before. */
  const graded = () => {
    const g = now(), img = h.plain(), G = isActive(g) && grader("video");
    return G ? G.draw(img, { ...g, grain: 0, nodes: g.nodes.filter((o) => !o.match) }, { person: h.mask(img, g), place: (w, o) => windowAt(w, o, h.moment()) }) : img;
  };
  /** A match comes after everything else, because the finished pictures have to look alike. */
  const matched = (own, wanted) => edit((g) => { g.nodes = [...g.nodes.filter((o) => !o.match), { ...matchTo(own, wanted), name: "Match", match: true }].slice(-8); });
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
    const clip = h.clip(), { mediaId, src } = h.moment(), at = windowAt(node().window, node(), { mediaId, src }), step = 0.1, wide = 200, index = ui.node;
    const grey = async (t) => {
      const c = await h.frameAt(mediaId, t, wide), { data } = c.getContext("2d").getImageData(0, 0, c.width, c.height), out = new Float32Array(c.width * c.height);
      for (let i = 0; i < out.length; i++) out[i] = data[i * 4] * 0.3 + data[i * 4 + 1] * 0.59 + data[i * 4 + 2] * 0.11;
      return { d: out, W: c.width, H: c.height };
    };
    const base = await grey(src), side = Math.min(base.W, base.H), rx = Math.round(clamp(at.w * side * 0.4, 6, 26)), ry = Math.round(clamp(at.h * side * 0.4, 6, 26)), every = Math.max(1, Math.round(Math.max(rx, ry) / 9)), reach = Math.round(side * 0.09) + 3;
    const cut = (f, x, y) => { const out = []; let sum = 0; for (let j = -ry; j <= ry; j += every) for (let i = -rx; i <= rx; i += every) { const v = f.d[clamp(y + j, 0, f.H - 1) * f.W + clamp(x + i, 0, f.W - 1)]; out.push(v); sum += v; } return out.map((v) => v - sum / out.length); }; // without its brightness, so that a change of light doesn't matter
    const x0 = Math.round(at.x * base.W), y0 = Math.round(at.y * base.H), path = [[round(src), at.x, at.y]], length = clip.e - clip.s;
    if (length > 90) throw new Error("This clip is too long to follow. Split it, 90 seconds is the most.");
    let done = 0, lost = false;
    for (const dir of [1, -1]) {
      let look = cut(base, x0, y0), x = x0, y = y0, vx = 0, vy = 0;
      const same = Math.sqrt(look.reduce((a, v) => a + v * v, 0) / look.length);
      if (same < 3) throw new Error("There is nothing clear to follow in the window. Put it on something with edges, like a face.");
      for (let t = src + dir * step; t > clip.s && t < clip.e - 0.03; t += dir * step) {
        const f = await grey(t), cx = Math.round(x + vx), cy = Math.round(y + vy);
        let best = Infinity, bx = x, by = y;
        const test = (i, j) => { if (i < 0 || j < 0 || i >= f.W || j >= f.H) return; const p = cut(f, i, j); let e = 0; for (let n = 0; n < p.length; n++) e += (p[n] - look[n]) ** 2; e /= p.length; if (e < best) { best = e; bx = i; by = j; } };
        for (let j = -reach; j <= reach; j += 3) for (let i = -reach; i <= reach; i += 3) test(cx + i, cy + j);
        const mx = bx, my = by;
        for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) test(mx + i, my + j);
        if (Math.sqrt(best) > same * 1.05) { lost = true; break; }
        vx = (bx - x) * 0.6; vy = (by - y) * 0.6;
        x = bx; y = by;
        const fresh = cut(f, x, y);
        look = look.map((v, n) => v * 0.9 + fresh[n] * 0.1);
        path.push([round(t), round(x / f.W), round(y / f.H)]);
        done += step;
        h.say("Following it through the clip", { value: Math.min(1, done / length) });
      }
    }
    path.sort((a, b) => a[0] - b[0]);
    await h.back();
    h.free();
    edit((g) => { const o = g.nodes[index]; o.track = { ...o.track, [mediaId]: path }; });
    return lost ? "The window follows it, but it was lost in a part of the clip. It stays in its last place there." : "The window follows it now. Press play to check.";
  }

  // ---------- scopes ----------
  const scope = board(296, 104, "scope", "Scope");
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
    if (ui.tool === "curves" && !playing) syncs.forEach((f) => f());
    showWindow(playing);
  }

  // ---------- on the preview ----------
  const open = () => box.getClientRects().length > 0; // on screen, whichever tool is chosen
  const frame = el("div");
  frame.id = "gradeWindow";
  frame.hidden = true;
  h.view.after(frame);
  function showWindow(playing = false) {
    const w = open() && !playing && !h.exporting() && ui.tool === "window" && node().window, m = h.moment();
    frame.hidden = !w || !m;
    if (frame.hidden) return;
    const p = h.picture(), s = h.view.parentElement.getBoundingClientRect(), side = Math.min(p.w, p.h), at = windowAt(w, node(), m), wide = w.shape === "gradient" ? Math.hypot(p.w, p.h) : at.w * side, tall = w.shape === "gradient" ? 0 : at.h * side;
    frame.className = w.shape;
    Object.assign(frame.style, { left: `${p.left - s.left + at.x * p.w - wide / 2}px`, top: `${p.top - s.top + at.y * p.h - tall / 2}px`, width: `${wide}px`, height: `${tall}px`, transform: `rotate(${w.rotate}deg)` });
  }
  /** A press on the preview. Returns true if it was for this section. */
  function press(e) {
    if (!open() || !h.clip() || h.busy()) return false;
    const p = h.picture(), at = (ev) => [(ev.clientX - p.left) / p.w, (ev.clientY - p.top) / p.h], [x, y] = at(e);
    if (x < 0 || y < 0 || x > 1 || y > 1) return false;
    if (ui.picking) {
      const g = now() || blank(), img = h.plain(), G = grader("video"), c = document.createElement("canvas"), k = c.getContext("2d");
      c.width = c.height = 7;
      const from = G && ui.node ? G.draw(img, g, { upto: ui.node, person: h.mask(img, g), place: (w, o) => windowAt(w, o, h.moment()) }) : img;
      k.drawImage(from, x * img.width - 3, y * img.height - 3, 7, 7, 0, 0, 7, 7);
      const { data } = k.getImageData(0, 0, 7, 7), sum = [0, 0, 0];
      for (let i = 0; i < data.length; i += 4) for (let j = 0; j < 3; j++) sum[j] += data[i + j] / 49 / 255;
      const [hue, sat] = hueOf(...sum), L = sum[0] * 0.2126 + sum[1] * 0.7152 + sum[2] * 0.0722, near = (v, d) => [round(Math.max(0, v - d)), round(Math.min(1, v + d))];
      ui.picking = false;
      ui.mask = true;
      built = null;
      set("qualifier", sat > 0.08 ? { hue: [Math.round(hue)], width: 20, sat: near(sat, 0.28), lum: near(L, 0.35), soft: 0.2 } : { sat: [0, 0.12], lum: near(L, 0.15), soft: 0.2 });
      return true;
    }
    if (ui.tool !== "window" || !node().window) return false;
    e.preventDefault();
    const m = h.moment(), from = windowAt(node().window, node(), { ...m, zoom: 1 });
    h.drag(e, (ev) => { const [u, v] = at(ev); edit((g, o) => { delete o.track; o.window = { ...o.window, x: round(clamp(from.x + (u - x) / m.zoom, -0.2, 1.2)), y: round(clamp(from.y + (v - y) / m.zoom, -0.2, 1.2)) }; }, `${ui.node}drag`); });
    return true;
  }

  // ---------- the panel ----------
  const looks = el("div", "templates grades"), top = el("div"), nodes = el("div", "nodes"), tools = el("div"), area = el("div", "tool"), scopes = el("div", "scopes"), auto = el("div");
  looks.id = "gradeLooks";
  looks.dataset.folder = "Colour";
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
    ui.node = 0;
    h.change(() => put(k ? gradeFrom(k) : mine() && h.P().grade ? { strength: 1, nodes: [] } : null));
  }
  let pictured; // the video that the small pictures show
  function render(again = false) {
    const g = now(), count = g?.nodes.length || 1;
    // these are also shown in Effects & Presets, which can be open without this panel
    if (pictured !== h.clip()?.mediaId) { pictured = h.clip()?.mediaId; setTimeout(drawLooks, pictured ? 300 : 0); } // the first frame needs a moment
    for (const b of looks.children) b.classList.toggle("on", (g?.look || "") === b.dataset.grade && !!(g?.look || !isActive(g)));
    if (!open()) return;
    ui.node = Math.min(ui.node, count - 1);
    const o = node(), key = JSON.stringify([h.clip()?.id, mine(), count, ui, g?.nodes.map((q) => [q.off, q.name, !!q.window, !!q.qualifier, q.person]), o.window?.shape, !!o.qualifier?.hue, !!o.mixer?.mono, o.lut, Object.keys(o.track || {}), h.P().clips.length, h.busy()]);
    if (!again && key === built) { syncs.forEach((f) => f()); return showWindow(); }
    built = key;
    syncs = [];
    const none = !h.clip();
    if (!grader("video")) return top.replaceChildren(el("p", "hint", "This browser can't use the graphics card (WebGL 2), so colour grading doesn't work here. Try the latest Chrome."));
    const strength = slide("Strength", () => now()?.strength ?? 1, (v) => edit((q) => { q.strength = v; }, "strength"), 0, 1, 1);
    const save = h.button("Save as my look", () => {
      const { look: _, nodes: list, ...rest } = structuredClone(now()), name = GRADES[g.look]?.label;
      h.saveLook(JSON.stringify({ kind: "grade", name: name ? `${name} 2`.slice(0, 24) : "My grade", ...rest, nodes: list.map(({ track: _t, lut: _l, lutMix: _m, auto: _a, match: _x, ...q }) => q) }, null, 1));
    });
    const split = h.button("Before / after", () => { ui.split = !ui.split; render(true); h.repaint(); });
    split.classList.toggle("lit", ui.split);
    split.setAttribute("aria-pressed", ui.split);
    save.disabled = split.disabled = !isActive(g);
    const pair = el("div", "pair");
    pair.append(split, save);
    top.replaceChildren(
      ...(h.P().clips.length > 1 ? [chips({ all: "Whole video", clip: "Only this clip" }, mine() ? "clip" : "all", (k) => {
        if (k === "all" && h.clip().grade) h.change(() => { ui.clip = true; put(null); ui.clip = false; }); // back to the grade of the whole video
        ui.clip = k === "clip";
        render(true);
      })] : []),
      strength, pair,
    );
    const pic = h.input("file", "", () => pic.files[0] && h.task(() => matchPicture(pic.files[0])), { accept: "image/*", className: "sr" }), ask = el("label", "btn", "Match a picture"), both = el("div", "pair");
    ask.append(pic);
    both.append(h.button("Auto colour", () => first(balance(measure(h.plain())), "Auto")), ask);
    auto.replaceChildren(both, ...(h.P().clips.length > 1 ? [h.field("Match this clip to", h.choice({ "": "Choose a clip", ...Object.fromEntries(h.P().clips.map((c, i) => [c.id, `Clip ${i + 1}`]).filter(([id]) => id !== h.clip()?.id)) }, "", (id) => id && h.task(() => matchClip(id))))] : []));
    nodes.replaceChildren(...Array.from({ length: count }, (_, i) => {
      const q = g?.nodes[i] || {}, b = el("button", `${i === ui.node ? "on" : ""}${q.off ? " off" : ""}`, q.name || `Node ${i + 1}`);
      if (q.window || q.qualifier || q.person) b.append(el("small", "", q.person ? "person" : q.window ? "window" : "colour"));
      b.setAttribute("aria-pressed", i === ui.node);
      b.onclick = () => { ui.node = i; ui.mask = false; render(true); h.repaint(); };
      return b;
    }));
    if (count < 8) { const b = el("button", "", "+"); b.title = b.ariaLabel = "Add a node"; b.onclick = () => { edit((q) => { q.nodes.push({}); }); ui.node = (now()?.nodes.length || 1) - 1; render(true); }; nodes.append(b); }
    const row = el("div", "pair");
    row.append(h.button(o.off ? "Switch node on" : "Switch node off", () => edit((q, w) => { if (w.off) delete w.off; else w.off = true; })), h.button(count > 1 ? "Delete node" : "Reset node", () => { edit((q) => { if (q.nodes.length > 1) q.nodes.splice(ui.node, 1); else q.nodes = [{}]; }); render(true); }));
    tools.replaceChildren(row, chips(TOOLS, ui.tool, (k) => { ui.tool = k; ui.picking = ui.mask = false; render(true); h.repaint(); }));
    area.replaceChildren(...build[ui.tool]());
    scopes.replaceChildren(...(ui.scope === "off" ? [] : [scope.c]), chips({ wave: "Waveform", parade: "Parade", vector: "Vector", histogram: "Histogram" }, ui.scope, (k) => { ui.scope = ui.scope === k ? "off" : k; render(true); drawScope(); }));
    for (const part of [top, auto, nodes, tools, area]) for (const c of part.querySelectorAll("button, input, select")) if (none || h.busy()) c.disabled = true;
    syncs.forEach((f) => f());
    showWindow();
  }
  const make = box.querySelector(".make"), folded = el("details", "more");
  folded.open = true;
  folded.append(el("summary", "", "Looks"), looks, make);
  box.append(scopes, folded, top, el("h3", "", "Automatic"), auto, el("h3", "", "Nodes"), nodes, tools, area);

  let shown = false;
  new ResizeObserver(() => { // it comes into view, in its tab or as a panel of its own
    if (open() === shown) return;
    shown = !shown;
    if (shown) render(true);
    showWindow();
    h.repaint();
  }).observe(box);

  return {
    render, renderLooks, use, press, see, showWindow,
    /** What the preview shows besides the grade itself. */
    view: () => (open() && !h.exporting() ? { split: ui.split && !ui.mask ? 0.5 : -1, show: ui.mask && (node().window || node().qualifier || node().person) ? ui.node : -1 } : {}),
  };
}
