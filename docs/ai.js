// Which AI makes the edit in the desktop tool: Claude, or Google Gemini with a free key. Also connects other AI programs
// on this computer (Antigravity, Cursor, VS Code), which then edit the open video from their own chat.

const el = (tag, cls = "", text = "") => Object.assign(document.createElement(tag), { className: cls, textContent: text });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const NAMES = { claude: "Claude", gemini: "Gemini" };

async function post(path, body = "") {
  const res = await fetch(`/api/${path}`, { method: "POST", headers: { "X-Editor": "1" }, body });
  const got = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(got.error || `The desktop tool answered with an error (${res.status}).`);
  return got;
}

/** "claude" or "gemini": who gets the video's pictures and words. */
export const chosenAi = () => (localStorage.getItem("ai") === "gemini" ? "gemini" : "claude");
export const chooseAi = (id) => localStorage.setItem("ai", id);
export const aiName = () => NAMES[chosenAi()];

/** Draw the choice into box. connected: what hello() said. onChange() runs after another choice or a new key. */
export function drawAiChoice(box, connected, onChange) {
  const label = el("label", "f", "Who makes the edit?"), list = el("select");
  list.id = "aiList";
  list.append(new Option("Claude (your Claude plan)", "claude"), new Option("Google Gemini (free)", "gemini"));
  list.value = chosenAi();
  list.onchange = () => { chooseAi(list.value); onChange(); };
  label.append(list);
  const parts = [label];
  if (chosenAi() === "gemini") parts.push(...(connected.gemini ? geminiReady(onChange) : geminiKey(onChange)));
  box.replaceChildren(...parts, otherPrograms(box.querySelector(".outside")?.open));
}

const said = () => Object.assign(el("p", "hint"), { role: "status" });

function geminiKey(onChange) {
  const get = Object.assign(el("a", "btn block", "1. Get a free key from Google"), { href: "https://aistudio.google.com/apikey", target: "_blank", rel: "noopener" });
  const label = el("label", "f", "2. Paste the key here"), key = Object.assign(el("input"), { type: "password", autocomplete: "off", spellcheck: false, id: "geminiKey" });
  const save = el("button", "btn primary block", "Connect Gemini"), note = said();
  label.append(key);
  save.onclick = async () => {
    if (!key.value.trim()) { key.focus(); return; }
    save.disabled = true;
    note.textContent = "Testing the key";
    try {
      await post("ai/gemini", key.value);
      onChange();
    } catch (err) {
      note.textContent = err.message;
      note.scrollIntoView({ block: "nearest" });
      save.disabled = false;
    }
  };
  return [
    el("p", "hint", "Sign in with your Google account and press Create API key. It needs no card. Don't turn on billing for it, or Google can charge you."),
    get, label, save, note,
    el("p", "hint", "The key is kept only on this computer. With a free key, Google may use the pictures and words it gets to improve its products, so use Claude for videos that must stay private."),
  ];
}

function geminiReady(onChange) {
  const off = el("button", "btn block", "Remove the Gemini key"), note = said();
  off.onclick = () => post("ai/gemini").then(onChange, (err) => { note.textContent = err.message; });
  return [
    el("p", "hint", "Gemini is connected. Free use has a daily limit. One AI makes the whole edit, without the team of agents. Google may use the pictures and words it gets to improve its products."),
    off, note,
  ];
}

function otherPrograms(open) {
  const box = el("details", "more outside"), rows = el("div"), note = said();
  box.append(el("summary", "", "Edit from Antigravity, Cursor or VS Code"),
    el("p", "hint", "Connect one of them once. Then add your video here, and write in that program's chat: Edit the video that is open in AI Video Editor. The edit appears on the timeline here. Each uses its own account and its own free limit, and gets still pictures from the video and the words said in it."), rows, note);
  const draw = (tools) => rows.replaceChildren(...tools.map((t) => {
    if (!t.here && !t.connected) return Object.assign(el("a", "btn block", `Download ${t.name}`), { href: t.get, target: "_blank", rel: "noopener" });
    const b = el("button", "btn block", t.connected ? `${t.name}: connected. Connect again` : `Connect ${t.name}`);
    b.onclick = async () => {
      b.disabled = true;
      try {
        draw((await post("ai/connect", t.id)).tools);
        note.textContent = `${t.name} is connected. If it is open, close it and open it again. When it asks whether it may use ai-video-editor, allow it.`;
      } catch (err) {
        note.textContent = err.message;
        b.disabled = false;
      }
    };
    return b;
  }));
  const load = () => post("ai/tools").then(({ tools }) => draw(tools), (err) => { note.textContent = err.message; });
  box.ontoggle = () => { if (box.open) load(); };
  box.open = !!open;
  return box;
}

/** Wait for those programs, as long as the page is open. give(): returns { file, params } or throws why not. take(id): shows an edit. */
export async function serveOthers({ give, take }) {
  for (;;) {
    let ask;
    try { ask = await post("outside/next"); } catch { await wait(3000); continue; }
    if (ask.edit) take(ask.edit).catch(console.error);
    if (ask.video) {
      try {
        const { file, params } = await give();
        await post(`outside/video?${new URLSearchParams(params)}`, file);
      } catch (err) {
        await post("outside/no", err.message || String(err)).catch(console.error);
      }
    }
  }
}
