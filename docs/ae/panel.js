// The panel inside After Effects. It shows the editor's looks, makes a plan of the chosen one and hands it to the installed part
// (after-effects/shell.js), which builds the layers.
import { STYLES, chunkWords, captionAt, retimeText } from "../core.js?v=34";
import { drawCaption, isLight, loadFonts } from "../draw.js?v=34";
import { TEMPLATES, BACKS, drawScene } from "../scenes.js?v=34";
import { TRANSITIONS, drawTransition } from "../transitions.js?v=34";
import "../captions.js?v=34";
import { KINDS as ALL_KINDS, mine, promptFor, readRecipe, recipeFonts } from "../recipe.js?v=34";
import { loadLibrary, offered, shared, shareRecipe, signedInAs, signIn, signOut } from "../library.js?v=34";
import { ICONS } from "../icons.js?v=34";
import { hinglishWords } from "../hinglish.js?v=34";
import { transcribe, hindiTip } from "../media.js?v=34";
import { place } from "../place.js?v=34";
import { MOVES, drawMove } from "../moves.js?v=34";
import { drawTry } from "../tryout.js?v=34";
import { findBeats } from "./beats.js?v=34";
import { agentSheet } from "./agent.js?v=34";
import { captionLook, captionPlan, scenePlan, sceneSettings, spread, transitionPlan } from "./plan.js?v=34";

const $ = (id) => document.getElementById(id);
function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

// ---------- talking to After Effects ----------
let asked = 0;
const waiting = new Map();
addEventListener("message", ({ source, data }) => {
  const w = source === parent && data && waiting.get(data.answer);
  if (!w) return;
  waiting.delete(data.answer);
  if (data.error) w.reject(new Error(data.error)); else w.resolve(data.value);
});
const ask = (what, more) => new Promise((resolve, reject) => {
  if (parent === window) return reject(new Error("Open this panel inside After Effects."));
  const id = ++asked;
  waiting.set(id, { resolve, reject });
  parent.postMessage({ ask: what, id, ...more }, "*");
});
/** The open comp, or the size of a reel if there is none. */
async function comp() {
  const c = await ask("info");
  return { ...c, W: c.W || 1080, H: c.H || 1920, fps: c.fps || 30 };
}

function say(text, bad = false) {
  $("status").hidden = !text;
  $("status").className = bad ? "bad" : "";
  $("status").textContent = text;
}
let busy = false;
/** One job at a time. fn gives the text to show at the end, or nothing if it has shown its own. */
async function job(start, fn) {
  if (busy) return;
  busy = true;
  document.body.querySelectorAll("#sheet .btn").forEach((b) => { b.disabled = !b.classList.contains("stop"); });
  say(start);
  await new Promise((r) => setTimeout(r, 30)); // lets the text appear before the work starts
  try { const done = await fn(); if (done) say(done); } catch (err) { console.error(err); say(err.message, true); }
  busy = false;
  document.body.querySelectorAll("#sheet .btn").forEach((b) => { b.disabled = false; });
}
const OLD_PLUGIN = "This needs the new plugin. Close After Effects, get the ZIP from vertex0000.github.io/ai-video-editor and run its installer. It also brings the fonts.";
async function build(plan) {
  const { comp: name, missing } = await ask("build", { plan });
  say(`${plan.name} is in "${name}".`);
  if (!missing?.length) return;
  $("status").append(" These fonts are not on this computer, so After Effects used another one. Close After Effects, run the plugin's installer (it brings the fonts), then add the look again: ");
  missing.forEach((f, i) => { const b = el("button", "", f); b.onclick = () => ask("font", { name: f }).catch(() => {}); $("status").append(i ? ", " : "", b); });
}

// ---------- the small pictures ----------
const PW = 270, PH = 480;
const moon = place(true, PW, PH), sun = place(false, PW, PH);
const sample = spread("Your words look like this", 0.1, 0.32);

// ---------- the types of looks. A new type is one more entry here ----------
const TYPES = {
  scene: {
    label: "Motion", looks: TEMPLATES, name: (id) => TEMPLATES[id].label, words: (id) => `motion scene ${TEMPLATES[id].group}`, length: 3.2, rest: 2.2,
    draw(ctx, id, t) { const g = sceneSettings(id); ctx.drawImage(moon, 0, 0); ctx.fillStyle = g.bg; ctx.globalAlpha = isLight(g.bg) ? 0.72 : 0.4; ctx.fillRect(0, 0, PW, PH); ctx.globalAlpha = 1; drawScene(ctx, { x: 0.5, y: 0.5, size: 1, tilt: 0, ...sceneSettings(id), ...TEMPLATES[id].thumb, y: 0.5, tpl: id, start: 0, end: 3.2 }, t, PW, PH, null, true); },
    sheet: sceneSheet,
  },
  caption: {
    label: "Captions", looks: STYLES, name: (id) => STYLES[id].label, words: () => "captions subtitles text", length: 2.2, rest: 1.3,
    draw(ctx, id, t) {
      ctx.drawImage(moon, 0, 0);
      const at = captionAt(chunkWords(sample, STYLES[id].maxWords), t);
      if (at) drawCaption(ctx, at, { ...captionLook(id), y: 0.6 }, PW, PH, t);
    },
    sheet: captionSheet,
  },
  text: {
    label: "Text", looks: MOVES, name: (id) => MOVES[id].label, words: () => "text animation title", length: 2.8, rest: 0.42,
    draw(ctx, id, t) { ctx.drawImage(moon, 0, 0); drawMove(ctx, MOVES[id], { text: "Your\ntext", x: 0.5, y: 0.5, size: PW * 0.25 }, t, PW, PH, 2.8); },
    sheet: textSheet,
  },
  transition: {
    label: "Transitions", looks: TRANSITIONS, name: (id) => TRANSITIONS[id], words: () => "transition cut", length: 1.8, rest: 0.8,
    draw(ctx, id, t) {
      const p = (t - 0.6) / 0.5;
      ctx.drawImage(p < 0 ? moon : sun, 0, 0);
      if (p >= 0 && p < 1) drawTransition(ctx, id, moon, p, PW, PH, "#ffffff", mine.get(id) || shared.get(id));
    },
    sheet: transitionSheet,
  },
};
let type = "scene", chosen = null; // chosen: { type, id }

const STARS = "ae-stars";
let stars = new Set();
try { stars = new Set(JSON.parse(localStorage.getItem(STARS) || "[]")); } catch { /* a private or full browser: the stars last until the panel closes */ }
function star(key) {
  if (!stars.delete(key)) stars.add(key);
  try { localStorage.setItem(STARS, JSON.stringify([...stars])); } catch { /* same */ }
  renderGrid();
}

function paint(c, k, id, t) {
  const g = c.getContext("2d");
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, c.width, c.height);
  g.save();
  try { TYPES[k].draw(g, id, t); } catch (err) { console.error(id, err); }
  g.restore();
}
function card(k, id) {
  const key = `${k}:${id}`, box = el("div", `card${chosen?.type === k && chosen.id === id ? " on" : ""}`), b = el("button"), c = el("canvas"), s = el("button", `star${stars.has(key) ? " on" : ""}`, stars.has(key) ? "★" : "☆"), name = TYPES[k].name(id);
  box.dataset.key = key;
  c.width = PW;
  c.height = PH;
  paint(c, k, id, TYPES[k].rest);
  b.append(c, el("span", "", name));
  b.title = name;
  b.onclick = () => choose(k, id);
  let on = false;
  const play = () => {
    if (on) return;
    on = true;
    const from = performance.now();
    const step = () => {
      if (!on || !c.isConnected) return;
      paint(c, k, id, ((performance.now() - from) / 1000) % TYPES[k].length);
      requestAnimationFrame(step);
    };
    step();
  };
  const rest = () => { on = false; paint(c, k, id, TYPES[k].rest); };
  box.onmouseenter = b.onfocus = play;
  box.onmouseleave = b.onblur = rest;
  s.title = stars.has(key) ? "Remove from favorites" : "Add to favorites";
  s.setAttribute("aria-label", `${s.title}: ${name}`);
  s.setAttribute("aria-pressed", stars.has(key));
  s.onclick = () => star(key);
  box.append(b, s);
  return box;
}
function renderGrid() {
  const find = $("search").value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const all = Object.entries(TYPES).filter(([k]) => find.length || k === type)
    .flatMap(([k, o]) => offered(o.looks).filter(([, one]) => !one.hidden && !one.real).map(([id]) => [k, id, `${o.name(id)} ${o.label} ${o.words(id)}`.toLowerCase()]))
    .filter(([,, text]) => find.every((w) => text.includes(w)));
  const starred = ([k, id]) => stars.has(`${k}:${id}`);
  const list = [...all.filter(starred), ...all.filter((o) => !starred(o))];
  const only = !TYPES[type] && !find.length; // Claude, Beats and Script have no looks to choose from
  document.body.classList.toggle("whole", only);
  $("grid").replaceChildren(...(only ? [] : list.length ? list.map(([k, id]) => card(k, id)) : [el("p", "", "Nothing found. Try another name, or a type like captions.")]));
  [...$("tabs").children].forEach((b) => b.classList.toggle("on", !find.length && b.dataset.type === type));
}
function choose(k, id) {
  chosen = { type: k, id };
  if (!TYPES[type]) { type = k; renderGrid(); }
  if (!busy) say("");
  document.querySelectorAll(".card").forEach((n) => n.classList.toggle("on", n.dataset.key === `${k}:${id}`));
  $("sheet").hidden = false;
  $("sheet").replaceChildren(el("h2", "", TYPES[k].name(id)), ...TYPES[k].sheet(id));
  $("sheet").scrollTop = 0;
  if (busy) $("sheet").querySelectorAll(".btn").forEach((b) => { b.disabled = true; });
}

// ---------- fields ----------
function field(label, input) { const l = el("label", "", label); l.append(input); return l; }
function input(kind, value, put) {
  const i = el(kind === "area" ? "textarea" : "input");
  if (kind !== "area") i.type = kind;
  i.value = value;
  i.oninput = () => put(i.value);
  return i;
}
function choice(options, value, put) {
  const s = el("select");
  for (const [k, name] of options) s.append(new Option(name, k));
  s.value = value;
  s.onchange = () => put(s.value);
  return s;
}
function row(...all) { const d = el("div", "row"); d.append(...all); return d; }
function button(text, fn, main) { const b = el("button", `btn${main ? " main" : ""}`, text); b.onclick = fn; return b; }

function sceneSheet(id) {
  const s = sceneSettings(id), icons = Object.keys(ICONS).sort().map((k) => [k, k.replace(/-/g, " ")]), LABEL = {
    text: { kinetic: "Text (the last line is coloured)", highlight: "Text (the last line is marked)", swap: "Old line, then new line", compare: "Two titles, with | between", stat: "Number", ring: "Number", price: "Price", quote: "Quote", search: "What gets typed", phone: "Name in the chat", nodes: "Middle box" }[id] || "Title",
    sub: { search: "Hint before typing", stat: "Under the number", ring: "Under the ring", quote: "Who said it", title3d: "Small label above", ticket: "Small text above", phone: "Notification", price: "Plan name" }[id] || "Small text",
    lines: { phone: "Messages, one per line. Start a reply with >", compare: "Left | right, one pair per line", alerts: "Title | message, one per line", tiles: "Small word | number, one tile per line" }[id] || "One per line",
  };
  let seconds = 3;
  const makers = {
    text: () => field(LABEL.text, input(["kinetic", "highlight", "swap", "quote", "title3d"].includes(id) ? "area" : "text", s.text, (v) => { s.text = v; })),
    texts: () => { const d = el("div"); s.texts.forEach((t, i) => d.append(field(s.texts.length > 1 ? `Text ${i + 1}` : "Text", input(t.includes("\n") ? "area" : "text", t, (v) => { s.texts[i] = v; })))); return d; },
    sub: () => field(LABEL.sub, input("text", s.sub, (v) => { s.sub = v; })),
    lines: () => field(LABEL.lines, input("area", s.lines, (v) => { s.lines = v; })),
    values: () => field("Numbers, with commas between", input("text", s.values, (v) => { s.values = v; })),
    graph: () => field("Graph", choice([["bars", "Bars"], ["line", "Line"]], s.graph, (v) => { s.graph = v; })),
    icon: () => field("Icon", choice(icons, s.icon, (v) => { s.icon = v; })),
    icons: () => { const d = el("div"); s.icons.forEach((k, i) => d.append(field(`Icon ${i + 1}`, choice(icons, k, (v) => { s.icons[i] = v; })))); return d; },
    image: () => el("p", "hint", "Put your own picture in the new comp, over the empty place."),
  };
  return [
    ...TEMPLATES[id].fields.map((f) => makers[f]?.()).filter(Boolean),
    row(field("Main colour", input("color", s.color, (v) => { s.color = v; })), field("Background", input("color", s.bg, (v) => { s.bg = v; s.bg2 = null; }))),
    row(field("Backdrop", choice(Object.entries(BACKS), s.back, (v) => { s.back = v; })), field("Seconds", Object.assign(input("number", seconds, (v) => { seconds = Math.min(20, Math.max(1, +v || 3)); }), { min: 1, max: 20, step: 0.5 }))),
    button("Add at the playhead", () => job("Building the layers...", async () => {
      const c = await comp();
      await fonts(id, "scene", JSON.stringify(s));
      await build(scenePlan(id, s, { ...c, seconds }));
    }), true),
  ];
}
/** The widths of the letters have to be right before the plan is made. */
async function fonts(id, kind, text) {
  const look = TYPES[kind].looks[id], r = look.recipe;
  await loadFonts(text, [...new Set(["inter", "anton", ...(look.font ? [look.font] : []), ...recipeFonts(r)])]);
}

let words = null, heardFrom = ""; // what was said, kept while trying other styles
let language = "", quality = "auto-small";
function captionSheet(id) {
  const st = STYLES[id], s = { highlight: st.highlight, color: st.color, scale: 1, y: st.y || 0.72, maxWords: st.maxWords };
  const text = input("area", words ? words.map((w) => w.word).join(" ") : "", () => {}), from = el("p", "hint", words ? heardFrom : "Listen to a layer, open a words file, or type the words.");
  text.placeholder = "The words of the captions";
  const got = (list, where) => {
    if (!list.length) throw new Error("No speech was found.");
    words = list;
    heardFrom = where;
    if (chosen?.type === "caption") choose("caption", chosen.id);
  };
  const file = el("label", "btn", "Open the words file from the editor"), pick = el("input");
  pick.type = "file";
  pick.accept = ".json,application/json";
  pick.onchange = () => job("Reading the words...", async () => {
    let data = null;
    try { data = JSON.parse(await pick.files[0].text()); } catch { /* told below */ }
    if (!Array.isArray(data?.words) || !data.words.every((w) => typeof w.word === "string" && w.end >= w.start)) throw new Error("That is not a words file. In the editor: Captions, Speech and language, Save the words.");
    got(hinglishWords(data.words.map(({ word, start, end, key }) => ({ word: word.trim(), start, end, ...(key && { key }) }))), "Times from the words file. It starts at the beginning of the comp.");
    return `${data.words.length} words read. Now add the captions.`;
  });
  file.append(pick);
  return [
    row(field("Language", choice([["", "Auto detect"], ["en", "English"], ["hi", "Hindi, in Hinglish"]], language, (v) => { language = v; })), field("Quality", choice([["auto-small", "Automatic, Best for Hindi"], ["tiny", "Fast"], ["base", "Better"], ["small", "Best, slow"]], quality, (v) => { quality = v; }))),
    button("Listen to the selected layer", () => job("Reading the sound of the layer...", async () => {
      const heard = await ask("listen"), length = heard.samples.length / 16000;
      const list = await transcribe({ samples: heard.samples, duration: length, name: "the layer" }, quality, language, (t) => say(`${t}...`));
      const at = (t) => heard.start + t * heard.stretch;
      got(list.map((w) => ({ ...w, start: at(w.start), end: at(w.end) })).filter((w) => w.start >= heard.from - 0.05 && w.start < heard.to), "Times from the layer you selected.");
      return `${words.length} words heard. Check them, then add the captions.${hindiTip}`;
    })),
    file,
    field("Words", text), from,
    row(field("Text colour", input("color", s.color, (v) => { s.color = v; })), field("Key word colour", input("color", s.highlight, (v) => { s.highlight = v; }))),
    row(field("Words at a time", Object.assign(input("number", s.maxWords, (v) => { s.maxWords = Math.min(10, Math.max(1, +v || st.maxWords)); }), { min: 1, max: 10 })), field("Size, %", Object.assign(input("number", 100, (v) => { s.scale = Math.min(2, Math.max(0.3, +v / 100 || 1)); }), { min: 30, max: 200, step: 5 })), field("Height, %", Object.assign(input("number", Math.round(s.y * 100), (v) => { s.y = Math.min(0.98, Math.max(0.02, +v / 100 || 0.72)); }), { min: 2, max: 98 }))),
    button("Add the captions", () => job("Building the captions...", async () => {
      if (!text.value.trim()) throw new Error("There are no words yet.");
      const timed = !!words, list = timed ? retimeText(words, text.value) : spread(text.value), c = await comp();
      if (timed && list.length === words.length) list.forEach((w, i) => { if (words[i].key) w.key = true; });
      await fonts(id, "caption", text.value);
      await build({ ...captionPlan(id, list, { ...s }, c), atStart: timed });
    }), true),
  ];
}

function textSheet(id) {
  const m = MOVES[id], s = { by: m.by, speed: 1, out: false };
  const send = (plan) => async () => {
    const c = await comp();
    if (!(c.plugin >= 2)) throw new Error(OLD_PLUGIN);
    const { done } = await ask("build", { plan: { type: "text", name: `Text, ${m.label}`, ...plan } });
    return plan.remove ? `The animation is gone from ${done} text ${done > 1 ? "layers" : "layer"}.` : `${m.label} is on ${done} text ${done > 1 ? "layers" : "layer"}. Your font, colour and words are unchanged.`;
  };
  return [
    el("p", "hint", "Select your own text in After Effects, then press Apply. The animation starts where the layer starts."),
    row(field("Moves by", choice([["letters", "Letter"], ["words", "Word"], ["lines", "Line"], ["all", "All at once"]], s.by, (v) => { s.by = v; })), field("Speed", choice([[0.6, "Slow"], [1, "Normal"], [1.7, "Fast"]], 1, (v) => { s.speed = +v; }))),
    ...(m.loop ? [] : [field("At the end of the layer", choice([["", "Text stays"], ["1", "Animate out"]], "", (v) => { s.out = !!v; }))]),
    button("Apply to the selected text", () => job("Animating the text...", async () => send({ move: { ...m, by: s.by, dur: m.dur / s.speed, each: m.each / s.speed, out: s.out } })()), true),
    button("Remove the animation", () => job("Removing the animation...", send({ remove: true }))),
  ];
}

function transitionSheet(id) {
  let color = "#ffffff", seconds = 0.4;
  return [
    el("p", "hint", "Select the two layers that meet at the cut."),
    row(field("Seconds", Object.assign(input("number", seconds, (v) => { seconds = Math.min(2, Math.max(0.1, +v || 0.4)); }), { min: 0.1, max: 2, step: 0.1 })), field("Flash and circle colour", input("color", color, (v) => { color = v; }))),
    button("Add to the cut", () => job("Building the transition...", async () => { const c = await comp(); await build(transitionPlan(id, { ...c, seconds, color })); }), true),
  ];
}

// ---------- beat sync ----------
let music = null, rhythm = { every: 4, look: "zoom", seconds: 0.3 }; // music: { bpm, beats }, in seconds of the comp
function showBeats() {
  chosen = null;
  type = "beats";
  $("search").value = "";
  renderGrid();
  const cuts = offered(TRANSITIONS).map(([id, name]) => [id, name]);
  $("sheet").hidden = false;
  $("sheet").replaceChildren(
    el("h2", "", "Beat sync"),
    el("p", "hint", "1. Select the music layer."),
    button("Find the beats", () => job("Listening to the music...", async () => {
      const heard = await ask("listen"), found = findBeats(heard.samples), beats = found.beats.map((t) => heard.start + t * heard.stretch).filter((t) => t >= Math.max(0, heard.from) && t < heard.to);
      if (beats.length < 4) throw new Error("No clear beat was found in this layer.");
      music = { bpm: Math.round(found.bpm / heard.stretch), beats };
      if (type === "beats") showBeats();
      return `${beats.length} beats found, about ${music.bpm} a minute.`;
    }), !music),
    el("p", "hint", "2. Select your clips. Several clips are placed one after the other on the beats. One long clip is split on the beats."),
    row(field("Cut every", choice([[1, "1 beat"], [2, "2 beats"], [4, "4 beats"], [8, "8 beats"]], rhythm.every, (v) => { rhythm.every = +v; })), field("Transition", choice([["", "None"], ...cuts], rhythm.look, (v) => { rhythm.look = v; }))),
    button(music ? `Cut on the beats (${music.bpm} a minute)` : "Cut on the beats", () => job("Cutting on the beats...", async () => {
      if (!music) throw new Error("Find the beats of the music first.");
      const c = await comp(), one = 60 / music.bpm, snap = (t) => Math.round(t * c.fps) / c.fps;
      const look = rhythm.look ? transitionPlan(rhythm.look, { ...c, seconds: Math.min(rhythm.seconds, one * 0.8), color: "#ffffff" }) : null;
      const { cuts: n, left } = await ask("build", { plan: { type: "beats", name: "Beat sync", every: rhythm.every, beats: music.beats.map(snap), look } });
      return `${n} cuts made on the beats.${left ? ` ${left} clips were left out: they are shorter than a beat, or the music was over.` : ""}`;
    }), !!music),
    el("p", "hint", "Ctrl+Z in After Effects takes it all back."),
  );
  if (busy) $("sheet").querySelectorAll(".btn").forEach((b) => { b.disabled = true; });
}

// ---------- a look from pasted code ----------
const KINDS = Object.fromEntries(Object.entries(ALL_KINDS).filter(([k]) => TYPES[k])); // colour looks can't be built in After Effects yet
const pasted = { kind: "scene", code: "" };
/** Kept in the online library, so the website shows it too. The library itself refuses every login but the owner's. */
async function toLibrary(recipe) {
  let id;
  try { id = await shareRecipe(recipe); } catch (err) { if (err.signIn) showLogin(recipe); throw err; }
  pasted.code = "";
  choose(recipe.kind, id);
  type = recipe.kind;
  $("search").value = "";
  renderGrid();
  document.querySelector(".card.on")?.scrollIntoView({ block: "nearest" });
  return `${recipe.name} is in your library. The website shows it after a reload.`;
}
function openSheet(...all) {
  chosen = null;
  $("sheet").hidden = false;
  $("sheet").replaceChildren(...all);
  $("sheet").scrollTop = 0;
}
function showLogin(recipe) {
  const mail = input("email", "", () => {}), pass = input("password", "", () => {}), form = el("form"), go = button("Sign in and save", null, true);
  mail.autocomplete = "username";
  pass.autocomplete = "current-password";
  mail.required = pass.required = true;
  form.append(field("Email", mail), field("Password", pass), go);
  form.onsubmit = (e) => {
    e.preventDefault();
    job("Signing in...", async () => {
      try { await signIn(mail.value.trim(), pass.value); } finally { pass.value = ""; }
      return toLibrary(recipe);
    });
  };
  openSheet(el("h2", "", "Sign in to your library"), el("p", "hint", "Only the owner can add looks. Everyone else can use them."), form, button("Back", showScript));
  mail.focus();
}
function showAgent() {
  type = "agent";
  $("search").value = "";
  renderGrid();
  if (!busy) say("");
  const ui = { el, field, input, choice, row, button, ask, job, say, old: OLD_PLUGIN, sheet(all) { if (type === "agent") openSheet(...all); return $("sheet"); } };
  openSheet(...agentSheet(ui));
}
function showScript() {
  type = "script";
  $("search").value = "";
  renderGrid();
  if (!busy) say("");
  const code = input("area", pasted.code, (v) => { pasted.code = v; read(); }), view = el("canvas", "try"), notes = el("ul", "hint");
  const kind = choice(Object.entries(KINDS), pasted.kind, (v) => { pasted.kind = v; read(); });
  let recipe = null;
  code.rows = 7;
  code.spellcheck = false;
  code.placeholder = '{ "kind": "scene", ... }';
  view.width = PW;
  view.height = PH;
  const save = button("Save to library", () => recipe && job("Saving...", async () => {
    if (signedInAs()) return toLibrary(recipe);
    showLogin(recipe);
    say("");
  }), true);
  const read = () => {
    const found = pasted.code.trim() ? readRecipe(pasted.code, pasted.kind) : { recipe: null, problems: [] };
    recipe = found.recipe;
    if (recipe && !TYPES[recipe.kind]) { recipe = null; found.problems = ["This is a colour look. Paste it on the website, in Colour, and download it there as a LUT."]; }
    if (recipe) { pasted.kind = kind.value = recipe.kind; loadFonts("Aa\u20b9", recipeFonts(recipe)); }
    notes.replaceChildren(...(found.problems.length ? [el("b", "", recipe ? "It works, but this was left out:" : "This can't be used yet:")] : []), ...found.problems.slice(0, 6).map((p) => el("li", "", p)));
    view.hidden = !recipe;
    save.disabled = busy || !recipe;
  };
  const copy = button("Copy the prompt for the AI", () => {
    const t = el("textarea");
    t.value = promptFor(pasted.kind);
    document.body.append(t);
    t.select();
    const ok = document.execCommand("copy"); // the newer way is not allowed inside After Effects
    t.remove();
    if (ok) return say("Copied. Send it to Claude, ChatGPT or another AI with a picture of what you want, then paste the answer here.");
    code.value = pasted.code = promptFor(pasted.kind);
    code.select();
    read();
  });
  const out = button(`Sign out ${signedInAs()}`, () => { signOut(); out.remove(); });
  openSheet(el("h2", "", "Add a look with code"), field("Type", kind), copy, field("Paste the AI's answer here", code), notes, view, save, el("p", "hint", "It is saved in your library, so the website shows it too."), ...(signedInAs() ? [out] : []));
  read();
  const g = view.getContext("2d"), from = performance.now();
  const step = () => {
    if (!view.isConnected) return;
    requestAnimationFrame(step);
    if (!recipe) return;
    g.save();
    try { drawTry(g, recipe, (performance.now() - from) / 1000, PW, PH, moon, sun); } catch (err) { console.error(err); }
    g.restore();
  };
  step();
}

// ---------- start ----------
for (const [k, o] of Object.entries(TYPES)) {
  const b = el("button", "", o.label);
  b.dataset.type = k;
  b.onclick = () => { type = k; $("search").value = ""; if (!chosen) $("sheet").hidden = true; renderGrid(); };
  $("tabs").append(b);
}
for (const [k, name, open] of [["agent", "Claude", showAgent], ["beats", "Beats", showBeats], ["script", "Script", showScript]]) {
  const b = el("button", "", name);
  b.dataset.type = k;
  b.onclick = open;
  if (k === "agent") $("tabs").prepend(b); else $("tabs").append(b);
}
$("search").oninput = renderGrid;
renderGrid();
if (parent !== window) {
  parent.postMessage({ ask: "ready" }, "*");
  ask("info").then((c) => { if (!(c.plugin >= 3) && $("status").hidden) say(OLD_PLUGIN.replace("This needs the new plugin.", "A new version of the plugin is ready.")); }, () => {});
}
loadFonts().then(renderGrid);
loadLibrary().then(async () => { await loadFonts("Aa", [...shared.values()].flatMap(recipeFonts)); renderGrid(); }, (err) => console.warn(err.message));
