// A small stand-in for After Effects' scripting, to run host.jsx without it. It knows the names and value shapes that host.jsx uses and
// stops at anything else, so it finds slips; it can't show whether the picture is right. Used by check.js.
"use strict";
class Prop {
  constructor(name, dims, o = {}) { Object.assign(this, { matchName: name, dims, isSpatial: false, hasMax: false, expression: "", expressionError: "", keys: [], name, ...o }); this.value = o.value; this.propertyValueType = o.type || "N"; }
  get numKeys() { return this.keys.length; }
  test(v) {
    const list = Array.isArray(v) ? v : [v];
    if (this.dims === "any") return v;
    if (this.dims === 0 ? Array.isArray(v) : !Array.isArray(v) || (v.length !== this.dims && !(this.dims === 3 && v.length === 2))) throw new Error(`${this.matchName}: wrong value ${JSON.stringify(v)}`);
    if (list.some((n) => typeof n !== "number" || !Number.isFinite(n))) throw new Error(`${this.matchName}: not a number in ${JSON.stringify(v)}`);
    if (this.min !== undefined && list.some((n) => n < this.min || n > this.max)) throw new Error(`${this.matchName}: ${v} is outside ${this.min} to ${this.max}`);
    return v;
  }
  setValue(v) { if (this.keys.length) throw new Error(`${this.matchName} has keys`); this.value = this.test(v); }
  setValuesAtTimes(t, v) { if (t.length !== v.length) throw new Error("times and values"); t.forEach((x, i) => { if (!Number.isFinite(x)) throw new Error(`${this.matchName}: time ${x}`); this.test(v[i]); this.keys = this.keys.filter((k) => Math.abs(k.t - x) > 1e-4); this.keys.push({ t: x, v: this.dims === 3 && v[i].length === 2 ? [...v[i], 0] : v[i] }); }); this.keys.sort((a, b) => a.t - b.t); }
  setValueAtTime(t, v) { this.setValuesAtTimes([t], [v]); }
  at(i) { if (!(i >= 1 && i <= this.keys.length)) throw new Error(`${this.matchName}: no key ${i}`); return this.keys[i - 1]; }
  keyValue(i) { return this.at(i).v; }
  keyInTemporalEase(i) { this.at(i); return Array(this.isSpatial || this.dims === 0 || this.dims === "any" ? 1 : this.dims).fill(0); }
  setTemporalEaseAtKey(i, a, b) { const n = this.keyInTemporalEase(i).length; if (a.length !== n || b.length !== n) throw new Error(`${this.matchName}: ${n} eases wanted`); }
  setInterpolationTypeAtKey(i, a, b) { this.at(i); if (!a || !b) throw new Error("interpolation"); }
  setSpatialAutoBezierAtKey(i) { if (!this.isSpatial) throw new Error("not spatial"); this.at(i); }
  setSpatialContinuousAtKey(i) { this.setSpatialAutoBezierAtKey(i); }
  setSpatialTangentsAtKey(i, a) { this.setSpatialAutoBezierAtKey(i); if (a.length !== this.at(i).v.length) throw new Error("tangents"); }
}
const P = (dims, o) => (n) => new Prop(n, dims, o), spatial = { isSpatial: true, type: "SPATIAL" };
class Group {
  constructor(name, fixed = {}, can = {}) { this.matchName = this.name = name; this.can = can; this.list = Object.entries(fixed).map(([k, make]) => make(k)); }
  get numProperties() { return this.list.length; }
  property(k) { const p = typeof k === "number" ? this.list[k - 1] : this.list.find((o) => o.matchName === k || o.name === k); if (!p) throw new Error(`${this.matchName} has no property ${k}`); return p; }
  addProperty(k) { if (!this.can[k]) throw new Error(`${this.matchName} can't take ${k}`); const p = this.can[k](k); this.list.push(p); return p; }
  remove() {}
}
const G = (fixed, can) => (n) => new Group(n, fixed, can), effect = (n, list) => () => { const g = new Group(n); g.list = list.map((d, i) => new Prop(`${n}-${i + 1}`, ...(Array.isArray(d) ? d : [d]))); return g; };
const pct = { min: 0, max: 100 };
const EFFECTS = {
  "ADBE Gaussian Blur 2": effect("Blur", [[0, { min: 0, max: 30000 }], "any", 0]), "ADBE Ramp": effect("Ramp", [2, 4, 2, 4, 0, 0, 0]), "ADBE Drop Shadow": effect("Shadow", [4, [0, { hasMax: true, maxValue: 255, min: 0, max: 255 }], 0, [0, { min: 0, max: 30000 }], [0, { min: 0, max: 1000 }], 0]),
  "ADBE Tint": effect("Tint", [4, 4, [0, pct]]), "ADBE Brightness & Contrast 2": effect("BC", [[0, { min: -150, max: 150 }], [0, { min: -50, max: 100 }], 0]), "ADBE Vibrance": effect("Vib", [[0, { min: -100, max: 100 }], 0]), "ADBE Slider Control": effect("Slider", [0]),
};
const shapes = {};
const inner = () => G({}, shapes);
Object.assign(shapes, {
  "ADBE Vector Shape - Group": G({ "ADBE Vector Shape": P("any") }), "ADBE Vector Shape - Rect": G({ "ADBE Vector Rect Size": P(2, { min: 0, max: 1e5 }), "ADBE Vector Rect Position": P(2, spatial), "ADBE Vector Rect Roundness": P(0, { min: 0, max: 1e5 }) }), "ADBE Vector Shape - Ellipse": G({ "ADBE Vector Ellipse Size": P(2), "ADBE Vector Ellipse Position": P(2, spatial) }),
  "ADBE Vector Graphic - Fill": G({ "ADBE Vector Fill Color": P(4, { type: "COLOR", min: 0, max: 1 }) }), "ADBE Vector Graphic - Stroke": G({ "ADBE Vector Stroke Color": P(4, { type: "COLOR", min: 0, max: 1 }), "ADBE Vector Stroke Width": P(0, { min: 0, max: 1000 }), "ADBE Vector Stroke Line Cap": P(0, { min: 1, max: 3 }), "ADBE Vector Stroke Line Join": P(0, { min: 1, max: 3 }) }),
  "ADBE Vector Filter - Trim": G({ "ADBE Vector Trim Start": P(0, pct), "ADBE Vector Trim End": P(0, pct) }),
  "ADBE Vector Filter - Repeater": G({ "ADBE Vector Repeater Copies": P(0), "ADBE Vector Repeater Transform": G({ "ADBE Vector Repeater Position": P(2) }) }),
});
const animator = G({ "ADBE Text Selectors": G({}, { "ADBE Text Selector": G({ "ADBE Text Percent Start": P(0, pct), "ADBE Text Percent Offset": P(0, { min: -100, max: 100 }), "ADBE Text Index Start": P(0), "ADBE Text Index End": P(0), "ADBE Text Range Advanced": G({ "ADBE Text Range Units": P(0), "ADBE Text Range Type2": P(0, { min: 1, max: 4 }), "ADBE Text Range Shape": P(0), "ADBE Text Levels Min Ease": P(0, { min: -100, max: 100 }) }) }) }),
  "ADBE Text Animator Properties": G({}, { "ADBE Text Position 3D": P(3, spatial), "ADBE Text Scale 3D": P(3), "ADBE Text Rotation": P(0), "ADBE Text Opacity": P(0, pct), "ADBE Text Blur": P(2), "ADBE Text Fill Color": P(4) }) });
class CompItem { constructor(o) { Object.assign(this, { frameDuration: 1 / o.frameRate, time: 0, list: [], selected: [], hasVideo: true, hasAudio: false, ...o }); const c = this; this.layers = layers(c); }
  get numLayers() { return this.list.length; } layer(i) { return this.list[i - 1]; } get selectedLayers() { return this.list.filter((l) => l.selected); } openInViewer() {} }
class FootageItem { constructor(o) { Object.assign(this, o); } }
class FileSource { constructor(o) { Object.assign(this, o); } }
class AVLayer {
  constructor(comp, source, kind) {
    const tr = (n) => new Group(n, { "ADBE Anchor Point": P(3, spatial), "ADBE Position": P(3, spatial), "ADBE Scale": P(3), "ADBE Orientation": P(3), "ADBE Rotate X": P(0), "ADBE Rotate Y": P(0), "ADBE Rotate Z": P(0), "ADBE Opacity": P(0, pct) });
    const list = { "ADBE Transform Group": tr, "ADBE Effect Parade": G({}, EFFECTS), "ADBE Mask Parade": G({}, { "ADBE Mask Atom": G({ "ADBE Mask Shape": P("any"), "ADBE Mask Feather": P(2) }) }) };
    if (kind === "shape") { const g = {}; g["ADBE Vector Group"] = G({ "ADBE Vectors Group": inner() }); list["ADBE Root Vectors Group"] = G({}, g); }
    if (kind === "camera") list["ADBE Camera Options Group"] = G({ "ADBE Camera Zoom": P(0, { min: 1, max: 1e6 }) });
    if (kind === "text") list["ADBE Text Properties"] = G({ "ADBE Text Document": P("any", { value: { resetCharStyle() {}, resetParagraphStyle() {} } }), "ADBE Text Animators": G({}, { "ADBE Text Animator": animator }), "ADBE Text More Options": G({ "ADBE Text Anchor Point Option": P(0, { min: 1, max: 4 }) }) });
    if (source?.hasAudio) list["ADBE Audio Group"] = G({ "ADBE Audio Levels": P(2, { min: -192, max: 24 }) });
    this.g = new Group("layer", list);
    Object.assign(this, { comp, source, kind, name: "", startTime: 0, _in: 0, _out: comp.duration, selected: false, threeDLayer: false, stretch: 100, enabled: true, hasVideo: true });
  }
  property(n) { return this.g.property(n); }
  get inPoint() { return this._in; } set inPoint(v) { if (!Number.isFinite(v) || v >= this._out) throw new Error(`${this.name}: inPoint ${v}, outPoint ${this._out}`); this._in = v; }
  get outPoint() { return this._out; } set outPoint(v) { if (!Number.isFinite(v) || v <= this._in) throw new Error(`${this.name}: outPoint ${v}, inPoint ${this._in}`); this._out = v; }
  sourceRectAtTime() { return { width: 100 }; }
  moveToEnd() { const l = this.comp.list; l.splice(l.indexOf(this), 1); l.push(this); }
}
class TextLayer extends AVLayer {}
function layers(c) {
  const add = (l) => { c.list.unshift(l); return l; };
  return { add: (s) => { if (!s) throw new Error("no source"); return add(new AVLayer(c, s)); }, addText: () => add(new TextLayer(c, null, "text")), addShape: () => add(new AVLayer(c, null, "shape")), addCamera: () => add(new AVLayer(c, null, "camera")), addNull: () => add(new AVLayer(c, { parentFolder: null })), addSolid: () => add(new AVLayer(c, {})) };
}
function world({ W = 1080, H = 1920, fps = 30, video = true, picture = true } = {}) {
  const items = [], folder = { name: "AI Video Editor" };
  class FolderItem {}
  const project = { get numItems() { return items.length; }, item: (i) => items[i - 1], items: { addComp(name, w, h, p, duration, frameRate) { if (!(duration > 0) || w < 4) throw new Error("addComp"); const x = new CompItem({ name, width: w, height: h, duration, frameRate, id: items.length + 1 }); items.push(x); return x; }, addFolder: () => folder }, itemByID: (id) => items.find((i) => i.id === id), importFile: (o) => new FootageItem({ hasAudio: true, name: o.file.fsName }) };
  const c = project.items.addComp("My comp", W, H, 1, 30, fps), file = (name) => ({ fsName: `C:\\clips\\${name}`, exists: true });
  if (video) { const f = new FootageItem({ id: 90, name: "talk.mp4", width: 1080, height: 1920, pixelAspect: 1, hasVideo: true, hasAudio: true, duration: 16, file: file("talk.mp4"), mainSource: new FileSource({ isStill: false }) }); items.push(f); const l = c.layers.add(f); l._out = 16; }
  if (picture) { const f = new FootageItem({ id: 91, name: "p.png", width: 900, height: 1100, hasVideo: true, file: file("p.png"), mainSource: new FileSource({ isStill: true, hasAlpha: false }) }); items.push(f); c.layers.add(f); }
  project.activeItem = c;
  const files = new Map();
  function File(path) { this.fsName = path; const at = path.replace(/.*[\\/]/, ""); Object.defineProperty(this, "exists", { get: () => files.has(at) || /\.wav$/.test(at) }); this.open = () => files.has(at); this.read = () => files.get(at); this.close = () => {}; this.remove = () => files.delete(at); }
  function Folder(path) { this.fsName = path; this.exists = true; }
  Folder.temp = { fsName: "/tmp" }; Folder.myDocuments = { fsName: "/docs" };
  const names = (...n) => Object.fromEntries(n.map((x) => [x, x]));
  return { files, items, sandbox: { app: { project, version: "27.0", beginUndoGroup() {}, endUndoGroup() {} }, CompItem, FootageItem, FileSource, AVLayer, TextLayer, FolderItem, File, Folder, $: { getenv: () => "/data" }, Shape: function Shape() {}, KeyframeEase: function KeyframeEase(s, i) { if (!(i >= 0.1 && i <= 100)) throw new Error("ease"); }, ImportOptions: function ImportOptions(f) { this.file = f; },
    KeyframeInterpolationType: names("LINEAR", "BEZIER", "HOLD"), PropertyValueType: { ThreeD_SPATIAL: "SPATIAL", TwoD_SPATIAL: "2S", COLOR: "COLOR" }, MaskMode: names("ADD", "SUBTRACT", "INTERSECT"), ParagraphJustification: names("LEFT_JUSTIFY", "CENTER_JUSTIFY", "RIGHT_JUSTIFY"), AutoOrientType: { NO_AUTO_ORIENT: "NO" } } };
}
module.exports = { world };
