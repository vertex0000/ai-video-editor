// Skills: the user's guides on how an edit should be made ("do it this way"). Claude takes the one that fits, in the same request, or the user chooses one.
// They are kept on this computer (skills.py).
const el = (tag, cls = "", text = "") => Object.assign(document.createElement(tag), { className: cls, textContent: text });
async function ask(path = "", body) {
  const res = await fetch(`/api/skills${path}`, body === undefined ? {} : { method: "POST", headers: { "X-Editor": "1" }, body });
  const got = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(got.error || "The skills can't be reached.");
  return got;
}
const base64 = (file) => new Promise((done, fail) => {
  const r = new FileReader();
  r.onload = () => done(r.result.slice(r.result.indexOf(",") + 1));
  r.onerror = () => fail(new Error(`${file.name} can't be read.`));
  r.readAsDataURL(file);
});

/**
 * box: a <details> in the chat. h: say(text, options), changed() after another skill was chosen.
 * Returns { id(): "auto", the id of the chosen skill, or "" for none; choose(id); used(name): what Claude took; load() }.
 */
export function skillsBox(box, h) {
  let all = [], chosen = "auto", took = "", note = ""; // note: what the last try said, under the list
  const button = (cls, text, click) => { const b = el("button", cls, text); b.type = "button"; b.onclick = click; return b; };

  async function load() {
    all = (await ask()).skills;
    if (chosen && chosen !== "auto" && !all.some((s) => s.id === chosen)) chosen = "auto"; // deleted since
    draw();
  }
  function choose(id) {
    chosen = id;
    note = "";
    draw();
    h.changed();
  }
  function draw() {
    const list = el("div", "skills");
    for (const s of [{ id: "auto", name: "Automatic", about: "Claude takes the skill that fits your words and the video" }, ...all, { id: "", name: "No skill" }]) {
      const row = el("div", s.id === chosen ? "on" : ""), pick = button("pick", s.name, () => choose(s.id));
      pick.setAttribute("aria-pressed", s.id === chosen);
      const about = [s.about, s.pictures && `${s.pictures} picture${s.pictures > 1 ? "s" : ""}`].filter(Boolean).join(" · ");
      if (about) pick.append(el("small", "", about));
      row.append(pick);
      if (s.own) row.append(button("btn", "Edit", () => write(s)));
      list.append(row);
    }
    const file = Object.assign(el("input", "sr"), { type: "file", accept: ".md,.txt,.markdown", id: "skillFile" }), add = el("label", "btn", "Add a file"), row = el("div", "row");
    file.onchange = async () => {
      const [f] = file.files;
      file.value = "";
      if (f) write(fromText(await f.text(), f.name));
    };
    add.append(file);
    row.append(button("btn", "Write a skill", () => write({})), add);
    box.replaceChildren(el("summary", "", chosen === "auto" ? `Skills: automatic${took ? ` (${took})` : ""}` : chosen ? `Skill: ${all.find((s) => s.id === chosen)?.name || ""}` : "Skills: none"), list, row,
      el("p", "hint", note || "Say in the first line of a skill when it fits, so that Claude can find it. Skills need no extra request to Claude, only a slightly bigger one."));
  }
  /** The form for a new skill or one of the user's own. */
  function write(s) {
    const form = el("form", "skill-form"), name = Object.assign(el("input"), { value: s.name || "", maxLength: 60, placeholder: "Name, for example: My reel style", id: "skillName" });
    const text = Object.assign(el("textarea"), { value: s.text || "", rows: 8, placeholder: "How should Claude edit? For example: fast cuts, yellow captions in capitals, a big number whenever a price is said, a calm ending.", id: "skillText" });
    const files = Object.assign(el("input", "sr"), { type: "file", accept: "image/*", multiple: true, id: "skillPictures" }), pick = el("label", "btn block", s.pictures ? `Other reference pictures (has ${s.pictures})` : "Add reference pictures, up to 4"), row = el("div", "row");
    const save = el("button", "btn primary", "Save"), bad = el("p", "hint");
    pick.append(files);
    files.onchange = () => { bad.textContent = files.files.length ? `Chosen: ${[...files.files].slice(0, 4).map((f) => f.name).join(", ")}` : ""; };
    name.setAttribute("aria-label", "Name of the skill");
    text.setAttribute("aria-label", "The skill");
    row.append(save, button("btn", "Back", draw));
    if (s.id) {
      const del = button("btn", "Delete", async () => {
        if (del.textContent === "Delete") { del.textContent = "Delete for good?"; return; }
        try { await ask(`/${s.id}/delete`, ""); await load(); h.changed(); } catch (err) { bad.textContent = err.message; }
      });
      row.append(del);
    }
    form.onsubmit = async (e) => {
      e.preventDefault();
      save.disabled = true;
      try {
        const pictures = files.files.length ? await Promise.all([...files.files].slice(0, 4).map(base64)) : null;
        const { id } = await ask("", JSON.stringify({ id: s.id || "", name: name.value, about: s.about || "", text: text.value, pictures }));
        note = `Saved. ${id === chosen ? "It is used in this chat." : "Claude takes it when it fits; tap it to use it always in this chat."}`;
        await load();
      } catch (err) {
        save.disabled = false;
        bad.textContent = err.message;
      }
    };
    form.append(name, text, pick, bad, row);
    box.replaceChildren(el("summary", "", s.id ? "Change the skill" : "New skill"), form);
  }
  draw();
  return { id: () => chosen, choose: (id) => { chosen = id; draw(); }, used: (name) => { took = name; draw(); }, load };
}

/** A SKILL.md or a plain text, as the form shows it. */
export function fromText(text, fileName) {
  text = text.replace(/\r\n/g, "\n").replace(/^\ufeff/, "");
  const head = text.match(/^\s*---\n([\s\S]*?)\n---[ \t]*(?:\n|$)/);
  const value = (key) => (head?.[1].match(new RegExp(`^${key}:[ \\t]*(.*(?:\\n[ \\t]+.*)*)`, "m"))?.[1] || "").replace(/^[>|][+-]?\s*\n/, "").replace(/\s+/g, " ").trim().replace(/^(["'])(.*)\1$/, "$2");
  return { name: (value("name") || fileName.replace(/\.[^.]+$/, "")).slice(0, 60), about: value("description").slice(0, 300), text: (head ? text.slice(head[0].length) : text).trim() };
}
