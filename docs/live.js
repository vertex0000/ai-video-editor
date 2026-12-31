// The live screen: what Claude's agents are doing while they edit. Every line, mark and cursor comes from an event that the
// desktop tool sends while an agent is writing (live.py). A cursor goes to what its agent has just written; while the agent
// is thinking it stands still. The only thing done here for the eye is that entries arriving together are shown one by one.
import { THEMES, TEMPLATES, drawScene } from "./scenes.js?v=34";
import { drawBigWord, drawCard, loadFonts } from "./draw.js?v=34";
import { load3d } from "./depth.js?v=34";
import { artLabel, loadArt } from "./art.js?v=34";
import { designed } from "./recipe.js?v=34";
import { drawShot, kitFonts, cutFine, cutsOut } from "./shots.js?v=34";
import { personReady } from "./draw.js?v=34";

const COLOUR = { Director: "#ffd35c", Cuts: "#ff7a6b", Captions: "#4fd1b8", Motion: "#b59bff", "3D": "#ff7ad9", "B-roll": "#ffa24d", Sound: "#7ddc6f", Reviewer: "#6bb8ff", Claude: "#ff9a6b", Gemini: "#7aa7ff" };
const LANES = ["Plan", "Cuts", "Captions", "Motion", "3D", "B-roll", "Sound"];
const HOME = { Director: "Plan", Claude: "Plan", Gemini: "Plan" }; // where a cursor waits; the others wait in the row with their own name
const laneOf = ({ part, item }) => ({ shots: "Plan", beats: "Motion", cam3d: "3D", camera: "Plan", cuts: "Cuts", slow: "Cuts", transitions: "Cuts", fixes: "Captions", speakers: "Captions", second: "Captions", key: "Captions", big_words: "Motion", icons: "B-roll", broll: "B-roll", shorts: "Plan", sounds: "Sound" }[part] || (TEMPLATES[item?.tpl]?.real ? "3D" : item?.photo ? "B-roll" : "Motion"));
const WHAT = { shots: "shot", beats: "shot", cam3d: "3D camera move", camera: "camera move", cuts: "cut", slow: "slow motion", transitions: "transition", fixes: "correction", speakers: "speaker", second: "translation", key: "key word", scenes: "scene", big_words: "big word", icons: "icon", broll: "clip", shorts: "Short", sounds: "sound" };
const DOING = { start: "starting", think: "thinking", read: "looking", write: "writing", fix: "correcting", done: "done", failed: "stopped", skip: "not needed" };
const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
function el(tag, cls = "", text = "") {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text) n.textContent = text;
  return n;
}

/** The place in the video that is being worked on, with the newest scene, word or icon drawn on it. */
class Preview {
  constructor(canvas, file, photoOf) {
    this.canvas = canvas;
    this.placed = []; // what all agents have put into the video so far
    this.photoOf = photoOf;
    this.url = URL.createObjectURL(file);
    this.video = Object.assign(document.createElement("video"), { src: this.url, muted: true, playsInline: true, preload: "auto" });
    this.next = null;
    this.busy = false;
    this.words = []; // [word, start, end]
    this.kit = "studio";
  }
  show(o) {
    if (["scenes", "big_words", "icons"].includes(o.part) && typeof o.item === "object") this.placed.push(o);
    this.next = o;
    if (!this.busy) this.run();
  }
  async run() {
    this.busy = true;
    while (this.next) {
      const o = this.next;
      this.next = null;
      try { await this.paint(o); } catch (err) { console.warn("Live preview:", err); } // an unchecked entry may be incomplete
    }
    this.busy = false;
  }
  async paint(o) {
    const v = this.video, event = (name) => new Promise((r) => { v.addEventListener(name, r, { once: true }); setTimeout(r, 3000); });
    if (v.readyState < 1) await event("loadedmetadata");
    if (!v.videoWidth) return;
    const full = ["scenes", "big_words", "beats"].includes(o.part), t = Math.min((v.duration || 1) - 0.05, o.start + (full ? Math.min(1.2, Math.max(0.3, (o.end - o.start) * 0.6)) : 0.05));
    const seeked = event("seeked");
    v.currentTime = Math.max(0, t);
    await seeked;
    const k = 540 / Math.min(v.videoWidth, v.videoHeight), W = Math.round(v.videoWidth * k), H = Math.round(v.videoHeight * k), c = this.canvas, ctx = c.getContext("2d");
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    ctx.drawImage(v, 0, 0, W, H);
    // the newest entry, together with what the other agents have there at that moment
    const others = this.placed.filter((q) => q !== o && q.start <= t && Math.max(q.end, q.start + 1.6) >= t).slice(-4);
    for (const q of [...others, o]) await this.draw(ctx, q, t, W, H);
  }
  async draw(ctx, o, t, W, H) {
    const { theme, ...item } = typeof o.item === "object" ? o.item : {};
    const at = { start: t - 2.5, end: t + 2 };
    if (o.part === "beats") { // the whole picture in its new shape, with the words that are said there
      const frame = document.createElement("canvas"), said = this.words.slice(item.words?.[0], (item.words?.[1] ?? -1) + 1), big = item.big && this.words[item.big[0]] && [this.words[item.big[0]][1] - o.start, (this.words[item.big[1]] || this.words[item.big[0]])[2] - o.start];
      frame.width = W; frame.height = H;
      frame.getContext("2d").drawImage(ctx.canvas, 0, 0);
      const g = { ...item, room: "real", kit: this.kit, start: o.start, end: o.end + 0.3, big };
      await loadFonts("Aa", kitFonts(g));
      drawShot(ctx, !personReady() && cutsOut(g) ? { ...g, design: "full" } : g, o.end + 0.2, { frame, person: () => (personReady() ? cutFine(frame) : null), words: said.map(([word, start]) => ({ word, start })) });
    } else if (o.part === "scenes" && item.tpl === "design") { // its words are places in the speech; here everything has already come in
      const made = designed({ ...item, items: (item.items || []).map(({ word: _w, at: _a, until: _u, until_word: _v, to: _t, clicks: _c, click_words: _d, ...q }) => ({ ...q, at: 0, ...(q.icon && { art: q.icon }) })) });
      if (!made) return;
      await Promise.all([loadArt([made]), loadFonts(made.texts.join("") || "Aa", ["inter", ...made.recipe.items.map((q) => q.font)])]);
      drawScene(ctx, { size: 1, tilt: 0, x: 0.5, y: 0.5, color: "#7aa8ff", back: "plain", bg: "#000000", ...made, start: at.start, end: at.end }, t, W, H);
    } else if (o.part === "scenes" && TEMPLATES[item.tpl]) {
      const { look, start } = TEMPLATES[item.tpl], g = { size: 1, tilt: 0, x: 0.5, y: 0.42, ...look, ...THEMES[theme], ...start, ...item, ...at };
      for (const f of ["lines", "values"]) if (Array.isArray(g[f])) g[f] = g[f].join(f === "lines" ? "\n" : ", ");
      if (typeof g.icons === "string") g.icons = g.icons.split(",").map((s) => s.trim());
      if (TEMPLATES[item.tpl].real) await Promise.all([load3d(), loadArt([g])]);
      await loadFonts(`${g.text || ""}${g.lines || ""}` || "Aa", ["inter", ...(TEMPLATES[item.tpl].fonts || [])]);
      drawScene(ctx, g, t, W, H, this.photoOf(item.photo));
    } else if (o.part === "big_words") drawBigWord(ctx, { size: 1, x: 0.5, y: 0.3, color: "#ffffff", ...item, ...at }, t, W, H);
    else if (o.part === "icons") {
      const card = { size: 1, x: 0.2, y: 0.22, color: "#ffffff", text: "", ...item, icon: o.picture || "drawn", ...at };
      await loadArt([card]);
      drawCard(ctx, card, t, W, H);
    }
  }
  close() {
    this.video.removeAttribute("src");
    this.video.load();
    URL.revokeObjectURL(this.url);
  }
}

/** Opens when the agents begin. file: the video. photoOf(name): a photo for the preview. onStop: the person pressed Stop. */
export function liveScreen({ file, photoOf, onStop }) {
  let root = null, show = null, preview = null, length = 1, finalItems = null, timer = 0;
  const agents = new Map(), marks = []; // marks: { who, part, node }
  const ui = {};

  function open({ length: len, agents: names, words }) {
    length = Math.max(0.1, len);
    root = el("div", "live");
    root.setAttribute("role", "dialog");
    root.setAttribute("aria-label", names.length > 1 ? "Claude's agents at work" : `${names[0]} at work`);
    const top = el("header"), hide = el("button", "btn", "Hide"), stop = el("button", "btn", "Stop");
    ui.status = el("p", "live-status");
    ui.team = el("div", "live-team");
    hide.onclick = () => { root.hidden = true; show.hidden = false; };
    stop.onclick = () => { stop.disabled = true; onStop(); };
    top.append(el("h2", "", names.length > 1 ? "Claude's team at work" : `${names[0]} at work`), ui.status, stop, hide);
    const box = (title, cls) => { const s = el("section", cls), body = el("div", "live-body"); s.append(el("h3", "", title), body); return [s, body]; };
    const [log, logBody] = box("Agent log", "live-log"), [code, codeBody] = box("What they write", "live-code"), [view, viewBody] = box("Preview", "live-view"), [time, timeBody] = box("Timeline", "live-time");
    ui.log = logBody;
    ui.code = codeBody;
    const canvas = el("canvas");
    ui.where = el("p", "live-where", "Nothing placed yet");
    viewBody.append(canvas, ui.where);
    ui.view = canvas;
    ui.lanes = {};
    const ruler = el("div", "live-ruler"), step = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600].find((s) => length / s <= 12) || 1200;
    for (let t = 0; t < length; t += step) { const n = el("span", "", clock(t)); n.style.left = `${(t / length) * 100}%`; ruler.append(n); }
    timeBody.append(el("span"), ruler);
    for (const name of LANES) {
      const lane = el("div", "live-lane");
      timeBody.append(el("span", "live-name", name), lane);
      ui.lanes[name] = lane;
    }
    for (const [, a, b] of words) { // what was heard, faintly, so that the empty timeline already shows the speech
      const w = el("i");
      w.style.left = `${(a / length) * 100}%`;
      w.style.width = `${Math.max(0.15, ((b - a) / length) * 100)}%`;
      ui.lanes.Captions.append(w);
    }
    root.append(top, ui.team, log, code, view, time);
    show = el("button", "btn live-show", "Show the agents");
    show.hidden = true;
    show.onclick = () => { root.hidden = false; show.hidden = true; agents.forEach(rest); };
    document.body.append(root, show);
    for (const name of names) {
      const chip = el("span", "live-chip", name), cursor = el("div", "live-cursor"), colour = COLOUR[name] || "#ffffff";
      chip.style.setProperty("--c", colour);
      chip.append(el("small", "", "waiting"));
      cursor.style.setProperty("--c", colour);
      cursor.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 1l11 6.500-5 1.200L5.500 14z"/></svg>';
      cursor.append(el("b", "", name));
      ui.team.append(chip);
      root.append(cursor);
      agents.set(name, { name, chip, cursor, queue: [], last: 0, target: null, touched: new Set() });
    }
    preview = new Preview(canvas, file, photoOf);
    preview.words = words;
    preview.show({ part: "", start: 0, end: 0 });
    agents.forEach(rest);
    addEventListener("resize", replace);
    timer = setInterval(tick, 60);
  }
  const replace = () => agents.forEach((a) => (a.target ? point(a, a.target) : rest(a)));

  /** Put an agent's cursor on something that is on the screen. */
  function point(a, node, x = 0.5, y = 0.5) {
    if (!node.isConnected || root.hidden) return;
    const r = node.getBoundingClientRect(), o = root.getBoundingClientRect();
    a.cursor.style.transform = `translate(${Math.min(o.width - 90, r.left - o.left + r.width * x)}px, ${Math.min(o.height - 34, r.top - o.top + r.height * y)}px)`;
  }
  /** Waiting: beside the row it works on, or by its name for the reviewer, who works on all of them. */
  function rest(a) {
    const lane = ui.lanes[HOME[a.name] || a.name];
    if (lane) point(a, lane, 0.004, 0.35); else point(a, a.chip, 0.5, 0.9);
  }
  function note(a, t, text, bad = false) {
    const p = el("p", bad ? "bad" : ""), who = el("b", "", a.name);
    who.style.color = COLOUR[a.name] || "";
    p.append(el("time", "", clock(t)), who, document.createTextNode(` ${text}`));
    keepDown(ui.log, p, 300);
  }
  function keepDown(box, node, most) {
    const low = box.scrollHeight - box.scrollTop - box.clientHeight < 40;
    box.append(node);
    while (box.childElementCount > most) box.firstElementChild.remove();
    if (low) box.scrollTop = box.scrollHeight;
  }
  function mark(o, who) {
    const n = el("span", `live-mark ${o.part}`, ["key", "cuts"].includes(o.part) ? "" : o.label);
    n.title = `${WHAT[o.part]}: ${o.label}`;
    n.style.setProperty("--c", COLOUR[who] || "#ffffff");
    n.style.left = `${(o.start / length) * 100}%`;
    n.style.width = `${Math.max(0.5, ((o.end - o.start) / length) * 100)}%`;
    ui.lanes[laneOf(o)].append(n);
    marks.push({ who, part: o.part, node: n });
    return n;
  }
  /** An agent has said where its next entry will be and is still writing it: its cursor goes there and the clip begins to grow. */
  function aim(a, e) {
    a.ghost?.remove();
    const n = a.ghost = el("span", `live-mark ghost ${e.part}`);
    n.style.setProperty("--c", COLOUR[a.name] || "#ffffff");
    n.style.left = `${(e.start / length) * 100}%`;
    ui.lanes[laneOf(e)].append(n);
    a.target = n;
    point(a, n, 0.9);
  }
  function wipe(test) {
    for (let i = marks.length - 1; i >= 0; i--) if (test(marks[i])) { marks[i].node.remove(); marks.splice(i, 1); }
  }

  function play(a, e) {
    if (e.kind === "state") {
      a.chip.querySelector("small").textContent = DOING[e.doing] || e.doing;
      a.chip.dataset.doing = a.cursor.dataset.doing = e.doing;
      if (e.doing === "done") a.finished = true;
      if (e.doing === "think") note(a, e.t, "is thinking");
      if (["done", "failed", "skip", "fix"].includes(e.doing)) { a.ghost?.remove(); a.ghost = null; }
      if (["start", "done", "failed", "skip"].includes(e.doing)) { a.target = null; rest(a); }
    } else if (e.kind === "read") {
      note(a, e.t, `looks at ${e.file.startsWith("photo") ? "your photo" : e.file.startsWith("liked") ? "the video you liked" : "pictures from the video"} (${e.file})`);
      a.target = ui.view;
      point(a, ui.view);
    } else if (e.kind === "again") {
      note(a, e.t, `found a mistake in its work and does it again${e.why ? `: ${e.why}` : ""}`, true);
      wipe((m) => m.who === a.name);
      a.touched.clear();
    } else if (e.kind === "aim") aim(a, e);
    else if (e.kind === "made") note(a, e.t, `makes a new ${e.what}: ${e.name}`);
    else if (e.kind === "note") note(a, e.t, e.text, a.chip.dataset.doing === "failed");
    else if (e.kind === "item") {
      if (a.name === "Reviewer" && !a.touched.has(e.part)) { // it writes a part anew when it changes something in it
        a.touched.add(e.part);
        wipe((m) => m.part === e.part);
        note(a, e.t, `goes over the ${WHAT[e.part]}s`);
      }
      if (a.name === "Motion" && e.part === "beats" && a.finished) { // its second look
        a.finished = false;
        wipe((m) => m.part === "beats");
      }
      a.ghost?.remove();
      a.ghost = null;
      const here = a.target = mark(e, a.name), o = typeof e.item === "object" && e.item;
      here.classList.add("new");
      point(a, here);
      if (["beats", "scenes", "big_words", "icons"].includes(e.part)) { // it stands in the picture too: the cursor puts it there, then goes back to its clip
        point(a, ui.view, o.x ?? 0.5, o.y ?? (e.part === "icons" ? 0.22 : 0.4));
        setTimeout(() => { if (root && a.target === here) point(a, here); }, 650);
      }
      note(a, e.t, `${WHAT[e.part]} at ${e.start.toFixed(1)} s${e.label && e.label !== WHAT[e.part] ? `: ${e.label}` : ""}`);
      const line = el("p", "", typeof e.item === "object" ? JSON.stringify(e.item) : `"${e.part}": ${JSON.stringify(e.item)}`);
      line.style.setProperty("--c", COLOUR[a.name] || "#ffffff");
      keepDown(ui.code, line, 80);
      if (e.part !== "key") {
        preview.show(e);
        ui.where.textContent = `${a.name}: ${WHAT[e.part]} at ${e.start.toFixed(1)} s`;
      }
    }
  }
  function tick() {
    const now = performance.now();
    for (const a of agents.values()) {
      if (!a.queue.length || now - a.last < (a.queue.length > 12 ? 60 : 240)) continue;
      a.last = now;
      play(a, a.queue.shift());
    }
  }
  function close() {
    clearInterval(timer);
    removeEventListener("resize", replace);
    preview?.close();
    root?.remove();
    show?.remove();
    root = preview = show = null;
  }

  return {
    status(text) { if (root) ui.status.textContent = text; },
    events(list) {
      for (const e of list) {
        if (e.kind === "ready" && !root) open(e);
        else if (e.kind === "final") finalItems = e.items;
        else agents.get(e.who)?.queue.push(e);
      }
    },
    /** The edit is ready: show the last entries and what was kept in the end, then make room for the editor. */
    async finish() {
      if (!root) return;
      for (const until = performance.now() + 5000; performance.now() < until && [...agents.values()].some((a) => a.queue.length);) await wait(60);
      if (finalItems) {
        const by = Object.fromEntries(marks.map((m) => [m.part, m.who]));
        wipe((m) => m.part !== "shots");
        for (const o of finalItems) mark(o, agents.has(laneOf(o)) ? laneOf(o) : by[o.part] || [...agents.keys()][0]);
      }
      ui.status.textContent = "The edit is ready";
      if (!root.hidden) await wait(1600);
      close();
    },
    close,
  };
}
