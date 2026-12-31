// Looks that a person adds by pasting code: caption styles, motion scenes and transitions.
// The code is a list of settings (JSON). It is read and checked here and never run as a program.
import { STYLES } from "./core.js?v=34";
import { FONTS } from "./draw.js?v=34";
import { isPath, isPicture } from "./art.js?v=34";
import { ICONS } from "./icons.js?v=34";
import { TRANSITIONS } from "./transitions.js?v=34";
import { TEMPLATES, BACKS } from "./scenes.js?v=34";
import { MOVES } from "./moves.js?v=34";
import { GRADES, LOGS, SLICES, SLIDERS, FINISH, ZONES } from "./grade.js?v=34";
import { KEYS, MODES, MOST, TYPES, WINDOWS } from "./nodes.js?v=34";
import { EFFECTS, FX_MOST } from "./gradefx.js?v=34";

// ---------- what may be in a recipe ----------
// Each rule takes (value, path, problems) and gives back a safe value. A wrong value is reported and left out.
const wrong = (problems, path, what) => { problems.push(path ? `${path}: ${what}` : `The editor ${what}`); };
const num = (lo, hi, other) => (v, path, problems) => {
  if (v == null) return other;
  if (typeof v !== "number" || !Number.isFinite(v)) { wrong(problems, path, `must be a number from ${lo} to ${hi}`); return other; }
  return Math.min(hi, Math.max(lo, v));
};
const pick = (names, other) => (v, path, problems) => {
  if (v == null) return other;
  if (names.includes(v)) return v;
  wrong(problems, path, `${JSON.stringify(v)} is not one of ${names.length > 40 ? "the listed names" : names.join(", ")}`);
  return other;
};
const yes = (other) => (v, path, problems) => {
  if (v == null || typeof v === "boolean") return v ?? other;
  wrong(problems, path, "must be true or false");
  return other;
};
const text = (max, other = "") => (v) => (v == null ? other : String(v).slice(0, max));
const TOKENS = ["main", "ink", "soft", "panel", "bg", "on"];
const color = (other, tokens = []) => (v, path, problems) => {
  if (v == null) return other;
  if (tokens.includes(v)) return v;
  const s = String(v).toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(s)) return s;
  if (/^#[0-9a-f]{3}$/.test(s)) return `#${[...s.slice(1)].map((c) => c + c).join("")}`;
  wrong(problems, path, `must be a colour like "#ff8800"${tokens.length ? ` or one of ${tokens.join(", ")}` : ""}`);
  return other;
};
const list = (rule, min, max, other) => (v, path, problems) => {
  if (v == null) return other;
  if (!Array.isArray(v) || v.length < min) { wrong(problems, path, `must be a list of at least ${min}`); return other; }
  return v.slice(0, max).map((o, i) => rule(o, `${path}[${i}]`, problems)).filter((o) => o != null);
};
const object = (rules, other) => (v, path, problems) => {
  if (v == null) return other;
  if (typeof v !== "object" || Array.isArray(v)) { wrong(problems, path, "must be { ... }"); return other; }
  const unknown = Object.keys(v).filter((k) => !Object.hasOwn(rules, k));
  if (unknown.length) wrong(problems, path, `doesn't know ${unknown.join(", ")}`);
  const out = {};
  for (const [k, rule] of Object.entries(rules)) {
    const value = rule(v[k], path ? `${path}.${k}` : k, problems);
    if (value !== undefined) out[k] = value;
  }
  return out;
};
/** A value that moves over time: a number, or a list of numbers spread evenly from beginning to end. */
const track = (lo, hi) => (v, path, problems) => {
  const all = Array.isArray(v) ? v.slice(0, 8) : v == null ? [] : [v];
  if (!all.length) return undefined;
  if (all.some((n) => typeof n !== "number" || !Number.isFinite(n))) { wrong(problems, path, `must be numbers from ${lo} to ${hi}`); return undefined; }
  return all.map((n) => Math.min(hi, Math.max(lo, n)));
};

const fonts = Object.keys(FONTS);
const colors = list(color(), 2, 4);
const letters = {
  font: pick(fonts), size: num(0.03, 0.6), weight: pick(["bold", "normal"]), color: color(), gradient: colors,
  upper: yes(), italic: yes(), spacing: num(-0.1, 0.6), stretch: num(0.5, 2.5), tilt: num(-30, 30), opacity: num(0, 1),
  outline: object({ color: color("#000000"), width: num(0, 0.3, 0.06) }),
  shadow: object({ color: color("#000000"), opacity: num(0, 1, 0.6), blur: num(0, 1, 0.15), x: num(-0.5, 0.5, 0), y: num(-0.5, 0.5, 0.05) }),
  glow: object({ color: color(), strength: num(0, 1, 0.6) }),
  box: object({ color: color("#000000"), opacity: num(0, 1, 1), radius: num(0, 1, 0.25), pad: num(0, 1, 0.2) }),
};
const move = object({ x: track(-2, 2), y: track(-2, 2), scale: track(0, 6), rotate: track(-720, 720), opacity: track(0, 1), blur: track(0, 1) }, {});
const paint = (other) => color(other, TOKENS);
/** Points of a curve: [[x, y], ...]. */
const points = (to, lo, hi, min = 1) => (v, path, problems) => {
  if (v == null) return undefined;
  if (!Array.isArray(v) || v.length < min || !v.every((p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite))) { wrong(problems, path, `must be a list of at least ${min} points like [[0, ${lo}], [${to}, ${hi}]]`); return undefined; }
  return v.slice(0, 16).map(([x, y]) => [Math.min(to, Math.max(0, x)), Math.min(hi, Math.max(lo, y))]).sort((a, b) => a[0] - b[0]);
};
const range = (v, path, problems) => {
  if (v == null) return undefined;
  if (!Array.isArray(v) || v.length !== 2 || !v.every(Number.isFinite)) { wrong(problems, path, "must be [from, to], from 0 to 1"); return undefined; }
  return v.map((n) => Math.min(1, Math.max(0, n))).sort((a, b) => a - b);
};
const row = (v, path, problems) => {
  if (v == null) return undefined;
  if (!Array.isArray(v) || v.length !== 3 || !v.every(Number.isFinite)) { wrong(problems, path, "must be three numbers"); return undefined; }
  return v.map((n) => Math.min(2, Math.max(-2, n)));
};
const wheel = object({ r: num(-1, 1), g: num(-1, 1), b: num(-1, 1), y: num(-1, 1) });
const zone = object({ exposure: num(-3, 3), saturation: num(0, 2), r: num(-1, 1), g: num(-1, 1), b: num(-1, 1) });
const sliders = (all) => Object.fromEntries(Object.entries(all).map(([k, [, lo, hi]]) => [k, num(lo, hi)]));
const sample = { shape: pick(["circle", "box", "gradient", "pen"], "circle"), x: num(-0.2, 1.2, 0.5), y: num(-0.2, 1.2, 0.45), w: num(0.05, 3), h: num(0.05, 3), rotate: num(-180, 180, 0), soft: num(0, 1), opacity: num(0, 1), invert: yes(), smooth: yes(), join: pick(["add", "subtract", "overlap"]) };
/** A window; one drawn with the pen has points around its middle. */
const windowRule = (v, path, problems) => {
  if (!v || typeof v !== "object") return undefined;
  const { points: _, track: _t, ...rest } = v, w = object(sample)(rest, path, problems);
  const pen = w.shape === "pen";
  if (pen) {
    if (!Array.isArray(v.points) || v.points.length < 3 || !v.points.every((p) => Array.isArray(p) && p.slice(0, 2).length === 2 && p.every(Number.isFinite))) { wrong(problems, `${path}.points`, "a pen shape needs at least three points like [-0.2, -0.3]"); return undefined; }
    w.points = v.points.slice(0, 40).map(([x, y, corner]) => [Math.max(-2, Math.min(2, x)), Math.max(-2, Math.min(2, y)), ...(corner ? [1] : [])]);
  }
  return { ...w, w: w.w ?? (pen ? 1 : 0.6), h: w.h ?? (pen ? 1 : 0.6), soft: w.soft ?? (pen ? 0.05 : 0.3) };
};
const nodeId = (v) => (v == null ? undefined : String(v).slice(0, 8));
const effectRule = (v, path, problems) => {
  if (!v || !Object.hasOwn(EFFECTS, v.type)) { wrong(problems, `${path}.type`, `must be one of ${Object.keys(EFFECTS).join(", ")}`); return undefined; }
  const { type, ...rest } = v;
  return { type, ...object({ off: yes(), ...Object.fromEntries(Object.entries(EFFECTS[type].args).map(([k, a]) => [k, typeof a[1] === "string" ? color() : num(a[1], a[2])])) })(rest, path, problems) };
};
const gradeNode = object({
  id: nodeId, type: pick(Object.keys(TYPES)), mode: pick([...Object.keys(MODES), ...Object.keys(KEYS)]), from: (v) => (Array.isArray(v) ? v.slice(0, 12).map(nodeId) : nodeId(v)), keyFrom: nodeId, keyFlip: yes(), amount: num(0, 1),
  at: (v) => (Array.isArray(v) && v.length === 2 && v.every(Number.isFinite) ? v.map((n) => Math.max(-9999, Math.min(9999, n))) : undefined),
  windows: (v, path, problems) => (Array.isArray(v) ? v.slice(0, WINDOWS).map((w, i) => windowRule(w, `${path}[${i}]`, problems)).filter(Boolean) : undefined),
  fx: (v, path, problems) => (Array.isArray(v) ? v.slice(0, FX_MOST).map((x, i) => effectRule(x, `${path}[${i}]`, problems)).filter(Boolean) : undefined),
  log: pick(Object.keys(LOGS)), only: pick(["r", "g", "b", "light", "colour"]),
  slices: object(Object.fromEntries(Object.keys(SLICES).map((k) => [k, object({ hue: num(-1, 1), sat: num(-1, 1), dense: num(-1, 1) })]))),
  name: (v) => (v == null ? undefined : String(v).slice(0, 16)), off: yes(), ...sliders(SLIDERS),
  lift: wheel, gamma: wheel, gain: wheel, offset: wheel, low: wheel, mid: wheel, high: wheel,
  zones: object(Object.fromEntries(ZONES.map((z) => [z, zone]))),
  curve: points(1, 0, 1, 2), curveR: points(1, 0, 1, 2), curveG: points(1, 0, 1, 2), curveB: points(1, 0, 1, 2),
  hueHue: points(360, -1, 1), hueSat: points(360, -1, 1), hueLum: points(360, -1, 1), lumSat: points(1, -1, 1), satSat: points(1, -1, 1),
  warp: list(object({ hue: num(0, 360, 0), sat: num(0, 1, 0.5), toHue: num(0, 360, 0), toSat: num(0, 1, 0.5) }), 1, 30),
  mixer: object({ mono: yes(), r: row, g: row, b: row }),
  qualifier: object({ hue: (v, path, problems) => { const h = num(0, 360)(Array.isArray(v) ? v[0] : v, path, problems); return h === undefined ? undefined : [h]; }, width: num(3, 120), sat: range, lum: range, soft: num(0, 1), clean: num(0, 1), fill: num(0, 1), blur: num(0, 1), grow: num(-1, 1), invert: yes() }),
  window: windowRule,
  person: pick(["in", "out"]),
});

const RULES = {
  caption: object({
    kind: text(20), name: text(24, "My style"), maxWords: num(1, 10, 4), arrange: pick(["lines", "keyline", "stacked"], "lines"),
    align: pick(["left", "center", "right"], "center"), width: num(0.3, 0.95, 0.86), lineGap: num(0.6, 2, 1.1), tilt: num(-30, 30, 0), y: num(0.05, 0.95),
    text: object(letters, {}), words: list(object(letters), 1, 10), behind: yes(false), key: object(letters), active: object({ ...letters, pop: num(0.8, 1.6) }),
    mark: object({ type: pick(["underline", "strike", "marker", "circle"], "underline"), color: color(), on: pick(["key", "active"], "key"), width: num(0.02, 0.3, 0.08) }),
    box: letters.box,
    enter: pick(["none", "fade", "blur", "pop", "rise", "drop", "slide", "type", "zoom", "swing"], "fade"), enterTime: num(0.05, 1, 0.2), zoom: num(1, 1.3, 1),
  }),
  transition: object({
    kind: text(20), name: text(24, "My transition"), ease: pick(["linear", "in", "out", "inout", "back"], "inout"), top: pick(["old", "new"], "new"),
    old: move, new: move, background: color("#000000"),
    mask: object({ shape: pick(["left", "right", "up", "down", "diagonal", "circle", "diamond", "blinds", "tiles"], "left"), count: num(2, 14, 6) }),
    panels: object({ colors: list(color(), 1, 4, ["#ffffff"]), from: pick(["left", "right", "up", "down"], "left"), slant: num(-0.6, 0.6, 0) }),
    flash: object({ color: color("#ffffff"), at: num(0, 1, 0.4), strength: num(0, 1, 0.8), width: num(0.05, 1, 0.4) }),
    split: num(0, 1, 0), shake: num(0, 1, 0), slices: num(0, 1, 0), smear: num(0, 1, 0), smearWay: pick(["sideways", "upright"], "sideways"),
  }),
  text: object({
    kind: text(20), name: text(24, "My text"), by: pick(["letters", "words", "lines", "all"], "words"), ease: pick(["out", "back", "bounce", "step"], "out"),
    dur: num(0.03, 4, 0.6), each: num(0, 1, 0.08), loop: yes(false),
    from: object({ x: num(-6, 6), y: num(-6, 6), scale: num(0, 600), rotate: num(-720, 720), opacity: num(0, 100), blur: num(0, 2), tracking: num(-200, 2000) }, {}),
  }),
  grade: object({ kind: text(20), name: text(24, "My colours"), strength: num(0, 1, 1), out: nodeId, nodes: list(gradeNode, 1, MOST, []), ...sliders(FINISH) }),
  scene: object({
    kind: text(20), name: text(24, "My scene"), bg: color("#0b0d12"), bg2: color(), color: color("#5b8cff"), back: pick(Object.keys(BACKS), "plain"), captions: yes(false),
    over: yes(false), dim: num(0, 0.8, 0), cam: list(object({ at: num(0, 60, 0), x: num(-1, 1, 0), y: num(-1, 1, 0), zoom: num(0.5, 3, 1) }), 1, 8),
    items: list(object({
      type: pick(["text", "box", "circle", "line", "icon", "image", "bar", "ring", "picture", "path", "cursor"], "box"), x: num(-1.5, 1.5, 0), y: num(-1.5, 1.5, 0), x2: num(-1.5, 1.5, 0), y2: num(-1.5, 1.5, 0),
      w: num(0.005, 3), h: num(0.005, 3), size: num(0.01, 1.2), text: text(200), font: pick(fonts, "inter"), weight: pick(["bold", "normal"], "bold"),
      align: pick(["left", "center", "right"], "center"), color: paint(), gradient: list(paint(), 2, 4), border: paint(), thick: num(0.001, 0.2, 0.006), radius: num(0, 1, 0.15),
      opacity: num(0, 1, 1), rotate: num(-180, 180, 0), glow: num(0, 1, 0), shadow: num(0, 1, 0), icon: pick(Object.keys(ICONS), "star"), value: num(0, 1, 0.7),
      enter: pick(["none", "fade", "pop", "rise", "drop", "left", "right", "grow", "type", "count", "spin", "blur"], "fade"), at: num(0, 60, 0), time: num(0.05, 3, 0.4),
      art: (v) => (isPicture(v) && v !== "drawn" ? v : undefined), d: (v) => (isPath(v) ? v : undefined), filled: yes(false), until: num(0, 60), clicks: list(num(0, 60), 1, 12),
      to: list(object({ at: num(0, 60, 0), time: num(0.05, 3, 0.55), x: num(-1.5, 1.5), y: num(-1.5, 1.5), w: num(0.005, 3), h: num(0.005, 3), size: num(0.01, 1.2), scale: num(0, 5), rotate: num(-360, 360), opacity: num(0, 1), value: num(0, 1) }), 1, 12),
      loop: pick(["none", "float", "pulse", "spin", "blink", "drift"], "none"),
    }), 1, 40, []),
  }),
};
export const KINDS = { caption: "Caption", scene: "Motion", transition: "Transition", text: "Text", grade: "Colour" };

/** The JSON inside an answer: a code block, or else the first { ... } in it. */
function findJson(answer) {
  const block = answer.match(/```(?:json)?\s*([\s\S]*?)```/i), s = block ? block[1] : answer, from = s.indexOf("{");
  if (from < 0) return null;
  let depth = 0, quoted = false;
  for (let i = from; i < s.length; i++) {
    if (quoted) { if (s[i] === "\\") i++; else if (s[i] === '"') quoted = false; }
    else if (s[i] === '"') quoted = true;
    else if (s[i] === "{") depth++;
    else if (s[i] === "}" && !--depth) return s.slice(from, i + 1);
  }
  return s.slice(from);
}

/** Read pasted code. Returns { recipe, problems }; recipe is null if nothing in it can be used. */
export function readRecipe(answer, kind) {
  const code = findJson(answer);
  if (!code) return { recipe: null, problems: ["There is no code in this. Paste the whole answer from the AI."] };
  let raw;
  try { raw = JSON.parse(code); } catch (err) { return { recipe: null, problems: [`The code is broken or not complete (${err.message}).`] }; }
  const is = Object.hasOwn(KINDS, raw.kind) ? raw.kind : kind, problems = [];
  const recipe = { ...RULES[is](raw, "", problems), kind: is };
  if (is === "scene" && !recipe.items.length) return { recipe: null, problems: [...problems, "items: a scene needs at least one item"] };
  if (is === "text" && !Object.keys(recipe.from).length) return { recipe: null, problems: [...problems, "from: say how the text differs at the start, for example { \"y\": 0.8, \"opacity\": 0 }"] };
  if (is === "grade" && !recipe.nodes.some((o) => Object.keys(o).some((k) => !["name", "id", "from", "type", "mode", "at"].includes(k))) && !Object.keys(FINISH).some((k) => recipe[k])) return { recipe: null, problems: [...problems, "nodes: say what to change, for example [{ \"contrast\": 1.1, \"temp\": 0.2 }]"] };
  if (is === "transition") {
    // it has to begin on the old picture and end on the new one, or the video jumps
    const rest = { x: 0, y: 0, scale: 1, rotate: 0, opacity: 1, blur: 0 };
    for (const [k, v] of Object.entries(recipe.old)) if (k !== "opacity" && v[0] !== rest[k]) recipe.old[k] = [rest[k], ...v];
    for (const [k, v] of Object.entries(recipe.new)) if (v.at(-1) !== rest[k] && !(k === "rotate" && v.at(-1) % 360 === 0)) recipe.new[k] = [...v, rest[k]];
  }
  return { recipe, problems };
}

// ---------- scenes that Claude designs for one video ----------
const SIZES = { w: (o) => (o.type === "text" ? 0.9 : 0.3), h: (o) => (o.type === "bar" ? 0.03 : 0.3), size: (o) => (o.type === "text" ? 0.1 : 0.2), scale: () => 1, rotate: () => 0, opacity: () => 1, value: () => 0.7, x: () => 0, y: () => 0 };
/** An item with "to" (where it goes, and when) as one with keyframes. */
function withKeys({ to, ...o }) {
  if (!to) return o;
  const keys = {};
  for (const { at, time, ...next } of [...to].sort((a, b) => a.at - b.at)) for (const [k, v] of Object.entries(next)) {
    const list = keys[k] ||= [{ t: 0, v: o[k] ?? SIZES[k](o) }], from = Math.max(at, list.at(-1).t + 0.02);
    list.push({ t: from, v: list.at(-1).v, ease: true }, { t: from + time, v, ease: true });
  }
  return { ...o, keys };
}
/** The graphic for a "design" scene of a plan, or null when nothing in it can be used. */
export function designed({ items, name, over, dim, camera, ...g }) {
  const { recipe } = readRecipe(JSON.stringify({ kind: "scene", name: name || "Designed scene", ...(g.bg && { bg: g.bg }), ...(g.color && { color: g.color }), over: !!over, dim: dim || 0, ...(camera?.length && { cam: camera }), items }), "scene");
  if (!recipe) return null;
  recipe.items = recipe.items.map(withKeys);
  return { ...g, tpl: "design", recipe, texts: recipe.items.filter((o) => o.type === "text").map((o) => o.text) };
}

// ---------- the saved ones ----------
const SHELF = "my-looks";
export const mine = new Map(); // id -> recipe

/** Make a recipe usable everywhere a built-in look is. */
export function register(id, r, group = "Mine") {
  if (r.kind === "transition") TRANSITIONS[id] = r.name;
  else if (r.kind === "text") MOVES[id] = { label: r.name, by: r.by, ease: r.ease, dur: r.dur, each: r.each, from: r.from, ...(r.loop && { loop: true }) };
  else if (r.kind === "grade") GRADES[id] = { label: r.name, recipe: r };
  else if (r.kind === "scene") {
    const fields = [...(r.items.some((o) => o.type === "text") ? ["texts"] : []), ...(r.items.some((o) => o.type === "image") ? ["image"] : [])];
    TEMPLATES[id] = {
      label: r.name, group, fields, captions: r.captions, recipe: r, look: { bg: r.bg, bg2: r.bg2 || null, color: r.color, back: r.back },
      start: { y: 0.5, texts: r.items.filter((o) => o.type === "text").map((o) => o.text) },
    };
  } else {
    STYLES[id] = styleOf(r);
  }
}
/** The caption style of a recipe. start: what its settings begin with, to tell later what was changed in the editor. */
export function styleOf(r) {
    const { text: t, key = {}, active = {} } = r, glow = Math.max(t.glow?.strength || 0, key.glow?.strength || 0, active.glow?.strength || 0);
    const start = { font: t.font || "inter", color: t.color || t.gradient?.[0] || "#ffffff", upper: !!t.upper, glow };
    start.highlight = key.color || key.gradient?.[0] || active.color || start.color;
    return { label: r.name, layout: "custom", maxWords: Math.round(r.maxWords), zoom: r.zoom, whoosh: false, y: r.y, recipe: r, ...start, start };
}
export const recipeFonts = (r) => (!r || r.kind === "text" || r.kind === "grade" ? [] : r.kind === "scene" ? r.items.map((o) => o.font) : [r.text, r.key, r.active, ...(r.words || [])].map((o) => o?.font)).filter(Boolean);

function keep() {
  try { localStorage.setItem(SHELF, JSON.stringify([...mine])); return true; } catch { return false; } // private window or full
}
/** Save a recipe, new or over an old one. Returns its id. */
export function saveRecipe(recipe, id = `my-${crypto.randomUUID().slice(0, 13)}`) {
  mine.set(id, recipe);
  register(id, recipe);
  return { id, kept: keep() };
}
/** Takes it off the shelf. A video that already uses it keeps it until the page is closed. */
export function dropRecipe(id) {
  mine.delete(id);
  keep();
}
try {
  for (const [id, saved] of JSON.parse(localStorage.getItem(SHELF) || "[]")) {
    const { recipe } = readRecipe(JSON.stringify(saved), saved.kind); // checked again, in case the rules have changed
    if (recipe && /^my-[\w-]+$/.test(id)) { mine.set(id, recipe); register(id, recipe); }
  }
} catch (err) { console.error(err); }

// ---------- what to ask Claude or another AI ----------
const FONT_LIST = Object.entries(FONTS).map(([k, f]) => `${k} (${f.label}${f.note ? `, ${f.note}` : ""})`).join(", ");
const LETTERS = `{
  "font": one of FONTS, "size": 0.03-0.6 (part of the short side of the video; normal captions are 0.07-0.1), "weight": "bold" | "normal",
  "color": "#rrggbb", "gradient": ["#top", "#bottom"] (instead of one colour), "upper": true for capitals, "italic": true,
  "spacing": -0.1 to 0.6 (between letters), "stretch": 0.5-2.5 (taller letters), "tilt": -30 to 30 degrees, "opacity": 0-1,
  "outline": {"color", "width": 0-0.3}, "shadow": {"color", "opacity": 0-1, "blur": 0-1, "x": -0.5 to 0.5, "y": -0.5 to 0.5},
  "glow": {"color", "strength": 0-1}, "box": {"color", "opacity": 0-1, "radius": 0-1, "pad": 0-1} (behind the word)
}`;
const FX_LIST = Object.entries(EFFECTS).map(([k, x]) => `${k} (${Object.entries(x.args).map(([a, r]) => `${a} ${typeof r[1] === "string" ? "#rrggbb" : `${r[1]} to ${r[2]}`}`).join(", ")})`).join("; ");
const SPEC = {
  caption: `{
  "kind": "caption", "name": short name,
  "maxWords": 1-10 words on screen at a time,
  "arrange": "lines" (words flow in lines) | "keyline" (the key word has its own line, small words above and below) | "stacked" (each word its own line),
  "align": "left" | "center" | "right", "width": 0.3-0.95 of the video, "lineGap": 0.6-2, "tilt": -30 to 30 degrees, "y": 0.05-0.95 (height in the video, 0 is the top),
  "text": LETTERS for all words,
  "words": [LETTERS, ...] if words differ by their place: what is different for the first word, the second, and so on, then from the beginning again,
  "behind": true if the text is partly hidden behind the person,
  "key": LETTERS that are different for the most important word (leave out what is the same),
  "active": LETTERS that are different for the word being spoken now, and "pop": 0.8-1.6 its size (font and size stay the same); leave "active" out if the spoken word does not change,
  "mark": {"type": "underline" | "strike" | "marker" | "circle", "color", "on": "key" | "active", "width": 0.02-0.3},
  "box": {"color", "opacity", "radius", "pad"} behind the whole caption,
  "enter": "none" | "fade" | "pop" | "rise" | "drop" | "slide" | "type" | "zoom" | "swing" (how each word appears as it is spoken), "enterTime": 0.05-1 seconds,
  "zoom": 1-1.3 (the video zooms on every other caption)
}
LETTERS is:
${LETTERS}
FONTS: ${FONT_LIST}. Choose the one closest to the picture.

Example:
{"kind":"caption","name":"Lime pop","maxWords":4,"arrange":"keyline","lineGap":0.95,"y":0.7,"text":{"font":"inter","size":0.07,"weight":"normal","color":"#ffffff","shadow":{"color":"#000000","blur":0.2}},"key":{"size":0.2,"weight":"bold","color":"#d4f53c","glow":{"strength":0.5}},"enter":"pop","enterTime":0.2}`,
  transition: `{
  "kind": "transition", "name": short name,
  "old": MOVE for the picture that leaves, "new": MOVE for the picture that comes in, "top": "new" | "old" (which one is in front), "ease": "linear" | "in" | "out" | "inout" | "back",
  "background": "#rrggbb" seen where neither picture is,
  "mask": {"shape": "left" | "right" | "up" | "down" | "diagonal" | "circle" | "diamond" | "blinds" | "tiles", "count": 2-14} the new picture is uncovered in this shape,
  "panels": {"colors": ["#rrggbb", ...up to 4], "from": "left" | "right" | "up" | "down", "slant": -0.6 to 0.6} coloured sheets that sweep across and hide the change,
  "flash": {"color", "at": 0-1, "strength": 0-1, "width": 0.05-1},
  "split": 0-1 red and blue edges, "shake": 0-1, "slices": 0-1 torn strips, "smear": 0-1 motion blur, "smearWay": "sideways" | "upright"
}
MOVE is {"x", "y", "scale", "rotate", "opacity", "blur"}. Each is a list of 1 to 8 numbers spread evenly from beginning to end: x and y in widths and heights of the video (1 is one whole screen to the right or down), scale 1 is normal, rotate in degrees, opacity 0-1, blur 0-1.
The old picture begins at x 0, y 0, scale 1. The new picture ends there. Leave out what is not needed. It lasts about 0.4 seconds.

Example:
{"kind":"transition","name":"Spin push","ease":"inout","old":{"scale":[1,1.8],"rotate":[0,25],"opacity":[1,1,0]},"new":{"scale":[0.6,1],"rotate":[-25,0],"opacity":[0,1,1]},"smear":0.4,"flash":{"color":"#ffffff","at":0.5,"strength":0.3}}`,
  text: `{
  "kind": "text", "name": short name,
  "by": "letters" | "words" | "lines" | "all" (what moves as one piece), "dur": 0.03-4 seconds that each piece takes, "each": 0-1 seconds between one piece and the next,
  "ease": "out" (soft landing) | "back" (goes a little too far and comes back) | "bounce" | "step" (appears at once, as on a typewriter),
  "loop": true only for a movement that never ends, such as a wave: each piece then swings to both sides of its place, and "dur" is one swing,
  "from": how a piece differs from its place at the start; leave out what does not change:
    {"x", "y": -6 to 6 letter heights (y below 0 is above), "scale": 0-600 percent, "rotate": -720 to 720 degrees, "opacity": 0-100 percent, "blur": 0-2 letter heights, "tracking": -200 to 2000 (space between letters, in thousandths of the letter height)}
}
The font and colour are chosen in the editor, not here.

Example:
{"kind":"text","name":"Tumble","by":"letters","ease":"back","dur":0.6,"each":0.05,"from":{"y":-1.2,"rotate":-60,"opacity":0}}`,
  grade: `{
  "kind": "grade", "name": short name, "strength": 0-1 (normally 1),
  "nodes": [NODE, ...] up to 24, each one works on the result of the one before; one node is enough for most looks, more nodes for parts of the picture,
  "vignette": -1 to 1 (above 0 is dark edges), "glow": 0-1, "grain": 0-1
}
NODE is, with everything optional:
{
  "exposure": -3 to 3 stops, "temp": -1 (blue) to 1 (warm), "tint": -1 (green) to 1 (magenta), "contrast": 0-2 (1 is unchanged), "pivot": 0.1-0.9, "saturation": 0-2 (1 is unchanged), "boost": -1 to 1 (saturation of pale colours), "hue": -180 to 180, "shadows": -1 to 1, "highlights": -1 to 1,
  "lift", "gamma", "gain", "offset": WHEEL for the darkest parts, the middle, the brightest parts, everything,
  "low", "mid", "high": WHEEL that only reaches shadows, midtones, highlights (log wheels), "lowRange": 0.05-0.6 and "highRange": 0.4-0.95 where they end and start,
  "zones": {"black", "dark", "shadow", "light", "highlight", "specular"}, each {"exposure": -3 to 3, "saturation": 0-2, "r", "g", "b": -1 to 1},
  "curve", "curveR", "curveG", "curveB": [[in, out], ...] from 0 to 1; [[0,0],[1,1]] is unchanged, [0,0.08] as first point gives faded blacks,
  "hueHue", "hueSat", "hueLum": [[hue 0-360, -1 to 1], ...] turn that hue (1 is 60 degrees on), make it stronger or weaker, lighter or darker; 0 is unchanged. Hues: 0 red, 25 skin, 60 yellow, 120 green, 180 cyan, 220 sky, 300 magenta. Also give points with 0 for the hues that must stay,
  "lumSat", "satSat": [[brightness or saturation 0-1, -1 to 1], ...] change of saturation,
  "warp": [{"hue", "sat", "toHue", "toSat"}] pull one colour to another (hue 0-360, sat 0-1),
  "mixer": {"r": [r, g, b], "g": [r, g, b], "b": [r, g, b]} or {"mono": true, "r": [r, g, b]} for black and white,
  "slices": {"red", "skin", "yellow", "green", "cyan", "blue", "magenta"}, each {"hue": -1 to 1, "sat": -1 to 1, "dense": -1 to 1 (deeper and darker)},
  "log": "slog3" | "clog3" | "vlog" | "logc3" | "dlog" | "hlg" only on the first node and only if my video is flat, grey log video from such a camera,
  "midDetail": -1 to 1, "sharpen": 0-1, "blur": 0-1, "denoise": 0-1,
  "qualifier": {"hue": 0-360, "width": 3-120, "sat": [from, to], "lum": [from, to], "soft": 0-1, "invert": true} the node only changes these colours,
  "windows": [WINDOW, ...] the node only works in them; WINDOW is {"shape": "circle" | "box" | "gradient" | "pen", "x", "y": middle from 0 to 1, "w", "h": 0.05-2.5 of the short side, "rotate", "soft": 0-1, "invert": true, "join": "add" | "subtract" | "overlap" with the windows before it}. A gradient works above its line. A pen shape has "points": [[x, y], ...] around its middle in short sides of the picture, "smooth": true for a round outline, and w and h 1,
  "person": "in" | "out" the node only changes the person, or only the background,
  "amount": 0-1 how much of the node is used,
  "fx": [{"type": EFFECT, its settings}, ...] up to 6 effects, only if the picture shows them. EFFECT and settings: ${FX_LIST}
}
Nodes can also branch. Then give every node an "id", say with "from" which node's result it works on ("source" is the video), and join branches with {"id", "type": "parallel" (changes are added) or "layer" (later ones lie on top; "mode": ${Object.keys(MODES).join(", ")}), "from": [ids]}. "keyFrom": id also uses the mask of that node, with "keyFlip": true everything outside it. "out" next to "nodes" is the id of the last node. Only branch when a simple list can't do it.
WHEEL is {"r", "g", "b": -1 to 1, "y": -1 to 1 for brightness}. Small numbers are strong: 0.03 to 0.12 is normal. Keep r + g + b near 0.

Example:
{"kind":"grade","name":"Warm evening","nodes":[{"temp":0.25,"contrast":1.1,"lift":{"r":-0.05,"g":0,"b":0.06},"gain":{"r":0.06,"g":0.01,"b":-0.07},"hueSat":[[30,0.1],[120,-0.4],[220,0]]},{"person":"out","exposure":-0.4}],"vignette":0.25,"grain":0.1}`,
  scene: `{
  "kind": "scene", "name": short name,
  "bg": "#rrggbb", "bg2": "#rrggbb" (optional, the background fades to it), "color": "#rrggbb" the main colour, "back": "glow" | "grid" | "dots" | "plain",
  "captions": true if spoken captions still fit below it,
  "items": [ITEM, ...] up to 40, the first is at the back
}
ITEM is:
{
  "type": "text" | "box" | "circle" | "line" | "icon" | "image" (a picture the user adds) | "bar" (progress) | "ring" (progress),
  "x", "y": its middle, measured from the middle of the screen; 1 is the short side of the video, so a phone video goes from x -0.5 to 0.5 and y -0.88 to 0.88. Keep things within x -0.45 to 0.45 and y -0.6 to 0.6,
  "w", "h": size of a box, bar or image, and the widest a text may be; "size": height of letters, or size of a circle, ring or icon; "x2", "y2": the end of a line,
  "text": the words (\\n for a new line), "font": one of FONTS, "weight": "bold" | "normal", "align": "left" | "center" | "right" (then x is that edge),
  "color": fill, "gradient": [colours], "border": colour, "thick": 0.001-0.2 of a border, line or ring, "radius": 0-1 (1 is fully round), "opacity": 0-1, "rotate": degrees, "glow": 0-1, "shadow": 0-1,
  "icon": one of ICONS, "value": 0-1 for bar and ring,
  "enter": "none" | "fade" | "pop" | "rise" | "drop" | "left" | "right" | "grow" | "type" | "count" (a number counts up) | "spin", "at": seconds before it appears (0-6), "time": seconds it takes,
  "loop": "none" | "float" | "pulse" | "spin" | "blink" | "drift"
}
A colour is "#rrggbb" or one of: "main" (the main colour), "ink" (readable on the background), "soft" (quieter text), "panel" (cards), "bg", "on" (readable on main). Prefer these names, so that the user can recolour the scene. Scenes last about 3 seconds, so everything should be in by 1.5.
FONTS: ${FONT_LIST}.
ICONS: ${Object.keys(ICONS).join(", ")}.

Example:
{"kind":"scene","name":"Goal card","bg":"#0b1020","color":"#7aa8ff","back":"glow","items":[{"type":"box","x":0,"y":0,"w":0.8,"h":0.5,"color":"panel","border":"main","radius":0.12,"shadow":0.5,"enter":"rise"},{"type":"icon","icon":"target","x":0,"y":-0.12,"size":0.14,"color":"main","enter":"pop","at":0.2},{"type":"text","text":"New goal","x":0,"y":0.08,"w":0.7,"size":0.11,"color":"ink","enter":"rise","at":0.35}]}`,
};
const WHAT = { caption: "caption style", scene: "animated scene (motion graphic)", transition: "transition between two shots", text: "text animation", grade: "colour grade" };
export const promptFor = (kind) => `I use a video editor that reads JSON recipes. Look closely at the picture(s) I send with this message and write a recipe for a ${WHAT[kind]} that looks as close to them as possible.${kind === "transition" ? " If there are several pictures, they are moments of one transition in order. If I describe the movement in words, follow that." : ""}${kind === "grade" ? " The first picture has the colours I want. If there is a second one, it is a frame of my own video: work out what turns its colours into those of the first. If there is only one, write the grade for a normal, neutral video. If I describe the look in words, follow that." : ""}

Look at: ${{ caption: "letter shapes, sizes compared with each other, colours, how the words are arranged, outline, shadow, glow, boxes and marks", scene: "background, colours, the shapes and where they are, text sizes, cards, icons, and what would move", transition: "which way things move, zoom, turn, blur, shapes that uncover the picture, coloured sheets and flashes", text: "what moves as one piece (letters, words or lines), which way it comes in, turn, size, blur, fading and rhythm. If I describe the movement in words, follow that", grade: "how dark the blacks and how bright the whites are, contrast, the colour of shadows, midtones and highlights apart, how strong each colour is, which way greens, blues and skin are turned, dark edges, glow and grain. Skin must stay natural unless the picture shows otherwise" }[kind]}. Use only the settings below; anything else is ignored. If the picture shows something they can't do, choose the nearest thing. Take the look, not somebody's logo or name.

Answer with one JSON code block and nothing before it.

${SPEC[kind]}`;
