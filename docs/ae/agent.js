// The Claude section of the panel: a request goes to the Windows app, which asks Claude for a plan; compose.js makes steps of it, and
// After Effects builds them one after the other. The live view only shows what really happens: what Claude has just written, and the
// step that After Effects is building at this moment.
import { loadFonts } from "../draw.js?v=29";
import { soundFile } from "../sounds.js?v=29";
import { compose, SAY } from "./compose.js?v=29";

const COLOUR = { Listener: "#6bb8ff", Director: "#ffd35c", Cuts: "#ff7a6b", Camera: "#ffa24d", Motion: "#b59bff", Captions: "#4fd1b8", Sound: "#7ddc6f" };
const LANES = ["Cuts", "Camera", "Motion", "Captions", "Sound"];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
const state = { live: null, wish: "", language: "", reference: "", shape: "1080x1920", references: [], edit: null, job: null, stopped: false };

/** ui: { el, field, input, choice, row, button, ask, job, say, sheet(nodes) } from panel.js */
export function agentSheet(ui) {
  const { el, field, input, choice, row, button, ask, job } = ui;
  const wish = input("area", state.wish, (v) => { state.wish = v; });
  wish.rows = 4;
  wish.placeholder = state.edit ? "What should be different? For example: make the title bigger, use blue" : "What should Claude make? For example: a fast, modern reel for this clip. Or without a video: a 15 second ad for my coffee shop, 20% off today";
  const live = state.live ||= Object.assign(el("div", "agents"), { hidden: true }), reel = el("div"); // one for all, so that it stays while the fields around it change
  const need = async (what, body) => {
    try { return await ask("app", { what, body }); } catch (err) {
      if (err.message === "APP_CLOSED") throw new Error("Open the AI Video Editor app on this computer and leave it open. Then press the button again.");
      throw err;
    }
  };
  const reels = () => {
    const saved = state.references, have = saved.some((r) => r.id === state.reference);
    if (!have) state.reference = "";
    const forget = button("Remove this reel", () => job("Removing...", async () => { state.references = (await need("forget", { id: state.reference })).references; state.reference = ""; reels(); return "Removed."; }));
    const add = button("Add a reel", () => job("Choose the reel...", async () => {
      const file = await ask("pick");
      if (!file) return "No reel chosen.";
      const { id, references } = await follow(need, await need("study", { file }), (j) => ui.say(`${j.status}...`));
      state.references = references;
      state.reference = id;
      reels();
      return "The reel is saved. Claude looks at it with your next edit and makes something of its own at that level.";
    }));
    const about = saved.find((r) => r.id === state.reference);
    reel.replaceChildren(field("Reference reel", choice([["", "None, Claude decides"], ...saved.map((r) => [r.id, r.name])], state.reference, (v) => { state.reference = v; reels(); })), ...(about ? [el("p", "hint", `${about.short}. ${about.learned ? "Claude has already learned from it." : ""}`)] : []), row(add, ...(about ? [forget] : [])));
  };
  reels();
  const make = (change) => job("Looking at your comp...", async () => {
    if (change && !state.wish.trim()) throw new Error("Write what should be different.");
    const info = await ask("info");
    if (!(info.plugin >= 3)) throw new Error(ui.old);
    const seen = await ask("look"), { claude, references } = await need("hello");
    state.references = references;
    if (!claude) throw new Error("Claude is not connected yet. Press Connect Claude in the AI Video Editor app, then try again.");
    if (!seen.video && !state.wish.trim()) throw new Error("Write what Claude should make, or open a comp with your video first.");
    const [w, h] = seen.comp ? [seen.W, seen.H] : state.shape.split("x").map(Number), fps = seen.comp ? seen.fps : 30;
    await run({ W: w, H: h, fps, seen, change });
    return "";
  });
  async function run({ W, H, fps, seen, change }) {
    state.stopped = false;
    const view = liveView(ui, live);
    try {
      const got = await follow(need, await need("make", { wish: state.wish, language: state.language, reference: state.reference, edit: change ? state.edit : "", video: seen.video || null, pictures: seen.pictures || [], W, H }), (j) => {
        ui.say(`${j.status}${j.progress ? ` ${Math.round(j.progress * 100)}%` : ""}...`);
        j.events.forEach(view.event);
      });
      state.edit = got.edit;
      const { plan, words, length, begin, end, pictures } = got;
      if (state.stopped) throw new Error("Stopped. Nothing was built.");
      await loadFonts(JSON.stringify(plan.scenes) + words.map((x) => x.word).join(" "));
      const made = compose({ plan, words, length, from: begin, to: end, W, H, fps, pictures, title: seen.video?.name.replace(/\.[^.]+$/, "") || "" });
      view.plan(made);
      let last = {};
      for (const s of made.steps) {
        if (state.stopped) throw new Error("Stopped. What was built so far is in the new comp.");
        view.begin(s);
        ui.say(`${s.who}: ${s.label}`);
        await wait(140); // lets the panel and After Effects show where the work is
        const plan_ = { type: "agents", at: s.at, ...s.plan };
        if (s.sounds) {
          const files = {};
          for (const n of s.sounds) files[n] = await soundFile(n);
          plan_.files = await ask("sounds", { files });
        }
        last = await ask("build", { plan: plan_ });
        view.done(s);
      }
      view.end();
      const lost = [last.missing?.length && `Fonts that are not on this computer: ${last.missing.join(", ")}. Run the plugin's installer, it brings them.`, last.notes?.length && `Left out, because After Effects refused it: ${[...new Set(last.notes)].slice(0, 5).join("; ")}.`].filter(Boolean);
      ui.say([plan.reply, `It is in "${last.comp}". Press space to play it. Every layer can be changed by hand.`, ...lost].filter(Boolean).join(" "));
      state.wish = "";
      ui.sheet(agentSheet(ui));
    } finally { view.end(); }
  }
  const stop = button("Stop", () => { state.stopped = true; if (state.job) need("stop", { job: state.job }).catch(() => {}); });
  stop.classList.add("stop");
  if (!live.firstChild) live.append(stop);
  need("hello").then((r) => { state.references = r.references; reels(); }, () => {});
  return [
    el("h2", "", "Edit with Claude"),
    el("p", "hint", "Open a comp with your video (and pictures) first, or only write what you want. Claude makes a new comp; yours stays as it is. One edit is one request to Claude, sometimes two."),
    field(state.edit ? "Your next wish" : "Your wish", wish), reel,
    row(field("Speech", choice([["", "Auto detect"], ["hi", "Hindi, in Hinglish"], ["en", "English"]], state.language, (v) => { state.language = v; })), field("Size, without a comp", choice([["1080x1920", "Reel, 9:16"], ["1920x1080", "Wide, 16:9"], ["1080x1080", "Square"]], state.shape, (v) => { state.shape = v; }))),
    ...(state.edit ? [button("Change the last edit", () => make(true), true), button("Make a new edit", () => make(false))] : [button("Make the edit", () => make(false), true)]),
    live,
  ];
}

/** Waits for a job of the app and passes on what is new. */
async function follow(need, { job }, tell) {
  state.job = job;
  let since = 0;
  try {
    for (;;) {
      const j = await need("job", { job, since });
      since += j.events.length;
      tell(j);
      if (j.error) throw new Error(j.error === "Stopped" ? "Stopped. Nothing was built." : j.error);
      if (j.result) return j.result;
      await wait(600);
    }
  } finally { state.job = null; }
}

/** Who is doing what, with a small timeline on which each agent's cursor goes to the place it is working on. */
function liveView({ el }, box) {
  const team = el("div", "team"), time = el("div", "lanes"), log = el("ul", "log"), chips = {}, cursors = {}, lanes = {};
  let length = 60, closed = false;
  box.querySelectorAll(".team, .lanes, .log").forEach((n) => n.remove());
  box.append(team, time, log);
  box.hidden = false;
  box.parentNode.classList.add("working"); // only the live view is shown while there is something to see
  box.classList.remove("over");
  box.parentNode.scrollTop = 0;
  for (const name of LANES) { const lane = el("div", "lane"); lanes[name] = lane; time.append(el("span", "", name), lane); }
  for (const [name, colour] of Object.entries(COLOUR)) {
    const chip = el("span", "chip", name), c = el("i", "cursor");
    chip.style.setProperty("--who", colour);
    c.style.setProperty("--who", colour);
    c.append(el("b", "", name));
    c.hidden = true;
    chips[name] = chip;
    cursors[name] = c;
    team.append(chip);
    time.append(c);
  }
  const mark = (name, on) => { for (const [n, c] of Object.entries(chips)) if (n === name) c.className = `chip ${on}`; };
  const go = (who, lane, at) => {
    const c = cursors[who], l = lanes[lane];
    c.hidden = false;
    c.style.left = `${l.offsetLeft + (Math.min(at, length) / length) * l.clientWidth}px`;
    c.style.top = `${l.offsetTop + l.clientHeight / 2}px`;
  };
  const bar = (lane, a, b, cls) => { const n = el("i", `bar ${cls}`); n.style.left = `${(a / length) * 100}%`; n.style.width = `${Math.max(0.8, ((Math.min(b, length) - a) / length) * 100)}%`; n.style.setProperty("--who", COLOUR[lane]); lanes[lane].append(n); return n; };
  const write = (who, text) => { const n = el("li", "", ` ${text}`), b = el("b", "", who); b.style.color = COLOUR[who]; n.prepend(b); log.prepend(n); while (log.children.length > 40) log.lastChild.remove(); };
  const bars = new Map();
  return {
    event(e) {
      if (e.kind === "ready") { length = Math.max(1, e.length); for (const [, a, b] of e.words) bar("Captions", a, b, "heard"); if (e.words.length) write("Listener", `heard ${e.words.length} words`); }
      if (e.kind === "state" && chips[e.who]) { mark(e.who, e.doing === "done" ? "done" : "busy"); if (e.doing === "think") write(e.who, "is thinking"); if (e.doing === "fix") write(e.who, "is correcting the plan"); }
      if (e.kind === "read") write("Director", `looks at ${e.file}`);
      if (e.kind === "item" && ["scenes", "cuts"].includes(e.part)) {
        const lane = e.part === "cuts" ? "Cuts" : "Motion";
        bar(lane, e.start, e.end, "idea");
        go("Director", lane, e.start);
        write("Director", `plans ${e.part === "cuts" ? "a cut" : SAY[e.item.tpl] || "a scene"} at ${clock(e.start)}${e.part === "scenes" ? `: ${e.label.replace(/\*/g, "")}` : ""}`);
      }
    },
    plan({ steps, seconds }) {
      length = seconds;
      for (const l of Object.values(lanes)) l.replaceChildren();
      for (const s of steps) if (lanes[s.who]) bars.set(s, bar(s.who, s.who === "Motion" ? s.at : 0, s.who === "Motion" ? s.end : length, "idea"));
      mark("Director", "done");
    },
    begin(s) { mark(s.who, "busy"); if (lanes[s.who]) go(s.who, s.who, s.at); bars.get(s)?.classList.add("now"); },
    done(s) { mark(s.who, "done"); const n = bars.get(s); if (n) n.className = "bar built"; write(s.who, `built ${s.label}`); },
    end() { if (closed) return; closed = true; box.classList.add("over"); box.parentNode?.classList.remove("working"); },
  };
}
