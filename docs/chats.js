// The chats of the app: new ones, past ones, deleting. Each is kept on this computer together with its edit (see chats.py).
const el = (tag, cls, text) => Object.assign(document.createElement(tag), { className: cls || "", textContent: text || "" });
const post = async (path, body) => {
  const res = await fetch(`/api/chats/${path}`, { method: "POST", headers: { "X-Editor": "1" }, body });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "The chat could not be saved.");
  return res;
};
const get = async (path) => {
  const res = await fetch(`/api/chats${path}`);
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "This chat could not be opened.");
  return res;
};

const asked = new URLSearchParams(location.search).get("chat");
export const chatId = asked || `c${Date.now().toString(36)}-${crypto.randomUUID().slice(0, 8)}`;
export const isOldChat = !!asked;
export const openChat = async () => (await get(`/${chatId}`)).json();
export const openFile = async (name) => (await get(`/${chatId}/files/${name}`)).blob();

const sent = new Set(); // files this chat has already
export const hasFile = (name) => sent.add(name);

let timer = 0, running = Promise.resolve(), collect = null, dead = false;
/** what(): { chat, files: Map(name -> Blob) }, or null while there is nothing worth keeping. */
export const keepWith = (what) => { collect = what; };
/** Save soon; many small changes become one save. */
export function saveSoon() {
  if (!collect || dead) return;
  clearTimeout(timer);
  timer = setTimeout(saveNow, 1000);
}
export function saveNow() {
  clearTimeout(timer);
  running = running.then(async () => {
    const now = !dead && collect?.();
    if (!now) return;
    // the messages and the edit first: a long video may still be on its way when the window is closed
    await post(chatId, JSON.stringify({ ...now.chat, files: [...now.files.keys(), ...now.lost] }));
    for (const [name, blob] of now.files) {
      if (sent.has(name)) continue;
      await post(`${chatId}/files/${name}`, blob);
      sent.add(name);
    }
  }).catch((err) => console.error(err));
  return running;
}

// ---------- the project folder of this chat (see projects.py) ----------
/** What was put into its B-Roll or Ref folder and isn't in the editor yet: [{ part, name, size, video }]. */
export const newFiles = async () => (await (await get(`/${chatId}/new`)).json()).files;
export const newFile = async (o) => new File([await (await get(`/${chatId}/new/${encodeURIComponent(o.part)}/${encodeURIComponent(o.name)}`)).blob()], o.name, { type: o.video ? "video/mp4" : "" });
/** Open it on the screen, or with a name: make a folder in it and open that. Needs a video in the chat. Gives the path. */
export async function showProject(name = "") {
  await saveNow(); // the folder gets its name from the video
  return (await (await post(`${chatId}/folder?${new URLSearchParams({ name })}`)).json()).path;
}
/** Keep a finished video in its Export folder. Gives the path. */
export async function keepExport(blob, name) {
  await saveNow();
  return (await (await post(`${chatId}/export?${new URLSearchParams({ name })}`, blob)).json()).path;
}

/** Leave this chat for another one, or for a new one. */
export async function goTo(id) {
  await saveNow();
  dead = true;
  location.href = id ? `/?chat=${id}` : "/";
}

const when = (at) => new Date(at * 1000).toLocaleString([], { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
/** The list of chats, drawn into box. */
export async function listChats(box) {
  await saveNow();
  const { chats } = await (await get("")).json();
  box.replaceChildren(...(chats.length ? chats : []).map((c) => {
    const row = el("div", c.id === chatId ? "on" : ""), open = el("button", "", c.title), more = Object.assign(el("button", "del", "Delete"), { title: "The project folder with its videos stays" });
    open.append(el("small", "", when(c.at)));
    open.onclick = () => (c.id === chatId ? box.parentElement.hidden = true : goTo(c.id));
    more.onclick = async () => {
      if (!more.classList.contains("sure")) { // a second tap, because the edit goes too
        more.classList.add("sure");
        more.textContent = "Delete it and its edit?";
        setTimeout(() => { more.classList.remove("sure"); more.textContent = "Delete"; }, 4000);
        return;
      }
      if (c.id === chatId) { dead = true; await running; }
      await post(`${c.id}/delete`);
      if (c.id === chatId) location.href = "/";
      else row.remove();
    };
    row.append(open, more);
    return row;
  }));
  if (!chats.length) box.append(el("p", "hint", "No chats yet. What you write and edit is kept here by itself."));
}
