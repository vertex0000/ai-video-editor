// A long video as several Shorts: each is an edit of its own that can be opened, changed and exported.
const $ = (id) => document.getElementById(id);
const el = (tag, cls = "", text = "") => Object.assign(document.createElement(tag), { className: cls, textContent: text });
const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;

/**
 * h: what the editor lends: make(count, most) -> { m, edits }, put(m, edit) for an empty timeline, take() -> the project now,
 * give(project), task(fn), film(title) -> Blob or null, show([{ title, blob }]), busy().
 */
export function shortsPanel(h) {
  let list = [], on = -1, main = null, about = ""; // on: the Short that is open, or -1 for the whole video

  async function open(i) {
    if (i === on) return;
    if (on < 0) main = h.take(); else list[on].kept = h.take();
    const to = i < 0 ? main : list[i].kept;
    if (to) h.give(to);
    else await h.put(list[i].media, list[i].edit);
    on = i;
    draw();
  }
  function draw() {
    const box = $("shorts");
    box.hidden = !list.length;
    if (!list.length) return;
    const row = (i, title, note, why = "") => {
      const b = el("button", i === on ? "on" : "", title);
      b.append(el("small", "", note));
      b.title = why;
      b.dataset.short = i;
      b.onclick = () => h.task(() => open(i));
      return b;
    };
    const all = el("button", "btn block", `Export all ${list.length}`);
    all.id = "shortsAll";
    all.onclick = exportAll;
    box.replaceChildren(row(-1, "Whole video", "your own edit"), ...list.map((s, i) => row(i, `${i + 1}. ${s.title}`, `${Math.round(s.length)} s, from ${clock(s.start)}`, s.why)), all);
  }
  async function exportAll() {
    if (h.busy()) return;
    const back = on, films = [];
    for (let i = 0; i < list.length; i++) {
      await h.task(() => open(i));
      const blob = on === i && await h.film(`Making Short ${i + 1} of ${list.length}`);
      if (!blob) break;
      films.push({ title: list[i].title, blob });
    }
    await h.task(() => open(back));
    h.show(films);
  }

  $("shortsCancel").onclick = () => { $("shortsForm").hidden = true; };
  $("shortsForm").onsubmit = (e) => {
    e.preventDefault();
    h.task(async () => {
      if (on >= 0) await open(-1);
      const { m, edits } = await h.make(+$("shortsCount").value, +$("shortsMost").value);
      list = edits.map((e) => ({ ...e.short, id: e.id, media: m.id, edit: e, kept: null }));
      about = edits[0].about || "";
      $("shortsForm").hidden = true;
      await open(0);
      h.say([about, `${list.length} Shorts are ready. Tap one to see it, tell me what to change in it, or export all of them.`].filter(Boolean).join("\n\n"));
    });
  };
  return {
    ask: () => { $("shortsForm").hidden = false; },
    isOpen: () => on >= 0,
    clear() { list = []; on = -1; main = null; draw(); },
    /** For the kept chat. While a Short is open, its own state is what the chat keeps as the project. */
    keep: () => (list.length ? { on, main, about, list: list.map((s, i) => (i === on ? { ...s, kept: null, open: true } : s)) } : null),
    ids: () => [...list.map((s) => s.id), ...[main, ...list.map((s) => s.kept)].flatMap((k) => (k ? k.made.map(([, e]) => e.id) : []))],
    bring(kept) { if (kept) { ({ on, main, about, list } = kept); draw(); } },
  };
}
